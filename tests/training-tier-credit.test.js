import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {trainingQueueTroop,prepareTrainingQueueCredit} from "../training-tier-credit.js";

const queue=(tier,id=1)=>({id,kingdom_id:10,queue_type:"training",target_key:"militia",quantity:5,to_level:tier});
test("existing queue maps to T1; advanced credit needs a separate explicit isolated-test cap",()=>{
 assert.deepEqual(trainingQueueTroop(queue(0)),{unit_type:"militia",tier:1,quantity:5});
 assert.equal(trainingQueueTroop(queue(1)).tier,1);
 assert.throws(()=>trainingQueueTroop(queue(19)));
 for(const bad of [-1,20,1.5,"19",null])assert.throws(()=>trainingQueueTroop(queue(bad),{maxTier:19}));
});

test("training credits the exact saved tier; stale snapshots and repeated completion cannot add units",t=>{
 const sql=new DatabaseSync(":memory:");t.after(()=>sql.close());
 sql.exec(`CREATE TABLE kingdom_queues(id INTEGER PRIMARY KEY,kingdom_id INTEGER,queue_type TEXT,target_key TEXT,quantity INTEGER,to_level INTEGER,status TEXT,completion_token TEXT);
 CREATE TABLE army_units(kingdom_id INTEGER,unit_type TEXT,tier INTEGER,quantity INTEGER,PRIMARY KEY(kingdom_id,unit_type,tier));
 INSERT INTO kingdom_queues VALUES(1,10,'training','militia',5,0,'running',NULL),(2,10,'training','militia',5,19,'running',NULL);`);
 const db={prepare(query){return{bind(...args){return {run:()=>sql.prepare(query).run(...args)}}}}};
 function complete(q,token,{fail=false}={}){
  sql.exec("BEGIN");
  try{
   sql.prepare("UPDATE kingdom_queues SET status='completed',completion_token=? WHERE id=? AND status='running' AND kingdom_id=? AND target_key=? AND to_level=? AND quantity=?").run(token,q.id,q.kingdom_id,q.target_key,q.to_level,q.quantity);
   prepareTrainingQueueCredit(db,q,token,{maxTier:19}).run();
   if(fail)throw Error("test rollback");
   sql.exec("COMMIT");
  }catch(e){sql.exec("ROLLBACK");throw e}
 }
 const rows=()=>sql.prepare("SELECT tier,quantity FROM army_units ORDER BY tier").all().map(x=>[x.tier,x.quantity]);
 complete(queue(1), "wrong-tier");
 assert.deepEqual(rows(),[]);
 complete(queue(0),"legacy");
 complete(queue(0),"legacy");
 assert.deepEqual(rows(),[[1,5]]);
 complete({...queue(19,2),kingdom_id:20}, "wrong-kingdom");
 assert.throws(()=>complete(queue(19,2),"rollback",{fail:true}));
 assert.deepEqual(rows(),[[1,5]]);
 complete(queue(19,2),"advanced");
 complete(queue(19,2),"advanced");
 assert.deepEqual(rows(),[[1,5],[19,5]]);
 complete(queue(19,2),"replay-fresh-token");
 assert.deepEqual(rows(),[[1,5],[19,5]]);
});
