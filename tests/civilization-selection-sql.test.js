import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFile} from "node:fs/promises";
import {selectCivilization,readCivilizationState,inspectCivilizationSchema} from "../civilization-state.js";
const legacySchema=await readFile(new URL("../migrations/0054_civilization_selection.sql",import.meta.url),"utf8");
const expansion=await readFile(new URL("../migrations/0055_civilization_five_catalog.sql",import.meta.url),"utf8");
const schema=legacySchema.replaceAll("'aurendal','valeforte','celestia'","'aurendal','valeforte','celestia','drakoria','saharim'");
const expeditionSchema=await readFile(new URL("../migrations/0051_resource_expeditions.sql",import.meta.url),"utf8");
const day7=604800,first=1000,after=first+day7;
function fixture(){
 const sql=new DatabaseSync(":memory:");
 sql.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE kingdoms(id INTEGER PRIMARY KEY);
 INSERT INTO kingdoms VALUES(1),(2);
 CREATE TABLE marches(kingdom_id INTEGER,status TEXT);
 CREATE TABLE rallies(id TEXT PRIMARY KEY,leader_kingdom_id INTEGER,status TEXT);
 CREATE TABLE rally_reinforcements(rally_id TEXT,kingdom_id INTEGER);
 CREATE TABLE resource_nodes(id TEXT PRIMARY KEY,occupied_by INTEGER,garrison_json TEXT NOT NULL DEFAULT '{}');
 INSERT INTO resource_nodes(id) VALUES('node1');
 CREATE TABLE inventory_items(kingdom_id INTEGER,item_key TEXT,quantity INTEGER CHECK(quantity>=0),PRIMARY KEY(kingdom_id,item_key));
 INSERT INTO inventory_items VALUES(1,'civilization_decree',2),(2,'civilization_decree',1);
 CREATE TABLE kingdom_events(kingdom_id INTEGER,event_type TEXT,payload_json TEXT);
 `);
 sql.exec(expeditionSchema);sql.exec(legacySchema);sql.exec(expansion);
 const db={prepare(query){return {bind(...args){return {
 first:async()=>sql.prepare(query).get(...args),
 all:async()=>({results:sql.prepare(query).all(...args)}),
 execute:()=>({meta:{changes:Number(sql.prepare(query).run(...args).changes)}})
 };}};},async batch(statements){sql.exec("BEGIN");try{const results=statements.map(s=>s.execute());sql.exec("COMMIT");return results;}catch(e){sql.exec("ROLLBACK");throw e;}}};
 return {sql,db};
}
const choose=(db,id="aurendal",revision=0,now=first,kingdomId=1)=>selectCivilization(db,kingdomId,{civilizationId:id,expectedRevision:revision,confirm:true},now);
const balance=(sql,id=1)=>sql.prepare("SELECT quantity FROM inventory_items WHERE kingdom_id=?").get(id).quantity;
const events=sql=>sql.prepare("SELECT COUNT(*) AS n FROM kingdom_events").get().n;
test("first choice is free; simultaneous revision retries debit exactly once after cooldown",async()=>{
 const {sql,db}=fixture();try{
  assert.equal((await choose(db)).ok,true);assert.equal(balance(sql),2);
  assert.equal((await choose(db,"celestia",0)).ok,false);
  assert.equal((await choose(db,"valeforte",1,after-1)).ok,false);
  const results=await Promise.all([choose(db,"valeforte",1,after),choose(db,"celestia",1,after)]);
  assert.equal(results.filter(r=>r.ok).length,1);assert.equal(balance(sql),1);assert.equal(balance(sql,2),1);
  const view=await readCivilizationState(db,1,after);
  assert.equal(view.revision,2);assert.equal(view.nextChangeAt,after+day7);assert.equal(view.liveCombatEnabled,false);assert.equal(events(sql),2);
 }finally{sql.close();}
});
test("marches, return expeditions, rally reinforcements and occupied garrisons block switching",async()=>{
 const {sql,db}=fixture();try{
  assert.equal((await choose(db)).ok,true);
  const blocks=[
   ["INSERT INTO marches VALUES(1,'marching')","DELETE FROM marches"],
   ["INSERT INTO resource_expeditions(id,kingdom_id,node_id,request_id,units_json,origin_x,origin_z,target_x,target_z,phase,phase_started_at,phase_due_at) VALUES('a',1,'node1','req','{}',0,0,1,1,'returning',100,200)","DELETE FROM resource_expeditions"],
   ["INSERT INTO rallies VALUES('r',2,'gathering'); INSERT INTO rally_reinforcements VALUES('r',1)","DELETE FROM rally_reinforcements; DELETE FROM rallies"],
   ["UPDATE resource_nodes SET occupied_by=1,garrison_json='{\"militia\":5}'","UPDATE resource_nodes SET occupied_by=NULL,garrison_json='{}'"],
   ["UPDATE resource_nodes SET occupied_by=2,garrison_json='{\"owners\":{\"1\":{\"militia\":5}}}'","UPDATE resource_nodes SET occupied_by=NULL,garrison_json='{}'"]
  ];
  for(const [on,off] of blocks){sql.exec(on);assert.equal((await readCivilizationState(db,1,after)).idle,false);assert.equal((await choose(db,"celestia",1,after)).ok,false);assert.equal(balance(sql),2);assert.equal(events(sql),1);sql.exec(off);}
  assert.equal((await choose(db,"celestia",1,after)).ok,true);
 }finally{sql.close();}
});
test("failure to record change rolls back selection and decree debit",async()=>{
 const {sql,db}=fixture();try{
  await choose(db);sql.exec("CREATE TRIGGER reject_change BEFORE INSERT ON kingdom_events WHEN NEW.event_type='civilization_changed' BEGIN SELECT RAISE(ABORT,'event failure'); END;");
  await assert.rejects(choose(db,"valeforte",1,after),/event failure/);
  assert.equal(balance(sql),2);assert.equal(events(sql),1);
  assert.equal((await readCivilizationState(db,1,after)).selected,"aurendal");
  sql.exec("DROP TRIGGER reject_change; UPDATE inventory_items SET quantity=0 WHERE kingdom_id=1");
  assert.equal((await choose(db,"valeforte",1,after)).ok,false);
  assert.equal((await readCivilizationState(db,1,after)).revision,1);
 }finally{sql.close();}
});

test("civilization readiness accepts canonical 0055 and rejects missing economic or ownership constraints",async()=>{
 const variants=[
  schema.replace(" CHECK(revision>=1)",""),
  schema.replace(" CHECK(changed_at>=0)",""),
  schema.replace(" CHECK(popularity>=0)",""),
  schema.replace(" CHECK(civilization_id IN ('aurendal','valeforte','celestia','drakoria','saharim'))",""),
  schema.replace(" REFERENCES kingdoms(id) ON DELETE CASCADE",""),
  schema.replace("PRIMARY KEY(kingdom_id,civilization_id)","UNIQUE(kingdom_id,civilization_id)"),
  schema.replace("ON DELETE CASCADE","ON DELETE RESTRICT")
 ];
 for(const [i,ddl] of [schema,...variants].entries()){
  if(i>0)assert.notEqual(ddl,schema);
  const sql=new DatabaseSync(":memory:");
  try{
   sql.exec("PRAGMA foreign_keys=ON; CREATE TABLE kingdoms(id INTEGER PRIMARY KEY);");
   const db={prepare(query){return {async all(){return {results:sql.prepare(query).all()};}};}};
   assert.equal(await inspectCivilizationSchema(db),false);
   sql.exec(ddl);
   assert.equal(await inspectCivilizationSchema(db),i===0);
  }finally{sql.close();}
 }
 assert.equal(await inspectCivilizationSchema({prepare(){throw Error("unavailable");}}),false);
});


test("0055 preserves selection, revision and popularity from 0054 and admits both new choices",async()=>{
 const sql=new DatabaseSync(":memory:");try{
  sql.exec("PRAGMA foreign_keys=ON; CREATE TABLE kingdoms(id INTEGER PRIMARY KEY); INSERT INTO kingdoms VALUES(1),(2),(3);");
  sql.exec(legacySchema);
  sql.exec("INSERT INTO kingdom_civilization VALUES(1,\'aurendal\',42,3); INSERT INTO civilization_progress VALUES(1,\'celestia\',17);");
  const db={prepare(query){return {async all(){return {results:sql.prepare(query).all()};}};}};
  assert.equal(await inspectCivilizationSchema(db),false);
  sql.exec(expansion);
  assert.equal(await inspectCivilizationSchema(db),true);
  assert.deepEqual({...sql.prepare("SELECT * FROM kingdom_civilization WHERE kingdom_id=1").get()},{kingdom_id:1,civilization_id:"aurendal",changed_at:42,revision:3});
  assert.equal(sql.prepare("SELECT popularity FROM civilization_progress WHERE kingdom_id=1").get().popularity,17);
  sql.exec("INSERT INTO kingdom_civilization VALUES(2,\'drakoria\',42,1),(3,\'saharim\',42,1);");
  assert.throws(()=>sql.exec("INSERT INTO civilization_progress VALUES(1,\'unknown\',0)"),/CHECK/);
  assert.deepEqual(sql.prepare("PRAGMA foreign_key_check").all(),[]);
 }finally{sql.close();}
});

test("both added civilizations use the same free choice and replay protection",async()=>{
 const {sql,db}=fixture();try{
  assert.equal((await choose(db,"drakoria",0,first,1)).ok,true);
  assert.equal((await choose(db,"saharim",0,first,2)).ok,true);
  assert.equal((await choose(db,"saharim",0,first,1)).ok,false);
  assert.equal(balance(sql,1),2);assert.equal(balance(sql,2),1);
  assert.equal((await readCivilizationState(db,1,first)).civilizations.length,5);
 }finally{sql.close();}
});
