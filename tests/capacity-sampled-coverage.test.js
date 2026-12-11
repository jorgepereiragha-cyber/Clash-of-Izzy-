import test from "node:test";
import assert from "node:assert/strict";
import {sampledCoverage} from "../scripts/capacity-sampled-coverage.mjs";

const fixture=(shift=0)=>({accounts:300,startedAt:1000,endedAt:20000,
  samples:[1000,2000,3000,4000,5000].map(atMs=>({atMs:atMs+shift,active:300,openSockets:300}))});
test("three partitions share a sampled full-coverage window, not a continuous proof",()=>{
  const r=sampledCoverage([fixture(),fixture(),fixture()],1000,5000);
  assert.equal(r.longestSampledFullCoverageMs,4000);
  assert.equal(r.continuousConnectivityVerified,false);
});
test("time offsets shorten the common sampled window",()=>{
  assert.equal(sampledCoverage([fixture(),fixture(1000)],1000,5000).longestSampledFullCoverageMs,3000);
});
test("a missing socket breaks the qualifying sampled interval",()=>{
  const dropped=fixture();
  dropped.samples[2].openSockets=299;
  const r=sampledCoverage([fixture(),dropped],1000,5000);
  assert.equal(r.longestSampledFullCoverageMs,1000);
  assert.equal(r.commonSampledFullCoverageMs,2000);
});
test("a seven-second gap cannot be counted as coverage",()=>{
  const gap={...fixture(),samples:[{atMs:1000,active:300,openSockets:300},{atMs:8000,active:300,openSockets:300}]};
  assert.equal(sampledCoverage([gap,gap],1000,8000).longestSampledFullCoverageMs,0);
});
test("reject absent samples",()=>{
  assert.throws(()=>sampledCoverage([fixture(),{...fixture(),samples:[]}],1000,5000));
});
test("reject unordered samples",()=>{
  assert.throws(()=>sampledCoverage([fixture(),{...fixture(),samples:fixture().samples.reverse()}],1000,5000));
});
test("reject socket counts greater than active accounts",()=>{
  const p=fixture();p.samples[0].active=299;
  assert.throws(()=>sampledCoverage([fixture(),p],1000,5000));
});
