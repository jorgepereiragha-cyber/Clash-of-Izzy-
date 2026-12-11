// Configurable synthetic-player load generator for the 900 CCU qualification.
//
// Safety model (fail closed):
// - The target must be named explicitly (CAPACITY_TARGET_BASE_URL). There is
//   no default target, so this script can never generate load by accident.
// - Known production hosts are refused unless the operator sets
//   CAPACITY_ALLOW_PRODUCTION to the exact confirmation phrase below.
// - Any non-loopback target additionally requires
//   CAPACITY_CONFIRM_ISOLATED_BETA=true, because the launch gate only
//   accepts evidence from the isolated beta database
//   (clash-of-izzy-beta-db, payments disabled).
// - This generator only creates synthetic accounts through the public
//   game-start flow of the target environment. It never touches real
//   player data, payments, or admin endpoints.
//
// Evidence model:
// - The generator emits the "measurements" half of the offline validator
//   format (scripts/capacity-evidence-gate.mjs): endpoint/heartbeat
//   percentiles, attempts/errors, barrier/active accounts, settlements,
//   reconnects and generator saturation.
// - SQL/world/D1 receipts cannot be observed from the client and are NOT
//   fabricated here. buildCapacityEvidence() merges an externally
//   produced SQL receipt and refuses to emit a summary without it.
import {createHash} from "node:crypto";
import {monitorEventLoopDelay} from "node:perf_hooks";
import {readFileSync, writeFileSync, mkdirSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {openCapacitySocket} from "./capacity-realtime-probe.mjs";
import {assessGuestRamp} from "./capacity-guest-ramp-preflight.mjs";
import {createHostResourceSampler} from "./capacity-host-resources.mjs";
import {makePartitionDiagnostic, validatePartitionConfig} from "./capacity-partition-diagnostic.mjs";

export const PRODUCTION_CONFIRMATION = "I_UNDERSTAND_THIS_IS_PRODUCTION_LOAD";
const PRODUCTION_HOSTS = new Set([
  "clash-of-izzy.jorgepereiragha.workers.dev",
  "clash-of-izzy-portal.jorgepereiragha.workers.dev",
]);
export const ENDPOINTS = ["/api/game/state", "/api/game/action", "/api/realtime/eldoria/ticket"];

const int = (env, name, fallback, {min = 0, max = Number.MAX_SAFE_INTEGER} = {}) => {
  const raw = env[name] ?? String(fallback);
  if (!/^\d+$/.test(raw)) throw Error(`Invalid ${name}: expected a non-negative integer`);
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max) throw Error(`Invalid ${name}: out of range ${min}..${max}`);
  return value;
};

export function parseCapacityLoadConfig(env = {}) {
  const target = env.CAPACITY_TARGET_BASE_URL;
  if (!target) throw Error("CAPACITY_TARGET_BASE_URL is required: the load target must be named explicitly");
  let url;
  try { url = new URL(target); } catch { throw Error("CAPACITY_TARGET_BASE_URL is not a valid URL"); }
  if (!["http:", "https:"].includes(url.protocol)) throw Error("CAPACITY_TARGET_BASE_URL must be http(s)");
  const players = int(env, "CAPACITY_PLAYERS", 900, {min: 1, max: 5000});
  const config = {
    targetBaseUrl: url.origin,
    host: url.hostname,
    players,
    rampSeconds: int(env, "CAPACITY_RAMP_SECONDS", 300, {min: 0, max: 86400}),
    soakSeconds: int(env, "CAPACITY_SOAK_SECONDS", 1800, {min: 1, max: 86400}),
    actionIntervalMs: int(env, "CAPACITY_ACTION_INTERVAL_MS", 5000, {min: 10, max: 60000}),
    requestTimeoutMs: int(env, "CAPACITY_REQUEST_TIMEOUT_MS", 10000, {min: 100, max: 120000}),
    generatorId: env.CAPACITY_GENERATOR_ID || "generator-1",
    runId: env.CAPACITY_RUN_ID || null,
    generatorAccounts: int(env, "CAPACITY_GENERATOR_ACCOUNTS", players, {min: 1, max: 5000}),
    accountOffset: int(env, "CAPACITY_ACCOUNT_OFFSET", 0, {min: 0, max: 100000}),
    settlements: int(env, "CAPACITY_SETTLEMENTS", Math.ceil(players / 6), {min: 0, max: players}),
    reconnects: int(env, "CAPACITY_RECONNECTS", Math.floor(players / 2), {min: 0, max: players}),
    sha: env.EXPECTED_SHA || null,
    databaseUuid: env.EXPECTED_BETA_UUID || null,
    allowProduction: env.CAPACITY_ALLOW_PRODUCTION === PRODUCTION_CONFIRMATION,
    confirmIsolatedBeta: env.CAPACITY_CONFIRM_ISOLATED_BETA === "true",
    realtimeProbe: env.CAPACITY_REALTIME_PROBE === "true",
    outputDir: env.CAPACITY_OUTPUT_DIR || null,
    sqlEvidencePath: env.CAPACITY_SQL_EVIDENCE_PATH || null,
  };
  if (config.generatorAccounts > players) throw Error("CAPACITY_GENERATOR_ACCOUNTS cannot exceed CAPACITY_PLAYERS");
  if (config.accountOffset + config.generatorAccounts > players) throw Error("Partition account range exceeds CAPACITY_PLAYERS");
  assertTargetAllowed(config);
  return config;
}

