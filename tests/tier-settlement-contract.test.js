import test from "node:test";
import assert from "node:assert/strict";
import {planTierSettlement,legacyPveBattleSnapshot,simulateBattle} from "../game-adapter.js";
const sent=[{unit_type:"militia",tier:1,quantity:5},{unit_type:"militia",tier:10,quantity:4},{unit_type:"militia",tier:16,quantity:6},{unit_type:"militia",tier:19,quantity:3},{unit_type:"militia",tier:19,quantity:2}];
const results=[
 {unit_type:"militia",tier:1,initialQuantity:5,survivors:3,losses:2,wounded:1},
 {unit_type:"militia",tier:10,initialQuantity:4,survivors:4,losses:0},
 {unit_type:"militia",tier:16,initialQuantity:6,survivors:4,losses:2,wounded:2},
 {unit_type:"militia",tier:19,initialQuantity:5,survivors:2,losses:3,wounded:1}
];
test("tier settlement conserves every reserved stack, including T16 and T19",()=>{
 const plan=planTierSettlement(sent,results,{hospitalCapacity:4});
 assert.deepEqual(plan.map(r=>r.tier),[1,10,16,19]);
 assert.deepEqual(plan.map(r=>r.returning),[3,4,4,2]);
 assert.deepEqual(plan.map(r=>r.wounded),[1,0,2,1]);
 assert.deepEqual(plan.map(r=>r.dead),[1,0,0,2]);
 for(const row of plan)assert.equal(row.sent,row.returning+row.wounded+row.dead);
 assert.deepEqual(planTierSettlement([...sent].reverse(),[...results].reverse(),{hospitalCapacity:4}),plan);
});
test("tier settlement rejects missing, duplicate, foreign or altered result stacks",()=>{
 const invalid=[
  results.slice(1),
  [results[0],results[0],...results.slice(2)],
  [{...results[0],tier:20},...results.slice(1)],
  [{...results[0],unit_type:"archer"},...results.slice(1)],
  [{...results[0],initialQuantity:6},...results.slice(1)],
  [{...results[0],survivors:4},...results.slice(1)],
  [{...results[0],losses:-1},...results.slice(1)],
  [{...results[0],wounded:3},...results.slice(1)],
  [{...results[0],wounded:"1"},...results.slice(1)],
  [{...results[0],tier:"1"},...results.slice(1)]
 ];
 for(const outcome of invalid)assert.throws(()=>planTierSettlement(sent,outcome,{hospitalCapacity:4}));
 assert.throws(()=>planTierSettlement(sent,results,{hospitalCapacity:3}));
 assert.throws(()=>planTierSettlement(sent,results,{hospitalCapacity:-1}));
 assert.throws(()=>planTierSettlement([{unit_type:"militia",tier:20,quantity:1}],[]));
});
test("invalid settlement does not mutate the reserved formation or result",()=>{
 const reserved=structuredClone(sent),outcome=structuredClone(results);
 assert.throws(()=>planTierSettlement(reserved,outcome,{hospitalCapacity:0}));
 assert.deepEqual(reserved,sent);
 assert.deepEqual(outcome,results);
});

test("legacy PvE reports losses against their actual tier without changing persisted quantities",()=>{
 const army=[{unit_type:"militia",tier:1,quantity:120000},{unit_type:"militia",tier:10,quantity:8}];
 const outcomes=[{unit_type:"militia",tier:10,initialQuantity:8,survivors:2,losses:6},{unit_type:"militia",tier:1,initialQuantity:100000,survivors:99999,losses:1}];
 const original=structuredClone(army);
 const report=legacyPveBattleSnapshot(army,outcomes);
 assert.deepEqual(report,{losses:{militia:7},snapshot:{militia_1:{quantity:120000,loss:1},militia_10:{quantity:8,loss:6}}});
 assert.deepEqual(army,original);
 const actual=simulateBattle({army,castleLevel:20});
 const actualReport=legacyPveBattleSnapshot(army,actual.troopResults);
 assert.deepEqual(actualReport.losses,actual.losses);
 for(const row of actual.troopResults)assert.equal(actualReport.snapshot[row.unit_type+"_"+row.tier].loss,row.losses);
 for(const bad of [outcomes.slice(1),[outcomes[0],outcomes[0]],[{...outcomes[0],tier:"10"},outcomes[1]],[{...outcomes[0],initialQuantity:7,survivors:1},outcomes[1]]])assert.throws(()=>legacyPveBattleSnapshot(army,bad));
});
