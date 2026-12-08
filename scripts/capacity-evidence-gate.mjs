// Offline evidence validator only. No network, no load generator, no deploy.
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
export function readCapacityConfig(env={}){
 const read=(name,fallback)=>{const raw=env[name]??String(fallback);if(!/^\d+$/.test(raw)||!Number.isSafeInteger(Number(raw)))throw Error("Invalid "+name);return Number(raw)};
 const players=read("PLAYERS",900);
 if(![100,300,600,900].includes(players))throw Error("PLAYERS must be 100, 300, 600 or 900");
 const mode=env.CAPACITY_REQUIRE_24H??"false";
 if(mode!=="true"&&mode!=="false")throw Error("Invalid CAPACITY_REQUIRE_24H");
 const longSoak=mode==="true"&&players===900;
 const minimumSeconds=longSoak?86400:players===900?1800:900;
 const maximumSeconds=longSoak?86400:3600;
 const settlements=read("SETTLEMENTS",Math.ceil(players/6)),reconnects=read("RECONNECTS",players/2),seconds=read("SOAK_SECONDS",minimumSeconds);
 if(settlements!==Math.ceil(players/6)||reconnects!==players/2||seconds<minimumSeconds||seconds>maximumSeconds)throw Error("Invalid or weakened stage gate");
 const sha=env.EXPECTED_SHA,database=env.EXPECTED_BETA_UUID;
 if(!/^[a-f0-9]{40}$/.test(sha??"")||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(database??""))throw Error("Exact approved SHA and beta UUID required");
 // The evidence target must never be the known production or shared Preview D1.
 if(new Set(["7e63af59-d9ff-4159-a9cf-b02e35b92605","6674c0ac-3636-4e57-bff8-23cf60ab9637"]).has(database.toLowerCase()))throw Error("Production or shared Preview UUID cannot qualify isolated beta capacity");
 const heartbeatP95=read("HEARTBEAT_P95_MS",300),heartbeatP99=read("HEARTBEAT_P99_MS",600);
 if(heartbeatP95<1||heartbeatP95>300||heartbeatP99<heartbeatP95||heartbeatP99>600)throw Error("Invalid heartbeat SLO");
 return {players,settlements,reconnects,seconds,sha,database,heartbeatP95,heartbeatP99};
}
export function classifyCapacityEvidence(e,c){
 const result=(status,reasons)=>({status,stage:c.players,launchAuthorized:false,reasons});
 const validN=v=>Number.isFinite(v)&&v>=0;
 const validCount=v=>Number.isSafeInteger(v)&&v>=0;
 const digest=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
 const triple=v=>v&&[v.p50,v.p95,v.p99].every(validN)&&v.p50<=v.p95&&v.p95<=v.p99;
 const missing=[];
 if(!e||e.sha!==c.sha||e.databaseUuid!==c.database||e.databaseName!=="clash-of-izzy-beta-db"||e.isolatedBeta!==true||e.paymentsDisabled!==true||e.authorized!==true)return result("INCONCLUSIVO",["Unverified target/authorization"]);
 if(!digest(e.sqlArtifactSha256)||e.schemaVerified!==true||e.ledgerVerified!==true||!digest(e.measurementsArtifactSha256))missing.push("Missing positive SQL or measurement evidence");
 const world=e.worldAudit;
 const worldKeys=["openRealms","imperialThrones","throneMarkers","castlesOutsideRealm1","invalidThrones"];
 if(!world||![world.before,world.after].every(s=>s&&worldKeys.every(k=>validCount(s[k])))){
   missing.push("Missing before/after realm and throne evidence");
 }else if(![world.before,world.after].every(s=>s.openRealms===1&&s.imperialThrones===1&&s.throneMarkers===1&&s.castlesOutsideRealm1===0&&s.invalidThrones===0)){
   return result(missing.length?"INCONCLUSIVO":"FAIL",[...missing,"World is not one realm and one throne: stop"]);
 }
 const inv=e.integrity;
 const keys=["duplicateCount","lossCount","unresolvedConflicts","claims","protectedExcess","expectedDebits","actualDebits","expectedCredits","actualCredits"];
 if(!inv||!keys.every(k=>validCount(inv[k])))missing.push("Missing integrity counters");
 else if(inv.duplicateCount||inv.lossCount||inv.unresolvedConflicts||inv.claims>inv.protectedExcess||inv.actualDebits!==inv.expectedDebits||inv.actualCredits!==inv.expectedCredits){
   if(missing.length)return result("INCONCLUSIVO",[...missing,"Suspected integrity divergence: stop and review"]);
   return result("FAIL",["Integrity divergence"]);
 }else if(inv.expectedDebits===0||inv.expectedCredits===0){
   missing.push("No positive debit and credit reconciliation");
 }
 if(e.externalWaf!==false||e.generatorMeasurementComplete!==true)missing.push("External throttling or generator evidence missing");
 const generators=e.generators;
 if(!Array.isArray(generators)||generators.length<2||generators.length>3||generators.some(g=>!g||typeof g!=="object")||new Set(generators.map(g=>g.id)).size!==generators.length||generators.some(g=>typeof g.id!=="string"||!g.id||!validCount(g.accounts)||g.accounts===0||!validN(g.cpuPeakPct)||g.cpuPeakPct>80||!validN(g.memoryPeakPct)||g.memoryPeakPct>80||!validN(g.eventLoopP99Ms)||g.eventLoopP99Ms>100)||generators.reduce((n,g)=>n+g.accounts,0)!==c.players)missing.push("Generator saturation or incomplete partitions");
 const counts=["barrierAccounts","minimumActiveAccounts","concurrentSettlements","successfulDistinctReconnects","plannedAttempts","attempts","errors","unexpectedWsDrops"];
 if(!counts.every(k=>validCount(e[k]))||!validN(e.sustainedSeconds)||!validN(e.maxSampleGapSeconds)||e.maxSampleGapSeconds>5||e.uniqueAccountCoverageVerified!==true||e.gameplayMixVerified!==true)missing.push("Incomplete simultaneous gameplay coverage");
 if(!e.d1||!["statementsPerSecond","rowsWrittenPerSecond","batchesPerSecond","serviceP95Ms","writesPerActivePlayerSecond"].every(k=>validN(e.d1[k]))||!validCount(e.d1.overloadErrors)||e.workerDoMetricsVerified!==true)missing.push("Missing D1/Worker/DO measurements");
 const endpoints=["/api/game/state","/api/game/action","/api/realtime/eldoria/ticket"];
 if(!e.endpoints||!endpoints.every(k=>triple(e.endpoints[k])&&validCount(e.endpoints[k].samples)&&e.endpoints[k].samples>0)||!triple(e.heartbeat)||!validCount(e.heartbeat.samples)||e.heartbeat.samples===0)missing.push("Missing endpoint or heartbeat percentiles");
 if(["barrierAccounts","minimumActiveAccounts","successfulDistinctReconnects"].some(k=>e[k]>c.players))missing.push("Distinct account count exceeds configured stage population");
 if(missing.length)return result("INCONCLUSIVO",missing);
 if(e.plannedAttempts===0||e.attempts===0||e.errors>e.attempts||e.attempts>e.plannedAttempts)return result("INCONCLUSIVO",["Invalid attempt denominator"]);
 const fails=[];
 if(e.barrierAccounts<c.players||e.minimumActiveAccounts<c.players||e.sustainedSeconds<c.seconds)fails.push("Active capacity/soak missed");
 if(e.concurrentSettlements<c.settlements||e.successfulDistinctReconnects<c.reconnects)fails.push("Concurrent settlement/reconnect gate missed");
 if((e.errors+e.plannedAttempts-e.attempts)/e.plannedAttempts>=0.001||e.errors/e.attempts>=0.001||e.d1.overloadErrors>0)fails.push("Error or overload budget exceeded");
 if(endpoints.some(k=>e.endpoints[k].p95>300)||e.heartbeat.p95>c.heartbeatP95||e.heartbeat.p99>c.heartbeatP99)fails.push("Latency SLO missed");
 if(e.unexpectedWsDrops>0)fails.push("Unexpected WebSocket drops");
 return result(fails.length?"FAIL":"PASS",fails);
}