export function isLoopback(host) {
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host.endsWith(".localhost");
}

export function assertTargetAllowed(config) {
  if (PRODUCTION_HOSTS.has(config.host) && !config.allowProduction) {
    throw Error(`Refusing to generate load against production host ${config.host}. ` +
      `Set CAPACITY_ALLOW_PRODUCTION=${PRODUCTION_CONFIRMATION} only for an explicitly authorized production test.`);
  }
  if (!isLoopback(config.host) && !config.confirmIsolatedBeta && !config.allowProduction) {
    throw Error("Non-loopback target requires CAPACITY_CONFIRM_ISOLATED_BETA=true " +
      "(the launch gate only accepts the isolated beta environment).");
  }
  return true;
}

export function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const rank = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[rank];
}

export function summarizeLatencies(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const round = v => Math.round(v * 1000) / 1000;
  return {
    p50: round(percentile(sorted, 50)),
    p95: round(percentile(sorted, 95)),
    p99: round(percentile(sorted, 99)),
    samples: sorted.length,
  };
}

// Deterministic action mix per synthetic player tick. State reads dominate,
// actions mutate, tickets exercise the realtime path (heartbeat evidence).
export function actionForTick(playerIndex, tick) {
  const slot = (playerIndex + tick) % 10;
  if (slot < 5) return "state";
  if (slot < 8) return "action";
  if (slot === 8) return "ticket";
  return "state";
}

// Global account indices keep the identity/mix distinct; ramp timing is local to each partition.
export function partitionRampDelayMs(config, index) {
  const localIndex = index - config.accountOffset;
  if (!Number.isSafeInteger(localIndex) || localIndex < 0 || localIndex >= config.generatorAccounts) throw Error("Account index outside generator partition");
  return Math.floor(localIndex / config.generatorAccounts * config.rampSeconds * 1000);
}

