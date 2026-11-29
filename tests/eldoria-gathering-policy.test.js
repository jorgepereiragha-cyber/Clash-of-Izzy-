import test from "node:test";
import assert from "node:assert/strict";
import {planGathering,gatheredAt,regenerateNode} from "../scripts/eldoria-gathering-policy.mjs";
test("5M cap",()=>{assert.equal((()=>planGathering({available:6000000,troopLoad:7000000,ratePerHour:1000000,arrivedAt:100}).amount===5000000)(),true)});
test("troop load",()=>{assert.equal((()=>planGathering({available:5000000,troopLoad:100000,ratePerHour:200000,arrivedAt:100}).amount===100000)(),true)});
test("stock",()=>{assert.equal((()=>planGathering({available:750,troopLoad:1000,ratePerHour:3600,arrivedAt:100}).amount===750)(),true)});
test("empty",()=>{assert.equal((()=>planGathering({available:0,troopLoad:1000,ratePerHour:3600,arrivedAt:100})===null)(),true)});
test("invalid",()=>{assert.equal((()=>planGathering({available:1000,troopLoad:1.5,ratePerHour:3600,arrivedAt:100})===null)(),true)});
test("due",()=>{assert.equal((()=>planGathering({available:1001,troopLoad:1001,ratePerHour:3600,arrivedAt:100}).dueAt===1101)(),true)});
test("round up",()=>{assert.equal((()=>planGathering({available:1,troopLoad:1,ratePerHour:10000,arrivedAt:0}).dueAt===1)(),true)});
test("overflow",()=>{assert.equal((()=>planGathering({available:5000000,troopLoad:5000000,ratePerHour:1,arrivedAt:Number.MAX_SAFE_INTEGER})===null)(),true)});
test("partial",()=>{assert.equal((()=>{let p=planGathering({available:1000,troopLoad:1000,ratePerHour:3600,arrivedAt:100});return [gatheredAt(p,99),gatheredAt(p,600),gatheredAt(p,1100),gatheredAt(p,5000)].join(",")==="0,500,1000,1000"})(),true)});
test("invalid snapshot",()=>{assert.equal((()=>gatheredAt({amount:1000,ratePerHour:3600,arrivedAt:0,dueAt:1},1)===null)(),true)});

test("regeneration preserves fractional progress across small ticks",()=>{assert.equal((()=>{let s={stock:0,capacity:5000000,ratePerHour:1,lastAt:0,remainder:0};for(let i=1;i<=3600;i++)s=regenerateNode({...s,now:i});return s.stock===1&&s.remainder===0})(),true)});
test("regeneration saturates without banking overflow",()=>{assert.equal((()=>{let s=regenerateNode({stock:9,capacity:10,ratePerHour:3600,lastAt:0,now:100});return s.stock===10&&s.remainder===0&&s.lastAt===100})(),true)});
test("regeneration handles large integer time safely",()=>{assert.equal((()=>regenerateNode({stock:0,capacity:5000000,ratePerHour:Number.MAX_SAFE_INTEGER,lastAt:0,now:Number.MAX_SAFE_INTEGER}).stock===5000000)(),true)});
test("regeneration rejects reversed time",()=>{assert.equal((()=>regenerateNode({stock:0,capacity:10,ratePerHour:1,lastAt:10,now:9})===null)(),true)});
test("regeneration remains renewable after depletion",()=>{assert.equal((()=>{let s=regenerateNode({stock:0,capacity:5000000,ratePerHour:5000000,lastAt:0,now:3600});s=regenerateNode({...s,stock:0,now:7200});return s.stock===5000000})(),true)});

test("repeated regeneration agrees with a single elapsed interval before saturation",()=>{
  for(const ratePerHour of [1,37,3599,3600,5000000]){
    const initial={stock:0,capacity:5000000,ratePerHour,lastAt:0,remainder:0};
    let state=initial;
    for(const now of [1,7,31,61,180,359,3600])state=regenerateNode({...state,now});
    assert.deepEqual(state,regenerateNode({...initial,now:3600}));
  }
});
test("harvest never exceeds stock, troop load or the 5M cap",()=>{
  for(const available of [1,100,4999999,7000000]){
    for(const troopLoad of [1,10000,5000000,9000000]){
      const plan=planGathering({available,troopLoad,ratePerHour:12345,arrivedAt:42});
      assert.equal(gatheredAt(plan,plan.dueAt),Math.min(available,troopLoad,5000000));
      assert.ok(gatheredAt(plan,plan.dueAt-1)<=plan.amount);
    }
  }
});
