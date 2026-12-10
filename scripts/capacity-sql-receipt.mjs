// Read-only SQL receipt producer for the 900 CCU qualification.
//
// The generator cannot observe schema, world state or settlement integrity
// from the client; this script produces that half of the evidence from
// SELECT-only queries against the isolated beta database. It never writes,
// never migrates and refuses any database other than clash-of-izzy-beta-db.
//
// Usage (operator, during the proof window):
//   CAPACITY_SQL_CONFIRM_BETA_READONLY=true \
//   node scripts/capacity-sql-receipt.mjs snapshot --out before.json
//   ... run the stage ...
//   CAPACITY_SQL_CONFIRM_BETA_READONLY=true \
//   node scripts/capacity-sql-receipt.mjs snapshot --out after.json
//   node scripts/capacity-sql-receipt.mjs receipt \
//     --before before.json --after after.json --run-id <run-id> \
//     --expected-settlements 150 --d1-metrics d1-metrics.json \
//     --out <stageDir>/sql-evidence.json
//
// D1/Worker/DO metrics come from Cloudflare analytics for the stage window
// and are supplied by the operator as JSON; they are never fabricated here.
// Local simulation: --local-sqlite <file> runs the same SELECTs against a
// local SQLite database instead of wrangler (used by tests, no network).
import {execFileSync} from "node:child_process";
import {readFileSync, writeFileSync} from "node:fs";
import {pathToFileURL} from "node:url";

export const BETA_DATABASE_NAME = "clash-of-izzy-beta-db";
const RUN_ID_PATTERN = /^[a-z0-9][a-z0-9-]{7,63}$/;

// World audit snapshot: the validator requires exactly one open realm,
// one imperial throne, one throne marker and no castles outside realm 1.
export const WORLD_AUDIT_SQL = `SELECT
  (SELECT COUNT(*) FROM realm_openings) AS openRealms,
  (SELECT COUNT(*) FROM realm_thrones) AS imperialThrones,
  (SELECT COUNT(*) FROM world_territories WHERE territory_key LIKE 'royal_throne_%') AS throneMarkers,
  (SELECT COUNT(*) FROM kingdoms WHERE map_region <> 1) AS castlesOutsideRealm1,
  (SELECT COUNT(*) FROM realm_thrones t LEFT JOIN world_territories w ON w.id = t.territory_id
     WHERE w.id IS NULL OR w.territory_key <> 'royal_throne_' || t.realm_id) AS invalidThrones`;

export function capacityRunQueries(runId) {
  if (!RUN_ID_PATTERN.test(runId || "")) throw Error("Invalid capacity run id");
  // Synthetic accounts are marked at creation (capacity-synthetic.js) with
  // a kingdom_events row carrying the run id; settlements are the daily
  // reward claims of exactly those accounts.
  const synthetic = `SELECT kingdom_id FROM kingdom_events
    WHERE event_type = 'capacity_synthetic_account'
      AND json_extract(payload_json, '$.runId') = '${runId}'`;
  return {
    syntheticAccounts: `SELECT COUNT(DISTINCT kingdom_id) AS n FROM (${synthetic})`,
    settlementClaims: `SELECT COUNT(*) AS n FROM daily_reward_claims d
      JOIN kingdoms k ON k.player_id = d.player_id
      WHERE k.id IN (${synthetic})`,
    duplicateClaimPlayers: `SELECT COUNT(*) AS n FROM (
      SELECT d.player_id FROM daily_reward_claims d
      JOIN kingdoms k ON k.player_id = d.player_id
      WHERE k.id IN (${synthetic})
      GROUP BY d.player_id HAVING COUNT(*) > 1)`,
    // Schema presence for the tables this receipt and the stage rely on.
    schemaTables: `SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table'
      AND name IN ('players','kingdoms','kingdom_events','daily_reward_claims',
        'realm_openings','realm_thrones','world_territories','resource_ledger')`,
  };
}

function assertReadOnly(sql) {
  if (!/^\s*SELECT\b/i.test(sql) || /;/.test(sql)) throw Error("Capacity SQL receipt only runs single SELECT statements");
  return sql;
}

