// Correção do gerador 900 CCU: cookie beta, liquidação real, isenção
// sintética beta-only, partição, agregador e recibo SQL — provados contra
// o Worker real em Node (migrações + schema beta em SQLite local).
// Nenhuma rede externa, nenhum deploy, produção intocada.
import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {createHash} from "node:crypto";
import {readdirSync, readFileSync, mkdtempSync, mkdirSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import worker from "../worker.js";
import {capacitySyntheticRun, capacitySyntheticConfigured} from "../capacity-synthetic.js";
import {
  parseCapacityLoadConfig, runCapacityLoad, partitionShare,
  isSettlementIndex, isReconnectIndex, preflightCapacityTarget,
} from "../scripts/capacity-load-generator.mjs";
import {aggregateGeneratorRaw, buildStageEvidence, assembleCapacityBundle} from "../scripts/capacity-aggregate.mjs";
import {buildSqlEvidence, capacityRunQueries, WORLD_AUDIT_SQL, runCapacitySqlQuery} from "../scripts/capacity-sql-receipt.mjs";
import {classifyCapacityEvidence, readCapacityConfig} from "../scripts/capacity-evidence-gate.mjs";

const SHA = "b".repeat(40);
const UUID = "12345678-1234-1234-1234-123456789012";
const SECRET = "capacity-run-secret-0123456789abcdef";
const INVITE = "IZZY-" + "C".repeat(20);

function syntheticRequest(headers = {}) {
  return new Request("https://beta.local/api/game/start", {
    method: "POST",
    headers: {"x-coi-capacity-run": "run-2026-900", "x-coi-capacity-secret": SECRET, ...headers},
  });
}
const betaEnv = {
  ENVIRONMENT: "beta", CAPACITY_SYNTHETIC_ENABLED: "true", CAPACITY_RUN_SECRET: SECRET,
  COMMERCIAL_SALES_ENABLED: "false", MP_PAYMENTS_ENABLED: "false", NUBANK_PIX_ENABLED: "false",
};

test("synthetic exemption is beta-only, payments-off and secret-bound", () => {
  assert.equal(capacitySyntheticConfigured(betaEnv), true);
  assert.deepEqual(capacitySyntheticRun(syntheticRequest(), betaEnv), {runId: "run-2026-900", generatorId: null});
  // Production and preview never qualify, even with the exact secret.
  assert.equal(capacitySyntheticRun(syntheticRequest(), {...betaEnv, ENVIRONMENT: "production"}), null);
  assert.equal(capacitySyntheticRun(syntheticRequest(), {...betaEnv, ENVIRONMENT: "preview"}), null);
  // Any payment path enabled disables the exemption.
  assert.equal(capacitySyntheticRun(syntheticRequest(), {...betaEnv, COMMERCIAL_SALES_ENABLED: "true"}), null);
  assert.equal(capacitySyntheticRun(syntheticRequest(), {...betaEnv, MP_PAYMENTS_ENABLED: "true"}), null);
  // Flag off, short secret, wrong secret and malformed run id all fail closed.
  assert.equal(capacitySyntheticRun(syntheticRequest(), {...betaEnv, CAPACITY_SYNTHETIC_ENABLED: "false"}), null);
  assert.equal(capacitySyntheticRun(syntheticRequest(), {...betaEnv, CAPACITY_RUN_SECRET: "short"}), null);
  assert.equal(capacitySyntheticRun(syntheticRequest({"x-coi-capacity-secret": "x".repeat(SECRET.length)}), betaEnv), null);
  assert.equal(capacitySyntheticRun(syntheticRequest({"x-coi-capacity-run": "BAD RUN!"}), betaEnv), null);
});

test("settlement/reconnect indexes stride across generator partitions", () => {
  const gen = offset => ({players: 900, settlements: 150, reconnects: 450, accountOffset: offset, generatorAccounts: 300});
  for (const offset of [0, 300, 600]) {
    assert.equal(partitionShare(gen(offset), 150), 50, `settlements offset ${offset}`);
    assert.equal(partitionShare(gen(offset), 450), 150, `reconnects offset ${offset}`);
  }
  const stage100 = {players: 100, settlements: 17, reconnects: 50, accountOffset: 0, generatorAccounts: 100};
  assert.equal(partitionShare(stage100, 17), 17);
  assert.equal(partitionShare(stage100, 50), 50);
  assert.equal(isSettlementIndex(6, gen(0)), true);
  assert.equal(isSettlementIndex(7, gen(0)), false);
  assert.equal(isReconnectIndex(8, gen(0)), true);
});

// --- Real Worker simulation (SQLite D1 shim, all migrations + beta schema)
function makeBetaWorker() {
  const root = new URL("..", import.meta.url).pathname;
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys=ON");
  for (const file of readdirSync(join(root, "migrations")).filter(f => f.endsWith(".sql")).sort()) {
    db.exec(readFileSync(join(root, "migrations", file), "utf8"));
  }
  db.exec(readFileSync(join(root, "beta/schema.sql"), "utf8"));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({results: db.prepare(sql).all(...args)}),
    run: async () => {
      const r = db.prepare(sql).run(...args);
      return {meta: {changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid)}};
    },
    _sql: sql, _args: args,
  });
  const DB = {
    prepare: sql => stmt(sql),
    async batch(list) {
      db.exec("BEGIN");
      try {
        const out = list.map(s => {
          if (/^\s*SELECT\b/i.test(s._sql)) return {results: db.prepare(s._sql).all(...s._args)};
          const r = db.prepare(s._sql).run(...s._args);
          return {meta: {changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid)}, results: []};
        });
        db.exec("COMMIT");
        return out;
      } catch (error) { db.exec("ROLLBACK"); throw error; }
    },
  };
  const env = {
    DB, ...betaEnv, INVITE_ONLY: "true",
    SESSION_SECRET: "test-session-secret-0123456789",
    ELDORIA_RELEASE_SHA: SHA, GAME_4X_SYSTEMS_ENABLED: "true",
    ASSETS: {fetch: async () => new Response("asset", {status: 200})},
    ELDORIA_ROOM: {
      idFromName: name => name,
      get: () => ({
        // Real room tickets are 72 hex/dash chars; the generator now rejects
        // malformed/legacy tickets instead of counting them as reconnects.
        fetch: async () => new Response(JSON.stringify({ticket: "a".repeat(72)}),
          {status: 201, headers: {"content-type": "application/json"}}),
      }),
    },
  };
  const inviteHash = createHash("sha256").update(INVITE).digest("hex");
  db.prepare("INSERT INTO beta_invites(code_hash,max_uses) VALUES(?,100)").run(inviteHash);
  return {db, env};
}

