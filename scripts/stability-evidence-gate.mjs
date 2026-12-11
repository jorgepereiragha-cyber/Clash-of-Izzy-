// Offline stability evidence validator. No network, no load generator, no deploy.
// Decisão do proprietário (11/12/2026, issue #794): sem quantidade mínima de
// jogadores para liberar. O gate é estabilidade de 24h, banco íntegro, zero
// duplicação/perda e latência/erros dentro do orçamento — com qualquer
// número de jogadores, inclusive zero. As demais proteções seguem iguais.
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
export const STABILITY_SECONDS=86400;
export function classifyStabilityEvidence(e,env={}){
 const result=(status,reasons)=>({status,minimumPlayers:null,requiredSeconds:STABILITY_SECONDS,launchAuthorized:false,reasons});
 const sha=env.EXPECTED_SHA;
 if(!/^[a-f0-9]{40}$/.test(sha??""))return result("INCONCLUSIVO",["Exact approved SHA required"]);
 const validN=v=>Number.isFinite(v)&&v>=0;
 const validCount=v=>Number.isSafeInteger(v)&&v>=0;
 const digest=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
 if(!e||e.sha!==sha||e.paymentsDisabled!==true||e.authorized!==true)return result("INCONCLUSIVO",["Unverified target/authorization"]);
 const missing=[];
 if(!digest(e.measurementsArtifactSha256)||!digest(e.sqlArtifactSha256)||e.schemaVerified!==true||e.ledgerVerified!==true)missing.push("Missing positive SQL or measurement evidence");
 if(!validN(e.sustainedSeconds)||!validN(e.maxSampleGapSeconds)||e.maxSampleGapSeconds===0||e.maxSampleGapSeconds>300)missing.push("Incomplete stability window coverage");
 if(!validCount(e.healthChecks)||!validCount(e.healthFailures)||e.healthFailures>e.healthChecks||e.healthChecks<Math.ceil(STABILITY_SECONDS/300)+1)missing.push("Missing or inconsistent health evidence");
 const inv=e.integrity;
 const keys=["duplicateCount","lossCount","unresolvedConflicts","expectedDebits","actualDebits","expectedCredits","actualCredits"];
 if(!inv||!keys.every(k=>validCount(inv[k])))missing.push("Missing integrity counters");
 else if(inv.duplicateCount||inv.lossCount||inv.unresolvedConflicts||inv.actualDebits!==inv.expectedDebits||inv.actualCredits!==inv.expectedCredits){
  if(missing.length)return result("INCONCLUSIVO",[...missing,"Suspected integrity divergence: stop and review"]);
  return result("FAIL",["Integrity divergence"]);
 }
 if(inv&&keys.every(k=>validCount(inv[k]))&&(inv.expectedDebits===0||inv.expectedCredits===0))missing.push("Missing positive synthetic ledger transactions");
 const endpoints=["/api/game/state","/api/game/action","/api/realtime/eldoria/ticket"];
 const triple=v=>v&&[v.p50,v.p95,v.p99].every(validN)&&v.p50<=v.p95&&v.p95<=v.p99;
 if(!e.endpoints||!endpoints.every(k=>triple(e.endpoints[k])&&validCount(e.endpoints[k].samples)&&e.endpoints[k].samples>0))missing.push("Missing endpoint percentiles");
 if(!validCount(e.plannedAttempts)||e.plannedAttempts===0||!validCount(e.attempts)||e.attempts===0||!validCount(e.errors)||e.errors>e.attempts||e.attempts>e.plannedAttempts)missing.push("Invalid attempt denominator");
 if(missing.length)return result("INCONCLUSIVO",missing);
 const fails=[];
 if(e.sustainedSeconds<STABILITY_SECONDS)fails.push("24h stability window missed");
 if(e.healthFailures>0)fails.push("Health failures during stability window");
 if((e.errors+e.plannedAttempts-e.attempts)/e.plannedAttempts>=0.001)fails.push("Error budget exceeded");
 if(endpoints.some(k=>e.endpoints[k].p95>300))fails.push("Latency SLO missed");
 return result(fails.length?"FAIL":"PASS",fails);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const report=JSON.parse(readFileSync(process.argv[2],"utf8"));
  const out=classifyStabilityEvidence(report,process.env);
  console.log(JSON.stringify(out));
  process.exitCode=out.status==="PASS"?0:1;
 }catch(error){console.error(error.message);process.exitCode=1}
}
