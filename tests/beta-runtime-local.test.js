// Offline runtime smoke: deploys nothing and never connects to Cloudflare.
// Runs the actual Worker and beta-only D1 migrations using Wrangler's local emulator.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, writeFile, rm, mkdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const wrangler = path.join(root, "node_modules", "wrangler", "bin", "wrangler.js");
const testUuid = "0ef0ef0e-0000-4000-8000-000000000001"; // synthetic, local only
const testInvite = "IZZY-" + "A".repeat(20);
const concurrentInvite = "IZZY-" + "B".repeat(20);

// Allow only the exact local D1 CLI forms used by these disposable fixtures.
// SQL is a single argv value (not shell input) and may contain UPDATE/CREATE/DROP.
// All extra options, remote targets and production config paths fail closed.
function assertLocalD1Command(args) {
  const reject = () => { throw new Error("Remote, deployment or destructive command forbidden in beta smoke"); };
  if (!Array.isArray(args) || args.some(arg => typeof arg !== "string")) reject();
  if (args[0] !== "--config" || args[1] !== "wrangler.beta.local-smoke.jsonc" || args[2] !== "d1") reject();
  const migration = args[3] === "migrations" && args[4] === "apply";
  if (!migration && args[3] !== "execute") reject();
  const i = migration ? 5 : 4;
  if (args[i] !== "clash-of-izzy-beta-db" || args[i+1] !== "--local" || args[i+2] !== "--persist-to") reject();
  const persist = args[i+3];
  if (!persist || !path.isAbsolute(persist) || path.dirname(path.resolve(persist)) !== path.resolve(os.tmpdir()) ||
      !/^coi-(?:beta|expedition)-runtime-[A-Za-z0-9]+$/.test(path.basename(persist)) ||
      path.resolve(persist) !== persist) reject();
  let rest = args.slice(i+4);
  if (migration) { if (rest.length !== 0) reject(); return; }
  if (rest[0] === "--json") rest = rest.slice(1);
  if (rest.length !== 2) reject();
  const [option, value] = rest;
  if (option === "--command" && value.trim() && !value.trimStart().startsWith("-")) return;
  if (option === "--file" && (value === "beta/schema.sql" || value === path.join(persist,"fail-hospital-local.sql"))) return;
  reject();
}

test("local D1 smoke CLI policy accepts fixture SQL and rejects remote or unexpected arguments", () => {
  const persist = path.join(os.tmpdir(),"coi-beta-runtime-Ab1234");
  const common = ["--config","wrangler.beta.local-smoke.jsonc","d1"];
  const execute = [...common,"execute","clash-of-izzy-beta-db","--local","--persist-to",persist];
  const migrate = [...common,"migrations","apply","clash-of-izzy-beta-db","--local","--persist-to",persist];
  for (const args of [
    migrate,
    [...execute,"--command","UPDATE hospital_heal_idempotency SET created_at='2000-01-01 00:00:00'"],
    [...execute,"--json","--command","SELECT created_at FROM hospital_heal_idempotency"],
    [...execute,"--command","DROP TRIGGER fail_hospital_local"],
    [...execute,"--file","beta/schema.sql"],
    [...execute,"--file",path.join(persist,"fail-hospital-local.sql")]
  ]) assert.doesNotThrow(() => assertLocalD1Command(args));
  for (const args of [
    [...execute,"--remote","--command","SELECT 1"],
    execute.map(arg => arg === "--local" ? "--remote" : arg).concat("--command","SELECT 1"),
    execute.map(arg => arg === "wrangler.beta.local-smoke.jsonc" ? "wrangler.jsonc" : arg).concat("--command","SELECT 1"),
    execute.map(arg => arg === "clash-of-izzy-beta-db" ? "clash-of-izzy-db" : arg).concat("--command","SELECT 1"),
    execute.map(arg => arg === persist ? root : arg).concat("--command","SELECT 1"),
    [...execute,"--command","SELECT 1","--remote"],
    [...execute,"--command","--remote"],
    [...execute,"--file","wrangler.jsonc"],
    [...migrate,"--remote"],
    [...common,"delete","clash-of-izzy-beta-db","--local"],
    ["--config","wrangler.beta.local-smoke.jsonc","deploy"]
  ]) assert.throws(() => assertLocalD1Command(args), /forbidden in beta smoke/);
});

