import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { ensureKingdom } from "../worker.js";

function fixture() {
 const sql=new DatabaseSync(":memory:");
 sql.exec(`
 CREATE TABLE players(id INTEGER PRIMARY KEY,player_id TEXT UNIQUE,name TEXT,gems INTEGER);
 CREATE TABLE kingdoms(id INTEGER PRIMARY KEY,player_id INTEGER UNIQUE,kingdom_name TEXT,food INTEGER,wood INTEGER,stone INTEGER,iron INTEGER,gold INTEGER,last_production_at TEXT,map_region INTEGER,map_slot INTEGER,map_x REAL,map_z REAL,castle_level INTEGER DEFAULT 1,wall_hp INTEGER DEFAULT 10000,food_capacity INTEGER,wood_capacity INTEGER,stone_capacity INTEGER,iron_capacity INTEGER,gold_capacity INTEGER,wall_max_hp INTEGER,defense_power INTEGER,prestige INTEGER DEFAULT 0,power INTEGER DEFAULT 0,UNIQUE(map_region,map_slot));
 CREATE TABLE kingdom_events(kingdom_id INTEGER,event_type TEXT,payload_json TEXT);
 CREATE TABLE kingdom_buildings(kingdom_id INTEGER,building_type TEXT,level INTEGER,position_x REAL,position_z REAL,UNIQUE(kingdom_id,building_type));
 CREATE TABLE army_units(kingdom_id INTEGER,unit_type TEXT,tier INTEGER,quantity INTEGER,UNIQUE(kingdom_id,unit_type,tier));
 CREATE TABLE heroes(kingdom_id INTEGER,hero_key TEXT,hero_name TEXT,rarity TEXT,level INTEGER DEFAULT 1);
 CREATE TABLE dragons(kingdom_id INTEGER UNIQUE,dragon_key TEXT,dragon_name TEXT,level INTEGER DEFAULT 1);
 CREATE TABLE kingdom_dragons(kingdom_id INTEGER,dragon_key TEXT,source TEXT);
 CREATE TABLE kingdom_mailbox(kingdom_id INTEGER,source_key TEXT,title TEXT,body TEXT,reward_key TEXT,claimed_at TEXT,read_at TEXT);
 CREATE TABLE kingdom_pets(kingdom_id INTEGER,pet_id TEXT,level INTEGER,experience INTEGER,is_active INTEGER);
 CREATE TABLE pet_catalog(id TEXT PRIMARY KEY,active INTEGER);
 INSERT INTO pet_catalog VALUES('pet_raven',1);
 CREATE TABLE realm_openings(realm_id INTEGER PRIMARY KEY,unlocked_at TEXT DEFAULT CURRENT_TIMESTAMP);
 INSERT INTO realm_openings(realm_id) VALUES(1);
 CREATE TABLE world_territories(id INTEGER PRIMARY KEY,territory_key TEXT UNIQUE,name TEXT,terrain TEXT,x REAL,z REAL,owner_kingdom_id INTEGER,level INTEGER,resource_type TEXT,resource_rate INTEGER,territory_kind TEXT,map_region INTEGER,shield_until TEXT);
 CREATE TABLE realm_thrones(realm_id INTEGER PRIMARY KEY,territory_id INTEGER,shield_until TEXT);
 CREATE TABLE research(kingdom_id INTEGER,research_key TEXT,level INTEGER);
 CREATE TABLE resource_nodes(map_x INTEGER,map_y INTEGER);
 CREATE TABLE world_monsters(map_region INTEGER,x INTEGER,z INTEGER);
 `);
 let fail=false;
 function statement(query,args=[]){
  return {
   bind(...params){return statement(query,params)},
   async first(){return sql.prepare(query).get(...args)||null},
   async all(){return {results:sql.prepare(query).all(...args)}},
   async run(){return {meta:{changes:Number(sql.prepare(query).run(...args).changes)}}},
   execute(){
    if(fail&&query.startsWith("INSERT INTO kingdom_mailbox"))throw Error("Injected foundation failure");
    if(query.startsWith("SELECT "))return {results:sql.prepare(query).all(...args)};
    return {meta:{changes:Number(sql.prepare(query).run(...args).changes)}}
   }
  };
 }
 const DB={
  prepare:statement,
  async batch(statements){sql.exec("BEGIN");try{const results=statements.map(s=>s.execute());sql.exec("COMMIT");return results}catch(e){sql.exec("ROLLBACK");throw e}}
 };
 return {sql,env:{DB},fail:()=>{fail=true},recover:()=>{fail=false}};
}
const count=(sql,table)=>Number(sql.prepare("SELECT COUNT(*) AS n FROM "+table).get().n);

