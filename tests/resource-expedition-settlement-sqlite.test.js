import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { settleLoadedResourceExpedition } from "../resource-expeditions.js";

const migration = name => readFileSync(new URL("../migrations/"+name,import.meta.url),"utf8");
function fixture(t) {
 const sqlite = new DatabaseSync(":memory:");
 t.after(()=>sqlite.close());
 sqlite.exec("PRAGMA foreign_keys=ON; CREATE TABLE kingdoms(id INTEGER PRIMARY KEY, wood INTEGER NOT NULL, wood_capacity INTEGER NOT NULL DEFAULT 10000000, updated_at TEXT); CREATE TABLE resource_nodes(id TEXT PRIMARY KEY,reserved_by_rally TEXT); CREATE TABLE army_units(kingdom_id INTEGER,unit_type TEXT,tier INTEGER,quantity INTEGER,PRIMARY KEY(kingdom_id,unit_type,tier)); CREATE TABLE resource_ledger(kingdom_id INTEGER,resource TEXT,amount INTEGER,reason TEXT); INSERT INTO kingdoms(id,wood,updated_at) VALUES(1,100,NULL),(2,200,NULL); INSERT INTO resource_nodes VALUES('node_001',NULL); INSERT INTO army_units VALUES(1,'militia',1,10),(2,'militia',1,20);");
 const capacityTrigger=migration("0025_kingdom_world_queues_defense_audit.sql").match(/CREATE TRIGGER IF NOT EXISTS trg_kingdom_wood_capacity\b[\s\S]*?\bEND;/);
 assert.ok(capacityTrigger,"migration 0025 warehouse trigger must be present");
 sqlite.exec(capacityTrigger[0]);
 sqlite.exec(migration("0051_resource_expeditions.sql"));
 sqlite.exec(migration("0052_resource_expedition_return_due_index.sql"));
 sqlite.prepare("INSERT INTO resource_expeditions(id,kingdom_id,node_id,request_id,units_json,origin_x,origin_z,target_x,target_z,phase,phase_started_at,phase_due_at,cargo_resource,cargo_amount,revision) VALUES('e1',1,'node_001','request-1',?,0,0,1,1,'returning',10,20,'wood',5000000,1)").run('{"militia":3,"archer":2}');
 // Local D1-shaped adapter. Runs the production statements in a single SQLite
 // transaction, preserving changes() semantics. Not a remote D1 emulation.
 const db={
  prepare(sql){return {bind(...args){return {async first(){return sqlite.prepare(sql).get(...args)||null;},execute(){return {meta:{changes:Number(sqlite.prepare(sql).run(...args).changes)}};}};}};},
  async batch(statements){
   sqlite.exec("BEGIN");
   try{const result=statements.map(s=>s.execute());sqlite.exec("COMMIT");return result;}
   catch(error){sqlite.exec("ROLLBACK");throw error;}
  }
 };
 const snapshot=()=>({
  kingdoms:sqlite.prepare("SELECT id,wood FROM kingdoms ORDER BY id").all().map(r=>({...r})),
  troops:sqlite.prepare("SELECT kingdom_id,unit_type,quantity FROM army_units ORDER BY kingdom_id,unit_type").all().map(r=>({...r})),
  ledger:sqlite.prepare("SELECT kingdom_id,resource,amount,reason FROM resource_ledger").all().map(r=>({...r})),
  expedition:{...sqlite.prepare("SELECT phase,phase_due_at,revision FROM resource_expeditions WHERE id='e1'").get()}
 });
 return {sqlite,db,snapshot};
}
const settle=(db,kingdomId=1,now=20)=>settleLoadedResourceExpedition(db,{id:"e1",kingdomId,now});