export function classifyCapacitySequence(reports, env={}){
 const mode=env.CAPACITY_REQUIRE_24H??"false";
 const qualificationMode=mode==="true"?"24h":mode==="false"?"diagnostic":"invalid";
 const result=(status,stage,reasons=[])=>({status,blockedAt:stage,qualificationMode,requiredFinalSoakSeconds:qualificationMode==="24h"?86400:qualificationMode==="diagnostic"?1800:null,launchAuthorized:false,reasons});
 if(qualificationMode==="invalid")return result("INCONCLUSIVO",null,["Invalid CAPACITY_REQUIRE_24H"]);
 if(!Array.isArray(reports))return result("INCONCLUSIVO",100,["Missing ordered reports"]);
 const order=reports.map(r=>r?.stage).join(",");
 if(order!=="100,300,900"&&order!=="100,300,600,900")return result("INCONCLUSIVO",null,["Expected 100 → 300 → [600 optional] → 900"]);
 const digests=new Set();
 let priorEnd=-1;
 for(const {stage,evidence} of reports){
   if(!evidence||!Number.isSafeInteger(evidence.fromEpochMs)||!Number.isSafeInteger(evidence.toEpochMs)||
     evidence.fromEpochMs<=0||evidence.fromEpochMs<priorEnd||evidence.toEpochMs-evidence.fromEpochMs<evidence.sustainedSeconds*1000||
     digests.has(evidence.measurementsArtifactSha256))return result("INCONCLUSIVO",stage,["Missing, overlapping or reused evidence window"]);
   const check=classifyCapacityEvidence(evidence,readCapacityConfig({...env,PLAYERS:String(stage)}));
   if(check.status!=="PASS")return result(check.status,stage,check.reasons);
   priorEnd=evidence.toEpochMs;
   digests.add(evidence.measurementsArtifactSha256);
 }
 return result("PASS",null);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
   const sequence=process.argv[2]==="--sequence";
   const report=JSON.parse(readFileSync(process.argv[sequence?3:2],"utf8"));
   const result=sequence?classifyCapacitySequence(report,process.env):classifyCapacityEvidence(report,readCapacityConfig(process.env));
   console.log(JSON.stringify(result,null,2));
   process.exitCode=result.status==="PASS"?0:result.status==="FAIL"?1:2;
 }catch(error){console.error("INCONCLUSIVO:",error.message);process.exitCode=2;}
}
