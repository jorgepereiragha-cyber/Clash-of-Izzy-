import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const ignore = await readFile(new URL("../.assetsignore", import.meta.url), "utf8");

test("Cloudflare public assets exclude local tooling, tests, and database artifacts", () => {
  for (const pattern of [".wrangler/", "tests/", "coverage/", "wrangler.preview-migrations.jsonc", "scripts/vendor-three.mjs", ".dev.vars*", ".env*", "*.sqlite", "*.sqlite-*", "*.db", "*.log", "*.map"]) {
    assert.ok(ignore.split("\n").some(line => line.trim() === pattern), "missing assets exclusion: " + pattern);
  }
});

test("Worker-only modules stay in the Worker bundle and out of public static assets", async () => {
  const worker = await readFile(new URL("../worker.js", import.meta.url), "utf8");
  const workerOnlyModules = [
    "hero-catalog.js",
    "skin-sets.js",
    "angel-death-event.js",
    "api-rate-limit.js",
    "battle-replay.js",
    "email-system.js",
    "kingdom-queue-rules.js",
    "mercadopago-orders.js",
    "pets.js",
    "player-accounts.js",
    "rally.js",
    "search-ranking.js",
    "realm-progression.js",
    "throne-war.js",
    "march-capacity.js",
    "march-slots.js",
    "valhalla-admin.js",
    "valhalla-config.js",
    "valhalla-rewards.js",
    "valhalla-shop.js",
  ];

  assert.ok(ignore.split("\n").includes("shared-world-coordinates.js"),"legacy map helper stays private");
  for (const path of workerOnlyModules) {
    assert.ok(worker.includes("./" + path), "Worker import missing: " + path);
    assert.ok(ignore.split("\n").some(line => line.trim() === path),
      "Worker-only module must not be a public asset: " + path);
  }
});

test("Durable Object source must not leak via public static hosting", () => {
  assert.ok(ignore.split("\n").some(line => line.trim() === "realtime-room.js"));
});

test("staging load probe is excluded from public assets", () => {
  assert.ok(ignore.split("\n").some(line => line.trim() === "scripts/staging-load-smoke.mjs"));
});


test("every root JavaScript Worker import is excluded from public assets", async () => {
  // Workers bundles the modules itself: no backend JavaScript needs a static URL.
  const worker = await readFile(new URL("../worker.js", import.meta.url), "utf8");
  const modules = [...worker.matchAll(/^(?:import|export)[^\n]+from\s+"\.\/([^"/]+\.js)";/gm)]
    .map(([, module]) => module);
  assert.ok(modules.length >= 25, "Worker root-import discovery unexpectedly empty");
  const betaIgnore = await readFile(new URL("../.assetsignore.beta", import.meta.url), "utf8");
  for (const [name, contents] of [[".assetsignore", ignore], [".assetsignore.beta", betaIgnore]]) {
    const excluded = new Set(contents.split(/\r?\n/).map(line => line.trim()));
    for (const module of modules) {
      assert.ok(excluded.has(module), name + ": Worker module must never be a public asset: " + module);
    }
  }
});

test("D1 audit and validation CLIs do not deploy as public scripts", () => {
  assert.ok(ignore.split("\n").includes("scripts/*.mjs"));
});


test("maintenance shell scripts and server-side invalidation never ship as static assets", async () => {
 const betaIgnore=await readFile(new URL("../.assetsignore.beta",import.meta.url),"utf8");
 for(const source of [ignore,betaIgnore]){
  const rules=new Set(source.split(/\r?\n/));
  assert.ok(rules.has("scripts/*.sh"));
  assert.ok(rules.has("scripts/world-notify.js"));
 }
});


test("seasonal event backend and transitive policy never ship as static assets", async () => {
  const betaIgnore = await readFile(new URL("../.assetsignore.beta", import.meta.url), "utf8");
  for (const source of [ignore, betaIgnore]) {
    const rules = new Set(source.split(/\r?\n/));
    for (const name of ["christmas-preview-state.js", "christmas-preview-policy.js"]) {
      assert.ok(rules.has(name), "Missing server-only exclusion: " + name);
    }
  }
});

test("both game bundles exclude planning, fixtures, Android sources and bundled configs", async () => {
  const betaIgnore = await readFile(new URL("../.assetsignore.beta", import.meta.url), "utf8");
  for (const [name, contents] of [["produção", ignore], ["beta", betaIgnore]]) {
    const excluded = new Set(contents.split(/\r?\n/).map(line => line.trim()));
    for (const path of ["docs/**", "tests/", "android/**", "android-sideload/**",
      "integration/**", "migrations/**", "public-portal/**", "node_modules/**",
      "christmas-event.json", "promocao-vip-50.json"]) {
      assert.ok(excluded.has(path), name + ": falta manter fora do pacote público " + path);
    }
  }
  for (const path of ["siege-lab.html", "entrada-de-jogo.json", "monster-catalog.json",
    "new-player-package.json", "scripts/siege-lab.js", "scripts/siege-lab-sim.js"]) {
    await assert.rejects(readFile(new URL("../" + path, import.meta.url)), { code: "ENOENT" },
      "material interno voltou à raiz pública: " + path);
  }
});

test("beta keeps the active model manifest while excluding the public PWA manifest", async () => {
  const rules = (await readFile(new URL("../.assetsignore.beta", import.meta.url), "utf8")).split(/\r?\n/);
  assert.ok(rules.indexOf("manifest.json") >= 0);
  assert.ok(rules.indexOf("!assets/3d/manifest.json") > rules.indexOf("manifest.json"));
  const manifest = JSON.parse(await readFile(new URL("../assets/3d/manifest.json", import.meta.url), "utf8"));
  assert.ok(manifest && Object.keys(manifest).length > 0);
});


test("unused prototype monster and VIP styles do not return to the public tree", async () => {
  for (const path of ["styles/goat23-monstros.css", "styles/goat23-promo-vip50.css"]) {
    await assert.rejects(readFile(new URL("../" + path, import.meta.url)), { code: "ENOENT" }, path);
  }
});
