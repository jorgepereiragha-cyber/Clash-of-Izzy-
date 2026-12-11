// Monstros por faixa de nível e equipamentos épicos por peça (artes pintadas
// do Jorge), sem duplicar o Lobo das Cinzas e sem poder/cobrança inventados.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { ASH_WOLF_ART, MONSTER_BAND_ART, monsterBandArt, monsterPresentation } from "../scripts/monster-dragon-visual.js";
import { VIP_EPIC_EQUIPMENT, vipShopView } from "../vip-shop-catalog.js";
import { VIP_EPIC_EQUIPMENT_ART, VIP_EPIC_SLOT_ART } from "../scripts/vip-showcase.js";

const read = (p) => readFile(new URL("../" + p, import.meta.url), "utf8");

test("7 monstros pintados por faixa, leves, sem duplicar o Lobo das Cinzas", async () => {
  assert.equal(MONSTER_BAND_ART.length, 7);
  const arts = new Set();
  for (const band of MONSTER_BAND_ART) {
    assert.ok(!arts.has(band.art), band.art + " única");
    arts.add(band.art);
    assert.notEqual(band.art, ASH_WOLF_ART.base);
    assert.notEqual(band.art, ASH_WOLF_ART.elder);
    const bytes = await readFile(new URL(".." + band.art, import.meta.url));
    assert.ok(bytes.length > 10000 && bytes.length < 200000, band.art + " leve");
  }
  assert.equal(monsterBandArt(1).name, "Goblin Saqueador");
  assert.equal(monsterBandArt(8).name, "Lobo Atroz");
  assert.equal(monsterBandArt(30).name, "Golem de Magma");
  assert.equal(monsterBandArt(35).name, "Hidra do Veneno");
  assert.equal(monsterBandArt(99), null);
  // Vida % e coordenadas reais no card; ash_wolf mantém arte própria.
  const troll = monsterPresentation({ monster_key: "frost_bear", name: "Urso da Geada", level: 18, hp: 9000, max_hp: 18000, x: -20, z: 14 });
  assert.match(troll.art, /izzy-monstro-urso-geada\.webp/);
  assert.equal(troll.hpPercentLabel, "50,0%");
  assert.equal(troll.coordsLabel, "X -20 · Z 14");
  assert.match(troll.artNote, /Retrato pintado próprio · Urso da Geada/);
  const wolf = monsterPresentation({ monster_key: "ash_wolf", level: 8, hp: 10, max_hp: 10, x: -12, z: 24 });
  assert.equal(wolf.art, ASH_WOLF_ART.base);
});

test("8 equipamentos épicos por peça, % nos tetos, proposta sem cobrança", async () => {
  assert.equal(VIP_EPIC_EQUIPMENT.length, 8);
  assert.equal(vipShopView().counts.epicEquipment, 8);
  assert.equal(vipShopView().purchaseAvailable, false);
  const slots = new Set();
  for (const item of VIP_EPIC_EQUIPMENT) {
    assert.equal(item.rarity, "purple");
    assert.equal(item.source, "proposta");
    assert.ok(item.gemPrice > 0);
    assert.ok(!slots.has(item.slot), item.slot + " único");
    slots.add(item.slot);
    assert.ok(item.bonuses.attackPercent <= 2.5 && item.bonuses.defensePercent <= 2.5);
    assert.ok(item.bonuses.healthPercent <= 2 && item.bonuses.criticalChancePercent <= 0.75);
    const art = VIP_EPIC_EQUIPMENT_ART[item.id];
    assert.ok(art, item.id + " com arte");
    const bytes = await readFile(new URL(".." + art, import.meta.url));
    assert.ok(bytes.length > 10000 && bytes.length < 200000, art + " leve");
  }
  // Roxo da vitrine existente ganha arte por slot (5 slots da forja).
  assert.deepEqual(Object.keys(VIP_EPIC_SLOT_ART).sort(), ["accessory", "armor", "boots", "helmet", "weapon"]);
});

test("ligação vitrine/mapa e cache v153+, artes no precache opcional", async () => {
  const [visual, showcase, sw] = await Promise.all([
    read("scripts/monster-dragon-visual.js"), read("scripts/vip-showcase.js"), read("sw.js")]);
  assert.match(visual, /MONSTER_BAND_ART/);
  assert.match(showcase, /Equipamentos Épicos/);
  assert.match(showcase, /sem poder aplicado e sem botão de compra/);
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 153, "cache v153 ou acima: " + version);
  for (const band of MONSTER_BAND_ART) assert.ok(sw.includes(band.art), band.art + " no precache");
  for (const art of Object.values(VIP_EPIC_EQUIPMENT_ART)) assert.ok(sw.includes(art), art + " no precache");
  const required = sw.match(/const required = \[([^\]]+)\]/)[1];
  assert.ok(!required.includes("izzy-monstro") && !required.includes("izzy-epico"), "fora do shell essencial");
});
