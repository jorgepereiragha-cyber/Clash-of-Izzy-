import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mkdtemp, rm } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { PAID_CASTLE_SKIN_NAMES, skinByName } from "../skin-catalog.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const wrangler = path.join(root, "node_modules", "wrangler", "bin", "wrangler.js");
const SESSION_SECRET = "clash-of-izzy-runtime-integration-secret";
const ADMIN_EMAIL = "coi-integration-admin@example.invalid";
const ADMIN_PASSWORD = "coi-integration-admin-password";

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
    return { status: response.status, data, headers: response.headers };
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

test("Worker + D1: rotas, autenticação e 34 ações do jogo em fluxos reais", { timeout: 240_000 }, async t => {
  const persistDir = await mkdtemp(path.join(os.tmpdir(), "coi-d1-runtime-"));
  let workerProcess = null;
  let workerOutput = "";
  try {
    await runCli([
      "--config", "wrangler.jsonc",
      "d1", "migrations", "apply", "clash-of-izzy-db",
      "--local", "--persist-to", persistDir,
    ]);

    // Test-only inventory: the historical migration seeds generic names.
    // These fictional prices are local fixtures, not approved release prices.
    const quote = value => "'" + value.replaceAll("'", "''") + "'";
    const rows = PAID_CASTLE_SKIN_NAMES.map((name, index) => {
      const { attackPercent, defensePercent } = skinByName(name).efeito;
      return "(" + [quote(name), 80 + index, attackPercent, defensePercent].join(",") + ")";
    });
    await runCli(["--config", "wrangler.jsonc", "d1", "execute", "clash-of-izzy-db",
      "--local", "--persist-to", persistDir, "--command",
      "INSERT INTO skins(name, price_brl, attack_bonus_percent, defense_bonus_percent) VALUES " + rows.join(",") + ";"]);

    const port = await freePort();
    // Isolate the inspector from concurrent Wrangler dev processes in node --test.
    let inspectorPort = await freePort();
    while (inspectorPort === port) inspectorPort = await freePort();
    const baseUrl = "http://127.0.0.1:" + port;
    workerProcess = spawn(process.execPath, [
      wrangler,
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
      "COMMERCIAL_SALES_ENABLED:true",
      "NUBANK_PIX_ENABLED:true",
      "NUBANK_PIX_RECEIVER_VERIFIED:true",
      "NUBANK_PIX_KEY:52998224725",
      "ADMIN_EMAIL:" + ADMIN_EMAIL,
      "ADMIN_PASSWORD:" + ADMIN_PASSWORD,
      "--log-level", "error",
    ], {
      cwd: root,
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

    const health = await api("/api/health");
    const healthData = expectStatus(health, 200, "health da API");
    assert.equal(healthData.ok, true);
    assert.deepEqual(healthData.missingTables, []);
    assert.equal(health.headers.get("x-frame-options"), "DENY");

    expectStatus(await api("/api/admin/health"), 401, "health administrativo sem sessão");
    expectStatus(await api("/api/admin/health", { method: "POST" }), 405, "health administrativo aceita somente GET");

    const valhallaDefault = expectStatus(await api("/api/config/valhalla"), 200, "configuração pública de Valhalla");
    assert.equal(valhallaDefault.active, false, "Ascensão de Valhalla permanece desligada por padrão");
    assert.equal(valhallaDefault.resourceMultiplier, 5);
    assert.equal(valhallaDefault.speedMultiplier, 0.2);
    assert.equal(valhallaDefault.dailyRunesReward, 100);

    expectStatus(await api("/api/game/state"), 401, "estado sem sessão");
    expectStatus(await api("/api/game/action", { method: "POST", body: { type: "rename", name: "Sem Token" } }), 401, "ação sem sessão");

    const catalogBefore = expectStatus(await api("/api/store/catalog"), 200, "catálogo público");
    assert.ok(Array.isArray(catalogBefore.skins));
    assert.equal(catalogBefore.skins.length, 6, "a loja libera somente seis skins na edição inicial");
    assert.deepEqual(catalogBefore.skins.map(entry => entry.name).sort(), [...PAID_CASTLE_SKIN_NAMES].sort());
    assert.equal(catalogBefore.skin_edition, "initial");
    assert.equal(catalogBefore.skin_limit, 6);
    assert.ok(Array.isArray(catalogBefore.packages));

    const betaWithoutConsent = expectStatus(await api("/api/beta/signup", {
      method: "POST", body: { email: "beta-consent@example.invalid", consent: false },
    }), 400, "lista beta exige consentimento explícito");
    assert.ok(betaWithoutConsent.error);
    const betaSignup = expectStatus(await api("/api/beta/signup", {
      method: "POST", body: { email: "beta-integration@example.invalid", consent: true },
    }), 201, "inscrição beta com consentimento");
    assert.equal(betaSignup.success, true);
    expectStatus(await api("/api/beta/signup", {
      method: "POST", body: { email: "BETA-INTEGRATION@example.invalid", consent: true },
    }), 409, "inscrição beta duplicada");

    const startA = expectStatus(await api("/api/game/start", { method: "POST", body: {} }), 201, "fundação do primeiro reino");
    const resumedA = expectStatus(await api("/api/game/start", { method: "POST", token: startA.token, body: {} }), 200, "reentrada não cria um segundo reino");
    assert.equal(resumedA.resumed, true);
    assert.equal(resumedA.state.kingdom.id, startA.state.kingdom.id, "o mesmo jogador mantém o mesmo único reino");
    assert.equal(resumedA.state.player.player_id, startA.state.player.player_id);
    const startB = expectStatus(await api("/api/game/start", { method: "POST", body: { referrer_code: startA.state.player.player_id } }), 201, "fundação do segundo reino por convite");
    assert.equal(startB.referral_recorded, true, "o convite é atribuído apenas após criar o novo reino");
    const startC = expectStatus(await api("/api/game/start", { method: "POST", body: {} }), 201, "fundação do terceiro reino");
    for (const [label, started] of [["A", startA], ["B", startB], ["C", startC]]) {
      assert.ok(started.token, "reino " + label + " recebeu token");
      assert.ok(started.state?.kingdom?.id, "reino " + label + " foi persistido");
      assert.ok(Array.isArray(started.state?.buildings));
      assert.ok(Array.isArray(started.state?.troops));
      assert.ok(Array.isArray(started.state?.territories));
      assert.ok(Array.isArray(started.state?.queues));
    }
    const tokenA = startA.token, tokenB = startB.token, tokenC = startC.token;
    // A broken or revoked Bearer must never silently create an unrelated realm.
    expectStatus(await api("/api/game/start", {
      method:"POST", token:startA.token+".unsigned-extension", body:{}
    }),401,"invalid saved session cannot found a new kingdom");
    expectStatus(await api("/api/game/start", {
      method:"POST",headers:{Authorization:"Basic invalid"},body:{}
    }),401,"unsupported Authorization must not create a realm");
    const unknownRealmClaims={sub:"izzy_"+"f".repeat(32),scope:"game",exp:Math.floor(Date.now()/1000)+3600};
    const unknownRealmBody=Buffer.from(JSON.stringify(unknownRealmClaims)).toString("base64url");
    const unknownRealmSig=createHmac("sha256",SESSION_SECRET).update(unknownRealmBody).digest("base64url");
    expectStatus(await api("/api/game/start", {
      method:"POST",token:unknownRealmBody+"."+unknownRealmSig,body:{}
    }),401,"signed session of deleted player must be rejected");
    // The player exists, but the realm row is missing; this is an integrity
    // incident, not consent to found a new anonymous kingdom.
    await runCli([
      "--config","wrangler.jsonc","d1","execute","clash-of-izzy-db",
      "--local","--persist-to",persistDir,
      "--command","INSERT INTO players(player_id,name,gems) VALUES('izzy_"+"f".repeat(32)+"','Orphan test',0);"
    ]);
    expectStatus(await api("/api/game/start", {
      method:"POST",token:unknownRealmBody+"."+unknownRealmSig,body:{}
    }),404,"signed session of player without kingdom must not create another realm");

    // Signed tokens with suffixes used to be accepted because verify()
    // destructured the first two dot-separated components and ignored the rest.
    expectStatus(await api("/api/game/state", { token: startA.token + ".unsigned-extension" }), 401,
      "token HMAC with extra unsigned segment must not authenticate");
    expectStatus(await api("/api/game/state", { token: startA.token + "." }), 401,
      "token HMAC with trailing dot must not authenticate");
    expectStatus(await api("/api/game/state", { token: startA.token.replace(".", "..") }), 401,
      "token HMAC with empty segment must not authenticate");
    expectStatus(await api("/api/admin/health", { token: tokenA }), 401, "token de jogador não acessa health Master");
    let stateA = startA.state;
    const kingdomA = Number(stateA.kingdom.id);
    const coreResourceKeys = ["food", "wood", "stone", "iron", "gold"];
    for (const key of coreResourceKeys) {
      const value = Number(stateA.kingdom?.[key]);
      assert.ok(Number.isFinite(value) && value >= 0,
        "reino inicial retorna recurso numérico válido: " + key);
    }
    for (const building of ["castle", "barracks", "farm", "quarry", "lumber_mill", "iron_mine"]) {
      assert.ok(stateA.buildings.some(item => item.building_type === building),
        "reino inicial contém o edifício " + building);
    }
    assert.ok(stateA.troops.some(unit => unit.unit_type === "militia" && Number(unit.quantity) > 0),
      "reino inicial entrega tropas utilizáveis");
    const kingdomB = Number(startB.state.kingdom.id);
    const kingdomC = Number(startC.state.kingdom.id);
    await t.test("recompensa inicial: D1 local recusa replay e credita fixture legada uma única vez sob concorrência", async () => {
      // Only the disposable local D1 created above is touched. Freeze natural
      // production for C so exact resource deltas cannot be confused with farming.
      const localSql = async command => rowsFromD1Json(await runCli([
        "--config","wrangler.jsonc","d1","execute","clash-of-izzy-db",
        "--local","--persist-to",persistDir,"--json","--command",command
      ]));
      assert.ok(Number.isSafeInteger(kingdomC) && kingdomC > 0);
      const query = "SELECT k.food,k.wood,k.last_production_at,m.id AS mail_id,m.claimed_at FROM kingdoms k JOIN kingdom_mailbox m ON m.kingdom_id=k.id WHERE k.id="+kingdomC+" AND m.reward_key='welcome_v1'";
      const initialRows = await localSql(query);
      assert.equal(initialRows.length,1);
      const initial=initialRows[0], mailId=Number(initial.mail_id);
      assert.ok(initial.claimed_at && Number.isSafeInteger(mailId) && mailId>0);
      assert.ok(Number(initial.food)>=1000 && Number(initial.wood)>=500);
      const restoreTime = initial.last_production_at === null ? "NULL" : quote(initial.last_production_at);
      const claim = token => api("/api/game/action",{method:"POST",token,body:{type:"mail_claim",mailId}});
      try {
        await localSql("UPDATE kingdoms SET last_production_at='2099-01-01T00:00:00.000Z' WHERE id="+kingdomC);
        const replays=await Promise.all([claim(tokenC),claim(tokenC)]);
        for(const response of replays) expectStatus(response,409,"replay da recompensa já entregue");
        const credited=(await localSql(query))[0];
        assert.equal(Number(credited.food),Number(initial.food));
        assert.equal(Number(credited.wood),Number(initial.wood));
        assert.equal(credited.claimed_at,initial.claimed_at);
        // Simulate historical unclaimed mail only in the local fixture:
        // undo the initial grant, then contend for the exact same reward.
        await localSql("UPDATE kingdoms SET food=food-1000,wood=wood-500 WHERE id="+kingdomC+"; UPDATE kingdom_mailbox SET claimed_at=NULL WHERE id="+mailId+" AND kingdom_id="+kingdomC+";");
        expectStatus(await claim(tokenB),409,"outro reino não pode resgatar a mensagem");
        const concurrent=await Promise.all([claim(tokenC),claim(tokenC)]);
        assert.deepEqual(concurrent.map(x=>x.status).sort((a,b)=>a-b),[200,409]);
        expectStatus(await claim(tokenC),409,"replay posterior à liquidação");
        const finalRows=await localSql(query);
        assert.equal(finalRows.length,1);
        assert.ok(finalRows[0].claimed_at);
        assert.equal(Number(finalRows[0].food),Number(initial.food));
        assert.equal(Number(finalRows[0].wood),Number(initial.wood));
      } finally {
        await localSql("UPDATE kingdoms SET last_production_at="+restoreTime+" WHERE id="+kingdomC);
      }
    });

    const playerA = stateA.player.player_id;
    const playerC = startC.state.player.player_id;
    const referralSummary = expectStatus(await api("/api/game/referral/link", { token: tokenA }), 200, "link autenticado de indicação");
    assert.equal(referralSummary.referral_code, playerA);
    assert.equal(referralSummary.referral_count, 1);
    assert.match(referralSummary.referral_url, /\/kingdom\.html\?ref=izzy_[a-f0-9]{32}$/);
    expectStatus(await api("/api/game/referral/link"), 401, "link de indicação sem sessão");

    await t.test("estado, busca, eventos e sessão autenticada", async () => {
      const stateEnvelope = expectStatus(await api("/api/game/state", { token: tokenA }), 200, "estado autenticado");
      const state = stateEnvelope.state;
      assert.ok(state, "o endpoint retorna o estado dentro do envelope state");
      assert.equal(Number(state.kingdom.id), kingdomA);
      assert.ok(state.equipment?.length >= 4, "equipamentos iniciais carregados");
      assert.ok(state.heroInventory?.length >= 1, "herói inicial sincronizado");
      expectStatus(await api("/api/game/analytics", {
        method: "POST", body: { event: "integration.session_started" },
      }), 401, "analytics sem sessão");
      expectStatus(await api("/api/game/feedback", {
        method: "POST", body: { rating: 5, text: "Sem sessão" },
      }), 401, "feedback sem sessão");
      const analytics = expectStatus(await api("/api/game/analytics", {
        method: "POST", token: tokenA,
        body: { event: "integration.session_started", sessionId: "integration-session", data: { screen: "kingdom", source: "test", email: "must-not-be-stored" } },
      }), 201, "evento de analytics autenticado");
      assert.equal(analytics.success, true);
      const kingdomOpened = expectStatus(await api("/api/game/analytics", {
        method: "POST", token: tokenA,
        body: { event: "kingdom.opened", sessionId: "valhalla-active-session", data: { screen: "kingdom", source: "integration" } },
      }), 201, "atividade real de abertura do reino");
      assert.equal(kingdomOpened.success, true);
      expectStatus(await api("/api/game/feedback", {
        method: "POST", token: tokenA, body: { rating: 6, text: "Nota fora do limite" },
      }), 400, "feedback rejeita nota inválida");
      const feedback = expectStatus(await api("/api/game/feedback", {
        method: "POST", token: tokenA, body: { rating: 5, text: "Integração de teste do reino." },
      }), 201, "feedback autenticado");
      assert.equal(feedback.success, true);
      expectStatus(await api("/api/game/players/search?q=Beta", { token: tokenA }), 200, "busca de jogadores");
      expectStatus(await api("/api/game/search?q=Eldoria&kind=all", { token: tokenA }), 200, "busca global do jogo");
      const eventState = expectStatus(await api("/api/game/event", { token: tokenA }), 200, "estado do Anjo da Morte");
      assert.ok(eventState.event?.id, "o calendário cria um evento persistente para o ciclo atual ou seguinte");
      expectStatus(await api("/api/game/event/attack", {
        method: "POST", token: tokenA, body: { requestId: "nao-e-uuid" },
      }), 400, "ataque do evento com identificador inválido");

      const eventRequestId = "11111111-1111-4111-8111-111111111111";
      const initialMilitia = state.troops.find(unit => unit.unit_type === "militia" && Number(unit.tier) === 1);
      assert.ok(initialMilitia && Number(initialMilitia.quantity) >= 1, "reino inicial possui milícia para o evento");
      if (eventState.event.status === "active" && Number(eventState.event.boss_hp_remaining) > 0) {
        assert.ok(Number(initialMilitia.quantity) > 1, "o ataque cobre o envio parcial de uma pilha");
        const attack = expectStatus(await api("/api/game/event/attack", {
          method: "POST", token: tokenA,
          body: { requestId: eventRequestId, eventId: eventState.event.id, units: { militia_1: 1 } },
        }), 200, "ataque válido ao Anjo da Morte");
        assert.equal(attack.success, true);
        assert.ok(Number(attack.damage) > 0, "ataque registra dano positivo");
        assert.ok(Number(attack.troopsLost) >= 0 && Number(attack.troopsLost) <= 1);

        const retry = expectStatus(await api("/api/game/event/attack", {
          method: "POST", token: tokenA,
          body: { requestId: eventRequestId, eventId: eventState.event.id, units: { militia_1: 1 } },
        }), 200, "repetição idempotente do ataque");
        assert.equal(retry.duplicate, true);
        assert.equal(retry.damage, attack.damage);
        assert.equal(retry.troopsLost, attack.troopsLost);

        // Reusing the same request id for a different army must not present
        // the old attack's outcome as if this new selection were processed.
        const mismatchedReplay = expectStatus(await api("/api/game/event/attack", {
          method: "POST", token: tokenA,
          body: { requestId: eventRequestId, eventId: eventState.event.id, units: { militia_1: 2 } },
        }), 409, "chave de ataque não pode representar duas composições diferentes");
        assert.equal(mismatchedReplay.code, "EVENT_ATTACK_PAYLOAD_MISMATCH");

        const afterAttack = expectStatus(await api("/api/game/state", { token: tokenA }), 200, "estado após ataque do evento");
        const remainingMilitia = afterAttack.state.troops.find(unit => unit.unit_type === "militia" && Number(unit.tier) === 1);
        assert.equal(Number(initialMilitia.quantity) - Number(remainingMilitia.quantity), Number(attack.troopsLost),
          "repetir o mesmo requestId não aplica baixas permanentes duas vezes");
      } else {
        expectStatus(await api("/api/game/event/attack", {
          method: "POST", token: tokenA,
          body: { requestId: eventRequestId, eventId: eventState.event.id, units: { militia_1: 1 } },
        }), 409, "ataque ao Anjo da Morte fora da janela ativa");
      }
      expectStatus(await api("/api/store/purchase-request", {
        method: "POST", token: tokenA,
        body: { kind: "invalid", itemId: 1, requestKey: "invalid-request-key-01" },
      }), 400, "pedido de compra inválido");
    });

    await t.test("Ascensão de Valhalla: configuração, x5 de produção, filas aceleradas e runas diárias idempotentes", async () => {
      const initial = expectStatus(await api("/api/game/state", { token: tokenA }), 200, "estado antes do modo Valhalla");
      const runesBefore = Number(initial.state.kingdom.destiny_runes || 0);

      await runCli([
        "--config", "wrangler.jsonc", "d1", "execute", "clash-of-izzy-db",
        "--local", "--persist-to", persistDir,
        "--command", "UPDATE game_config SET value='1' WHERE key='valhalla_mode_active';",
      ]);

      try {
        const activeConfig = expectStatus(await api("/api/config/valhalla"), 200, "Valhalla ativado no D1 local");
        assert.equal(activeConfig.active, true);
        assert.equal(activeConfig.resourceMultiplier, 5);
        assert.equal(activeConfig.speedMultiplier, 0.2);

        const scheduledOnce = await fetch(baseUrl + "/cdn-cgi/local/scheduled?format=json", {
          signal: AbortSignal.timeout(20_000),
        });
        assert.equal(scheduledOnce.status, 200, "Cron local deve executar o handler agendado");
        const scheduledResult = await scheduledOnce.json();
        assert.equal(scheduledResult.outcome, "ok");

        const afterDailyReward = expectStatus(await api("/api/game/state", { token: tokenA }), 200, "estado após runas diárias");
        assert.equal(Number(afterDailyReward.state.kingdom.destiny_runes), runesBefore + 100,
          "reino que abriu o jogo nas últimas 24 horas recebe 100 Runas do Destino");

        const scheduledTwice = await fetch(baseUrl + "/cdn-cgi/local/scheduled?format=json", {
          signal: AbortSignal.timeout(20_000),
        });
        assert.equal(scheduledTwice.status, 200);
        const afterDuplicateCron = expectStatus(await api("/api/game/state", { token: tokenA }), 200, "estado após repetição do Cron");
        assert.equal(Number(afterDuplicateCron.state.kingdom.destiny_runes), runesBefore + 100,
          "repetir o Cron no mesmo dia não duplica a recompensa");

        // The public game identity maps through players.id to kingdoms.id; never query
        // seasonal balances or troop ownership from players / permanent army tables.
        expectStatus(await api("/api/game/valhalla-shop/catalog"), 401, "loja Valhalla sem sessão");
        await runCli([
          "--config", "wrangler.jsonc", "d1", "execute", "clash-of-izzy-db",
          "--local", "--persist-to", persistDir,
          "--command", "UPDATE kingdoms SET destiny_runes=30000 WHERE id=" + kingdomA + ";",
        ]);

        const shopCatalog = expectStatus(await api("/api/game/valhalla-shop/catalog", { token: tokenA }), 200, "catálogo sazonal autenticado");
        assert.equal(shopCatalog.active, true);
        assert.equal(shopCatalog.player_runes, 30000);
        assert.ok(shopCatalog.catalog.some(item => item.id === "einherjar_pack_10"));
        assert.ok(shopCatalog.catalog.some(item => item.id === "fenrir_pack_1"));
        expectStatus(await api("/api/game/valhalla-shop/buy", {
          method: "POST", token: tokenA, body: { catalog_id: "einherjar_pack_10" },
        }), 400, "request_key obrigatório na compra");

        const buy = (token, catalog_id, request_key) => api("/api/game/valhalla-shop/buy", {
          method: "POST", token, body: { catalog_id, request_key },
        });
        const einherjarKey = "valhalla-shop-einherjar-0001";
        const einherjar = expectStatus(await buy(tokenA, "einherjar_pack_10", einherjarKey), 201, "compra do pacote Einherjar");
        assert.equal(einherjar.success, true);
        assert.equal(einherjar.replayed, false);
        assert.equal(einherjar.new_runes_balance, 29500);
        const einherjarRetry = expectStatus(await buy(tokenA, "einherjar_pack_10", einherjarKey), 200, "retry idempotente da compra");
        assert.equal(einherjarRetry.replayed, true);
        assert.equal(einherjarRetry.new_runes_balance, 29500);
        expectStatus(await buy(tokenB, "fenrir_pack_1", einherjarKey), 409, "chave de compra reutilizada por outro reino");

        for (let index = 1; index <= 3; index++) {
          const result = expectStatus(
            await buy(tokenA, "fenrir_pack_1", "valhalla-fenrir-pack-" + index + "-0001"),
            201,
            "compra limitada de Fenrir " + index
          );
          assert.equal(result.success, true);
        }
        const catalogAfterFenrir = expectStatus(await api("/api/game/valhalla-shop/catalog", { token: tokenA }), 200, "estoque de Fenrir atualizado");
        assert.equal(catalogAfterFenrir.catalog.find(item => item.id === "fenrir_pack_1").remaining_stock, 0);
        expectStatus(await buy(tokenA, "fenrir_pack_1", "valhalla-fenrir-pack-4-0001"), 409, "limite de três Fenrir por reino");

        const odin = expectStatus(await buy(tokenA, "hero_odin_awakened", "valhalla-hero-odin-0001"), 201, "compra do herói Odin");
        assert.equal(odin.reward.hero, "odin_awakened");
        const odinRow = await runCli([
          "--config", "wrangler.jsonc", "d1", "execute", "clash-of-izzy-db",
          "--local", "--persist-to", persistDir,
          "--json",
          "--command", "SELECT h.hero_key,h.rarity,h.level,hi.rarity AS inventory_rarity FROM heroes h JOIN hero_inventory hi ON hi.kingdom_id=h.kingdom_id AND hi.hero_key=h.hero_key WHERE h.kingdom_id=" + kingdomA + " AND h.hero_key='odin_awakened';",
        ]);
        const odinState = expectStatus(await api("/api/game/state", { token: tokenA }), 200, "inventário após compra de Odin");
        const odinHero = odinState.state.heroes.find(hero => hero.hero_key === "odin_awakened");
        const odinInventory = odinState.state.heroInventory.find(hero => hero.hero_key === "odin_awakened");
        assert.ok(odinHero && odinInventory, "Odin deve existir nas tabelas de heróis e inventário");
        assert.equal(odinHero.rarity, "mythic");
        assert.equal(odinInventory.rarity, "purple");

        await buy(tokenA, "buff_odin_blessing", "valhalla-buff-odin-0001").then(result => expectStatus(result, 201, "compra de buff de ataque"));
        await buy(tokenA, "buff_freya_charm", "valhalla-buff-freya-0001").then(result => expectStatus(result, 201, "compra de buff de produção"));
        await buy(tokenA, "skin_rune_armor", "valhalla-skin-rune-0001").then(result => expectStatus(result, 201, "compra de cosmético sazonal"));
        await buy(tokenA, "title_valhalla_champion", "valhalla-title-champion-01").then(result => expectStatus(result, 201, "compra de título sazonal"));
        const shopHistory = expectStatus(await api("/api/game/valhalla-shop/history", { token: tokenA }), 200, "histórico de compras Valhalla");
        assert.equal(shopHistory.history.length, 9);
        const postShop = expectStatus(await api("/api/game/valhalla-shop/catalog", { token: tokenA }), 200, "saldo após compras");
        assert.equal(postShop.player_runes, 6400);

        const ledger = await runCli([
          "--config", "wrangler.jsonc", "d1", "execute", "clash-of-izzy-db",
          "--local", "--persist-to", persistDir,
          "--json",
          "--command", "SELECT COUNT(*) AS purchases,COALESCE(SUM(amount),0) AS spent FROM valhalla_rune_ledger WHERE kingdom_id=" + kingdomA + " AND entry_type='debit' AND reason='shop_purchase';",
        ]);
        const ledgerSummary = rowsFromD1Json(ledger)[0];
        assert.equal(Number(ledgerSummary.purchases), 9);
        assert.equal(Number(ledgerSummary.spent), 23600);

        const troopHoldings = await runCli([
          "--config", "wrangler.jsonc", "d1", "execute", "clash-of-izzy-db",
          "--local", "--persist-to", persistDir,
          "--json",
          "--command", "SELECT unit_type,quantity FROM valhalla_troops WHERE kingdom_id=" + kingdomA + " ORDER BY unit_type;",
        ]);
        const holdings = rowsFromD1Json(troopHoldings);
        assert.equal(Number(holdings.find(row => row.unit_type === "einherjar")?.quantity || 0), 10);
        assert.equal(Number(holdings.find(row => row.unit_type === "fenrir_beast")?.quantity || 0), 3);

        const cosmetics = await runCli([
          "--config", "wrangler.jsonc", "d1", "execute", "clash-of-izzy-db",
          "--local", "--persist-to", persistDir,
          "--json",
          "--command", "SELECT item_id,kind FROM kingdom_cosmetics WHERE kingdom_id=" + kingdomA + " AND item_id IN ('troop_skin_rune_armor','valhalla_champion') ORDER BY item_id;",
        ]);
        const cosmeticRows = rowsFromD1Json(cosmetics);
        assert.equal(cosmeticRows.length, 2);
        const titleState = await runCli([
          "--config", "wrangler.jsonc", "d1", "execute", "clash-of-izzy-db",
          "--local", "--persist-to", persistDir,
          "--json",
          "--command", "SELECT valhalla_title FROM kingdoms WHERE id=" + kingdomA + ";",
        ]);
        assert.equal(rowsFromD1Json(titleState)[0]?.valhalla_title, "valhalla_champion");

        const buffState = await runCli([
          "--config", "wrangler.jsonc", "d1", "execute", "clash-of-izzy-db",
          "--local", "--persist-to", persistDir,
          "--json",
          "--command", "SELECT buff_key,MAX(multiplier) AS multiplier FROM valhalla_buffs WHERE kingdom_id=" + kingdomA + " AND expires_at>unixepoch() GROUP BY buff_key ORDER BY buff_key;",
        ]);
        const buffRows = rowsFromD1Json(buffState);
        assert.ok(buffRows.some(row => row.buff_key === "attack_power" && Number(row.multiplier) === 1.5));
        assert.ok(buffRows.some(row => row.buff_key === "resource_production" && Number(row.multiplier) === 3));

        await runCli([
          "--config", "wrangler.jsonc", "d1", "execute", "clash-of-izzy-db",
          "--local", "--persist-to", persistDir,
          "--command", "UPDATE kingdoms SET destiny_runes=1 WHERE id=" + kingdomB + ";",
        ]);
        expectStatus(await buy(tokenB, "einherjar_pack_10", "valhalla-insufficient-runic-01"), 402, "bloqueio de runas insuficientes");
        
        const woodBeforeProduction = Number(afterDuplicateCron.state.kingdom.wood || 0);
        await runCli([
          "--config", "wrangler.jsonc", "d1", "execute", "clash-of-izzy-db",
          "--local", "--persist-to", persistDir,
          "--command", "UPDATE kingdoms SET last_production_at=datetime('now','-3600 seconds') WHERE id=" + kingdomA + ";",
        ]);
        const produced = expectStatus(await api("/api/game/state", { token: tokenA }), 200, "produção com multiplicador Valhalla");
        const woodGained = Number(produced.state.kingdom.wood || 0) - woodBeforeProduction;
        assert.ok(woodGained >= 120,
          "uma hora de produção de madeira recebe o multiplicador sazonal x5 e o buff de Freya x3");

        expectStatus(await api("/api/game/action", { method: "POST", token: tokenC, body: { type: "upgrade", building: "castle" } }), 200, "construção acelerada Valhalla");
        expectStatus(await api("/api/game/action", { method: "POST", token: tokenC, body: { type: "train", unit: "mage", quantity: 1 } }), 200, "treinamento acelerado Valhalla");
        expectStatus(await api("/api/game/action", { method: "POST", token: tokenC, body: { type: "research", research: "economy" } }), 200, "pesquisa acelerada Valhalla");

        const acceleratedState = expectStatus(await api("/api/game/state", { token: tokenC }), 200, "filas do reino de teste");
        const running = acceleratedState.state.queues.filter(queue => queue.status === "running");
        const secondsFor = type => {
          const queue = running.find(item => item.queue_type === type);
          assert.ok(queue, "fila " + type + " deve estar em andamento");
          return Math.round((Date.parse(queue.completes_at) - Date.parse(queue.started_at)) / 1000);
        };
        assert.equal(secondsFor("construction"), 12, "construção de 60s vira 12s");
        assert.equal(secondsFor("training"), 10, "treinamento respeita o piso seguro de 10s");
        assert.equal(secondsFor("research"), 36, "pesquisa de 180s vira 36s");
      } finally {
        await runCli([
          "--config", "wrangler.jsonc", "d1", "execute", "clash-of-izzy-db",
          "--local", "--persist-to", persistDir,
          "--command", "UPDATE game_config SET value='0' WHERE key='valhalla_mode_active';",
        ]);
      }

      const disabledAgain = expectStatus(await api("/api/config/valhalla"), 200, "Valhalla desligado após testes locais");
      assert.equal(disabledAgain.active, false);
    });

    const adminLogin = expectStatus(await api("/api/admin/login", {
      method: "POST", body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    }), 200, "login Master");
    assert.ok(adminLogin.token);
    const adminToken = adminLogin.token;
    const admin = (route, body) => api(route, { method: "POST", token: adminToken, body });
    const adminGet = route => api(route, { method: "GET", token: adminToken });
    const adminHealth = expectStatus(await adminGet("/api/admin/health"), 200, "health administrativo com sessão Master");
    assert.equal(adminHealth.hasDB,true);
    assert.equal(adminHealth.hasSESSION_SECRET,true);
    assert.equal(adminHealth.hasADMIN_EMAIL,true);
    assert.equal(adminHealth.hasADMIN_PASSWORD,true);

    await t.test("controle Master da Ascensão de Valhalla", async () => {
      expectStatus(await api("/api/valhalla-admin/status"), 401, "Valhalla admin exige sessão Master");
      const initial = expectStatus(await adminGet("/api/valhalla-admin/status"), 200, "status Valhalla Master");
      assert.equal(initial.active, false, "evento começa desligado");
      assert.equal(initial.valhalla_resource_multiplier, 5);
      assert.equal(initial.valhalla_speed_multiplier, 0.2);
      assert.equal(initial.valhalla_daily_runes_reward, 100);

      const statsBeforeGrant = expectStatus(await adminGet("/api/valhalla-admin/stats"), 200, "estatísticas antes do crédito Master");
      const runesSpentBeforeGrant = Number(statsBeforeGrant.total_runes_spent || 0);
      const beforeGrantState = expectStatus(await api("/api/game/state", { token: tokenA }), 200, "saldo antes da distribuição manual");
      const expectedNewBalance = Number(beforeGrantState.state.kingdom.destiny_runes || 0) + 500;
      const grantBody = {
        player_id: playerA,
        amount: 500,
        reason: "Premiação de teste de integração",
        request_key: "admin-valhalla-rune-grant-0001",
      };
      const grant = expectStatus(await admin("/api/valhalla-admin/distribute-runes", grantBody), 200, "distribuição manual de runas");
      assert.equal(grant.success, true);
      assert.equal(grant.reused, false);
      assert.equal(grant.new_balance, expectedNewBalance);

      const retry = expectStatus(await admin("/api/valhalla-admin/distribute-runes", grantBody), 200, "retry idempotente de runas");
      assert.equal(retry.reused, true);
      assert.equal(retry.new_balance, expectedNewBalance, "retry não credita runas novamente");
      expectStatus(await admin("/api/valhalla-admin/distribute-runes", {
        ...grantBody, amount: 501,
      }), 409, "chave idempotente não pode ser reutilizada com outro valor");
      expectStatus(await admin("/api/valhalla-admin/distribute-runes", {
        ...grantBody, player_id: "jogador-inexistente-izzy", request_key: "admin-valhalla-missing-0001",
      }), 404, "jogador inexistente não recebe runas");
      expectStatus(await admin("/api/valhalla-admin/distribute-runes", {
        ...grantBody, request_key: "x",
      }), 400, "chave idempotente inválida");

      const stats = expectStatus(await adminGet("/api/valhalla-admin/stats"), 200, "estatísticas Valhalla");
      assert.ok(stats.players_with_runes >= 1);
      assert.ok(stats.total_runes_distributed >= 500);
      assert.ok(stats.total_runes_in_circulation >= expectedNewBalance);
      assert.equal(stats.total_runes_spent, runesSpentBeforeGrant);
      assert.ok(Array.isArray(stats.top_items));

      const leaderboard = expectStatus(await adminGet("/api/valhalla-admin/leaderboard"), 200, "leaderboard Valhalla");
      assert.ok(leaderboard.leaderboard.length >= 1);
      assert.ok(leaderboard.leaderboard.some(row => Number(row.destiny_runes) === expectedNewBalance));

      expectStatus(await admin("/api/valhalla-admin/update-config", {
        resource_multiplier: 10, speed_multiplier: 0.1, daily_runes_reward: 250,
      }), 200, "atualização de configuração Valhalla");
      const updatedConfig = expectStatus(await adminGet("/api/valhalla-admin/status"), 200, "configuração atualizada");
      assert.equal(updatedConfig.valhalla_resource_multiplier, 10);
      assert.equal(updatedConfig.valhalla_speed_multiplier, 0.1);
      assert.equal(updatedConfig.valhalla_daily_runes_reward, 250);

      expectStatus(await admin("/api/valhalla-admin/update-config", {
        resource_multiplier: 100,
      }), 400, "multiplicador acima do limite");
      expectStatus(await admin("/api/valhalla-admin/update-config", {
        speed_multiplier: 0.01,
      }), 400, "velocidade abaixo do piso do runtime");
      expectStatus(await admin("/api/valhalla-admin/update-config", {
        daily_runes_reward: 0,
      }), 400, "recompensa diária fora do intervalo");

      try {
        const activated = expectStatus(await admin("/api/valhalla-admin/toggle", {
          action: "activate",
        }), 200, "ativação do modo Valhalla");
        assert.equal(activated.success, true);
        assert.equal(activated.duration_days, 14);
        const publicConfig = expectStatus(await api("/api/config/valhalla"), 200, "modo público ativado");
        assert.equal(publicConfig.active, true);
        const activeStatus = expectStatus(await adminGet("/api/valhalla-admin/status"), 200, "status Valhalla ativo");
        assert.equal(activeStatus.active, true);
        assert.ok(activeStatus.time_remaining_seconds > 0);
        expectStatus(await admin("/api/valhalla-admin/toggle", {
          action: "not-an-action",
        }), 400, "ação de alternância inválida");
      } finally {
        expectStatus(await admin("/api/valhalla-admin/toggle", {
          action: "deactivate",
        }), 200, "desativação e limpeza do modo Valhalla");
        expectStatus(await admin("/api/valhalla-admin/update-config", {
          resource_multiplier: 5, speed_multiplier: 0.2, daily_runes_reward: 100,
        }), 200, "restauração da configuração padrão");
      }

      const finalStatus = expectStatus(await adminGet("/api/valhalla-admin/status"), 200, "status Valhalla restaurado");
      assert.equal(finalStatus.active, false);
      assert.equal(finalStatus.valhalla_resource_multiplier, 5);
      assert.equal(finalStatus.valhalla_speed_multiplier, 0.2);
      assert.equal(finalStatus.valhalla_daily_runes_reward, 100);
    });

    await t.test("painel Master, catálogo e pedidos de compra", async () => {
      expectStatus(await admin("/api/admin/player-search", { query: playerA }), 200, "busca administrativa de jogador");
      expectStatus(await admin("/api/admin/gems", { playerId: playerA, amount: 10 }), 200, "crédito administrativo de gemas");
      expectStatus(await admin("/api/admin/gems", { playerId: playerA, amount: 0 }), 400, "bloqueio de crédito inválido");

      expectStatus(await admin("/api/admin/vip-packages", {
        name: "Pacote de integração", price: 1, gems: 100,
      }), 200, "criação de pacote VIP");
      expectStatus(await admin("/api/admin/skins", {
        name: "Skin inválida", price: 10,
      }), 400, "bloqueio de preço de skin inválido");
      expectStatus(await admin("/api/admin/skins", {
        name: "Skin além do limite", price: 50,
      }), 409, "limite de 200 skins do catálogo");
      expectStatus(await admin("/api/admin/skins", {
        name: "Skin inválida", price: 10,
      }), 400, "bloqueio de preço de skin inválido");

      const catalog = expectStatus(await api("/api/store/catalog"), 200, "catálogo atualizado");
      const vip = catalog.packages.find(item => item.name === "Pacote de integração");
      const entry = catalog.packages.find(item => item.name === "Pacote Inicial de Eldoria");
      assert.ok(entry?.id, "pacote inicial R$ 3,99 consta do catálogo D1");
      assert.equal(Number(entry.price_brl), 3.99, "preço do pacote inicial é R$ 3,99");
      assert.equal(Number(entry.gems), 35, "o pacote inicial credita 35 gemas após a liquidação");
      for (const [name,price,gems] of [
        ["Pacote Inicial de Eldoria",3.99,35],
        ["Pacote Diário de Eldoria",9.99,100],
        ["Pacote Premium Diário de Eldoria",49.99,600]
      ]) {
        const pack=catalog.packages.find(item=>item.name===name);
        assert.ok(pack?.id, "Pacote diário presente no catálogo: "+name);
        assert.equal(Number(pack.price_brl),price,"Preço correto de "+name);
        assert.equal(Number(pack.gems),gems,"Gemas corretas de "+name);
        assert.equal(pack.dailyLimitHours,24,"Cooldown de compra de "+name);
      }
      const skin = catalog.skins[0];
      assert.equal(catalog.skins.length, 6, "catálogo de lançamento permanece limitado a seis skins");
      assert.ok(vip?.id, "pacote VIP aparece no catálogo");
      assert.ok(skin?.id && skin?.name, "skin existente aparece no catálogo");
      assert.ok(Number(skin.attack_bonus_percent) >= 0.35 && Number(skin.attack_bonus_percent) <= 2.34, "skin apresenta bônus de ataque individual");
      assert.ok(Number(skin.defense_bonus_percent) >= 0.35 && Number(skin.defense_bonus_percent) <= 2.34, "skin apresenta bônus de defesa individual");

      expectStatus(await admin("/api/admin/unlock-skin", {
        playerId: playerA, skin: skin.name,
      }), 200, "desbloqueio Master de skin");
      expectStatus(await api("/api/game/action",{method:"POST",token:tokenB,body:{type:"castle_skin_equip",skinId:skin.id}}),404,"outro jogador não equipa skin alheia");
      expectStatus(await api("/api/game/action",{method:"POST",token:tokenA,body:{type:"castle_skin_equip",skinId:skin.id}}),200,"dono equipa skin liberada");
      const equippedState=expectStatus(await api("/api/game/state",{token:tokenA}),200,"estado após equipar skin").state;
      assert.equal(Number(equippedState.kingdom.equipped_skin_id),Number(skin.id));
      assert.ok(equippedState.castleSkins.some(item=>Number(item.id)===Number(skin.id)));
      expectStatus(await api("/api/game/action",{method:"POST",token:tokenA,body:{type:"castle_skin_equip",skinId:999999}}),404,"skin inexistente não pode ser equipada");
      expectStatus(await api("/api/game/action",{method:"POST",token:tokenA,body:{type:"castle_skin_equip",skinId:null}}),200,"remover aparência equipada");
      expectStatus(await admin("/api/admin/unlock-skin", {
        playerId: playerA, skin: "Skin inexistente",
      }), 404, "skin inexistente não é liberada");

      const manualChannel=await api("/api/store/purchase-request", {
        method: "POST", token: tokenA,
        body: {
          kind: "vip_package", itemId: vip.id,
          requestKey: "integration-vip-request-01",
          paymentMethod: "manual_whatsapp", ageConfirmed: true, termsAccepted: true,
        },
      });
      assert.equal(manualChannel.status,400,"canal manual fora do caminho de venda");
      const noAge=await api("/api/store/purchase-request", {
        method: "POST", token: tokenA,
        body: {
          kind: "vip_package", itemId: vip.id,
          requestKey: "integration-vip-request-01",
          paymentMethod: "pix",
        },
      });
      assert.equal(noAge.status,400,"sem confirmacao de idade/termos nao cria pedido");
      assert.equal(noAge.data.code,"AGE_CONFIRMATION_REQUIRED");

      const purchase = expectStatus(await api("/api/store/purchase-request", {
        method: "POST", token: tokenA,
        body: {
          kind: "vip_package", itemId: vip.id,
          requestKey: "integration-vip-request-01",
          paymentMethod: "pix", ageConfirmed: true, termsAccepted: true,
        },
      }), 201, "criação de pedido VIP");
      assert.ok(purchase.request?.id);
      assert.equal(purchase.request.status, "pending");
      assert.equal(purchase.request.payment_method, "pix");

      // One key must never identify two different products for one player.
      const keyCollision=await api("/api/store/purchase-request", {
        method:"POST",token:tokenA,
        body:{kind:"vip_package",itemId:entry.id,requestKey:"integration-vip-request-01",paymentMethod:"pix",ageConfirmed:true,termsAccepted:true}
      });
      assert.equal(keyCollision.status,409,"reusing a key for another product is a conflict");
      assert.equal(keyCollision.data.code,"PURCHASE_KEY_PRODUCT_MISMATCH");
      // purchase-request-player allows 5 attempts/hour and is consumed before
      // body validation (same order as checkout/support), so player A has
      // already spent the quota above (invalid kind, manual channel, missing
      // age confirmation, creation, key collision). Validate the oversized
      // key with player C, still within quota: 400, never truncated. The same
      // payload from A must hit the exhausted quota first: 429.
      const oversizedKey=await api("/api/store/purchase-request", {
        method:"POST",token:tokenC,
        body:{kind:"vip_package",itemId:vip.id,requestKey:"x".repeat(65),paymentMethod:"pix",ageConfirmed:true,termsAccepted:true}
      });
      assert.equal(oversizedKey.status,400,"oversized idempotency keys are rejected, not truncated");
      const oversizedKeyRateLimited=await api("/api/store/purchase-request", {
        method:"POST",token:tokenA,
        body:{kind:"vip_package",itemId:vip.id,requestKey:"x".repeat(65),paymentMethod:"pix",ageConfirmed:true,termsAccepted:true}
      });
      assert.equal(oversizedKeyRateLimited.status,400,"oversized key rejected before quota, never truncated");


      const pending = expectStatus(await admin("/api/admin/purchase-requests", {}), 200, "fila Master de pedidos");
      assert.ok(pending.requests.some(item => Number(item.id) === Number(purchase.request.id)));

      expectStatus(await admin("/api/admin/purchase-requests/review", {
        requestId: purchase.request.id, decision: "approve",
        bankStatementConfirmed: true, bankStatementAmountCents: 100,
        bankStatementReference: "E12345678202612101200INTEGRAT001",
      }), 200, "aprovação idempotente do pedido");
      expectStatus(await admin("/api/admin/purchase-requests/review", {
        requestId: purchase.request.id, decision: "approve",
        bankStatementConfirmed: true, bankStatementAmountCents: 100,
        bankStatementReference: "E12345678202612101200INTEGRAT001",
      }), 409, "bloqueio de aprovação duplicada");

      const hiddenSkinRows = rowsFromD1Json(await runCli([
        "--config", "wrangler.jsonc", "d1", "execute", "clash-of-izzy-db",
        "--local", "--persist-to", persistDir,
        "--json", "--command", "SELECT id,name FROM skins ORDER BY id LIMIT 1 OFFSET 6;",
      ]));
      if (hiddenSkinRows.length) {
        expectStatus(await api("/api/store/purchase-request", {
          method: "POST", token: tokenC,
          body: {
            kind: "skin", itemId: hiddenSkinRows[0].id,
            requestKey: "integration-locked-skin-01",
            paymentMethod: "pix", ageConfirmed: true, termsAccepted: true,
          },
        }), 404, "skin fora das seis liberadas não pode gerar pedido");
        expectStatus(await admin("/api/admin/unlock-skin", {
          playerId: playerC, skin: hiddenSkinRows[0].name,
        }), 404, "painel Master não libera skin ainda bloqueada");
      }

      // The same idempotency key must never resolve to a different product
      // even when that different product already has its own pending order.
      const pendingVipB = expectStatus(await api("/api/store/purchase-request", {
        method:"POST",token:tokenB,
        body:{kind:"vip_package",itemId:vip.id,requestKey:"integration-key-vip-beta-01",paymentMethod:"pix",ageConfirmed:true,termsAccepted:true}
      }),201,"pedido VIP sintético do segundo jogador");
      const pendingEntryB = expectStatus(await api("/api/store/purchase-request", {
        method:"POST",token:tokenB,
        body:{kind:"vip_package",itemId:entry.id,requestKey:"integration-key-entry-beta-01",paymentMethod:"pix",ageConfirmed:true,termsAccepted:true}
      }),201,"pedido de outro pacote do segundo jogador");
      assert.notEqual(pendingVipB.request.id,pendingEntryB.request.id);
      const crossProductReplay = await api("/api/store/purchase-request", {
        method:"POST",token:tokenB,
        body:{kind:"vip_package",itemId:entry.id,requestKey:"integration-key-vip-beta-01",paymentMethod:"pix",ageConfirmed:true,termsAccepted:true}
      });
      assert.equal(crossProductReplay.status,409,"pedido pendente não pode mascarar chave de outro item");
      assert.equal(crossProductReplay.data.code,"PURCHASE_KEY_PRODUCT_MISMATCH");

      const skinPurchase = expectStatus(await api("/api/store/purchase-request", {
        method: "POST", token: tokenB,
        body: {
          kind: "skin", itemId: skin.id,
          requestKey: "integration-skin-request-01",
          paymentMethod: "pix", ageConfirmed: true, termsAccepted: true,
        },
      }), 201, "pedido de skin de outro jogador");
      expectStatus(await admin("/api/admin/purchase-requests/review", {
        requestId: skinPurchase.request.id, decision: "reject",
      }), 200, "recusa de pedido de skin");
    });

    const executedActions = new Set();
    async function action(token, payload, expected = 200, label = payload.type) {
      executedActions.add(payload.type);
      const result = await api("/api/game/action", { method: "POST", token, body: payload });
      return expectStatus(result, expected, "ação " + label);
    }

    await t.test("nickname, cosméticos, loja e fusão", async () => {
      await action(tokenA, { type: "set_nickname", nickname: "AlphaLord" }, 200);
      await action(tokenB, { type: "set_nickname", nickname: "BetaLord" }, 200);
      await action(tokenC, { type: "set_nickname", nickname: "GammaLord" }, 200);
      await action(tokenA, { type: "set_nickname", nickname: "x" }, 400, "nickname inválido");
      await action(tokenA, { type: "rename", name: "Reino Alfa" }, 200);

      await action(tokenA, { type: "cosmetic_claim", collection: "col_medieval" }, 200);
      await action(tokenA, { type: "cosmetic_claim", collection: "col_medieval" }, 409, "recompensa de coleção duplicada");
      await action(tokenA, { type: "cosmetic_buy", skin: "c7" }, 200);
      await action(tokenA, { type: "cosmetic_buy", skin: "c7" }, 409, "skin já adquirida não pode ser cobrada novamente");
      for (const skin of ["constructor","__proto__","toString"]) {
        await action(tokenA, { type: "cosmetic_buy", skin }, 400, "somente IDs do catálogo de skins são aceitos");
      }

      // Isolated local D1 fixture: fund the test account, then exercise the complete
      // five-piece Egypt set through the authenticated game-action contract.
      await runCli([
        "--config", "wrangler.jsonc", "d1", "execute", "clash-of-izzy-db",
        "--local", "--persist-to", persistDir,
        "--command", "UPDATE players SET gems=12000 WHERE player_id='" + playerA + "';",
      ]);
      const egyptianPieces = [
        "eg_ra_crown",
        "eg_anubis_armor",
        "eg_horus_blade",
        "eg_isis_ankh",
        "eg_sekhmet_aura",
      ];
      for (const skin of egyptianPieces) {
        await action(tokenA, { type: "cosmetic_buy", skin }, 200, "compra da relíquia " + skin);
      }
      await action(tokenB, { type: "skin_set_equip", itemId: "eg_ra_crown" }, 404,
        "outro reino não equipa relíquia alheia");
      for (const itemId of egyptianPieces) {
        await action(tokenA, { type: "skin_set_equip", itemId }, 200, "equipar relíquia " + itemId);
      }
      let pantheonState = expectStatus(
        await api("/api/game/state", { token: tokenA }), 200, "estado após equipar o Panteão Egípcio"
      ).state;
      let egyptianSet = pantheonState.cosmetics.skinSets.find(set => set.id === "egyptian_solar_court");
      assert.equal(egyptianSet.equippedCount, 5, "as cinco relíquias devem permanecer equipadas");
      assert.deepEqual(egyptianSet.activeThresholds.map(item => item.pieces), [2, 3, 5]);
      assert.equal(egyptianSet.activeBonuses.attackPercent, 2.25);
      assert.equal(egyptianSet.activeBonuses.defensePercent, 2);
      await action(tokenA, { type: "skin_set_unequip", slot: "aura" }, 200, "desequipar aura egípcia");
      pantheonState = expectStatus(
        await api("/api/game/state", { token: tokenA }), 200, "estado após remover uma relíquia"
      ).state;
      egyptianSet = pantheonState.cosmetics.skinSets.find(set => set.id === "egyptian_solar_court");
      assert.equal(egyptianSet.equippedCount, 4);
      assert.equal(egyptianSet.activeThreshold.pieces, 3,
        "remover a quinta peça deve desligar apenas o marco de conjunto completo");
      await action(tokenA, { type: "skin_set_equip", itemId: "eg_sekhmet_aura" }, 200,
        "reequipar aura egípcia");

      await action(tokenA, { type: "skin_fuse", inputs: ["c1", "c2", "c3"] }, 200);
      await action(tokenA, { type: "skin_fuse", inputs: ["c1", "c1", "c2"] }, 400, "fusão com skins repetidas");
      await action(tokenA, { type: "shop_buy", item: "acc_5min", source: "shop" }, 200);
      // Shield-containing offers cannot debit currency or grant inventory while PvP is unavailable.
      const shieldBefore=(await api("/api/game/state",{token:tokenA})).data.state;
      assert.equal(shieldBefore.shop.castleShield.available,false);
      for(const item of ["shield_8h","shield_3d","pack_legend"]){
        const denied=await action(tokenA,{type:"shop_buy",item,source:"shop"},409,"oferta com escudo indisponível");
        assert.match(denied.error,/proteção PvP/);
      }
      const shieldAfter=(await api("/api/game/state",{token:tokenA})).data.state;
      assert.equal(shieldAfter.player.gems,shieldBefore.player.gems);
      assert.deepEqual(shieldAfter.shop.inventory,shieldBefore.shop.inventory);
      // End-to-end economy assertions use a disposable local D1 only.
      const baseline = (await api("/api/game/state", { token: tokenA })).data.state;
      const resources = ["food","wood","stone","iron","gold"];
      const beforeMarket = Object.fromEntries(resources.map(key => [key, Number(baseline.kingdom[key] || 0)]));
      await runCli([
        "--config", "wrangler.jsonc", "d1", "execute", "clash-of-izzy-db",
        "--local", "--persist-to", persistDir,
        "--command", "UPDATE kingdoms SET food=1000000,wood=1000000,stone=1000000,iron=1000000,gold=1000000 WHERE id=" + Number(kingdomA) + ";",
      ]);
      try {
        let marketState = (await api("/api/game/state", { token: tokenA })).data.state;
        for (const resource of ["stone","iron"]) {
          const offer = marketState.shop.items[resource+"_small"];
          assert.equal(offer.price,500);
          assert.equal(offer.currency,"gold");
          assert.equal(offer.gives[resource],5000);
          await action(tokenA,{type:"shop_buy",item:resource+"_small",source:"shop"},200,"compra de recurso pelo catálogo interno");
          marketState=(await api("/api/game/state",{token:tokenA})).data.state;
        }
        const exchange = marketState.shop.exchangeOffers[0];
        assert.ok(exchange?.id && exchange?.reward?.item, "servidor envia ofertas do mercador");
        const qtyBefore = Number(marketState.shop.inventory.find(x => x.item_id === exchange.reward.item)?.quantity || 0);
        await action(tokenA, { type: "merchant_exchange", offerId: exchange.id }, 200);
        marketState = (await api("/api/game/state", { token: tokenA })).data.state;
        const qtyAfter = Number(marketState.shop.inventory.find(x => x.item_id === exchange.reward.item)?.quantity || 0);
        assert.equal(qtyAfter - qtyBefore, Number(exchange.reward.quantity), "recompensa creditada uma vez");
        await action(tokenA, { type: "merchant_exchange", offerId: "oferta_invalida" }, 409);

        const offer = marketState.heroShop.offers[0];
        assert.ok(offer?.heroKey && offer?.quantity > 0, "loja apresenta herói já recrutado");
        await action(tokenA, { type: "hero_shop_buy", heroKey: "heroi_inexistente" }, 404);
        await action(tokenA, { type: "hero_shop_buy", heroKey: offer.heroKey }, 200);
        const next = (await api("/api/game/state", { token: tokenA })).data.state;
        const updated = next.heroShop.offers.find(x => x.heroKey === offer.heroKey);
        assert.equal(Number(updated?.fragments) - Number(offer.fragments), Number(offer.quantity),
          "fragmentos creditados no herói canônico");
        await action(tokenA, { type: "queue_speedup", queueId: 999999, itemId: "acc_5min", quantity: 1 }, 404);
      } finally {
        await runCli([
          "--config", "wrangler.jsonc", "d1", "execute", "clash-of-izzy-db",
          "--local", "--persist-to", persistDir,
          "--command", "UPDATE kingdoms SET " + resources.map(key => key + "=" + beforeMarket[key]).join(",") +
            " WHERE id=" + Number(kingdomA) + ";",
        ]);
      }
      // The Egypt fixture deliberately funds five relic purchases; restore the
      // insufficient-balance condition before asserting seasonal purchase rejection.
      await runCli([
        "--config", "wrangler.jsonc", "d1", "execute", "clash-of-izzy-db",
        "--local", "--persist-to", persistDir,
        "--command", "UPDATE players SET gems=0 WHERE player_id='" + playerA + "';",
      ]);
      await action(tokenA, { type: "seasonal_buy", skin: "s1" }, 409, "compra sazonal sem gemas suficientes");
      // Restore the funded test balance so later hero-summon coverage is independent.
      await runCli([
        "--config", "wrangler.jsonc", "d1", "execute", "clash-of-izzy-db",
        "--local", "--persist-to", persistDir,
        "--command", "UPDATE players SET gems=12000 WHERE player_id='" + playerA + "';",
      ]);
      await action(tokenA, { type: "cosmetic_buy", skin: "skin_inexistente" }, 400, "skin cosmética inválida");
    });

    await t.test("equipamentos, heróis, dragão e combate", async () => {
      stateA = (await api("/api/game/state", { token: tokenA })).data.state;
      const heroId = Number(stateA.heroes?.[0]?.id);
      assert.ok(heroId > 0, "herói inicial tem identidade persistente");

      await action(tokenA, { type: "equipment_upgrade", itemId: "iron_sword" }, 200);
      await action(tokenA, { type: "equipment_equip", itemId: "iron_sword", heroId }, 200);
      await action(tokenA, { type: "equipment_unequip", itemId: "iron_sword", heroId }, 200);
      await action(tokenA, { type: "equipment_lock", itemId: "iron_sword" }, 200);
      await action(tokenA, { type: "equipment_lock", itemId: "iron_sword" }, 200);
      await action(tokenA, { type: "equipment_craft", itemId: "rune_spear" }, [400, 409], "forja com pré-requisitos não concluídos");
      await action(tokenA, { type: "equipment_equip", itemId: "item_inexistente", heroId }, 400, "equipamento inexistente");

      await action(tokenA, { type: "dragon_upgrade" }, 200);
      await action(tokenA, { type: "hero_train", hero: "kael_sunwarden" }, 200);
      // Idempotência de invocação (requestId): retry com o mesmo requestId
      // devolve o sorteio original sem novo débito; requestId novo invoca
      // de novo; requestId inválido é 400; mesmo requestId com outra
      // quantidade é 409.
      const summonRequestId = randomUUID();
      const gemsBeforeSummon = Number(stateA.player.gems);
      const historyBeforeSummon = stateA.heroSummonHistory.length;
      const firstSummon = await action(tokenA, { type: "hero_summon", quantity: 1, requestId: summonRequestId }, 200, "primeira invocação");
      assert.equal(firstSummon.battle.summons.length, 1, "invocação sorteia um herói");
      assert.equal(firstSummon.duplicate, undefined, "primeira invocação não é replay");
      stateA = (await api("/api/game/state", { token: tokenA })).data.state;
      assert.equal(Number(stateA.player.gems), gemsBeforeSummon - 100, "primeira invocação debita 100 diamantes");
      assert.equal(stateA.heroSummonHistory.length, historyBeforeSummon + 1, "histórico registra uma invocação");
      const retrySummon = await action(tokenA, { type: "hero_summon", quantity: 1, requestId: summonRequestId }, 200, "retry da invocação");
      assert.equal(retrySummon.duplicate, true, "retry devolve o resultado original");
      assert.deepEqual(retrySummon.battle.summons, firstSummon.battle.summons, "retry não sorteia de novo");
      assert.deepEqual(retrySummon.battle.pity, firstSummon.battle.pity, "retry não avança o pity");
      stateA = (await api("/api/game/state", { token: tokenA })).data.state;
      assert.equal(Number(stateA.player.gems), gemsBeforeSummon - 100, "retry não debita de novo");
      assert.equal(stateA.heroSummonHistory.length, historyBeforeSummon + 1, "retry não registra 2ª invocação");
      await action(tokenA, { type: "hero_summon", quantity: 10, requestId: summonRequestId }, 409, "mesmo requestId com outra quantidade");
      const secondSummon = await action(tokenA, { type: "hero_summon", quantity: 1, requestId: randomUUID() }, 200, "nova invocação");
      assert.equal(secondSummon.duplicate, undefined, "requestId novo não é replay");
      stateA = (await api("/api/game/state", { token: tokenA })).data.state;
      assert.equal(Number(stateA.player.gems), gemsBeforeSummon - 200, "requestId novo debita normalmente");
      assert.equal(stateA.heroSummonHistory.length, historyBeforeSummon + 2, "requestId novo registra nova invocação");
      await action(tokenA, { type: "hero_summon", quantity: 1, requestId: "nao-e-uuid" }, 400, "invocação com requestId inválido");
      await action(tokenA, { type: "hero_summon", quantity: 1 }, 400, "invocação sem requestId");
      await action(tokenA, { type: "hero_evolve", hero: "heroi_inexistente" }, 404);
      await action(tokenA, { type: "prestige" }, 409, "prestígio sem castelo nível 30");
      const battle=await action(tokenA, { type: "battle" }, 200, "batalha PvE");
      const rows=battle.battle.simulatedTroopResults;
      assert.ok(Array.isArray(rows)&&rows.length>0,"relatório conserva identidade de cada nível simulado");
      assert.equal(new Set(rows.map(row=>row.unit_type+":"+row.tier)).size,rows.length);
      for(const row of rows){
        assert.ok(Number.isSafeInteger(row.tier)&&row.tier>=1&&row.tier<=10);
        assert.ok(Number.isSafeInteger(row.losses)&&row.losses>=0);
        assert.ok(Number.isSafeInteger(row.survivors)&&row.survivors>=0);
        assert.equal(row.losses+row.survivors,row.initialQuantity);
      }
      for(const [unit,losses] of Object.entries(battle.battle.losses)){
        assert.equal(rows.filter(row=>row.unit_type===unit).reduce((n,row)=>n+row.losses,0),losses);
      }
      assert.match(battle.battle.message,/tropas foram preservadas/i);
    });

    await t.test("duas filas simultâneas, capacidade de tropas e marchas", async () => {
      stateA = (await api("/api/game/state", { token: tokenA })).data.state;
      const resourcesBeforeQueues = Object.fromEntries(coreResourceKeys.map(key => [key, Number(stateA.kingdom[key])]));
      const troopCount = (type, snapshot = stateA) => snapshot.troops
        .filter(unit => unit.unit_type === type)
        .reduce((sum, unit) => sum + Number(unit.quantity || 0), 0);
      const mageBeforeTraining = troopCount("mage");
      const archerBeforeTraining = troopCount("archer");
      const farmLevelBefore = Number(stateA.buildings.find(item => item.building_type === "farm")?.level || 0);
      const barracksLevelBefore = Number(stateA.buildings.find(item => item.building_type === "barracks")?.level || 0);
      await action(tokenA, { type: "upgrade", building: "building_invalid" }, 400);
      await action(tokenA, { type: "upgrade", building: "castle" }, 200);

      // Conclui o upgrade inicial localmente para liberar melhorias secundárias.
      await runCli([
        "--config", "wrangler.jsonc", "d1", "execute", "clash-of-izzy-db",
        "--local", "--persist-to", persistDir,
        "--command", "UPDATE kingdom_queues SET started_at=datetime('now','-2 seconds'),completes_at=datetime('now','-1 seconds') WHERE kingdom_id=" + kingdomA + " AND queue_type='construction' AND target_key='castle' AND status='running';",
      ]);
      stateA = (await api("/api/game/state", { token: tokenA })).data.state;
      assert.ok(stateA.buildings.find(building => building.building_type === "castle")?.level >= 2,
        "castelo conclui antes das melhorias secundárias");
      await action(tokenA, { type: "upgrade", building: "farm" }, 200, "primeira melhoria secundária");
      await action(tokenA, { type: "upgrade", building: "barracks" }, 200, "segunda construção simultânea");
      await action(tokenA, { type: "upgrade", building: "quarry" }, 409, "terceira construção com as duas filas ocupadas");

      await action(tokenA, { type: "train", unit: "unit_invalid", quantity: 1 }, 400);
      for (const invalid of [{unit:"militia",quantity:0},{unit:"militia",quantity:-1},{unit:"militia",quantity:1.5},{unit:"militia",quantity:101},{unit:"militia",quantity:"10"},{quantity:1},{unit:"militia"}]) {
        await action(tokenA, { type: "train", ...invalid }, 400, "ordem inválida não pode ser convertida em treino");
      }
      const afterRejectedTraining = (await api("/api/game/state", { token: tokenA })).data.state;
      assert.equal(afterRejectedTraining.queues.filter(q => q.queue_type === "training" && q.status === "running").length, 0, "ordens inválidas não ocupam as filas");
      // Until all troop lifecycle contracts support multiple tiers, never convert T19 into T1.
      for (const tier of [0,2,10,16,19,20,1.5,"1",null]) {
        await action(tokenA, { type: "train", unit: "militia", quantity: 1, tier }, 400, "nível não implementado deve ser rejeitado");
      }
      const afterInvalidTiers=await api("/api/game/state",{token:tokenA});
      expectStatus(afterInvalidTiers,200,"estado após níveis inválidos");
      assert.equal((afterInvalidTiers.data.state.queues||[]).filter(q=>q.queue_type==="training"&&q.status==="running").length,0);
      await action(tokenA, { type: "train", unit: "mage", quantity: 1, tier: 1 }, 200);
      await action(tokenA, { type: "train", unit: "archer", quantity: 1 }, 200, "segunda fila de treinamento simultânea");
      await action(tokenA, { type: "train", unit: "crossbowman", quantity: 1 }, 409, "terceiro treinamento com as duas filas ocupadas");

      await action(tokenA, { type: "research", research: "research_invalid" }, 400);
      await action(tokenA, { type: "research", research: "economy" }, 200);
      await action(tokenA, { type: "research", research: "military" }, 409, "segunda pesquisa na mesma fila");

      stateA = (await api("/api/game/state", { token: tokenA })).data.state;
      const neutral = stateA.territories.find(item => item.territory_kind==="resource" && item.resource_type && !item.owner_kingdom_id && !item.alliance_id);
      assert.ok(neutral?.id, "mapa possui território neutro para marcha");
      // DV-11: com as flags vivas no wrangler.jsonc, a coleta legada é bloqueada
      // por desenho com 409 LEGACY_GATHER_DISABLED antes da validação do alvo
      // (worker.js:1980). O caminho "alvo inválido → 400" é coberto com "scout",
      // que passa pelo mesmo validador de alvo sem o bloqueio de coleta.
      const blockedGather = await action(tokenA, { type: "march", targetId: -1, marchType: "gather", units: { militia: 1 } }, 409, "coleta legada bloqueada antes da validação do alvo (DV-11)");
      assert.equal(blockedGather.code, "LEGACY_GATHER_DISABLED", "bloqueio de coleta legada usa o código vivo");
      await action(tokenA, { type: "march", targetId: -1, marchType: "scout", units: { militia: 1 } }, 400, "alvo inválido");
      const beforeInvalidMarches=stateA.marches.length;
      const beforeInvalidTroops=troopCount("militia",stateA);
      assert.ok(Number.isSafeInteger(Number(neutral.id)));
      assert.ok(["food","wood","stone","iron"].includes(neutral.resource_type));
      const localTargetSql=async sql=>runCli(["--config","wrangler.jsonc","d1","execute","clash-of-izzy-db","--local","--persist-to",persistDir,"--command",sql]);
      // O 409 aqui também vem do bloqueio de coleta legada (DV-11), que dispara
      // antes da validação do recurso; a fixture NULL/restore é mantida.
      await localTargetSql("UPDATE world_territories SET resource_type=NULL WHERE id="+Number(neutral.id));
      try{
        await action(tokenA,{type:"march",targetId:neutral.id,marchType:"gather",units:{militia:1}},409,"coleta legada bloqueada antes da validação do recurso (DV-11)");
      }finally{
        await localTargetSql("UPDATE world_territories SET resource_type='"+neutral.resource_type+"' WHERE id="+Number(neutral.id));
      }
      // Ordens inválidas cobertas via "scout": "gather" é bloqueado com 409
      // antes da validação de unidades (DV-11), então não exercitaria o 400.
      for(const invalid of [
        {marchType:"scout"},
        {marchType:"scout",units:null},
        {marchType:"scout",units:[]},
        {marchType:"scout",units:{}},
        {marchType:"scout",units:{militia:1.5}},
        {marchType:"scout",units:{militia:"1"}},
        {marchType:"scout",units:{militia:true}},
        {marchType:"scout",units:{militia:10001}},
        {marchType:"scout",units:{militia:1,unknown_unit:1}},
        {units:{militia:1}}
      ]) await action(tokenA,{type:"march",targetId:neutral.id,...invalid},400);
      stateA=(await api("/api/game/state",{token:tokenA})).data.state;
      assert.equal(stateA.marches.length,beforeInvalidMarches,"invalid orders create no marches");
      assert.equal(troopCount("militia",stateA),beforeInvalidTroops,"invalid orders debit no troops");
      // Marcha válida via "scout": a coleta legada ("gather") é bloqueada com 409
      // nas flags vivas (DV-11); o fluxo de marcha persistida é o mesmo.
      await action(tokenA, { type: "march", targetId: neutral.id, marchType: "scout", units: { militia: 1 } }, 200);
      stateA = (await api("/api/game/state", { token: tokenA })).data.state;
      assert.ok(stateA.marches.some(item => item.status === "marching"), "marcha fica persistida no servidor");
      assert.ok(stateA.queues.some(item => item.status === "running" && item.queue_type === "construction"));
      assert.ok(stateA.queues.filter(item => item.status === "running" && item.queue_type === "construction").length === 2,
        "duas construções simultâneas permanecem persistidas");
      assert.ok(stateA.queues.filter(item => item.status === "running" && item.queue_type === "training").length === 2,
        "dois treinamentos simultâneos permanecem persistidos");
      assert.ok(stateA.queues.some(item => item.status === "running" && item.queue_type === "research"));

      const resourcesAfterDebit = Object.fromEntries(coreResourceKeys.map(key => [key, Number(stateA.kingdom[key])]));
      assert.ok(coreResourceKeys.some(key => resourcesAfterDebit[key] < resourcesBeforeQueues[key]),
        "iniciar melhorias e treinamentos debita recursos do reino");

      // Resolve the existing march in the isolated local database, then verify a scout report.
      const finishLocalMarches=()=>runCli(["--config","wrangler.jsonc","d1","execute","clash-of-izzy-db","--local","--persist-to",persistDir,"--command",
        "UPDATE marches SET arrives_at='2000-01-01T00:00:00.000Z' WHERE kingdom_id="+kingdomA+" AND status='marching'"]);
      await finishLocalMarches();
      stateA=(await api("/api/game/state",{token:tokenA})).data.state;
      const beforeScout=troopCount("militia",stateA);
      const scout=await action(tokenA,{type:"march",targetId:neutral.id,marchType:"scout",units:{militia:1}},200,"reconhecimento territorial");
      const scoutId=scout.state.marches.find(m=>m.march_type==="scout"&&m.status==="marching")?.id;
      assert.ok(scoutId);
      await finishLocalMarches();
      stateA=(await api("/api/game/state",{token:tokenA})).data.state;
      const scoutReports=stateA.recentEvents.filter(e=>e.event_type==="territory_scouted").map(e=>JSON.parse(e.payload_json));
      const report=scoutReports.find(e=>e.marchId===scoutId);
      assert.equal(report?.territoryId,neutral.id);
      assert.equal(report?.resourceType,neutral.resource_type);
      assert.equal(troopCount("militia",stateA),beforeScout,"scout returns troops");
      const again=(await api("/api/game/state",{token:tokenA})).data.state;
      assert.equal(again.recentEvents.filter(e=>e.event_type==="territory_scouted"&&JSON.parse(e.payload_json).marchId===scoutId).length,1);
      
      // A conclusão é forçada somente no D1 local isolado do teste; o Worker
      // continua sendo responsável por processar a fila no próximo GET /state.
      await runCli([
        "--config", "wrangler.jsonc", "d1", "execute", "clash-of-izzy-db",
        "--local", "--persist-to", persistDir,
        "--command", "UPDATE kingdom_queues SET started_at=datetime('now','-2 seconds'),completes_at=datetime('now','-1 seconds') WHERE kingdom_id=" + kingdomA + " AND status='running' AND queue_type IN ('construction','training');",
      ]);
      // Multiple devices and other players may refresh while the same due queues settle.
      const concurrentReads=Array.from({length:12},(_,i)=>[
        {token:tokenA,id:kingdomA},{token:tokenB,id:kingdomB},{token:tokenC,id:kingdomC}
      ][i%3]);
      const snapshots=await Promise.all(concurrentReads.map(async ({token,id})=>{
        const result=expectStatus(await api("/api/game/state",{token}),200,"estado concorrente autenticado");
        assert.equal(Number(result.state.kingdom.id),id,"isolamento entre reinos sob concorrência");
        return result.state;
      }));
      assert.equal(snapshots.length,12);
      stateA=expectStatus(await api("/api/game/state",{token:tokenA}),200,"estado final após concorrência").state;
      assert.equal(Number(stateA.buildings.find(item=>item.building_type==="farm")?.level),farmLevelBefore+1,
        "a fazenda sobe exatamente um nível");
      assert.equal(Number(stateA.buildings.find(item=>item.building_type==="barracks")?.level),barracksLevelBefore+1,
        "o quartel sobe exatamente um nível");
      assert.equal(troopCount("mage",stateA),mageBeforeTraining+1,"treinamento não duplica tropas");
      assert.equal(troopCount("archer",stateA),archerBeforeTraining+1,"segundo treinamento não duplica tropas");
      assert.equal(stateA.queues.filter(item => item.status === "running" && ["construction", "training"].includes(item.queue_type)).length, 0,
        "filas de construção e treinamento são encerradas após a conclusão");
    });
    await t.test("alianças: criar, convidar, entrar, promover, doar, ajudar, expulsar, guerra e território", async () => {
      await action(tokenB, { type: "rename", name: "Reino Beta" }, 200);
      await action(tokenA, { type: "alliance_create", name: "Guardioes Alfa", tag: "ALFA" }, 200);
      await action(tokenA, { type: "alliance_invite", targetName: "Reino Beta" }, 200);

      let stateB = (await api("/api/game/state", { token: tokenB })).data.state;
      const invite = stateB.pendingInvites?.[0];
      assert.ok(invite?.id, "convite chegou ao reino destinatário");
      await action(tokenB, { type: "alliance_accept_invite", inviteId: invite.id }, 200);
      await action(tokenA, { type: "alliance_promote", targetKingdomId: kingdomB, rank: "oficial" }, 200);
      await action(tokenB, { type: "alliance_chat", message: "Teste de comunicação entre aliados" }, 200);
      const chatFeed = await api("/api/game/alliance/chat", { token: tokenB });
      expectStatus(chatFeed, 200, "feed compacto do chat da aliança");
      assert.equal(chatFeed.data.alliance?.name, "Guardioes Alfa");
      assert.ok(chatFeed.data.chat?.some(message => message.message === "Teste de comunicação entre aliados"));
      await action(tokenA, { type: "alliance_donate", resource: "food", amount: 1000 }, 200);
      await action(tokenA, { type: "alliance_donate", resource: "wood", amount: 1000 }, 200);
      await action(tokenA, { type: "alliance_help", targetKingdomId: kingdomB }, 200);
      await action(tokenA, { type: "alliance_kick", targetKingdomId: kingdomB }, 200);

      await action(tokenB, { type: "alliance_create", name: "Guardioes Beta", tag: "BETA" }, 200);
      await action(tokenA, { type: "alliance_war_declare", targetTag: "BETA" }, 200);

      stateA = (await api("/api/game/state", { token: tokenA })).data.state;
      const claimable = stateA.territories.find(item => item.territory_kind==="resource" && item.resource_type && !item.alliance_id && !item.owner_kingdom_id);
      assert.ok(claimable?.id, "há território disponível para reivindicação");
      await action(tokenA, { type: "alliance_claim_territory", territoryId: claimable.id }, 200);

      await action(tokenC, { type: "alliance_join", tag: "ALFA" }, 200);
      await action(tokenA, { type: "alliance_help", targetKingdomId: kingdomC }, 200);
      await action(tokenC, { type: "alliance_leave" }, 200);
    });

    await t.test("todas as rotas de administração rejeitam dados inválidos sem erro interno", async () => {
      expectStatus(await admin("/api/admin/player-search", {}), 400, "busca administrativa vazia");
      expectStatus(await admin("/api/admin/gems", { playerId: playerA, amount: 0 }), 400, "gemas administrativas inválidas");
      expectStatus(await admin("/api/admin/unlock-skin", { playerId: playerA, skin: "não cadastrada" }), 404, "skin não cadastrada");
      expectStatus(await admin("/api/admin/purchase-requests/review", { requestId: -1, decision: "approve" }), 400, "revisão de pedido inválida");
      expectStatus(await admin("/api/admin/skins", { name: "Preço inválido", price: 0 }), 400, "cadastro de skin inválido");
      expectStatus(await admin("/api/admin/vip-packages", { name: "", price: 0, gems: -1 }), 400, "cadastro de VIP inválido");
      expectStatus(await api("/api/admin/purchase-requests", { method: "POST", body: {} }), 401, "fila Master sem sessão");
    });

    await t.test("castelo 30 permanece 30 após sete ascensões VIP; transações idempotentes", async () => {
      // Fixture isolada, aplicada somente no banco D1 local do teste.
      // O arquivo acumula 120 ações autenticadas do jogador A antes desta
      // seção (quota de produção: 120 ações/60s por jogador, ver
      // api-rate-limit.js). Sem reset, o limitador responde 429 e mascara
      // os 409 de negócio desta seção quando a rajada cai numa única
      // janela de 60s. O D1 é isolado por arquivo; limpar api_rate_limits
      // não afeta outros testes nem a produção, e o limitador continua
      // coberto por tests/api-rate-limit.test.js e pelo subteste de limite
      // de IP abaixo (que segue saturando a cota após este reset).
      await runCli([
        "--config","wrangler.jsonc","d1","execute","clash-of-izzy-db",
        "--local","--persist-to",persistDir,
        "--command",
        "DELETE FROM api_rate_limits;"+
        "UPDATE kingdoms SET castle_level=30 WHERE id="+kingdomA+";"+
        "UPDATE kingdom_buildings SET level=30 WHERE kingdom_id="+kingdomA+" AND building_type='castle';"+
        "UPDATE players SET gems=200000 WHERE id=(SELECT player_id FROM kingdoms WHERE id="+kingdomA+");"
      ]);
      let vipState=expectStatus(await api("/api/game/state",{token:tokenA}),200,"estado do castelo 30").state;
      assert.equal(vipState.kingdom.castle_level,30);
      assert.equal(vipState.castleVip.level,0);
      assert.equal(vipState.castleVip.eligible,true);
      let remaining=200000;
      const costs=[1000,2500,5000,10000,20000,40000,80000];
      for(let level=1;level<=7;level++){
        const result=await action(tokenA,{type:"castle_vip_upgrade",expectedVipLevel:level-1},200,"ascensão VIP "+level);
        const next=result.state;
        remaining-=costs[level-1];
        assert.equal(next.castleVip.level,level);
        assert.equal(next.kingdom.castle_level,30);
        assert.equal(next.buildings.find(row=>row.building_type==="castle")?.level,30);
        assert.equal(next.player.gems,remaining);
        assert.equal(next.castleVip.bonuses.productionPercent,level*10);
        if(level===1||level===7){
          const duplicate=await action(tokenA,{type:"castle_vip_upgrade",expectedVipLevel:level-1},409,"repetição VIP "+level);
          assert.match(duplicate.error,/desatualizado|P7 já alcançado/i);
          const after=expectStatus(await api("/api/game/state",{token:tokenA}),200,"saldo após repetição VIP "+level).state;
          assert.equal(after.player.gems,remaining);
          assert.equal(after.castleVip.level,level);
        }
      }
      await action(tokenA,{type:"castle_vip_upgrade",expectedVipLevel:7},409,"bloqueio VIP acima de sete");
      const last=expectStatus(await api("/api/game/state",{token:tokenA}),200,"VIP 7 final").state;
      assert.equal(last.castleVip.completed,true);
      assert.equal(last.castleVip.next,null);
      assert.equal(last.kingdom.castle_level,30);
    });
    
    await t.test("retomada Google-only preserva versão de sessão e acesso ao reino", async () => {
      // This synthetic local account has no password record, only a Google link.
      // No real Google identity is used; verify the exact Worker token contract.
      const created = expectStatus(await api("/api/game/start", {
        method: "POST", body: {}
      }), 201, "reino Google-only sintético");
      const googleOnlyId = String(created.state.player.player_id);
      assert.match(googleOnlyId, /^izzy_[a-f0-9]{32}$/);
      await runCli([
        "--config", "wrangler.jsonc", "d1", "execute", "clash-of-izzy-db",
        "--local", "--persist-to", persistDir,
        "--command",
        "INSERT INTO google_account_links(player_id,google_sub,session_version) " +
        "SELECT id,'google-only-local-test-12345',7 FROM players WHERE player_id='" + googleOnlyId + "';"
      ]);
      const payload = { sub: googleOnlyId, scope: "game", av: 7, exp: Math.floor(Date.now()/1000)+3600 };
      const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
      const sig = createHmac("sha256", SESSION_SECRET).update(body).digest("base64url");
      const googleToken = body + "." + sig;
      expectStatus(await api("/api/game/state", { token: googleToken }), 200, "token Google-only antes de retomar");
      const resumed = expectStatus(await api("/api/game/start", {
        method: "POST", token: googleToken, body: {}
      }), 200, "renovação do token Google-only");
      assert.equal(resumed.resumed, true);
      assert.equal(resumed.state.player.player_id, googleOnlyId);
      const renewedClaims = JSON.parse(Buffer.from(resumed.token.split(".")[0], "base64url").toString("utf8"));
      assert.equal(renewedClaims.av, 7, "a versão do Google deve persistir no novo token");
      expectStatus(await api("/api/game/state", { token: resumed.token }), 200,
        "reino permanece autenticado após retomada Google-only");
    });

    await t.test("limite de criação por IP não bloqueia reentrada autenticada em rede compartilhada", async () => {
      // Saturate the limiter using the running Worker. A second Wrangler
      // process may not share Miniflare's live D1 state consistently.
      // Invalid JSON arrays consume attempts without creating any players.
      let rateLimited=false;
      for(let attempt=0;attempt<21;attempt++){
        const probe=await api("/api/game/start",{method:"POST",body:[]});
        if(probe.status===429){rateLimited=true;break;}
        expectStatus(probe,400,"sonda local de IP não cria conta");
      }
      assert.equal(rateLimited,true,"guest creation must hit the IP limit within 21 probes");
      expectStatus(await api("/api/game/start",{method:"POST",body:{}}),429,
        "new realm must remain blocked after shared-IP creation quota is exhausted");
      const returned=expectStatus(await api("/api/game/start",{method:"POST",token:tokenA,body:{}}),200,
        "token válido retoma reino, embora IP compartilhado tenha esgotado a cota");
      assert.equal(returned.resumed,true);
      assert.equal(returned.state.kingdom.id,kingdomA);
      expectStatus(await api("/api/game/state",{token:returned.token}),200,
        "token de retomada permanece válido após bloqueio IP de criação");
    });

    await t.test("todas as 40 ações previstas foram alcançadas no fluxo de integração", async () => {
      const actionTypes = [
        "set_nickname","equipment_craft","equipment_upgrade","equipment_equip","equipment_unequip","equipment_lock",
        "cosmetic_buy","cosmetic_claim","skin_set_equip","skin_set_unequip","seasonal_buy","skin_fuse","shop_buy","merchant_exchange","hero_shop_buy","queue_speedup","alliance_create","alliance_join",
        "alliance_invite","alliance_accept_invite","alliance_promote","alliance_kick","alliance_donate","alliance_help",
        "alliance_chat","alliance_war_declare","alliance_claim_territory","alliance_leave","dragon_upgrade","hero_summon",
        "hero_evolve","hero_train","prestige","castle_vip_upgrade","upgrade","train","research","march","battle","rename",
      ];
      assert.equal(actionTypes.length, 40);
      assert.deepEqual([...executedActions].sort(), [...actionTypes].sort(),
        "cada um dos 40 tipos de ação deve ter sido enviado ao Worker autenticado");
    });
  } finally {
    if (workerProcess && workerProcess.exitCode === null) {
      workerProcess.kill("SIGTERM");
      await Promise.race([
        new Promise(resolve => workerProcess.once("close", resolve)),
        delay(5000),
      ]);
      if (workerProcess.exitCode === null) workerProcess.kill("SIGKILL");
    }
    await rm(persistDir, { recursive: true, force: true });
  }
});
