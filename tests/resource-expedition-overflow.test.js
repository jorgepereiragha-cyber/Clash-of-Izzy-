import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {settleLoadedResourceExpedition} from "../resource-expeditions.js";
import {settleExpeditionOverflow,claimExpeditionOverflow,listExpeditionOverflow,loadedSettlementForEnvironment} from "../resource-expedition-overflow.js";
const migration=name=>readFileSync(new URL("../migrations/"+name,import.meta.url),"utf8");
function fixture(t){
 const sql=new DatabaseSync(":memory:");t.after(()=>sql.close());
 sql.exec("PRAGMA foreign_keys=ON; CREATE TABLE kingdoms(id INTEGER PRIMARY KEY,wood INTEGER NOT NULL,wood_capacity INTEGER NOT NULL,updated_at TEXT); CREATE TABLE resource_nodes(id TEXT PRIMARY KEY,reserved_by_rally TEXT); CREATE TABLE army_units(kingdom_id INTEGER,unit_type TEXT,tier INTEGER,quantity INTEGER,PRIMARY KEY(kingdom_id,unit_type,tier)); CREATE TABLE resource_ledger(kingdom_id INTEGER,resource TEXT,amount INTEGER,reason TEXT); INSERT INTO kingdoms VALUES(1,100,1000,NULL),(2,200,1000,NULL); INSERT INTO resource_nodes VALUES('node_001',NULL); INSERT INTO army_units VALUES(1,'militia',1,10),(2,'militia',1,20);");
 const trigger=migration("0025_kingdom_world_queues_defense_audit.sql").match(/CREATE TRIGGER IF NOT EXISTS trg_kingdom_wood_capacity\b[\s\S]*?\bEND;/);
 assert.ok(trigger);sql.exec(trigger[0]);sql.exec(migration("0051_resource_expeditions.sql"));sql.exec(migration("0053_resource_expedition_overflow.sql"));
 sql.prepare("INSERT INTO resource_expeditions(id,kingdom_id,node_id,request_id,units_json,origin_x,origin_z,target_x,target_z,phase,phase_started_at,phase_due_at,cargo_resource,cargo_amount,revision) VALUES('e1',1,'node_001','request-1',?,0,0,1,1,'returning',10,20,'wood',5000000,1)").run('{"militia":3,"archer":2}');
 const db={prepare(q){return {bind(...args){return {async first(){return sql.prepare(q).get(...args)||null;},async all(){return {results:sql.prepare(q).all(...args)}},execute(){return {meta:{changes:Number(sql.prepare(q).run(...args).changes)}};}};}};},async batch(stmts){sql.exec("BEGIN");try{const r=stmts.map(s=>s.execute());sql.exec("COMMIT");return r;}catch(e){sql.exec("ROLLBACK");throw e;}}};
 const snapshot=()=>({balance:sql.prepare("SELECT wood FROM kingdoms WHERE id=1").get().wood,troops:sql.prepare("SELECT SUM(quantity) AS n FROM army_units WHERE kingdom_id=1").get().n,phase:sql.prepare("SELECT phase FROM resource_expeditions").get().phase,escrow:sql.prepare("SELECT remaining FROM resource_expedition_overflow").get()?.remaining??null,ledger:sql.prepare("SELECT COALESCE(SUM(amount),0) AS n FROM resource_ledger").get().n,claims:sql.prepare("SELECT COUNT(*) AS n FROM resource_expedition_overflow_claims").get().n});
 return {sql,db,snapshot};
}
const settle=(db,overrides={})=>settleExpeditionOverflow(db,{kingdomId:1,id:"e1",now:20,...overrides});
const req="00000000-0000-4000-8000-000000000001";
const claim=(db,overrides={})=>claimExpeditionOverflow(db,{kingdomId:1,id:"e1",requestId:req,amount:900,...overrides});
test("50 overflow retries release troops exactly once without crediting the warehouse",async t=>{
 const {db,snapshot}=fixture(t);
 const all=await Promise.all(Array.from({length:50},()=>settle(db)));
 assert.equal(all.filter(x=>x.ok&&!x.replayed).length,1);assert.equal(all.filter(x=>x.ok&&x.replayed).length,49);
 assert.deepEqual(snapshot(),{balance:100,troops:15,phase:"completed",escrow:5000000,ledger:0,claims:0});
});
test("overflow rejects foreign kingdoms, early returns and cargo that already fits",async t=>{
 const {db,sql,snapshot}=fixture(t);const before=snapshot();
 assert.equal((await settle(db,{kingdomId:2})).code,"NOT_FOUND");assert.equal((await settle(db,{now:19})).code,"RETURN_BLOCKED");
 sql.exec("UPDATE kingdoms SET wood_capacity=5000100 WHERE id=1");
 assert.equal((await settle(db)).code,"RETURN_BLOCKED");assert.deepEqual(snapshot(),before);
});
test("partial claim conserves warehouse plus escrow under 50 duplicate requests",async t=>{
 const {db,snapshot}=fixture(t);await settle(db);
 assert.equal((await claim(db,{kingdomId:2})).code,"NOT_FOUND");
 assert.equal((await claim(db,{amount:901})).code,"CLAIM_BLOCKED");
 const all=await Promise.all(Array.from({length:50},()=>claim(db)));
 assert.equal(all.filter(x=>x.ok&&!x.replayed).length,1);assert.equal(all.filter(x=>x.ok&&x.replayed).length,49);
 assert.equal((await claim(db,{amount:1})).code,"REQUEST_CONFLICT");
 assert.deepEqual(snapshot(),{balance:1000,troops:15,phase:"completed",escrow:4999100,ledger:900,claims:1});
});
test("settlement and claim roll back every write after injected downstream failure",async t=>{
 const {db,sql,snapshot}=fixture(t);const initial=snapshot();
 sql.exec("CREATE TRIGGER fail_troops BEFORE INSERT ON army_units BEGIN SELECT RAISE(ABORT,'troop failure'); END;");
 await assert.rejects(settle(db),/troop failure/);assert.deepEqual(snapshot(),initial);
 sql.exec("DROP TRIGGER fail_troops");assert.equal((await settle(db)).ok,true);const settled=snapshot();
 sql.exec("CREATE TRIGGER fail_ledger BEFORE INSERT ON resource_ledger BEGIN SELECT RAISE(ABORT,'ledger failure'); END;");
 await assert.rejects(claim(db),/ledger failure/);assert.deepEqual(snapshot(),settled);
 sql.exec("DROP TRIGGER fail_ledger");assert.equal((await claim(db)).ok,true);
});


