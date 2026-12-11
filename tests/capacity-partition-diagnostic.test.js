import test from "node:test";
import assert from "node:assert/strict";
import {aggregateCapacityDiagnostics,makePartitionDiagnostic,validatePartitionConfig} from "../scripts/capacity-partition-diagnostic.mjs";

const config = {runId:"qa-1",generatorId:"gen-1",targetBaseUrl:"https://beta.example",sha:"a".repeat(40),
  databaseUuid:"12345678-1234-1234-1234-123456789012",players:900,accountOffset:0,generatorAccounts:300,
  rampSeconds:300,soakSeconds:86400,confirmIsolatedBeta:true};
function part(index, overrides={}) {
  const c={...config,generatorId:"gen-"+index,accountOffset:index*300};
  const run={startedAt:1000000+index*1000,endedAt:87700000+index*1000,playersCreated:300,
    measurements:{attempts:1000,errors:index,endpoints:{state:{p95:100+index}},realtimeDiagnostic:{
      enabled:true,handshakes:350,reconnects:50,unexpectedDrops:0,connectionFailures:0,peakObservedOpenSockets:300,pong:{p95:10+index}
    }}};
  return {...makePartitionDiagnostic(c,run),...overrides};
}
test("three partitions cover 900 ranges and aggregate counters, never certify a continuous soak",()=>{
  const result=aggregateCapacityDiagnostics([part(2),part(0),part(1)]);
  assert.equal(result.players,900);
  assert.equal(result.partitionCount,3);
  assert.equal(result.totals.playersCreated,900);
  assert.equal(result.totals.attempts,3000);
  assert.equal(result.totals.errors,3);
  assert.equal(result.commonWindowSeconds,86398);
  assert.deepEqual(result.partitions.map(p=>p.offset),[0,300,600]);
  assert.equal(result.status,"INCONCLUSIVO");
  assert.equal(result.launchAuthorized,false);
  assert.equal(result.generatorMeasurementComplete,false);
  assert.equal(Object.hasOwn(result,"endpoints"),false);
  assert.equal(Object.hasOwn(result,"peakObservedOpenSockets"),false);
});
test("reject duplicate IDs, overlapping ranges, missing ranges and mixed contexts",()=>{
  const bad=[
    [part(0),part(1),part(2,{generatorId:"gen-1"})],
    [part(0),part(1),part(2,{offset:599})],
    [part(0),part(2)],
    [part(0),part(1),part(2,{runId:"other"})],
    [part(0),part(1),part(2,{sha:"b".repeat(40)})],
    [part(0),part(1),part(2,{target:"https://other.example"})],
    [part(0),part(1),part(2,{realtimeEnabled:false})],
    [part(0),part(1),part(2,{startedAt:90000000,endedAt:180000000})],
    [part(0),part(1),part(2,{playersCreated:301})],
    [part(0),part(1),part(2,{status:"PASS"})],
  ];
  for(const parts of bad) assert.throws(()=>aggregateCapacityDiagnostics(parts));
});
test("reject unsafe file identifiers, missing context and production permission",()=>{
  for(const c of [{runId:"../x"},{generatorId:"a/b"},{sha:null},{databaseUuid:"unknown"},{allowProduction:true},{confirmIsolatedBeta:false},{accountOffset:601}])
    assert.throws(()=>validatePartitionConfig({...config,...c}));
});
