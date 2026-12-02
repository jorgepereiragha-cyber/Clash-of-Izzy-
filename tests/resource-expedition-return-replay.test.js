import test from "node:test";
import assert from "node:assert/strict";
import {settleEmptyResourceExpedition,settleLoadedResourceExpedition} from "../resource-expeditions.js";

const kingdomId=1,id="1:example",now=100;
const empty={id,kingdom_id:kingdomId,phase:"returning",phase_due_at:90,revision:1,node_id:"node_001",units_json:'{"militia":1}',cargo_amount:0,cargo_resource:null};
const loaded={...empty,cargo_amount:5000000,cargo_resource:"wood"};
function concurrentDb(original,current,changes=0){
 let reads=0,batches=0;
 const db={
  prepare(sql){
   return {bind(...args){
    return {async first(){
     reads++;
     assert.deepEqual(args,[id,kingdomId]);
     return reads===1?original:current;
    }};
   }};
  },
  async batch(statements){batches++;return [{meta:{changes}}];}
 };
 return {db,counts:()=>({reads,batches})};
}
test("empty settlement acknowledges concurrent completion without another batch",async()=>{
 const {db,counts}=concurrentDb(empty,{phase:"completed",cargo_amount:0});
 assert.deepEqual(await settleEmptyResourceExpedition(db,{id,kingdomId,now}),{ok:true,replayed:true});
 assert.deepEqual(counts(),{reads:2,batches:1});
});
test("loaded settlement acknowledges concurrent completion of the exact persisted cargo",async()=>{
 const {db,counts}=concurrentDb(loaded,{phase:"completed",cargo_resource:"wood",cargo_amount:5000000});
 assert.deepEqual(await settleLoadedResourceExpedition(db,{id,kingdomId,now}),{ok:true,replayed:true,resource:"wood",amount:5000000});
 assert.deepEqual(counts(),{reads:2,batches:1});
});
test("unconfirmed or mismatched settlement remains blocked",async()=>{
 for(const current of [null,{phase:"returning",cargo_resource:"wood",cargo_amount:5000000},{phase:"completed",cargo_resource:"iron",cargo_amount:5000000},{phase:"completed",cargo_resource:"wood",cargo_amount:1}]){
  const {db,counts}=concurrentDb(loaded,current);
  assert.deepEqual(await settleLoadedResourceExpedition(db,{id,kingdomId,now}),{ok:false,code:"RETURN_BLOCKED"});
  assert.deepEqual(counts(),{reads:2,batches:1});
 }
 const {db}=concurrentDb(empty,{phase:"completed",cargo_amount:1});
 assert.deepEqual(await settleEmptyResourceExpedition(db,{id,kingdomId,now}),{ok:false,code:"RETURN_BLOCKED"});
});
test("winning settlement does not need an extra read",async()=>{
 const {db,counts}=concurrentDb(loaded,null,1);
 assert.deepEqual(await settleLoadedResourceExpedition(db,{id,kingdomId,now}),{ok:true,replayed:false,resource:"wood",amount:5000000});
 assert.deepEqual(counts(),{reads:1,batches:1});
});