async function serveWorker(t, env) {
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    const request = new Request(`http://${req.headers.host}${req.url}`, {
      method: req.method,
      headers: {...req.headers, "cf-connecting-ip": "203.0.113.7"},
      body: ["GET", "HEAD"].includes(req.method) ? undefined : body,
    });
    const response = await worker.fetch(request, env, {});
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  return `http://127.0.0.1:${server.address().port}`;
}

test("generator against the real beta Worker: cookie, synthetic quota, real settlement", async t => {
  const {db, env} = makeBetaWorker();
  const base = await serveWorker(t, env);
  const config = parseCapacityLoadConfig({
    CAPACITY_TARGET_BASE_URL: base,
    CAPACITY_PLAYERS: "60",
    CAPACITY_RAMP_SECONDS: "0",
    CAPACITY_SOAK_SECONDS: "1",
    CAPACITY_ACTION_INTERVAL_MS: "50",
    CAPACITY_BETA_INVITE_CODE: INVITE,
    CAPACITY_RUN_ID: "run-2026-900",
    CAPACITY_RUN_SECRET: SECRET,
    EXPECTED_SHA: SHA, EXPECTED_BETA_UUID: UUID,
  });
  const run = await runCapacityLoad({config});
  // 60 accounts from one IP: impossible under the 20/hour/IP quota without
  // the beta-only synthetic exemption; zero errors proves cookie + quota.
  assert.equal(run.playersCreated, 60);
  assert.equal(run.measurements.errors, 0, JSON.stringify(run.measurements));
  assert.equal(run.measurements.concurrentSettlements, 10); // ceil(60/6)
  assert.equal(run.measurements.successfulDistinctReconnects, 30);
  assert.equal(run.integrity.duplicateCount, 0);
  assert.equal(run.integrity.lossCount, 0);
  assert.equal(run.raw.settlementConflicts, 10); // twin claim refused 409 each time
  // SQL receipt queries against the same database reconcile exactly.
  const queries = capacityRunQueries("run-2026-900");
  const counts = Object.fromEntries(Object.entries(queries).map(([k, sql]) => [k, Number(db.prepare(sql).get().n)]));
  assert.equal(counts.syntheticAccounts, 60);
  assert.equal(counts.settlementClaims, 10);
  assert.equal(counts.duplicateClaimPlayers, 0);
  assert.equal(counts.schemaTables, 8);
  const world = Object.fromEntries(Object.entries(db.prepare(WORLD_AUDIT_SQL).get()).map(([k, v]) => [k, Number(v)]));
  assert.deepEqual(world, {openRealms: 1, imperialThrones: 1, throneMarkers: 1, castlesOutsideRealm1: 0, invalidThrones: 0});
  const sqlEvidence = buildSqlEvidence({
    beforeWorld: world, afterWorld: world, counts, expectedSettlements: 10,
    d1Metrics: {
      d1: {statementsPerSecond: 10, rowsWrittenPerSecond: 5, batchesPerSecond: 2, serviceP95Ms: 5, writesPerActivePlayerSecond: 0.1, overloadErrors: 0},
      workerDoMetricsVerified: true,
    },
  });
  assert.equal(sqlEvidence.schemaVerified, true);
  assert.equal(sqlEvidence.ledgerVerified, true);
  assert.equal(sqlEvidence.integrity.actualCredits, 10);
});