test("private overflow listing omits fully claimed deposits and other kingdoms",async t=>{
 const {db,sql}=fixture(t);await settle(db);
 assert.deepEqual(await listExpeditionOverflow(db,{kingdomId:2}),{entries:[],nextCursor:null});
 assert.deepEqual(await listExpeditionOverflow(db,{kingdomId:1}),{entries:[{id:"e1",resource:"wood",amount:5000000,remaining:5000000}],nextCursor:null});
 sql.exec("UPDATE kingdoms SET wood_capacity=5000100 WHERE id=1");
 assert.equal((await claim(db,{amount:5000000})).ok,true);
 assert.deepEqual(await listExpeditionOverflow(db,{kingdomId:1}),{entries:[],nextCursor:null});
 await assert.rejects(listExpeditionOverflow(db,{kingdomId:1,limit:51}),RangeError);
});


const isolated={ENVIRONMENT:"beta",BETA_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED:"true",BETA_EXPEDITION_OVERFLOW_ACCESS_ENABLED:"true",BETA_EXPEDITION_OVERFLOW_SETTLEMENT_ENABLED:"true"};
test("automatic protected settlement is disabled by default and requires isolated access",()=>{
 for(const env of [{},{...isolated,ENVIRONMENT:"production"},{...isolated,BETA_EXPEDITION_OVERFLOW_ACCESS_ENABLED:"false"},{...isolated,BETA_EXPEDITION_OVERFLOW_SETTLEMENT_ENABLED:"false"},{...isolated,BETA_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED:"false"}]){
  assert.equal(loadedSettlementForEnvironment(env),settleLoadedResourceExpedition);
 }
});
test("normal warehouse remains preferred and overflow is used only for insufficient capacity",async t=>{
 const normal=fixture(t);normal.sql.exec("UPDATE kingdoms SET wood_capacity=5000100 WHERE id=1");
 const args={kingdomId:1,id:"e1",now:20};
 assert.equal((await loadedSettlementForEnvironment(isolated)(normal.db,args)).ok,true);
 assert.deepEqual(normal.snapshot(),{balance:5000100,troops:15,phase:"completed",escrow:null,ledger:5000000,claims:0});
 const small=fixture(t);const before=small.snapshot();
 assert.equal((await loadedSettlementForEnvironment({...isolated,BETA_EXPEDITION_OVERFLOW_SETTLEMENT_ENABLED:"false"})(small.db,args)).code,"RETURN_BLOCKED");
 assert.deepEqual(small.snapshot(),before);
 const outcomes=await Promise.all(Array.from({length:50},()=>loadedSettlementForEnvironment(isolated)(small.db,args)));
 assert.equal(outcomes.filter(x=>x.ok&&!x.replayed).length,1);
 assert.equal(outcomes.filter(x=>x.ok&&x.replayed).length,49);
 assert.deepEqual(small.snapshot(),{balance:100,troops:15,phase:"completed",escrow:5000000,ledger:0,claims:0});
});
test("normal settlement errors are not diverted into protected storage",async t=>{
 const {db,sql,snapshot}=fixture(t);sql.exec("UPDATE kingdoms SET wood_capacity=5000100 WHERE id=1; CREATE TRIGGER fail_ledger BEFORE INSERT ON resource_ledger BEGIN SELECT RAISE(ABORT,'ledger failure'); END;");
 const original=snapshot();
 await assert.rejects(loadedSettlementForEnvironment(isolated)(db,{kingdomId:1,id:"e1",now:20}),/ledger failure/);
 assert.deepEqual(snapshot(),original);
});

