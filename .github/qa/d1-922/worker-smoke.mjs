import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync, mkdtempSync, copyFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID, randomBytes} from 'node:crypto';
import worker from '../../../worker.js';
import {assertAndroidReleaseServer} from '../../../scripts/check-android-release-server.mjs';
// Local integration test only. No external requests, secrets or deployed bindings.
globalThis.fetch = async () => { throw new Error("Network not permitted in the offline smoke test"); };
const folder = mkdtempSync(join(tmpdir(),'izzy-worker-'));
process.on('exit', () => rmSync(folder,{recursive:true,force:true}));
const file = join(folder,'game.sqlite');
copyFileSync(process.argv[2],file);
const db = new DatabaseSync(file);
db.exec("PRAGMA foreign_keys=ON");
assert.equal(db.prepare('SELECT count(*) AS n FROM players').get().n,0);
const config = JSON.parse(readFileSync('wrangler.jsonc','utf8'));
const shim=(sql,params=[])=>{
  const all = () => {
    const stmt=db.prepare(sql);
    if(stmt.columns().length) return {success:true,results:stmt.all(...params),meta:{changes:0}};
    const {changes,lastInsertRowid}=stmt.run(...params);
    return {success:true,results:[],meta:{changes,last_row_id:lastInsertRowid}};
  };
  return {bind:(...args)=>shim(sql,args),first:(key)=>{const obj=db.prepare(sql).get(...params);return (key?obj?.[key]:obj)??null},all,run:all};
};
const DB={prepare:shim,batch(stmts){
  db.exec("BEGIN");
  try{const rows=stmts.map(s=>s.all());db.exec("COMMIT");return rows;}
  catch(e){db.exec("ROLLBACK");throw e;}
}};
// The dummy room covers the presence of a binding. A live socket is tested separately.
const env={...config.vars,DB,SESSION_SECRET:randomUUID(),ELDORIA_RELEASE_SHA:randomBytes(20).toString('hex'),
ELDORIA_ROOM:{idFromName:s=>s,get:()=>({fetch:async()=>new Response('ok')})}};
async function api(path,expected,token,body){
  const headers={'content-type':'application/json'};
  if(token)headers.authorization='Bearer '+token;
  const res=await worker.fetch(new Request('https://qa.invalid/api/'+path,{method:body?'POST':'GET',headers,body:JSON.stringify(body)}),env);
  const data=await res.json();
  console.log('offline',path,res.status);
  assert.equal(res.status,expected,path);
  return data;
}
const health=await api('health',200);
assertAndroidReleaseServer(health,200,env.ELDORIA_RELEASE_SHA);
const cat=await api('store/catalog',200);
assert.ok(Array.isArray(cat.skins));
assert.ok(cat.packages.some(p=>p.name==='Pacote Inicial de Eldoria' && p.gems===35 && p.price_brl===3.99));
assert.deepEqual(await api('store/payment-methods',200),{mercadoPago:false,nubankPix:false});
const first=await api('game/start',201,null,{});
assert.ok(first.token && first.state.player.player_id);
const token=first.token;
await api('game/action',200,token,{type:'rename',name:'Reino Aurora'});
// Keep automatic production from ticking between balance checks.
db.prepare('UPDATE kingdoms SET last_production_at=?').run(new Date(Date.now()+120000).toISOString());
const balance=()=>db.prepare('SELECT gold,food FROM kingdoms').get();
const before=balance();
await api('game/action',200,token,{type:'shop_buy',item:'food_small',source:'shop'});
const after=balance();
assert.equal(after.gold,before.gold-500);
assert.equal(after.food,before.food+5000);
const resumed=await api('game/start',200,token,{});
assert.equal(resumed.resumed,true);
assert.equal(first.state.player.player_id,resumed.state.player.player_id);
assert.equal(resumed.state.kingdom.kingdom_name,'Reino Aurora');
assert.equal(db.prepare('SELECT count(*) AS n FROM kingdoms').get().n,1);
assert.equal(db.prepare("SELECT count(*) AS n FROM kingdom_events WHERE event_type='shop_purchase'").get().n,1);
const sector=await api('game/world-sector?x=0&z=0',200,resumed.token);
assert.ok(Array.isArray(sector.territories));
await api('game/map/exploration',200,resumed.token);
await api('game/world-monsters',200,resumed.token);
for(const p of ['store/purchase-request','store/checkout','store/pix-instructions','support/checkout']){
  assert.equal((await api(p,503,token,{})).code,'COMMERCIAL_SALES_DISABLED');
}
assert.equal(db.prepare('SELECT count(*) AS n FROM purchase_requests').get().n,0);
assert.equal(db.prepare('SELECT count(*) AS n FROM support_orders').get().n,0);
assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
db.close();