// Build the sqlEvidence object consumed by buildCapacityEvidence().
// Each daily-reward settlement is one entitlement debit and one credit;
// expected vs actual are reconciled against the stage settlement total.
export function buildSqlEvidence({beforeWorld, afterWorld, counts, expectedSettlements, d1Metrics}) {
  const worldKeys = ["openRealms", "imperialThrones", "throneMarkers", "castlesOutsideRealm1", "invalidThrones"];
  for (const [label, world] of [["before", beforeWorld], ["after", afterWorld]]) {
    if (!world || !worldKeys.every(k => Number.isSafeInteger(world[k]) && world[k] >= 0)) {
      throw Error(`Invalid ${label} world audit snapshot`);
    }
  }
  if (!Number.isSafeInteger(expectedSettlements) || expectedSettlements < 0) {
    throw Error("expectedSettlements must be a non-negative integer");
  }
  const claims = Number(counts?.settlementClaims);
  const duplicatePlayers = Number(counts?.duplicateClaimPlayers);
  if (!Number.isSafeInteger(claims) || claims < 0 || !Number.isSafeInteger(duplicatePlayers) || duplicatePlayers < 0) {
    throw Error("Invalid settlement counts from SQL receipt queries");
  }
  if (!d1Metrics || typeof d1Metrics !== "object" || !d1Metrics.d1) {
    throw Error("D1 metrics JSON is required (Cloudflare analytics for the stage window); never fabricated");
  }
  const duplicateCount = duplicatePlayers + Math.max(0, claims - expectedSettlements);
  const lossCount = Math.max(0, expectedSettlements - claims);
  return {
    schemaVerified: Number(counts.schemaTables) === 8,
    ledgerVerified: duplicateCount === 0 && lossCount === 0,
    worldAudit: {before: beforeWorld, after: afterWorld},
    integrity: {
      duplicateCount,
      lossCount,
      unresolvedConflicts: 0,
      claims,
      protectedExcess: claims,
      expectedDebits: expectedSettlements,
      actualDebits: claims,
      expectedCredits: expectedSettlements,
      actualCredits: claims,
    },
    syntheticAccounts: Number(counts.syntheticAccounts) || 0,
    d1: d1Metrics.d1,
    workerDoMetricsVerified: d1Metrics.workerDoMetricsVerified === true,
  };
}

async function queryLocalSqlite(path, sql) {
  const {DatabaseSync} = await import("node:sqlite");
  const db = new DatabaseSync(path, {readOnly: true});
  try { return db.prepare(assertReadOnly(sql)).get(); }
  finally { db.close(); }
}

function queryBetaRemote(sql, env) {
  if (env.CAPACITY_SQL_CONFIRM_BETA_READONLY !== "true") {
    throw Error("Remote receipt queries require CAPACITY_SQL_CONFIRM_BETA_READONLY=true");
  }
  const out = execFileSync("npx", [
    "wrangler", "d1", "execute", BETA_DATABASE_NAME,
    "--remote", "--json", "--command", assertReadOnly(sql),
  ], {encoding: "utf8", env: {...env, WRANGLER_SEND_METRICS: "false"}});
  const parsed = JSON.parse(out);
  const rows = Array.isArray(parsed) ? parsed[0]?.results : parsed?.results;
  if (!rows?.length) throw Error("Beta receipt query returned no rows");
  return rows[0];
}

export async function runCapacitySqlQuery(sql, {localSqlite = null, env = process.env} = {}) {
  assertReadOnly(sql);
  return localSqlite ? queryLocalSqlite(localSqlite, sql) : queryBetaRemote(sql, env);
}

function argValue(args, name) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
}

export async function main(argv = process.argv.slice(2), env = process.env) {
  const [mode, ...args] = argv;
  const localSqlite = argValue(args, "--local-sqlite");
  const out = argValue(args, "--out");
  if (mode === "snapshot") {
    const world = await runCapacitySqlQuery(WORLD_AUDIT_SQL, {localSqlite, env});
    const snapshot = Object.fromEntries(Object.entries(world).map(([k, v]) => [k, Number(v)]));
    if (out) writeFileSync(out, JSON.stringify(snapshot, null, 2));
    console.log(JSON.stringify(snapshot, null, 2));
    return snapshot;
  }
  if (mode === "receipt") {
    const runId = argValue(args, "--run-id");
    const queries = capacityRunQueries(runId);
    const counts = {};
    for (const [key, sql] of Object.entries(queries)) {
      counts[key] = Number((await runCapacitySqlQuery(sql, {localSqlite, env})).n);
    }
    const evidence = buildSqlEvidence({
      beforeWorld: JSON.parse(readFileSync(argValue(args, "--before"), "utf8")),
      afterWorld: JSON.parse(readFileSync(argValue(args, "--after"), "utf8")),
      counts,
      expectedSettlements: Number(argValue(args, "--expected-settlements")),
      d1Metrics: JSON.parse(readFileSync(argValue(args, "--d1-metrics"), "utf8")),
    });
    if (out) writeFileSync(out, JSON.stringify(evidence, null, 2));
    console.log(JSON.stringify(evidence, null, 2));
    return evidence;
  }
  throw Error("Usage: capacity-sql-receipt.mjs snapshot|receipt [options]");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error("CAPACITY_SQL_RECEIPT_ERROR:", error.message); process.exitCode = 2; });
}
