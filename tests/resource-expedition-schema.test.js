import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFile} from "node:fs/promises";
import {expeditionSchemaReady} from "../resource-expedition-accounting.js";
const migration=await readFile(new URL("../migrations/0051_resource_expeditions.sql",import.meta.url),"utf8");
function fixture(){
 const db=new DatabaseSync(":memory:");
 db.exec("PRAGMA foreign_keys=ON; CREATE TABLE kingdoms(id INTEGER PRIMARY KEY); CREATE TABLE resource_nodes(id TEXT PRIMARY KEY); INSERT INTO kingdoms VALUES(1),(2); INSERT INTO resource_nodes VALUES('node_001'),('node_002');");
 db.exec(migration);
 return db;
}
function add(db,id,kingdom,node,request){
 return db.prepare("INSERT INTO resource_expeditions(id,kingdom_id,node_id,request_id,units_json,origin_x,origin_z,target_x,target_z,phase,phase_started_at,phase_due_at) VALUES(?,?,?,?,?,0,0,10,10,'outbound',100,160)").run(id,kingdom,node,request,'{"militia":5}');
}
test("individual expeditions reserve a node exclusively and replay keys are unique per kingdom",()=>{
 const db=fixture();
 try{
  add(db,"a",1,"node_001","req");
  assert.throws(()=>add(db,"b",2,"node_001","other"),/UNIQUE/);
  assert.throws(()=>add(db,"c",1,"node_002","req"),/UNIQUE/);
  add(db,"d",2,"node_002","req");
  db.exec("UPDATE resource_expeditions SET phase='returning',phase_started_at=160,phase_due_at=220 WHERE id='a'");
  add(db,"e",2,"node_001","third");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM resource_expeditions").get().n,3);
 }finally{db.close()}
});
test("expedition schema rejects inconsistent time, cargo and missing foreign keys",()=>{
 const db=fixture();
 try{
  add(db,"a",1,"node_001","req");
  assert.throws(()=>db.exec("UPDATE resource_expeditions SET phase_due_at=99 WHERE id='a'"),/CHECK/);
  assert.throws(()=>db.exec("UPDATE resource_expeditions SET cargo_resource='wood',cargo_amount=5000000 WHERE id='a'"),/CHECK/);
  assert.throws(()=>db.exec("UPDATE resource_expeditions SET phase='gathering' WHERE id='a'"),/CHECK/);
  assert.throws(()=>add(db,"b",99,"node_002","other"),/FOREIGN KEY/);
  db.exec("UPDATE resource_expeditions SET phase='gathering',phase_started_at=160,phase_due_at=NULL WHERE id='a'");
  db.exec("UPDATE resource_expeditions SET phase='returning',phase_started_at=180,phase_due_at=240,cargo_resource='wood',cargo_amount=5000000 WHERE id='a'");
  db.exec("UPDATE resource_expeditions SET phase='completed',phase_started_at=240,phase_due_at=NULL WHERE id='a'");
  assert.equal(db.prepare("SELECT cargo_amount FROM resource_expeditions WHERE id='a'").get().cargo_amount,5000000);
 }finally{db.close()}
});

test("readiness rejects absent, missing or weakened expedition indexes without changing data",async()=>{
 const db=fixture();
 const d1={prepare(sql){return {all:async()=>({results:db.prepare(sql).all()})}}};
 try{
  add(db,"a",1,"node_001","req");
  assert.equal(await expeditionSchemaReady(d1),true);
  db.exec("DROP INDEX idx_resource_expeditions_active_node");
  assert.equal(await expeditionSchemaReady(d1),false);
  db.exec("CREATE INDEX idx_resource_expeditions_active_node ON resource_expeditions(node_id) WHERE phase IN ('outbound','gathering')");
  assert.equal(await expeditionSchemaReady(d1),false);
  for(const phase of ["OUTBOUND","out bound"]){
   db.exec("DROP INDEX idx_resource_expeditions_active_node; CREATE UNIQUE INDEX idx_resource_expeditions_active_node ON resource_expeditions(node_id) WHERE phase IN ('"+phase+"','gathering')");
   assert.equal(await expeditionSchemaReady(d1),false);
  }
  db.exec("DROP INDEX idx_resource_expeditions_active_node; CREATE UNIQUE INDEX idx_resource_expeditions_active_node ON resource_expeditions(node_id) WHERE phase IN ('outbound','gathering')");
  assert.equal(await expeditionSchemaReady(d1),true);
  db.exec("DROP INDEX idx_resource_expeditions_due");
  assert.equal(await expeditionSchemaReady(d1),false);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM resource_expeditions").get().n,1);
 }finally{db.close()}
 const empty=new DatabaseSync(":memory:");
 try{assert.equal(await expeditionSchemaReady({prepare(sql){return {all:async()=>({results:empty.prepare(sql).all()})}}}),false)}finally{empty.close()}
});

test("0052 indexes bounded return order without changing expedition data",async()=>{
 const db=fixture();
 try{
  const insert=db.prepare("INSERT INTO resource_expeditions(id,kingdom_id,node_id,request_id,units_json,origin_x,origin_z,target_x,target_z,phase,phase_started_at,phase_due_at,cargo_resource,cargo_amount) VALUES(?,?,'node_001',?,'{}',0,0,10,10,'returning',0,?,'wood',5000000)");
  db.exec("BEGIN");
  for(let i=1;i<=10000;i++)insert.run("exp"+i,i%2+1,"req"+i,i);
  db.exec("COMMIT");
  const sql="SELECT id,cargo_amount FROM resource_expeditions WHERE kingdom_id=1 AND phase='returning' AND phase_due_at<=5000 ORDER BY phase_due_at,id LIMIT 5";
  const before=db.prepare(sql).all();
  const migration52=await readFile(new URL("../migrations/0052_resource_expedition_return_due_index.sql",import.meta.url),"utf8");
  db.exec(migration52);
  db.exec(migration52);
  assert.deepEqual(db.prepare(sql).all(),before);
  const plan=db.prepare("EXPLAIN QUERY PLAN "+sql).all().map(row=>row.detail).join(" ");
  assert.match(plan,/idx_expedition_return_due/);
  assert.doesNotMatch(plan,/TEMP B-TREE/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM resource_expeditions").get().n,10000);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(),[]);
 }finally{db.close()}
});