test("50 distinct claim IDs compete for the same remaining warehouse capacity",async t=>{
 const {db,snapshot}=fixture(t);await settle(db);
 const requests=Array.from({length:50},(_,i)=>({amount:100,requestId:"00000000-0000-4000-8000-"+String(i+1).padStart(12,"0")}));
 const outcomes=await Promise.all(requests.map(args=>claim(db,args)));
 const successful=outcomes.map((outcome,i)=>({outcome,args:requests[i]})).filter(x=>x.outcome.ok);
 assert.equal(successful.length,9);
 assert.ok(successful.every(x=>x.outcome.replayed===false));
 assert.equal(outcomes.filter(x=>x.code==="CLAIM_BLOCKED").length,41);
 const final={balance:1000,troops:15,phase:"completed",escrow:4999100,ledger:900,claims:9};
 assert.deepEqual(snapshot(),final);
 const retries=await Promise.all(successful.map(x=>claim(db,x.args)));
 assert.ok(retries.every(x=>x.ok&&x.replayed===true));
 assert.deepEqual(snapshot(),final);
});
test("competing normal and protected settlement conserve cargo and restore troops once",async t=>{
 const {db,snapshot}=fixture(t);
 const args={kingdomId:1,id:"e1",now:20};
 const outcomes=await Promise.all(Array.from({length:50},(_,i)=>i%2===0?settleLoadedResourceExpedition(db,args):settleExpeditionOverflow(db,args)));
 assert.equal(outcomes.filter(x=>x.ok&&!x.replayed).length,1);
 assert.deepEqual(snapshot(),{balance:100,troops:15,phase:"completed",escrow:5000000,ledger:0,claims:0});
});

test("exhausted claim is definitive but an already committed request always replays",async t=>{
 const {db,sql,snapshot}=fixture(t);await settle(db);
 const other="00000000-0000-4000-8000-000000000002";
 assert.equal((await claim(db,{amount:901})).code,"CLAIM_BLOCKED");
 sql.exec("UPDATE kingdoms SET wood_capacity=5000100 WHERE id=1");
 assert.equal((await claim(db,{requestId:other,amount:5000000})).ok,true);
 const before=snapshot();
 const denied=await Promise.all(Array.from({length:50},()=>claim(db,{amount:901})));
 assert.ok(denied.every(x=>!x.ok&&x.code==="CLAIM_EXHAUSTED"));
 const replays=await Promise.all(Array.from({length:50},()=>claim(db,{requestId:other,amount:5000000})));
 assert.ok(replays.every(x=>x.ok&&x.replayed===true));
 assert.deepEqual(snapshot(),before);
});
