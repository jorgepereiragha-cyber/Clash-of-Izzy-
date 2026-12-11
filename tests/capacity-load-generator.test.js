import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {
  parseCapacityLoadConfig, assertTargetAllowed, percentile, summarizeLatencies,
  actionForTick, runCapacityLoad, buildCapacityEvidence, PRODUCTION_CONFIRMATION, partitionRampDelayMs, partitionSettlementCount,
} from "../scripts/capacity-load-generator.mjs";
import {classifyCapacityEvidence, readCapacityConfig} from "../scripts/capacity-evidence-gate.mjs";
import {assessGuestRamp} from "../scripts/capacity-guest-ramp-preflight.mjs";

const SHA = "a".repeat(40);
const UUID = "12345678-1234-1234-1234-123456789012";

test("target must be named explicitly and production is refused without the confirmation phrase", () => {
  assert.throws(() => parseCapacityLoadConfig({}), /CAPACITY_TARGET_BASE_URL is required/);
  assert.throws(
    () => parseCapacityLoadConfig({CAPACITY_TARGET_BASE_URL: "https://clash-of-izzy.jorgepereiragha.workers.dev"}),
    /Refusing to generate load against production/);
  const allowed = parseCapacityLoadConfig({
    CAPACITY_TARGET_BASE_URL: "https://clash-of-izzy.jorgepereiragha.workers.dev",
    CAPACITY_ALLOW_PRODUCTION: PRODUCTION_CONFIRMATION,
  });
  assert.equal(allowed.allowProduction, true);
});

test("non-loopback targets require isolated-beta confirmation; loopback does not", () => {
  assert.throws(
    () => parseCapacityLoadConfig({CAPACITY_TARGET_BASE_URL: "https://clash-of-izzy-beta.jorgepereiragha.workers.dev"}),
    /CAPACITY_CONFIRM_ISOLATED_BETA/);
  assert.throws(
    () => parseCapacityLoadConfig({
      CAPACITY_TARGET_BASE_URL: "https://clash-of-izzy-beta.jorgepereiragha.workers.dev",
      CAPACITY_CONFIRM_ISOLATED_BETA: "true",
    }),
    /invite-only/);
  const beta = parseCapacityLoadConfig({
    CAPACITY_TARGET_BASE_URL: "https://clash-of-izzy-beta.jorgepereiragha.workers.dev",
    CAPACITY_CONFIRM_ISOLATED_BETA: "true",
    CAPACITY_BETA_INVITE_CODE: "IZZY-" + "A".repeat(20),
  });
  assert.equal(assertTargetAllowed(beta), true);
  const local = parseCapacityLoadConfig({CAPACITY_TARGET_BASE_URL: "http://127.0.0.1:8787"});
  assert.equal(assertTargetAllowed(local), true);
});

test("percentiles and action mix are deterministic", () => {
  const s = summarizeLatencies([10, 20, 30, 40, 100]);
  assert.equal(s.samples, 5);
  assert.ok(s.p50 <= s.p95 && s.p95 <= s.p99);
  assert.equal(percentile([5], 95), 5);
  const kinds = Array.from({length: 10}, (_, t) => actionForTick(0, t));
  assert.equal(kinds.filter(k => k === "state").length, 6);
  assert.equal(kinds.filter(k => k === "action").length, 3);
  assert.equal(kinds.filter(k => k === "ticket").length, 1);
});

