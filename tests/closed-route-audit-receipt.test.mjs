import assert from "node:assert/strict";
import test from "node:test";
import { buildClosedRouteAuditReceipt as build } from "../scripts/closed-route-audit-receipt.mjs";
import { readRecoveryConfig } from "../scripts/plan-closed-route-recovery.mjs";

const actualTargetSha = "a".repeat(40), approvedPreviousSha = "b".repeat(40);
const baseline = {proven:true, exposureClosed:true, activeVersionId:"11111111-1111-1111-1111-111111111111",
  releaseSha:approvedPreviousSha, cron:["* * * * *"], criticalBindings:{d1Id:"7e63af59-d9ff-4159-a9cf-b02e35b92605",roomId:"c".repeat(32)}};
const config=readRecoveryConfig();
const inputs = {actualTargetSha, approvedTargetSha:actualTargetSha, approvedPreviousSha, baseline, config};
test("coerente e deterministico; cron anterior inventariado nao autoriza escrita",()=>{
  const r=build(inputs);
  assert.equal(r.previousCronCount,1);
  assert.equal(r.targetSha,actualTargetSha);
  assert.equal(r.status,"planned-not-installed");
  assert.match(r.frozenConfigSha256,/^[a-f0-9]{64}$/);
  assert.deepEqual(r,build(inputs));
  assert.notEqual(r.frozenConfigSha256,build({...inputs,config:{...config,compatibility_date:"2026-11-30"}}).frozenConfigSha256);
  assert.equal(r.deploymentAuthorized,false); assert.equal(r.writerIsolationVerified,false);
  assert.equal(r.databaseHomologated,false); assert.equal(r.activeTargetVerified,false);
  assert(!JSON.stringify(r).includes(baseline.criticalBindings.roomId));
});
for (const [label,data] of Object.entries({
  "alvo divergente":{approvedTargetSha:approvedPreviousSha},
  "404 publico":{baseline:{status:404}},
  "previas expostas":{baseline:{...baseline,exposureClosed:false}},
  "DO inesperado ou ausente":{baseline:{...baseline,criticalBindings:{...baseline.criticalBindings,roomId:"invalid"}}},
  "D1 inesperado":{baseline:{...baseline,criticalBindings:{...baseline.criticalBindings,d1Id:"wrong"}}},
  "cron nao inventariado":{baseline:{...baseline,cron:null}},
  "SHA anterior errado":{baseline:{...baseline,releaseSha:actualTargetSha}},
})) test(label+" bloqueia recibo",()=>assert.throws(()=>build({...inputs,...data})));
