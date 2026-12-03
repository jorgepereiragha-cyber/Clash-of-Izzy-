import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {trainingQueueTroop,prepareTrainingQueueCredit,prepareTrainingQueueCompletion} from "../training-tier-credit.js";

const now="2026-12-03T01:00:00.000Z",due="2026-12-03T00:59:59.000Z",future="2026-12-03T01:00:01.000Z";
const queue=(tier,id=1)=>({id,kingdom_id:10,queue_type:"training",target_key:"militia",quantity:5,to_level:tier,reward_item:"royal_blueprint",completes_at:due});
test("existing queue maps to T1; advanced credit needs a separate explicit isolated-test cap",()=>{
 assert.deepEqual(trainingQueueTroop(queue(0)),{unit_type:"militia",tier:1,quantity:5});
 assert.equal(trainingQueueTroop(queue(1)).tier,1);
 assert.throws(()=>trainingQueueTroop(queue(19)));
 for(const bad of [-1,20,1.5,"19",null])assert.throws(()=>trainingQueueTroop(queue(bad),{maxTier:19}));
});

test("training credits the exact saved tier; stale snapshots and repeated completion cannot add units",t=>{
 const sql=new DatabaseSync(":memory:");t.after(()=>sql.close());
 sql.exec(`CREATE TABLE kingdom_queues(id INTEGER PRIMARY KEY,kingdom_id INTEGER,queue_type TEXT,target_key TEXT,quantity INTEGER,to_level INTEGER,status TEXT,completion_token TEXT,reward_item TEXT,completes_at TEXT,completed_at TEXT);
 CREATE TABLE army_units(kingdom_id INTEGER,unit_type TEXT,tier INTEGER,quantity INTEGER,PRIMARY KEY(kingdom_id,unit_type,tier));
 INSERT INTO kingdom_queues VALUES
 (1,10,'training','militia',5,0,'running',NULL,'royal_blueprint','${due}',NULL),
 (2,10,'training','militia',5,19,'running',NULL,'royal_blueprint','${due}',NULL),
 (3,10,'training','militia',5,1,'running',NULL,NULL,'${future}',NULL);`);
 const db={prepare(query){return{bind(...args){return {run:()=>sql.prepare(query).run(...args)}}}}};
 function complete(q,token,{fail=false}={}){
  sql.exec("BEGIN");
  try{
   prepareTrainingQueueCompletion(db,q,{now,completedAt:now,completionToken:token},{maxTier:19}).run();
   prepareTrainingQueueCredit(db,q,token,{maxTier:19}).run();
   if(fail)throw Error("test rollback");
   sql.exec("COMMIT");
  }catch(e){sql.exec("ROLLBACK");throw e}
 }
 const rows=()=>sql.prepare("SELECT tier,quantity FROM army_units ORDER BY tier").all().map(x=>[x.tier,x.quantity]);
 complete(queue(1), "wrong-tier");
 complete({...queue(0),reward_item:"different-reward"},"stale-reward");
 complete({...queue(0),completes_at:"2026-12-02T00:00:00.000Z"},"stale-deadline");
 complete({...queue(1,3),reward_item:null,completes_at:future},"not-due");
 assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM kingdom_queues WHERE status='running'").get().n,3);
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
