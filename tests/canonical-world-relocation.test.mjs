import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {planCanonicalRelocation} from "../scripts/plan-canonical-world-relocation.mjs";
import {inspectCanonicalSnapshot} from "../scripts/audit-canonical-world-snapshot.mjs";
import {getSharedWorldCoordinates} from "../shared-world-coordinates.js";
function fixture(){
 const db=new DatabaseSync(":memory:");
 db.exec("CREATE TABLE kingdoms(id INTEGER PRIMARY KEY,map_region INTEGER,map_slot INTEGER UNIQUE,map_x INTEGER,map_z INTEGER,food INTEGER); CREATE TABLE resource_nodes(map_x INTEGER,map_y INTEGER,reserved_by_rally TEXT,occupied_by INTEGER); CREATE TABLE world_territories(map_region INTEGER,x INTEGER,z INTEGER,territory_kind TEXT,owner_kingdom_id INTEGER,territory_key TEXT UNIQUE); CREATE TABLE world_monsters(map_region INTEGER,x INTEGER,z INTEGER); CREATE TABLE marches(status TEXT); CREATE TABLE rallies(status TEXT); CREATE TABLE resource_expeditions(phase TEXT);");
 return db;
}
test("legacy 91-castle layout: deterministic, read-only plan and clean simulated result",()=>{
 const db=fixture();try{
  const insert=db.prepare("INSERT INTO kingdoms VALUES(?,1,?,?,?,12345)");
  for(let id=1;id<=91;id++){
   const p=getSharedWorldCoordinates(id);
   insert.run(id,id-1,p.mapX,p.mapZ);
  }
  db.exec("INSERT INTO resource_nodes VALUES(-50,-50,NULL,NULL); INSERT INTO world_monsters VALUES(1,-40,-50); INSERT INTO world_territories VALUES(1,-50,-50,'castle',1,'kingdom_castle_1')");
  const before=JSON.stringify(db.prepare("SELECT * FROM kingdoms ORDER BY id").all());
  const plan=planCanonicalRelocation(db);
  assert.deepEqual(plan,planCanonicalRelocation(db));
  assert.equal(JSON.stringify(db.prepare("SELECT * FROM kingdoms ORDER BY id").all()),before);
  assert.equal(plan.castles,91);
  assert.ok(plan.moves.length>0&&plan.unchanged>0);
  db.exec("BEGIN");
  for(const m of plan.moves){
   const result=db.prepare("UPDATE kingdoms SET map_slot=?,map_x=?,map_z=? WHERE id=? AND map_slot=? AND map_x=? AND map_z=?").run(m.to.slot,m.to.x,m.to.z,m.kingdomId,m.from.slot,m.from.x,m.from.z);
   assert.equal(result.changes,1);
   if(m.mirrorKey)assert.equal(db.prepare("UPDATE world_territories SET x=?,z=? WHERE territory_key=? AND owner_kingdom_id=?").run(m.to.x,m.to.z,m.mirrorKey,m.kingdomId).changes,1);
  }
  assert.equal(inspectCanonicalSnapshot(db).preflightClear,true);
  assert.equal(planCanonicalRelocation(db).moves.length,0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM kingdoms WHERE food=12345").get().n,91);
  db.exec("ROLLBACK");
  assert.equal(JSON.stringify(db.prepare("SELECT * FROM kingdoms ORDER BY id").all()),before);
 }finally{db.close();}
});
test("in-flight state and malformed slots fail closed",()=>{
 const db=fixture();try{
  db.exec("INSERT INTO kingdoms VALUES(1,1,0,-50,-50,12345); INSERT INTO marches VALUES('marching')");
  assert.throws(()=>planCanonicalRelocation(db),/Unsupported snapshot blockers/);
  db.exec("DELETE FROM marches; UPDATE kingdoms SET map_slot=-1");
  assert.throws(()=>planCanonicalRelocation(db),/Invalid castle/);
 }finally{db.close();}
});
test("clean legal castle positions and mirror remain unchanged",()=>{
 const db=fixture();try{
  db.exec("INSERT INTO kingdoms VALUES(1,1,0,-50,-50,12345),(2,1,2,-40,-50,12345); INSERT INTO world_territories VALUES(1,-50,-50,'castle',1,'kingdom_castle_1')");
  assert.deepEqual(planCanonicalRelocation(db),{scope:"offline-plan-only",castles:2,unchanged:2,moves:[]});
 }finally{db.close();}
});

test("remote proof query builds a consistent minimized snapshot and never writes to source",async()=>{
 const {snapshotSql,simulate}=await import("../scripts/prove-canonical-relocation-readonly.mjs");
 const db=fixture();try{
  db.exec("INSERT INTO kingdoms VALUES(1,1,0,-50,-50,12345),(2,1,1,-45,-50,12345); INSERT INTO resource_nodes VALUES(-50,-50,NULL,NULL)");
  const row=db.prepare(snapshotSql).get();
  const result=simulate(row);
  assert.equal(result.before.castlePairsTooClose,1);
  assert.equal(result.before.castleNodeOverlaps,1);
  assert.equal(result.after.castlePairsTooClose,0);
  assert.equal(result.after.castleNodeOverlaps,0);
  assert.equal(result.after.castles,2);
  assert.match(result.planSha256,/^[a-f0-9]{64}$/);
  assert.deepEqual(result,simulate(row));
  assert.equal(inspectCanonicalSnapshot(db).counts.castlePairsTooClose,1);
  db.exec("INSERT INTO rallies VALUES('gathering')");
  assert.throws(()=>simulate(db.prepare(snapshotSql).get()),/Active gameplay/);
 }finally{db.close();}
});
