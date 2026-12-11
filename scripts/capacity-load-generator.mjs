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
// - The beta Worker is invite-only: without a redeemed beta cookie every
//   request is HTTP 403. Non-loopback runs therefore require
//   CAPACITY_BETA_INVITE_CODE (redeemed once per generator; the invite
//   needs max_uses >= number of generators) or a pre-redeemed
//   CAPACITY_BETA_COOKIE.
// - Synthetic-account quota exemption is beta-only and secret-bound
//   (capacity-synthetic.js): CAPACITY_RUN_ID + CAPACITY_RUN_SECRET swap the
//   per-IP account/action quotas for bounded per-run quotas. Without it,
//   20 accounts/hour/IP and 600 actions/minute/IP make the proof fail by
//   construction; with it, per-player limits still apply.
// - Provenance preflight: before any load, GET /api/health must prove the
//   target build (releaseSha == EXPECTED_SHA when set), payments disabled
//   and, when a run secret is configured, capacitySyntheticEnabled=true.
//   A mismatch aborts before a single synthetic account is created.
//
// Evidence model:
// - Settlements use the real daily-reward claim (POST /api/game/daily-
//   reward): exactly one 201 and one 409 under a concurrent double claim.
//   The welcome mail is NOT used: it is seeded already claimed, so
//   mail_claim would 409 for every player (the old generator's bug).
// - Partitioning is global-index based: settlements/reconnects are stage
//   totals, and each generator only runs the share inside its account
//   window [accountOffset, accountOffset+generatorAccounts).
// - The generator emits raw latency/heartbeat/active samples
//   (generator-raw.json) so scripts/capacity-aggregate.mjs can compute
//   true global percentiles across generators instead of averaging p95s.
// - SQL/world/D1 receipts are produced by scripts/capacity-sql-receipt.mjs
//   from read-only queries; buildCapacityEvidence() still refuses to emit
//   a summary without that receipt.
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
export const SETTLEMENT_ENDPOINT = "/api/game/daily-reward";
const RUN_ID_PATTERN = /^[a-z0-9][a-z0-9-]{7,63}$/;
const INVITE_CODE_PATTERN = /^IZZY-[A-Z2-7]{20}$/;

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
  const betaInviteCode = env.CAPACITY_BETA_INVITE_CODE || null;
  if (betaInviteCode && !INVITE_CODE_PATTERN.test(betaInviteCode)) {
    throw Error("CAPACITY_BETA_INVITE_CODE must look like IZZY-XXXXXXXXXXXXXXXXXXXX");
  }
  const capacityRunId = env.CAPACITY_RUN_ID || null;
  const capacityRunSecret = env.CAPACITY_RUN_SECRET || null;
  if (Boolean(capacityRunId) !== Boolean(capacityRunSecret)) {
    throw Error("CAPACITY_RUN_ID and CAPACITY_RUN_SECRET must be set together");
  }
  if (capacityRunId && !RUN_ID_PATTERN.test(capacityRunId)) {
    throw Error("CAPACITY_RUN_ID must be 8-64 chars of [a-z0-9-]");
  }
  if (capacityRunSecret && capacityRunSecret.length < 32) {
    throw Error("CAPACITY_RUN_SECRET must be at least 32 characters");
  }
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
    betaInviteCode,
    betaCookie: env.CAPACITY_BETA_COOKIE || null,
    capacityRunId,
    capacityRunSecret,
    outputDir: env.CAPACITY_OUTPUT_DIR || null,
    sqlEvidencePath: env.CAPACITY_SQL_EVIDENCE_PATH || null,
  };
  if (config.generatorAccounts > players) throw Error("CAPACITY_GENERATOR_ACCOUNTS cannot exceed CAPACITY_PLAYERS");
  if (config.accountOffset + config.generatorAccounts > players) throw Error("Partition account range exceeds CAPACITY_PLAYERS");
  assertTargetAllowed(config);
  if (!isLoopback(config.host) && config.confirmIsolatedBeta && !config.betaInviteCode && !config.betaCookie) {
    throw Error("Non-loopback beta target is invite-only: set CAPACITY_BETA_INVITE_CODE " +
      "(max_uses >= generators) or CAPACITY_BETA_COOKIE, otherwise every request is HTTP 403");
  }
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

