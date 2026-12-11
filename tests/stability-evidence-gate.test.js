import test from "node:test";
import assert from "node:assert/strict";
import {classifyStabilityEvidence,STABILITY_SECONDS} from "../scripts/stability-evidence-gate.mjs";
const sha="a".repeat(40),digest="b".repeat(64);
const base=()=>({sha,paymentsDisabled:true,authorized:true,measurementsArtifactSha256:digest,sqlArtifactSha256:digest,schemaVerified:true,ledgerVerified:true,sustainedSeconds:STABILITY_SECONDS,maxSampleGapSeconds:60,healthChecks:1440,healthFailures:0,integrity:{duplicateCount:0,lossCount:0,unresolvedConflicts:0,expectedDebits:10,actualDebits:10,expectedCredits:10,actualCredits:10},endpoints:{"/api/game/state":{p50:10,p95:100,p99:200,samples:100},"/api/game/action":{p50:10,p95:100,p99:200,samples:100},"/api/realtime/eldoria/ticket":{p50:10,p95:100,p99:200,samples:100}},plannedAttempts:10000,attempts:10000,errors:0});
test("estabilidade 24h passa sem minimo de jogadores",()=>{
 const out=classifyStabilityEvidence(base(),{EXPECTED_SHA:sha});
 assert.equal(out.status,"PASS");assert.equal(out.minimumPlayers,null);assert.equal(out.launchAuthorized,false);
});
test("janela menor que 24h reprova",()=>{
 const e=base();e.sustainedSeconds=3600;
 assert.equal(classifyStabilityEvidence(e,{EXPECTED_SHA:sha}).status,"FAIL");
});
test("duplicacao reprova mesmo com estabilidade",()=>{
 const e=base();e.integrity.duplicateCount=1;
 assert.equal(classifyStabilityEvidence(e,{EXPECTED_SHA:sha}).status,"FAIL");
});
test("sem evidencia positiva fica inconclusivo",()=>{
 const e=base();delete e.sqlArtifactSha256;
 assert.equal(classifyStabilityEvidence(e,{EXPECTED_SHA:sha}).status,"INCONCLUSIVO");
});
test("sha divergente fica inconclusivo",()=>{
 assert.equal(classifyStabilityEvidence(base(),{EXPECTED_SHA:"c".repeat(40)}).status,"INCONCLUSIVO");
});

// No minimum of real players is required. Technical probes must still exist.
test("zero jogadores reais com sondas positivas pode passar",()=>{
 const e={...base(),realPlayers:0};
 assert.equal(classifyStabilityEvidence(e,{EXPECTED_SHA:sha}).status,"PASS");
});
test("zero tentativas tecnicas nao comprova estabilidade",()=>{
 const e={...base(),plannedAttempts:0,attempts:0,errors:0};
 assert.equal(classifyStabilityEvidence(e,{EXPECTED_SHA:sha}).status,"INCONCLUSIVO");
});
test("endpoint sem amostras nao comprova latencia",()=>{
 const e=base();e.endpoints["/api/game/action"].samples=0;
 assert.equal(classifyStabilityEvidence(e,{EXPECTED_SHA:sha}).status,"INCONCLUSIVO");
});
test("health isolado ou intervalo zero nao comprova 24h",()=>{
 for(const change of [{healthChecks:1},{maxSampleGapSeconds:0},{healthFailures:1441}]){
  assert.equal(classifyStabilityEvidence({...base(),...change},{EXPECTED_SHA:sha}).status,"INCONCLUSIVO");
 }
});
test("ledger sem debitos e creditos nao comprova reconciliacao",()=>{
 const e=base();Object.assign(e.integrity,{expectedDebits:0,actualDebits:0,expectedCredits:0,actualCredits:0});
 assert.equal(classifyStabilityEvidence(e,{EXPECTED_SHA:sha}).status,"INCONCLUSIVO");
});
test("limites de latencia e erro permanecem obrigatorios",()=>{
 const e=base();e.endpoints["/api/game/action"]={p50:10,p95:301,p99:400,samples:100};
 assert.equal(classifyStabilityEvidence(e,{EXPECTED_SHA:sha}).status,"FAIL");
 assert.equal(classifyStabilityEvidence({...base(),errors:10},{EXPECTED_SHA:sha}).status,"FAIL");
});
