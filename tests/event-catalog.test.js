import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { EVENT_CATALOG, getEventPresentation } from "../event-catalog.js";

test("o catálogo mundial contém oito eventos únicos, incluindo Shiva e Khali", () => {
  assert.equal(EVENT_CATALOG.length, 8);
  assert.equal(new Set(EVENT_CATALOG.map(event => event.key)).size, 8);
  assert.ok(EVENT_CATALOG.some(event => event.name === "Shiva"));
  assert.ok(EVENT_CATALOG.some(event => event.name === "Khali"));
});

test("somente Anjo da Morte mostra recompensa já implementada como crédito real", () => {
  const previews = EVENT_CATALOG.filter(event => event.rewardMode === "preview");
  assert.equal(previews.length, 6);
  assert.ok(previews.every(event => !event.href));
  assert.equal(EVENT_CATALOG.find(event => event.key === "angel_of_death").rewardMode, "actual");
  assert.equal(EVENT_CATALOG.find(event => event.key === "valhalla").rewardMode, "conditional");
});

test("o status do Anjo da Morte acompanha o Worker, inclusive chefe derrotado", () => {
  const active = getEventPresentation({
    eventState: { event: { status: "active", boss_hp_remaining: 50 } }
  }).find(event => event.key === "angel_of_death");
  const defeated = getEventPresentation({
    eventState: { event: { status: "active", boss_hp_remaining: 0 } }
  }).find(event => event.key === "angel_of_death");
  const scheduled = getEventPresentation({
    eventState: { event: { status: "scheduled", boss_hp_remaining: 500 } }
  }).find(event => event.key === "angel_of_death");

  assert.equal(active.status.label, "Em andamento");
  assert.equal(defeated.status.label, "Chefe derrotado");
  assert.equal(scheduled.status.label, "Agendado");
});

test("Valhalla somente se apresenta como ativo quando a configuração do servidor confirma", () => {
  const inactive = getEventPresentation({ valhallaConfig: { active: false, dailyRunesReward: 100 } })
    .find(event => event.key === "valhalla");
  const active = getEventPresentation({ valhallaConfig: { active: true, dailyRunesReward: 125 } })
    .find(event => event.key === "valhalla");
  assert.equal(inactive.status.label, "Desativado no servidor");
  assert.equal(active.status.label, "Ativo no servidor");
  assert.match(active.rewardText, /125 Runas diárias/);
});

test("cada card tem arte local; a capa WebP tem fallback SVG e tamanho limitado", async () => {
  for (const event of EVENT_CATALOG) {
    assert.match(event.image, /^\/assets\/art\/events\/[a-z-]+\.(?:svg|webp)$/);
    if (event.fallbackImage) {
      const art = await readFile(new URL(".." + event.image, import.meta.url));
      assert.equal(art.subarray(8,12).toString("ascii"),"WEBP");
      assert.ok(art.length < 100_000);
      assert.match(event.fallbackImage, /^\/assets\/art\/events\/[a-z-]+\.svg$/);
    }
    const path = new URL(".." + (event.fallbackImage || event.image), import.meta.url);
    const svg = await readFile(path, "utf8");
    assert.match(svg, /<svg\b/);
    assert.match(svg, /<title\b/);
    assert.doesNotMatch(svg, /<script\b|(?:href|src)=["']https?:\/\//i);
  }
});

test("a página, CSS e Service Worker integram o hub na PWA", async () => {
  const [html, js, sw, navigation] = await Promise.all([
    readFile(new URL("../events.html", import.meta.url), "utf8"),
    readFile(new URL("../events.js", import.meta.url), "utf8"),
    readFile(new URL("../sw.js", import.meta.url), "utf8"),
    readFile(new URL("../navigation.js", import.meta.url), "utf8"),
  ]);
  assert.match(html, /id="worldEventGrid"/);
  assert.match(html, /href="\/styles\/events-hub\.css"/);
  assert.match(html, /id="angel-event"/);
  assert.match(js, /renderWorldEventCards/);
  assert.match(js, /loadValhallaEventConfig/);
  const cacheVersion = Number(sw.match(/const CACHE_NAME="clash-of-izzy-shell-v(\d+)"/)?.[1] || 0);
  assert.ok(cacheVersion > 40, `expected Service Worker cache version above v40, got v${cacheVersion || "missing"}`);
  assert.match(sw, /\/assets\/art\/events\/shiva\.svg/);
  assert.match(sw, /\/assets\/art\/events\/khali\.svg/);
  assert.match(navigation, /shiva khali/i);
});

test("capa de inverno otimizada continua somente prévia, com SVG offline", async () => {
  const event = EVENT_CATALOG.find(item => item.key === "festa_luzes_inverno");
  const sw = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  assert.equal(event.rewardMode, "preview");
  assert.equal(event.href, undefined);
  assert.match(event.image, /festa-luzes-inverno-card\.webp$/);
  assert.ok(sw.includes(JSON.stringify(event.fallbackImage)));
  assert.ok(!sw.includes(event.image), "capa deve carregar sob demanda");
});
