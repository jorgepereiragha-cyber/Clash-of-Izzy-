import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker.js";
import {DUE_MARCH_KINGDOMS_SQL,DUE_MARCH_KINGDOMS_WITH_RETRY_SQL,MARCH_RETRY_DELAY_MS} from "../march-scheduler-policy.js";

// Invoke the actual Worker scheduled handler with a synthetic D1 adapter.
// No real D1, account data, cron deployment, network credentials or external traffic.
function fixture({retry=false,fail=false}={}){
 const calls=[];
 const db={
  prepare(sql){
   let args=[];
   const stmt={
    bind(...values){args=values;return stmt;},
    async first(){calls.push({sql,args,method:"first"});return null;},
    async all(){
     calls.push({sql,args,method:"all"});
     if(sql===DUE_MARCH_KINGDOMS_WITH_RETRY_SQL){
      assert.ok(retry,"unexpected retry query");
      return {results:[{kingdom_id:1,retry_after_ms:null},{kingdom_id:2,retry_after_ms:123}]};
     }
     if(sql===DUE_MARCH_KINGDOMS_SQL)return {results:[]};
     if(sql.startsWith("SELECT m.id,m.units_json,m.march_type,m.target_territory_id")){
      if(fail&&args[0]===1)throw Error("synthetic scheduled settlement failure");
     }
     return {results:[]};
    },
    async run(){calls.push({sql,args,method:"run"});return {meta:{changes:0}};}
   };
   return stmt;
  },
  async batch(){return [];}
 };
 return {db,calls};
}
const scheduledTime=Date.UTC(2026,11,8,3);
for(const environment of ["preview","beta","production",undefined]){
 for(const flag of [undefined,"false","true"]){
  const expected=(environment==="preview"||environment==="beta")&&flag==="true";
  test("scheduled retry opt-in: "+environment+" / "+flag,async()=>{
   const {db,calls}=fixture({retry:expected,fail:expected});
   const before=Date.now();
   await worker.scheduled({scheduledTime},{DB:db,ENVIRONMENT:environment,MARCH_SCHEDULER_RETRY_ENABLED:flag,
    BETA_EMAIL_DELIVERY_APPROVED:"false",COMMERCIAL_SALES_ENABLED:"false",MP_PAYMENTS_ENABLED:"false",NUBANK_PIX_ENABLED:"false"});
   const after=Date.now();
   assert.equal(calls.filter(c=>c.sql===DUE_MARCH_KINGDOMS_WITH_RETRY_SQL).length,expected?1:0);
   assert.equal(calls.filter(c=>c.sql===DUE_MARCH_KINGDOMS_SQL).length,expected?0:1);
   const defer=calls.filter(c=>c.sql.startsWith("INSERT INTO march_scheduler_retry"));
   const clear=calls.filter(c=>c.sql.startsWith("DELETE FROM march_scheduler_retry"));
   assert.equal(defer.length,expected?1:0);
   assert.equal(clear.length,expected?1:0);
   if(expected){
    assert.equal(defer[0].args[0],1);
    assert.ok(defer[0].args[1]>=before+MARCH_RETRY_DELAY_MS&&defer[0].args[1]<=after+MARCH_RETRY_DELAY_MS);
    assert.deepEqual(clear[0].args,[2,123]);
    const settlements=calls.filter(c=>c.sql.startsWith("SELECT m.id,m.units_json,m.march_type,m.target_territory_id"));
    assert.deepEqual(settlements.map(c=>c.args[0]),[1,2]);
    assert.ok(settlements.every(c=>c.args[2]===2),"bounded per-kingdom budget");
   }
  });
 }
}
