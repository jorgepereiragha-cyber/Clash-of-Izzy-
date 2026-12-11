import test from "node:test";
import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";
import {
  DRAGON_ART,
  DRAGON_SCENE_ART,
  MONSTER_TYPE_VISUAL,
  dragonArt,
  dragonRarityClass,
  hpPercent,
  hpPercentLabel,
  monsterPresentation,
  monsterRewardLines,
} from "../scripts/monster-dragon-visual.js";
import { DRAGON_CATALOG } from "../dragon-catalog.js";
import { MONSTER_TYPES, monsterEntry } from "../monster-catalog.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const exists = async (path) => {
  await access(new URL(".." + path, import.meta.url));
  return true;
};

test("9 dragões com arte pintada própria, espelho exato do catálogo canônico", async () => {
  assert.equal(DRAGON_CATALOG.length, 9);
  assert.deepEqual(Object.keys(DRAGON_ART).sort(), DRAGON_CATALOG.map((d) => d.key).sort());
  for (const dragon of DRAGON_CATALOG) {
    assert.equal(DRAGON_ART[dragon.key], dragon.art, dragon.key);
    await exists(dragon.art);
  }
  await exists(DRAGON_SCENE_ART);
  assert.equal(dragonArt("chave_forjada"), null);
  assert.equal(dragonRarityClass("gold"), "rarity-legendary");
  assert.equal(dragonRarityClass("purple"), "rarity-epic");
  assert.equal(dragonRarityClass("blue"), "rarity-rare");
});

test("monstro do mapa: vida %, coordenadas, raridade e selo de chefe", () => {
  const apex = monsterEntry("ember_drake", 30);
  const view = monsterPresentation({
    monster_key: "ember_drake", name: apex.name, level: 30,
    hp: 180000, max_hp: 360000, x: 12, z: 40, catalog: apex,
  });
  assert.equal(view.hpPercent, 50);
  assert.equal(view.hpPercentLabel, "50,0%");
  assert.equal(view.coordsLabel, "X 12 · Z 40");
  assert.equal(view.rarity, "lendário");
  assert.equal(view.rarityClass, "rarity-legendary");
  assert.equal(view.seal, "Chefe do mapa");
  assert.equal(view.element, "Fogo");
  assert.equal(view.art, "/assets/art/monsters/izzy-monstro-draco-brasas-anciao.webp");
  assert.equal(view.artNote, "Retrato pintado próprio · Draco Ancião das Brasas");
  assert.equal(hpPercent(999999, 100), 100);
  assert.equal(hpPercent(-5, 100), 0);
  assert.equal(hpPercentLabel(1, 3), "33,3%");
  const wolf = monsterPresentation({ monster_key: "ash_wolf", name: "Lobo das Cinzas", level: 1, hp: 240, max_hp: 240, x: -12, z: 24, catalog: monsterEntry("ash_wolf", 1) });
  assert.equal(wolf.coordsLabel, "X -12 · Z 24");
  assert.equal(wolf.seal, null);
  assert.equal(wolf.rarity, "comum");
});

test("recompensa visível só do catálogo do servidor, proposta rotulada", () => {
  const real = monsterPresentation({ monster_key: "ash_wolf", level: 1, hp: 240, max_hp: 240, x: 0, z: 0, catalog: monsterEntry("ash_wolf", 1) });
  assert.deepEqual(real.rewardLines.map((line) => line.text), ["180 Comida", "120 Madeira"]);
  assert.equal(real.rewardNote, "Recompensa da caçada");
  const elder = monsterPresentation({ monster_key: "ember_drake", level: 30, hp: 360000, max_hp: 360000, x: 0, z: 0, catalog: monsterEntry("ember_drake", 30) });
  assert.ok(elder.rewardLines.some((line) => line.text === "200 Diamantes"));
  assert.ok(elder.rewardLines.some((line) => line.text === "6 Essência de Monstro"));
  assert.equal(elder.rewardNote, "Recompensa prevista · aguardando homologação");
  assert.deepEqual(monsterRewardLines(null), []);
  assert.deepEqual(monsterRewardLines({ rewards: { food: 0, gems: -3 } }), []);
});

test("tipos do mapa espelham o catálogo: elemento e habitat reais", () => {
  assert.equal(MONSTER_TYPES.length, 6);
  for (const type of MONSTER_TYPES) {
    assert.equal(MONSTER_TYPE_VISUAL[type.key].element, type.element, type.key);
    assert.equal(MONSTER_TYPE_VISUAL[type.key].habitat, type.habitat, type.key);
  }
});

test("ligação nas telas: nome oficial, sem emoji de dragão, cache v137 ou acima", async () => {
  const [world, kingdom, preview, worldMap, sw, css] = await Promise.all([
    read("world.html"), read("kingdom.html"), read("scripts/world-monster-preview.js"),
    read("world-map.js"), read("sw.js"), read("styles/monster-dragon.css"),
  ]);
  assert.match(world, /Monstros do mapa · Clash of Izzy Oficial/);
  assert.match(world, /monster-dragon\.css/);
  assert.match(kingdom, /Dragões do reino · Clash of Izzy Oficial/);
  assert.match(kingdom, /monster-dragon\.css/);
  assert.match(kingdom, /dragon-stage/);
  assert.doesNotMatch(kingdom, /🐉/);
  assert.match(preview, /monsterPresentation/);
  assert.match(preview, /monster-hp-fill/);
  assert.match(worldMap, /monsterPresentation/);
  assert.match(css, /rarity-legendary/);
  assert.match(css, /monster-hp-track/);
  const cache = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(cache >= 137, "cache " + cache);
  assert.match(sw, /monster-dragon\.css/);
  assert.match(sw, /monster-dragon-visual\.js/);
  // 8 artes de dragão no precache opcional; a do Dragão da Coroa
  // (imperial_drake, também mascote) é sob demanda por desenho — trava em
  // pet-painted-art.test.js exige que ela NÃO pese no shell offline.
  for (const [key, art] of Object.entries(DRAGON_ART)) {
    if (key === "imperial_drake") assert.ok(!sw.includes('"' + art + '"'), art + " sob demanda, fora do precache");
    else assert.ok(sw.includes(art), art);
  }
  // Arte de monstro/dragão nunca no shell essencial que bloqueia a instalação.
  assert.doesNotMatch(sw, /const required = \[[^\]]*dragons/);
});