test("actual return settlement SQL credits cargo and restores each troop type exactly once",async t=>{
 const {db,snapshot}=fixture(t);
 const first=await settle(db);
 assert.deepEqual(first,{ok:true,replayed:false,resource:"wood",amount:5000000});
 const completed=snapshot();
 assert.deepEqual(completed.kingdoms,[{id:1,wood:5000100},{id:2,wood:200}]);
 assert.deepEqual(completed.troops,[{kingdom_id:1,unit_type:"archer",quantity:2},{kingdom_id:1,unit_type:"militia",quantity:13},{kingdom_id:2,unit_type:"militia",quantity:20}]);
 assert.deepEqual(completed.ledger,[{kingdom_id:1,resource:"wood",amount:5000000,reason:"expedition:e1"}]);
 assert.deepEqual(completed.expedition,{phase:"completed",phase_due_at:null,revision:2});
 for(let i=0;i<10;i++) assert.deepEqual(await settle(db),{ok:true,replayed:true,resource:"wood",amount:5000000});
 assert.deepEqual(snapshot(),completed);
});

test("actual settlement rejects other kingdoms and premature returns without writes",async t=>{
 const {db,snapshot}=fixture(t);
 const original=snapshot();
 assert.deepEqual(await settle(db,2),{ok:false,code:"NOT_FOUND"});
 assert.deepEqual(await settle(db,1,19),{ok:false,code:"RETURN_BLOCKED"});
 assert.deepEqual(snapshot(),original);
});

test("actual settlement rolls back phase, balance and ledger when troop restoration fails",async t=>{
 const {db,sqlite,snapshot}=fixture(t);
 const original=snapshot();
 sqlite.exec("CREATE TRIGGER inject_return_failure BEFORE INSERT ON army_units BEGIN SELECT RAISE(ABORT,'injected failure'); END;");
 await assert.rejects(settle(db),/injected failure/);
 assert.deepEqual(snapshot(),original);
 sqlite.exec("DROP TRIGGER inject_return_failure;");
 assert.equal((await settle(db)).ok,true);
 assert.equal(snapshot().ledger.length,1);
});

test("50 simultaneous local return calls conserve cargo, troops and ledger with the original capacity trigger",async t=>{
 const {db,snapshot}=fixture(t);
 // The adapter serializes writes; all initial reads occur before async continuations.
 const results=await Promise.all(Array.from({length:50},()=>settle(db)));
 const primary=results.filter(r=>r.ok&&!r.replayed),replays=results.filter(r=>r.ok&&r.replayed);
 assert.deepEqual(primary,[{ok:true,replayed:false,resource:"wood",amount:5000000}]);
 assert.equal(replays.length,49);
 for(const r of replays)assert.deepEqual(r,{ok:true,replayed:true,resource:"wood",amount:5000000});
 assert.deepEqual(snapshot(),{
  kingdoms:[{id:1,wood:5000100},{id:2,wood:200}],
  troops:[{kingdom_id:1,unit_type:"archer",quantity:2},{kingdom_id:1,unit_type:"militia",quantity:13},{kingdom_id:2,unit_type:"militia",quantity:20}],
  ledger:[{kingdom_id:1,resource:"wood",amount:5000000,reason:"expedition:e1"}],
  expedition:{phase:"completed",phase_due_at:null,revision:2}
 });
});

test("insufficient warehouse space leaves the entire expedition intact instead of silently truncating cargo",async t=>{
 const {db,sqlite,snapshot}=fixture(t);
 sqlite.prepare("UPDATE kingdoms SET wood_capacity=? WHERE id=1").run(71500);
 const original=snapshot();
 const attempts=await Promise.all(Array.from({length:50},()=>settle(db)));
 for(const r of attempts)assert.deepEqual(r,{ok:false,code:"RETURN_BLOCKED"});
 assert.deepEqual(snapshot(),original);
 // Exactly enough space: no truncation, one full credit.
 sqlite.prepare("UPDATE kingdoms SET wood_capacity=? WHERE id=1").run(5000100);
 assert.deepEqual(await settle(db),{ok:true,replayed:false,resource:"wood",amount:5000000});
 assert.equal(snapshot().kingdoms[0].wood,5000100);
 assert.equal(snapshot().ledger.length,1);
 assert.deepEqual(await settle(db),{ok:true,replayed:true,resource:"wood",amount:5000000});
});