test("preflight refuses a target whose build or payments do not match", async t => {
  const {env} = makeBetaWorker();
  const base = await serveWorker(t, env);
  const wrongSha = parseCapacityLoadConfig({
    CAPACITY_TARGET_BASE_URL: base, EXPECTED_SHA: "c".repeat(40),
  });
  await assert.rejects(() => preflightCapacityTarget({config: wrongSha}), /releaseSha/);
  const noSynthetic = parseCapacityLoadConfig({
    CAPACITY_TARGET_BASE_URL: base, CAPACITY_RUN_ID: "run-2026-900", CAPACITY_RUN_SECRET: SECRET,
  });
  env.CAPACITY_SYNTHETIC_ENABLED = "false";
  await assert.rejects(() => preflightCapacityTarget({config: noSynthetic}), /capacitySyntheticEnabled/);
});

function fakeRaw({id, offset, accounts, samples}) {
  return {
    kind: "capacity-generator-raw", generatorId: id, players: 100,
    generatorAccounts: accounts, accountOffset: offset,
    settlements: 17, reconnects: 50, capacityRunId: "run-2026-900",
    startedAt: 1000, endedAt: 901000, rampSeconds: 0, soakSeconds: 900,
    generator: {id, accounts, cpuPeakPct: 10, memoryPeakPct: 10, eventLoopP99Ms: 5},
    barrierAccounts: accounts, concurrentSettlements: offset === 0 ? 9 : 8,
    settlementConflicts: offset === 0 ? 9 : 8, duplicateCount: 0, lossCount: 0,
    successfulDistinctReconnects: 25, plannedAttempts: 1000, attempts: 1000,
    errors: 0, unexpectedWsDrops: 0,
    playerIds: Array.from({length: accounts}, (_, i) => `izzy_${offset + i}`),
    latencySamples: {
      "/api/game/state": samples, "/api/game/action": samples,
      "/api/realtime/eldoria/ticket": samples, "/api/game/daily-reward": samples,
    },
    heartbeatSamples: samples,
    activeSamples: [{atMs: 0, active: accounts}, {atMs: 1000, active: accounts}],
  };
}

