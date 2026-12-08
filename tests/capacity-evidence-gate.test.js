import test from "node:test";
import assert from "node:assert/strict";
import {readCapacityConfig,classifyCapacityEvidence,classifyCapacitySequence} from "../scripts/capacity-evidence-gate.mjs";
const sample=()=>{
 const sha="a".repeat(40),database="12345678-1234-1234-1234-123456789012",d="b".repeat(64);
 const config=readCapacityConfig({EXPECTED_SHA:sha,EXPECTED_BETA_UUID:database});
 const metric={p50:40,p95:100,p99:250,samples:1000};
 return {config,e:{sha,databaseUuid:database,databaseName:"clash-of-izzy-beta-db",isolatedBeta:true,paymentsDisabled:true,authorized:true,sqlArtifactSha256:d,measurementsArtifactSha256:d,schemaVerified:true,ledgerVerified:true,integrity:{duplicateCount:0,lossCount:0,unresolvedConflicts:0,claims:10,protectedExcess:10,expectedDebits:10,actualDebits:10,expectedCredits:10,actualCredits:10},externalWaf:false,generatorMeasurementComplete:true,generators:[{id:"a",accounts:450,cpuPeakPct:50,memoryPeakPct:40,eventLoopP99Ms:20},{id:"b",accounts:450,cpuPeakPct:50,memoryPeakPct:40,eventLoopP99Ms:20}],barrierAccounts:900,minimumActiveAccounts:900,concurrentSettlements:150,successfulDistinctReconnects:450,plannedAttempts:100000,attempts:100000,errors:0,unexpectedWsDrops:0,sustainedSeconds:1800,maxSampleGapSeconds:5,uniqueAccountCoverageVerified:true,gameplayMixVerified:true,d1:{statementsPerSecond:300,rowsWrittenPerSecond:300,batchesPerSecond:100,serviceP95Ms:5,writesPerActivePlayerSecond:0.33,overloadErrors:0},workerDoMetricsVerified:true,endpoints:{"/api/game/state":metric,"/api/game/action":metric,"/api/realtime/eldoria/ticket":metric},heartbeat:metric}};
};
const {config,e}=sample();
const state={openRealms:1,imperialThrones:1,throneMarkers:1,castlesOutsideRealm1:0,invalidThrones:0};
const worldAudit={before:state,after:state};
const cases=[["synthetic valid",{"sha":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","databaseUuid":"12345678-1234-1234-1234-123456789012","databaseName":"clash-of-izzy-beta-db","isolatedBeta":true,"paymentsDisabled":true,"authorized":true,"sqlArtifactSha256":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","measurementsArtifactSha256":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","schemaVerified":true,"ledgerVerified":true,"integrity":{"duplicateCount":0,"lossCount":0,"unresolvedConflicts":0,"claims":10,"protectedExcess":10,"expectedDebits":10,"actualDebits":10,"expectedCredits":10,"actualCredits":10},"externalWaf":false,"generatorMeasurementComplete":true,"generators":[{"id":"a","accounts":450,"cpuPeakPct":50,"memoryPeakPct":40,"eventLoopP99Ms":20},{"id":"b","accounts":450,"cpuPeakPct":50,"memoryPeakPct":40,"eventLoopP99Ms":20}],"barrierAccounts":900,"minimumActiveAccounts":900,"concurrentSettlements":150,"successfulDistinctReconnects":450,"plannedAttempts":100000,"attempts":100000,"errors":0,"unexpectedWsDrops":0,"sustainedSeconds":1800,"maxSampleGapSeconds":5,"uniqueAccountCoverageVerified":true,"gameplayMixVerified":true,"d1":{"statementsPerSecond":300,"rowsWrittenPerSecond":300,"batchesPerSecond":100,"serviceP95Ms":5,"writesPerActivePlayerSecond":0.33,"overloadErrors":0},"workerDoMetricsVerified":true,"endpoints":{"/api/game/state":{"p50":40,"p95":100,"p99":250,"samples":1000},"/api/game/action":{"p50":40,"p95":100,"p99":250,"samples":1000},"/api/realtime/eldoria/ticket":{"p50":40,"p95":100,"p99":250,"samples":1000}},"heartbeat":{"p50":40,"p95":100,"p99":250,"samples":1000}},"PASS"],["no SQL",{"sha":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","databaseUuid":"12345678-1234-1234-1234-123456789012","databaseName":"clash-of-izzy-beta-db","isolatedBeta":true,"paymentsDisabled":true,"authorized":true,"sqlArtifactSha256":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","measurementsArtifactSha256":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","schemaVerified":true,"ledgerVerified":false,"integrity":{"duplicateCount":0,"lossCount":0,"unresolvedConflicts":0,"claims":10,"protectedExcess":10,"expectedDebits":10,"actualDebits":10,"expectedCredits":10,"actualCredits":10},"externalWaf":false,"generatorMeasurementComplete":true,"generators":[{"id":"a","accounts":450,"cpuPeakPct":50,"memoryPeakPct":40,"eventLoopP99Ms":20},{"id":"b","accounts":450,"cpuPeakPct":50,"memoryPeakPct":40,"eventLoopP99Ms":20}],"barrierAccounts":900,"minimumActiveAccounts":900,"concurrentSettlements":150,"successfulDistinctReconnects":450,"plannedAttempts":100000,"attempts":100000,"errors":0,"unexpectedWsDrops":0,"sustainedSeconds":1800,"maxSampleGapSeconds":5,"uniqueAccountCoverageVerified":true,"gameplayMixVerified":true,"d1":{"statementsPerSecond":300,"rowsWrittenPerSecond":300,"batchesPerSecond":100,"serviceP95Ms":5,"writesPerActivePlayerSecond":0.33,"overloadErrors":0},"workerDoMetricsVerified":true,"endpoints":{"/api/game/state":{"p50":40,"p95":100,"p99":250,"samples":1000},"/api/game/action":{"p50":40,"p95":100,"p99":250,"samples":1000},"/api/realtime/eldoria/ticket":{"p50":40,"p95":100,"p99":250,"samples":1000}},"heartbeat":{"p50":40,"p95":100,"p99":250,"samples":1000}},"INCONCLUSIVO"],["generator saturated",{"sha":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","databaseUuid":"12345678-1234-1234-1234-123456789012","databaseName":"clash-of-izzy-beta-db","isolatedBeta":true,"paymentsDisabled":true,"authorized":true,"sqlArtifactSha256":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","measurementsArtifactSha256":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","schemaVerified":true,"ledgerVerified":true,"integrity":{"duplicateCount":0,"lossCount":0,"unresolvedConflicts":0,"claims":10,"protectedExcess":10,"expectedDebits":10,"actualDebits":10,"expectedCredits":10,"actualCredits":10},"externalWaf":false,"generatorMeasurementComplete":true,"generators":[{"id":"a","accounts":450,"cpuPeakPct":95,"memoryPeakPct":40,"eventLoopP99Ms":20},{"id":"b","accounts":450,"cpuPeakPct":95,"memoryPeakPct":40,"eventLoopP99Ms":20}],"barrierAccounts":900,"minimumActiveAccounts":900,"concurrentSettlements":150,"successfulDistinctReconnects":450,"plannedAttempts":100000,"attempts":100000,"errors":0,"unexpectedWsDrops":0,"sustainedSeconds":1800,"maxSampleGapSeconds":5,"uniqueAccountCoverageVerified":true,"gameplayMixVerified":true,"d1":{"statementsPerSecond":300,"rowsWrittenPerSecond":300,"batchesPerSecond":100,"serviceP95Ms":5,"writesPerActivePlayerSecond":0.33,"overloadErrors":0},"workerDoMetricsVerified":true,"endpoints":{"/api/game/state":{"p50":40,"p95":100,"p99":250,"samples":1000},"/api/game/action":{"p50":40,"p95":100,"p99":250,"samples":1000},"/api/realtime/eldoria/ticket":{"p50":40,"p95":100,"p99":250,"samples":1000}},"heartbeat":{"p50":40,"p95":100,"p99":250,"samples":1000}},"INCONCLUSIVO"],["external WAF",{"sha":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","databaseUuid":"12345678-1234-1234-1234-123456789012","databaseName":"clash-of-izzy-beta-db","isolatedBeta":true,"paymentsDisabled":true,"authorized":true,"sqlArtifactSha256":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","measurementsArtifactSha256":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","schemaVerified":true,"ledgerVerified":true,"integrity":{"duplicateCount":0,"lossCount":0,"unresolvedConflicts":0,"claims":10,"protectedExcess":10,"expectedDebits":10,"actualDebits":10,"expectedCredits":10,"actualCredits":10},"externalWaf":true,"generatorMeasurementComplete":true,"generators":[{"id":"a","accounts":450,"cpuPeakPct":50,"memoryPeakPct":40,"eventLoopP99Ms":20},{"id":"b","accounts":450,"cpuPeakPct":50,"memoryPeakPct":40,"eventLoopP99Ms":20}],"barrierAccounts":900,"minimumActiveAccounts":900,"concurrentSettlements":150,"successfulDistinctReconnects":450,"plannedAttempts":100000,"attempts":100000,"errors":0,"unexpectedWsDrops":0,"sustainedSeconds":1800,"maxSampleGapSeconds":5,"uniqueAccountCoverageVerified":true,"gameplayMixVerified":true,"d1":{"statementsPerSecond":300,"rowsWrittenPerSecond":300,"batchesPerSecond":100,"serviceP95Ms":5,"writesPerActivePlayerSecond":0.33,"overloadErrors":0},"workerDoMetricsVerified":true,"endpoints":{"/api/game/state":{"p50":40,"p95":100,"p99":250,"samples":1000},"/api/game/action":{"p50":40,"p95":100,"p99":250,"samples":1000},"/api/realtime/eldoria/ticket":{"p50":40,"p95":100,"p99":250,"samples":1000}},"heartbeat":{"p50":40,"p95":100,"p99":250,"samples":1000}},"INCONCLUSIVO"],["short soak",{"sha":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","databaseUuid":"12345678-1234-1234-1234-123456789012","databaseName":"clash-of-izzy-beta-db","isolatedBeta":true,"paymentsDisabled":true,"authorized":true,"sqlArtifactSha256":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","measurementsArtifactSha256":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","schemaVerified":true,"ledgerVerified":true,"integrity":{"duplicateCount":0,"lossCount":0,"unresolvedConflicts":0,"claims":10,"protectedExcess":10,"expectedDebits":10,"actualDebits":10,"expectedCredits":10,"actualCredits":10},"externalWaf":false,"generatorMeasurementComplete":true,"generators":[{"id":"a","accounts":450,"cpuPeakPct":50,"memoryPeakPct":40,"eventLoopP99Ms":20},{"id":"b","accounts":450,"cpuPeakPct":50,"memoryPeakPct":40,"eventLoopP99Ms":20}],"barrierAccounts":900,"minimumActiveAccounts":900,"concurrentSettlements":150,"successfulDistinctReconnects":450,"plannedAttempts":100000,"attempts":100000,"errors":0,"unexpectedWsDrops":0,"sustainedSeconds":1799,"maxSampleGapSeconds":5,"uniqueAccountCoverageVerified":true,"gameplayMixVerified":true,"d1":{"statementsPerSecond":300,"rowsWrittenPerSecond":300,"batchesPerSecond":100,"serviceP95Ms":5,"writesPerActivePlayerSecond":0.33,"overloadErrors":0},"workerDoMetricsVerified":true,"endpoints":{"/api/game/state":{"p50":40,"p95":100,"p99":250,"samples":1000},"/api/game/action":{"p50":40,"p95":100,"p99":250,"samples":1000},"/api/realtime/eldoria/ticket":{"p50":40,"p95":100,"p99":250,"samples":1000}},"heartbeat":{"p50":40,"p95":100,"p99":250,"samples":1000}},"FAIL"],["duplicate",{"sha":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","databaseUuid":"12345678-1234-1234-1234-123456789012","databaseName":"clash-of-izzy-beta-db","isolatedBeta":true,"paymentsDisabled":true,"authorized":true,"sqlArtifactSha256":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","measurementsArtifactSha256":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","schemaVerified":true,"ledgerVerified":true,"integrity":{"duplicateCount":1,"lossCount":0,"unresolvedConflicts":0,"claims":10,"protectedExcess":10,"expectedDebits":10,"actualDebits":10,"expectedCredits":10,"actualCredits":10},"externalWaf":false,"generatorMeasurementComplete":true,"generators":[{"id":"a","accounts":450,"cpuPeakPct":50,"memoryPeakPct":40,"eventLoopP99Ms":20},{"id":"b","accounts":450,"cpuPeakPct":50,"memoryPeakPct":40,"eventLoopP99Ms":20}],"barrierAccounts":900,"minimumActiveAccounts":900,"concurrentSettlements":150,"successfulDistinctReconnects":450,"plannedAttempts":100000,"attempts":100000,"errors":0,"unexpectedWsDrops":0,"sustainedSeconds":1800,"maxSampleGapSeconds":5,"uniqueAccountCoverageVerified":true,"gameplayMixVerified":true,"d1":{"statementsPerSecond":300,"rowsWrittenPerSecond":300,"batchesPerSecond":100,"serviceP95Ms":5,"writesPerActivePlayerSecond":0.33,"overloadErrors":0},"workerDoMetricsVerified":true,"endpoints":{"/api/game/state":{"p50":40,"p95":100,"p99":250,"samples":1000},"/api/game/action":{"p50":40,"p95":100,"p99":250,"samples":1000},"/api/realtime/eldoria/ticket":{"p50":40,"p95":100,"p99":250,"samples":1000}},"heartbeat":{"p50":40,"p95":100,"p99":250,"samples":1000}},"FAIL"],["wrong target",{"sha":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","databaseUuid":"12345678-1234-1234-1234-123456789012","databaseName":"production","isolatedBeta":true,"paymentsDisabled":true,"authorized":true,"sqlArtifactSha256":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","measurementsArtifactSha256":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","schemaVerified":true,"ledgerVerified":true,"integrity":{"duplicateCount":0,"lossCount":0,"unresolvedConflicts":0,"claims":10,"protectedExcess":10,"expectedDebits":10,"actualDebits":10,"expectedCredits":10,"actualCredits":10},"externalWaf":false,"generatorMeasurementComplete":true,"generators":[{"id":"a","accounts":450,"cpuPeakPct":50,"memoryPeakPct":40,"eventLoopP99Ms":20},{"id":"b","accounts":450,"cpuPeakPct":50,"memoryPeakPct":40,"eventLoopP99Ms":20}],"barrierAccounts":900,"minimumActiveAccounts":900,"concurrentSettlements":150,"successfulDistinctReconnects":450,"plannedAttempts":100000,"attempts":100000,"errors":0,"unexpectedWsDrops":0,"sustainedSeconds":1800,"maxSampleGapSeconds":5,"uniqueAccountCoverageVerified":true,"gameplayMixVerified":true,"d1":{"statementsPerSecond":300,"rowsWrittenPerSecond":300,"batchesPerSecond":100,"serviceP95Ms":5,"writesPerActivePlayerSecond":0.33,"overloadErrors":0},"workerDoMetricsVerified":true,"endpoints":{"/api/game/state":{"p50":40,"p95":100,"p99":250,"samples":1000},"/api/game/action":{"p50":40,"p95":100,"p99":250,"samples":1000},"/api/realtime/eldoria/ticket":{"p50":40,"p95":100,"p99":250,"samples":1000}},"heartbeat":{"p50":40,"p95":100,"p99":250,"samples":1000}},"INCONCLUSIVO"],["error limit",{"sha":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","databaseUuid":"12345678-1234-1234-1234-123456789012","databaseName":"clash-of-izzy-beta-db","isolatedBeta":true,"paymentsDisabled":true,"authorized":true,"sqlArtifactSha256":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","measurementsArtifactSha256":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","schemaVerified":true,"ledgerVerified":true,"integrity":{"duplicateCount":0,"lossCount":0,"unresolvedConflicts":0,"claims":10,"protectedExcess":10,"expectedDebits":10,"actualDebits":10,"expectedCredits":10,"actualCredits":10},"externalWaf":false,"generatorMeasurementComplete":true,"generators":[{"id":"a","accounts":450,"cpuPeakPct":50,"memoryPeakPct":40,"eventLoopP99Ms":20},{"id":"b","accounts":450,"cpuPeakPct":50,"memoryPeakPct":40,"eventLoopP99Ms":20}],"barrierAccounts":900,"minimumActiveAccounts":900,"concurrentSettlements":150,"successfulDistinctReconnects":450,"plannedAttempts":100000,"attempts":100000,"errors":100,"unexpectedWsDrops":0,"sustainedSeconds":1800,"maxSampleGapSeconds":5,"uniqueAccountCoverageVerified":true,"gameplayMixVerified":true,"d1":{"statementsPerSecond":300,"rowsWrittenPerSecond":300,"batchesPerSecond":100,"serviceP95Ms":5,"writesPerActivePlayerSecond":0.33,"overloadErrors":0},"workerDoMetricsVerified":true,"endpoints":{"/api/game/state":{"p50":40,"p95":100,"p99":250,"samples":1000},"/api/game/action":{"p50":40,"p95":100,"p99":250,"samples":1000},"/api/realtime/eldoria/ticket":{"p50":40,"p95":100,"p99":250,"samples":1000}},"heartbeat":{"p50":40,"p95":100,"p99":250,"samples":1000}},"FAIL"],["incomplete barrier",{"sha":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","databaseUuid":"12345678-1234-1234-1234-123456789012","databaseName":"clash-of-izzy-beta-db","isolatedBeta":true,"paymentsDisabled":true,"authorized":true,"sqlArtifactSha256":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","measurementsArtifactSha256":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","schemaVerified":true,"ledgerVerified":true,"integrity":{"duplicateCount":0,"lossCount":0,"unresolvedConflicts":0,"claims":10,"protectedExcess":10,"expectedDebits":10,"actualDebits":10,"expectedCredits":10,"actualCredits":10},"externalWaf":false,"generatorMeasurementComplete":true,"generators":[{"id":"a","accounts":450,"cpuPeakPct":50,"memoryPeakPct":40,"eventLoopP99Ms":20},{"id":"b","accounts":450,"cpuPeakPct":50,"memoryPeakPct":40,"eventLoopP99Ms":20}],"barrierAccounts":900,"minimumActiveAccounts":899,"concurrentSettlements":150,"successfulDistinctReconnects":450,"plannedAttempts":100000,"attempts":100000,"errors":0,"unexpectedWsDrops":0,"sustainedSeconds":1800,"maxSampleGapSeconds":5,"uniqueAccountCoverageVerified":true,"gameplayMixVerified":true,"d1":{"statementsPerSecond":300,"rowsWrittenPerSecond":300,"batchesPerSecond":100,"serviceP95Ms":5,"writesPerActivePlayerSecond":0.33,"overloadErrors":0},"workerDoMetricsVerified":true,"endpoints":{"/api/game/state":{"p50":40,"p95":100,"p99":250,"samples":1000},"/api/game/action":{"p50":40,"p95":100,"p99":250,"samples":1000},"/api/realtime/eldoria/ticket":{"p50":40,"p95":100,"p99":250,"samples":1000}},"heartbeat":{"p50":40,"p95":100,"p99":250,"samples":1000}},"FAIL"],["missing coverage",{"sha":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","databaseUuid":"12345678-1234-1234-1234-123456789012","databaseName":"clash-of-izzy-beta-db","isolatedBeta":true,"paymentsDisabled":true,"authorized":true,"sqlArtifactSha256":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","measurementsArtifactSha256":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","schemaVerified":true,"ledgerVerified":true,"integrity":{"duplicateCount":0,"lossCount":0,"unresolvedConflicts":0,"claims":10,"protectedExcess":10,"expectedDebits":10,"actualDebits":10,"expectedCredits":10,"actualCredits":10},"externalWaf":false,"generatorMeasurementComplete":true,"generators":[{"id":"a","accounts":450,"cpuPeakPct":50,"memoryPeakPct":40,"eventLoopP99Ms":20},{"id":"b","accounts":450,"cpuPeakPct":50,"memoryPeakPct":40,"eventLoopP99Ms":20}],"barrierAccounts":900,"minimumActiveAccounts":900,"concurrentSettlements":150,"successfulDistinctReconnects":450,"plannedAttempts":100000,"attempts":100000,"errors":0,"unexpectedWsDrops":0,"sustainedSeconds":1800,"maxSampleGapSeconds":5,"uniqueAccountCoverageVerified":false,"gameplayMixVerified":true,"d1":{"statementsPerSecond":300,"rowsWrittenPerSecond":300,"batchesPerSecond":100,"serviceP95Ms":5,"writesPerActivePlayerSecond":0.33,"overloadErrors":0},"workerDoMetricsVerified":true,"endpoints":{"/api/game/state":{"p50":40,"p95":100,"p99":250,"samples":1000},"/api/game/action":{"p50":40,"p95":100,"p99":250,"samples":1000},"/api/realtime/eldoria/ticket":{"p50":40,"p95":100,"p99":250,"samples":1000}},"heartbeat":{"p50":40,"p95":100,"p99":250,"samples":1000}},"INCONCLUSIVO"]];
for(const [name,input,status] of cases)test(name,()=>{const result=classifyCapacityEvidence({...input,worldAudit},config);assert.equal(result.status,status);assert.equal(result.launchAuthorized,false)});
test("stage parameters cannot weaken the gate",()=>{for(const players of [100,300,600,900]){const cfg=readCapacityConfig({EXPECTED_SHA:config.sha,EXPECTED_BETA_UUID:config.database,PLAYERS:String(players)});assert.equal(cfg.settlements,Math.ceil(players/6));assert.equal(cfg.reconnects,players/2)};assert.throws(()=>readCapacityConfig({EXPECTED_SHA:config.sha,EXPECTED_BETA_UUID:config.database,PLAYERS:"900",SETTLEMENTS:"50"}));assert.throws(()=>readCapacityConfig({EXPECTED_SHA:config.sha,EXPECTED_BETA_UUID:config.database,SOAK_SECONDS:"900"}))});

