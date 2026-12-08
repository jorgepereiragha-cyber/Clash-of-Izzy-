import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("homepage exibe a capa oficial e só oferece o APK validado, sem jogar no navegador", async () => {
  const [html, portal] = await Promise.all(["../index.html", "../portal.html"].map(
    path => readFile(new URL(path, import.meta.url), "utf8")));
  assert.doesNotMatch(html, /http-equiv="refresh"|mailto:|type="email"|<form\b/i);
  const nav = html.match(/<nav\b[^>]*>([\s\S]*?)<\/nav>/)?.[1];
  assert.equal(nav, '<a href="/">Clash of Izzy</a>');
  assert.match(html, /srcset="\/assets\/brand\/izzy-download-capa\.webp"/);
  assert.match(html, /id="download-apk" aria-disabled="true"/);
  assert.equal((html.match(/id="download-apk"/g)||[]).length, 1);
  assert.doesNotMatch(html, /id="play-now"|href="(?:\.\/|\/)?(?:kingdom|world|arena|account|market)\.html"/);
  const downloadScript = page => page.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(downloadScript(html));
  assert.equal(downloadScript(html), downloadScript(portal));
});

test("central do reino consome estado e melhorias pela API autenticada", async () => {
  const html = await readFile(new URL("../kingdom.html", import.meta.url), "utf8");
  assert.match(html, /request\("\/game\/state"\)/);
  assert.match(html, /type:"upgrade",building/);
  assert.match(html, /localStorage\.getItem\("coi_game_token"\)/);
  assert.match(html, /Seu acesso salvo foi preservado/);
  assert.match(html, /state\.recentEvents/);
  assert.match(html, /state\.territories/);
  assert.match(html, /state\.alliance/);
  assert.doesNotMatch(html, /localStorage\.removeItem\("coi_game_token"\)/);
});

test("central do reino mostra filas persistentes, treinamento e pesquisas", async () => {
  const html = await readFile(new URL("../kingdom.html", import.meta.url), "utf8");
  assert.match(html, /id="queues"/);
  assert.match(html, /id="trainingForm"/);
  assert.match(html, /value="mage"/);
  assert.match(html, /id="researchForm"/);
  assert.match(html, /renderQueues\(\)/);
  assert.match(html, /refreshQueueState/);
  assert.match(html, /submitQueue\("train"/);
  assert.match(html, /submitQueue\("research"/);
  assert.match(html, /data-completes/);
});

test("HUD shows server-owned gems and highlights only changed resource counters", async () => {
  const html = await readFile(new URL("../kingdom.html", import.meta.url), "utf8");
  assert.match(html, /renderResourceHud\(k\)/);
  assert.match(html, /"💎","Diamantes","gems",state\?\.player\?\.gems/);
  assert.match(html, /lastResourceSnapshot/);
  assert.match(html, /resource-bump/);
  assert.match(html, /grid-template-columns:repeat\(6,minmax\(0,1fr\)\)/);
});

test("queue progress uses D1 timestamps and updates the accessible progress bar live", async () => {
  const html = await readFile(new URL("../kingdom.html", import.meta.url), "utf8");
  assert.match(html, /function queueProgressPercent\(startedAt,completesAt,now=Date\.now\(\)\)/);
  assert.match(html, /data-started=/);
  assert.match(html, /data-progress/);
  assert.match(html, /role="progressbar"/);
  assert.match(html, /queueProgressPercent\(el\.dataset\.started,el\.dataset\.completes,now\)/);
});

test("central do reino envia feedback e registra analytics da sessão", async () => {
  const html = await readFile(new URL("../kingdom.html", import.meta.url), "utf8");
  assert.match(html, /id="feedbackForm"/);
  assert.match(html, /request\("\/game\/feedback"/);
  assert.match(html, /request\("\/game\/analytics"/);
  assert.match(html, /kingdom\.opened/);
});

test("Playwright test tooling and diagnostics are excluded from public assets", async () => {
  const ignored = await readFile(new URL("../.assetsignore", import.meta.url), "utf8");
  for (const path of ["tests/", "playwright.config.js", "playwright-report/", "test-results/"]) {
    assert.ok(ignored.split(/\r?\n/).includes(path), "public asset ignore rule missing: " + path);
  }
});

test("PWA cache version is bumped when static UI changes", async () => {
  const worker = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const cacheVersion = Number(worker.match(/const CACHE_NAME="clash-of-izzy-shell-v(\d+)"/)?.[1] || 0);
  assert.ok(cacheVersion > 40, `expected Service Worker cache version above v40, got v${cacheVersion || "missing"}`);
  assert.match(worker, /valhalla-admin-ui\.js/);
  assert.match(worker, /styles\/valhalla-admin\.css/);
  assert.match(worker, /valhalla-shop-ui\.js/);
  assert.match(worker, /styles\/valhalla-shop\.css/);
});


test("reino oferece recuperação de conta após 401/403 sem apagar a sessão", async () => {
  const html = await readFile(new URL("../kingdom.html", import.meta.url), "utf8");
  assert.match(html, /failure\.status=response\.status/);
  assert.match(html, /error\?\.status===401\|\|error\?\.status===403/);
  assert.match(html, /accountLink\.href="\/account\.html"/);
  assert.match(html, /loading\.append\(accountLink\)/);
  assert.doesNotMatch(html, /localStorage\.removeItem\("coi_game_token"\)/);
});