test("aggregator merges raw samples into true global percentiles and validator evidence", () => {
  // Generator A is fast (10ms), B is slow (1000ms): the global p95 must
  // reflect the merged distribution, not the average of per-generator p95s.
  const rawA = fakeRaw({id: "gen-a", offset: 0, accounts: 50, samples: Array(100).fill(10)});
  const rawB = fakeRaw({id: "gen-b", offset: 50, accounts: 50, samples: Array(100).fill(1000)});
  const aggregated = aggregateGeneratorRaw([rawA, rawB]);
  assert.equal(aggregated.measurements.endpoints["/api/game/state"].samples, 200);
  assert.equal(aggregated.measurements.endpoints["/api/game/state"].p50, 10);
  assert.equal(aggregated.measurements.endpoints["/api/game/state"].p95, 1000);
  assert.equal(aggregated.measurements.barrierAccounts, 100);
  assert.equal(aggregated.measurements.minimumActiveAccounts, 100);
  assert.equal(aggregated.measurements.concurrentSettlements, 17);
  assert.equal(aggregated.measurements.successfulDistinctReconnects, 50);
  assert.throws(() => aggregateGeneratorRaw([rawA]), /2 or 3/);
  assert.throws(() => aggregateGeneratorRaw([rawA, {...rawB, accountOffset: 40}]), /tile/);

  const world = {openRealms: 1, imperialThrones: 1, throneMarkers: 1, castlesOutsideRealm1: 0, invalidThrones: 0};
  const sqlEvidence = buildSqlEvidence({
    beforeWorld: world, afterWorld: world,
    counts: {syntheticAccounts: 100, settlementClaims: 17, duplicateClaimPlayers: 0, schemaTables: 8},
    expectedSettlements: 17,
    d1Metrics: {
      d1: {statementsPerSecond: 100, rowsWrittenPerSecond: 50, batchesPerSecond: 20, serviceP95Ms: 5, writesPerActivePlayerSecond: 0.5, overloadErrors: 0},
      workerDoMetricsVerified: true,
    },
  });
  // Slow partition makes p95 fail the SLO honestly; fast partitions pass.
  const slow = buildStageEvidence({players: 100, sha: SHA, databaseUuid: UUID, rawList: [rawA, rawB], sqlEvidence});
  assert.equal(classifyCapacityEvidence(slow.evidence,
    readCapacityConfig({EXPECTED_SHA: SHA, EXPECTED_BETA_UUID: UUID, PLAYERS: "100"})).status, "FAIL");
  const fastB = fakeRaw({id: "gen-b", offset: 50, accounts: 50, samples: Array(100).fill(20)});
  const fast = buildStageEvidence({players: 100, sha: SHA, databaseUuid: UUID, rawList: [rawA, fastB], sqlEvidence});
  const verdict = classifyCapacityEvidence(fast.evidence,
    readCapacityConfig({EXPECTED_SHA: SHA, EXPECTED_BETA_UUID: UUID, PLAYERS: "100"}));
  assert.equal(verdict.status, "PASS", JSON.stringify(verdict.reasons));
  assert.equal(verdict.launchAuthorized, false);
});

test("bundle assembler writes reports.json in stage order", () => {
  const root = mkdtempSync(join(tmpdir(), "coi-capacity-bundle-"));
  for (const stage of [100, 300, 900]) {
    const dir = join(root, String(stage));
    mkdirSync(dir, {recursive: true});
    writeFileSync(join(dir, "evidence.json"), JSON.stringify({stage}));
  }
  // Incomplete evidence must classify INCONCLUSIVO, never PASS, and the
  // assembler must still write the ordered reports.json.
  const result = assembleCapacityBundle(root, {EXPECTED_SHA: SHA, EXPECTED_BETA_UUID: UUID});
  assert.equal(result.status, "INCONCLUSIVO");
  const reports = JSON.parse(readFileSync(join(root, "reports.json"), "utf8"));
  assert.deepEqual(reports.map(r => r.stage), [100, 300, 900]);
});


test("SQL receipt queries are read-only and run-id bound", async () => {
  const queries = capacityRunQueries("run-2026-900");
  for (const sql of Object.values(queries)) assert.match(sql, /^\s*SELECT\b/i);
  assert.throws(() => capacityRunQueries("run'; DROP TABLE players; --"), /Invalid capacity run id/);
  await assert.rejects(
    () => runCapacitySqlQuery("DELETE FROM players", {env: {}}), /only runs single SELECT/);
  await assert.rejects(
    () => runCapacitySqlQuery(WORLD_AUDIT_SQL, {env: {}}), /CAPACITY_SQL_CONFIRM_BETA_READONLY/);
});