const env={EXPECTED_SHA:config.sha,EXPECTED_BETA_UUID:config.database};
function wave(stage,index){
 const c=readCapacityConfig({...env,PLAYERS:String(stage)}),fromEpochMs=1700000000000+index*4000000;
 return {stage,evidence:{...structuredClone(e),worldAudit:structuredClone(worldAudit),fromEpochMs,
   toEpochMs:fromEpochMs+c.seconds*1000,sustainedSeconds:c.seconds,
   measurementsArtifactSha256:(index+1).toString(16).repeat(64),
   generators:e.generators.map(g=>({...g,accounts:stage/2})),
   barrierAccounts:stage,minimumActiveAccounts:stage,
   concurrentSettlements:c.settlements,successfulDistinctReconnects:c.reconnects}};
}
test("ordered stages include 100; 600 is diagnostic and 900 retains 30 minutes",()=>{
 for(const order of [[100,300,900],[100,300,600,900]]){
  const r=classifyCapacitySequence(order.map(wave),env);
  assert.equal(r.status,"PASS");assert.equal(r.launchAuthorized,false);
 }
 const rows=[300,900].map(wave);
 assert.equal(classifyCapacitySequence(rows,env).status,"INCONCLUSIVO");
});
test("sequence stops at 300 for loss or duplicates, even with valid 900 evidence",()=>{
 for(const k of ["duplicateCount","lossCount"]){
  const rows=[100,300,900].map(wave);rows[1].evidence.integrity[k]=1;
  const r=classifyCapacitySequence(rows,env);
  assert.equal(r.status,"FAIL");assert.equal(r.blockedAt,300);
 }
});
test("invalid world and unproven reconciliation do not pass",()=>{
 const rows=[100,300,900].map(wave);rows[0].evidence.worldAudit.after.imperialThrones=2;
 assert.equal(classifyCapacitySequence(rows,env).status,"FAIL");
 const empty=[100,300,900].map(wave);
 for(const k of ["expectedDebits","actualDebits","expectedCredits","actualCredits"])empty[0].evidence.integrity[k]=0;
 assert.equal(classifyCapacitySequence(empty,env).status,"INCONCLUSIVO");
});
test("different SHA, overlapping windows and reused measurements do not pass",()=>{
 for(const mutate of [
  r=>{r[1].evidence.sha="d".repeat(40)},
  r=>{r[1].evidence.fromEpochMs=r[0].evidence.fromEpochMs},
  r=>{r[1].evidence.measurementsArtifactSha256=r[0].evidence.measurementsArtifactSha256}
 ]){
  const rows=[100,300,900].map(wave);mutate(rows);
  const result=classifyCapacitySequence(rows,env);
  assert.equal(result.status,"INCONCLUSIVO");assert.equal(result.blockedAt,300);
 }
});