async function command(args, deadlineMs = 120_000) {
  assertLocalD1Command(args);
  return await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [wrangler, ...args], {
      cwd: root,
      env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false", NO_COLOR: "1" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "", diagnostics = "";
    const capture = bytes => { output = (output + String(bytes)).slice(-25000); };
    child.stdout.on("data", capture);
    child.stderr.on("data", bytes => {
      if (args.includes("--json")) diagnostics = (diagnostics + String(bytes)).slice(-8000);
      else capture(bytes);
    });
    const timer = setTimeout(() => child.kill("SIGKILL"), deadlineMs);
    child.once("error", error => { clearTimeout(timer); reject(error); });
    child.once("close", code => {
      clearTimeout(timer);
      if (code === 0) resolve(output);
      else reject(new Error("Local Wrangler failed (code " + code + "): " + output + diagnostics));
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
async function ready(base, child, output) {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error("Local Worker exited early: " + output());
    try {
      const res = await fetch(base + "/api/health", { signal: AbortSignal.timeout(3000) });
      const data = await res.json();
      if (res.status === 200 && data.status === "ready") return data;
      if (res.status === 503) throw new Error("Beta local schema not ready: " + JSON.stringify(data));
    } catch (e) {
      if (String(e.message || "").includes("schema not ready")) throw e;
    }
    await delay(300);
  }
  throw new Error("Local beta Worker did not start: " + output());
}
async function http(base, endpoint, { method = "GET", body, cookie, bearer, origin, redirect = "manual" } = {}) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (bearer) headers.Authorization = "Bearer " + bearer;
  if (origin) headers.Origin = origin;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(base + endpoint, {
    method, headers, redirect,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000)
  });
  return { status: response.status, headers: response.headers,
    data: await response.json().catch(() => ({})) };
}

test("actual beta Worker, D1 schema, invitation, kingdom and payment lock run locally", { timeout: 300_000 }, async () => {
  const persist = await mkdtemp(path.join(os.tmpdir(), "coi-beta-runtime-"));
  const cfgFile = path.join(root, "wrangler.beta.local-smoke.jsonc");
  let processWorker;
  let output = "";
  try {
    const original = JSON.parse(await readFile(path.join(root, "wrangler.beta.jsonc"), "utf8"));
    const production = JSON.parse(await readFile(path.join(root, "wrangler.jsonc"), "utf8"));
    assert.equal(original.name, "clash-of-izzy-beta");
    assert.equal(original.vars.ENVIRONMENT, "beta");
    assert.equal(original.vars.BETA_GATHERING_5M_ENABLED,"true");
    assert.notEqual(production.vars.BETA_GATHERING_5M_ENABLED,"true");
    assert.equal(original.vars.INVITE_ONLY, "true");
    assert.equal(original.vars.BETA_LIVE_PAYMENTS_APPROVED, "false");
    assert.equal(original.triggers, undefined);
    assert.notEqual(testUuid, production.d1_databases[0].database_id);
    assert.notEqual(testUuid, production.previews.d1_databases[0].database_id);
    // The placeholder is replaced ONLY in this disposable local config.
    original.d1_databases[0].database_id = testUuid;
    original.vars.HOSPITAL_IDEMPOTENT_WRITES_ENABLED="true"; // disposable local fixture only
    await writeFile(cfgFile, JSON.stringify(original, null, 2));

    const config = path.basename(cfgFile);
    const common = ["--config", config, "d1"];
    await command([...common, "migrations", "apply", "clash-of-izzy-beta-db", "--local", "--persist-to", persist]);
    await command([...common, "execute", "clash-of-izzy-beta-db", "--local",
      "--persist-to", persist, "--file", "beta/schema.sql"]);
    const inviteHash = createHash("sha256").update(testInvite).digest("hex");
    const insert = "INSERT INTO beta_invites(code_hash,max_uses) VALUES('" + inviteHash + "',1)";
    await command([...common, "execute", "clash-of-izzy-beta-db", "--local",
      "--persist-to", persist, "--command", insert]);
    const concurrentHash = createHash("sha256").update(concurrentInvite).digest("hex");
    await command([...common, "execute", "clash-of-izzy-beta-db", "--local",
      "--persist-to", persist, "--command",
      "INSERT INTO beta_invites(code_hash,max_uses) VALUES('" + concurrentHash + "',1)"]);

    const browserInvite = "IZZY-" + "C".repeat(20);
    if (process.env.BETA_BROWSER_SMOKE === "1") {
      const browserHash = createHash("sha256").update(browserInvite).digest("hex");
      await command([...common, "execute", "clash-of-izzy-beta-db", "--local",
        "--persist-to", persist, "--command",
        "INSERT INTO beta_invites(code_hash,max_uses) VALUES('" + browserHash + "',1)"]);
    }

    const port = await freePort();
    // Keep the inspector off its shared default port during parallel local tests.
    // Only the disposable emulator is affected; remote Worker settings are untouched.
    let inspectorPort = await freePort();
    while (inspectorPort === port) inspectorPort = await freePort();
    const base = "http://127.0.0.1:" + port;
    processWorker = spawn(process.execPath, [wrangler,
      "--config", config, "dev", "--local", "--test-scheduled", "--persist-to", persist,
      "--ip", "127.0.0.1", "--port", String(port),
      "--inspector-port", String(inspectorPort),
      "--var", "SESSION_SECRET:beta-runtime-local-testing-secret-not-for-release",
      "--log-level", "error"
    ], { cwd: root, env: { ...process.env, CI: "1",
      WRANGLER_SEND_METRICS: "false", NO_COLOR: "1" },
      stdio: ["ignore", "pipe", "pipe"] });
    const append = chunk => { output = (output + String(chunk)).slice(-30000); };
    processWorker.stdout.on("data", append);
    processWorker.stderr.on("data", append);
    const health = await ready(base, processWorker, () => output);
    assert.equal(health.checks.database, true);
    assert.equal(health.checks.session, true);
    assert.equal(health.checks.schema, true);
    assert.deepEqual(health.missingTriggers, []);
    assert.deepEqual(health.missingTables, []);

    const blocked = await http(base, "/api/game/state");
    assert.equal(blocked.status, 403, "API private before invite");
    assert.equal(blocked.data.code, "BETA_INVITE_REQUIRED");
    const blockedRealtime = await http(base, "/api/realtime/eldoria/ticket", {method:"POST",body:{}});
    assert.equal(blockedRealtime.status, 403, "realtime tickets require an invitation");
    const blockedJourney = await http(base, "/scripts/royal-journey.js");
    assert.equal(blockedJourney.status, 302, "journey module is private before invitation");
    const blockedScript = await http(base, "/scripts/kingdom-3d.js");
    assert.equal(blockedScript.status, 302, "3D scripts are private before invitation");

    const initial = await http(base, "/kingdom.html");
    assert.equal(initial.status, 302, "kingdom page requires invite");
    assert.equal(new URL(initial.headers.get("location")).pathname, "/beta-access.html");
    const login = await http(base, "/beta-access.html");
    assert.equal(login.status, 200, "invitation page is served");

    const joined = await http(base, "/api/beta/invite/redeem", {
      method: "POST", body: {code:testInvite}, origin:base
    });
    assert.equal(joined.status, 200, "invitation grants beta cookie: " + JSON.stringify(joined.data));
    const cookie = joined.headers.get("set-cookie")?.split(";")[0];
    assert.match(cookie || "", /^__Host-izzy_beta=[a-f0-9]{64}$/);
    const reused = await http(base, "/api/beta/invite/redeem", {
      method: "POST", body:{code:testInvite}, origin:base
    });
    assert.equal(reused.status, 403, "single-use invitation cannot be redeemed twice");

    // Hit the real Worker simultaneously, not just the isolated SQL fixture.
    const concurrentAttempts = await Promise.all([
      http(base, "/api/beta/invite/redeem", {method:"POST",body:{code:concurrentInvite},origin:base}),
      http(base, "/api/beta/invite/redeem", {method:"POST",body:{code:concurrentInvite},origin:base})
    ]);
    assert.deepEqual(concurrentAttempts.map(attempt => attempt.status).sort((a,b)=>a-b), [200,403],
      "an atomic invite claims only one session under concurrent redemption");
    const claimedCookie = concurrentAttempts.find(attempt=>attempt.status===200)?.headers.get("set-cookie")?.split(";")[0];
    assert.match(claimedCookie || "", /^__Host-izzy_beta=[a-f0-9]{64}$/);
    const claimedStatus = await http(base, "/api/beta/access/status", {cookie:claimedCookie});
    assert.equal(claimedStatus.status, 200, "winning session remains usable");

    const privatePage = await http(base, "/kingdom.html", {cookie});
    assert.equal(privatePage.status, 200, "authorized player can open kingdom");
    // The beta asset directory is filtered by .assetsignore. A 200 for HTML
    // alone is insufficient: a missing module or GLB leaves the city unusable.
    // Compare real HTTP payloads against the exact local source files.
    const checkAsset = async (assetPath, contentType) => {
      const response = await fetch(base + assetPath, {
        headers: { Cookie: cookie }, redirect: "manual",
        signal: AbortSignal.timeout(20_000)
      });
      assert.equal(response.status, 200, assetPath + " must be served after invite");
      assert.match(response.headers.get("cache-control") || "", /\bno-store\b/i, assetPath + " must not be cached");
      assert.match(response.headers.get("cache-control") || "", /\bprivate\b/i);
      if (contentType) assert.match(response.headers.get("content-type") || "", contentType, assetPath + " MIME");
      const bytes = Buffer.from(await response.arrayBuffer());
      const expected = await readFile(path.join(root, assetPath.slice(1)));
      assert.ok(bytes.length > 0, assetPath + " must not be empty");
      assert.equal(createHash("sha256").update(bytes).digest("hex"),
        createHash("sha256").update(expected).digest("hex"), assetPath + " HTTP bytes differ from repository");
    };
    await checkAsset("/kingdom.html", /text\/html/i);
    await checkAsset("/styles/kingdom-4x-systems.css", /text\/css/i);
    await checkAsset("/scripts/kingdom-3d.js", /javascript/i);
    await checkAsset("/scripts/kingdom-army-visual.js", /javascript/i);
    await checkAsset("/scripts/kingdom-dragon-visual.js", /javascript/i);
    await checkAsset("/scripts/royal-journey.js", /javascript/i);
    await checkAsset("/scripts/royal-journey-state.js", /javascript/i);
    await checkAsset("/styles/royal-journey.css", /text\/css/i);
    await checkAsset("/scripts/kingdom-quality.js", /javascript/i);
    await checkAsset("/vendor/three/build/three.module.js", /javascript/i);
    await checkAsset("/vendor/three/examples/jsm/loaders/GLTFLoader.js", /javascript/i);
    await checkAsset("/assets/3d/manifest.json", /json/i);
    const legacyManifest = await http(base, "/manifest.json", {cookie});
    assert.equal(legacyManifest.status, 404, "official PWA manifest remains disabled");
    assert.equal(legacyManifest.data.code, "BETA_LEGACY_PWA_DISABLED");

    const manifest = JSON.parse(await readFile(path.join(root, "assets/3d/manifest.json"), "utf8"));
    for (const category of ["models", "props", "units"]) {
      const representative = manifest[category].find(asset => asset.enabled);
      if (representative) {
        assert.match(representative.src, /^\/assets\/3d\/[^?#]+\.glb$/i);
        await checkAsset(representative.src);
      }
    }

    const capabilities = await http(base, "/api/beta/capabilities", {cookie});
    assert.equal(capabilities.status, 200);
    assert.equal(capabilities.data.enabled.advanced4x, true);
    assert.equal(capabilities.data.realMoneyPayments, false);

    const start = await http(base, "/api/game/start", { method:"POST", body:{}, cookie });
    assert.equal(start.status, 201, "game start: " + JSON.stringify(start.data).slice(0,1800));
    assert.ok(start.data.token, "a new kingdom issues a game token");
    assert.ok(start.data.state?.kingdom?.id, "new kingdom persisted");
    const state = await http(base, "/api/game/state", { cookie, bearer:start.data.token });
    assert.equal(state.status, 200, "state responds after game start");
    assert.equal(state.data.state?.kingdom?.id, start.data.state.kingdom.id);
    assert.equal(state.data.state?.advanced4xEnabled, true);
    const profile=state.data.state.playerProfile;
    assert.equal(profile.level,state.data.state.playerProgression.level);
    assert.equal(profile.power.total,state.data.state.kingdom.power);
    assert.equal(profile.power.total,Object.values(profile.power.sources).reduce((sum,value)=>sum+value,0));
    assert.deepEqual(profile.stamina,{current:120,max:120,nextRecoveryAt:null});
    assert.equal(profile.equippedSlots.length,8);
    assert.ok(profile.equippedSlots.every(slot=>slot.locked===false));
    const monsters = await http(base, "/api/game/world-monsters", {cookie,bearer:start.data.token});
    assert.equal(monsters.status,200,"D1-backed monster preview responds");
    assert.equal(monsters.data.enabled,true);
    assert.equal(monsters.data.combatEnabled,true);
    assert.equal(monsters.data.progress.energy,120);
    assert.equal(monsters.data.region,Number(state.data.state.kingdom.map_region)||1);
    assert.equal(monsters.data.monsters.length,6);
    assert.ok(monsters.data.monsters.every(m=>m.hp===m.max_hp && m.hp>0));
    const noSessionMonsters=await http(base,"/api/game/world-monsters",{cookie});
    assert.equal(noSessionMonsters.status,401,"monster preview requires player session");


    const badIndustry = await http(base, "/api/game/action", {
      method:"POST", body:{type:"industry_upgrade",industry:"not-a-real-industry"},
      cookie, bearer:start.data.token
    });
    assert.equal(badIndustry.status, 400, "real 4X industry handler validates input");
    const badDefense = await http(base, "/api/game/action", {
      method:"POST", body:{type:"city_defense_place",defense:"tower",gridX:999,gridZ:999},
      cookie, bearer:start.data.token
    });
    assert.equal(badDefense.status, 400, "real 4X defense handler validates map bounds");

    const resume = await http(base, "/api/game/start", {
      method:"POST", body:{}, cookie, bearer:start.data.token
    });
    assert.equal(resume.status, 200, "existing kingdom is resumed");
    assert.equal(resume.data.state?.kingdom?.id, start.data.state.kingdom.id);

    // Prove a real first-gameplay progression, not only invalid 4X inputs.
    // The castle starts at level 1; upgrading it enables mill level 2.
    const beginCastleUpgrade = await http(base, "/api/game/action", {
      method:"POST", body:{type:"upgrade",building:"castle"}, cookie, bearer:start.data.token
    });
    assert.equal(beginCastleUpgrade.status, 200,
      "the new kingdom can start its first castle upgrade: " + JSON.stringify(beginCastleUpgrade.data).slice(0,1000));
    const castleQueue = beginCastleUpgrade.data.state?.queues?.find(
      row => row.queue_type === "construction" && row.target_key === "castle" && row.status === "running"
    );
    assert.ok(castleQueue, "the castle construction is persisted in a queue");

    const duplicateCastleUpgrade = await http(base, "/api/game/action", {
      method:"POST", body:{type:"upgrade",building:"castle"}, cookie, bearer:start.data.token
    });
    assert.equal(duplicateCastleUpgrade.status, 409, "duplicate upgrade cannot charge resources again");

    // Advance only disposable local D1 clock state; NEVER change a remote database.
    await command([...common, "execute", "clash-of-izzy-beta-db", "--local",
      "--persist-to", persist, "--command",
      "UPDATE kingdom_queues SET started_at=datetime('now','-2 minutes'), completes_at=datetime('now','-1 minute') WHERE kingdom_id=" +
      Number(start.data.state.kingdom.id) +
      " AND queue_type='construction' AND target_key='castle' AND status='running'"]);

    // The deployed closed beta deliberately has no cron. A returning player must
    // receive completed construction from the GET state path alone.
    const withoutCron = await http(base, "/api/game/state", {cookie,bearer:start.data.token});
    assert.equal(withoutCron.status, 200, "state works without a scheduled trigger");
    assert.equal(Number(withoutCron.data.state?.kingdom?.castle_level), 2,
      "a due castle upgrade completes when the player returns, without remote cron");
    assert.equal(withoutCron.data.state?.queues?.filter(
      row => row.queue_type === "construction" && row.target_key === "castle" && row.status === "running"
    ).length, 0, "due construction no longer occupies a slot after state reload");

    // Scheduled processing, if run later, must remain idempotent.
    // Wrangler exposes a local-only scheduled handler probe, without registering a remote cron.
    const cronResponse = await fetch(base + "/cdn-cgi/local/scheduled?format=json", {
      signal:AbortSignal.timeout(30_000)
    });
    assert.equal(cronResponse.status, 200, "scheduled handler can be invoked offline");
    const cronResult = await cronResponse.json();
    assert.equal(cronResult.outcome, "ok", "scheduled handler returns a successful execution outcome");

    const completedCastle = await http(base, "/api/game/state", {cookie,bearer:start.data.token});
    assert.equal(completedCastle.status, 200);
    assert.equal(Number(completedCastle.data.state?.kingdom?.castle_level), 2,
      "scheduled processing completes first castle upgrade and persists level 2");
    assert.equal(completedCastle.data.state?.queues?.filter(
      row => row.queue_type === "construction" && row.target_key === "castle" && row.status === "running"
    ).length, 0, "the completed construction leaves no active duplicate queue");

    const millUpgrade = await http(base, "/api/game/action", {
      method:"POST", body:{type:"industry_upgrade",industry:"mill"}, cookie, bearer:start.data.token
    });
    assert.equal(millUpgrade.status, 200,
      "a real 4X industry upgrade succeeds after castle level 2: " + JSON.stringify(millUpgrade.data).slice(0,1000));
    assert.equal(Number(millUpgrade.data.state?.intermediateResources?.mill_level), 2,
      "4X mill level 2 is present in the returned state");
    const persistedMill = await http(base, "/api/game/state", {cookie,bearer:start.data.token});
    assert.equal(persistedMill.status, 200);
    assert.equal(Number(persistedMill.data.state?.intermediateResources?.mill_level), 2,
      "4X mill upgrade persists across subsequent reads");

    // The beta has no remote cron. A real scout march must return exactly once
    // when the player resumes, including concurrent state requests.
    const militiaCount = state => Number(state.troops.find(
      unit => unit.unit_type === "militia" && Number(unit.tier) === 1
    )?.quantity || 0);
    const scoutStart = persistedMill.data.state;
    const scoutTarget = scoutStart.territories.find(t => !t.owner_kingdom_id &&
      t.territory_kind !== "castle" && t.territory_kind !== "throne" &&
      !String(t.territory_key).startsWith("royal_throne_"));
    assert.ok(scoutTarget, "world has a neutral territory to scout");
    const initialMilitia = militiaCount(scoutStart);
    assert.ok(initialMilitia >= 3, "starter realm has troops");
    const scout = await http(base, "/api/game/action", {
      method:"POST", body:{type:"march",marchType:"scout",targetId:scoutTarget.id,units:{militia:3}},
      cookie,bearer:start.data.token
    });
    assert.equal(scout.status, 200, "scout march starts: " + JSON.stringify(scout.data).slice(0,1000));
    const outbound = scout.data.state;
    const activeScout = outbound.marches.find(m => m.status === "marching" &&
      m.march_type === "scout" && Number(m.target_territory_id) === Number(scoutTarget.id));
    assert.ok(activeScout, "scout march is persisted");
    assert.equal(militiaCount(outbound), initialMilitia - 3, "field troops are debited");
    const scoutId = Number(activeScout.id);
    assert.ok(Number.isSafeInteger(scoutId) && scoutId > 0);
    await command([...common, "execute", "clash-of-izzy-beta-db", "--local",
      "--persist-to", persist, "--command",
      "UPDATE marches SET arrives_at=datetime('now','-1 minute') WHERE id=" + scoutId +
      " AND kingdom_id=" + Number(start.data.state.kingdom.id) + " AND status='marching'"]);
    const scoutReturns = await Promise.all(Array.from({length:2}, () =>
      http(base, "/api/game/state", {cookie,bearer:start.data.token})));
    for (const result of scoutReturns) assert.equal(result.status, 200, "concurrent state read succeeds");
    const returned = await http(base, "/api/game/state", {cookie,bearer:start.data.token});
    assert.equal(returned.status, 200);
    assert.equal(militiaCount(returned.data.state), initialMilitia, "scout returns troops exactly once");
    assert.ok(!returned.data.state.marches.some(m => Number(m.id) === scoutId && m.status === "marching"));
    assert.equal(militiaCount((await http(base, "/api/game/state", {cookie,bearer:start.data.token})).data.state),
      initialMilitia, "another refresh cannot duplicate returned troops");
    console.log("Beta scout march passed: dispatch, local deadline, concurrent return and no duplicate troops.");

    // Seed a future-format reservation only in this disposable D1. The public
    // dispatch still writes legacy T1 maps; never grant advanced tiers in this test.
    const tier10Militia = state => Number(state.troops.find(unit =>
      unit.unit_type === "militia" && Number(unit.tier) === 10)?.quantity || 0);
    assert.equal(tier10Militia(returned.data.state), 0);
    const mixedScout = await http(base, "/api/game/action", {
      method:"POST", body:{type:"march",marchType:"scout",targetId:scoutTarget.id,units:{militia:3}},
      cookie,bearer:start.data.token
    });
    assert.equal(mixedScout.status,200);
    const mixedId = Number(mixedScout.data.state.marches.find(m => m.status === "marching" && m.march_type === "scout")?.id);
    const mixedKingdom = Number(start.data.state.kingdom.id);
    assert.ok(Number.isSafeInteger(mixedId) && mixedId > 0 && Number.isSafeInteger(mixedKingdom) && mixedKingdom > 0);
    const mixedReservation = JSON.stringify({version:2,troops:[
      {unit_type:"militia",tier:1,quantity:3},{unit_type:"militia",tier:10,quantity:2}
    ]});
    await command([...common,"execute","clash-of-izzy-beta-db","--local","--persist-to",persist,"--command",
      "UPDATE marches SET units_json='"+mixedReservation+"',arrives_at=datetime('now','-1 minute') WHERE id="+mixedId+
      " AND kingdom_id="+mixedKingdom+" AND status='marching'"]);
    const mixedReturns = await Promise.all(Array.from({length:2},() => http(base,"/api/game/state",{cookie,bearer:start.data.token})));
    for(const result of mixedReturns) assert.equal(result.status,200);
    const mixedRepeat = await http(base,"/api/game/state",{cookie,bearer:start.data.token});
    assert.equal(mixedRepeat.status,200);
    assert.equal(militiaCount(mixedRepeat.data.state),initialMilitia);
    assert.equal(tier10Militia(mixedRepeat.data.state),2,"the stored T10 stack returns exactly once, not as T1");
    assert.equal(mixedRepeat.data.state.marches.find(m => Number(m.id) === mixedId)?.status,"completed");
    await command([...common,"execute","clash-of-izzy-beta-db","--local","--persist-to",persist,"--command",
      "UPDATE army_units SET quantity=0 WHERE kingdom_id="+mixedKingdom+" AND unit_type='militia' AND tier=10 AND quantity=2"]);
    console.log("Mixed-tier scout returned the saved T1/T10 stacks exactly once.");


    // Reuse legacy gameplay already shipped in the beta rather than copying
    // old production code. Exercise real state mutations with synthetic realms.
    const actionFor = (sessionCookie, gameToken, body) =>
      http(base, "/api/game/action", {method:"POST",body,cookie:sessionCookie,bearer:gameToken});
    const getStateFor = async (sessionCookie, gameToken) => {
      const result = await http(base, "/api/game/state", {cookie:sessionCookie,bearer:gameToken});
      assert.equal(result.status,200,"legacy gameplay state is readable");
      return result.data.state;
    };
    const legacyBefore = await getStateFor(cookie,start.data.token);
    const starterHero = legacyBefore.heroes.find(hero => hero.hero_key === "kael_sunwarden");
    assert.ok(starterHero,"legacy starter hero exists");
    const hero = await actionFor(cookie,start.data.token,{type:"hero_train",hero:starterHero.hero_key});
    assert.equal(hero.status,200,"hero training: " + JSON.stringify(hero.data).slice(0,300));
    assert.equal(Number(hero.data.state.heroes.find(h=>h.hero_key===starterHero.hero_key).level),
      Number(starterHero.level)+1);
    const dragonAction={type:"dragon_upgrade",dragonKey:legacyBefore.dragon.dragon_key,expectedLevel:Number(legacyBefore.dragon.level)};
    const dragonPreview=legacyBefore.dragonCollection.find(d=>d.equipped)?.nextUpgrade;
    assert.ok(dragonPreview,"equipped dragon has server-owned upgrade preview");
    assert.deepEqual(dragonPreview.cost,{food:250*dragonAction.expectedLevel,wood:150*dragonAction.expectedLevel,stone:100*dragonAction.expectedLevel,iron:25*dragonAction.expectedLevel});
    assert.equal((await actionFor(cookie,start.data.token,{type:"dragon_upgrade"})).status,400);
    assert.equal((await actionFor(cookie,start.data.token,{...dragonAction,dragonKey:"mist_talon"})).status,409);
    assert.equal((await actionFor(cookie,start.data.token,{type:"dragon_unlock",dragonKey:"__proto__"})).status,404);
    assert.equal((await actionFor(cookie,start.data.token,{type:"dragon_equip",dragonKey:"constructor"})).status,404);
    const dragonRace=await Promise.all([actionFor(cookie,start.data.token,dragonAction),actionFor(cookie,start.data.token,dragonAction)]);
    assert.deepEqual(dragonRace.map(x=>x.status).sort((a,b)=>a-b),[200,409]);
    const dragon=dragonRace.find(x=>x.status===200);
    assert.equal(Number(dragon.data.state.dragon.level),Number(legacyBefore.dragon.level)+1);
    const upgradedView=dragon.data.state.dragonCollection.find(d=>d.equipped);
    assert.equal(upgradedView.level,dragonPreview.level);
    assert.equal(upgradedView.bond,dragonPreview.bond);
    assert.equal(upgradedView.attackPercent,dragonPreview.attackPercent);
    assert.equal(upgradedView.defensePercent,dragonPreview.defensePercent);
    assert.deepEqual(upgradedView.elementalSkill,dragonPreview.elementalSkill);
    assert.equal((await actionFor(cookie,start.data.token,dragonAction)).status,409,"dragon replay cannot charge again");
    assert.equal(Number((await getStateFor(cookie,start.data.token)).dragon.level),Number(legacyBefore.dragon.level)+1);
    const welcome = legacyBefore.mailbox.find(mail=>mail.reward_key==="welcome_v1");
    assert.ok(welcome?.claimed_at,"new kingdom has a welcome receipt without manual claim");
    assert.equal(welcome.read_at,welcome.claimed_at);
    assert.equal((await actionFor(cookie,start.data.token,{type:"mail_claim",mailId:welcome.id})).status,409,
      "automatic welcome reward cannot be received again");
    // Turn the disposable local fixture into its historical, unclaimed shape.
    // A pre-upgrade realm must still be able to claim its pending letter once.
    await command([...common,"execute","clash-of-izzy-beta-db","--local","--persist-to",persist,"--command",
      "UPDATE kingdoms SET food=food-1000,wood=wood-500 WHERE id="+Number(legacyBefore.kingdom.id)+"; "+
      "UPDATE kingdom_mailbox SET claimed_at=NULL,read_at=NULL WHERE id="+Number(welcome.id)]);
    const claimed = await actionFor(cookie,start.data.token,{type:"mail_claim",mailId:welcome.id});
    assert.equal(claimed.status,200,"historical starter mail retains the manual claim path");
    assert.equal((await actionFor(cookie,start.data.token,{type:"mail_claim",mailId:welcome.id})).status,409,
      "historical starter reward cannot be duplicated");
    const legacyState = await getStateFor(cookie,start.data.token);
    assert.equal(Number(legacyState.heroes.find(h=>h.hero_key===starterHero.hero_key).level),Number(starterHero.level)+1);
    assert.equal(Number(legacyState.dragon.level),Number(legacyBefore.dragon.level)+1);
    console.log("Beta legacy progression passed: hero, dragon and one-time mailbox reward.");

    const second = await http(base,"/api/game/start",{method:"POST",body:{},cookie:claimedCookie});
    assert.equal(second.status,201,"independent second realm starts");
    assert.ok(second.data.token);
    assert.notEqual(second.data.state.kingdom.id,start.data.state.kingdom.id);
    // Both sessions must agree on canonical world coordinates, including each other's castles.
    const [firstView,secondView]=await Promise.all([getStateFor(cookie,start.data.token),getStateFor(claimedCookie,second.data.token)]);
    assert.equal(firstView.worldCoordinateSpace,"absolute-v1");
    assert.equal(secondView.worldCoordinateSpace,"absolute-v1");
    assert.equal(firstView.kingdom.map_region,secondView.kingdom.map_region);
    for(const [viewer,other] of [[firstView,secondView],[secondView,firstView]]){
      const target=viewer.territories.find(t=>t.territory_kind==="castle"&&Number(t.owner_kingdom_id)===Number(other.kingdom.id));
      assert.ok(target,"other player's castle must appear once at its persistent coordinates");
      assert.equal(viewer.territories.filter(t=>t.territory_kind==="castle"&&Number(t.owner_kingdom_id)===Number(other.kingdom.id)).length,1);
      assert.deepEqual([target.x,target.z,target.world_x,target.world_z,target.world_region],
        [other.kingdom.map_x,other.kingdom.map_z,other.kingdom.map_x,other.kingdom.map_z,other.kingdom.map_region]);
      assert.ok(!viewer.territories.some(t=>t.territory_kind==="castle"&&Number(t.owner_kingdom_id)===Number(viewer.kingdom.id)));
    }
    const publicSites=view=>view.territories.filter(t=>t.territory_kind!=="castle").map(t=>[t.id,t.x,t.z,t.world_region]);
    assert.deepEqual(publicSites(firstView),publicSites(secondView));
    const sectorUrl="/api/game/world-sector?x="+secondView.kingdom.map_x+"&z="+secondView.kingdom.map_z;
    assert.equal((await http(base,sectorUrl,{cookie})).status,401);
    const sector=await http(base,sectorUrl,{cookie,bearer:start.data.token});
    assert.equal(sector.status,200);
    assert.equal(sector.data.region,firstView.kingdom.map_region);
    const sectorCastle=sector.data.territories.find(t=>t.kingdom_id===secondView.kingdom.id);
    assert.deepEqual([sectorCastle?.x,sectorCastle?.z],[secondView.kingdom.map_x,secondView.kingdom.map_z]);
    assert.ok(!sector.data.territories.some(t=>t.kingdom_id===firstView.kingdom.id));
    assert.equal((await http(base,sectorUrl+"&x=5",{cookie,bearer:start.data.token})).status,400);

    const candidates = [{name:"Beta Test Guild A",tag:"BTA"},{name:"Beta Test Guild B",tag:"BTB"}];
    const creations = await Promise.all(candidates.map(candidate =>
      actionFor(cookie,start.data.token,{type:"alliance_create",...candidate})));
    assert.deepEqual(creations.map(result=>result.status).sort((a,b)=>a-b),[200,409],
      "one realm cannot concurrently found two alliances");
    const winner = creations.findIndex(result=>result.status===200);
    const tag = candidates[winner].tag;
    const rejectedTag = candidates[1-winner].tag;
    const createdAlliance = creations[winner];
    assert.equal(createdAlliance.data.state.alliance.tag,tag);
    assert.equal(createdAlliance.data.state.alliance.members.length,1);
    assert.equal(createdAlliance.data.state.alliance.members[0].rank,"lider");
    assert.equal((await actionFor(claimedCookie,second.data.token,{type:"alliance_join",tag:rejectedTag})).status,404,
      "the rejected concurrent alliance must not leave a ghost record");
    const message = "Synthetic beta guild message";
    const refused = await actionFor(claimedCookie,second.data.token,{type:"alliance_chat",message});
    assert.equal(refused.status,409,"outsider cannot post to guild chat");
    assert.equal((await getStateFor(claimedCookie,second.data.token)).alliance,null);
    const joinedAlliance = await actionFor(claimedCookie,second.data.token,{type:"alliance_join",tag});
    assert.equal(joinedAlliance.status,200,"second realm joins existing guild");
    assert.equal(joinedAlliance.data.state.alliance.tag,tag);
    assert.equal(joinedAlliance.data.state.alliance.members.length,2);
    assert.equal((await actionFor(claimedCookie,second.data.token,{type:"alliance_chat",message})).status,200);
    const guild = (await getStateFor(cookie,start.data.token)).alliance;
    assert.equal(guild.members.length,2);
    assert.ok(guild.chat.some(row=>row.message===message),"leader receives member chat");
    console.log("Beta legacy alliance passed: two independent kingdoms, membership gate and shared chat.");

    const rallyCall=(path,body)=>http(base,"/api/game/rally/"+path,{
      cookie,bearer:start.data.token,method:body?"POST":"GET",body
    });
    const rallyWorld=await rallyCall("world");
    assert.equal(rallyWorld.status,200);
    const rallyNode=rallyWorld.data.nodes.find(node=>!node.occupied_by&&!node.reserved_by_rally);
    const rallyArmyBefore=(await getStateFor(cookie,start.data.token)).troops.find(unit=>unit.unit_type==="militia"&&unit.tier===1).quantity;
    const createdRally=await rallyCall("create",{target_type:"resource_node",target_id:rallyNode.id,troops:{militia:1}});
    assert.equal(createdRally.status,201);
    const rallyId=createdRally.data.rally_id;
    assert.match(rallyId,/^[0-9a-f-]{36}$/i);
    const gatheringRally=await rallyCall("world");
    assert.ok(gatheringRally.data.rallies.some(rally=>rally.id===rallyId&&rally.status==="gathering"));
    assert.equal(gatheringRally.data.nodes.find(node=>node.id===rallyNode.id).reserved_by_rally,rallyId);
    await command([...common,"execute","clash-of-izzy-beta-db","--local","--persist-to",persist,"--command",
      "UPDATE rallies SET departure_time=unixepoch()-60,arrival_time=unixepoch()-1 WHERE id='"+rallyId+"'"]);
    const occupiedRally=await rallyCall("world");
    assert.ok(occupiedRally.data.nodes.find(node=>node.id===rallyNode.id).is_mine,"beta map resolves the rally without cron");
    assert.ok(!occupiedRally.data.rallies.some(rally=>rally.id===rallyId));
    const readyNode=occupiedRally.data.nodes.find(node=>node.id===rallyNode.id);
    assert.equal(readyNode.collection_amount,5000000);
    assert.equal(readyNode.max_resources,5000000);
    assert.equal(readyNode.collection_ready_at,readyNode.server_time);
    const competingCollections=await Promise.all([rallyCall("collect",{node_id:rallyNode.id}),rallyCall("collect",{node_id:rallyNode.id})]);
    assert.deepEqual(competingCollections.map(response=>response.status).sort(),[200,409]);
    assert.equal(competingCollections.find(response=>response.status===200).data.collected,5000000);
    const exhausted=(await rallyCall("world")).data.nodes.find(node=>node.id===rallyNode.id);
    assert.equal(exhausted.collection_amount,0);
    assert.ok(exhausted.collection_ready_at>exhausted.server_time);
    assert.equal((await rallyCall("recall",{node_id:rallyNode.id})).data.returned,1);
    const rallyArmyAfter=(await getStateFor(cookie,start.data.token)).troops.find(unit=>unit.unit_type==="militia"&&unit.tier===1).quantity;
    assert.equal(rallyArmyAfter,rallyArmyBefore);
    // An occupied, ready node may be harvested and released in one transaction.
    const nextNode=(await rallyCall("world")).data.nodes.find(node=>!node.occupied_by&&!node.reserved_by_rally&&node.collection_amount===5000000&&node.id!==rallyNode.id);
    assert.ok(nextNode);
    assert.equal((await rallyCall("occupy",{node_id:nextNode.id,troops:{militia:1}})).status,200);
    const combined=await Promise.all([rallyCall("collect-return",{node_id:nextNode.id}),rallyCall("collect-return",{node_id:nextNode.id})]);
    assert.equal(combined.filter(result=>result.status===200).length,1);
    assert.ok(combined.some(result=>[403,409].includes(result.status)));
    const receipt=combined.find(result=>result.status===200).data;
    assert.equal(receipt.collected,5000000);
    assert.equal(receipt.returned,1);
    const released=(await rallyCall("world")).data.nodes.find(node=>node.id===nextNode.id);
    assert.equal(released.collection_amount,0);
    assert.ok(!released.occupied_by&&!released.reserved_by_rally);
    assert.equal((await getStateFor(cookie,start.data.token)).troops.find(unit=>unit.unit_type==="militia"&&unit.tier===1).quantity,rallyArmyBefore);

    // Two authenticated Chromium WebSockets, one legacy and one sharded, must
    // receive a data-free invalidation from a real committed alliance action.
    const firstRealm=await getStateFor(cookie,start.data.token);
    const claimTarget=firstRealm.territories.find(t=>t.territory_kind!=="castle"&&t.territory_kind!=="throne"&&!String(t.territory_key).startsWith("royal_throne_")&&t.owner_kingdom_id==null&&t.alliance_id==null);
    const castleTarget=firstRealm.territories.find(t=>t.territory_kind==="castle");
    assert.ok(claimTarget&&castleTarget,"valid resource and prohibited castle targets exist");
    const leaderId=Number(start.data.state.kingdom.id);
    assert.ok(Number.isSafeInteger(leaderId)&&leaderId>0);
    await command([...common,"execute","clash-of-izzy-beta-db","--local","--persist-to",persist,"--command",
      "UPDATE alliances SET shared_food=shared_food+2000,shared_wood=shared_wood+2000 WHERE id=(SELECT alliance_id FROM alliance_members WHERE kingdom_id="+leaderId+")"]);
    assert.equal((await actionFor(cookie,start.data.token,{type:"alliance_claim_territory",territoryId:castleTarget.id})).status,409);
    const {chromium:realtimeChromium}=await import("@playwright/test");
    const realtimeBrowser=await realtimeChromium.launch({headless:true});
    try{
      async function attach(sessionCookie,gameToken,sharded){
        const ctx=await realtimeBrowser.newContext();
        const [name,value]=sessionCookie.split("=");
        // Playwright derives Secure from the cookie URL, even with secure:true.
        // Register the host-only Secure cookie using an HTTPS URL; Chromium
        // treats HTTP loopback as trustworthy. The real WS still uses the beta gate.
        await ctx.addCookies([{name,value,url:base.replace(/^http:/,"https:")+"/",secure:true,httpOnly:true,sameSite:"Lax"}]);
        assert.ok((await ctx.cookies()).some(c=>c.name===name&&c.value===value&&c.secure&&c.httpOnly&&c.path==="/"),"browser retains the secure beta session");
        const page=await ctx.newPage();
        await page.goto(base+"/api/health");
        const headers={Cookie:sessionCookie,Authorization:"Bearer "+gameToken};
        if(sharded)headers["X-COI-Shard-Support"]="1";
        const ticketResponse=await fetch(base+"/api/realtime/eldoria/ticket",{method:"POST",headers,signal:AbortSignal.timeout(10000)});
        assert.equal(ticketResponse.status,201);
        const ticket=await ticketResponse.json();
        if(sharded)assert.ok(Number.isSafeInteger(ticket.room));
        const wsUrl=base.replace(/^http/,"ws")+"/api/realtime/eldoria"+(sharded?"?room="+ticket.room:"");
        await page.evaluate(({wsUrl,ticket})=>new Promise((resolve,reject)=>{
          const ws=new WebSocket(wsUrl,["coi-eldoria","coi-ticket."+ticket]);
          window.__coiTestSocket=ws;
          window.__coiTestPackets=[];
          const timer=setTimeout(()=>reject(new Error("WebSocket connect timeout")),10000);
          ws.addEventListener("message",event=>{
            const packet=JSON.parse(event.data);
            window.__coiTestPackets.push(packet);
            if(packet.type==="connected"){clearTimeout(timer);resolve();}
          });
          ws.addEventListener("error",()=>{clearTimeout(timer);reject(new Error("WebSocket handshake failed"));});
          ws.addEventListener("close",()=>{clearTimeout(timer);reject(new Error("WebSocket closed"));});
        }),{wsUrl,ticket:ticket.ticket});
        return page;
      }
      const [legacySocket,shardedSocket]=await Promise.all([attach(cookie,start.data.token,false),attach(claimedCookie,second.data.token,true)]);
      const claim=await actionFor(cookie,start.data.token,{type:"alliance_claim_territory",territoryId:claimTarget.id});
      assert.equal(claim.status,200,"valid alliance claim commits");
      for(const page of [legacySocket,shardedSocket]){
        await page.waitForFunction(()=>window.__coiTestPackets.some(p=>p.type==="world_changed"),null,{timeout:15000});
        const invalidation=await page.evaluate(()=>window.__coiTestPackets.find(p=>p.type==="world_changed"));
        assert.deepEqual(invalidation,{type:"world_changed"},"invalidation contains no private state");
      }
      const refreshed=await getStateFor(cookie,start.data.token);
      const refreshedMember=await getStateFor(claimedCookie,second.data.token);
      assert.ok(refreshed.alliance?.id,"claiming alliance exists");
      for(const snapshot of [refreshed,refreshedMember]){
        const territory=snapshot.territories.find(t=>t.id===claimTarget.id);
        assert.equal(territory?.alliance_id,refreshed.alliance.id,"both authenticated clients see the persisted controlling alliance");
        assert.equal(territory?.controlling_alliance_tag,refreshed.alliance.tag,"public tag matches controlling alliance");
      }
      console.log("Beta realtime passed: real legacy and sharded sockets received committed alliance change.");
    }finally{await realtimeBrowser.close();}


    // Exercise the previously untested attack branch with the second realm.
    const attackerBefore = await getStateFor(claimedCookie,second.data.token);
    const powerCrystalCount = state => {
      assert.ok(Array.isArray(state.inventoryItems), "server inventory is present");
      const quantity = Number(state.inventoryItems.find(item => item.item_key === "power_crystal")?.quantity ?? 0);
      assert.ok(Number.isSafeInteger(quantity) && quantity >= 0, "valid crystal balance");
      return quantity;
    };
    const fragmentBalances=state=>Object.fromEntries(Object.entries(state.equipmentFragments).map(([rarity,row])=>[rarity,Number(row.balance)]));
    const fragmentsBefore=fragmentBalances(attackerBefore);
    const crystalsBefore = powerCrystalCount(attackerBefore);
    const neutral = attackerBefore.territories.find(t => !t.owner_kingdom_id &&
      t.territory_kind !== "castle" && t.territory_kind !== "throne" &&
      !String(t.territory_key).startsWith("royal_throne_"));
    assert.ok(neutral,"PvE target exists");
    const attackArmy = 10;
    const attack = await actionFor(claimedCookie,second.data.token,
      {type:"march",marchType:"attack",targetId:neutral.id,units:{militia:attackArmy}});
    assert.equal(attack.status,200,"PvE attack dispatch");
    const activeAttack = attack.data.state.marches.find(m=>m.status==="marching"&&m.march_type==="attack");
    assert.ok(activeAttack,"PvE march exists");
    assert.equal(militiaCount(attack.data.state),militiaCount(attackerBefore)-attackArmy);
    const attackId=Number(activeAttack.id);
    assert.ok(Number.isSafeInteger(attackId)&&attackId>0);
    await command([...common,"execute","clash-of-izzy-beta-db","--local",
      "--persist-to",persist,"--command",
      "UPDATE marches SET arrives_at=datetime('now','-1 minute') WHERE id="+attackId+
      " AND kingdom_id="+Number(second.data.state.kingdom.id)+" AND status='marching'"]);
    await Promise.all([getStateFor(claimedCookie,second.data.token),getStateFor(claimedCookie,second.data.token)]);
    const resolvedAttack = await getStateFor(claimedCookie,second.data.token);
    assert.ok(!resolvedAttack.marches.some(m=>Number(m.id)===attackId&&m.status==="marching"));
    const previousReports=new Set(attackerBefore.battleReports.map(r=>r.id));
    const newReports=resolvedAttack.battleReports.filter(r=>!previousReports.has(r.id));
    assert.equal(newReports.length,1,"concurrent resolution creates exactly one battle report");
    const report=newReports[0];
    assert.equal(report.battle_type,"territory_pve");
    const losses=JSON.parse(report.losses_json||"{}");
    const lost=Number(losses.militia||0);
    assert.ok(Number.isInteger(lost)&&lost>=0&&lost<=attackArmy);
    assert.equal(militiaCount(resolvedAttack),militiaCount(attackerBefore)-lost,
      "survivors return once and casualties are conserved");
    const rewards=JSON.parse(report.rewards_json||"{}");
    assert.equal(typeof rewards.territoryCaptured,"boolean");
    assert.ok(Number.isInteger(rewards.criticalHits)&&rewards.criticalHits>=0);
    assert.equal(powerCrystalCount(resolvedAttack), crystalsBefore + (rewards.territoryCaptured ? 1 : 0),
      "only a successful capture grants exactly one power crystal");
    const expectedFragments={...fragmentsBefore};
    if(rewards.territoryCaptured){
      const level=Number(neutral.level),rarity=level>=20?"lendario":level>=12?"epico":level>=6?"raro":"comum";
      assert.deepEqual(rewards.equipmentFragments,{rarity,quantity:1});
      expectedFragments[rarity]+=1;
    }else assert.equal(rewards.equipmentFragments,undefined);
    assert.deepEqual(fragmentBalances(resolvedAttack),expectedFragments,"only actual capture awards its fragment");
    const repeated=await getStateFor(claimedCookie,second.data.token);
    assert.deepEqual(fragmentBalances(repeated),expectedFragments,"replay does not award another fragment");
    assert.equal(repeated.battleReports.filter(r=>!previousReports.has(r.id)).length,1);
    assert.equal(militiaCount(repeated),militiaCount(resolvedAttack));
    assert.equal(powerCrystalCount(repeated), powerCrystalCount(resolvedAttack),
      "repeated state reads cannot grant another crystal");
    console.log("Beta PvE attack passed: real combat resolution, one report, conserved troops and no duplicate return.");

    // Regression: a historical victory must not pay for a newly cancelled march.
    // Seed only the disposable local D1, using a different realm and neutral target.
    const cancelBefore = await getStateFor(cookie,start.data.token);
    const cancelTarget = cancelBefore.territories.find(t => !t.owner_kingdom_id &&
      Number(t.id) !== Number(neutral.id) && t.territory_kind !== "castle" &&
      t.territory_kind !== "throne" && !String(t.territory_key).startsWith("royal_throne_"));
    assert.ok(cancelTarget, "second neutral territory exists");
    assert.ok(militiaCount(cancelBefore) >= 1);
    const cancelKingdom = Number(cancelBefore.kingdom.id);
    const otherKingdom = Number(second.data.state.kingdom.id);
    const cancelTargetId = Number(cancelTarget.id);
    const sourceReportId = Number(report.id);
    for (const id of [cancelKingdom, otherKingdom, cancelTargetId, sourceReportId]) {
      assert.ok(Number.isSafeInteger(id) && id > 0);
    }
    const cancelDispatch = await actionFor(cookie,start.data.token,
      {type:"march",marchType:"attack",targetId:cancelTarget.id,units:{militia:1}});
    assert.equal(cancelDispatch.status,200);
    const cancelMarch = cancelDispatch.data.state.marches.find(m =>
      m.status === "marching" && m.march_type === "attack");
    assert.ok(cancelMarch);
    const cancelMarchId = Number(cancelMarch.id);
    assert.ok(Number.isSafeInteger(cancelMarchId) && cancelMarchId > 0);
    assert.equal(militiaCount(cancelDispatch.data.state),militiaCount(cancelBefore)-1);
    // Historical report and newly occupied target simulate a contested territory.
    await command([...common,"execute","clash-of-izzy-beta-db","--local","--persist-to",persist,"--command",
      "INSERT INTO battle_reports(attacker_kingdom_id,winner_kingdom_id,territory_id,battle_type,attacker_power,defender_power,losses_json,rewards_json,battle_log,replay_json) "+
      "SELECT "+cancelKingdom+","+cancelKingdom+","+cancelTargetId+",battle_type,attacker_power,defender_power,'{}',json_object('territoryCaptured',json('true'),'criticalHits',0),'[]','{}' "+
      "FROM battle_reports WHERE id="+sourceReportId+"; "+
      "UPDATE world_territories SET owner_kingdom_id="+otherKingdom+" WHERE id="+cancelTargetId+" AND owner_kingdom_id IS NULL;"]);
    const seeded = await getStateFor(cookie,start.data.token);
    const oldIds = new Set(cancelBefore.battleReports.map(r=>r.id));
    const historical = seeded.battleReports.filter(r=>!oldIds.has(r.id));
    assert.equal(historical.length,1,"exactly one synthetic historical victory");
    assert.equal(Number(historical[0].winner_kingdom_id),cancelKingdom);
    assert.equal(Number(seeded.territories.find(t=>Number(t.id)===cancelTargetId).owner_kingdom_id),otherKingdom);
    assert.equal(powerCrystalCount(seeded),powerCrystalCount(cancelBefore));
    await command([...common,"execute","clash-of-izzy-beta-db","--local","--persist-to",persist,"--command",
      "UPDATE marches SET arrives_at=datetime('now','-1 minute') WHERE id="+cancelMarchId+
      " AND kingdom_id="+cancelKingdom+" AND status='marching'"]);
    await Promise.all([getStateFor(cookie,start.data.token),getStateFor(cookie,start.data.token)]);
    const cancelled = await getStateFor(cookie,start.data.token);
    const seededIds = new Set(seeded.battleReports.map(r=>r.id));
    const cancelledReports = cancelled.battleReports.filter(r=>!seededIds.has(r.id));
    assert.equal(cancelledReports.length,1,"cancelled attack resolves exactly once");
    assert.equal(cancelledReports[0].winner_kingdom_id,null);
    assert.deepEqual(JSON.parse(cancelledReports[0].rewards_json),
      {territoryCaptured:false,criticalHits:0});
    assert.equal(powerCrystalCount(cancelled),powerCrystalCount(cancelBefore),
      "historical victory cannot grant a crystal for this cancelled attack");
    assert.equal(militiaCount(cancelled),militiaCount(cancelBefore),"cancelled troops return once");
    assert.ok(!cancelled.marches.some(m=>Number(m.id)===cancelMarchId&&m.status==="marching"));
    assert.deepEqual(fragmentBalances(cancelled),fragmentBalances(cancelBefore),"cancelled attack cannot grant fragments");
    const cancelledAgain = await getStateFor(cookie,start.data.token);
    assert.deepEqual(fragmentBalances(cancelledAgain),fragmentBalances(cancelBefore));
    assert.equal(powerCrystalCount(cancelledAgain),powerCrystalCount(cancelled));
    assert.equal(militiaCount(cancelledAgain),militiaCount(cancelled));
    console.log("Beta historical victory regression passed: cancelled attack returns troops without credit.");

    // Gathering credits must agree with the persistent resource ledger, not passive income.
    const gatherBefore = await getStateFor(cookie,start.data.token);
    const gatherTarget = gatherBefore.territories.find(t =>
      !t.owner_kingdom_id && t.territory_kind !== "castle" &&
      !String(t.territory_key).startsWith("royal_throne_") &&
      ["food","wood","stone","iron"].includes(t.resource_type));
    assert.ok(gatherTarget,"neutral gathering node exists");
    const gatherKingdom = Number(gatherBefore.kingdom.id);
    assert.ok(Number.isSafeInteger(gatherKingdom)&&gatherKingdom>0);
    const gatherRate = 5000000;
    assert.equal(gatherBefore.worldGatherFixedAmount,gatherRate);
    assert.equal(gatherBefore.buildingUpgradeOptions.castle.nextLevel,Number(gatherBefore.kingdom.castle_level)+1);
    assert.ok(gatherBefore.buildingUpgradeOptions.castle.cost.wood>0);
    const readGatherLedger = async () => {
      const raw = await command([...common,"execute","clash-of-izzy-beta-db","--local",
        "--persist-to",persist,"--json","--command",
        "SELECT COUNT(*) AS entries, COALESCE(SUM(amount),0) AS total FROM resource_ledger "+
        "WHERE kingdom_id="+gatherKingdom+" AND resource='"+gatherTarget.resource_type+
        "' AND reason='coleta por marcha'"]);
      const output=JSON.parse(raw.trim());
      assert.equal(output.length,1);
      assert.equal(output[0].success,true);
      return output[0].results[0];
    };
    const ledgerBefore=await readGatherLedger();
    const gather=await actionFor(cookie,start.data.token,
      {type:"march",marchType:"gather",targetId:gatherTarget.id,units:{militia:1}});
    assert.equal(gather.status,200);
    const gatherMarch=gather.data.state.marches.find(m=>m.status==="marching"&&m.march_type==="gather");
    assert.ok(gatherMarch);
    const gatherId=Number(gatherMarch.id);
    assert.ok(Number.isSafeInteger(gatherId)&&gatherId>0);
    assert.equal(militiaCount(gather.data.state),militiaCount(gatherBefore)-1);
    await command([...common,"execute","clash-of-izzy-beta-db","--local",
      "--persist-to",persist,"--command",
      "UPDATE marches SET arrives_at=datetime('now','-1 minute') WHERE id="+gatherId+
      " AND kingdom_id="+gatherKingdom+" AND status='marching'"]);
    await Promise.all([getStateFor(cookie,start.data.token),getStateFor(cookie,start.data.token)]);
    const gathered=await getStateFor(cookie,start.data.token);
    assert.equal(militiaCount(gathered),militiaCount(gatherBefore));
    assert.equal(powerCrystalCount(gathered),powerCrystalCount(gatherBefore)+1);
    assert.ok(!gathered.marches.some(m=>Number(m.id)===gatherId&&m.status==="marching"));
    const ledgerAfter=await readGatherLedger();
    assert.equal(Number(ledgerAfter.entries),Number(ledgerBefore.entries)+1);
    assert.equal(Number(ledgerAfter.total),Number(ledgerBefore.total)+gatherRate);
    const gatherReceipt=(latest,id)=>latest.recentEvents.filter(e=>e.event_type==="territory_gathered")
      .map(e=>JSON.parse(e.payload_json)).find(e=>e.marchId===id);
    assert.deepEqual(gatherReceipt(gathered,gatherId),{marchId:gatherId,resource:gatherTarget.resource_type,amount:gatherRate});
    const gatheredAgain=await getStateFor(cookie,start.data.token);
    assert.equal(powerCrystalCount(gatheredAgain),powerCrystalCount(gathered));
    assert.equal(militiaCount(gatheredAgain),militiaCount(gathered));
    assert.deepEqual(await readGatherLedger(),ledgerAfter,"repeated reads cannot duplicate ledger credit");
    console.log("Beta gathering passed: exact ledger credit, one crystal and returned troops.");

    // A neutral resource node can be captured while a gathering march is in flight.
    const occupiedBefore=await getStateFor(cookie,start.data.token);
    const occupiedGather=await actionFor(cookie,start.data.token,
      {type:"march",marchType:"gather",targetId:gatherTarget.id,units:{militia:1}});
    assert.equal(occupiedGather.status,200);
    const occupiedMarch=occupiedGather.data.state.marches.find(m=>m.status==="marching"&&m.march_type==="gather");
    assert.ok(occupiedMarch);
    const occupiedMarchId=Number(occupiedMarch.id);
    const occupiedTargetId=Number(gatherTarget.id);
    for(const id of [occupiedMarchId,occupiedTargetId,otherKingdom])assert.ok(Number.isSafeInteger(id)&&id>0);
    await command([...common,"execute","clash-of-izzy-beta-db","--local",
      "--persist-to",persist,"--command",
      "UPDATE world_territories SET owner_kingdom_id="+otherKingdom+" WHERE id="+occupiedTargetId+
      " AND owner_kingdom_id IS NULL; UPDATE marches SET arrives_at=datetime('now','-1 minute') WHERE id="+occupiedMarchId+
      " AND kingdom_id="+gatherKingdom+" AND status='marching'"]);
    await Promise.all([getStateFor(cookie,start.data.token),getStateFor(cookie,start.data.token)]);
    const occupiedAfter=await getStateFor(cookie,start.data.token);
    assert.equal(Number(occupiedAfter.territories.find(t=>Number(t.id)===occupiedTargetId).owner_kingdom_id),otherKingdom);
    assert.equal(militiaCount(occupiedAfter),militiaCount(occupiedBefore),"troops return from occupied gathering node");
    assert.equal(powerCrystalCount(occupiedAfter),powerCrystalCount(occupiedBefore),"occupied node grants no crystal");
    assert.deepEqual(await readGatherLedger(),ledgerAfter,"occupied node grants no resource credit");
    assert.equal(gatherReceipt(occupiedAfter,occupiedMarchId)?.amount,0);
    assert.ok(!occupiedAfter.marches.some(m=>Number(m.id)===occupiedMarchId&&m.status==="marching"));
    console.log("Beta occupied gathering regression passed: no foreign territory credit, troops returned.");





    // Exercise competing queue mutations against the real local Worker and D1.
    // Only the disposable realm is funded; production and beta remote D1 are untouched.
    const queueRealm = Number(start.data.state.kingdom.id);
    assert.ok(Number.isSafeInteger(queueRealm) && queueRealm > 0);
    const localSql = async sql => command([...common,"execute","clash-of-izzy-beta-db","--local",
      "--persist-to",persist,"--command",sql]);
    {
    const readHunt = async()=>{
      const result=await http(base,"/api/game/world-monsters",{cookie,bearer:start.data.token});
      assert.equal(result.status,200);
      return result.data;
    };
    const huntBefore=await readHunt();
    const [wolf,boar]=huntBefore.monsters;
    const huntOrder=(monster)=>({type:"march",marchType:"hunt",targetId:monster.id,generation:monster.generation,requestId:randomUUID(),units:{militia:3}});
    const sendHunt=body=>actionFor(cookie,start.data.token,body);
    assert.equal((await sendHunt(huntOrder(boar))).status,409,"higher levels require a previous victory");
    assert.equal((await sendHunt(huntOrder({...wolf,id:wolf.id+6}))).status,404,"creatures in other worlds cannot be targeted");
    const huntArmy=militiaCount(await getStateFor(cookie,start.data.token));
    const completeHunt=async id=>{
      assert.ok(Number.isSafeInteger(id)&&id>0);
      await localSql("UPDATE marches SET arrives_at=datetime('now','-1 minute') WHERE id="+id+" AND kingdom_id="+queueRealm);
      await Promise.all([getStateFor(cookie,start.data.token),getStateFor(cookie,start.data.token)]);
      const after=await getStateFor(cookie,start.data.token);
      assert.equal(militiaCount(after),huntArmy);
      return after.marches.find(m=>m.id===id);
    };
    const wound=await sendHunt(huntOrder(wolf));
    assert.equal(wound.status,200,JSON.stringify(wound.data).slice(0,300));
    const woundMarch=wound.data.state.marches.find(m=>m.march_type==="hunt"&&m.status==="marching");
    assert.deepEqual([(await completeHunt(woundMarch.id)).hunt_outcome,(await readHunt()).monsters[0].hp],
      ["wounded",wolf.hp-Math.floor(huntBefore.progress.unitDamage.militia*3*(1+huntBefore.progress.attackBonusPercent/100))]);

    await localSql("UPDATE world_monsters SET hp=6 WHERE id="+wolf.id);
    const order=huntOrder(wolf);
    const sent=await Promise.all([sendHunt(order),sendHunt(order)]);
    for (const result of sent) assert.equal(result.status,200,JSON.stringify(result.data).slice(0,300));
    const huntMarch=sent[0].data.state.marches.find(m=>m.march_type==="hunt"&&m.status==="marching");
    assert.equal(sent[1].data.state.marches.find(m=>m.march_type==="hunt"&&m.status==="marching").id,huntMarch.id);
    assert.equal((await sendHunt({...order,units:{militia:4}})).status,409);
    assert.equal(militiaCount(sent[1].data.state),huntArmy-3);
    assert.equal((await readHunt()).progress.energy,100,"two hunts spend energy once each despite duplicate dispatch");
    const victory=await completeHunt(huntMarch.id);
    assert.deepEqual([victory.hunt_outcome,victory.hunt_damage],["victory",6]);
    const afterHunt=await readHunt();
    assert.equal(afterHunt.progress.unlockedLevel,boar.level);
    assert.equal(afterHunt.monsters[0].hp,0);
    const huntRewards=await command([...common,"execute","clash-of-izzy-beta-db","--local","--persist-to",persist,"--json","--command",
      "SELECT resource,amount FROM resource_ledger WHERE kingdom_id="+queueRealm+" AND reason='caça de Eldoria' ORDER BY resource"]);
    assert.deepEqual(JSON.parse(huntRewards)[0].results,[{resource:"food",amount:180},{resource:"wood",amount:120}]);

    const raced=await sendHunt(huntOrder(boar));
    assert.equal(raced.status,200,JSON.stringify(raced.data).slice(0,300));
    const racedMarch=raced.data.state.marches.find(m=>m.march_type==="hunt"&&m.status==="marching");
    await localSql("UPDATE world_monsters SET generation=generation+1 WHERE id="+boar.id);
    assert.equal((await completeHunt(racedMarch.id)).hunt_outcome,"unavailable");
    assert.equal((await readHunt()).progress.energy,100,"an obsolete target refunds the reserved energy");
    await localSql("UPDATE world_monsters SET respawn_at=unixepoch()-1 WHERE id="+wolf.id);
    const restored=(await readHunt()).monsters[0];
    assert.deepEqual([restored.generation,restored.hp],[wolf.generation+1,wolf.max_hp]);
    assert.equal((await sendHunt(huntOrder(wolf))).status,409,"an obsolete target cannot launch a new march");
    console.log("Beta monster hunt passed: realm isolation, wounds, idempotent dispatch, reward, progression, respawn and refund.");
    }

    // Real D1/API skin ownership, replay and concurrent selection. No purchase.
    await localSql("INSERT OR IGNORE INTO player_skins(player_id,skin_id) SELECT k.player_id,s.id FROM kingdoms k CROSS JOIN skins s WHERE k.id="+queueRealm+" ORDER BY s.id LIMIT 1");
    const skinBefore=await getStateFor(cookie,start.data.token);
    const ownedSkin=Number(skinBefore.castleSkins[0]?.id);
    assert.ok(Number.isSafeInteger(ownedSkin)&&ownedSkin>0);
    const chooseSkin=skinId=>actionFor(cookie,start.data.token,{type:"castle_skin_equip",skinId});
    const badSkin=await chooseSkin(9007199254740991);
    assert.equal(badSkin.status,404);
    const equippedRace=await Promise.all([chooseSkin(ownedSkin),chooseSkin(ownedSkin)]);
    assert.ok(equippedRace.every(r=>r.status===200),"duplicate equip is idempotent");
    const skinEquipped=await getStateFor(cookie,start.data.token);
    assert.equal(Number(skinEquipped.kingdom.equipped_skin_id),ownedSkin);
    const eventCount=(snapshot,type)=>snapshot.recentEvents.filter(e=>e.event_type===type).length;
    assert.equal(eventCount(skinEquipped,"castle_skin_equipped"),eventCount(skinBefore,"castle_skin_equipped")+1);
    const removeRace=await Promise.all([chooseSkin(null),chooseSkin(null)]);
    assert.ok(removeRace.every(r=>r.status===200));
    const skinRemoved=await getStateFor(cookie,start.data.token);
    assert.equal(skinRemoved.kingdom.equipped_skin_id,null);
    assert.equal(eventCount(skinRemoved,"castle_skin_unequipped"),eventCount(skinEquipped,"castle_skin_unequipped")+1);
    assert.ok(skinRemoved.castleSkins.some(s=>Number(s.id)===ownedSkin),"unequip preserves ownership");
    // Synthetic ownership only in the disposable D1: verify progress follows the individual dragon.
    const dragonBeforeSwitch=await getStateFor(cookie,start.data.token);
    const originalDragon=dragonBeforeSwitch.dragon;
    await localSql("INSERT INTO kingdom_dragons(kingdom_id,dragon_key,source) VALUES("+queueRealm+",'mist_talon','game')");
    const switchTo=key=>actionFor(cookie,start.data.token,{type:"dragon_equip",dragonKey:key});
    const swapped=await switchTo("mist_talon");
    assert.equal(swapped.status,200);
    assert.equal(Number(swapped.data.state.dragon.level),1);
    assert.equal(Number(swapped.data.state.dragon.bond),1);
    assert.equal(Number(swapped.data.state.dragonCollection.find(x=>x.key===originalDragon.dragon_key).level),Number(originalDragon.level));
    const staleDragon=await actionFor(cookie,start.data.token,{type:"dragon_upgrade",dragonKey:originalDragon.dragon_key,expectedLevel:Number(originalDragon.level)});
    assert.equal(staleDragon.status,409);
    const restored=await switchTo(originalDragon.dragon_key);
    assert.equal(restored.status,200);
    assert.equal(Number(restored.data.state.dragon.level),Number(originalDragon.level));
    assert.equal(Number(restored.data.state.dragon.bond),Number(originalDragon.bond));
    assert.equal(Number(restored.data.state.dragon.experience),Number(originalDragon.experience));
    // Real API collection returns the passive for each individually persisted creature.
    assert.equal(restored.data.state.dragonCollection.find(x=>x.key===originalDragon.dragon_key).elementalSkill.rank,0);
    assert.equal(swapped.data.state.dragonCollection.find(x=>x.key==="mist_talon").elementalSkill.nextMilestone,20);
    console.log("Beta individual dragon progression passed: switch and restore without transferring progress.");
    const siteBefore=await getStateFor(cookie,start.data.token);
    const sitePos={type:"city_special_position",building:"dragon_nest",gridX:22,gridZ:22,fromX:null,fromZ:null};
    const siteRace=await Promise.all([actionFor(cookie,start.data.token,sitePos),actionFor(cookie,start.data.token,{...sitePos,building:"summon_altar"})]);
    assert.deepEqual(siteRace.map(x=>x.status).sort((a,b)=>a-b),[200,409]);
    const siteAfter=await getStateFor(cookie,start.data.token);
    assert.equal(siteAfter.specialCityBuildings.length,1);
    const site=siteAfter.specialCityBuildings[0],farm=siteAfter.buildings.find(x=>x.building_type==="farm");
    assert.equal((await actionFor(cookie,start.data.token,{type:"city_layout_move",building:"farm",gridX:22,gridZ:22,fromX:Number(farm.position_x),fromZ:Number(farm.position_z)})).status,409);
    assert.equal((await actionFor(cookie,start.data.token,{...sitePos,building:site.building_type,gridX:23})).status,400);
    assert.equal((await actionFor(cookie,start.data.token,{...sitePos,building:site.building_type,gridX:-25,gridZ:-25,fromX:22,fromZ:22})).status,200);
    assert.equal((await actionFor(cookie,start.data.token,{...sitePos,building:site.building_type,gridX:0,gridZ:0,fromX:22,fromZ:22})).status,409);
    assert.equal((await getStateFor(claimedCookie,second.data.token)).specialCityBuildings.length,0);
    console.log("Beta special city placements passed: concurrent collision, normal building guard, CAS and ownership.");
    const countEvents = async type => {
      assert.ok(["research_started","research_upgraded","troop_training_started","troops_trained"].includes(type));
      const raw = await command([...common,"execute","clash-of-izzy-beta-db","--local",
        "--persist-to",persist,"--json","--command",
        "SELECT COUNT(*) AS n FROM kingdom_events WHERE kingdom_id="+queueRealm+" AND event_type='"+type+"'"]);
      const result = JSON.parse(raw.trim());
      assert.equal(result[0].success,true);
      return Number(result[0].results[0].n);
    };
    await localSql("UPDATE kingdoms SET wood=10000,food=10000,stone=10000,iron=10000 WHERE id="+queueRealm);
    const researchLevel = state => Number(state.research.find(row=>row.research_key==="economy")?.level||0);
    const initialResearch = await getStateFor(cookie,start.data.token);
    const researchStarts = await countEvents("research_started");
    const researchFinishes = await countEvents("research_upgraded");
    const researchRace = await Promise.all(Array.from({length:2},()=>actionFor(cookie,start.data.token,
      {type:"research",research:"economy"})));
    assert.deepEqual(researchRace.map(x=>x.status).sort((a,b)=>a-b),[200,409],
      "only one competing research action may reserve the single slot");
    const researchQueued = await getStateFor(cookie,start.data.token);
    const researchQueue = researchQueued.queues.filter(q=>q.queue_type==="research"&&q.status==="running");
    assert.equal(researchQueue.length,1);
    assert.equal(researchQueue[0].target_key,"economy");
    assert.equal(await countEvents("research_started"),researchStarts+1);
    await localSql("UPDATE kingdom_queues SET started_at='2000-01-01T00:00:00.000Z',completes_at='2000-01-01T00:01:00.000Z' WHERE kingdom_id="+queueRealm+
      " AND queue_type='research' AND status='running'");
    await Promise.all([getStateFor(cookie,start.data.token),getStateFor(cookie,start.data.token)]);
    const researchDone = await getStateFor(cookie,start.data.token);
    assert.equal(researchLevel(researchDone),researchLevel(initialResearch)+1);
    assert.equal(await countEvents("research_upgraded"),researchFinishes+1);
    assert.equal(researchDone.queues.filter(q=>q.queue_type==="research"&&q.status==="running").length,0);
    assert.equal(researchLevel(await getStateFor(cookie,start.data.token)),researchLevel(researchDone));
    assert.equal(await countEvents("research_upgraded"),researchFinishes+1);

    // New science requires completed economy and exact level, with the existing single research slot.
    const scienceBefore=await getStateFor(cookie,start.data.token);
    const scholarship=scienceBefore.academyScience.find(x=>x.key==="scholarship");
    assert.equal(scholarship.available,true);assert.equal(scholarship.level,0);
    assert.equal(scholarship.resourcesReady,true);
    assert.deepEqual(scholarship.nextCost,{wood:320,stone:220,iron:15});
    assert.deepEqual(scholarship.resourceShortfall,{wood:0,stone:0,iron:0});
    assert.equal((await actionFor(cookie,start.data.token,{type:"research",research:"field_logistics",expectedLevel:0})).status,409);
    const study={type:"research",research:"scholarship",expectedLevel:0};
    const scienceRace=await Promise.all([actionFor(cookie,start.data.token,study),actionFor(cookie,start.data.token,study)]);
    assert.deepEqual(scienceRace.map(x=>x.status).sort((a,b)=>a-b),[200,409]);
    await localSql("UPDATE kingdom_queues SET started_at='2000-01-01T00:00:00.000Z',completes_at='2000-01-01T00:01:00.000Z' WHERE kingdom_id="+queueRealm+" AND queue_type='research' AND status='running'");
    const scienceDone=await getStateFor(cookie,start.data.token);
    assert.equal(scienceDone.academyScience.find(x=>x.key==="scholarship").bonusPercent,1.5);
    assert.deepEqual(scienceDone.academyScience.find(x=>x.key==="scholarship").nextCost,{wood:640,stone:440,iron:30});
    assert.equal((await actionFor(cookie,start.data.token,study)).status,409);
    const lockedImperial=scienceDone.academyScience.find(x=>x.key==="imperial_attack");
    assert.equal(lockedImperial.unlockedMax,0);
    assert.equal(lockedImperial.available,false);
    assert.equal((await actionFor(cookie,start.data.token,{type:"research",research:"imperial_attack",expectedLevel:0})).status,409);
    const initialTraining = await getStateFor(cookie,start.data.token);
    assert.ok(Number(initialTraining.troopCapacity)-Number(initialTraining.armyCount)>=6,
      "synthetic kingdom has room for two small training batches");
    const trainingStarts = await countEvents("troop_training_started");
    const trainingFinishes = await countEvents("troops_trained");
    // Invalid client orders must not enqueue a default unit, clamp quantity, or debit resources.
    for(const order of [{unit:"militia"},{unit:"militia",quantity:0},{unit:"militia",quantity:-1},
      {unit:"militia",quantity:1.5},{unit:"militia",quantity:101},{unit:"militia",quantity:"3"},
      {quantity:3},{unit:"unknown",quantity:3}]){
      const rejected=await actionFor(cookie,start.data.token,{type:"train",...order});
      assert.equal(rejected.status,400,JSON.stringify(order));
    }
    assert.equal(await countEvents("troop_training_started"),trainingStarts);
    const afterInvalid=await getStateFor(cookie,start.data.token);
    assert.equal(afterInvalid.queues.filter(q=>q.queue_type==="training"&&q.status==="running").length,0);
    const trainingRace = await Promise.all(Array.from({length:3},()=>actionFor(cookie,start.data.token,
      {type:"train",unit:"militia",quantity:3})));
    const accepted = trainingRace.filter(x=>x.status===200).length;
    assert.ok(accepted>=1&&accepted<=2,"one or two slots can be reserved, never three");
    assert.ok(trainingRace.every(x=>[200,409].includes(x.status)),"all conflicting requests fail safely");
    const trainingQueued = await getStateFor(cookie,start.data.token);
    const activeTraining = trainingQueued.queues.filter(q=>q.queue_type==="training"&&q.status==="running");
    assert.equal(activeTraining.length,accepted);
    assert.equal(new Set(activeTraining.map(q=>q.queue_slot)).size,accepted);
    assert.equal(activeTraining.reduce((n,q)=>n+Number(q.quantity),0),accepted*3);
    assert.equal(await countEvents("troop_training_started"),trainingStarts+accepted);
    await localSql("UPDATE kingdom_queues SET started_at='2000-01-01T00:00:00.000Z',completes_at='2000-01-01T00:01:00.000Z' WHERE kingdom_id="+queueRealm+
      " AND queue_type='training' AND status='running'");
    await Promise.all([getStateFor(cookie,start.data.token),getStateFor(cookie,start.data.token)]);
    const trainingDone = await getStateFor(cookie,start.data.token);
    assert.equal(militiaCount(trainingDone),militiaCount(initialTraining)+accepted*3);
    assert.equal(trainingDone.queues.filter(q=>q.queue_type==="training"&&q.status==="running").length,0);
    assert.equal(await countEvents("troops_trained"),trainingFinishes+accepted);
    assert.equal(militiaCount(await getStateFor(cookie,start.data.token)),militiaCount(trainingDone));
    assert.equal(await countEvents("troops_trained"),trainingFinishes+accepted);
    console.log("Beta queue races passed: research once, training slot bounds and exactly-once completion.");

    // Real D1/Worker path: free fragment forge, compare-and-swap reinforcement and replay.
    await localSql("UPDATE kingdoms SET gold=10000,iron=10000 WHERE id="+queueRealm);
    const gearBefore=await getStateFor(cookie,start.data.token);
    const sword=gearBefore.equipment.find(e=>e.id==="iron_sword");
    assert.equal(sword.enhancement,0);
    const shardBefore=gearBefore.equipmentFragments.comum.balance;
    const forged=await actionFor(cookie,start.data.token,{type:"equipment_fragment_forge",rarity:"comum"});
    assert.equal(forged.status,200);
    assert.equal(forged.data.state.equipmentFragments.comum.balance,shardBefore+10);
    const enhance=()=>actionFor(cookie,start.data.token,{type:"equipment_enhance",itemId:"iron_sword",expectedEnhancement:0});
    const enhancementRace=await Promise.all([enhance(),enhance()]);
    assert.deepEqual(enhancementRace.map(x=>x.status).sort((a,b)=>a-b),[200,409]);
    const gearAfter=await getStateFor(cookie,start.data.token);
    const reinforced=gearAfter.equipment.find(e=>e.id==="iron_sword");
    assert.equal(reinforced.enhancement,1);
    assert.equal(reinforced.level,sword.level);
    assert.equal(reinforced.stats.attack,Number((sword.stats.attack*1.025).toFixed(4)));
    assert.equal(gearAfter.equipmentFragments.comum.balance,shardBefore);
    assert.equal((await enhance()).status,409,"replay cannot charge again");
    assert.equal((await getStateFor(cookie,start.data.token)).equipmentFragments.comum.balance,shardBefore);
    console.log("Beta equipment reinforcement passed: free forge, concurrent CAS, persisted stat and replay.");

    // Normal equipment level is separate from reinforcement and must also reject replay.
    const normalBefore=await getStateFor(cookie,start.data.token);
    const normalSword=normalBefore.equipment.find(e=>e.id==="iron_sword");
    const heroId=Number(normalBefore.heroes[0]?.id);
    assert.ok(Number.isSafeInteger(heroId)&&heroId>0,"starter hero available");
    assert.equal((await actionFor(cookie,start.data.token,{type:"equipment_upgrade",itemId:"iron_sword"})).status,400);
    const upgrade=()=>actionFor(cookie,start.data.token,{type:"equipment_upgrade",itemId:"iron_sword",expectedLevel:normalSword.level});
    const equip=()=>actionFor(cookie,start.data.token,{type:"equipment_equip",itemId:"iron_sword",heroId});
    const [upgradeA,upgradeB,equipped]=await Promise.all([upgrade(),upgrade(),equip()]);
    assert.deepEqual([upgradeA.status,upgradeB.status].sort((a,b)=>a-b),[200,409]);
    assert.equal(equipped.status,200);
    assert.equal((await upgrade()).status,409,"sequential replay must be rejected");
    const normalAfter=await getStateFor(cookie,start.data.token);
    const finalSword=normalAfter.equipment.find(e=>e.id==="iron_sword");
    assert.equal(finalSword.level,normalSword.level+1);
    assert.equal(finalSword.enhancement,normalSword.enhancement);
    const binding=normalAfter.heroEquipment.find(e=>e.item_key==="iron_sword");
    assert.equal(Number(binding?.hero_id),heroId);
    assert.equal(Number(binding?.level),finalSword.level);
    console.log("Beta normal equipment level and concurrent hero equip passed.");
    await localSql("UPDATE kingdoms SET gold=10000,iron=10000 WHERE id="+queueRealm);
    const extendedBefore=await getStateFor(cookie,start.data.token);
    const commanderId=Number(extendedBefore.activeCommanderHeroId);
    assert.ok(commanderId>0);
    const addedGear=[{"id":"eldoria_leather_leggings","slot":"leggings","bonus":"defense"},{"id":"eldoria_amber_amulet","slot":"amulet","bonus":"health"},{"id":"eldoria_bronze_insignia","slot":"insignia","bonus":"attack"}];
    for(const item of addedGear){
      const craft=()=>actionFor(cookie,start.data.token,{type:"equipment_craft",itemId:item.id});
      assert.equal((await craft()).status,200);
      assert.equal((await craft()).status,409);
      assert.equal((await actionFor(cookie,start.data.token,{type:"equipment_equip",itemId:item.id,heroId:commanderId})).status,200);
    }
    const extendedAfter=await getStateFor(cookie,start.data.token);
    for(const item of addedGear){
      assert.equal(extendedAfter.playerProfile.equippedSlots.find(s=>s.id===item.slot).item.id,item.id);
      assert.ok(extendedAfter.playerProfile.gearBonuses[item.bonus]>extendedBefore.playerProfile.gearBonuses[item.bonus]);
      assert.equal((await actionFor(cookie,start.data.token,{type:"equipment_unequip",itemId:item.id,heroId:commanderId})).status,200);
    }
    const extendedRemoved=await getStateFor(cookie,start.data.token);
    assert.deepEqual(extendedRemoved.playerProfile.gearBonuses,extendedBefore.playerProfile.gearBonuses);
    console.log("Eight-slot equipment: real D1 craft, duplicate rejection, equip, effective bonuses and removal passed.");

    // Synthetic fragments only: the production inventory is never touched.
    await localSql("UPDATE hero_inventory SET stars=1,fragments=100 WHERE kingdom_id="+queueRealm+" AND hero_key='kael_sunwarden'");
    const heroStars=state=>state.heroInventory.find(h=>h.hero_key==="kael_sunwarden");
    const beforeStars=heroStars(await getStateFor(cookie,start.data.token));
    assert.equal(beforeStars.stars,1);
    assert.equal(beforeStars.talent.rank,0);
    assert.equal(beforeStars.talent.role,"infantaria");
    assert.equal(beforeStars.talent.nextMilestone.stars,2);
    assert.equal(beforeStars.fragments_to_next,10);
    assert.equal(beforeStars.can_evolve,true);
    assert.equal((await actionFor(cookie,start.data.token,{type:"hero_evolve",hero:"kael_sunwarden"})).status,400);
    const evolve=()=>actionFor(cookie,start.data.token,{type:"hero_evolve",hero:"kael_sunwarden",expectedStars:1});
    const starRace=await Promise.all([evolve(),evolve()]);
    assert.deepEqual(starRace.map(x=>x.status).sort((a,b)=>a-b),[200,409]);
    assert.equal((await evolve()).status,409,"old star requests cannot debit again");
    const afterStars=heroStars(await getStateFor(cookie,start.data.token));
    assert.equal(afterStars.stars,2);
    assert.equal(afterStars.fragments,90);
    assert.equal(afterStars.fragments_to_next,20);
    assert.ok(afterStars.stats.attack>beforeStars.stats.attack);
    const maxStars=Number(afterStars.max_stars);
    assert.ok(Number.isSafeInteger(maxStars)&&maxStars>=2&&maxStars<=8);
    await localSql("UPDATE hero_inventory SET stars="+maxStars+",fragments=1000 WHERE kingdom_id="+queueRealm+" AND hero_key='kael_sunwarden'");
    const capped=heroStars(await getStateFor(cookie,start.data.token));
    assert.equal(capped.can_evolve,false);
    assert.equal(capped.fragments_to_next,null);
    assert.equal((await actionFor(cookie,start.data.token,{type:"hero_evolve",hero:"kael_sunwarden",expectedStars:maxStars})).status,409);
    assert.equal(heroStars(await getStateFor(cookie,start.data.token)).fragments,1000);
    console.log("Beta hero stars passed: exact cost, concurrent CAS, replay, stat increase and rarity cap.");
    await localSql("UPDATE kingdoms SET food=100000,wood=100000,stone=100000,iron=100000,gold=100000 WHERE id="+queueRealm);
    await localSql("UPDATE players SET gems=300 WHERE id=(SELECT player_id FROM kingdoms WHERE id="+queueRealm+")");
    const beforeMerchant=await getStateFor(cookie,start.data.token);
    const merchantAction=body=>actionFor(cookie,start.data.token,body);
    const {cycle,serverTime,refreshAt,exchangeOffers}=beforeMerchant.shop;
    assert.ok(serverTime<refreshAt);
    const exchange=exchangeOffers[0],rotating={type:"merchant_exchange",offerId:exchange.id};
    for(const order of [rotating,{type:"shop_buy",source:"merchant",item:beforeMerchant.shop.offers[0].id},{type:"hero_shop_buy",heroKey:"kael_sunwarden"}]){
      const expired=await merchantAction({...order,cycle:cycle-1});
      assert.equal(expired.status,409);
      assert.equal(expired.data.code,"MERCHANT_ROTATION_CHANGED");
    }
    const refreshed=await getStateFor(cookie,start.data.token);
    assert.equal(refreshed.shop.exchangeOffers.find(offer=>offer.id===exchange.id).stock,exchange.stock);
    assert.equal(refreshed.player.gems,beforeMerchant.player.gems);
    const traded=await merchantAction({...rotating,cycle});
    assert.equal(traded.status,200);
    assert.equal(traded.data.state.shop.exchangeOffers.find(offer=>offer.id===exchange.id).stock,exchange.stock-1);
    const protectedCastle=await merchantAction({type:"shop_buy",item:"shield_8h"});
    assert.equal(protectedCastle.status,409);
    const book=await merchantAction({type:"shop_buy",item:"hero_exp"});
    assert.equal(book.status,200);
    assert.equal(book.data.state.player.gems,100);
    const useBook=()=>merchantAction({type:"hero_use_exp_book",heroKey:"kael_sunwarden"});
    const bookRace=await Promise.all([useBook(),useBook()]);
    assert.deepEqual(bookRace.map(result=>result.status).sort((a,b)=>a-b),[200,409]);
    const afterBook=await getStateFor(cookie,start.data.token);
    assert.equal(afterBook.shop.inventory.find(item=>item.item_id==="hero_exp"),undefined);
    assert.ok(heroStars(afterBook).level>heroStars(beforeMerchant).level);
    assert.equal(afterBook.heroes.find(hero=>hero.hero_key==="kael_sunwarden").experience,heroStars(afterBook).experience);
    assert.equal((await useBook()).status,409);
    console.log("Beta merchant passed: stale rotations, persisted stock, unavailable shield and single-use experience book.");
    // Disposable D1 fixture: move five active militia to wounded, not new troops.
    await localSql("UPDATE kingdoms SET food=10000 WHERE id="+queueRealm);
    await localSql("UPDATE army_units SET quantity=quantity-5,wounded=wounded+5 WHERE kingdom_id="+queueRealm+" AND unit_type='militia' AND tier=1 AND quantity>=5");
    const beforeHeal=await getStateFor(cookie,start.data.token);
    const patient=beforeHeal.hospital.patients.find(x=>x.unit==="militia"&&x.tier===1);
    assert.ok(patient&&patient.wounded>=5);
    const heal={type:"hospital_heal",requestId:randomUUID(),unit:"militia",tier:1,quantity:5,expectedWounded:patient.wounded};
    const hospitalSnapshot=async()=>{
      const raw=await command([...common,"execute","clash-of-izzy-beta-db","--local",
        "--persist-to",persist,"--json","--command",
        "SELECT k.food,u.quantity,u.wounded,(SELECT COUNT(*) FROM kingdom_events e WHERE e.kingdom_id=k.id AND e.event_type='hospital_healed') AS receipts,"+
        "COALESCE((SELECT SUM(json_extract(e.payload_json,'$.food')) FROM kingdom_events e WHERE e.kingdom_id=k.id AND e.event_type='hospital_healed'),0) AS debits "+
        "FROM kingdoms k JOIN army_units u ON u.kingdom_id=k.id WHERE k.id="+queueRealm+" AND u.unit_type='militia' AND u.tier=1"]);
      return JSON.parse(raw.trim())[0].results[0];
    };
    // Suppress ambient production while comparing exact food balances.
    await localSql("UPDATE kingdoms SET last_production_at='9999-01-01T00:00:00.000Z' WHERE id="+queueRealm);
    const originalHospital=await hospitalSnapshot();
    const failHospitalSql=path.join(persist,"fail-hospital-local.sql");
    await writeFile(failHospitalSql,`CREATE TRIGGER fail_hospital_local BEFORE UPDATE OF wounded ON army_units
      WHEN OLD.kingdom_id=${queueRealm} AND OLD.unit_type='militia' AND OLD.tier=1 AND NEW.wounded<OLD.wounded
      BEGIN SELECT RAISE(ABORT,'synthetic hospital failure'); END;`);
    await command([...common,"execute","clash-of-izzy-beta-db","--local","--persist-to",persist,"--file",failHospitalSql]);
    try {
      assert.equal((await actionFor(cookie,start.data.token,heal)).status,500);
      assert.deepEqual(await hospitalSnapshot(),originalHospital,"failed heal rolls back food, troops and the receipt");
    } finally {
      await localSql("DROP TRIGGER fail_hospital_local");
    }
    const healRace=await Promise.all([actionFor(cookie,start.data.token,heal),actionFor(cookie,start.data.token,heal)]);
    assert.deepEqual(healRace.map(x=>x.status),[200,200]);
    assert.deepEqual(healRace.map(x=>x.data.replay).sort(),[false,true]);
    assert.deepEqual(healRace[0].data.receipt,healRace[1].data.receipt);
    const oneHeal=await hospitalSnapshot();
    assert.equal(oneHeal.quantity,originalHospital.quantity+5);
    assert.equal(oneHeal.wounded,originalHospital.wounded-5);
    assert.equal(oneHeal.receipts,originalHospital.receipts+1);
    assert.ok(oneHeal.debits>originalHospital.debits);
    assert.equal(originalHospital.food-oneHeal.food,oneHeal.debits-originalHospital.debits);
    const replayHeal=await actionFor(cookie,start.data.token,heal);
    assert.equal(replayHeal.status,200);
    assert.equal(replayHeal.data.replay,true);
    assert.deepEqual(replayHeal.data.receipt,healRace[0].data.receipt);
    const conflictHeal=await actionFor(cookie,start.data.token,{...heal,quantity:1});
    assert.equal(conflictHeal.status,409);
    assert.equal(conflictHeal.data.code,"IDEMPOTENCY_PAYLOAD_MISMATCH");
    assert.equal((await actionFor(cookie,start.data.token,{...heal,requestId:undefined})).status,400);
    assert.deepEqual(await hospitalSnapshot(),oneHeal,"repeating the request cannot debit food or heal troops again");
    await localSql("UPDATE army_units SET quantity=quantity-5,wounded=wounded+5 WHERE kingdom_id="+queueRealm+" AND unit_type='militia' AND tier=1");
    const replenishedHospital=await hospitalSnapshot();
    const replenishedReplay=await actionFor(cookie,start.data.token,heal);
    assert.equal(replenishedReplay.status,200);
    assert.equal(replenishedReplay.data.replay,true);
    assert.deepEqual(await hospitalSnapshot(),replenishedHospital,"new wounded troops must not make an old key executable");
    // Only the disposable local realm is changed to exercise expiry.
    await localSql("UPDATE hospital_heal_idempotency SET created_at='2000-01-01 00:00:00' WHERE kingdom_id="+queueRealm+" AND request_id='"+heal.requestId+"'");
    for(const payload of [heal,{...heal,quantity:1}]){
      const expired=await actionFor(cookie,start.data.token,payload);
      assert.equal(expired.status,410);
      assert.equal(expired.data.code,"HEAL_RECEIPT_EXPIRED");
      assert.equal(expired.data.completed_at,"2000-01-01T00:00:00Z");
    }
    assert.deepEqual(await hospitalSnapshot(),replenishedHospital,"expired receipt must not debit or credit again");
    const newHeal=await actionFor(cookie,start.data.token,{...heal,requestId:randomUUID()});
    assert.equal(newHeal.status,200);
    assert.equal(newHeal.data.replay,false);
    const twoHeals=await hospitalSnapshot();
    assert.equal(twoHeals.quantity,replenishedHospital.quantity+5);
    assert.equal(twoHeals.wounded,replenishedHospital.wounded-5);
    assert.equal(twoHeals.receipts,replenishedHospital.receipts+1);
    assert.equal(replenishedHospital.food-twoHeals.food,newHeal.data.receipt.food);
    assert.equal(twoHeals.debits-replenishedHospital.debits,newHeal.data.receipt.food);
    await localSql("UPDATE kingdoms SET last_production_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id="+queueRealm);
    const afterHeal=await getStateFor(cookie,start.data.token);
    assert.equal(afterHeal.hospital.wounded,beforeHeal.hospital.wounded-5);
    assert.equal(afterHeal.totalTroops,beforeHeal.totalTroops+5);
    assert.equal(afterHeal.armyCount,beforeHeal.armyCount);
    console.log("Beta hospital recovery passed: wounded to active, capacity conserved and replay returned original receipt.");

    const methods = await http(base, "/api/store/payment-methods", {cookie});
    assert.equal(methods.status, 200);
    assert.deepEqual(methods.data, {mercadoPago:false,nubankPix:false});
    const checkout = await http(base, "/api/store/checkout", {method:"POST",body:{},cookie});
    assert.equal(checkout.status, 503);
    assert.equal(checkout.data.code, "BETA_PAYMENTS_DISABLED");
    const world = await http(base, "/world.html", {cookie});
    assert.equal(world.status, 200, "world map from legacy game is available");
    const market = await http(base, "/market.html", {cookie});
    assert.equal(market.status, 200, "free resource market is available");

    // Use a real browser with a fresh synthetic invite; never contact external services.
    if (process.env.BETA_BROWSER_SMOKE === "1") {
      const { chromium, devices } = await import("@playwright/test");
      const browser = await chromium.launch({
        headless: true, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
      });
      try {
        const context = await browser.newContext({
          ...devices["Pixel 5"], serviceWorkers: "allow"
        });
        await context.route("**/*", route => {
          const url = new URL(route.request().url());
          return url.origin === base ? route.continue() : route.abort();
        });
        const pwaRegistrationAttempts = [];
        await context.exposeBinding("__betaRecordServiceWorkerRegistration", (_source, url) => {
          pwaRegistrationAttempts.push(String(url));
        });
        await context.addInitScript(() => {
          if (!navigator.serviceWorker) return;
          const register = navigator.serviceWorker.register.bind(navigator.serviceWorker);
          navigator.serviceWorker.register = (...args) => {
            window.__betaRecordServiceWorkerRegistration(args[0]);
            return register(...args);
          };
        });
        const page = await context.newPage();
        const localAssetErrors = [];
        page.on("response", response => {
          const url = new URL(response.url());
          if (url.origin === base && response.status() >= 400 &&
              (url.pathname.endsWith(".js") || url.pathname.endsWith(".css") ||
               url.pathname.startsWith("/assets/3d/") || url.pathname.startsWith("/vendor/three/"))) {
            localAssetErrors.push(response.status() + " " + url.pathname);
          }
        });
        await page.goto(base + "/kingdom.html");
        await page.waitForURL(base + "/beta-access.html");
        await page.evaluate(() => localStorage.setItem("coi_graphics_preference", "2d"));
        await page.locator("#code").fill(browserInvite);
        await page.locator("#submit").click();
        await page.waitForURL(base + "/kingdom.html");
        await page.locator("#game").waitFor({state:"visible", timeout:45_000});
        await page.waitForFunction(() => document.querySelector("#status")?.textContent.includes("Reino sincronizado"));
        await page.waitForFunction(() => window.__coiKingdomQuality?.tier === "2d");
        const firstToken = await page.evaluate(() => localStorage.getItem("coi_game_token"));
        assert.ok(firstToken, "browser persists the realm session");
        assert.ok(await page.locator("#city .building").count() > 0, "city controls render in lightweight mode");
        // Every real building resolves its contextual information even if the
        // low-end scene only displays the first nine touch targets.
        const roles=await page.evaluate(()=>{
          const result=[];
          for(const button of document.querySelectorAll("#city [data-building]")){
            button.click();
            result.push({type:button.dataset.building,role:document.getElementById("coiCitySelectionRole").textContent});
          }
          document.querySelector('#city [data-building="barracks"]').click();
          return result;
        });
        assert.equal(roles.length,16);
        assert.ok(roles.every(x=>x.role.length>5));
        await page.locator("#coiCitySelectionAction").click();
        assert.equal(await page.locator("#unitType").inputValue(),"militia");
        assert.equal(await page.locator("#coiCitySelection").isVisible(),false);
        assert.equal(await page.evaluate(()=>document.activeElement.id),"unitType");

        await page.waitForFunction(() => ["castle", "castle-running", "army", "army-running", "world", "alliance"].includes(document.querySelector("#coiJourneyAction")?.dataset.phase));
        assert.ok(await page.locator("#coiRoyalJourney").isVisible(), "server-backed journey is visible in the beta");
        await page.reload();
        await page.locator("#game").waitFor({state:"visible", timeout:45_000});
        await page.waitForFunction(() => document.querySelector("#status")?.textContent.includes("Reino sincronizado"));
        const sameToken = await page.evaluate(() => localStorage.getItem("coi_game_token"));
        assert.ok(sameToken === firstToken, "reloading must resume the same realm without creating a new one");

        await page.evaluate(()=>document.querySelector('#city [data-building="market"]').click());
        await page.locator("#coiCitySelectionAction").click();
        await page.waitForURL(base+"/market.html#merchant");
        await page.waitForFunction(()=>document.querySelector("#market-status")?.textContent.includes("Mercado sincronizado"));
        await page.waitForFunction(()=>document.querySelector("#merchant-refresh")?.textContent.includes("Renova em"));
        await page.goto(base+"/world.html?coleta=forest#resource-nodes");
        await page.locator("#resource-node-list .resource-node-card").first().waitFor();
        assert.equal(await page.locator("#resourceMapType").inputValue(),"forest");
        assert.equal(await page.locator("#resourceMapFilter").inputValue(),"all");
        const nodeNames=await page.locator("#resource-node-list .resource-node-name").allTextContents();
        assert.ok(nodeNames.length>0&&nodeNames.every(name=>name.startsWith("Madeireira · ")), "forest filter must display only the canonical wood collection nodes");
        await page.getByRole("link",{name:"Trocar recursos no mercador"}).click();
        await page.waitForURL(base+"/market.html#merchant");
        await page.goto(base+"/kingdom.html");
        await page.locator("#game").waitFor({state:"visible",timeout:45_000});

        // Use the browser session to verify the city training action against real D1.
        const auth = {Authorization:"Bearer " + firstToken, Origin:base};
        const readBrowserState = async () => {
          const response = await context.request.get(base + "/api/game/state", {headers:auth});
          assert.equal(response.status(), 200, "browser kingdom state is readable");
          return (await response.json()).state;
        };
        const nestResponse=await context.request.post(base+"/api/game/action",{headers:auth,data:{type:"city_special_position",building:"dragon_nest",gridX:22,gridZ:22,fromX:null,fromZ:null}});
        assert.equal(nestResponse.status(),200,"browser realm nest persisted");
        const altarResponse=await context.request.post(base+"/api/game/action",{headers:auth,data:{type:"city_special_position",building:"summon_altar",gridX:17,gridZ:22,fromX:null,fromZ:null}});
        assert.equal(altarResponse.status(),200,"browser realm altar persisted");
        const beforeTraining = await readBrowserState();
        const realmId = Number(beforeTraining.kingdom.id);
        assert.ok(Number.isSafeInteger(realmId) && realmId > 0);
        const archerCount = state => Number(state.troops.find(
          unit => unit.unit_type === "archer" && Number(unit.tier) === 1
        )?.quantity || 0);
        const beforeArchers = archerCount(beforeTraining);
        await page.locator('[data-training-site="archery_range"]').click();
        assert.equal(await page.locator("#trainingSite").inputValue(),"archery_range");
        assert.equal(await page.locator("#unitType").inputValue(),"archer");
        assert.deepEqual(await page.locator("#unitType option:not([disabled])").evaluateAll(options=>options.map(option=>option.value)),["archer","crossbowman"]);
        await page.waitForFunction(()=>document.querySelector("#coiTroopArtPreview use")?.getAttribute("href")?.endsWith("#troop-archer"));
        await page.locator("#unitQuantity").fill("3");
        assert.match(await page.locator("#trainingQuote").innerText(),/Campo de arqueiros.*Comida 60 · Madeira 21 · Ferro 3/);
        const pendingTraining=page.waitForResponse(response=>new URL(response.url()).pathname==="/api/game/action"&&response.request().postDataJSON().type==="train");
        await page.locator("#trainButton").click();
        const training=await pendingTraining;
        assert.equal(training.status(), 200, "archer training succeeds in a new kingdom");
        const queued = (await training.json()).state;
        assert.ok(queued.queues.some(row => row.queue_type === "training" &&
          row.target_key === "archer" && row.status === "running" && Number(row.quantity) === 3));
        assert.equal(archerCount(queued), beforeArchers, "queued troops are not granted early");
        // Advance the queue only in the disposable local D1, using the same clock fixture
        // as the construction test. The real Worker, not SQL, awards the troops.
        await command([...common, "execute", "clash-of-izzy-beta-db", "--local",
          "--persist-to", persist, "--command",
          "UPDATE kingdom_queues SET started_at=datetime('now','-2 minutes'), completes_at=datetime('now','-1 minute') WHERE kingdom_id=" +
          realmId + " AND queue_type='training' AND target_key='archer' AND status='running'"]);
        const completedTraining = await readBrowserState();
        assert.equal(archerCount(completedTraining), beforeArchers + 3);
        assert.equal(archerCount(await readBrowserState()), beforeArchers + 3,
          "repeated state reads cannot award the same training twice");
        await page.reload();
        await page.locator("#game").waitFor({state:"visible",timeout:45_000});
        await page.waitForFunction(expected => window.__coiKingdomTroops?.some(
          row => row.unit_type === "archer" && Number(row.quantity) === expected
        ), beforeArchers + 3);
        console.log("Beta training passed: 3 archers awarded once and persisted in browser state.");

        await page.locator("#coiGraphicsPreset").selectOption("balanced");
        await page.locator("#coiGraphicsApply").click();
        await page.waitForFunction(() => window.__coiKingdomDiagnostics?.()?.available === true,
          null, {timeout:45_000});
        await page.locator("#game").waitFor({state:"visible", timeout:45_000});
        assert.equal(await page.locator("#kingdom3d").count(), 1, "real WebGL canvas is attached");
        await page.locator("#coiCityCameraControls").waitFor({state:"visible",timeout:45_000});
        const zoomReset = page.locator('[data-city-zoom="reset"]');
        await zoomReset.click();
        assert.ok(await page.locator("#coiRoyalJourney").isVisible(), "journey coexists with WebGL camera");
        assert.ok(await page.locator("#city .building:not([hidden])").count() > 0, "visible city controls after camera reset");
        // A canvas may be present while the renderer silently uses fallback models.
        // Require actual decoded GLB templates before recording visual evidence.
        await page.waitForFunction(() => {
          const info = window.__coiKingdomDiagnostics?.();
          return info?.available && info.loadedGlbTemplates?.buildings >= 2 &&
            info.loadedGlbTemplates?.props >= 2 && info.loadedGlbTemplates?.units >= 1 &&
            info.pendingGlbLoads === 0 &&
            info.drawCalls > 0 && info.triangles > 0 && !info.scannedMaterialsPending && info.scannedMaterials?.length===2;
        }, null, {timeout:45_000});
        const refreshCounts = await page.evaluate(async () => {
          const before = window.__coiKingdomDiagnostics().optionalSceneRefreshes;
          window.dispatchEvent(new CustomEvent("coi:kingdom-render", {detail:{
            buildings:window.__coiKingdomBuildings,
            troops:window.__coiKingdomTroops,
            defenses:window.__coiKingdomDefenses,
            heroes:window.__coiKingdomHeroAssignments,
            castleSkinId:window.__coiKingdomCastleSkin,
            castleVipLevel:window.__coiKingdomCastleVipLevel
          }}));
          // The manifest promise is already resolved; flush its continuation
          // and the former empty Promise.all continuation before sampling.
          await Promise.resolve();
          await Promise.resolve();
          await Promise.resolve();
          return {before,after:window.__coiKingdomDiagnostics().optionalSceneRefreshes};
        });
        assert.ok(refreshCounts.before >= 1, "initial optional models refresh the scene");
        assert.equal(refreshCounts.after,refreshCounts.before,
          "unchanged kingdom state must not trigger an extra optional model rebuild");
        const diagnostics = await page.evaluate(() => window.__coiKingdomDiagnostics());
        assert.ok(diagnostics.architecture.some(x=>x.type==="castle"&&x.design==="eldoria-imperial-v1"&&x.tier===1),"new realm uses original tier-one keep");
        assert.ok(diagnostics.cityArtLayout.some(x=>x.type==="castle"&&x.scale>1),"main castle occupies its reserved plot");
        assert.ok(diagnostics.cityArtLayout.every(x=>Number.isFinite(x.x)&&Number.isFinite(x.z)&&x.scale>0&&x.scale<=1.4),"finite model positions and bounded scale");
        assert.equal(diagnostics.castleGateAsset,"quaternius-castle-gate","original castle uses decoded modular fortification");
        for(const type of ["quarry","iron_mine"]){
          assert.ok(diagnostics.architecture.some(x=>x.type===type&&x.design==="eldoria-rural-v1"),type+" uses its own rural architecture");
        }
        for(const [type,assetId] of [["farm","quaternius-farm"],["lumber_mill","quaternius-lumber-mill"],["stable","quaternius-stable"]]){
          assert.ok(diagnostics.importedBuildings.some(x=>x.type===type&&x.assetId===assetId),type+" uses its verified decoded GLB");
        }
        for(const type of ["wall","watchtower"])assert.ok(diagnostics.architecture.some(x=>x.type===type&&x.design==="eldoria-defenses-v1"),type+" has original stone defense silhouette");
        assert.ok(diagnostics.troopFigures.some(x=>x.type==="archer"&&!x.procedural),"trained archers use the decoded GLB");
        assert.ok(diagnostics.troopFigures.length<=8,"balanced figure budget");
        const equippedDragon=await page.evaluate(()=>window.__coiKingdomDragon);
        assert.ok(equippedDragon?.dragon_key,"server-backed equipped dragon");
        assert.equal(diagnostics.dragonVisual?.key,equippedDragon.dragon_key,"only equipped dragon is represented");
        assert.equal(diagnostics.dragonVisual.animated,true,"balanced profile enables the imported flight clip");
        assert.equal(diagnostics.dragonVisual.imported,true,"equipped dragon must decode rigged GLB");
        assert.deepEqual(diagnostics.specialLandmarks.map(x=>x.type).sort(),["dragon_nest","summon_altar"]);
        for(const model of diagnostics.specialLandmarks)assert.ok(Number.isFinite(model.x)&&Number.isFinite(model.z));
        assert.ok(diagnostics.cityStructureFrameExtent > 0 && diagnostics.cityStructureFrameExtent <= .940001, "overview fits actual city structures including both special landmarks");
        assert.ok(diagnostics.cityPavedPlots>=1&&diagnostics.cityPavedPlots<=diagnostics.cityArtLayout.length,"civic plaza paving shares the actual plot layout");
        const evidence = path.join(root, "test-results", "beta-visual");
        await mkdir(evidence, {recursive:true});
        await page.locator("#city").screenshot({path:path.join(evidence,"kingdom-3d.png")});
        await writeFile(path.join(evidence,"renderer.json"), JSON.stringify(diagnostics,null,2));
        const dragonVariants = await page.evaluate(async () => {
          const { DRAGON_PALETTES } = await import("/scripts/kingdom-dragon-visual.js");
          const original = window.__coiKingdomDragon;
          const detail = {
            buildings: window.__coiKingdomBuildings,
            troops: window.__coiKingdomTroops,
            defenses: window.__coiKingdomDefenses,
            heroes: window.__coiKingdomHeroAssignments,
            castleSkinId: window.__coiKingdomCastleSkin,
            castleVipLevel: window.__coiKingdomCastleVipLevel
          };
          const render = () => window.dispatchEvent(new CustomEvent("coi:kingdom-render", {detail}));
          try {
            return Object.keys(DRAGON_PALETTES).map(key => {
              window.__coiKingdomDragon = {...original, dragon_key:key, level:1};
              render();
              return window.__coiKingdomDiagnostics().dragonVisual;
            });
          } finally {
            window.__coiKingdomDragon = original;
            render();
          }
        });
        assert.equal(dragonVariants.length, 9);
        assert.equal(new Set(dragonVariants.map(variant => variant.key)).size, 9);
        assert.equal(new Set(dragonVariants.map(variant => variant.scale.join(","))).size, 9);
        for (const variant of dragonVariants) {
          assert.equal(variant.imported, true);
          assert.equal(variant.animated, true);
          assert.ok(variant.scale.every(axis => Number.isFinite(axis) && axis > 0));
        }
        await writeFile(path.join(evidence,"dragon-variants.json"), JSON.stringify(dragonVariants,null,2));
        const originalCastle = await page.evaluate(() => ({
          buildingLevel: state.buildings.find(building => building.building_type === "castle").level,
          kingdomLevel: state.kingdom.castle_level
        }));
        const renderCastlePreview = levels => page.evaluate(({buildingLevel, kingdomLevel}) => {
          state.buildings.find(building => building.building_type === "castle").level = buildingLevel;
          state.kingdom.castle_level = kingdomLevel;
          render();
          return window.__coiKingdomDiagnostics().architecture.find(entry => entry.type === "castle");
        }, levels);
        try {
          for (const [level, tier] of [[1,1], [9,1], [10,2], [19,2], [20,3], [25,3], [29,3], [30,4]]) {
            const castle = await renderCastlePreview({buildingLevel:level, kingdomLevel:level});
            assert.equal(castle.tier, tier, "city renders the correct castle tier at level " + level);
            const extent = await page.evaluate(() => window.__coiKingdomDiagnostics().cityStructureFrameExtent);
            assert.ok(extent > 0 && extent <= .940001, "castle tier " + tier + " and other structures fit the reset overview");
            const levelLabel = page.locator('#city [data-building="castle"] small');
            assert.equal(await levelLabel.textContent(), "Nível " + level);
            await page.locator("#city").screenshot({path:path.join(evidence,"castle-level-"+level+".png")});
          }
        } finally {
          await renderCastlePreview(originalCastle);
        }
        console.log("Decoded beta GLB templates: " + JSON.stringify(diagnostics.loadedGlbTemplates));
        assert.deepEqual(localAssetErrors, [], "browser must not encounter missing graphics/script/style assets");
        await page.waitForFunction(() => typeof window.__coiDrawCityEntityArt === "function");
        // Trigger a real GPU context loss (not a synthetic DOM event).
        const simulatedLoss = await page.evaluate(() => {
          const canvas = document.querySelector("#kingdom3d");
          const gl = canvas?.getContext("webgl2");
          const extension = gl?.getExtension("WEBGL_lose_context");
          if (!extension) return false;
          const draw = window.__coiDrawCityEntityArt;
          window.__coiTestBuildingPaints = new Map();
          window.__coiDrawCityEntityArt = (context, art) => {
            const painted = draw(context, art);
            if (painted && art.category === "buildings") {
              window.__coiTestBuildingPaints.set(art.id.startsWith("castle")?"castle":art.id, art);
            }
            return painted;
          };
          extension.loseContext();
          return true;
        });
        assert.equal(simulatedLoss,true,"software WebGL supports deliberate context loss");
        await page.waitForFunction(() => !document.querySelector("#kingdom3d") &&
          !document.querySelector("#city").classList.contains("has-3d") &&
          document.querySelector("#coiGraphicsStatus").textContent.includes("Modo 2D ativo"));
        assert.ok(await page.locator("#city .building").first().isVisible(),"2D building controls remain usable");
        assert.equal(await page.locator("#coiCityCameraControls").isVisible(),false,"camera controls hidden after GPU loss");
        assert.ok(await page.locator("#city .building:not([hidden])").count() <= 9,"2D fallback retains at most nine controls");
        await page.waitForFunction(()=>window.__coiTestBuildingPaints?.size===9);
        assert.ok(await page.evaluate(()=>{
          const canvas=document.querySelector("#kingdomScene").getBoundingClientRect();
          return Array.from(document.querySelectorAll("#city .building:not([hidden])")).every(button=>{
            const art=window.__coiTestBuildingPaints.get(button.dataset.building);
            const plot=button.getBoundingClientRect();
            return art&&art.x>=plot.left-canvas.left-1&&art.y>=plot.top-canvas.top-1&&
              art.x+art.w<=plot.right-canvas.left+1&&art.y+art.h<=plot.bottom-canvas.top+1;
          });
        }),"2D building art stays inside each plot when switching renderers");
        assert.ok(await page.locator("#coiRoyalJourney").isVisible(),"journey remains available in fallback");
        assert.equal(await page.locator("#coiGraphicsPreset").inputValue(),"balanced");
        assert.equal(await page.locator("#coiGraphicsApply").isEnabled(),true,"same graphics profile can be retried");
        assert.equal(await page.evaluate(() => localStorage.getItem("coi_game_token")),firstToken);
        await page.locator("#city").screenshot({path:path.join(evidence,"kingdom-2d-fallback.png")});
        await page.locator("#coiGraphicsApply").click();
        await page.waitForFunction(() => window.__coiKingdomDiagnostics?.()?.available === true,
          null,{timeout:45_000});
        await page.locator("#game").waitFor({state:"visible",timeout:45_000});
        await page.waitForFunction(() => window.__coiKingdomDiagnostics?.()?.loadedGlbTemplates?.units >= 1,
          null,{timeout:45_000});
        assert.equal(await page.evaluate(() => localStorage.getItem("coi_game_token")),firstToken);
        assert.deepEqual(localAssetErrors, [], "graphics recovery must not lose private assets");
        console.log("Beta WebGL recovery passed: actual context loss, playable 2D fallback, same-profile retry and persisted troops.");
        // A real temporary network outage must not hide the existing kingdom.
        await context.setOffline(true);
        await page.waitForFunction(() => !navigator.onLine);
        await page.locator("#refresh").click();
        await page.waitForFunction(() => document.querySelector("#status").classList.contains("error"));
        assert.equal(await page.locator("#game").isVisible(),true,"last known kingdom stays visible offline");
        const resumedState = page.waitForResponse(response =>
          new URL(response.url()).pathname === "/api/game/state" && response.status() === 200);
        await context.setOffline(false);
        await resumedState;
        await page.waitForFunction(() => document.querySelector("#status").textContent.includes("Reino sincronizado"));
        assert.equal(await page.evaluate(() => localStorage.getItem("coi_game_token")),firstToken);
        assert.equal(await page.evaluate(() => window.__coiKingdomTroops.find(row =>
          row.unit_type === "archer" && Number(row.tier) === 1)?.quantity), beforeArchers + 3);
        // A separate anonymous tab loses its creation response. Never repeat the
        // uncertain POST automatically when an online event is received.
        const guestContext = await browser.newContext({ ...devices["Pixel 5"], serviceWorkers:"block" });
        try {
          await guestContext.addCookies(await context.cookies());
          await guestContext.addInitScript(() => localStorage.setItem("coi_graphics_preference","2d"));
          let startAttempts = 0;
          let createdStatus = null;
          let createdRealm = null;
          await guestContext.route("**/*", async route => {
            const url = new URL(route.request().url());
            if (url.origin !== base) return route.abort();
            if (url.pathname === "/api/game/start" && route.request().method() === "POST") {
              startAttempts += 1;
              // Let the real Worker commit before discarding its response.
              // Never forward or log the synthetic realm's returned token.
              const response = await route.fetch({maxRedirects:0,maxRetries:0});
              try {
                createdStatus = response.status();
                createdRealm = (await response.json()).state?.kingdom?.id;
              } finally {
                await response.dispose();
                await route.abort("connectionreset");
              }
              return;
            }
            return route.continue();
          });
          const guest = await guestContext.newPage();
          await guest.goto(base + "/kingdom.html");
          await guest.waitForFunction(() => document.querySelector("#loading").textContent.includes("A criação pode ter sido processada"));
          assert.equal(startAttempts,1,"first creation response was lost");
          assert.equal(createdStatus,201,"Worker successfully created the realm before the response was lost");
          assert.ok(Number(createdRealm)>0,"a real realm was committed");
          await guest.evaluate(() => window.dispatchEvent(new Event("online")));
          await guest.waitForFunction(() => document.querySelector("#status").textContent.includes("A criação anterior pode ter sido processada"));
          assert.equal(startAttempts,1,"reconnection cannot duplicate uncertain guest creation");
          assert.equal(await guest.locator("#retryConnection").count(),0);
        } finally {
          await guestContext.close();
        }
        console.log("Beta connection recovery passed: preserved realm, successful resync, no duplicate anonymous creation.");
        await page.evaluate(()=>localStorage.setItem("coi_graphics_preference","2d"));
        await page.goto(base + "/world.html?coleta=farm#resource-nodes");
        assert.equal(new URL(page.url()).pathname, "/world.html");
        await page.waitForLoadState("load");
        await page.waitForFunction(()=>document.querySelectorAll(".world-monster-pin").length===6);
        await page.locator(".map-center svg").waitFor({state:"visible"});
        await page.locator("#resources .world-resource-art").first().waitFor({state:"visible"});
        await page.locator(".resource-node-pin .world-resource-art").first().waitFor({state:"visible"});
        assert.equal(await page.locator("#resourceMapType").inputValue(),"farm","merchant link applies its resource type");
        assert.equal(await page.locator("#resourceMapFilter").inputValue(),"all","merchant link does not constrain occupation");
        assert.equal(await page.locator("#resource-nodes a").getAttribute("href"),"/market.html#merchant");
        const farmPins=page.locator(".resource-node-pin");
        assert.equal(await farmPins.count(),await page.locator(".resource-node-card").count());
        assert.ok(await farmPins.count()>0);
        await page.locator("#resourceMapLocate").click();
        const selectedFarm=page.locator('.resource-node-pin[aria-pressed="true"]');
        assert.equal(await selectedFarm.count(),1);
        assert.match(await page.locator("#territoryDetails").innerText(),/Fazenda/);
        const farmId=await selectedFarm.getAttribute("data-node-id");
        const militia=page.getByRole("spinbutton",{name:"Quantidade de Milícia"});
        await militia.fill("3");
        const worldRefreshed=page.waitForResponse(response=>new URL(response.url()).pathname==="/api/game/state");
        await page.evaluate(()=>window.dispatchEvent(new Event("coi:refresh-world")));
        await worldRefreshed;
        assert.equal(await militia.inputValue(),"3");
        assert.ok(await militia.evaluate(input=>input===document.activeElement),"world refresh preserves formation editor focus");
        const farmCard=page.locator('.resource-node-card[data-node-id="'+farmId+'"]');
        await farmCard.getByRole("button",{name:"Ocupar nó"}).click();
        await farmCard.getByRole("button",{name:"Recolher tropas"}).waitFor();
        assert.equal(await militia.inputValue(),"0","confirmed deployment clears the shared formation");
        await page.locator("#resourceMapFilter").selectOption("mine-owned");
        assert.equal(await page.locator("#resourceMapType").inputValue(),"farm","type survives status changes");
        assert.equal(await selectedFarm.getAttribute("data-node-id"),farmId);
        await farmCard.getByRole("button",{name:"Coletar",exact:true}).click();
        await page.waitForFunction(()=>document.querySelector("#rally-status").textContent.includes("Coleta concluída: 5.000.000"));
        await farmCard.getByRole("button",{name:"Recolher tropas"}).click();
        await page.waitForFunction(()=>document.querySelector("#resourceMapCount").textContent==="0 nós");
        await page.locator("#resourceMapFilter").selectOption("all");
        await page.locator("#resourceMapType").selectOption("all");

        await page.locator("#worldMonsterLevel").selectOption("3");
        assert.equal(await page.locator(".world-monster-pin:visible").count(),1);
        await page.locator("#worldMonsterLocate").click();
        assert.match(await page.locator("#territoryDetails").innerText(),/Javali de Ferro/);
        assert.ok(await page.locator("#hunt").isDisabled(),"locked creature stays available for inspection");
        await page.locator("#worldMonsterLevel").selectOption("all");
        await page.locator("#worldMap .territory-pin").first().evaluate(button=>button.click());
        assert.equal(await page.locator("#worldMonsterList article").count(),6);
        assert.equal(await page.locator(".world-monster-pin svg use").count(),6);
        assert.equal(await page.locator("#worldMonsterList progress").count(),6);
        assert.equal(await page.locator(".world-monster-pin").first().getAttribute("aria-pressed"),"false");
        await page.locator("#worldMonsterList button").first().click();
        assert.equal(await page.locator(".world-monster-pin").first().getAttribute("aria-pressed"),"true");
        assert.ok(await page.locator("#hunt").isVisible());
        assert.ok(await page.locator("#hunt").isDisabled());
        await page.locator("#presetBalanced").click();
        await page.locator("#hunt").click();
        await page.waitForFunction(()=>document.querySelector("#marchNotice").textContent.includes("Expedição de caça enviada"));
        assert.match(await page.locator("#marches .march").first().innerText(),/Caça · Lobo das Cinzas/);
        await page.locator('.tactical-march[data-type="hunt"]').waitFor({state:"visible"});
        await page.evaluate(()=>localStorage.setItem("coi_graphics_preference","balanced"));
        await page.reload();
        await page.locator("#resourceMapFilter").selectOption("all");
        await page.locator("#resourceMapType").selectOption("all");
        await page.locator("#worldMap").scrollIntoViewIfNeeded();
        await page.waitForFunction(()=>window.__coiWorldMap3D?.diagnostics().rebuilds.marches>0);
        await page.waitForFunction(()=>document.querySelector(".world-monster-pin")?.style.left.endsWith("px"));
        assert.ok(await page.locator('.tactical-march[data-type="hunt"]').isHidden());
        assert.ok(await page.locator(".resource-node-pin").evaluateAll(pins=>{
          const width=document.querySelector("#worldMap").clientWidth;
          return pins.length>0&&pins.every(pin=>pin.offsetLeft>0&&pin.offsetLeft<width);
        }),"portrait 3D map keeps resource markers inside the horizontal play area");
        assert.deepEqual(pwaRegistrationAttempts, [], "closed beta must not attempt official service worker registration");
        assert.equal(await page.evaluate(async () =>
          (await navigator.serviceWorker.getRegistrations()).length), 0,
          "closed beta has no installed service worker in a fresh browser");
        console.log("Beta online-only runtime passed: service workers enabled in browser, no registration attempts.");
        console.log("Mobile Chromium beta passed: real invite, playable 2D realm, persisted session, WebGL initialization, world navigation.");
      } finally {
        await browser.close();
      }
    }

    const logout = await http(base, "/api/beta/access/logout",
      {method:"POST",cookie,origin:base});
    assert.equal(logout.status, 200);
    const after = await http(base, "/api/game/state", {cookie,bearer:start.data.token});
    assert.equal(after.status, 403, "logged-out beta cookie blocks former game token");
    const revokedJourney = await http(base, "/scripts/royal-journey.js", {cookie});
    assert.equal(revokedJourney.status, 302, "revoked invitation blocks the journey module");
    const revokedAsset = await http(base, "/scripts/kingdom-3d.js", {cookie});
    assert.equal(revokedAsset.status, 302, "revoked invite cannot reload private renderer");
    assert.equal(new URL(revokedAsset.headers.get("location")).pathname, "/beta-access.html");
    console.log("Offline beta runtime passed: health, invites, castle upgrade and scheduled completion, 4X mill persistence, kingdom, world, free market, payment lock, logout.");
  } finally {
    if (processWorker) {
      processWorker.kill("SIGTERM");
      await Promise.race([new Promise(resolve => processWorker.once("close", resolve)),
        delay(3000)]).catch(() => {});
      if (processWorker.exitCode === null) processWorker.kill("SIGKILL");
    }
    await rm(cfgFile, { force:true });
    await rm(persist, { recursive:true, force:true });
  }
});

test("construction preview reports only missing resources and special materials",async()=>{
 const {runInNewContext}=await import("node:vm");
 const source=await readFile(new URL("../kingdom.html",import.meta.url),"utf8");
 const start=source.indexOf("function constructionShortages("),end=source.indexOf("let selectedCityBuildingType",start);
 assert.ok(start>=0&&end>start);
 const shortages=runInNewContext(source.slice(start,end)+"\nconstructionShortages");
 const option={cost:{wood:300,stone:200,food:0},materials:{royal_blueprint:2}};
 const report=shortages(option,{wood:250,stone:200},[{item_key:"royal_blueprint",quantity:1}]);
 assert.deepEqual(JSON.parse(JSON.stringify(report)),[{key:"wood",missing:50,material:false},{key:"royal_blueprint",missing:1,material:true}]);
 assert.equal(shortages(option,{wood:300,stone:200},[{item_key:"royal_blueprint",quantity:2}]).length,0);
 assert.equal(shortages(null,{},[]).length,0);
});

for(const [environment,overflowEnabled] of [["beta",false],["beta",true],["preview",false],["preview",true],["production",true]]) test("actual local "+environment+" Worker and D1 settle individual expeditions with feature flags enabled"+(overflowEnabled?" and protected overflow":""), {timeout:180_000}, async()=>{
 const persist=await mkdtemp(path.join(os.tmpdir(),"coi-expedition-runtime-"));
 // Use the same ignored local config name as the preceding serial test.
 const cfgFile=path.join(root,"wrangler.beta.local-smoke.jsonc");
 let child;
 let output="";
 try{
  const config=JSON.parse(await readFile(path.join(root,"wrangler.beta.jsonc"),"utf8"));
  const production=JSON.parse(await readFile(path.join(root,"wrangler.jsonc"),"utf8"));
  assert.equal(config.vars.ENVIRONMENT,"beta");
  assert.equal(config.vars.BETA_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED,"false");
  assert.equal(config.vars.BETA_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED,"false");
  assert.equal(config.vars.BETA_LIVE_PAYMENTS_APPROVED,"false");
  assert.notEqual(testUuid,production.d1_databases[0].database_id);
  assert.notEqual(testUuid,production.previews.d1_databases[0].database_id);
  config.d1_databases[0].database_id=testUuid;
  config.vars.BETA_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED="true";
  config.vars.BETA_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED="true";
  if(environment==="preview"){
   config.vars={ENVIRONMENT:"preview",GAME_4X_SYSTEMS_ENABLED:"true",PREVIEW_CANONICAL_WORLD_ENABLED:"true",PREVIEW_CITY_SPECIAL_BUILDINGS_ENABLED:"true",PREVIEW_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED:"true",PREVIEW_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED:"true",PREVIEW_GATHERING_5M_ENABLED:"true",PREVIEW_WORLD_REALTIME_INVALIDATION_ENABLED:"true",PAYMENTS_LIVE_ENABLED:"false",MP_PAYMENTS_ENABLED:"false",LEVEL_PACKS_ENABLED:"false"};
  }
  if(environment==="production"){
   // Production semantics only: disposable UUID, local loopback, no live credentials or remote commands.
   config.vars={ENVIRONMENT:"production",GAME_4X_SYSTEMS_ENABLED:"true",CITY_SPECIAL_BUILDINGS_ENABLED:"true",PRODUCTION_CANONICAL_WORLD_ENABLED:"true",PRODUCTION_WORLD_COORDINATES_VERIFIED:"true",PRODUCTION_MONSTER_HUNT_ACCOUNTING_ENABLED:"true",PRODUCTION_MONSTER_HUNTS_ENABLED:"true",PRODUCTION_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED:"true",PRODUCTION_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED:"true",PRODUCTION_GATHERING_5M_ENABLED:"true",WORLD_REALTIME_INVALIDATION_ENABLED:"true",ELDORIA_RELEASE_SHA:"a".repeat(40),PAYMENTS_LIVE_ENABLED:"false",MP_PAYMENTS_ENABLED:"false",LEVEL_PACKS_ENABLED:"false",COMMERCIAL_SALES_ENABLED:"false",NUBANK_PIX_ENABLED:"false"};
  }
  if(overflowEnabled){
   const prefix=environment.toUpperCase();
   config.vars[prefix+"_EXPEDITION_OVERFLOW_ACCESS_ENABLED"]="true";
   config.vars[prefix+"_EXPEDITION_OVERFLOW_SETTLEMENT_ENABLED"]="true";
  }
  await writeFile(cfgFile,JSON.stringify(config));
  const common=["--config",path.basename(cfgFile),"d1"];
  await command([...common,"migrations","apply","clash-of-izzy-beta-db","--local","--persist-to",persist]);
  await command([...common,"execute","clash-of-izzy-beta-db","--local","--persist-to",persist,"--file","beta/schema.sql"]);
  const sql=async statement=>{
   const result=JSON.parse((await command([...common,"execute","clash-of-izzy-beta-db","--local","--persist-to",persist,"--json","--command",statement])).trim());
   assert.ok(result.every(row=>row.success===true));
   return result[0].results;
  };
  const invite="IZZY-"+"D".repeat(20),otherInvite="IZZY-"+"E".repeat(20);
  await sql("INSERT INTO beta_invites(code_hash,max_uses) VALUES('"+createHash("sha256").update(invite).digest("hex")+"',1),('"+createHash("sha256").update(otherInvite).digest("hex")+"',1)");
  const port=await freePort();let inspector=await freePort();while(inspector===port)inspector=await freePort();
  const base="http://127.0.0.1:"+port;
  child=spawn(process.execPath,[wrangler,"--config",path.basename(cfgFile),"dev","--local","--test-scheduled","--persist-to",persist,"--ip","127.0.0.1","--port",String(port),"--inspector-port",String(inspector),"--var","SESSION_SECRET:local-expedition-test-secret-not-for-release","--log-level","error"],{cwd:root,env:{...process.env,CI:"1",WRANGLER_SEND_METRICS:"false",NO_COLOR:"1"},stdio:["ignore","pipe","pipe"]});
  const append=chunk=>{output=(output+String(chunk)).slice(-30000);};
  child.stdout.on("data",append);child.stderr.on("data",append);
  const health=await ready(base,child,()=>output);
  // Report actual capability, not merely a healthy Worker or an available schema.
  for(const key of ["advanced4x","canonicalWorld","specialCity","expeditionAccounting","expeditionDispatch","worldInvalidation"]){
   assert.equal(health.gameplayReadiness[key],true,key);
  }
  assert.equal(health.gameplayReadiness.expeditionOverflow,overflowEnabled);
  assert.equal(health.gameplayReadiness.monsterHunts,environment!=="preview");
  if(environment==="production")assert.equal(health.releaseSha,"a".repeat(40));
  assert.equal(health.checks.expeditionSchema,true);
  if(overflowEnabled)assert.equal(health.checks.overflowSchema,true);
  const endpoint="/api/game/resource-expeditions/";
  assert.equal((await http(base,endpoint+"list")).status,environment==="beta"?403:401);
  const player=async code=>{
   let cookie;
   if(environment==="beta"){
    const joined=await http(base,"/api/beta/invite/redeem",{method:"POST",body:{code},origin:base});
    assert.equal(joined.status,200);
    cookie=joined.headers.get("set-cookie")?.split(";")[0];
    assert.match(cookie||"",/^__Host-izzy_beta=[a-f0-9]{64}$/);
   }
   const start=await http(base,"/api/game/start",{method:"POST",body:{},cookie});
   assert.equal(start.status,201);
   const auth={cookie,bearer:start.data.token};
   const kingdomId=Number(start.data.state.kingdom.id);
   assert.ok(Number.isSafeInteger(kingdomId)&&kingdomId>0);
   return {auth,kingdomId};
  };
  const a=await player(invite),b=await player(otherInvite);
  const call=(p,action,body)=>http(base,endpoint+action,{...p.auth,method:body?"POST":"GET",body});
  const state=async p=>{
   const response=await http(base,"/api/game/state",p.auth);
   assert.equal(response.status,200);
   return response.data.state;
  };
  const army=s=>Number(s.troops.find(t=>t.unit_type==="militia"&&t.tier===1)?.quantity||0);
  const before=await state(a);assert.ok(army(before)>0);
  assert.equal(before.resourceExpeditionDispatchEnabled,true);
  assert.equal(before.resourceExpeditionOverflowEnabled,overflowEnabled);
  assert.equal((await call(a,"overflow-list")).status,overflowEnabled?200:404);
  assert.equal((await call(a,"list")).data.dispatchEnabled,true);
  assert.equal((await http(base,endpoint+"list",{cookie:a.auth.cookie})).status,401);
  const world=await http(base,"/api/game/rally/world",a.auth);
  assert.equal(world.status,200);
  const node=world.data.nodes.find(n=>!n.occupied_by&&!n.reserved_by_rally&&n.collection_amount===5000000);
  assert.ok(node);assert.match(node.id,/^node_\d{3}$/);
  const requestId=randomUUID();
  const payload={nodeId:node.id,requestId,units:{militia:1}};
  const dispatched=await call(a,"dispatch",payload);
  assert.equal(dispatched.status,201,JSON.stringify(dispatched.data));
  const id=dispatched.data.id;assert.equal(id,a.kingdomId+":"+requestId);
  assert.equal((await call(a,"dispatch",payload)).data.replayed,true);
  assert.equal((await call(b,"dispatch",{...payload,requestId:randomUUID()})).status,409);
  assert.equal((await call(b,"harvest",{id})).status,404);
  const outbound=await state(a);
  assert.equal(army(outbound),army(before)-1);
  assert.ok(outbound.resourceExpeditions.some(e=>e.id===id&&e.phase==="outbound"));
  assert.deepEqual((await call(b,"list")).data.expeditions,[]);
  assert.equal((await call(a,"harvest",{id})).status,409);
  const ledger=async()=> (await sql("SELECT COUNT(*) AS n,COALESCE(SUM(amount),0) AS total FROM resource_ledger WHERE kingdom_id="+a.kingdomId+" AND reason='expedition:"+id+"'"))[0];
  assert.deepEqual(await ledger(),{n:0,total:0});
  // Only the disposable local DB clock is moved; the Worker still performs settlement.
  await sql("UPDATE resource_expeditions SET phase_started_at=unixepoch()-120,phase_due_at=unixepoch()-1 WHERE id='"+id+"' AND phase='outbound'");
  assert.ok((await call(a,"list")).data.expeditions.some(e=>e.id===id&&e.phase==="gathering"));
  const harvest=await call(a,"harvest",{id});
  assert.equal(harvest.status,200,JSON.stringify(harvest.data));
  assert.equal(harvest.data.amount,5000000);
  assert.equal((await call(a,"harvest",{id})).data.replayed,true);
  assert.deepEqual(await ledger(),{n:0,total:0});
  const returning=await state(a);
  assert.equal(army(returning),army(before)-1);
  assert.ok(returning.resourceExpeditions.some(e=>e.id===id&&e.phase==="returning"));
  await sql("UPDATE resource_expeditions SET phase_started_at=unixepoch()-120,phase_due_at=unixepoch()-1 WHERE id='"+id+"' AND phase='returning'");
  // The normal early-game warehouse cannot hold a 5M shipment. Verify the
  // production guard preserves both cargo and troops instead of clipping credit.
  const resource=harvest.data.resource;
  assert.ok(["food","wood","stone","iron"].includes(resource));
  const storage=async()=> (await sql("SELECT "+resource+" AS balance,"+resource+"_capacity AS capacity FROM kingdoms WHERE id="+a.kingdomId))[0];
  const small=await storage();
  assert.ok(small.capacity-small.balance<5000000,"starter warehouse cannot fit the shipment");
  if(overflowEnabled){
   // Fifty real HTTP reads of the authenticated expedition endpoint trigger
   // reconciliation of the same due return. Keep the existing 120/min read
   // quota and 20/min write quota intact; this is not a claim-rate bypass.
   const burst=await Promise.all(Array.from({length:50},()=>call(a,"list")));
   assert.equal(burst.length,50);
   assert.ok(burst.every(r=>r.status===200),JSON.stringify(burst.map(r=>r.status)));
   assert.deepEqual(await sql("SELECT phase,cargo_amount FROM resource_expeditions WHERE id='"+id+"'"),[{phase:"completed",cargo_amount:5000000}]);
   assert.deepEqual(await sql("SELECT COUNT(*) AS n,COALESCE(SUM(remaining),0) AS total FROM resource_expedition_overflow WHERE kingdom_id="+a.kingdomId+" AND expedition_id='"+id+"'"),[{n:1,total:5000000}]);
   assert.equal((await storage()).balance,small.balance,"protected return must not credit ordinary resources");
   const done=await state(a);
   assert.equal(army(done),army(before),"protected return must release troops");
   assert.ok(!done.resourceExpeditions.some(e=>e.id===id));
   assert.deepEqual(await ledger(),{n:0,total:0},"protected cargo is not ordinary credit");
   const listing=await call(a,"overflow-list");
   assert.equal(listing.status,200);
   assert.deepEqual(listing.data,{entries:[{id,resource,amount:5000000,remaining:5000000}],nextCursor:null});
   assert.deepEqual((await call(b,"overflow-list")).data,{entries:[],nextCursor:null});
   const claimId=randomUUID();
   const claim={id,requestId:claimId,amount:500};
   assert.equal((await call(b,"overflow-claim",claim)).status,404);
   // Prepare an exact free-space boundary only in the disposable test database.
   await sql("UPDATE kingdoms SET "+resource+"="+resource+"_capacity-1000 WHERE id="+a.kingdomId);
   const available=await storage();
   assert.equal(available.capacity-available.balance,1000);
   assert.equal((await call(a,"overflow-claim",{...claim,amount:1001})).status,409);
   const concurrent=await Promise.all([call(a,"overflow-claim",claim),call(a,"overflow-claim",claim)]);
   assert.ok(concurrent.every(r=>r.status===200),JSON.stringify(concurrent.map(r=>r.data)));
   assert.equal(concurrent.filter(r=>r.data.replayed===false).length,1);
   assert.equal(concurrent.filter(r=>r.data.replayed===true).length,1);
   assert.equal((await call(a,"overflow-claim",{...claim,amount:1})).status,409);
   assert.equal((await storage()).balance,available.balance+500);
   const remaining=(await call(a,"overflow-list")).data.entries[0];
   assert.equal(remaining.remaining,4999500);
   const claimLedger=(await sql("SELECT COUNT(*) AS n,COALESCE(SUM(amount),0) AS total FROM resource_ledger WHERE kingdom_id="+a.kingdomId+" AND reason='expedition-overflow:"+id+":"+claimId+"'"))[0];
   assert.deepEqual(claimLedger,{n:1,total:500});
   assert.deepEqual(await ledger(),{n:0,total:0});
   assert.equal(army(await state(a)),army(before));
  }else{
   const blocked=await state(a);
   assert.equal(army(blocked),army(before)-1);
   assert.ok(blocked.resourceExpeditions.some(e=>e.id===id&&e.phase==="returning"&&e.cargoAmount===5000000));
   assert.deepEqual(await ledger(),{n:0,total:0});
   // Increase capacity in the disposable local DB only. Never change live economy
   // defaults or remove the warehouse protection to make this test pass.
   await sql("UPDATE kingdoms SET "+resource+"_capacity="+resource+"+5010000 WHERE id="+a.kingdomId);
   const done=await state(a);
   assert.equal(army(done),army(before));
   assert.ok(!done.resourceExpeditions.some(e=>e.id===id));
   assert.deepEqual(await ledger(),{n:1,total:5000000});
   await state(a);assert.deepEqual(await ledger(),{n:1,total:5000000});
  }
  console.log("Local Worker/D1 expedition: authenticated dispatch, competing reservation, private state, exactly-once harvest and return.");
 }finally{
  if(child){
   child.kill("SIGTERM");
   await Promise.race([new Promise(resolve=>child.once("close",resolve)),delay(3000)]).catch(()=>{});
   if(child.exitCode===null)child.kill("SIGKILL");
  }
  await rm(cfgFile,{force:true});await rm(persist,{recursive:true,force:true});
 }
});
