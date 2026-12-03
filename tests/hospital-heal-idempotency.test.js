import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {healOnce,receiptSchema,hospitalHealWritesEnabled} from '../hospital-policy.js';

function fixture(t){
 const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());
 sql.exec("CREATE TABLE kingdoms(id INTEGER PRIMARY KEY,food INTEGER NOT NULL); CREATE TABLE kingdom_buildings(kingdom_id INTEGER,building_type TEXT,level INTEGER); CREATE TABLE army_units(kingdom_id INTEGER,unit_type TEXT,tier INTEGER,quantity INTEGER,wounded INTEGER,PRIMARY KEY(kingdom_id,unit_type,tier)); CREATE TABLE kingdom_events(kingdom_id INTEGER,event_type TEXT,payload_json TEXT);"+receiptSchema+" INSERT INTO kingdoms VALUES(1,1000),(2,1000); INSERT INTO kingdom_buildings VALUES(1,'hospital',1),(2,'hospital',1); INSERT INTO army_units VALUES(1,'militia',1,20,10),(1,'militia',10,20,10),(1,'militia',19,20,10),(2,'militia',1,20,10);");
 const db={prepare(query){return {bind(...args){return {query,args}}}},async batch(stmts){
  sql.exec('BEGIN IMMEDIATE');try{const result=stmts.map(({query,args})=>({success:true,results:sql.prepare(query).all(...args)}));sql.exec('COMMIT');return result}catch(e){sql.exec('ROLLBACK');throw e}
 }};
 const input={kingdomId:1,requestId:randomUUID(),unit:'militia',tier:1,quantity:5,expected:10,food:30};
 const heal=(override={})=>healOnce(db,{...input,...override});
 const state=(id=1,tier=1)=>{const r=sql.prepare('SELECT food,quantity,wounded FROM kingdoms k JOIN army_units u ON k.id=u.kingdom_id WHERE k.id=? AND u.tier=?').get(id,tier);return [r.food,r.wounded,r.quantity]};
 const count=table=>sql.prepare('SELECT COUNT(*) AS n FROM '+table).get().n;
 const pristine=()=>{assert.deepEqual(state(),[1000,10,20]);assert.equal(count('hospital_heal_idempotency'),0);assert.equal(count('kingdom_events'),0)};
 const replenish=()=>sql.exec('UPDATE army_units SET wounded=wounded+5,quantity=quantity-5 WHERE kingdom_id=1 AND tier=1');
 return {sql,db,heal,state,count,pristine,replenish};
}
test('SQL trigger failure rolls back food, troops and receipt; same key retries',async t=>{
 const f=fixture(t);f.sql.exec("CREATE TRIGGER fail_heal BEFORE UPDATE OF wounded ON army_units BEGIN SELECT RAISE(ABORT,'synthetic heal failure'); END");
 await assert.rejects(f.heal(),/synthetic heal failure/);f.pristine();
 f.sql.exec('DROP TRIGGER fail_heal');assert.equal((await f.heal()).status,200);assert.deepEqual(f.state(),[970,5,25]);
});
test('zero-row troop update aborts whole batch',async t=>{
 const f=fixture(t);f.sql.exec('CREATE TRIGGER ignore_heal BEFORE UPDATE OF wounded ON army_units BEGIN SELECT RAISE(IGNORE); END');await assert.rejects(f.heal(),/overflow/i);f.pristine();
});
test('audit insert failure aborts whole batch',async t=>{
 const f=fixture(t);f.sql.exec("CREATE TRIGGER fail_event BEFORE INSERT ON kingdom_events BEGIN SELECT RAISE(ABORT,'event failed'); END");await assert.rejects(f.heal(),/event failed/);f.pristine();
});
test('same-key replay after another battle returns original receipt',async t=>{
 const f=fixture(t);const first=await f.heal();assert.equal(first.replay,false);f.replenish();assert.deepEqual(await f.heal(),{...first,replay:true});assert.deepEqual(f.state(),[970,10,20]);assert.equal(f.count('kingdom_events'),1);
});
test('changed payload conflicts without mutation',async t=>{
 const f=fixture(t);await f.heal();assert.equal((await f.heal({quantity:3,food:18})).code,'IDEMPOTENCY_PAYLOAD_MISMATCH');assert.deepEqual(f.state(),[970,5,25]);
});
test('receipt scope isolates kingdoms',async t=>{
 const f=fixture(t);await f.heal();assert.deepEqual(f.state(2),[1000,10,20]);assert.equal((await f.heal({kingdomId:2})).status,200);assert.equal(f.count('hospital_heal_idempotency'),2);
});
test('invalid UUID, resources and stale wounds leave no receipt',async t=>{
 const f=fixture(t);assert.equal((await f.heal({requestId:''})).status,400);assert.equal((await f.heal({food:1001})).status,409);assert.equal((await f.heal({expected:9})).status,409);f.pristine();
});
test('serialized SQLite calls with same key heal once',async t=>{
 const f=fixture(t);const r=await Promise.all([f.heal(),f.heal()]);assert.deepEqual(r.map(x=>x.replay).sort(),[false,true]);assert.deepEqual(r[0].receipt,r[1].receipt);assert.deepEqual(f.state(),[970,5,25]);assert.equal(f.count('kingdom_events'),1);
});
test('T10 exact tier; T19 stays gated',async t=>{
 const f=fixture(t);assert.equal((await f.heal({tier:19})).status,400);assert.equal((await f.heal({tier:10})).status,200);assert.deepEqual(f.state(1,10),[970,5,25]);assert.deepEqual(f.state(),[970,10,20]);
});
test('lost response after commit; same key returns receipt after another battle',async t=>{
 const f=fixture(t);const batch=f.db.batch.bind(f.db);let first=true;
 f.db.batch=async statements=>{const result=await batch(statements);if(first){first=false;throw Error('timeout after commit')}return result};
 await assert.rejects(f.heal(),/timeout after commit/);assert.deepEqual(f.state(),[970,5,25]);f.replenish();
 assert.deepEqual(await f.heal(),{status:200,replay:true,receipt:{unit:'militia',tier:1,quantity:5,food:30}});
 assert.deepEqual(f.state(),[970,10,20]);assert.equal(f.count('hospital_heal_idempotency'),1);assert.equal(f.count('kingdom_events'),1);
});
test('changed price does not change the original receipt',async t=>{
 const f=fixture(t);const first=await f.heal();f.replenish();assert.deepEqual(await f.heal({food:45}),{...first,replay:true});assert.deepEqual(f.state(),[970,10,20]);
});
test('negative cross-version model: legacy path ignores key, so mixed deployment is unsafe',async t=>{
 const f=fixture(t);
 f.sql.exec("BEGIN; UPDATE kingdoms SET food=food-30 WHERE id=1 AND food>=30 AND EXISTS(SELECT 1 FROM army_units WHERE kingdom_id=1 AND unit_type='militia' AND tier=1 AND wounded=10 AND wounded>=5); UPDATE army_units SET wounded=wounded-5,quantity=quantity+5 WHERE kingdom_id=1 AND unit_type='militia' AND tier=1 AND wounded=10 AND wounded>=5 AND changes()=1; INSERT INTO kingdom_events SELECT 1,'hospital_healed','{}' WHERE changes()=1; COMMIT;");
 assert.deepEqual(f.state(),[970,5,25]);assert.equal(f.count('hospital_heal_idempotency'),0);
 f.replenish();assert.equal((await f.heal()).status,200);assert.deepEqual(f.state(),[940,5,25]);assert.equal(f.count('kingdom_events'),2);
 // This test documents the defect; it does not certify actual Worker versions.
});

