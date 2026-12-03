import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {hospitalAdmission} from "../hospital-policy.js";
import {planTierSettlement,prepareTierReturn} from "../game-adapter.js";

function fixture(){
 const sql=new DatabaseSync(":memory:");
 sql.exec(`CREATE TABLE marches(id INTEGER PRIMARY KEY,kingdom_id INTEGER,status TEXT,resolution_token TEXT);
 CREATE TABLE army_units(kingdom_id INTEGER,unit_type TEXT,tier INTEGER,quantity INTEGER NOT NULL DEFAULT 0,wounded INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(kingdom_id,unit_type,tier));
 CREATE TABLE kingdom_buildings(kingdom_id INTEGER,building_type TEXT,level INTEGER);
 CREATE TABLE research(kingdom_id INTEGER,research_key TEXT,level INTEGER);
 INSERT INTO marches VALUES(1,10,'marching',NULL);
 INSERT INTO army_units VALUES(10,'militia',1,20,0),(10,'militia',10,3,0),(10,'militia',19,5,0),(20,'militia',19,99,0);
 INSERT INTO kingdom_buildings VALUES(10,'hospital',1);`);
 const db={prepare(query){return {bind(...args){return {execute(){return sql.prepare(query).run(...args)}}}}}};
 const guard="EXISTS(SELECT 1 FROM marches WHERE id=? AND kingdom_id=? AND status='completed' AND resolution_token=?)";
 const entries=[{tier:1,returning:2,wounded:1},{tier:10,returning:3,wounded:2},{tier:16,returning:4,wounded:3},{tier:19,returning:5,wounded:4}];
 const reserved=entries.map(r=>({unit_type:"militia",tier:r.tier,quantity:r.returning+2*r.wounded}));
 const results=entries.map(r=>({unit_type:"militia",tier:r.tier,initialQuantity:r.returning+2*r.wounded,survivors:r.returning,losses:2*r.wounded,wounded:r.wounded}));
 const formation=planTierSettlement(reserved,results,{hospitalCapacity:100});
 function settle(token,{fail=false}={}){
  const bindings=[1,10,token];
  const batch=[db.prepare("UPDATE marches SET status='completed',resolution_token=? WHERE id=? AND kingdom_id=? AND status='marching'").bind(token,1,10)];
  for(const row of formation){
   batch.push(prepareTierReturn(db,10,row,guard,bindings));
   batch.push(hospitalAdmission(db,10,row.unit_type,row.wounded,guard,bindings,row.tier));
  }
  sql.exec("BEGIN");try{for(let i=0;i<batch.length;i++){if(fail&&i===5)throw Error("Injected failure");batch[i].execute()}sql.exec("COMMIT")}catch(e){sql.exec("ROLLBACK");throw e}
 }
 const rows=()=>sql.prepare("SELECT kingdom_id,tier,quantity,wounded FROM army_units ORDER BY kingdom_id,tier").all().map(r=>[r.kingdom_id,r.tier,r.quantity,r.wounded]);
 return {sql,settle,rows};
}
const expected=[[10,1,22,1],[10,10,6,2],[10,16,4,3],[10,19,10,4],[20,19,99,0]];
test("exact tier and owner preserved; second resolution with a fresh token cannot duplicate troops",()=>{const {sql,settle,rows}=fixture();try{settle("first");assert.deepEqual(rows(),expected);settle("second");assert.deepEqual(rows(),expected)}finally{sql.close()}});
test("transaction failure rolls back status, troop returns and hospital admissions",()=>{const {sql,settle,rows}=fixture();try{const before=rows();assert.throws(()=>settle("failed",{fail:true}),/Injected/);assert.deepEqual(rows(),before);assert.equal(sql.prepare("SELECT status FROM marches").get().status,"marching");settle("retry");assert.deepEqual(rows(),expected)}finally{sql.close()}});
test("hospital capacity is shared across tiers",()=>{const {sql,settle,rows}=fixture();try{sql.exec("UPDATE army_units SET wounded=97 WHERE kingdom_id=10 AND tier=1");settle("cap");assert.deepEqual(rows(),[[10,1,22,98],[10,10,6,2],[10,16,4,0],[10,19,10,0],[20,19,99,0]])}finally{sql.close()}});
