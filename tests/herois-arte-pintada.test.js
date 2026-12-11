import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { HERO_TEMPLATES, resolveHeroPortrait } from "../hero-catalog.js";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
const paintedPath = hero => hero.art || hero.portrait_webp || null;

test("inventário exato: 77 heróis, 77 com retrato pintado, 0 em produção", () => {
  const all = Object.entries(HERO_TEMPLATES);
  const summonable = all.filter(([, hero]) => hero.status !== "design");
  const design = all.filter(([, hero]) => hero.status === "design");
  assert.equal(all.length, 77);
  assert.equal(summonable.length, 65);
  assert.equal(design.length, 12);
  assert.equal(all.filter(([, hero]) => paintedPath(hero)).length, 77);
  assert.equal(summonable.filter(([, hero]) => paintedPath(hero)).length, 65);
  assert.equal(design.filter(([, hero]) => paintedPath(hero)).length, 12);
  assert.equal(all.filter(([, hero]) => !paintedPath(hero)).length, 0);
  const byRarity = {};
  for (const [, hero] of all) {
    byRarity[hero.rarity] ??= { total: 0, painted: 0 };
    byRarity[hero.rarity].total++;
    if (paintedPath(hero)) byRarity[hero.rarity].painted++;
  }
  assert.deepEqual(byRarity, {
    white: { total: 18, painted: 18 },
    blue: { total: 19, painted: 19 },
    purple: { total: 22, painted: 22 },
    gold: { total: 18, painted: 18 },
  });
  for (const [key, hero] of all) {
    const resolved = resolveHeroPortrait(hero);
    assert.equal(resolved.status, paintedPath(hero) ? "pintado" : "em_producao", key);
    assert.equal(resolved.webp, paintedPath(hero), key);
  }
});

test("todo retrato pintado apontado existe como WebP oficial local", async () => {
  for (const [key, hero] of Object.entries(HERO_TEMPLATES)) {
    const path = paintedPath(hero);
    if (!path) continue;
    assert.match(path, /^\/assets\/art\/heroes\/izzy-[a-z0-9-]+\.webp$/, key);
    const bytes = await readFile(new URL(".." + path, import.meta.url));
    assert.equal(bytes.toString("ascii", 0, 4), "RIFF", key);
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP", key);
  }
});

test("card tem palco full-bleed, selo de poder e fallback honesto sem emoji", async () => {
  const ui = await read("equipment-system.js");
  assert.match(ui, /hero-roster-stage/);
  assert.match(ui, /hero-roster-stage-copy/);
  assert.match(ui, /hero-roster-power/);
  assert.match(ui, /Poder \\u00d7/);
  assert.match(ui, /hero-painted-art/);
  assert.match(ui, /Retrato em produção/);
  assert.match(ui, /is-production/);
  assert.match(ui, /preserveAspectRatio","xMidYMid slice"/);
  assert.match(ui, /B\\u00f4nus de batalha/);
  // O contrato estrito de caminho local continua: nada de URL arbitrária.
  assert.match(ui, /suppliedPath!==webp/);
});

test("CSS: retrato em destaque, moldura/brilho por raridade e % dourados", async () => {
  const css = await read("styles/heroes.css");
  assert.match(css, /\.hero-roster-stage\{position:relative;height:248px/);
  assert.match(css, /img\.hero-painted-art\{object-fit:cover;object-position:center 22%\}/);
  assert.match(css, /\.hero-roster-card\[data-hero-rarity="gold"\]\{box-shadow:[^}]*#f4cb69/);
  assert.match(css, /\.hero-roster-card\[data-hero-rarity="purple"\]\{box-shadow:[^}]*#ba85ff/);
  assert.match(css, /\.hero-roster-power\{[^}]*color:#f3d27a[^}]*font-weight:900/);
  assert.match(css, /\.hero-roster-combat\{color:#f3d27a;font-size:12\.5px;font-weight:900/);
  assert.match(css, /\.hero-roster-production\{/);
});

test("cache v128 ou acima com os 65 retratos invocáveis no precache", async () => {
  const sw = await read("sw.js");
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 128, "cache v" + version);
  const summonablePainted = Object.values(HERO_TEMPLATES)
    .filter(hero => hero.status !== "design" && paintedPath(hero))
    .map(paintedPath);
  assert.equal(summonablePainted.length, 65);
  for (const path of summonablePainted) {
    assert.ok(sw.includes('"' + path + '"'), "fora do precache: " + path);
  }
});