import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { classifyCapacityBundle } from "../scripts/capacity-evidence-bundle.mjs";
const bundleEnv={EXPECTED_SHA:config.sha,EXPECTED_BETA_UUID:config.database};
function withBundle(tweak,check){
 const root=mkdtempSync(join(tmpdir(),"izzy-no-network-bundle-"));
 try {
  let start=1_700_000_000_000;
  const reports=[100,300,900].map(stage=>{
   const time=stage===900?1800:900;
   const summary={...structuredClone(e),worldAudit:structuredClone(worldAudit),sustainedSeconds:time,
      barrierAccounts:stage,minimumActiveAccounts:stage,concurrentSettlements:Math.ceil(stage/6),
      successfulDistinctReconnects:stage/2,fromEpochMs:start,toEpochMs:start+time*1000};
   summary.generators.forEach(g=>g.accounts=stage/2);start=summary.toEpochMs+1;
   const dir=join(root,String(stage));mkdirSync(dir);
   for(const [kind,key] of [["sql","sqlArtifactSha256"],["measurements","measurementsArtifactSha256"]]){
    const bytes=JSON.stringify({kind,stage,...summary});
    writeFileSync(join(dir,kind+".json"),bytes);
    summary[key]=createHash("sha256").update(bytes).digest("hex");
   }
   return {stage,evidence:summary};
  });
  tweak(root,reports);
  writeFileSync(join(root,"reports.json"),JSON.stringify(reports));
  check(classifyCapacityBundle(root,bundleEnv));
 }finally{rmSync(root,{recursive:true,force:true})}
}
test("verify actual receipts for all three stages, never authorize a release",()=>{
 withBundle(()=>{},r=>{assert.equal(r.status,"PASS");assert.equal(r.receiptBytesVerified,true);assert.equal(r.provenanceVerified,false);assert.equal(r.launchAuthorized,false);});
});
test("reject a summary claiming a changed metric despite matching artifact hashes",()=>{
 withBundle((_,xs)=>{xs[1].evidence.errors=1;},r=>{assert.equal(r.status,"INCONCLUSIVO");assert.equal(r.blockedAt,300);assert.match(r.reasons[0],/summary field errors/);});
});
test("reject missing or replaced receipts instead of accepting hash-shaped strings",()=>{
 withBundle(root=>{rmSync(join(root,"900","sql.json"));},r=>{assert.equal(r.status,"INCONCLUSIVO");assert.equal(r.blockedAt,900);});
 withBundle(root=>{writeFileSync(join(root,"900","sql.json"),"{}");},r=>{assert.equal(r.status,"INCONCLUSIVO");assert.match(r.reasons[0],/SHA-256/);});
});
test("reject symlink receipts and unrelated measurement windows",()=>{
 withBundle(root=>{const path=join(root,"900","sql.json");rmSync(path);symlinkSync(join(root,"300","sql.json"),path);},r=>{assert.equal(r.status,"INCONCLUSIVO");assert.match(r.reasons[0],/regular file/);});
 withBundle((root,xs)=>{const e=xs[2].evidence;const bytes=JSON.stringify({kind:"measurements",stage:900,...e,toEpochMs:e.toEpochMs-1});writeFileSync(join(root,"900","measurements.json"),bytes);e.measurementsArtifactSha256=createHash("sha256").update(bytes).digest("hex");},r=>{assert.equal(r.status,"INCONCLUSIVO");assert.match(r.reasons[0],/toEpochMs/);});
});

