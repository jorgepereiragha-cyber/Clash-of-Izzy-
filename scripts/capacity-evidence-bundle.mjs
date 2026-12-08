// Validate the actual local receipts for a capacity report. No network or deployment.
import { createHash } from "node:crypto";
import { constants, closeSync, fstatSync, lstatSync, openSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { classifyCapacitySequence, readCapacityConfig } from "./capacity-evidence-gate.mjs";

const SHA256=/^[0-9a-f]{64}$/;
const STAGES=new Set([100,300,600,900]);
const SQL=["schemaVerified","ledgerVerified","worldAudit","integrity"];
const MEASURE=[
  "externalWaf","generatorMeasurementComplete","generators","barrierAccounts","minimumActiveAccounts",
  "concurrentSettlements","successfulDistinctReconnects","plannedAttempts","attempts","errors",
  "unexpectedWsDrops","sustainedSeconds","maxSampleGapSeconds","uniqueAccountCoverageVerified",
  "gameplayMixVerified","d1","workerDoMetricsVerified","endpoints","heartbeat",
];
const CONTEXT=["sha","databaseUuid","databaseName","isolatedBeta","paymentsDisabled","authorized","fromEpochMs","toEpochMs"];
const MAX_BYTES=8*1024*1024;
const rejected=(blockedAt,reason,env)=>({
  ...classifyCapacitySequence(null,env),blockedAt,reasons:[reason],
  receiptBytesVerified:false,provenanceVerified:false,
});
function artifact(dir, filename, expected){
  const path=join(dir,filename);
  if(!lstatSync(path).isFile()) throw Error(filename+" is not a regular file");
  const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try {
    const file=fstatSync(fd);
    if(!file.isFile()||file.size<2||file.size>MAX_BYTES) throw Error(filename+" has invalid size");
    const bytes=readFileSync(fd);
    if(bytes.length!==file.size) throw Error(filename+" changed while reading");
    const sha=createHash("sha256").update(bytes).digest("hex");
    if(expected!==undefined&&(!SHA256.test(expected)||sha!==expected)) throw Error(filename+" SHA-256 does not match");
    return JSON.parse(bytes.toString("utf8"));
  } finally { closeSync(fd); }
}
function match(receipt,e,stage,kind,fields){
  if(!receipt||Array.isArray(receipt)||receipt.kind!==kind||receipt.stage!==stage)throw Error("Wrong receipt kind or stage");
  for(const key of [...CONTEXT,...fields]){
    if(!Object.hasOwn(e,key)||!Object.hasOwn(receipt,key)||!isDeepStrictEqual(receipt[key],e[key]))
      throw Error(kind+" receipt does not match summary field "+key);
  }
}
export function classifyCapacityBundle(root,env={}){
  let currentStage=null;
  try {
    readCapacityConfig({...env,PLAYERS:"900"}); // Explicit trusted target required.
    if(!lstatSync(root).isDirectory())throw Error("Evidence root must be a local directory, not a symlink");
    const reports=artifact(root,"reports.json");
    if(!Array.isArray(reports)||reports.length<3||reports.length>4)throw Error("Missing ordered capacity reports");
    for(const entry of reports){
      const stage=entry?.stage,e=entry?.evidence;
      if(!STAGES.has(stage)||!e||typeof e!=="object")throw Error("Invalid stage or absent summary");
      currentStage=stage;
      const dir=join(root,String(stage));
      if(!lstatSync(dir).isDirectory())throw Error("Stage directory must be local, not a symlink");
      match(artifact(dir,"sql.json",e.sqlArtifactSha256??""),e,stage,"sql",SQL);
      match(artifact(dir,"measurements.json",e.measurementsArtifactSha256??""),e,stage,"measurements",MEASURE);
    }
    return {...classifyCapacitySequence(reports,env),receiptBytesVerified:true,provenanceVerified:false};
  }catch(error){return rejected(currentStage,error.message,env)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const result=classifyCapacityBundle(process.argv[2],process.env);
  console.log(JSON.stringify(result,null,2));
  process.exitCode=result.status==="PASS"?0:result.status==="FAIL"?1:2;
}