test("foundation interruption rolls back player, kingdom and starter assets",async()=>{
 const {sql,env,fail,recover}=fixture();
 try{
  fail();
  await assert.rejects(()=>ensureKingdom(env,"test_player"),/Injected foundation failure/);
  for(const table of ["players","kingdoms","kingdom_buildings","army_units","heroes","dragons","kingdom_mailbox","kingdom_events"])assert.equal(count(sql,table),0,table);
  recover();
  const id=await ensureKingdom(env,"test_player");
  assert.equal(count(sql,"kingdoms"),1);
  assert.equal(count(sql,"kingdom_buildings"),16);
  assert.equal(count(sql,"kingdom_mailbox"),1);
  assert.equal(count(sql,"kingdom_events"),0);
  assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=? AND unit_type='militia'").get(id).quantity,30);
 }finally{sql.close()}
});

test("repeated and concurrent foundation never restores spent balances or starter units",async()=>{
 const {sql,env}=fixture();
 try{
  const [a,b]=await Promise.all([ensureKingdom(env,"same"),ensureKingdom(env,"same")]);
  assert.equal(a,b);
  sql.exec("UPDATE players SET gems=0; UPDATE kingdoms SET wood=12; UPDATE army_units SET quantity=0; DELETE FROM kingdom_mailbox;");
  assert.equal(await ensureKingdom(env,"same"),a);
  assert.equal(sql.prepare("SELECT gems FROM players").get().gems,0);
  assert.equal(sql.prepare("SELECT wood FROM kingdoms").get().wood,12);
  assert.equal(sql.prepare("SELECT SUM(quantity) AS n FROM army_units").get().n,0);
  assert.equal(count(sql,"kingdom_mailbox"),0);
  assert.equal(count(sql,"kingdom_buildings"),16);
  const other=await ensureKingdom(env,"other");
  assert.notEqual(other,a);
  assert.equal(count(sql,"kingdoms"),2);
  assert.equal(sql.prepare("SELECT COUNT(DISTINCT map_slot) AS n FROM kingdoms").get().n,2);
 }finally{sql.close()}
});

test("beta reserves new castles in Eldoria, avoids existing landmarks and keeps old kingdoms intact",async()=>{
 const {sql,env}=fixture();
 try{
  sql.exec("INSERT INTO realm_openings(realm_id) VALUES(2),(3); INSERT INTO resource_nodes VALUES(-50,-50); INSERT INTO world_monsters VALUES(1,-45,-50);");
  const legacy=await ensureKingdom(env,"legacy");
  const old=sql.prepare("SELECT map_region,map_slot,map_x,map_z FROM kingdoms WHERE id=?").get(legacy);
  assert.equal(old.map_region,3);
  env.ENVIRONMENT="beta";
  const [a,b]=await Promise.all([ensureKingdom(env,"beta_a"),ensureKingdom(env,"beta_b")]);
  assert.notEqual(a,b);
  const positions=[a,b].map(id=>sql.prepare("SELECT map_region,map_slot,map_x,map_z FROM kingdoms WHERE id=?").get(id));
  for(const p of positions){
   assert.equal(p.map_region,1);
   assert.ok(Math.abs(p.map_x+50)>=5||Math.abs(p.map_z+50)>=5);
   assert.ok(Math.abs(p.map_x+45)>=5||Math.abs(p.map_z+50)>=5);
  }
  assert.ok(Math.abs(positions[0].map_x-positions[1].map_x)>=8||Math.abs(positions[0].map_z-positions[1].map_z)>=8);
  assert.deepEqual(sql.prepare("SELECT map_region,map_slot,map_x,map_z FROM kingdoms WHERE id=?").get(legacy),old);
  assert.equal(await ensureKingdom(env,"beta_a"),a);
  for(const id of [a,b]){
   const k=sql.prepare("SELECT map_x,map_z FROM kingdoms WHERE id=?").get(id);
   const t=sql.prepare("SELECT x,z,map_region FROM world_territories WHERE territory_key=?").get("kingdom_castle_"+id);
   assert.deepEqual([t.x,t.z,t.map_region],[k.map_x,k.map_z,1]);
  }
 }finally{sql.close()}
});

