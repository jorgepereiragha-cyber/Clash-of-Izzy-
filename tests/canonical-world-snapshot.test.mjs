import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {inspectCanonicalSnapshot} from "../scripts/audit-canonical-world-snapshot.mjs";
function fixture(){
 const db=new DatabaseSync(":memory:");
 db.exec("CREATE TABLE kingdoms(id INTEGER PRIMARY KEY,map_region INTEGER,map_x INTEGER,map_z INTEGER); CREATE TABLE resource_nodes(map_x INTEGER,map_y INTEGER,reserved_by_rally TEXT,occupied_by INTEGER); CREATE TABLE world_territories(map_region INTEGER,x INTEGER,z INTEGER,territory_kind TEXT,owner_kingdom_id INTEGER,territory_key TEXT); CREATE TABLE world_monsters(map_region INTEGER,x INTEGER,z INTEGER); CREATE TABLE marches(status TEXT); CREATE TABLE rallies(status TEXT); CREATE TABLE resource_expeditions(phase TEXT);");
 return db;
}
test("clean isolated world snapshot has no detected blockers",()=>{
 const db=fixture();try{
 db.exec("INSERT INTO kingdoms VALUES(1,1,-40,-40),(2,1,-30,-30); INSERT INTO resource_nodes VALUES(20,20,NULL,NULL); INSERT INTO world_monsters VALUES(1,10,20)");
 const report=inspectCanonicalSnapshot(db);
 assert.equal(report.counts.castles,2);assert.equal(report.preflightClear,true);
 }finally{db.close();}
});
test("detects overlaps, legacy regions and in-flight state without mutating",()=>{
 const db=fixture();try{
 db.exec("INSERT INTO kingdoms VALUES(1,1,0,0),(2,1,5,5),(3,2,0,0),(4,1,NULL,0); INSERT INTO resource_nodes VALUES(0,0,'rally',NULL); INSERT INTO world_territories VALUES(1,0,0,'resource',NULL,'resource_1'); INSERT INTO world_monsters VALUES(1,0,0); INSERT INTO marches VALUES('marching'); INSERT INTO resource_expeditions VALUES('returning')");
 const report=inspectCanonicalSnapshot(db);
 for(const key of ["castlesOutsideRealm1","invalidCastleCoordinates","castlePairsTooClose","castlePairsCollidingAfterRegionMerge","castlePairsAtThrone","castleNodeOverlaps","castleTerritoryOverlaps","castleMonsterOverlaps","activeMarches","activeExpeditions","reservedOrOccupiedNodes"]) assert.ok(report.counts[key]>0,key);
 assert.equal(report.preflightClear,false);
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM kingdoms").get().n,4);
 assert.equal(db.prepare("SELECT phase FROM resource_expeditions").get().phase,"returning");
 }finally{db.close();}
});
test("missing gameplay schema is never interpreted as zero conflicts",()=>{
 const db=fixture();try{
 db.exec("DROP TABLE resource_expeditions");
 const report=inspectCanonicalSnapshot(db);
 assert.equal(report.counts.activeExpeditions,null);
 assert.ok(report.unavailable.includes("activeExpeditions"));
 assert.equal(report.preflightClear,false);
 }finally{db.close();}
});

test("alliance rallies block coordinate promotion even without node reservations",()=>{
 const db=fixture();try{
  db.exec("INSERT INTO rallies VALUES('gathering'),('marching'),('completed'),('cancelled')");
  const report=inspectCanonicalSnapshot(db);
  assert.equal(report.counts.activeRallies,2);
  assert.equal(report.counts.reservedOrOccupiedNodes,0);
  assert.ok(report.blockers.includes("activeRallies"));
  assert.equal(report.preflightClear,false);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM rallies").get().n,4);
  db.exec("UPDATE rallies SET status='completed' WHERE status IN ('gathering','marching')");
  assert.equal(inspectCanonicalSnapshot(db).preflightClear,true);
 }finally{db.close();}
});
test("missing rally schema blocks coordinate promotion",()=>{
 const db=fixture();try{
  db.exec("DROP TABLE rallies");
  const report=inspectCanonicalSnapshot(db);
  assert.equal(report.counts.activeRallies,null);
  assert.ok(report.unavailable.includes("activeRallies"));
  assert.equal(report.preflightClear,false);
 }finally{db.close();}
});

test("exact own castle mirror is not a collision but nearby foreign or malformed territories are",()=>{
 const db=fixture();try{
  db.exec("INSERT INTO kingdoms VALUES(1,1,-40,-40),(2,1,-20,-20); INSERT INTO world_territories VALUES(1,-40,-40,'castle',1,'kingdom_castle_1'),(1,-20,-20,'castle',2,'kingdom_castle_2')");
  assert.equal(inspectCanonicalSnapshot(db).counts.castleTerritoryOverlaps,0);
  assert.equal(inspectCanonicalSnapshot(db).preflightClear,true);
  for(const row of [
    "(1,-40,-40,'resource',1,'resource_1')",
    "(1,-40,-40,'castle',2,'kingdom_castle_2')",
    "(1,-39,-40,'castle',1,'kingdom_castle_1')",
    "(1,-40,-40,'castle',NULL,'kingdom_castle_1')",
    "(1,-40,-40,'castle',1,NULL)"
  ]){
   db.exec("INSERT INTO world_territories VALUES"+row);
   const report=inspectCanonicalSnapshot(db);
   assert.equal(report.counts.castleTerritoryOverlaps,1,row);
   assert.equal(report.preflightClear,false,row);
   db.exec("DELETE FROM world_territories WHERE rowid=(SELECT MAX(rowid) FROM world_territories)");
  }
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM world_territories").get().n,2);
 }finally{db.close();}
});

test("malformed non-castle positions cannot silently pass overlap checks",()=>{
 const db=fixture();try{
  db.exec("INSERT INTO kingdoms VALUES(1,1,-40,-40); INSERT INTO resource_nodes VALUES(NULL,80,NULL,NULL),('bad',80,NULL,NULL),(1e999,80,NULL,NULL); INSERT INTO world_territories VALUES(1,80,NULL,'resource',NULL,'bad_1'),(1,80,'bad','resource',NULL,'bad_2'); INSERT INTO world_monsters VALUES(1,NULL,80),(1,80,'bad')");
  const report=inspectCanonicalSnapshot(db);
  assert.equal(report.counts.invalidNodeCoordinates,3);
  assert.equal(report.counts.invalidTerritoryCoordinates,2);
  assert.equal(report.counts.invalidMonsterCoordinates,2);
  for(const key of ["invalidNodeCoordinates","invalidTerritoryCoordinates","invalidMonsterCoordinates"]) assert.ok(report.blockers.includes(key));
  assert.equal(report.preflightClear,false);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM resource_nodes").get().n,3);
 }finally{db.close();}
});

test("valid fractional non-castle positions remain accepted by the coordinate audit",()=>{
 const db=fixture();try{
  db.exec("INSERT INTO kingdoms VALUES(1,1,-40,-40); INSERT INTO resource_nodes VALUES(20.5,-20.5,NULL,NULL); INSERT INTO world_territories VALUES(1,80.25,80.25,'resource',NULL,'valid_1'); INSERT INTO world_monsters VALUES(1,30.5,30.5)");
  const report=inspectCanonicalSnapshot(db);
  assert.equal(report.counts.invalidNodeCoordinates,0);
  assert.equal(report.counts.invalidTerritoryCoordinates,0);
  assert.equal(report.counts.invalidMonsterCoordinates,0);
  assert.equal(report.preflightClear,true);
 }finally{db.close();}
});