test('hospital write gate is explicitly opt-in and remains beta-only',()=>{
 const beta={ENVIRONMENT:'beta',INVITE_ONLY:'true',GAME_4X_SYSTEMS_ENABLED:'true'};
 const cfg=JSON.parse(readFileSync(new URL('../wrangler.beta.jsonc',import.meta.url),'utf8'));
 assert.equal(hospitalHealWritesEnabled(cfg.vars),false);
 assert.equal(hospitalHealWritesEnabled({...beta,INVITE_ONLY:'false',HOSPITAL_IDEMPOTENT_WRITES_ENABLED:'true'}),false);
 assert.equal(hospitalHealWritesEnabled(beta),false);
 assert.equal(hospitalHealWritesEnabled({...beta,HOSPITAL_IDEMPOTENT_WRITES_ENABLED:'false'}),false);
 assert.equal(hospitalHealWritesEnabled({...beta,HOSPITAL_IDEMPOTENT_WRITES_ENABLED:'true'}),true);
 assert.equal(hospitalHealWritesEnabled({...beta,ENVIRONMENT:'production',HOSPITAL_IDEMPOTENT_WRITES_ENABLED:'true'}),false);
});

test("0058 is additive and matches the receipt schema without changing an existing realm",t=>{
 const db=new DatabaseSync(":memory:");t.after(()=>db.close());
 const migration=readFileSync(new URL("../migrations/0058_hospital_heal_receipts.sql",import.meta.url),"utf8");
 assert.equal(migration.replace(/^--.*\n/,"").trim(),receiptSchema.trim());
 db.exec("CREATE TABLE kingdoms(id INTEGER PRIMARY KEY,food INTEGER); INSERT INTO kingdoms VALUES(1,1000);");
 db.exec(migration);
 assert.equal(db.prepare("SELECT food FROM kingdoms WHERE id=1").get().food,1000);
 assert.equal(db.prepare("PRAGMA foreign_key_check").all().length,0);
});
test("receipt matrix: new, replay, conflict, expired same/different payload, fresh explicit key",async t=>{
 const f=fixture(t);
 const first=await f.heal();
 assert.equal(first.status,200);assert.equal(first.replay,false);
 assert.deepEqual(f.state(),[970,5,25]);
 assert.deepEqual(await f.heal(),{...first,replay:true});
 assert.equal((await f.heal({quantity:3,food:18})).code,"IDEMPOTENCY_PAYLOAD_MISMATCH");
 f.replenish();
 f.sql.exec("UPDATE hospital_heal_idempotency SET created_at='2000-01-01 00:00:00'");
 const expired={status:410,code:"HEAL_RECEIPT_EXPIRED",completed_at:"2000-01-01T00:00:00Z"};
 assert.deepEqual(await f.heal(),expired);
 assert.deepEqual(await f.heal({quantity:3,food:18}),expired);
 assert.equal(f.count("hospital_heal_idempotency"),1);
 assert.equal(f.count("kingdom_events"),1);
 assert.deepEqual(f.state(),[970,10,20]);
 // A separate explicit intent, never an automatic replacement for an expired key.
 const fresh=await f.heal({requestId:randomUUID()});
 assert.equal(fresh.status,200);assert.equal(fresh.replay,false);
 assert.deepEqual(f.state(),[940,5,25]);
 assert.equal(f.count("hospital_heal_idempotency"),2);
 assert.equal(f.count("kingdom_events"),2);
 assert.deepEqual(await f.heal(),expired);
 assert.deepEqual(f.state(),[940,5,25]);
});
