import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {encodeMarchReservation,decodeMarchReservation,reservedMarchTroopCount,MARCH_RESERVED_TROOPS_SQL,INVALID_MARCH_CAPACITY} from "../march-reservation.js";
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


test("barracks capacity counts legacy and versioned mixed-tier reservations, in JS and SQLite",t=>{
 const db=new DatabaseSync(":memory:");t.after(()=>db.close());
 db.exec("CREATE TABLE marches(kingdom_id INTEGER,status TEXT,units_json TEXT)");
 const insert=db.prepare("INSERT INTO marches VALUES(?,?,?)");
 const legacy='{"militia":25,"archer":5}', advanced=encodeMarchReservation(mixed,{maxTier:19});
 insert.run(1,"marching",legacy);insert.run(1,"marching",advanced);
 insert.run(1,"completed",legacy);insert.run(2,"marching",advanced);
 const sum=db.prepare("SELECT COALESCE(SUM("+MARCH_RESERVED_TROOPS_SQL+"),0) AS total FROM marches m WHERE m.kingdom_id=? AND m.status='marching'");
 const total=30+mixed.reduce((n,row)=>n+row.quantity,0);
 assert.equal(reservedMarchTroopCount(legacy)+reservedMarchTroopCount(advanced),total);
 assert.equal(sum.get(1).total,total);
 assert.equal(sum.get(3).total,0);
 for(const raw of ['invalid','null','{}','{"version":3,"troops":[]}','{"version":2,"troops":[]}','{"version":2,"troops":[{"quantity":"5"}]}']){
   assert.equal(reservedMarchTroopCount(raw),INVALID_MARCH_CAPACITY);
   insert.run(3,"marching",raw);
   assert.equal(sum.get(3).total,INVALID_MARCH_CAPACITY);
   db.exec("DELETE FROM marches WHERE kingdom_id=3");
 }
});
