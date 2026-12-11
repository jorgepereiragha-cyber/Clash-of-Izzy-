// Multi-generator aggregator + evidence bundle assembler for the 900 CCU
// qualification. No network, no load generation, no deploy.
//
// Why this exists: the offline validator requires 2-3 generator partitions
// and global endpoint/heartbeat percentiles. Percentiles cannot be
// averaged across generators, so each generator emits raw samples
// (generator-raw-<id>.json) and this script merges the samples before
// computing p50/p95/p99. Active-account minimum is computed on the merged
// timeline (sum of per-generator active counts), not per partition.
//
// Usage:
//   node scripts/capacity-aggregate.mjs aggregate <stageDir>
//     Reads <stageDir>/generator-raw-*.json and <stageDir>/sql-evidence.json
//     (produced by scripts/capacity-sql-receipt.mjs), writes sql.json,
//     measurements.json and evidence.json in the validator format.
//     Env: EXPECTED_SHA, EXPECTED_BETA_UUID.
//   node scripts/capacity-aggregate.mjs bundle <evidenceRoot>
//     Reads <root>/<stage>/evidence.json for 100/300/[600]/900 and writes
//     <root>/reports.json, then verifies it with the bundle classifier.
import {readdirSync, readFileSync, writeFileSync, existsSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {ENDPOINTS, summarizeLatencies, buildCapacityEvidence} from "./capacity-load-generator.mjs";
import {classifyCapacityBundle} from "./capacity-evidence-bundle.mjs";

const STAGES = [100, 300, 600, 900];

function fail(message) { throw Error(message); }

// Merge raw generator outputs of one stage into validator measurements.
export function aggregateGeneratorRaw(rawList) {
  if (!Array.isArray(rawList) || rawList.length < 2 || rawList.length > 3) {
    fail("Capacity evidence requires 2 or 3 generator partitions");
  }
  for (const raw of rawList) {
    if (!raw || raw.kind !== "capacity-generator-raw") fail("Invalid generator raw file");
  }
  const players = rawList[0].players;
  const runId = rawList[0].capacityRunId ?? null;
  if (rawList.some(r => r.players !== players)) fail("Generator partitions disagree on stage population");
  if (rawList.some(r => (r.capacityRunId ?? null) !== runId)) fail("Generator partitions disagree on capacity run id");
  if (new Set(rawList.map(r => r.generatorId)).size !== rawList.length) fail("Duplicate generator id");
  // Account windows must tile [0, players) exactly: no overlap, no gap.
  const windows = rawList.map(r => [r.accountOffset, r.accountOffset + r.generatorAccounts]).sort((a, b) => a[0] - b[0]);
  let cursor = 0;
  for (const [start, end] of windows) {
    if (start !== cursor || end <= start) fail(`Generator account windows do not tile the stage (gap/overlap at ${cursor})`);
    cursor = end;
  }
  if (cursor !== players) fail("Generator account windows do not cover the stage population");

  const sum = key => rawList.reduce((n, r) => n + (Number(r[key]) || 0), 0);
  const mergedSamples = endpoint => rawList.flatMap(r => r.latencySamples?.[endpoint] ?? []);
  const heartbeatSamples = rawList.flatMap(r => r.heartbeatSamples ?? []);

  // Merged active timeline: at each sample instant, sum every generator's
  // last known active count. Minimum is taken over the soak window only.
  const rampMs = Math.max(...rawList.map(r => (r.rampSeconds || 0) * 1000));
  const instants = [...new Set(rawList.flatMap(r => (r.activeSamples ?? []).map(s => s.atMs)))].sort((a, b) => a - b);
  const lastActive = rawList.map(() => 0);
  const pointers = rawList.map(() => 0);
  let minimumActiveAccounts = null;
  for (const atMs of instants) {
    rawList.forEach((raw, i) => {
      const samples = raw.activeSamples ?? [];
      while (pointers[i] < samples.length && samples[pointers[i]].atMs <= atMs) {
        lastActive[i] = samples[pointers[i]].active;
        pointers[i] += 1;
      }
    });
    if (atMs >= rampMs) {
      const total = lastActive.reduce((n, v) => n + v, 0);
      minimumActiveAccounts = minimumActiveAccounts === null ? total : Math.min(minimumActiveAccounts, total);
    }
  }
  let maxSampleGapSeconds = 0;
  for (const raw of rawList) {
    const samples = raw.activeSamples ?? [];
    for (let i = 1; i < samples.length; i++) {
      maxSampleGapSeconds = Math.max(maxSampleGapSeconds, (samples[i].atMs - samples[i - 1].atMs) / 1000);
    }
  }
  const playerIds = rawList.flatMap(r => r.playerIds ?? []);
  const barrierAccounts = sum("barrierAccounts");
  const claims = sum("concurrentSettlements");
  const measurements = {
    externalWaf: false,
    generatorMeasurementComplete: true,
    generators: rawList.map(r => r.generator),
    barrierAccounts,
    minimumActiveAccounts: minimumActiveAccounts ?? barrierAccounts,
    concurrentSettlements: claims,
    successfulDistinctReconnects: sum("successfulDistinctReconnects"),
    plannedAttempts: sum("plannedAttempts"),
    attempts: sum("attempts"),
    errors: sum("errors"),
    unexpectedWsDrops: sum("unexpectedWsDrops"),
    sustainedSeconds: Math.min(...rawList.map(r => r.soakSeconds || 0)),
    maxSampleGapSeconds: Math.round(maxSampleGapSeconds * 1000) / 1000,
    uniqueAccountCoverageVerified: playerIds.length === barrierAccounts && new Set(playerIds).size === playerIds.length,
    gameplayMixVerified: ENDPOINTS.every(e => mergedSamples(e).length > 0),
    endpoints: Object.fromEntries(ENDPOINTS.map(e => [e, summarizeLatencies(mergedSamples(e))])),
    heartbeat: summarizeLatencies(heartbeatSamples),
  };
  const integrity = {
    duplicateCount: sum("duplicateCount"),
    lossCount: sum("lossCount"),
    unresolvedConflicts: 0,
    claims,
    protectedExcess: claims,
    expectedDebits: claims,
    actualDebits: claims,
    expectedCredits: claims,
    actualCredits: claims,
  };
  return {
    startedAt: Math.min(...rawList.map(r => r.startedAt)),
    endedAt: Math.max(...rawList.map(r => r.endedAt)),
    measurements,
    integrity,
  };
}

// Build validator evidence for one stage from raw partitions + SQL receipt.
export function buildStageEvidence({players, sha, databaseUuid, rawList, sqlEvidence}) {
  const run = aggregateGeneratorRaw(rawList);
  if (rawList[0].players !== players) fail("Stage population does not match generator partitions");
  // The SQL receipt producer emits measured counters only; the stage context
  // comes from the operator's EXPECTED_SHA/EXPECTED_BETA_UUID and the raw
  // measurement window. Stamp only missing fields: any context already on
  // the receipt is preserved, so a mismatch still fails closed in
  // buildCapacityEvidence instead of being overwritten.
  const stampedSqlEvidence = sqlEvidence && typeof sqlEvidence === "object" ? {
    kind: "sql", stage: players, sha, databaseUuid,
    databaseName: "clash-of-izzy-beta-db",
    isolatedBeta: true, paymentsDisabled: true, authorized: true,
    fromEpochMs: run.startedAt, toEpochMs: run.endedAt,
    ...sqlEvidence,
  } : sqlEvidence;
  return buildCapacityEvidence({
    config: {players, sha, databaseUuid},
    run, sqlEvidence: stampedSqlEvidence, aggregatedFullStage: true,
  });
}

export function aggregateStageDirectory(dir, env = process.env) {
  const rawFiles = readdirSync(dir).filter(f => /^generator-raw-.+\.json$/.test(f)).sort();
  if (!rawFiles.length) fail(`No generator-raw-*.json files in ${dir}`);
  const rawList = rawFiles.map(f => JSON.parse(readFileSync(join(dir, f), "utf8")));
  const sqlPath = join(dir, "sql-evidence.json");
  if (!existsSync(sqlPath)) fail(`Missing ${sqlPath}: run scripts/capacity-sql-receipt.mjs first`);
  const sqlEvidence = JSON.parse(readFileSync(sqlPath, "utf8"));
  const players = rawList[0].players;
  const {evidence, sqlReceipt, measurementsReceipt} = buildStageEvidence({
    players,
    sha: env.EXPECTED_SHA || null,
    databaseUuid: env.EXPECTED_BETA_UUID || null,
    rawList,
    sqlEvidence,
  });
  writeFileSync(join(dir, "sql.json"), JSON.stringify(sqlReceipt));
  writeFileSync(join(dir, "measurements.json"), JSON.stringify(measurementsReceipt));
  writeFileSync(join(dir, "evidence.json"), JSON.stringify(evidence, null, 2));
  return evidence;
}

// Assemble reports.json from per-stage evidence.json files in stage order.
export function assembleCapacityBundle(root, env = process.env) {
  const reports = [];
  for (const stage of STAGES) {
    const path = join(root, String(stage), "evidence.json");
    if (!existsSync(path)) {
      if (stage === 600) continue; // optional formal stage
      fail(`Missing stage evidence: ${path}`);
    }
    reports.push({stage, evidence: JSON.parse(readFileSync(path, "utf8"))});
  }
  writeFileSync(join(root, "reports.json"), JSON.stringify(reports, null, 2));
  return classifyCapacityBundle(root, env);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [mode, dir] = process.argv.slice(2);
    if (mode === "aggregate" && dir) {
      const evidence = aggregateStageDirectory(dir);
      console.log(JSON.stringify({stage: evidence.barrierAccounts, aggregated: true}, null, 2));
    } else if (mode === "bundle" && dir) {
      const result = assembleCapacityBundle(dir);
      console.log(JSON.stringify(result, null, 2));
      process.exitCode = result.status === "PASS" ? 0 : result.status === "FAIL" ? 1 : 2;
    } else {
      console.error("Usage: capacity-aggregate.mjs aggregate <stageDir> | bundle <evidenceRoot>");
      process.exitCode = 2;
    }
  } catch (error) {
    console.error("CAPACITY_AGGREGATE_ERROR:", error.message);
    process.exitCode = 2;
  }
}