test("beta placement skips the imperial throne and its immediate surroundings",async()=>{
 const {sql,env}=fixture();
 try{
  env.ENVIRONMENT="beta";
  const legacy=await ensureKingdom(env,"legacy_throne_test");
  // Advance allocation to the center row without filling hundreds of players.
  sql.prepare("UPDATE kingdoms SET map_slot=209,map_x=-5,map_z=0 WHERE id=?").run(legacy);
  sql.prepare("UPDATE world_territories SET x=-5,z=0 WHERE owner_kingdom_id=?").run(legacy);
  const newId=await ensureKingdom(env,"new_throne_test");
  const p=sql.prepare("SELECT map_slot,map_x,map_z FROM kingdoms WHERE id=?").get(newId);
  assert.ok(p.map_slot>=212);
  assert.ok(Math.abs(p.map_x)>=10||Math.abs(p.map_z)>=10);
  assert.deepEqual([sql.prepare("SELECT map_x FROM kingdoms WHERE id=?").get(legacy).map_x,sql.prepare("SELECT map_z FROM kingdoms WHERE id=?").get(legacy).map_z],[-5,0]);
 }finally{sql.close()}
});

test("beta opens a clear row when every candidate slot is occupied",async()=>{
 const {sql,env}=fixture();
 try{
  env.ENVIRONMENT="beta";
  sql.exec(`
   WITH RECURSIVE slots(n) AS (VALUES(0) UNION ALL SELECT n+1 FROM slots WHERE n<127)
   INSERT INTO resource_nodes(map_x,map_y) SELECT ((n%20)-10)*5,(n/20-10)*5 FROM slots;
   INSERT INTO world_monsters VALUES(1,-50,40),(2,-50,45);
  `);
  const ids=await Promise.all([ensureKingdom(env,"overflow_a"),ensureKingdom(env,"overflow_b")]);
  const positions=ids.map(id=>sql.prepare("SELECT map_region,map_slot,map_x,map_z FROM kingdoms WHERE id=?").get(id));
  assert.deepEqual(positions.map(({map_region,map_slot,map_x,map_z})=>[map_region,map_slot,map_x,map_z]),[[1,400,-50,50],[1,402,-40,50]]);
  assert.equal(await ensureKingdom(env,"overflow_a"),ids[0]);
 }finally{sql.close()}
});

