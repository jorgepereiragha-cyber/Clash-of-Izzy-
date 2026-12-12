import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dragonSnapshotForDispatch, dragonFromMarchSnapshot, dragonForMarchSettlement, marchDragonView } from "../march-dragon.js";
import { heroSnapshotForDispatch, heroFromMarchSnapshot } from "../hero-occupancy.js";
import { getDragonCombatBonuses, DRAGON_CATALOG } from "../dragon-catalog.js";
import { marchDragonArt, marchCompanionLabel } from "../scripts/march-dragon-visual.js";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const hero = { id: 11, hero_key: "anu", level: 10, stars: 2, rarity: "gold" };
const equipped = { dragon_key: "storm_rune", level: 30, bond: 40 };

test("despacho congela herói + dragão juntos, sem quebrar o snapshot do herói", () => {
  const json = heroSnapshotForDispatch(hero, [], [], dragonSnapshotForDispatch(equipped));
  const parsed = JSON.parse(json);
  assert.deepEqual(parsed.dragon, { dragon_key: "storm_rune", level: 30, bond: 40 });
  assert.equal(heroFromMarchSnapshot(json, "anu").level, 10);
  // Trocar de dragão no meio da marcha não muda a liquidação.
  const swapped = { dragon_key: "imperial_drake", level: 100, bond: 100 };
  assert.deepEqual(dragonForMarchSettlement(json, swapped), { dragon_key: "storm_rune", level: 30, bond: 40 });
  // Sem herói, o dragão ainda acompanha; sem dragão, null explícito.
  assert.deepEqual(JSON.parse(heroSnapshotForDispatch(null, [], [], dragonSnapshotForDispatch(equipped))).dragon.dragon_key, "storm_rune");
  assert.equal(JSON.parse(heroSnapshotForDispatch(hero, [], [], dragonSnapshotForDispatch(null))).dragon, null);
  assert.equal(dragonForMarchSettlement(heroSnapshotForDispatch(hero, [], [], null), equipped), null);
});

test("legado liquida como antes e snapshot adulterado não inventa poder", () => {
  const legacy = heroSnapshotForDispatch(hero, [], []); // formato anterior, sem campo dragon
  assert.equal(dragonFromMarchSnapshot(legacy).state, "legacy");
  assert.deepEqual(dragonForMarchSettlement(legacy, equipped), { dragon_key: "storm_rune", level: 30, bond: 40 });
  assert.equal(dragonFromMarchSnapshot(null).state, "legacy");
  for (const bad of ["{quebrado", JSON.stringify({ hero_key: "anu", dragon: { dragon_key: "dragao_inventado", level: 100, bond: 100 } }),
    JSON.stringify({ hero_key: "anu", dragon: "storm_rune" })]) {
    assert.equal(dragonForMarchSettlement(bad, equipped), null, bad);
  }
  // Nível/vínculo fora da faixa são presos a 1–100; % sempre do catálogo.
  const view = marchDragonView(JSON.stringify({ hero_key: "anu", dragon: { dragon_key: "storm_rune", level: 999, bond: -5, attackPercent: 99 } }), null);
  assert.equal(view.level, 100); assert.equal(view.bond, 1);
  assert.equal(view.attackPercent, getDragonCombatBonuses({ dragon_key: "storm_rune", level: 100, bond: 1 }).attackPercent);
  assert.ok(view.attackPercent <= 5.5);
});

test("visão da marcha: arte oficial existente, nome, nível e % reais dos 9 dragões", () => {
  for (const dragon of DRAGON_CATALOG) {
    const view = marchDragonView(JSON.stringify({ hero_key: "anu", dragon: { dragon_key: dragon.key, level: 20, bond: 20 } }), null);
    assert.equal(view.name, dragon.name);
    assert.equal(view.art, dragon.art);
    assert.ok(existsSync(new URL(".." + dragon.art, import.meta.url)), dragon.art);
    assert.equal(marchDragonArt(view), dragon.art);
    assert.equal(view.frozen, true);
  }
  assert.equal(marchDragonArt({ art: "https://exemplo.invalid/dragao.webp" }), null);
  const label = marchCompanionLabel({ hero: { key: "anu", name: "Anu", level: 10 },
    dragon: marchDragonView(JSON.stringify({ dragon: { dragon_key: "storm_rune", level: 30, bond: 40 } }), null) });
  assert.match(label, /Herói: Anu · Nv\. 10/);
  assert.match(label, /Dragão: Fúria Rúnica · Nv\. 30 · ATQ \+\d,\d\d% · DEF \+\d,\d\d% · congelado no despacho/);
});

test("ligação: servidor congela/liquida/expõe, mapa mostra e formação seleciona", () => {
  const worker = read("worker.js"), worldMap = read("world-map.js"), world = read("world.html"), sw = read("sw.js");
  assert.match(worker, /dragonSnapshotForDispatch\(equippedDragon\)/);
  assert.match(worker, /dragonForMarchSettlement\(m\.hero_snapshot_json,dragon\)/);
  assert.match(worker, /companion:\{hero,dragon:marchDragonView\(snapshotJson,dragon\)\}/);
  assert.match(worker, /dragonSnapshotForDispatch\(combat\.dragonRow\)/);
  assert.match(read("monster-hunt-marches.js"), /hero_key,hero_snapshot_json/);
  assert.match(worldMap, /has-dragon/);
  assert.match(worldMap, /marchCompanionLabel\(march\.companion\)/);
  assert.match(worldMap, /type:"dragon_equip",dragonKey/);
  assert.match(world, /Dragão da marcha · Clash of Izzy Oficial/);
  assert.match(world, /march-dragon\.css/);
  assert.match(sw, /march-dragon-visual\.js/);
  assert.ok(Number(sw.match(/clash-of-izzy-shell-v(\d+)/)?.[1])>=138);
  for (const file of [".assetsignore", ".assetsignore.beta"]) assert.match(read(file), /^march-dragon\.js$/m);
});