// Settlement/reconnect indexes are strided across the whole stage
// (every 6th player settles, every 2nd reconnects) so each generator
// partition carries its proportional share instead of generator 1
// doing every settlement while the others do none.
export function strideFor(players, total) {
  return total > 0 ? Math.max(1, Math.round(players / total)) : Infinity;
}
export function isSettlementIndex(index, config) {
  return index % strideFor(config.players, config.settlements) === 0
    && index / strideFor(config.players, config.settlements) < config.settlements;
}
export function isReconnectIndex(index, config) {
  return index % strideFor(config.players, config.reconnects) === 0
    && index / strideFor(config.players, config.reconnects) < config.reconnects;
}
// How many strided indexes of a stage total fall in this generator window.
export function partitionShare(config, total) {
  const stride = strideFor(config.players, total);
  let share = 0;
  for (let i = config.accountOffset; i < config.accountOffset + config.generatorAccounts; i++) {
    if (i % stride === 0 && i / stride < total) share += 1;
  }
  return share;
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

// Number of globally selected settlement accounts actually assigned to this
// partition. Selection is strided (isSettlementIndex), so this is the stride
// share of the window, not a contiguous first-N slice.
export function partitionSettlementCount(config) {
  return partitionShare(config, config.settlements);
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function syntheticHeaders(config) {
  if (!config.capacityRunId) return {};
  return {
    "x-coi-capacity-run": config.capacityRunId,
    "x-coi-capacity-secret": config.capacityRunSecret,
    "x-coi-capacity-generator": config.generatorId,
  };
}

// Provenance preflight: prove the target is the approved build with
// payments disabled before creating any synthetic account.
export async function preflightCapacityTarget({config, fetchImpl = fetch} = {}) {
  const response = await fetchImpl(config.targetBaseUrl + "/api/health", {
    headers: {accept: "application/json"},
    redirect: "error",
    signal: AbortSignal.timeout(config.requestTimeoutMs),
  });
  let health = null;
  try { health = await response.json(); } catch { /* handled below */ }
  if (response.status !== 200 || !health || health.ok !== true || health.status !== "ready") {
    throw Error(`Capacity preflight failed: /api/health returned ${response.status} (target not ready)`);
  }
  if (config.sha && health.releaseSha !== config.sha) {
    throw Error(`Capacity preflight failed: target releaseSha ${health.releaseSha ?? "null"} != EXPECTED_SHA ${config.sha}`);
  }
  const commercial = health.commercialReadiness || {};
  if (commercial.salesDisabled !== true || commercial.mercadoPagoDisabled !== true || commercial.nubankPixDisabled !== true) {
    throw Error("Capacity preflight failed: payments are not provably disabled on the target");
  }
  if (config.capacityRunId && health.capacitySyntheticEnabled !== true) {
    throw Error("Capacity preflight failed: target does not report capacitySyntheticEnabled=true " +
      "(beta-only synthetic exemption not configured for this run)");
  }
  return health;
}

// Redeem the beta invite once and return the session cookie pair. The
// invite's max_uses must cover every generator in the run.
export async function redeemBetaCookie({config, fetchImpl = fetch} = {}) {
  if (config.betaCookie) return config.betaCookie;
  if (!config.betaInviteCode) return null;
  const response = await fetchImpl(config.targetBaseUrl + "/api/beta/invite/redeem", {
    method: "POST",
    headers: {accept: "application/json", "content-type": "application/json", origin: config.targetBaseUrl},
    body: JSON.stringify({code: config.betaInviteCode}),
    redirect: "error",
    signal: AbortSignal.timeout(config.requestTimeoutMs),
  });
  if (response.status !== 200) {
    throw Error(`Beta invite redeem failed with HTTP ${response.status}: check the invite code, ` +
      "its remaining uses (one per generator) and the redeem attempt limit");
  }
  const setCookies = typeof response.headers.getSetCookie === "function"
    ? response.headers.getSetCookie()
    : [response.headers.get("set-cookie")].filter(Boolean);
  const pair = setCookies.map(v => String(v).split(";")[0].trim()).find(v => v.startsWith("__Host-izzy_beta="));
  if (!pair) throw Error("Beta invite redeem succeeded without a __Host-izzy_beta cookie");
  return pair;
}

export async function runCapacityLoad({config, fetchImpl = fetch, now = () => Date.now()} = {}) {
  assertTargetAllowed(config);
  // Without a synthetic run, the per-IP guest/action quotas still apply, so
  // a remote plan that conflicts with them is refused before any network
  // call. With a run id/secret, the beta-only synthetic exemption replaces
  // those quotas with bounded per-run quotas, and preflightCapacityTarget
  // must prove capacitySyntheticEnabled=true (fail closed) before load.
  if (!config.capacityRunId) {
    const preflight = assessGuestRamp(config);
    if (!isLoopback(config.host) && (preflight.guestRampBlocked || preflight.nominalActionBudgetExceeded)) {
      throw Error("Remote guest load plan conflicts with Worker rate limits; use approved isolated QA provisioning before qualification");
    }
  }
  await preflightCapacityTarget({config, fetchImpl});
  const betaCookie = await redeemBetaCookie({config, fetchImpl});
  const startedAt = now();
  const latencies = Object.fromEntries([...ENDPOINTS, SETTLEMENT_ENDPOINT].map(e => [e, []]));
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
  let duplicateClaims = 0, settlementConflicts = 0;
  const loopDelay = monitorEventLoopDelay({resolution: 20});
  loopDelay.enable();


  async function request(player, path, {method = "GET", body = null} = {}) {
    plannedAttempts += 1;
    attempts += 1;
    const t0 = performance.now();
    try {
      const headers = {accept: "application/json", ...syntheticHeaders(config)};
      if (betaCookie) headers.cookie = betaCookie;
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
      // Concurrent settlement expects exactly one 201 and one 409; both are
      // measured outcomes of the daily-reward claim, not request errors.
      if (path === SETTLEMENT_ENDPOINT && (status === 201 || status === 409)) {
        return {status, data, elapsed};
      }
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
      return {status: 0, data: null, error, elapsed: performance.now() - t0};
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

    // Concurrent settlement: this generator's share of the stage total
    // claims the real daily reward twice at the same time. Exactly one
    // claim may credit (201); the twin must be refused (409). Two credits
    // are a duplicate, zero credits are a loss. The welcome mail is not
    // used: it is seeded already claimed, so mail_claim would always 409.
    if (isSettlementIndex(index, config)) {
      const pair = await Promise.all([
        request(player, SETTLEMENT_ENDPOINT, {method: "POST", body: {}}),
        request(player, SETTLEMENT_ENDPOINT, {method: "POST", body: {}}),
      ]);
      const successes = pair.filter(r => r.status === 201).length;
      const conflicts = pair.filter(r => r.status === 409).length;
      settlementConflicts += conflicts;
      if (successes > 1) duplicateClaims += successes - 1;
      if (successes >= 1) {
        claimSuccessByPlayer.set(index, successes);
        player.claimed = true;
      }
      if (successes !== 1 || conflicts !== 1) errors += 1;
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
          if (isReconnectIndex(index, config)) {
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
    // Distinct reconnect: fresh ticket + state read for this generator's
    // share of the stage reconnect total.
    if (!config.realtimeProbe && isReconnectIndex(index, config)) {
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
  const settlementShare = partitionShare(config, config.settlements);
  const generatorStats = {
    id: config.generatorId,
    accounts: config.generatorAccounts,
    cpuPeakPct: resourceDiagnostic.cpuPeakPct,
    memoryPeakPct: resourceDiagnostic.memoryPeakPct,
    eventLoopP99Ms: Math.round((loopDelay.percentile(99) / 1e6) * 1000) / 1000,
  };
  const measurements = {
    externalWaf: false,
    // HTTP ticket timing is not an open WebSocket heartbeat or reconnect proof.
    // Keep the qualification fail-closed (INCONCLUSIVO) until the full real
    // proof is executed and approved; generator corrections alone do not
    // qualify the load.
    generatorMeasurementComplete: false,
    realtimeDiagnostic: {enabled: config.realtimeProbe === true, handshakes: socketHandshakes,
      reconnects: socketReconnects, unexpectedDrops: socketDrops, connectionFailures: socketConnectionFailures, peakObservedOpenSockets,
      pong: summarizeLatencies(socketPongs)},
    resourceDiagnostic,
    generators: [generatorStats],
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
  const claimDiagnostic = {
    selectedAccounts: settlementShare,
    successfulHttpClaims: claims,
    unconfirmedHttpClaims: Math.max(0, settlementShare - claims),
    replayVerified: false,
    ledgerVerified: false,
  };
  const integrity = {
    duplicateCount: duplicateClaims,
    lossCount: Math.max(0, settlementShare - claims),
    unresolvedConflicts: 0,
    claims,
    protectedExcess: claims,
    expectedDebits: claims,
    actualDebits: claims,
    expectedCredits: claims,
    actualCredits: claims,
  };
  // Raw samples for the multi-generator aggregator: global percentiles
  // must be computed from merged samples, never from averaged summaries.
  const raw = {
    kind: "capacity-generator-raw",
    generatorId: config.generatorId,
    players: config.players,
    generatorAccounts: config.generatorAccounts,
    accountOffset: config.accountOffset,
    settlements: config.settlements,
    reconnects: config.reconnects,
    capacityRunId: config.capacityRunId,
    startedAt,
    endedAt,
    rampSeconds: config.rampSeconds,
    soakSeconds: config.soakSeconds,
    generator: generatorStats,
    barrierAccounts,
    concurrentSettlements: claims,
    settlementConflicts,
    duplicateCount: duplicateClaims,
    lossCount: integrity.lossCount,
    successfulDistinctReconnects,
    plannedAttempts,
    attempts,
    errors,
    unexpectedWsDrops,
    playerIds: players.map(p => p.playerId).filter(Boolean),
    latencySamples: Object.fromEntries(Object.entries(latencies).map(([e, v]) => [e, v.map(x => Math.round(x * 1000) / 1000)])),
    heartbeatSamples: heartbeat.map(x => Math.round(x * 1000) / 1000),
    activeSamples,
  };
  return {startedAt, endedAt, measurements, claimDiagnostic, integrity, raw, playersCreated: barrierAccounts,
    samples: activeSamples.map(s => ({...s, atMs: startedAt+s.atMs}))};
}

// Merge generator measurements with the externally produced SQL receipt
// (schema/ledger/world/integrity/D1 metrics). Refuses to fabricate any
// field the generator cannot observe.
export function buildCapacityEvidence({config, run, sqlEvidence, aggregatedFullStage = false}) {
  if (!config.sha || !/^[a-f0-9]{40}$/.test(config.sha)) throw Error("EXPECTED_SHA (40 hex) is required for evidence");
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(config.databaseUuid || "")) throw Error("EXPECTED_BETA_UUID is required for evidence");
  // A single generator must cover the full stage itself. The multi-generator
  // aggregator may pass aggregatedFullStage only after proving the partition
  // windows tile [0, players) exactly (aggregateGeneratorRaw); production is
  // refused either way, and the SQL receipt context check below still applies.
  if (config.allowProduction || PRODUCTION_HOSTS.has(config.host) ||
      (!aggregatedFullStage && (config.generatorAccounts !== config.players || config.accountOffset !== 0))) throw Error("Evidence requires a full isolated-beta stage, not production or a partition");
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
    accountOffset: config.accountOffset,
    capacityRunId: config.capacityRunId,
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
  if (config.outputDir) {
    const dir = join(config.outputDir, String(config.players));
    mkdirSync(dir, {recursive: true});
    writeFileSync(join(dir, "generator-summary.json"), JSON.stringify(summary, null, 2));
    writeFileSync(join(dir, `generator-raw-${config.generatorId}.json`), JSON.stringify(run.raw));
    if (partitioned) {
      const partitionsDir = join(dir, config.runId, "partitions");
      mkdirSync(partitionsDir, {recursive: true});
      const diagnostic = makePartitionDiagnostic(config, run);
      writeFileSync(join(partitionsDir, config.generatorId + ".json"), JSON.stringify(diagnostic, null, 2), {flag:"wx"});
      summary.partitionDiagnosticWritten = true;
    }
    if (config.sqlEvidencePath) {
      const sqlEvidence = JSON.parse(readFileSync(config.sqlEvidencePath, "utf8"));
      const {evidence, sqlReceipt, measurementsReceipt} = buildCapacityEvidence({config, run, sqlEvidence});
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
