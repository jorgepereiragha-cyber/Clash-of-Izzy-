// Offline aggregation of partition diagnostics, never a qualification receipt.
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {sampledCoverage} from "./capacity-sampled-coverage.mjs";

const safeId = /^[A-Za-z0-9_-]{1,80}$/;
const hex40 = /^[a-f0-9]{40}$/;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const count = n => Number.isSafeInteger(n) && n >= 0;
const fields = ["playersCreated","attempts","errors","handshakes","reconnects","unexpectedDrops","connectionFailures"];
export function validatePartitionConfig(c) {
  if (!safeId.test(c.runId || "") || !safeId.test(c.generatorId || "")) throw Error("Invalid diagnostic run or generator ID");
  if (!hex40.test(c.sha || "") || !uuid.test(c.databaseUuid || "")) throw Error("Diagnostic requires expected SHA and beta UUID");
  if (c.allowProduction || !c.confirmIsolatedBeta) throw Error("Partition diagnostics require confirmed isolated beta");
  if (!count(c.players) || c.players < 1 || !count(c.accountOffset) || !count(c.generatorAccounts) ||
      c.generatorAccounts < 1 || c.accountOffset + c.generatorAccounts > c.players) throw Error("Invalid partition range");
}
export function makePartitionDiagnostic(config, run) {
  validatePartitionConfig(config);
  const m = run.measurements;
  const rt = m.realtimeDiagnostic;
  return {
    kind:"capacity-partition-diagnostic-v1", runId:config.runId, generatorId:config.generatorId,
    target:config.targetBaseUrl, sha:config.sha, databaseUuid:config.databaseUuid,
    players:config.players, offset:config.accountOffset, accounts:config.generatorAccounts,
    rampSeconds:config.rampSeconds, soakSeconds:config.soakSeconds, realtimeEnabled:rt.enabled,
    startedAt:run.startedAt, endedAt:run.endedAt,
    playersCreated:run.playersCreated, attempts:m.attempts, errors:m.errors,
    handshakes:rt.handshakes, reconnects:rt.reconnects, unexpectedDrops:rt.unexpectedDrops,
    connectionFailures:rt.connectionFailures,
    endpoints:m.endpoints, pong:rt.pong, peakObservedOpenSockets:rt.peakObservedOpenSockets,
    samples:run.samples ?? [], resourceDiagnostic:m.resourceDiagnostic ?? null,
    status:"INCONCLUSIVO", launchAuthorized:false,
  };
}
export function aggregateCapacityDiagnostics(parts) {
  if (!Array.isArray(parts) || parts.length < 2 || parts.length > 3) throw Error("Expected two or three partition diagnostics");
  const first = parts[0];
  const context = ["runId","target","sha","databaseUuid","players","rampSeconds","soakSeconds","realtimeEnabled"];
  const ids = new Set();
  for (const p of parts) {
    if (!p || p.kind !== "capacity-partition-diagnostic-v1" || p.status !== "INCONCLUSIVO" || p.launchAuthorized !== false) throw Error("Not a partition diagnostic");
    if (!context.every(k => Object.hasOwn(p,k) && p[k] === first[k])) throw Error("Partition context mismatch");
    validatePartitionConfig({runId:p.runId,generatorId:p.generatorId,sha:p.sha,databaseUuid:p.databaseUuid,
      players:p.players,accountOffset:p.offset,generatorAccounts:p.accounts,confirmIsolatedBeta:true});
    if (ids.has(p.generatorId)) throw Error("Duplicate generator ID");
    ids.add(p.generatorId);
    if (!count(p.startedAt) || !count(p.endedAt) || p.endedAt <= p.startedAt ||
        !count(p.rampSeconds) || !count(p.soakSeconds) || p.soakSeconds < 1 ||
        !fields.every(k => count(p[k])) || p.playersCreated > p.accounts ||
        !count(p.peakObservedOpenSockets) || p.peakObservedOpenSockets > p.accounts) throw Error("Invalid diagnostic measurements");
  }
  const sorted = [...parts].sort((a,b) => a.offset-b.offset);
  let next = 0;
  for (const p of sorted) {
    if (p.offset !== next) throw Error("Overlapping or missing partition range");
    next += p.accounts;
  }
  if (next !== first.players) throw Error("Incomplete partition coverage");
  const commonStartedAt = Math.max(...parts.map(p => p.startedAt+p.rampSeconds*1000));
  const commonEndedAt = Math.min(...parts.map(p => p.endedAt));
  if (commonEndedAt <= commonStartedAt) throw Error("No common diagnostic window");
  const coverage = first.realtimeEnabled === true && parts.every(p => Array.isArray(p.samples) && p.samples.length >= 2)
    ? sampledCoverage(parts, commonStartedAt, commonEndedAt) : null;
  const totals = Object.fromEntries(fields.map(k => [k,parts.reduce((n,p)=>n+p[k],0)]));
  if (!Object.values(totals).every(count)) throw Error("Diagnostic counter overflow");
  return {
    kind:"capacity-aggregate-diagnostic-v1",status:"INCONCLUSIVO",launchAuthorized:false,
    generatorMeasurementComplete:false,runId:first.runId,target:first.target,sha:first.sha,databaseUuid:first.databaseUuid,
    players:first.players,partitionCount:parts.length,commonStartedAt,commonEndedAt,
    commonWindowSeconds:Math.floor((commonEndedAt-commonStartedAt)/1000),totals,
    sampledCoverage:coverage,
    // No pooled percentile or simultaneous peak can be inferred from these summaries.
    partitions:sorted.map(p=>({generatorId:p.generatorId,offset:p.offset,accounts:p.accounts,
      endpoints:p.endpoints,pong:p.pong,peakObservedOpenSockets:p.peakObservedOpenSockets,
      resourceDiagnostic:p.resourceDiagnostic ?? null})),
    reasons:["Diagnostic counters only; shared window does not establish continuous concurrency",
      "Clock synchronization, complete account identity, measured resource peaks and SQL receipts still required"],
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = aggregateCapacityDiagnostics(process.argv.slice(2).map(path=>JSON.parse(readFileSync(path,"utf8"))));
    console.log(JSON.stringify(result,null,2));
  } catch (error) { console.error("CAPACITY_DIAGNOSTIC_ERROR:",error.message); process.exitCode=2; }
}