test("24-hour release evidence requires 86400 seconds at 900, without weakening ramp stages",()=>{
 const strict={...env,CAPACITY_REQUIRE_24H:"true"};
 assert.equal(readCapacityConfig({...strict,PLAYERS:"100"}).seconds,900);
 assert.equal(readCapacityConfig({...strict,PLAYERS:"300"}).seconds,900);
 assert.equal(readCapacityConfig({...strict,PLAYERS:"600"}).seconds,900);
 assert.equal(readCapacityConfig({...strict,PLAYERS:"900"}).seconds,86400);
 assert.throws(()=>readCapacityConfig({...strict,PLAYERS:"900",SOAK_SECONDS:"86399"}));
 assert.throws(()=>readCapacityConfig({...strict,CAPACITY_REQUIRE_24H:"invalid"}));
 const rows=[100,300,600,900].map(wave);
 const short=classifyCapacitySequence(rows,strict);
 assert.equal(short.status,"FAIL");assert.equal(short.blockedAt,900);
 const last=rows[3].evidence;
 last.sustainedSeconds=86400;
 last.toEpochMs=last.fromEpochMs+86400000;
 const long=classifyCapacitySequence(rows,strict);
 assert.equal(long.status,"PASS");assert.equal(long.launchAuthorized,false);
 last.toEpochMs-=1000;
 assert.equal(classifyCapacitySequence(rows,strict).status,"INCONCLUSIVO");
});


