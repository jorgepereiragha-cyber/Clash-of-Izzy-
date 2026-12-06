import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {expeditionAccountingEnabled,expeditionSlotSuffix,expeditionTroopSuffix} from "../resource-expedition-accounting.js";
import {readFile} from "node:fs/promises";
import {dispatchResourceExpedition,canonicalExpeditionUnits,advanceResourceExpeditionArrivals,recallEmptyResourceExpedition,settleEmptyResourceExpedition,settleLoadedResourceExpedition,harvestResourceExpedition,reconcileKingdomResourceExpeditions,listKingdomResourceExpeditions,reconcileDueResourceExpeditions} from "../resource-expeditions.js";
const schema=await readFile(new URL("../migrations/0051_resource_expeditions.sql",import.meta.url),"utf8");
const req="00000000-0000-4000-8000-000000000001";
const req2="00000000-0000-4000-8000-000000000002";
function fixture(){
 const sql=new DatabaseSync(":memory:");
 sql.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE kingdoms(id INTEGER PRIMARY KEY,map_x INTEGER,map_z INTEGER);
 CREATE TABLE resource_nodes(id TEXT PRIMARY KEY,map_x INTEGER,map_y INTEGER,occupied_by INTEGER,reserved_by_rally TEXT);
 CREATE TABLE army_units(kingdom_id INTEGER,unit_type TEXT,tier INTEGER,quantity INTEGER,PRIMARY KEY(kingdom_id,unit_type,tier));
 CREATE TABLE marches(kingdom_id INTEGER,status TEXT);
 INSERT INTO kingdoms VALUES(1,1000,0),(2,0,0);
 INSERT INTO resource_nodes VALUES('node_001',0,0,NULL,NULL),('node_002',50,50,NULL,NULL);
 INSERT INTO army_units VALUES(1,'militia',1,10),(1,'archer',1,10),(2,'militia',1,10);`);
 sql.exec(`ALTER TABLE kingdoms ADD COLUMN food INTEGER NOT NULL DEFAULT 0;
 ALTER TABLE kingdoms ADD COLUMN wood INTEGER NOT NULL DEFAULT 0;
 ALTER TABLE kingdoms ADD COLUMN stone INTEGER NOT NULL DEFAULT 0;
 ALTER TABLE kingdoms ADD COLUMN iron INTEGER NOT NULL DEFAULT 0;
 -- This fixture models a warehouse with room for multiple 5M shipments.
 ALTER TABLE kingdoms ADD COLUMN food_capacity INTEGER NOT NULL DEFAULT 20000000;
 ALTER TABLE kingdoms ADD COLUMN wood_capacity INTEGER NOT NULL DEFAULT 20000000;
 ALTER TABLE kingdoms ADD COLUMN stone_capacity INTEGER NOT NULL DEFAULT 20000000;
 ALTER TABLE kingdoms ADD COLUMN iron_capacity INTEGER NOT NULL DEFAULT 20000000;
 ALTER TABLE kingdoms ADD COLUMN updated_at TEXT;
 CREATE TABLE resource_ledger(kingdom_id INTEGER,resource TEXT,amount INTEGER,reason TEXT);`);
 sql.exec(`ALTER TABLE resource_nodes ADD COLUMN node_type TEXT NOT NULL DEFAULT 'forest';
 ALTER TABLE resource_nodes ADD COLUMN current_resources INTEGER NOT NULL DEFAULT 80;
 ALTER TABLE resource_nodes ADD COLUMN max_resources INTEGER NOT NULL DEFAULT 100;
 ALTER TABLE resource_nodes ADD COLUMN regen_rate INTEGER NOT NULL DEFAULT 0;
 ALTER TABLE resource_nodes ADD COLUMN last_regen INTEGER NOT NULL DEFAULT 100;`);
 sql.exec(schema);
 const db={
  prepare(query){
   return {bind(...args){
    return {
     first:async()=>sql.prepare(query).get(...args),
     all:async()=>({results:sql.prepare(query).all(...args)}),
     run:async()=>({meta:{changes:Number(sql.prepare(query).run(...args).changes)}}),
     execute:()=>({meta:{changes:Number(sql.prepare(query).run(...args).changes)}})
    };
   }};
  },
 async batch(statements){sql.exec("BEGIN");try{const result=statements.map(s=>s.execute());sql.exec("COMMIT");return result}catch(e){sql.exec("ROLLBACK");throw e;}}};
 return {sql,db};
}
const dispatch=(db,overrides={})=>dispatchResourceExpedition(db,{kingdomId:1,nodeId:"node_001",requestId:req,units:{militia:5},capacity:10,maxSlots:1,now:100,...overrides});
test("expedition dispatch debits once, reserves the same node as rallies and uses real castle coordinates",async()=>{
 const {sql,db}=fixture();
 try{
  const first=await dispatch(db);assert.equal(first.ok,true);
  assert.equal(sql.prepare("SELECT phase_due_at FROM resource_expeditions").get().phase_due_at,200);
  assert.equal(sql.prepare("SELECT reserved_by_rally FROM resource_nodes WHERE id='node_001'").get().reserved_by_rally,"expedition:"+first.id);
  assert.equal((await dispatch(db)).replayed,true);
  assert.equal((await dispatch(db,{units:{militia:4}})).code,"REQUEST_CONFLICT");
  assert.equal((await dispatch(db,{kingdomId:2})).ok,false);
  assert.equal((await dispatch(db,{nodeId:"node_002",requestId:req2})).ok,false);
  assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=1 AND unit_type='militia'").get().quantity,5);
  assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=2").get().quantity,10);
 }finally{sql.close();}
});
test("insufficient troops and existing legacy reservations block dispatch without partial debit",async()=>{
 const {sql,db}=fixture();
 try{
  assert.equal((await dispatch(db,{units:{archer:1,militia:11},capacity:20})).ok,false);
  sql.exec("UPDATE resource_nodes SET reserved_by_rally='legacy-rally' WHERE id='node_001'");
  assert.equal((await dispatch(db)).ok,false);
  assert.equal(sql.prepare("SELECT SUM(quantity) AS n FROM army_units WHERE kingdom_id=1").get().n,20);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM resource_expeditions").get().n,0);
 }finally{sql.close();}
});
test("canonical expedition formations reject invalid keys, amounts and capacity",()=>{
 assert.equal(canonicalExpeditionUnits({archer:2,militia:1},3).json,'{"militia":1,"archer":2}');
 for(const value of [{unknown:1},{militia:0},{militia:1.5},{militia:4},JSON.parse('{"__proto__":1}')])assert.equal(canonicalExpeditionUnits(value,3),null);
});

test("accepted expeditions replay after a capacity reduction without another debit",async()=>{
 const {sql,db}=fixture();
 try{
  const first=await dispatch(db);assert.equal(first.ok,true);
  const retry=await dispatch(db,{capacity:3});
  assert.equal(retry.replayed,true);assert.equal(retry.id,first.id);
  assert.equal((await dispatch(db,{capacity:3,units:{militia:4}})).code,"REQUEST_CONFLICT");
  assert.equal((await dispatch(db,{capacity:3,nodeId:"node_002",requestId:req2,maxSlots:2})).code,"INVALID_FORMATION");
  assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=1 AND unit_type='militia'").get().quantity,5);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM resource_expeditions").get().n,1);
 }finally{sql.close();}
});

test("due arrival retains reservation, uses authoritative arrival time and advances exactly once",async()=>{
 const {sql,db}=fixture();
 try{
  const first=await dispatch(db);assert.equal(first.ok,true);
  assert.equal(await advanceResourceExpeditionArrivals(db,{now:199}),0);
  assert.equal(await advanceResourceExpeditionArrivals(db,{now:250}),1);
  assert.equal(await advanceResourceExpeditionArrivals(db,{now:250}),0);
  const row=sql.prepare("SELECT phase,phase_started_at,phase_due_at,revision,cargo_amount FROM resource_expeditions").get();
  assert.equal(row.phase,"gathering");assert.equal(row.phase_started_at,200);
  assert.equal(row.phase_due_at,null);assert.equal(row.revision,1);assert.equal(row.cargo_amount,0);
  assert.equal(sql.prepare("SELECT reserved_by_rally FROM resource_nodes WHERE id='node_001'").get().reserved_by_rally,"expedition:"+first.id);
  assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=1 AND unit_type='militia'").get().quantity,5);
 }finally{sql.close();}
});
test("due arrival does not advance or refund when reservation or coordinates changed",async()=>{
 const {sql,db}=fixture();
 try{
  assert.equal((await dispatch(db)).ok,true);
  sql.exec("UPDATE resource_nodes SET reserved_by_rally='another' WHERE id='node_001'");
  assert.equal(await advanceResourceExpeditionArrivals(db,{now:250}),0);
  sql.exec("UPDATE resource_nodes SET reserved_by_rally='expedition:'||(SELECT id FROM resource_expeditions),map_x=1 WHERE id='node_001'");
  assert.equal(await advanceResourceExpeditionArrivals(db,{now:250}),0);
  assert.equal(sql.prepare("SELECT phase FROM resource_expeditions").get().phase,"outbound");
  assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=1 AND unit_type='militia'").get().quantity,5);
  await assert.rejects(advanceResourceExpeditionArrivals(db,{now:250,limit:51}),RangeError);
 }finally{sql.close();}
});

test("empty recall releases only its own node and returns troops once after the deadline",async()=>{
 const {sql,db}=fixture();
 try{
  const first=await dispatch(db,{units:{militia:5,archer:2}});assert.equal(first.ok,true);
  assert.equal((await recallEmptyResourceExpedition(db,{kingdomId:2,id:first.id,now:130})).code,"NOT_FOUND");
  const recalled=await recallEmptyResourceExpedition(db,{kingdomId:1,id:first.id,now:130});
  assert.equal(recalled.ok,true);
  assert.equal((await recallEmptyResourceExpedition(db,{kingdomId:1,id:first.id,now:131})).replayed,true);
  assert.equal(sql.prepare("SELECT reserved_by_rally FROM resource_nodes WHERE id='node_001'").get().reserved_by_rally,null);
  const row=sql.prepare("SELECT phase,phase_due_at FROM resource_expeditions").get();
  assert.equal(row.phase,"returning");assert.equal(row.phase_due_at,230);
  assert.equal((await settleEmptyResourceExpedition(db,{kingdomId:1,id:first.id,now:229})).code,"RETURN_BLOCKED");
  assert.equal(sql.prepare("SELECT SUM(quantity) AS n FROM army_units WHERE kingdom_id=1").get().n,13);
  assert.equal((await settleEmptyResourceExpedition(db,{kingdomId:1,id:first.id,now:230})).ok,true);
  assert.equal((await settleEmptyResourceExpedition(db,{kingdomId:1,id:first.id,now:231})).replayed,true);
  assert.equal(sql.prepare("SELECT SUM(quantity) AS n FROM army_units WHERE kingdom_id=1").get().n,20);
  assert.equal(sql.prepare("SELECT phase FROM resource_expeditions").get().phase,"completed");
 }finally{sql.close();}
});
test("empty recall refuses a lost reservation and empty settlement never consumes cargo",async()=>{
 const {sql,db}=fixture();
 try{
  const first=await dispatch(db);assert.equal(first.ok,true);
  sql.exec("UPDATE resource_nodes SET reserved_by_rally='other' WHERE id='node_001'");
  assert.equal((await recallEmptyResourceExpedition(db,{kingdomId:1,id:first.id,now:130})).code,"RECALL_BLOCKED");
  sql.exec("UPDATE resource_expeditions SET phase='returning',phase_started_at=130,phase_due_at=230,cargo_resource='wood',cargo_amount=5000000");
  assert.equal((await settleEmptyResourceExpedition(db,{kingdomId:1,id:first.id,now:230})).code,"RETURN_BLOCKED");
  assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=1 AND unit_type='militia'").get().quantity,5);
 }finally{sql.close();}
});

test("loaded return credits persisted cargo and restores troops exactly once after arrival",async()=>{
 const {sql,db}=fixture();
 try{
  const first=await dispatch(db);assert.equal(first.ok,true);
  sql.exec("UPDATE resource_nodes SET reserved_by_rally=NULL WHERE id='node_001'; UPDATE resource_expeditions SET phase='returning',phase_started_at=130,phase_due_at=230,cargo_resource='wood',cargo_amount=5000000");
  assert.equal((await settleLoadedResourceExpedition(db,{kingdomId:2,id:first.id,now:230})).code,"NOT_FOUND");
  assert.equal((await settleLoadedResourceExpedition(db,{kingdomId:1,id:first.id,now:229})).code,"RETURN_BLOCKED");
  assert.equal(sql.prepare("SELECT wood FROM kingdoms WHERE id=1").get().wood,0);
  const result=await settleLoadedResourceExpedition(db,{kingdomId:1,id:first.id,now:230});
  assert.equal(result.ok,true);assert.equal(result.amount,5000000);
  assert.equal((await settleLoadedResourceExpedition(db,{kingdomId:1,id:first.id,now:231})).replayed,true);
  assert.equal(sql.prepare("SELECT wood FROM kingdoms WHERE id=1").get().wood,5000000);
  assert.equal(sql.prepare("SELECT wood FROM kingdoms WHERE id=2").get().wood,0);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM resource_ledger").get().n,1);
  assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=1 AND unit_type='militia'").get().quantity,10);
 }finally{sql.close();}
});
test("loaded return rolls back phase, balance and army if ledger write fails",async()=>{
 const {sql,db}=fixture();
 try{
  const first=await dispatch(db);assert.equal(first.ok,true);
  sql.exec("UPDATE resource_nodes SET reserved_by_rally=NULL WHERE id='node_001'; UPDATE resource_expeditions SET phase='returning',phase_started_at=130,phase_due_at=230,cargo_resource='wood',cargo_amount=5000000; CREATE TRIGGER fail_ledger BEFORE INSERT ON resource_ledger BEGIN SELECT RAISE(ABORT,'ledger failure'); END;");
  await assert.rejects(settleLoadedResourceExpedition(db,{kingdomId:1,id:first.id,now:230}),/ledger failure/);
  assert.equal(sql.prepare("SELECT phase FROM resource_expeditions").get().phase,"returning");
  assert.equal(sql.prepare("SELECT wood FROM kingdoms WHERE id=1").get().wood,0);
  assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=1 AND unit_type='militia'").get().quantity,5);
 }finally{sql.close();}
});

for(const environment of ["beta","preview"]) test(environment+" harvest requires arrival, consumes node once and credits only at home",async()=>{
 const {sql,db}=fixture();
 const env={DB:db,ENVIRONMENT:environment,...(environment==="beta"?{BETA_GATHERING_5M_ENABLED:"true"}:{PREVIEW_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED:"true",PREVIEW_GATHERING_5M_ENABLED:"true"})};
 try{
  const first=await dispatch(db);assert.equal(first.ok,true);
  const args={kingdomId:1,id:first.id,now:200};
  assert.equal((await harvestResourceExpedition({...env,ENVIRONMENT:"production"},args)).code,"DISABLED");
  assert.equal((await harvestResourceExpedition(env,args)).code,"HARVEST_BLOCKED");
  assert.equal(await advanceResourceExpeditionArrivals(db,{now:200}),1);
  assert.equal((await harvestResourceExpedition(env,{...args,kingdomId:2})).code,"NOT_FOUND");
  sql.exec("UPDATE resource_nodes SET current_resources=79 WHERE id='node_001'");
  assert.equal((await harvestResourceExpedition(env,args)).code,"NOT_READY");
  sql.exec("UPDATE resource_nodes SET current_resources=80 WHERE id='node_001'");
  const result=await harvestResourceExpedition(env,args);assert.equal(result.ok,true);assert.equal(result.amount,5000000);
  assert.equal((await harvestResourceExpedition(env,args)).replayed,true);
  assert.equal(sql.prepare("SELECT current_resources FROM resource_nodes WHERE id='node_001'").get().current_resources,0);
  assert.equal(sql.prepare("SELECT reserved_by_rally FROM resource_nodes WHERE id='node_001'").get().reserved_by_rally,null);
  assert.equal(sql.prepare("SELECT wood FROM kingdoms WHERE id=1").get().wood,0);
  assert.equal((await settleLoadedResourceExpedition(db,{kingdomId:1,id:first.id,now:299})).code,"RETURN_BLOCKED");
  assert.equal((await settleLoadedResourceExpedition(db,{kingdomId:1,id:first.id,now:300})).ok,true);
  assert.equal(sql.prepare("SELECT wood FROM kingdoms WHERE id=1").get().wood,5000000);
  assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=1 AND unit_type='militia'").get().quantity,10);
 }finally{sql.close();}
});
test("harvest rollback preserves gathering and stock if node update fails",async()=>{
 const {sql,db}=fixture();
 try{
  const first=await dispatch(db);assert.equal(first.ok,true);
  assert.equal(await advanceResourceExpeditionArrivals(db,{now:200}),1);
  sql.exec("CREATE TRIGGER fail_harvest BEFORE UPDATE ON resource_nodes BEGIN SELECT RAISE(ABORT,'harvest failure'); END;");
  await assert.rejects(harvestResourceExpedition({DB:db,ENVIRONMENT:"beta",BETA_GATHERING_5M_ENABLED:"true"},{kingdomId:1,id:first.id,now:200}),/harvest failure/);
  assert.equal(sql.prepare("SELECT phase FROM resource_expeditions").get().phase,"gathering");
  assert.equal(sql.prepare("SELECT current_resources FROM resource_nodes WHERE id='node_001'").get().current_resources,80);
  assert.equal(sql.prepare("SELECT wood FROM kingdoms WHERE id=1").get().wood,0);
 }finally{sql.close();}
});


test("realm reconciliation is bounded, advances only that realm and settles once",async()=>{
 const {sql,db}=fixture();
 try{
  const a=await dispatch(db);assert.equal(a.ok,true);
  const b=await dispatch(db,{kingdomId:2,nodeId:"node_002",requestId:req2});assert.equal(b.ok,true);
  assert.deepEqual(await reconcileKingdomResourceExpeditions(db,{kingdomId:1,now:200,limit:1}),{arrivals:1,completed:0,recovered:0,deferred:0,errors:0});
  assert.equal(sql.prepare("SELECT phase FROM resource_expeditions WHERE kingdom_id=2").get().phase,"outbound");
  assert.equal((await recallEmptyResourceExpedition(db,{kingdomId:1,id:a.id,now:200})).ok,true);
  assert.equal((await reconcileKingdomResourceExpeditions(db,{kingdomId:1,now:299})).completed,0);
  assert.equal((await reconcileKingdomResourceExpeditions(db,{kingdomId:1,now:300})).completed,1);
  assert.equal((await reconcileKingdomResourceExpeditions(db,{kingdomId:1,now:301})).completed,0);
  assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=1 AND unit_type='militia'").get().quantity,10);
  assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=2 AND unit_type='militia'").get().quantity,5);
  await assert.rejects(reconcileKingdomResourceExpeditions(db,{kingdomId:0,now:300}),/Invalid expedition/);
  await assert.rejects(reconcileKingdomResourceExpeditions(db,{kingdomId:1,now:300,limit:11}),/Invalid expedition/);
 }finally{sql.close();}
});

test("reconciliation reports failed settlement without losing cargo or troops",async()=>{
 const {sql,db}=fixture();
 try{
  const a=await dispatch(db);assert.equal(a.ok,true);
  await reconcileKingdomResourceExpeditions(db,{kingdomId:1,now:200});
  assert.equal((await harvestResourceExpedition({DB:db,ENVIRONMENT:"beta",BETA_GATHERING_5M_ENABLED:"true"},{kingdomId:1,id:a.id,now:200})).ok,true);
  sql.exec("CREATE TRIGGER fail_ledger BEFORE INSERT ON resource_ledger BEGIN SELECT RAISE(ABORT,'ledger failure'); END;");
  assert.equal((await reconcileKingdomResourceExpeditions(db,{kingdomId:1,now:300})).errors,1);
  assert.equal(sql.prepare("SELECT phase FROM resource_expeditions").get().phase,"returning");
  assert.equal(sql.prepare("SELECT wood FROM kingdoms WHERE id=1").get().wood,0);
  sql.exec("DROP TRIGGER fail_ledger");
  assert.equal((await reconcileKingdomResourceExpeditions(db,{kingdomId:1,now:301})).completed,1);
  assert.equal(sql.prepare("SELECT wood FROM kingdoms WHERE id=1").get().wood,5000000);
 }finally{sql.close();}
});


test("private expedition projection reverses return routes and excludes other realms and finished journeys",async()=>{
 const {sql,db}=fixture();
 try{
  const a=await dispatch(db);assert.equal(a.ok,true);
  assert.equal((await dispatch(db,{kingdomId:2,nodeId:"node_002",requestId:req2})).ok,true);
  const outgoing=await listKingdomResourceExpeditions(db,{kingdomId:1});
  assert.equal(outgoing.length,1);assert.equal(outgoing[0].id,a.id);
  assert.deepEqual(outgoing[0].units,{militia:5});
  assert.deepEqual(outgoing[0].origin,{x:1000,z:0});assert.deepEqual(outgoing[0].destination,{x:0,z:0});
  for(const key of ["request_id","units_json","kingdom_id","reserved_by_rally"])assert.equal(Object.hasOwn(outgoing[0],key),false);
  await reconcileKingdomResourceExpeditions(db,{kingdomId:1,now:200});
  const [gathering]=await listKingdomResourceExpeditions(db,{kingdomId:1});
  assert.equal(gathering.phase,"gathering");assert.equal(gathering.dueAt,null);assert.deepEqual(gathering.origin,gathering.destination);
  assert.equal((await harvestResourceExpedition({DB:db,ENVIRONMENT:"beta",BETA_GATHERING_5M_ENABLED:"true"},{kingdomId:1,id:a.id,now:200})).ok,true);
  const [returning]=await listKingdomResourceExpeditions(db,{kingdomId:1});
  assert.deepEqual(returning.origin,{x:0,z:0});assert.deepEqual(returning.destination,{x:1000,z:0});assert.equal(returning.cargoAmount,5000000);
  assert.equal(returning.dueAt,300);
  assert.deepEqual(returning.units,{militia:5});
  await reconcileKingdomResourceExpeditions(db,{kingdomId:1,now:300});
  assert.deepEqual(await listKingdomResourceExpeditions(db,{kingdomId:1}),[]);
  const other=await listKingdomResourceExpeditions(db,{kingdomId:2});
  assert.equal(other.length,1);assert.notEqual(other[0].id,a.id);
  sql.prepare("UPDATE resource_expeditions SET units_json=? WHERE kingdom_id=2").run('{"forged":999}');
  const [invalidFormation]=await listKingdomResourceExpeditions(db,{kingdomId:2});
  assert.equal(invalidFormation.units,null);assert.equal(invalidFormation.id,other[0].id);
  await assert.rejects(listKingdomResourceExpeditions(db,{kingdomId:0}),/Invalid expedition/);
  await assert.rejects(listKingdomResourceExpeditions(db,{kingdomId:1,limit:21}),/Invalid expedition/);
 }finally{sql.close();}
});


test("legacy march slots and troop capacity include active expeditions only when accounting is enabled",async()=>{
 const {sql,db}=fixture();
 const enabled={ENVIRONMENT:"beta",BETA_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED:"true"};
 try{
  const a=await dispatch(db);assert.equal(a.ok,true);
  assert.equal((await dispatch(db,{kingdomId:2,nodeId:"node_002",requestId:req2})).ok,true);
  const slotSql="SELECT id,((SELECT COUNT(*) FROM marches WHERE kingdom_id=kingdoms.id AND status='marching')"+expeditionSlotSuffix(enabled,"kingdoms.id")+") AS active FROM kingdoms ORDER BY id";
  const counts=()=>sql.prepare(slotSql).all().map(r=>[r.id,r.active]);
  assert.deepEqual(counts(),[[1,1],[2,1]]);
  const debit="UPDATE army_units SET quantity=quantity-1 WHERE kingdom_id=? AND unit_type='militia' AND ((SELECT COUNT(*) FROM marches WHERE kingdom_id=? AND status='marching')"+expeditionSlotSuffix(enabled,"army_units.kingdom_id")+")<?";
  assert.equal(Number(sql.prepare(debit).run(1,1,1).changes),0);
  const troopSql="SELECT id,(SELECT COALESCE(SUM(quantity),0) FROM army_units WHERE kingdom_id=kingdoms.id)"+expeditionTroopSuffix(enabled,"kingdoms.id")+" AS total FROM kingdoms ORDER BY id";
  assert.deepEqual(sql.prepare(troopSql).all().map(r=>r.total),[20,10]);
  assert.equal(sql.prepare("SELECT 0"+expeditionTroopSuffix(enabled,"?")+" AS detached").get(1).detached,5);
  await reconcileKingdomResourceExpeditions(db,{kingdomId:1,now:200});
  assert.deepEqual(counts(),[[1,1],[2,1]]);
  assert.equal((await recallEmptyResourceExpedition(db,{kingdomId:1,id:a.id,now:200})).ok,true);
  assert.deepEqual(counts(),[[1,1],[2,1]]);
  await reconcileKingdomResourceExpeditions(db,{kingdomId:1,now:300});
  assert.deepEqual(counts(),[[1,0],[2,1]]);
  assert.equal(Number(sql.prepare(debit).run(1,1,1).changes),1);
  sql.exec("INSERT INTO marches VALUES(1,'marching')");
  assert.equal((await dispatch(db,{requestId:req2})).ok,false);
 }finally{sql.close();}
});

test("accounting is fail-closed in production and legacy schemas",()=>{
 const db=new DatabaseSync(":memory:");
 try{
  for(const env of [{},{ENVIRONMENT:"beta"},{ENVIRONMENT:"beta",BETA_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED:"false"},{ENVIRONMENT:"production",BETA_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED:"true"}]){
   assert.equal(expeditionAccountingEnabled(env),false);
   assert.equal(db.prepare("SELECT 1"+expeditionSlotSuffix(env,"kingdoms.id")+" AS n").get().n,1);
   assert.equal(db.prepare("SELECT 1"+expeditionTroopSuffix(env,"?")+" AS n").get().n,1);
  }
  assert.throws(()=>expeditionSlotSuffix({ENVIRONMENT:"beta",BETA_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED:"true"},"untrusted"),/Invalid expedition/);
 }finally{db.close();}
});


test("scheduled recovery is bounded across kingdoms and does not double credit returns",async()=>{
 const {sql,db}=fixture();
 try{
  const a=await dispatch(db);assert.equal(a.ok,true);
  const b=await dispatch(db,{kingdomId:2,nodeId:"node_002",requestId:req2});assert.equal(b.ok,true);
  const first=await reconcileDueResourceExpeditions(db,{now:200,kingdomLimit:1,perKingdom:1});
  assert.deepEqual(first,{kingdoms:1,arrivals:1,completed:0,recovered:0,deferred:0,errors:0});
  assert.equal(sql.prepare("SELECT phase FROM resource_expeditions WHERE kingdom_id=2").get().phase,"gathering");
  const next=await reconcileDueResourceExpeditions(db,{now:200});assert.equal(next.arrivals,1);
  assert.equal((await recallEmptyResourceExpedition(db,{kingdomId:1,id:a.id,now:200})).ok,true);
  const env={DB:db,ENVIRONMENT:"beta",BETA_GATHERING_5M_ENABLED:"true"};
  assert.equal((await harvestResourceExpedition(env,{kingdomId:2,id:b.id,now:200})).ok,true);
  assert.equal((await reconcileDueResourceExpeditions(db,{now:300})).completed,2);
  assert.equal((await reconcileDueResourceExpeditions(db,{now:301})).completed,0);
  assert.equal(sql.prepare("SELECT wood FROM kingdoms WHERE id=2").get().wood,5000000);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM resource_ledger").get().n,1);
  assert.deepEqual(sql.prepare("SELECT kingdom_id,SUM(quantity) AS n FROM army_units GROUP BY kingdom_id ORDER BY kingdom_id").all().map(r=>r.n),[20,10]);
  await assert.rejects(reconcileDueResourceExpeditions(db,{now:300,kingdomLimit:6}),/Invalid scheduled/);
 }finally{sql.close();}
});

test("orphan recovery returns detached troops once, without stealing another reservation or crediting cargo",async()=>{
 const {sql,db}=fixture();
 try{
  const a=await dispatch(db);assert.equal(a.ok,true);
  sql.exec("UPDATE resource_nodes SET reserved_by_rally='foreign-rally' WHERE id='node_001'");
  assert.equal((await reconcileDueResourceExpeditions(db,{now:199})).recovered,0);
  assert.equal((await reconcileDueResourceExpeditions(db,{now:200})).recovered,1);
  assert.equal((await reconcileDueResourceExpeditions(db,{now:201})).recovered,0);
  assert.equal(sql.prepare("SELECT phase FROM resource_expeditions").get().phase,"returning");
  assert.equal(sql.prepare("SELECT reserved_by_rally FROM resource_nodes WHERE id='node_001'").get().reserved_by_rally,"foreign-rally");
  assert.equal((await reconcileDueResourceExpeditions(db,{now:299})).completed,0);
  assert.equal((await reconcileDueResourceExpeditions(db,{now:300})).completed,1);
  assert.equal((await reconcileDueResourceExpeditions(db,{now:301})).completed,0);
  assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=1 AND unit_type='militia'").get().quantity,10);
  assert.equal(sql.prepare("SELECT wood FROM kingdoms WHERE id=1").get().wood,0);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM resource_ledger").get().n,0);
 }finally{sql.close();}
});
test("orphaned gathering clears only its own invalid lock; recovery rolls back on lock update failure",async()=>{
 const {sql,db}=fixture();
 try{
  const a=await dispatch(db);assert.equal(a.ok,true);
  await reconcileKingdomResourceExpeditions(db,{kingdomId:1,now:200});
  assert.equal((await reconcileDueResourceExpeditions(db,{now:201})).recovered,0);
  sql.exec("UPDATE resource_nodes SET map_x=1 WHERE id='node_001'; CREATE TRIGGER fail_unlock BEFORE UPDATE ON resource_nodes BEGIN SELECT RAISE(ABORT,'unlock failure'); END;");
  assert.equal((await reconcileDueResourceExpeditions(db,{now:202})).errors,1);
  assert.equal(sql.prepare("SELECT phase FROM resource_expeditions").get().phase,"gathering");
  assert.equal(sql.prepare("SELECT reserved_by_rally FROM resource_nodes WHERE id='node_001'").get().reserved_by_rally,"expedition:"+a.id);
  sql.exec("DROP TRIGGER fail_unlock");
  assert.equal((await reconcileDueResourceExpeditions(db,{now:203})).recovered,1);
  assert.equal(sql.prepare("SELECT reserved_by_rally FROM resource_nodes WHERE id='node_001'").get().reserved_by_rally,null);
  assert.equal((await reconcileDueResourceExpeditions(db,{now:303})).completed,1);
  assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=1 AND unit_type='militia'").get().quantity,10);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM resource_ledger").get().n,0);
 }finally{sql.close();}
});


test("simultaneous harvest retries report committed cargo without a second credit",async()=>{
 const {sql,db}=fixture();
 try{
  const first=await dispatch(db);assert.equal(first.ok,true);
  assert.equal(await advanceResourceExpeditionArrivals(db,{now:200}),1);
  const env={DB:db,ENVIRONMENT:"beta",BETA_GATHERING_5M_ENABLED:"true"};
  const args={kingdomId:1,id:first.id,now:200};
  const results=await Promise.all([harvestResourceExpedition(env,args),harvestResourceExpedition(env,args)]);
  assert.ok(results.every(r=>r.ok&&r.amount===5000000&&r.resource==="wood"));
  assert.equal(results.filter(r=>r.replayed===false).length,1);
  assert.equal(results.filter(r=>r.replayed===true).length,1);
  assert.equal(sql.prepare("SELECT current_resources FROM resource_nodes WHERE id='node_001'").get().current_resources,0);
  assert.equal(sql.prepare("SELECT wood FROM kingdoms WHERE id=1").get().wood,0);
  assert.equal((await settleLoadedResourceExpedition(db,{kingdomId:1,id:first.id,now:300})).ok,true);
  assert.equal(sql.prepare("SELECT wood FROM kingdoms WHERE id=1").get().wood,5000000);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM resource_ledger").get().n,1);
  assert.equal((await harvestResourceExpedition(env,{...args,kingdomId:2})).code,"NOT_FOUND");
 }finally{sql.close();}
});


test("simultaneous recalls and late retries preserve exactly one empty return",async()=>{
 const {sql,db}=fixture();
 try{
  const first=await dispatch(db);assert.equal(first.ok,true);
  const args={kingdomId:1,id:first.id,now:130};
  const results=await Promise.all([recallEmptyResourceExpedition(db,args),recallEmptyResourceExpedition(db,args)]);
  assert.ok(results.every(r=>r.ok&&r.phase==="returning"));
  assert.equal(results.filter(r=>r.replayed===false).length,1);
  assert.equal(results.filter(r=>r.replayed===true).length,1);
  assert.equal(sql.prepare("SELECT reserved_by_rally FROM resource_nodes WHERE id='node_001'").get().reserved_by_rally,null);
  assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=1 AND unit_type='militia'").get().quantity,5);
  assert.equal((await settleEmptyResourceExpedition(db,{...args,now:230})).ok,true);
  assert.deepEqual(await recallEmptyResourceExpedition(db,{...args,now:231}),{ok:true,replayed:true,phase:"completed"});
  assert.equal((await settleEmptyResourceExpedition(db,{...args,now:231})).replayed,true);
  assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=1 AND unit_type='militia'").get().quantity,10);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM resource_ledger").get().n,0);
  assert.equal((await recallEmptyResourceExpedition(db,{...args,kingdomId:2})).code,"NOT_FOUND");
 }finally{sql.close();}
});

test("preview accounting is independent, explicit, and cannot enable dispatch",async()=>{
 const {expeditionDispatchEnabled,withExpeditionSlotGuard}=await import("../resource-expedition-accounting.js");
 const preview={ENVIRONMENT:"preview",PREVIEW_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED:"true"};
 const betaFlags={GAME_4X_SYSTEMS_ENABLED:"true",BETA_GATHERING_5M_ENABLED:"true",BETA_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED:"true",BETA_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED:"true"};
 assert.equal(expeditionAccountingEnabled(preview),true);
 assert.equal(expeditionAccountingEnabled({...preview,PREVIEW_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED:true}),false);
 assert.equal(expeditionAccountingEnabled({ENVIRONMENT:"preview",...betaFlags}),false);
 assert.equal(expeditionAccountingEnabled({...preview,ENVIRONMENT:"production"}),false);
 assert.equal(expeditionDispatchEnabled({...preview,...betaFlags}),false);
 assert.match(expeditionSlotSuffix(preview,"?"),/resource_expeditions/);
 assert.match(expeditionTroopSuffix(preview,"kingdoms.id"),/resource_expeditions/);
 const sql="(SELECT COUNT(*) FROM marches WHERE kingdom_id=? AND status='marching')<?";
 assert.match(withExpeditionSlotGuard(sql,preview,"?"),/resource_expeditions/);
 assert.equal(withExpeditionSlotGuard(sql,{ENVIRONMENT:"preview"},"?"),sql);
});

test("preview dispatch requires canonical map, accounting, 4X, harvest and independent dispatch flag",async()=>{
 const {expeditionDispatchEnabled,expeditionHarvestEnabled}=await import("../resource-expedition-accounting.js");
 const env={ENVIRONMENT:"preview",GAME_4X_SYSTEMS_ENABLED:"true",PREVIEW_CANONICAL_WORLD_ENABLED:"true",PREVIEW_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED:"true",PREVIEW_GATHERING_5M_ENABLED:"true",PREVIEW_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED:"true"};
 assert.equal(expeditionDispatchEnabled(env),true);
 for(const key of Object.keys(env).filter(key=>key!=="ENVIRONMENT")){
   assert.equal(expeditionDispatchEnabled({...env,[key]:"false"}),false,key);
   assert.equal(expeditionDispatchEnabled({...env,[key]:true}),false,key);
 }
 assert.equal(expeditionHarvestEnabled({...env,PREVIEW_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED:"false"}),true);
 assert.equal(expeditionHarvestEnabled({...env,ENVIRONMENT:"production"}),false);
 assert.equal(expeditionDispatchEnabled({...env,ENVIRONMENT:"production"}),false);
});
