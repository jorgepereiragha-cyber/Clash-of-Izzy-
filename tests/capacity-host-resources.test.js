import test from "node:test";
import assert from "node:assert/strict";
import {measureResourceInterval,createHostResourceSampler,readHostResources} from "../scripts/capacity-host-resources.mjs";
const a={atMs:0,cpuCount:4,totalTicks:1000,idleTicks:600,totalMemoryBytes:8000,freeMemoryBytes:5000,rssBytes:200};
const b={...a,atMs:1000,totalTicks:1400,idleTicks:700,freeMemoryBytes:2000,rssBytes:300};
test("CPU uses counter deltas and memory uses actual OS total",()=>{
  assert.deepEqual(measureResourceInterval(a,b),{elapsedMs:1000,cpuPct:75,memoryPct:75,rssBytes:300});
});
test("reject invalid time, counter resets, memory and CPU topology changes",()=>{
  for(const c of [{...b,atMs:0},{...b,totalTicks:1000},{...b,idleTicks:599},{...b,idleTicks:1100},{...b,freeMemoryBytes:9000},{...b,cpuCount:8},{...b,totalMemoryBytes:0}])
    assert.throws(()=>measureResourceInterval(a,c));
});
test("peaks are sampled, missing intervals are not silently fabricated",()=>{
  const c={...b,atMs:2000,totalTicks:1800,idleTicks:1100,freeMemoryBytes:1000,rssBytes:350};
  const series=[a,b,c,{...c,atMs:3000}];
  const sampler=createHostResourceSampler(()=>series.shift());
  assert.equal(sampler.result().cpuPeakPct,null);
  for(let i=0;i<4;i++)sampler.sample();
  const r=sampler.result();
  assert.equal(r.intervals,2);
  assert.equal(r.invalidIntervals,1);
  assert.equal(r.cpuPeakPct,75);
  assert.equal(r.memoryPeakPct,87.5);
  assert.equal(r.rssPeakBytes,350);
  assert.equal(r.maxGapMs,1000);
  assert.equal(r.quotaVerified,false);
  assert.equal(r.continuousPeakVerified,false);
});
test("real OS resource snapshot exposes a positive total and nonnegative counters",()=>{
  const s=readHostResources();
  assert.ok(s.totalMemoryBytes>0);
  assert.ok(s.cpuCount>0);
  assert.ok(s.totalTicks>=s.idleTicks);
  assert.ok(s.rssBytes>0);
});