test("production with canonical disabled preserves realm routing and rejects too-close new castle positions",async()=>{
 const {sql,env}=fixture();
 try{
  Object.assign(env,{ENVIRONMENT:"production",PRODUCTION_CANONICAL_WORLD_ENABLED:"false",PRODUCTION_WORLD_COORDINATES_VERIFIED:"false"});
  const realmOne=await ensureKingdom(env,"original_realm");
  sql.exec("INSERT INTO realm_openings(realm_id) VALUES(2),(3)");
  const [a,b,c]=await Promise.all(["legacy_a","legacy_b","legacy_c"].map(player=>ensureKingdom(env,player)));
  assert.equal(new Set([a,b,c]).size,3);
  const coordinates=sql.prepare("SELECT map_region,map_x,map_z FROM kingdoms WHERE id=?");
  const one=coordinates.get(realmOne), first=coordinates.get(a);
  assert.deepEqual([one.map_region,one.map_x,one.map_z],[1,first.map_x,first.map_z]);
  for(const id of [a,b,c]){
   const p=coordinates.get(id);
   assert.equal(p.map_region,3);
   const t=sql.prepare("SELECT x,z,map_region FROM world_territories WHERE territory_key=?").get("kingdom_castle_"+id);
   assert.deepEqual([t.x,t.z,t.map_region],[p.map_x,p.map_z,3]);
  }
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM kingdoms a JOIN kingdoms b ON a.id<b.id AND a.map_region=b.map_region AND ABS(a.map_x-b.map_x)<8 AND ABS(a.map_z-b.map_z)<8").get().n,0);
  assert.equal(await ensureKingdom(env,"legacy_a"),a);
  assert.deepEqual(coordinates.get(realmOne),one);
 }finally{sql.close()}
});

test("legacy placement falls back beyond the last row when all 128 candidates are blocked",async()=>{
 const {sql,env}=fixture();
 try{
  // Simulate imported castles whose legacy slots do not describe their positions.
  sql.exec(`
   WITH RECURSIVE n(i) AS (VALUES(0) UNION ALL SELECT i+1 FROM n WHERE i<127)
   INSERT INTO kingdoms(id,map_region,map_slot,map_x,map_z)
   SELECT i+1,1,i-128,((i%20)-10)*5,(i/20-10)*5 FROM n;
  `);
  const id=await ensureKingdom(env,"legacy_overflow");
  const p=sql.prepare("SELECT map_region,map_slot,map_x,map_z FROM kingdoms WHERE id=?").get(id);
  assert.equal(p.map_region,1);
  assert.ok(p.map_slot>127);
  const near=sql.prepare("SELECT COUNT(*) AS n FROM kingdoms WHERE id<>? AND map_region=? AND ABS(map_x-?)<8 AND ABS(map_z-?)<8").get(id,p.map_region,p.map_x,p.map_z);
  assert.equal(near.n,0);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM kingdoms WHERE map_slot<0").get().n,128);
 }finally{sql.close()}
});


test("canonical foundation crosses 700 and 1000 registered castles without opening additional realms or thrones",async()=>{
 const {sql,env}=fixture();
 try{
  Object.assign(env,{ENVIRONMENT:"production",PRODUCTION_CANONICAL_WORLD_ENABLED:"true",PRODUCTION_WORLD_COORDINATES_VERIFIED:"true"});
  const seedUntil=target=>{
   const insert=sql.prepare("INSERT INTO kingdoms(player_id,map_region,map_slot,map_x,map_z) VALUES(?,1,?,0,?)");
   while(count(sql,"kingdoms")<target){const n=count(sql,"kingdoms");insert.run(10000+n,10000+n,100000+10*n);}
  };
  for(const target of [699,899,999]){
   seedUntil(target);
   const id=await ensureKingdom(env,"canonical_threshold_"+target);
   assert.equal(count(sql,"kingdoms"),target+1);
   assert.equal(sql.prepare("SELECT map_region FROM kingdoms WHERE id=?").get(id).map_region,1);
   assert.deepEqual(sql.prepare("SELECT realm_id FROM realm_openings ORDER BY realm_id").all().map(r=>r.realm_id),[1]);
   assert.deepEqual(sql.prepare("SELECT realm_id FROM realm_thrones ORDER BY realm_id").all().map(r=>r.realm_id),[1]);
   assert.deepEqual(sql.prepare("SELECT territory_key FROM world_territories WHERE territory_key LIKE 'royal_throne_%'").all().map(r=>r.territory_key),["royal_throne_1"]);
  }
 }finally{sql.close();}
});
