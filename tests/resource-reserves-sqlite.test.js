import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {settleOverflowExpedition,transferResourceReserve} from "../resource-reserves.js";
const migration=name=>readFileSync(new URL("../migrations/"+name,import.meta.url),"utf8");
function fixture(t){
 const sql=new DatabaseSync(":memory:");t.after(()=>sql.close());
 sql.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE kingdoms(id INTEGER PRIMARY KEY, food INTEGER DEFAULT 0, wood INTEGER DEFAULT 0, stone INTEGER DEFAULT 0, iron INTEGER DEFAULT 0, gold INTEGER DEFAULT 0, food_capacity INTEGER DEFAULT 71500,wood_capacity INTEGER DEFAULT 71500,stone_capacity INTEGER DEFAULT 71500,iron_capacity INTEGER DEFAULT 71500,gold_capacity INTEGER DEFAULT 71500, updated_at TEXT);
 CREATE TABLE resource_nodes(id TEXT PRIMARY KEY,reserved_by_rally TEXT);
 CREATE TABLE army_units(kingdom_id INTEGER,unit_type TEXT,tier INTEGER,quantity INTEGER,PRIMARY KEY(kingdom_id,unit_type,tier));
 CREATE TABLE resource_ledger(kingdom_id INTEGER,resource TEXT,amount INTEGER,reason TEXT);
 INSERT INTO kingdoms(id,wood) VALUES(1,100),(2,200);
 INSERT INTO resource_nodes VALUES('node_001',NULL);
 INSERT INTO army_units VALUES(1,'militia',1,10),(2,'militia',1,20);`);
 const triggers=migration("0025_kingdom_world_queues_defense_audit.sql").match(/CREATE TRIGGER IF NOT EXISTS trg_kingdom_\w+_capacity\b[\s\S]*?\bEND;/g);
 assert.equal(triggers?.length,5);sql.exec(triggers.join("\n"));
 for(const name of ["0051_resource_expeditions.sql","0052_resource_expedition_return_due_index.sql","0054_resource_reserves.sql"])sql.exec(migration(name));
 sql.prepare("INSERT INTO resource_expeditions(id,kingdom_id,node_id,request_id,units_json,origin_x,origin_z,target_x,target_z,phase,phase_started_at,phase_due_at,cargo_resource,cargo_amount,revision) VALUES('e1',1,'node_001','r1',?,0,0,1,1,'returning',10,20,'wood',5000000,1)").run('{"militia":3,"archer":2}');
 // node:sqlite numbered parameters require named binding keys; D1 bind is positional.
 const db={prepare(query){return {bind(...args){return {query,args}}}},async batch(statements){sql.exec("BEGIN");try{const result=statements.map(({query,args})=>{const st=sql.prepare(query);const bind=/\?\d/.test(query)?[Object.fromEntries(args.map((v,i)=>["?"+(i+1),v]))]:args;return /^SELECT/i.test(query)?{results:st.all(...bind)}:{meta:{changes:Number(st.run(...bind).changes)}}});sql.exec("COMMIT");return result}catch(e){sql.exec("ROLLBACK");throw e}}};
 return {sql,db};
}
test("warehouse and reserve conserve cargo across 50 settlements and 50 transfers",async t=>{
 const {sql,db}=fixture(t);
 const results=await Promise.all(Array.from({length:50},()=>settleOverflowExpedition(db,{kingdomId:1,id:"e1",now:20})));
 assert.equal(results.filter(r=>r.ok&&!r.replayed).length,1);
 assert.equal(results.filter(r=>r.ok&&r.replayed).length,49);
 for(const r of results)assert.deepEqual({...r,replayed:false},{ok:true,replayed:false,resource:"wood",amount:5000000,warehouseCredit:71400,reserveDelta:4928600});
 const scalar=q=>Object.values(sql.prepare(q).get())[0];
 assert.equal(scalar("SELECT wood FROM kingdoms WHERE id=1"),71500);
 assert.equal(scalar("SELECT amount FROM kingdom_resource_reserves WHERE kingdom_id=1"),4928600);
 assert.equal(scalar("SELECT SUM(amount) FROM resource_ledger"),5000000);
 assert.equal(scalar("SELECT COUNT(*) FROM resource_ledger"),1);
 assert.equal(scalar("SELECT SUM(quantity) FROM army_units WHERE kingdom_id=1"),15);
 sql.exec("UPDATE kingdoms SET wood=wood-20000 WHERE id=1");
 const transfers=await Promise.all(Array.from({length:50},(_,i)=>transferResourceReserve(db,{kingdomId:1,resource:"wood",requestId:"t"+(i%25),now:21})));
 assert.equal(transfers.filter(r=>r.ok&&!r.replayed).reduce((sum,r)=>sum+r.amount,0),20000);
 assert.equal(transfers.filter(r=>r.ok&&r.replayed).length,25);
 assert.equal(scalar("SELECT wood FROM kingdoms WHERE id=1"),71500);
 assert.equal(scalar("SELECT amount FROM kingdom_resource_reserves WHERE kingdom_id=1"),4908600);
 assert.equal(scalar("SELECT wood FROM kingdoms WHERE id=2"),200);
 assert.equal(scalar("SELECT COUNT(*) FROM resource_ledger"),1);
 assert.equal(scalar("PRAGMA integrity_check"),"ok");
 assert.deepEqual(sql.prepare("PRAGMA foreign_key_check").all(),[]);
 assert.deepEqual(await transferResourceReserve(db,{kingdomId:1,resource:"gold",requestId:"t0",now:22}),{ok:false,code:"REQUEST_CONFLICT"});
});
test("failed troop restoration rolls back overflow receipt, warehouse and phase",async t=>{
 const {sql,db}=fixture(t);sql.exec("CREATE TRIGGER fail_troops BEFORE INSERT ON army_units BEGIN SELECT RAISE(ABORT,'injected'); END;");
 await assert.rejects(settleOverflowExpedition(db,{kingdomId:1,id:"e1",now:20}),/injected/);
 assert.equal(sql.prepare("SELECT wood FROM kingdoms WHERE id=1").get().wood,100);
 assert.equal(sql.prepare("SELECT phase FROM resource_expeditions").get().phase,"returning");
 for(const table of ["resource_ledger","resource_reserve_operations","kingdom_resource_reserves"])assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM "+table).get().n,0);
});
