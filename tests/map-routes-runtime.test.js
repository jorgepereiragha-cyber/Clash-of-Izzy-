// Rotas de mapa em runtime (Worker + D1 local): prova que o resgate de
// exploração credita recursos em kingdoms e gemas em players, sem duplicar.
// Regressão dos defeitos da fiação aplicada em 19264963:
//  - UPDATE kingdoms ... gems=gems+? (kingdoms NÃO tem coluna gems) — 500;
//  - actionGuardPredicate() inexistente — ReferenceError no handler;
//  - rotas sem a trava GAME_4X_SYSTEMS_ENABLED.
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mkdtemp, rm } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const wrangler = path.join(root, "node_modules", "wrangler", "bin", "wrangler.js");
// O dev é um servidor de longa duração: gerar o CLI real direto
// (bin/wrangler.js é só um lançador que gera wrangler-dist/cli.js como
// filho e sai — matar o lançador não mata o servidor, que fica órfão
// segurando os pipes e o node --test nunca termina).
const wranglerCli = path.join(root, "node_modules", "wrangler", "wrangler-dist", "cli.js");
const SESSION_SECRET = "coi-test-map-routes-secret-0123456789abcdef";

function runCli(args, timeoutMs = 120_000) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [wrangler, ...args], {
      cwd: root,
      env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false", NO_COLOR: "1" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "", stderr = "";
    child.stdout.on("data", chunk => { stdout += chunk; });
    child.stderr.on("data", chunk => { stderr = (stderr + chunk).slice(-20_000); });
    const diagnostics = () => (stdout + "\n" + stderr).slice(-20_000);
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("Wrangler ultrapassou o tempo limite.\n" + diagnostics()));
    }, timeoutMs);
    child.once("error", error => {
      clearTimeout(timer);
      reject(error);
    });
    child.once("close", code => {
      clearTimeout(timer);
      if (code === 0) resolve(stdout);
      else reject(new Error("Wrangler terminou com código " + code + ".\n" + diagnostics()));
    });
  });
}

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

async function waitForWorker(baseUrl, child, getOutput) {
  const deadline = Date.now() + 45_000;
  let lastError = "O Worker ainda não respondeu.";
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error("Wrangler encerrou antes de abrir a porta.\n" + getOutput());
    }
    try {
      const response = await fetch(baseUrl + "/api/health", { signal: AbortSignal.timeout(2500) });
      const data = await response.json().catch(() => ({}));
      if (response.status === 200 && data.ok === true) return;
      lastError = "Health respondeu HTTP " + response.status + ": " + JSON.stringify(data);
    } catch (error) {
      lastError = String(error?.message || error);
    }
    await delay(350);
  }
  throw new Error("Worker local não ficou pronto: " + lastError + "\n" + getOutput());
}

function makeApi(baseUrl) {
  return async function api(route, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (options.token) headers.Authorization = "Bearer " + options.token;
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    const response = await fetch(baseUrl + route, {
      method: options.method || "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(15_000),
    });
    const data = await response.json().catch(() => ({}));
    return { status: response.status, data };
  };
}

function rowsFromD1Json(output) {
  const parsed = JSON.parse(String(output || "").trim());
  if (Array.isArray(parsed)) {
    return parsed.flatMap(entry => Array.isArray(entry?.results) ? entry.results :
      Array.isArray(entry?.result?.results) ? entry.result.results : []);
  }
  if (Array.isArray(parsed?.results)) return parsed.results;
  if (Array.isArray(parsed?.result?.results)) return parsed.result.results;
  if (Array.isArray(parsed?.result)) return parsed.result;
  return [];
}

function expectStatus(result, expected, label) {
  const accepted = Array.isArray(expected) ? expected : [expected];
  assert.ok(
    accepted.includes(result.status),
    label + " deveria responder " + accepted.join("/") +
      ", recebeu " + result.status + ": " + JSON.stringify(result.data)
  );
  assert.ok(result.status < 500, label + " não pode gerar erro interno: " + JSON.stringify(result.data));
  return result.data;
}