// Number of globally selected settlement accounts actually assigned to this partition.
export function partitionSettlementCount(config) {
  return Math.max(0, Math.min(config.settlements, config.accountOffset + config.generatorAccounts) - config.accountOffset);
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export async function runCapacityLoad({config, fetchImpl = fetch, now = () => Date.now()} = {}) {
  assertTargetAllowed(config);
  const preflight = assessGuestRamp(config);
  if (!isLoopback(config.host) && (preflight.guestRampBlocked || preflight.nominalActionBudgetExceeded)) {
    throw Error("Remote guest load plan conflicts with Worker rate limits; use approved isolated QA provisioning before qualification");
  }
  const startedAt = now();
  const latencies = Object.fromEntries(ENDPOINTS.map(e => [e, []]));
  const heartbeat = [];
  const socketPongs = [];
  let socketHandshakes = 0, socketReconnects = 0, socketDrops = 0, socketConnectionFailures = 0, peakObservedOpenSockets = 0;
  const liveSockets = new Set();
  function observeOpenSockets() {
    let count = 0;
    for (const socket of liveSockets) if (socket.isOpen()) count++;
    peakObservedOpenSockets = Math.max(peakObservedOpenSockets, count);
    return count;
  }
  let plannedAttempts = 0, attempts = 0, errors = 0, unexpectedWsDrops = 0;
  let barrierAccounts = 0, successfulDistinctReconnects = 0;
  const activeSamples = []; // elapsed time and actual observed socket count
  const claimSuccessByPlayer = new Map();
  const resources = createHostResourceSampler();
  resources.sample();
  const loopDelay = monitorEventLoopDelay({resolution: 20});
  loopDelay.enable();


  async function request(player, path, {method = "GET", body = null} = {}) {
    plannedAttempts += 1;
    attempts += 1;
    const t0 = performance.now();
    try {
      const headers = {accept: "application/json"};
      if (method === "POST") headers["content-type"] = "application/json";
      if (player?.token) headers.authorization = `Bearer ${player.token}`;
      // Match the production client: the server chooses one of eight rooms.
      if (path === "/api/realtime/eldoria/ticket") headers["X-COI-Shard-Support"] = "1";
      const response = await fetchImpl(config.targetBaseUrl + path, {
        method, headers, redirect: "error",
        body: body === null ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(config.requestTimeoutMs),
      });
      let data = null;
      try { data = await response.json(); } catch {}
      const elapsed = performance.now() - t0;
      if (latencies[path]) latencies[path].push(elapsed);
      const status = response.status;
      const expectedStatus = path === "/api/game/start" || path === "/api/realtime/eldoria/ticket" ? 201 : 200;
      const validBody = data !== null && typeof data === "object" && !Array.isArray(data) &&
        (path === "/api/game/start" ? typeof data.token === "string" && data.token.length > 0 :
         path === "/api/realtime/eldoria/ticket" ? Number.isSafeInteger(data.room) && data.room >= 0 && data.room < 8 && typeof data.ticket === "string" && /^[a-f0-9-]{72}$/i.test(data.ticket) :
         path === "/api/game/state" ? data.state !== null && typeof data.state === "object" :
         path === "/api/game/action" ? data.success === true || (body?.type === "castle_panel" && data.ok === true) : true);
      if (status !== expectedStatus || !validBody) {
        errors += 1;
        return {status: status >= 200 && status < 300 ? 502 : status, data: null, elapsed};
      }
      return {status, data, elapsed};
    } catch (error) {
      errors += 1;
      return {status: 0, data: null, error};
    }
  }

  const players = [];
  const rampMs = config.rampSeconds * 1000;
  const soakMs = config.soakSeconds * 1000;
  const totalMs = rampMs + soakMs;
  let active = 0;

  async function runPlayer(index) {
    if (rampMs > 0) await sleep(partitionRampDelayMs(config, index));
    const player = {index, token: null, playerId: null, mailId: null, claimed: false};
    const created = await request(player, "/api/game/start", {method: "POST", body: {}});
    if (created.status !== 201 || !created.data?.token) return player;
    player.token = created.data.token;
    player.playerId = created.data.state?.player?.player_id ?? null;
    const mailbox = created.data.state?.mailbox ?? created.data.state?.kingdom?.mailbox ?? [];
    const messages = Array.isArray(mailbox) ? mailbox.filter(m => Number.isSafeInteger(m?.id) && m.id > 0) : [];
    const welcome = messages.find(m => m.reward_key === "welcome_v1");
    player.mailId = welcome?.id ?? messages[0]?.id ?? null;
    active += 1;
    barrierAccounts += 1;
    players.push(player);

    // New kingdoms already receive the welcome reward. Only a test fixture
    // with an explicitly unclaimed welcome message can exercise a claim.
    // Never attempt to claim another message or assume missing metadata means unclaimed.
    if (index < config.settlements && welcome?.claimed_at === null) {
      const claim = await request(player, "/api/game/action", {method: "POST", body: {type: "mail_claim", mailId: welcome.id}});
      if (claim.status >= 200 && claim.status < 300) {
        claimSuccessByPlayer.set(index, 1);
        player.claimed = true;
      }
    }
    // Optional real transport diagnostic; the HTTP-only path is not a socket proof.
    let socket = null;
    async function connectSocket() {
      const issued = await request(player, "/api/realtime/eldoria/ticket", {method: "POST", body: {}});
      if (issued.status !== 201) throw Error("Realtime ticket unavailable");
      const connected = await openCapacitySocket({baseUrl: config.targetBaseUrl, room: issued.data.room, ticket: issued.data.ticket,
        timeoutMs: config.requestTimeoutMs, onUnexpectedDrop: () => { socketDrops++; }});
      try {
        socketPongs.push(await connected.ping());
        socketHandshakes++;
        return connected;
      } catch (error) { connected.close(); throw error; }
    }
    try {
      if (config.realtimeProbe) {
        try {
          socket = await connectSocket();
          liveSockets.add(socket); observeOpenSockets();
          if (index < config.reconnects) {
            await socket.disconnect(); liveSockets.delete(socket); socket = null;
            socket = await connectSocket();
            liveSockets.add(socket); observeOpenSockets();
            const state = await request(player, "/api/game/state");
            if (state.status === 200 && socket.isOpen()) socketReconnects++;
            else socketConnectionFailures++;
          }
        } catch {
          socketConnectionFailures++;
          if (socket) { socket.close(); liveSockets.delete(socket); socket = null; }
        }
      }
    // Distinct reconnect: fresh ticket + state read for the first M players.
    if (!config.realtimeProbe && index < config.reconnects) {
      const ticket = await request(player, "/api/realtime/eldoria/ticket", {method: "POST", body: {}});
      heartbeat.push(ticket.elapsed ?? 0);
      if (ticket.status >= 200 && ticket.status < 300) {
        const state = await request(player, "/api/game/state");
        if (state.status === 200) successfulDistinctReconnects += 1;
      } else { unexpectedWsDrops += 1; }
    }

    let tick = 0;
    let nextSocketPing = now() + 27000 + (index % 6000);
    while (now() - startedAt < totalMs) {
      if (socket && now() >= nextSocketPing) {
        try { socketPongs.push(await socket.ping()); }
        catch { socket.close(); liveSockets.delete(socket); socket = null; }
        nextSocketPing = now() + 30000;
      }
      const kind = actionForTick(index, tick);
      tick += 1;
      if (kind === "state") {
        await request(player, "/api/game/state");
      } else if (kind === "action") {
        // Idempotent-safe mutation: marking mail read never grants value.
        const body = player.mailId !== null
          ? {type: "mail_read", mailId: player.mailId}
          : {type: "castle_panel"};
        await request(player, "/api/game/action", {method: "POST", body});
      } else {
        const r = await request(player, "/api/realtime/eldoria/ticket", {method: "POST", body: {}});
        heartbeat.push(r.elapsed ?? 0);
        if (r.status !== 201) unexpectedWsDrops += 1;
      }
      await sleep(config.actionIntervalMs);
    }
    return player;
    } finally {
      if (socket) { socket.close(); liveSockets.delete(socket); }
      active -= 1;
    }
  }

  const sampler = setInterval(() => {
    const elapsed = now() - startedAt;
    activeSamples.push({atMs: elapsed, active, openSockets: config.realtimeProbe ? observeOpenSockets() : 0});
    resources.sample();
  }, Math.min(1000, Math.max(50, config.actionIntervalMs)));
  sampler.unref?.();

  await Promise.all(Array.from({length: config.generatorAccounts}, (_, i) => runPlayer(config.accountOffset + i)));
  clearInterval(sampler);
  loopDelay.disable();

  const endedAt = now();
  const resourceDiagnostic = resources.result();
  const soakSamples = activeSamples.filter(s => s.atMs >= rampMs);
  const minimumActiveAccounts = soakSamples.length
    ? Math.min(...soakSamples.map(s => s.active))
    : barrierAccounts;
  let maxSampleGapSeconds = 0;
  for (let i = 1; i < activeSamples.length; i++) {
    maxSampleGapSeconds = Math.max(maxSampleGapSeconds, (activeSamples[i].atMs - activeSamples[i - 1].atMs) / 1000);
  }
  const claims = claimSuccessByPlayer.size;
  const measurements = {
    externalWaf: false,
    // HTTP ticket timing is not an open WebSocket heartbeat or reconnect proof.
    // Keep the qualification fail-closed until true socket and resource metrics exist.
    generatorMeasurementComplete: false,
    realtimeDiagnostic: {enabled: config.realtimeProbe === true, handshakes: socketHandshakes,
      reconnects: socketReconnects, unexpectedDrops: socketDrops, connectionFailures: socketConnectionFailures, peakObservedOpenSockets,
      pong: summarizeLatencies(socketPongs)},
    resourceDiagnostic,
    generators: [{
      id: config.generatorId,
      accounts: config.generatorAccounts,
      cpuPeakPct: resourceDiagnostic.cpuPeakPct,
      memoryPeakPct: resourceDiagnostic.memoryPeakPct,
      eventLoopP99Ms: Math.round((loopDelay.percentile(99) / 1e6) * 1000) / 1000,
    }],
    barrierAccounts,
    minimumActiveAccounts,
    concurrentSettlements: claims,
    successfulDistinctReconnects,
    plannedAttempts,
    attempts,
    errors,
    unexpectedWsDrops,
    sustainedSeconds: Math.floor(soakMs / 1000),
    maxSampleGapSeconds: Math.round(maxSampleGapSeconds * 1000) / 1000,
    uniqueAccountCoverageVerified: new Set(players.map(p => p.playerId).filter(Boolean)).size === barrierAccounts,
    gameplayMixVerified: ENDPOINTS.every(e => latencies[e].length > 0),
    endpoints: Object.fromEntries(ENDPOINTS.map(e => [e, summarizeLatencies(latencies[e])])),
    heartbeat: summarizeLatencies(heartbeat),
  };
  const selected = partitionSettlementCount(config);
  const claimDiagnostic = {
    selectedAccounts: selected,
    successfulHttpClaims: claims,
    unconfirmedHttpClaims: Math.max(0, selected - claims),
    replayVerified: false,
    ledgerVerified: false,
  };
  return {startedAt, endedAt, measurements, claimDiagnostic, playersCreated: barrierAccounts,
    samples: activeSamples.map(s => ({...s, atMs: startedAt+s.atMs}))};
}

// Merge generator measurements with the externally produced SQL receipt
// (schema/ledger/world/integrity/D1 metrics). Refuses to fabricate any
// field the generator cannot observe.
export function buildCapacityEvidence({config, run, sqlEvidence}) {
  if (!config.sha || !/^[a-f0-9]{40}$/.test(config.sha)) throw Error("EXPECTED_SHA (40 hex) is required for evidence");
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(config.databaseUuid || "")) throw Error("EXPECTED_BETA_UUID is required for evidence");
  if (config.allowProduction || PRODUCTION_HOSTS.has(config.host) || config.generatorAccounts !== config.players || config.accountOffset !== 0) throw Error("Evidence requires a full isolated-beta stage, not production or a partition");
  if (!sqlEvidence || typeof sqlEvidence !== "object") {
    throw Error("SQL evidence receipt is required: the generator cannot observe schema, ledger, world or D1 metrics");
  }
  for (const key of ["schemaVerified", "ledgerVerified", "worldAudit", "d1", "workerDoMetricsVerified", "integrity"]) {
    if (!(key in sqlEvidence)) throw Error(`SQL evidence receipt is missing ${key}`);
  }
  const integrityKeys = ["duplicateCount", "lossCount", "unresolvedConflicts", "claims", "protectedExcess", "expectedDebits", "actualDebits", "expectedCredits", "actualCredits"];
  if (!sqlEvidence.integrity || !integrityKeys.every(key => Number.isSafeInteger(sqlEvidence.integrity[key]) && sqlEvidence.integrity[key] >= 0)) {
    throw Error("SQL evidence receipt is missing measured integrity counters");
  }
  const context = {
    sha: config.sha,
    databaseUuid: config.databaseUuid,
    databaseName: "clash-of-izzy-beta-db",
    isolatedBeta: true,
    paymentsDisabled: true,
    authorized: true,
    fromEpochMs: run.startedAt,
    toEpochMs: run.endedAt,
  };
  if (!Number.isSafeInteger(run.startedAt) || !Number.isSafeInteger(run.endedAt) || run.startedAt < 0 || run.endedAt <= run.startedAt) throw Error("Invalid measurement window");
  if (sqlEvidence.kind !== "sql" || sqlEvidence.stage !== config.players ||
      !Object.entries(context).every(([key, value]) => Object.hasOwn(sqlEvidence, key) && sqlEvidence[key] === value)) {
    throw Error("SQL receipt context does not match the stage, approved SHA, beta UUID, authorization or measurement window");
  }
  // Keep the submitted SQL receipt intact rather than manufacturing its provenance.
  const sqlReceipt = sqlEvidence;
  const measurementsReceipt = {
    kind: "measurements", stage: config.players, ...context,
    ...run.measurements,
    d1: sqlEvidence.d1,
    workerDoMetricsVerified: sqlEvidence.workerDoMetricsVerified,
  };
  const digest = obj => createHash("sha256").update(JSON.stringify(obj)).digest("hex");
  const evidence = {
    ...context,
    sqlArtifactSha256: digest(sqlReceipt),
    measurementsArtifactSha256: digest(measurementsReceipt),
    schemaVerified: sqlReceipt.schemaVerified,
    ledgerVerified: sqlReceipt.ledgerVerified,
    worldAudit: sqlReceipt.worldAudit,
    integrity: sqlReceipt.integrity,
    ...run.measurements,
    d1: sqlEvidence.d1,
    workerDoMetricsVerified: sqlEvidence.workerDoMetricsVerified,
  };
  return {evidence, sqlReceipt, measurementsReceipt};
}

