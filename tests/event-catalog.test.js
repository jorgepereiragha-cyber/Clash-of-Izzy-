import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { EVENT_CATALOG, getEventPresentation, isIzzyAndroidApp } from "../event-catalog.js";

test("o catálogo mundial contém sete eventos únicos, incluindo Shiva e Khali", () => {
  assert.equal(EVENT_CATALOG.length, 7);
  assert.equal(new Set(EVENT_CATALOG.map(event => event.key)).size, 7);
  assert.ok(EVENT_CATALOG.some(event => event.name === "Shiva"));
  assert.ok(EVENT_CATALOG.some(event => event.name === "Khali"));
});

test("somente Anjo da Morte mostra recompensa já implementada como crédito real", () => {
  const previews = EVENT_CATALOG.filter(event => event.rewardMode === "preview");
  assert.equal(previews.length, 5);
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
      const art = await readFile(new URL(".." + (event.androidImage || event.image), import.meta.url));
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

test("dossiês distinguem um chefe jogável de três conceitos e não acrescentam rotas ou saques", () => {
  const events = getEventPresentation();
  const creatures = events.filter(event => event.bossDossier);
  assert.deepEqual(creatures.map(event => event.key), ["angel_of_death", "wild_hunt", "shiva", "khali"]);
  assert.equal(creatures[0].bossDossier.status, "Guia do encontro");
  assert.match(creatures[0].bossDossier.lines.join(" "), /50\.000 tropas/);
  for (const event of creatures.slice(1)) {
    assert.equal(event.bossDossier.status, "Conceito · não jogável");
    assert.equal(event.rewardMode, "preview");
    assert.equal(event.href, undefined);
  }
});

test("vida ausente ou ilegível nunca é apresentada como chefe derrotado", () => {
  for (const hp of [null, undefined, "", false, "inválida"]) {
    const [angel] = getEventPresentation({ eventState: { event: { status: "active", boss_hp_remaining: hp } } });
    assert.notEqual(angel.status.label, "Chefe derrotado");
  }
});

test("Vigília do Eclipse entrega seis WebPs locais, com ampliação e sem compra ou equipagem", async () => {
  const html = await readFile(new URL("../events.html", import.meta.url), "utf8");
  const gallery = html.match(/<section class="panel vigilia-collection"[\s\S]+?<\/section>/)?.[0] ?? "";
  const paths = Array.from(gallery.matchAll(/data-src="(\/assets\/art\/vigilia\/[a-z-]+\.webp)"/g), match => match[1]);
  assert.equal(new Set(paths).size, 6);
  assert.match(gallery, /não podem ser equipadas/);
  assert.equal(Array.from(gallery.matchAll(/class="vigilia-open"/g)).length,6);
  assert.doesNotMatch(gallery, /<(?:a|form)\b|data-action=|Comprar|Equipar/);
  const arts = await Promise.all(paths.map(path => readFile(new URL(".." + path, import.meta.url))));
  for (const art of arts) {
    assert.equal(art.subarray(8,12).toString("ascii"),"WEBP");
    assert.ok(art.length < 85_000);
  }
  for (const id of ["angel_of_death","wild_hunt","shiva","khali"]) {
    const card = EVENT_CATALOG.find(item => item.key === id);
    assert.match(card.androidImage, /\.webp$/);
    const art=await readFile(new URL(".."+card.androidImage,import.meta.url));
    assert.ok(art.length<100_000);
    assert.match(card.fallbackImage, /\.svg$/);
  }
});


test("identificador do APK, não Android genérico, habilita a apresentação exclusiva", () => {
  for(const ua of ["Mozilla Android wv","Mozilla Android Chrome","MyClashOfIzzyAndroid/1","ClashOfIzzyAndroid/"]) assert.equal(isIzzyAndroidApp(ua),false);
  assert.equal(isIzzyAndroidApp("Mozilla Android wv ClashOfIzzyAndroid/1"),true);
});