test("three 300-account partitions use the same five-minute ramp without overlapping identities", () => {
  for (const offset of [0, 300, 600]) {
    const c = parseCapacityLoadConfig({
      CAPACITY_TARGET_BASE_URL: "http://127.0.0.1:8787",
      CAPACITY_PLAYERS: "900", CAPACITY_GENERATOR_ACCOUNTS: "300",
      CAPACITY_ACCOUNT_OFFSET: String(offset), CAPACITY_RAMP_SECONDS: "300",
    });
    assert.equal(partitionRampDelayMs(c, offset), 0);
    assert.equal(partitionRampDelayMs(c, offset + 299), 299000);
    assert.equal(partitionSettlementCount(c), 50); // stride share: 150 settlements over 3 partitions
    assert.throws(() => partitionRampDelayMs(c, offset + 300), /outside generator partition/);
  }
  assert.throws(() => parseCapacityLoadConfig({
    CAPACITY_TARGET_BASE_URL: "http://127.0.0.1:8787",
    CAPACITY_PLAYERS: "900", CAPACITY_GENERATOR_ACCOUNTS: "300",
    CAPACITY_ACCOUNT_OFFSET: "601",
  }), /Partition account range/);
});

async function simulatedGame(t, {ticketResponse = () => ({status: 201, body: {ticket: "a".repeat(72), room: 7}}),
  mailboxFor = id => [{id, reward_key:"welcome_v1", claimed_at:null}], onClaim = () => {}} = {}) {
  const claimed = new Set();
  let nextId = 0;
  const server = createServer((req, res) => {
    const send = (status, body) => {
      res.writeHead(status, {"content-type": "application/json"});
      res.end(JSON.stringify(body));
    };
    let raw = "";
    req.on("data", c => raw += c);
    req.on("end", () => {
      const body = raw ? JSON.parse(raw) : {};
      if (req.url === "/api/health") {
        return send(200, {ok: true, status: "ready", releaseSha: SHA,
          capacitySyntheticEnabled: true,
          commercialReadiness: {salesDisabled: true, mercadoPagoDisabled: true, nubankPixDisabled: true}});
      }
      if (req.url === "/api/game/start") {
        nextId += 1;
        const id = "izzy_" + nextId.toString(16).padStart(32, "0");
        return send(201, {token: "token-" + id, state: {player: {player_id: id}, mailbox: mailboxFor(nextId)}});
      }
      if (req.url === "/api/game/state") return send(200, {state: {ok: true}});
      if (req.url === "/api/realtime/eldoria/ticket") {
        if (req.headers["x-coi-shard-support"] !== "1") return send(400, {error: "shard support required"});
        const ticket = ticketResponse();
        return send(ticket.status, ticket.body);
      }
      if (req.url === "/api/game/action" && body.type === "mail_claim") {
        onClaim(body.mailId);
        if (claimed.has(body.mailId)) return send(409, {error: "already claimed"});
        claimed.add(body.mailId);
        return send(200, {success: true});
      }
      if (req.url === "/api/game/daily-reward") {
        const who = req.headers.authorization || "";
        if (claimed.has(who)) return send(409, {error: "already claimed"});
        claimed.add(who);
        return send(201, {success: true, claimed: true});
      }
      if (req.url === "/api/game/action") return send(200, {success: true});
      return send(404, {error: "not found"});
    });
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  return `http://127.0.0.1:${server.address().port}`;
}

test("ramp, mix, settlements, reconnects and metrics against a local simulated server", async t => {
  const base = await simulatedGame(t);
  const config = parseCapacityLoadConfig({
    CAPACITY_TARGET_BASE_URL: base,
    CAPACITY_PLAYERS: "12",
    CAPACITY_RAMP_SECONDS: "0",
    CAPACITY_SOAK_SECONDS: "1",
    CAPACITY_ACTION_INTERVAL_MS: "50",
    EXPECTED_SHA: SHA, EXPECTED_BETA_UUID: UUID,
  });
  const run = await runCapacityLoad({config});
  const m = run.measurements;
  assert.equal(run.playersCreated, 12);
  assert.equal(m.barrierAccounts, 12);
  assert.equal(m.concurrentSettlements, 2); // ceil(12/6)
  assert.equal(m.successfulDistinctReconnects, 6); // 12/2
  assert.equal(m.errors, 0);
  assert.equal(m.attempts, m.plannedAttempts);
  assert.ok(m.attempts > 12);
  for (const endpoint of Object.keys(m.endpoints)) {
    assert.ok(m.endpoints[endpoint].samples > 0, endpoint);
    assert.ok(m.endpoints[endpoint].p50 <= m.endpoints[endpoint].p95);
  }
  assert.ok(m.heartbeat.samples > 0);
  assert.equal(m.generatorMeasurementComplete, false);
  assert.equal(m.uniqueAccountCoverageVerified, true);
  assert.equal(m.gameplayMixVerified, true);
  assert.deepEqual(run.claimDiagnostic, {selectedAccounts:2, successfulHttpClaims:2, unconfirmedHttpClaims:0, replayVerified:false, ledgerVerified:false});
  assert.deepEqual(run.integrity, {duplicateCount:0, lossCount:0, unresolvedConflicts:0, claims:2, protectedExcess:2, expectedDebits:2, actualDebits:2, expectedCredits:2, actualCredits:2});
});

test("HTTP-only measurements remain inconclusive even with an external SQL receipt", async t => {
  const base = await simulatedGame(t);
  const config = parseCapacityLoadConfig({
    CAPACITY_TARGET_BASE_URL: base,
    CAPACITY_PLAYERS: "100",
    CAPACITY_RAMP_SECONDS: "0",
    CAPACITY_SOAK_SECONDS: "900",
    CAPACITY_ACTION_INTERVAL_MS: "10",
    EXPECTED_SHA: SHA, EXPECTED_BETA_UUID: UUID,
  });
  // Short-circuit the soak: shrink after parsing so the unit test stays fast,
  // while the evidence still declares the configured stage duration.
  const fast = {...config, soakSeconds: 1};
  const run = await runCapacityLoad({config: fast});
  run.measurements.sustainedSeconds = 900;
  run.measurements.minimumActiveAccounts = 100;
  run.endedAt = run.startedAt + 900_000;
  run.measurements.generators = [
    {id: "a", accounts: 50, cpuPeakPct: 10, memoryPeakPct: 10, eventLoopP99Ms: 5},
    {id: "b", accounts: 50, cpuPeakPct: 10, memoryPeakPct: 10, eventLoopP99Ms: 5},
  ];
  assert.throws(() => buildCapacityEvidence({config, run, sqlEvidence: null}), /SQL evidence receipt is required/);
  const state = {openRealms: 1, imperialThrones: 1, throneMarkers: 1, castlesOutsideRealm1: 0, invalidThrones: 0};
  const externalSql = {
      kind:"sql", stage:100, sha:SHA, databaseUuid:UUID, databaseName:"clash-of-izzy-beta-db",
      isolatedBeta:true, paymentsDisabled:true, authorized:true, fromEpochMs:run.startedAt, toEpochMs:run.endedAt,
      schemaVerified: true, ledgerVerified: true,
      worldAudit: {before: state, after: state},
      d1: {statementsPerSecond: 100, rowsWrittenPerSecond: 50, batchesPerSecond: 20, serviceP95Ms: 5, writesPerActivePlayerSecond: 0.5, overloadErrors: 0},
      workerDoMetricsVerified: true,
  };
  assert.throws(() => buildCapacityEvidence({config, run, sqlEvidence: externalSql}), /missing integrity/);
  assert.throws(() => buildCapacityEvidence({config, run, sqlEvidence: {...externalSql, integrity: {}}}), /measured integrity counters/);
  const integrity = {duplicateCount: 0, lossCount: 0, unresolvedConflicts: 0, claims: 17, protectedExcess: 17, expectedDebits: 17, actualDebits: 17, expectedCredits: 17, actualCredits: 17};
  const {evidence, sqlReceipt, measurementsReceipt} = buildCapacityEvidence({config, run, sqlEvidence: {...externalSql, integrity}});
  assert.deepEqual(sqlReceipt.integrity, integrity);
  assert.deepEqual(sqlReceipt, {...externalSql, integrity});
  for (const [key, value] of Object.entries({kind:"measurements",stage:300,sha:"b".repeat(40),
    databaseUuid:"aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",databaseName:"production",
    isolatedBeta:false,paymentsDisabled:false,authorized:false,fromEpochMs:run.startedAt+1,toEpochMs:run.endedAt-1})) {
    assert.throws(() => buildCapacityEvidence({config,run,sqlEvidence:{...externalSql,integrity,[key]:value}}), /SQL receipt context/);
  }
  assert.throws(() => buildCapacityEvidence({config:{...config,generatorAccounts:50},run,sqlEvidence:{...externalSql,integrity}}), /full isolated-beta stage/);
  assert.equal(sqlReceipt.kind, "sql");
  assert.equal(measurementsReceipt.kind, "measurements");
  assert.match(evidence.sqlArtifactSha256, /^[a-f0-9]{64}$/);
  assert.match(evidence.measurementsArtifactSha256, /^[a-f0-9]{64}$/);
  const verdict = classifyCapacityEvidence(evidence, readCapacityConfig({
    EXPECTED_SHA: SHA, EXPECTED_BETA_UUID: UUID, PLAYERS: "100",
  }));
  assert.equal(verdict.status, "INCONCLUSIVO", JSON.stringify(verdict.reasons));
  assert.equal(verdict.launchAuthorized, false);
});

test("capacity diagnostic rejects malformed or legacy realtime tickets instead of counting reconnects", async t => {
  const cases = [
    {status: 201, body: {ticket: "a".repeat(72)}},
    {status: 201, body: {ticket: "a".repeat(72), room: -1}},
    {status: 201, body: {ticket: "a".repeat(72), room: 8}},
    {status: 201, body: {ticket: "a".repeat(72), room: "0"}},
    {status: 201, body: {ticket: "t", room: 0}},
    {status: 200, body: {ticket: "a".repeat(72), room: 0}},
  ];
  await Promise.all(cases.map(async response => {
    const base = await simulatedGame(t, {ticketResponse: () => response});
    const config = parseCapacityLoadConfig({
      CAPACITY_TARGET_BASE_URL: base, CAPACITY_PLAYERS: "1",
      CAPACITY_RAMP_SECONDS: "0", CAPACITY_SOAK_SECONDS: "1",
      CAPACITY_ACTION_INTERVAL_MS: "50", CAPACITY_RECONNECTS: "1",
    });
    const run = await runCapacityLoad({config});
    assert.equal(run.measurements.successfulDistinctReconnects, 0);
    assert.ok(run.measurements.errors > 0);
    assert.equal(run.measurements.generatorMeasurementComplete, false);
  }));
});

test("remote guest ramp with 300 accounts is blocked before any network call", async () => {
  const config = parseCapacityLoadConfig({
    CAPACITY_TARGET_BASE_URL: "https://clash-of-izzy-beta.jorgepereiragha.workers.dev",
    CAPACITY_CONFIRM_ISOLATED_BETA: "true", CAPACITY_PLAYERS: "900",
    CAPACITY_GENERATOR_ACCOUNTS: "300", CAPACITY_RAMP_SECONDS: "300",
    CAPACITY_BETA_INVITE_CODE: "IZZY-" + "A".repeat(20),
  });
  const plan = assessGuestRamp(config);
  assert.equal(plan.startsPerHour,300);
  assert.equal(plan.nominalActionsPerMinute,1080);
  assert.equal(plan.guestRampBlocked,true);
  assert.equal(plan.nominalActionBudgetExceeded,true);
  let calls=0;
  await assert.rejects(runCapacityLoad({config,fetchImpl:async()=>{calls++;throw Error("unexpected network");}}), /conflicts with Worker rate limits/);
  assert.equal(calls,0);
});
test("one failed HTTP creation attempt counts exactly one error", async () => {
  const config=parseCapacityLoadConfig({CAPACITY_TARGET_BASE_URL:"http://127.0.0.1:8787",
    CAPACITY_PLAYERS:"1",CAPACITY_RAMP_SECONDS:"0",CAPACITY_SOAK_SECONDS:"1"});
  const failureCases=[
    async()=>{throw Error("simulated network failure");},
    async()=>new Response("invalid JSON",{status:201}),
    async()=>Response.json({error:"throttled"},{status:429}),
    async()=>Response.json({token:"wrong status"},{status:200}),
  ];
  for (const failure of failureCases) {
    // Provenance preflight (GET /api/health) runs before any creation and is
    // not a counted attempt; each failure case applies to account creation.
    const fetchImpl=async(url,...rest)=>String(url).endsWith("/api/health")
      ? Response.json({ok:true,status:"ready",releaseSha:SHA,capacitySyntheticEnabled:true,
          commercialReadiness:{salesDisabled:true,mercadoPagoDisabled:true,nubankPixDisabled:true}})
      : failure(url,...rest);
    const run=await runCapacityLoad({config,fetchImpl});
    assert.equal(run.measurements.attempts,1);
    assert.equal(run.measurements.errors,1);
    assert.equal(run.playersCreated,0);
  }
});


test("partition claim diagnostic reports the stride share inside the selected account range", async t => {
  const base = await simulatedGame(t);
  const config = parseCapacityLoadConfig({CAPACITY_TARGET_BASE_URL:base,CAPACITY_PLAYERS:"12",
    CAPACITY_GENERATOR_ACCOUNTS:"4",CAPACITY_ACCOUNT_OFFSET:"4",CAPACITY_RAMP_SECONDS:"0",
    CAPACITY_SOAK_SECONDS:"1",CAPACITY_ACTION_INTERVAL_MS:"50"});
  const run = await runCapacityLoad({config});
  assert.equal(run.playersCreated,4);
  assert.deepEqual(run.claimDiagnostic,{selectedAccounts:1,successfulHttpClaims:1,unconfirmedHttpClaims:0,replayVerified:false,ledgerVerified:false}); // stride index 6 of 12/2 settlements falls in window [4,8)
  assert.equal(partitionSettlementCount({...config,settlements:6}),2);
  assert.equal(Object.hasOwn(run.claimDiagnostic,"actualCredits"),false);
});


test("new kingdoms with credited welcome rewards never attempt a second grant", async t => {
  for (const mailboxFor of [
    id => [{id,reward_key:"welcome_v1",claimed_at:"2026-12-11 00:00:00"}],
    id => [{id,reward_key:"welcome_v1"}],
    id => [{id,reward_key:"other",claimed_at:null}],
    () => [{id:"invalid",reward_key:"welcome_v1",claimed_at:null}],
  ]) {
    let claimCalls=0;
    const base=await simulatedGame(t,{mailboxFor,onClaim:()=>{claimCalls++;}});
    const config=parseCapacityLoadConfig({CAPACITY_TARGET_BASE_URL:base,CAPACITY_PLAYERS:"1",
      CAPACITY_RAMP_SECONDS:"0",CAPACITY_SOAK_SECONDS:"1",CAPACITY_ACTION_INTERVAL_MS:"50"});
    const run=await runCapacityLoad({config});
    assert.equal(claimCalls,0); // welcome mail is never claimed a second time
    assert.equal(run.measurements.errors,0);
    assert.equal(run.claimDiagnostic.selectedAccounts,1);
    // Settlement liquidates via the real daily-reward claim (201 + twin 409),
    // not via the already-credited welcome mail.
    assert.equal(run.claimDiagnostic.successfulHttpClaims,1);
    assert.equal(run.claimDiagnostic.unconfirmedHttpClaims,0);
    assert.equal(run.measurements.generatorMeasurementComplete,false);
  }
});
