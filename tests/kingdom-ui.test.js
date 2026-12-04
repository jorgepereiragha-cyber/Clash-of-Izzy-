import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

test("homepage redireciona para o portal, sem link para jogar no navegador", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /http-equiv="refresh" content="0;url=\/portal\.html"/);
  assert.match(html, /href="\/portal\.html"/);
  assert.doesNotMatch(html, /id="play-now"|href="\.\/kingdom\.html"/);
});

test("central do reino consome estado e melhorias pela API autenticada", async () => {
  const html = await readFile(new URL("../kingdom.html", import.meta.url), "utf8");
  assert.match(html, /request\("\/game\/state"\)/);
  assert.match(html, /localStorage\.getItem\("coi_game_token"\)/);
  assert.match(html, /Seu acesso salvo foi preservado/);
  assert.match(html, /state\.recentEvents/);
  assert.match(html, /state\.territories/);
  assert.match(html, /state\.alliance/);
  assert.doesNotMatch(html, /localStorage\.removeItem\("coi_game_token"\)/);
});

test("melhoria do castelo envia um único comando e renderiza o estado confirmado", async () => {
  const html = await readFile(new URL("../kingdom.html", import.meta.url), "utf8");
  const code = (name, next) => {
    const start = html.indexOf("async function " + name + "(");
    const end = html.indexOf("\n" + next, start);
    assert.ok(start >= 0 && end > start, "função ausente: " + name);
    return html.slice(start, end);
  };
  const calls = [];
  const rendered = [];
  const confirmedState = { kingdom: { castle_level: 1 }, queues: [{ queue_type: "construction" }] };
  const context = {
    busy: false, state: { kingdom: { castle_level: 1 }, queues: [] },
    showActionNotice() {}, renderTrainingForm() {},
    showActionFailure(error) { throw error; },
    render() { rendered.push(context.state); },
    async request(path, options) {
      calls.push({ path, method: options?.method ?? "GET", body: options?.body });
      return path === "/game/state" ? { state: confirmedState } : {};
    }
  };
  await runInNewContext(code("submitQueue", "function renderTrainingForm") + "\n" +
    code("upgrade", "async function setNickname") + '\nupgrade("castle")', context, { timeout: 500 });
  assert.deepEqual(calls, [
    { path: "/game/action", method: "POST", body: JSON.stringify({ type: "upgrade", building: "castle" }) },
    { path: "/game/state", method: "GET", body: undefined }
  ]);
  assert.equal(context.state, confirmedState);
  assert.equal(rendered.at(-1), confirmedState);
  assert.equal(context.busy, false);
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
  const start = html.indexOf("function formatDuration(seconds){");
  const end = html.indexOf("function renderQueues(){", start);
  const clockStart = html.indexOf("function updateQueueClock()");
  const clockEnd = html.indexOf("function stopQueueTimers()", clockStart);
  assert.ok(start >= 0 && end > start && clockStart >= 0 && clockEnd > clockStart);
  const from = "2026-12-01T12:00:00Z", to = "2026-12-01T12:10:00Z";
  const attributes = {};
  const bar = {style:{},parentElement:{setAttribute(name,value){attributes[name]=value;}}};
  const el = {dataset:{started:from,completes:to},textContent:"",closest(){return {querySelector(){return bar;}};}};
  const doc = {hidden:false,querySelectorAll(selector){
    assert.equal(selector,"#queues .queue-remaining[data-completes]");
    return [el];
  }};
  const clock = new Function("document","Date",html.slice(start,end)+html.slice(clockStart,clockEnd)+"\nreturn updateQueueClock;");
  let now = Date.parse(from)+300000;
  const FakeDate = class extends Date {static now(){return now;}};
  const update = clock(doc,FakeDate);
  update();
  assert.equal(el.textContent,"5m 00s");
  assert.equal(bar.style.width,"50%");
  assert.equal(attributes["aria-valuenow"],"50");
  assert.equal(attributes["aria-valuetext"],"5m 00s");
  now = Date.parse(to);
  update();
  assert.equal(el.textContent,"Aguardando confirmação");
  assert.equal(el.dataset.queueStatus,"pending");
  assert.equal(attributes["aria-valuenow"],"100");
  assert.equal(attributes["aria-valuetext"],"Aguardando confirmação");
  el.dataset.completes = "invalid";
  update();
  assert.equal(el.textContent,"Horário indisponível");
  assert.equal(attributes["aria-valuenow"],"0");
  doc.hidden = true;
  el.textContent = "preservado";
  update();
  assert.equal(el.textContent,"preservado");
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
