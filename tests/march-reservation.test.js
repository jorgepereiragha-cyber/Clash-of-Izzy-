import test from "node:test";
import assert from "node:assert/strict";
import {encodeMarchReservation,decodeMarchReservation} from "../march-reservation.js";
const mixed=[1,10,16,19].map(tier=>({unit_type:"militia",tier,quantity:100+tier}));
test("legacy march reservations preserve T1 and reject malformed records",()=>{
  assert.deepEqual(decodeMarchReservation('{"militia":25}'),{version:1,troops:[{unit_type:"militia",tier:1,quantity:25}]});
  for(const raw of ['{}','null','[]','{"militia":"25"}','{"militia":-1}','{"militia":1.5}','{"militia":200001}','{"unknown":2}','{"version":3,"troops":[]}','{"__proto__":1}','invalid'])
    assert.throws(()=>decodeMarchReservation(raw));
});
test("versioned reservation round-trips exact mixed tiers only with explicit offline limit",()=>{
  assert.throws(()=>encodeMarchReservation(mixed));
  const raw=encodeMarchReservation(mixed,{maxTier:19});
  assert.throws(()=>decodeMarchReservation(raw));
  assert.deepEqual(decodeMarchReservation(raw,{maxTier:19}),{version:2,troops:mixed});
  assert.equal(encodeMarchReservation([...mixed].reverse(),{maxTier:19}),raw);
  assert.throws(()=>encodeMarchReservation([{unit_type:"militia",tier:20,quantity:1}],{maxTier:19}));
});
test("persisted reservation rejects duplicate or altered stacks; encoding canonicalizes input",()=>{
  const stack=mixed[0];
  const wrap=troops=>JSON.stringify({version:2,troops});
  for(const troops of [[stack,stack],[{...stack,tier:"1"}],[{...stack,quantity:0}],[{...stack,owner:99}],[]])
    assert.throws(()=>decodeMarchReservation(wrap(troops)));
  assert.deepEqual(decodeMarchReservation(encodeMarchReservation([stack,stack])).troops,[{...stack,quantity:202}]);
});

test("legacy reservation retains dispatch order for shared hospital admission",()=>{
  const result=decodeMarchReservation('{"archer":2,"militia":3}');
  assert.deepEqual(result.troops.map(row=>[row.unit_type,row.tier,row.quantity]),[["archer",1,2],["militia",1,3]]);
});
