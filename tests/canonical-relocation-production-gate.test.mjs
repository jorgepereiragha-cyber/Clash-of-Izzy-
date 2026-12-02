import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {runRelocation} from "../scripts/apply-canonical-world-relocation.mjs";
const UUID="7e63af59-d9ff-4159-a9cf-b02e35b92605";
function fixture(){
 const db=new DatabaseSync(":memory:");
 db.exec(`CREATE TABLE kingdoms(id INTEGER PRIMARY KEY,player_id INTEGER UNIQUE NOT NULL,map_region INTEGER,map_slot INTEGER UNIQUE,map_x INTEGER,map_z INTEGER,equipped_skin_id INTEGER,food INTEGER);
 CREATE TABLE player_skins(player_id INTEGER,skin_id INTEGER);
 CREATE TABLE realm_openings(realm_id INTEGER PRIMARY KEY);
 CREATE TABLE realm_thrones(realm_id INTEGER PRIMARY KEY,territory_id INTEGER UNIQUE);
 CREATE TABLE world_territories(id INTEGER PRIMARY KEY,map_region INTEGER,x INTEGER,z INTEGER,territory_kind TEXT,owner_kingdom_id INTEGER,territory_key TEXT UNIQUE);
 CREATE TABLE resource_nodes(map_x INTEGER,map_y INTEGER,reserved_by_rally TEXT,occupied_by INTEGER);
 CREATE TABLE world_monsters(map_region INTEGER,x INTEGER,z INTEGER);
 CREATE TABLE marches(status TEXT);
 CREATE TABLE rallies(status TEXT);
 CREATE TABLE resource_expeditions(phase TEXT);
 INSERT INTO kingdoms VALUES(1,11,1,0,-50,-50,7,987),(2,12,1,1,-45,-50,NULL,654);
 INSERT INTO player_skins VALUES(11,7),(11,8);
 INSERT INTO realm_openings VALUES(1);
 INSERT INTO realm_thrones VALUES(1,3);
 INSERT INTO world_territories VALUES(1,1,-50,-50,'castle',1,'kingdom_castle_1'),(2,1,-45,-50,'castle',2,'kingdom_castle_2'),(3,1,0,0,'resource',NULL,'royal_throne_1');`);
 let writes=0,bookmarks=0;
 const request=async(path,body)=>{
  if(path==="")return {success:true,result:{uuid:UUID}};
  if(path==="/time_travel/bookmark"){bookmarks++;return {success:true,result:{bookmark:"test-bookmark"}};}
  if(path!=="/query")throw Error("Unexpected route");
  if(body.batch){
   writes++;
   db.exec("BEGIN");
   try{
    const result=body.batch.map(s=>({success:true,results:db.prepare(s.sql).all(...s.params)}));
    db.exec("COMMIT");
    return {success:true,result};
   }catch(e){db.exec("ROLLBACK");throw e;}
  }
  return {success:true,result:[{success:true,results:db.prepare(body.sql).all()}]};
 };
 return {db,request,writes:()=>writes,bookmarks:()=>bookmarks};
}
test("proof only, then guarded atomic relocation preserves player castles, skins, throne and progress",async()=>{
 const f=fixture();try{
  const proof=await runRelocation({request:f.request});
  assert.equal(proof.identity.playerCastles,2);
  assert.equal(proof.identity.imperialThrones,1);
  assert.equal(proof.identity.skinOwnerships,2);
  assert.equal(proof.identity.equippedSkins,1);
  assert.equal(proof.report.before.castlePairsTooClose,1);
  assert.equal(proof.report.after.castlePairsTooClose,0);
  assert.equal(f.writes(),0);
  const config={request:f.request,mode:"apply",confirm:true,expectedSnapshot:proof.report.snapshotSha256,expectedPlan:proof.report.planSha256};
  await assert.rejects(runRelocation({...config,confirm:false}),/confirmed maintenance/);
  await assert.rejects(runRelocation({...config,expectedSnapshot:"a".repeat(64)}),/changed/);
  assert.equal(f.writes(),0);
  assert.equal(f.bookmarks(),0);
  const result=await runRelocation(config);
  assert.equal(result.committed,true);
  assert.equal(result.moved,1);
  assert.equal(f.writes(),1);
  assert.equal(f.bookmarks(),1);
  assert.equal(result.after.castlePairsTooClose,0);
  assert.deepEqual(f.db.prepare("SELECT id,player_id,equipped_skin_id,food FROM kingdoms ORDER BY id").all().map(r=>Object.values(r)),[[1,11,7,987],[2,12,null,654]]);
  assert.deepEqual(Object.values(f.db.prepare("SELECT x,z FROM world_territories WHERE id=3").get()),[0,0]);
  const clear=await runRelocation({request:f.request});
  assert.equal(clear.report.moved,0);
  const noop=await runRelocation({...config,expectedSnapshot:clear.report.snapshotSha256,expectedPlan:clear.report.planSha256});
  assert.equal(noop.alreadyClear,true);
  assert.equal(f.writes(),1);
 }finally{f.db.close();}
});
test("additional central marker blocks any write",async()=>{
 const f=fixture();try{
  f.db.exec("INSERT INTO world_territories VALUES(4,1,0,0,'resource',NULL,'royal_throne_duplicate')");
  await assert.rejects(runRelocation({request:f.request}),/identity gate/);
  assert.equal(f.writes(),0);
 }finally{f.db.close();}
});