export async function main(env = process.env) {
  const config = parseCapacityLoadConfig(env);
  const partitioned = config.generatorAccounts !== config.players;
  if (partitioned) {
    validatePartitionConfig(config);
    if (!config.outputDir) throw Error("Partition diagnostics require CAPACITY_OUTPUT_DIR");
    if (config.sqlEvidencePath) throw Error("Per-partition diagnostics cannot issue a stage SQL receipt");
  }
  const run = await runCapacityLoad({config});
  const summary = {
    target: config.targetBaseUrl,
    players: config.players,
    generatorAccounts: config.generatorAccounts,
    playersCreated: run.playersCreated,
    attempts: run.measurements.attempts,
    errors: run.measurements.errors,
    errorRate: run.measurements.attempts ? run.measurements.errors / run.measurements.attempts : null,
    endpoints: run.measurements.endpoints,
    heartbeat: run.measurements.heartbeat,
    realtimeDiagnostic: run.measurements.realtimeDiagnostic,
    resourceDiagnostic: run.measurements.resourceDiagnostic,
    claimDiagnostic: run.claimDiagnostic,
  };
  if (partitioned) {
    const dir = join(config.outputDir, String(config.players), config.runId, "partitions");
    mkdirSync(dir, {recursive: true});
    const diagnostic = makePartitionDiagnostic(config, run);
    writeFileSync(join(dir, config.generatorId + ".json"), JSON.stringify(diagnostic, null, 2), {flag:"wx"});
    summary.partitionDiagnosticWritten = true;
  } else if (config.outputDir) {
    mkdirSync(join(config.outputDir, String(config.players)), {recursive: true});
    writeFileSync(join(config.outputDir, String(config.players), "generator-summary.json"), JSON.stringify(summary, null, 2));
    if (config.sqlEvidencePath) {
      const sqlEvidence = JSON.parse(readFileSync(config.sqlEvidencePath, "utf8"));
      const {evidence, sqlReceipt, measurementsReceipt} = buildCapacityEvidence({config, run, sqlEvidence});
      const dir = join(config.outputDir, String(config.players));
      writeFileSync(join(dir, "sql.json"), JSON.stringify(sqlReceipt));
      writeFileSync(join(dir, "measurements.json"), JSON.stringify(measurementsReceipt));
      writeFileSync(join(dir, "evidence.json"), JSON.stringify(evidence, null, 2));
      summary.evidenceWritten = true;
    }
  }
  console.log(JSON.stringify(summary, null, 2));
  return summary;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error("CAPACITY_GENERATOR_ERROR:", error.message); process.exitCode = 2; });
}