test("reject impossible distinct account totals beyond each stage population",()=>{
 for(const stage of [100,300,600,900]){
  const row=wave(stage,0);
  const cfg=readCapacityConfig({...env,PLAYERS:String(stage)});
  assert.equal(classifyCapacityEvidence(row.evidence,cfg).status,"PASS");
  for(const key of ["barrierAccounts","minimumActiveAccounts","successfulDistinctReconnects"]){
   const result=classifyCapacityEvidence({...row.evidence,[key]:stage+1},cfg);
   assert.equal(result.status,"INCONCLUSIVO",key+" at "+stage);
   assert.match(result.reasons.join(" "),/Distinct account count exceeds/);
   assert.equal(result.launchAuthorized,false);
  }
 }
});


test("sequence reports explicit diagnostic versus 24h qualification without authorizing release",()=>{
 const rows=[100,300,600,900].map(wave);
 const strict={...env,CAPACITY_REQUIRE_24H:"true"};
 const diagnostic=classifyCapacitySequence(rows,env);
 assert.equal(diagnostic.status,"PASS");
 assert.equal(diagnostic.qualificationMode,"diagnostic");
 assert.equal(diagnostic.requiredFinalSoakSeconds,1800);
 const short=classifyCapacitySequence(rows,strict);
 assert.equal(short.status,"FAIL");
 assert.equal(short.qualificationMode,"24h");
 assert.equal(short.requiredFinalSoakSeconds,86400);
 const invalid=classifyCapacitySequence(rows,{...env,CAPACITY_REQUIRE_24H:"bad"});
 assert.equal(invalid.status,"INCONCLUSIVO");
 assert.equal(invalid.qualificationMode,"invalid");
 assert.equal(invalid.requiredFinalSoakSeconds,null);
 rows[3].evidence.sustainedSeconds=86400;
 rows[3].evidence.toEpochMs=rows[3].evidence.fromEpochMs+86400000;
 const full=classifyCapacitySequence(rows,strict);
 assert.equal(full.status,"PASS");
 assert.equal(full.qualificationMode,"24h");
 assert.equal(full.requiredFinalSoakSeconds,86400);
 for(const result of [diagnostic,short,invalid,full])assert.equal(result.launchAuthorized,false);
});


