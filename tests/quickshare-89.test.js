import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { QUICKSHARE_ART, QUICKSHARE_COUNTS, QUICKSHARE_CAPS } from "../scripts/quickshare-art.js";
const read = p => readFile(new URL("../" + p, import.meta.url), "utf8");

test("inventário exato: 80 artes em 6 categorias (89 arquivos com 9 configs)", () => {
  assert.deepEqual({ ...QUICKSHARE_COUNTS }, { heroes: 42, dragons: 11, monsters: 8, equipment: 8, castles: 5, events: 6 });
  const all = Object.values(QUICKSHARE_ART).flat();
  assert.equal(all.length, 80);
  assert.equal(new Set(all.map(i => i.art)).size, 80);
  assert.equal(new Set(all.map(i => i.id)).size, 80);
});

test("toda placa existe como WebP leve recortado, sem texto do pacote", async () => {
  for (const item of Object.values(QUICKSHARE_ART).flat()) {
    assert.match(item.art, /^\/assets\/art\/quickshare\/(heroes|dragons|monsters|equipment|castles|events)\/izzy-qs-[a-z0-9-]+\.webp$/, item.id);
    const bytes = await readFile(new URL(".." + item.art, import.meta.url));
    assert.equal(bytes.toString("ascii", 0, 4), "RIFF", item.id);
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP", item.id);
    assert.ok(bytes.length < 120_000, item.id + " pesada: " + bytes.length);
  }
});

test("honestidade: placa de catálogo, arte final em produção, sem poder aplicado", async () => {
  const js = await read("scripts/quickshare-art.js");
  assert.match(js, /placas geométricas chapadas/);
  assert.match(js, /arte final em produção/);
  assert.match(js, /nenhum poder extra é aplicado/);
  assert.doesNotMatch(js, /Kratos/);
  for (const item of Object.values(QUICKSHARE_ART).flat()) {
    assert.match(item.note, /produção|homologação|servidor/, item.id);
  }
});

test("% normalizados aos tetos reais, sem % inflado do pacote", () => {
  const percents = s => [...s.matchAll(/\+(\d+),(\d+)%/g)].map(m => Number(m[1] + "." + m[2]));
  for (const h of QUICKSHARE_ART.heroes) for (const p of percents(h.line)) assert.ok(p <= QUICKSHARE_CAPS.heroGold, h.id);
  for (const d of QUICKSHARE_ART.dragons) for (const p of percents(d.line)) assert.ok(p <= QUICKSHARE_CAPS.dragon, d.id);
  for (const c of QUICKSHARE_ART.castles) for (const p of percents(c.line)) assert.ok(p <= QUICKSHARE_CAPS.castleSkin, c.id);
  for (const e of QUICKSHARE_ART.equipment) for (const p of percents(e.line)) assert.ok(p <= 30, e.id);
});

test("cada categoria ligada na tela certa, nome oficial e cache v141+", async () => {
  const pages = { "kingdom.html": ["heroes", "dragons"], "world.html": ["monsters"], "equipment-ui.html": ["equipment"], "market.html": ["castles"], "events.html": ["events"] };
  for (const [page, cats] of Object.entries(pages)) {
    const html = await read(page);
    for (const cat of cats) assert.ok(html.includes(`data-quickshare="${cat}"`), page + " " + cat);
    assert.match(html, /quickshare-art\.css/); assert.match(html, /quickshare-art\.js/);
  }
  const js = await read("scripts/quickshare-art.js");
  assert.match(js, /Clash of Izzy Oficial/);
  const sw = await read("sw.js");
  assert.ok(Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]) >= 141);
  assert.match(sw, /quickshare-art\.js/);
  // 80 placas fora do precache essencial: sob demanda, sem pesar a instalação.
  assert.doesNotMatch(sw, /assets\/art\/quickshare/);
});