test("Mapa em runtime: resgate de exploração credita gemas em players e não duplica", { timeout: 240_000 }, async t => {
  const persistDir = await mkdtemp(path.join(os.tmpdir(), "coi-d1-map-routes-"));
  let workerProcess = null;
  let workerOutput = "";
  try {
    await runCli([
      "--config", "wrangler.jsonc",
      "d1", "migrations", "apply", "clash-of-izzy-db",
      "--local", "--persist-to", persistDir,
    ]);

    const port = await freePort();
    let inspectorPort = await freePort();
    while (inspectorPort === port) inspectorPort = await freePort();
    const baseUrl = "http://127.0.0.1:" + port;
    workerProcess = spawn(process.execPath, [
      wranglerCli,
      "--config", "wrangler.jsonc",
      "dev",
      "--local",
      "--test-scheduled",
      "--persist-to", persistDir,
      "--ip", "127.0.0.1",
      "--port", String(port),
      "--inspector-port", String(inspectorPort),
      "--var",
      "SESSION_SECRET:" + SESSION_SECRET,
      "--var",
      "GAME_4X_SYSTEMS_ENABLED:true",
      "--log-level", "error",
    ], {
      cwd: root,
      detached: true,
      env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false", NO_COLOR: "1" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    const append = chunk => {
      workerOutput = (workerOutput + chunk.toString()).slice(-30_000);
    };
    workerProcess.stdout.on("data", append);
    workerProcess.stderr.on("data", append);

    await waitForWorker(baseUrl, workerProcess, () => workerOutput);
    const api = makeApi(baseUrl);
    const d1 = sql => runCli([
      "--config", "wrangler.jsonc", "d1", "execute", "clash-of-izzy-db",
      "--local", "--persist-to", persistDir, "--json", "--command", sql,
    ]);

    const started = expectStatus(await api("/api/game/start", { method: "POST", body: {} }), 201, "fundação do reino");
    const token = started.token;
    const kingdomId = started.state.kingdom.id;
    assert.ok(token && kingdomId, "reino fundado com token e id");

    const progressBefore = expectStatus(await api("/api/game/map/exploration", { token }), 200, "progresso de exploração");
    assert.equal(progressBefore.exploration.claimedTiers.length, 0, "nenhum degrau resgatado antes");
    assert.equal(progressBefore.exploration.nextTier?.tier, 1, "próximo degrau é o 1");
    assert.equal(progressBefore.exploration.nextTier?.claimable, true, "degrau 1 pode ser resgatado");

    const beforeRows = rowsFromD1Json(await d1(
      "SELECT p.gems AS gems,k.food AS food,k.wood AS wood FROM players p " +
      "JOIN kingdoms k ON k.player_id=p.id WHERE k.id=" + kingdomId + ";"
    ));
    const before = beforeRows[0];
    assert.ok(before, "saldo inicial lido no D1");

    // Degrau 1 (Batedor): custo zero, recompensa 50 gemas + 1.000 comida + 1.000 madeira.
    const claimed = expectStatus(
      await api("/api/game/map/exploration/claim", { method: "POST", token, body: { tier: 1 } }),
      200, "resgate do degrau 1"
    );
    assert.equal(claimed.ok, true, "resgate aceito");
    assert.equal(claimed.tier, 1);
    assert.deepEqual(claimed.reward, { gems: 50, food: 1000, wood: 1000 });

    const afterRows = rowsFromD1Json(await d1(
      "SELECT p.gems AS gems,k.food AS food,k.wood AS wood FROM players p " +
      "JOIN kingdoms k ON k.player_id=p.id WHERE k.id=" + kingdomId + ";"
    ));
    const after = afterRows[0];
    assert.equal(Number(after.gems) - Number(before.gems), 50, "gemas creditadas em players.gems");
    assert.equal(Number(after.food) - Number(before.food), 1000, "comida creditada em kingdoms");
    assert.equal(Number(after.wood) - Number(before.wood), 1000, "madeira creditada em kingdoms");

    const claimRows = rowsFromD1Json(await d1(
      "SELECT COUNT(*) AS n FROM map_exploration_claims WHERE kingdom_id=" + kingdomId + " AND tier=1;"
    ));
    assert.equal(claimRows[0]?.n, 1, "um único registro de resgate");
    const eventRows = rowsFromD1Json(await d1(
      "SELECT COUNT(*) AS n FROM kingdom_events WHERE kingdom_id=" + kingdomId +
      " AND event_type='map_exploration_claim';"
    ));
    assert.equal(eventRows[0]?.n, 1, "um único evento de resgate");

    // Replay do mesmo resgate: 409, sem segundo crédito.
    const replay = await api("/api/game/map/exploration/claim", { method: "POST", token, body: { tier: 1 } });
    assert.equal(replay.status, 409, "replay do degrau 1 é recusado");
    const replayRows = rowsFromD1Json(await d1(
      "SELECT p.gems AS gems,k.food AS food FROM players p " +
      "JOIN kingdoms k ON k.player_id=p.id WHERE k.id=" + kingdomId + ";"
    ));
    assert.equal(Number(replayRows[0].gems), Number(after.gems), "replay não credita gemas de novo");
    assert.equal(Number(replayRows[0].food), Number(after.food), "replay não credita comida de novo");

    const progressAfter = expectStatus(await api("/api/game/map/exploration", { token }), 200, "progresso após resgate");
    assert.deepEqual(progressAfter.exploration.claimedTiers, [1], "degrau 1 marcado como resgatado");
    assert.equal(progressAfter.exploration.nextTier?.tier, 2, "próximo degrau é o 2");
  } finally {
    if (workerProcess) {
      // Mata o grupo inteiro (CLI + workerd + esbuild); o kill direto é o
      // reserva caso o grupo já tenha terminado.
      try { process.kill(-workerProcess.pid, "SIGKILL"); } catch {}
      try { workerProcess.kill("SIGKILL"); } catch {}
      await delay(500);
    }
    await rm(persistDir, { recursive: true, force: true });
  }
});