test("bundle rejections preserve qualification context and never certify unverified receipts",()=>{
 const root=mkdtempSync(join(tmpdir(),"izzy-rejected-qualification-"));
 try{
  for(const [mode,qualification,seconds] of [["false","diagnostic",1800],["true","24h",86400],["invalid","invalid",null]]){
   const result=classifyCapacityBundle(root,{...bundleEnv,CAPACITY_REQUIRE_24H:mode});
   assert.equal(result.status,"INCONCLUSIVO");
   assert.equal(result.qualificationMode,qualification);
   assert.equal(result.requiredFinalSoakSeconds,seconds);
   assert.equal(result.receiptBytesVerified,false);
   assert.equal(result.provenanceVerified,false);
   assert.equal(result.launchAuthorized,false);
  }
 }finally{rmSync(root,{recursive:true,force:true})}
});


test("reject production and shared Preview UUIDs even with plausible isolated-beta evidence",()=>{
 const binding=path=>JSON.parse(readFileSync(new URL("../"+path,import.meta.url),"utf8")).d1_databases[0].database_id;
 const beta=binding("wrangler.beta.jsonc");
 for(const path of ["wrangler.jsonc","wrangler.preview-migrations.jsonc"]){
  const uuid=binding(path);
  assert.notEqual(uuid,beta);
  for(const candidate of [uuid,uuid.toUpperCase()]){
   assert.throws(()=>readCapacityConfig({...env,EXPECTED_BETA_UUID:candidate}),/Production or shared Preview UUID/);
  }
 }
 assert.equal(readCapacityConfig({...env,EXPECTED_BETA_UUID:beta}).database,beta);
 assert.equal(readCapacityConfig(env).database,env.EXPECTED_BETA_UUID);
});
