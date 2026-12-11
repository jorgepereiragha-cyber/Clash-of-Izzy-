import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { HERO_TEMPLATES, HERO_RARITY } from "../hero-catalog.js";
import { SKIN_BONUS_CAPS } from "../skin-catalog.js";
import {
  HERO_EXPANSION_CATALOG, EQUIPMENT_SKIN_CATALOG,
  HERO_EXPANSION_GDD_ANCHOR_PERCENT, EQUIPMENT_SKIN_GDD_ANCHOR_PERCENT,
  HERO_EXPANSION_RARITY_CAPS, EQUIPMENT_SKIN_UNLOCK_COSTS,
  normalizeHeroPercent, normalizeSkinPercent, skinBonusCap,
  getHeroEquipmentExpansionView,
} from "../hero-equipment-expansion-catalog.js";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");

test("pacote tem 70 heróis HER_01..70 e 25 skins EQP_01..25 únicos, sem duplicar sistema", () => {
  assert.equal(HERO_EXPANSION_CATALOG.length, 70);
  assert.deepEqual(
    HERO_EXPANSION_CATALOG.map(h => h.id),
    Array.from({ length: 70 }, (_, i) => "HER_" + String(i + 1).padStart(2, "0")),
  );
  assert.equal(new Set(HERO_EXPANSION_CATALOG.map(h => h.name)).size, 70);
  assert.equal(EQUIPMENT_SKIN_CATALOG.length, 25);
  assert.deepEqual(
    EQUIPMENT_SKIN_CATALOG.map(s => s.id),
    Array.from({ length: 25 }, (_, i) => "EQP_" + String(i + 1).padStart(2, "0")),
  );
  assert.equal(new Set(EQUIPMENT_SKIN_CATALOG.map(s => s.name)).size, 25);
});

test("só 4 heróis correspondem aos jogáveis renomeados; 66 são expansão futura", () => {
  const mapped = HERO_EXPANSION_CATALOG.filter(h => h.canonicalKey);
  const future = HERO_EXPANSION_CATALOG.filter(h => !h.canonicalKey);
  assert.equal(mapped.length, 4);
  assert.equal(future.length, 66);
  // Trava anti-divergência: nome exibido é o do hero-catalog.js.
  for (const hero of mapped) {
    assert.equal(hero.status, "correspondente_jogavel");
    assert.equal(hero.canonicalName, HERO_TEMPLATES[hero.canonicalKey].name);
  }
  for (const hero of future) {
    assert.equal(hero.status, "expansao_futura");
    assert.equal(hero.canonicalName, null);
  }
  const byId = Object.fromEntries(HERO_EXPANSION_CATALOG.map(h => [h.id, h]));
  assert.equal(byId.HER_01.canonicalKey, "rei_artur");
  assert.equal(byId.HER_17.canonicalKey, "genghis_khan");
  assert.equal(byId.HER_21.canonicalKey, "joana_darc");
  assert.equal(byId.HER_63.canonicalKey, "merlin_arquimago");
  for (const skin of EQUIPMENT_SKIN_CATALOG) assert.equal(skin.status, "expansao_futura");
});

test("nenhum item usa arte de outro: retrato em produção, sem campo de arte", () => {
  for (const item of [...HERO_EXPANSION_CATALOG, ...EQUIPMENT_SKIN_CATALOG]) {
    assert.equal(item.portrait, "em_producao");
    assert.ok(!("art" in item) && !("portrait_webp" in item));
    assert.ok(item.artDirection.length > 10);
  }
});

test("heróis normalizados às faixas reais por raridade: âncora 75% vira o teto e nada estoura", () => {
  assert.equal(HERO_EXPANSION_GDD_ANCHOR_PERCENT, 75);
  assert.equal(normalizeHeroPercent(75, "Mítico"), 20);
  assert.equal(normalizeHeroPercent(75, "Comum"), 2.5);
  assert.equal(normalizeHeroPercent(100, "Épico"), 11); // teto duro
  assert.equal(normalizeHeroPercent(0, "Raro"), 0);
  assert.equal(normalizeHeroPercent("lixo", "Raro"), 0);
  const all = HERO_EXPANSION_CATALOG.flatMap(h => [...h.attackConfig.bonuses, ...h.defenseConfig.bonuses]);
  assert.ok(all.length >= 240);
  for (const hero of HERO_EXPANSION_CATALOG) {
    const cap = HERO_EXPANSION_RARITY_CAPS[hero.rarity].capPercent;
    assert.equal(hero.capPercent, cap);
    assert.ok(hero.base.marchSpeedBonusNormalizedPercent <= cap);
    for (const bonus of [...hero.attackConfig.bonuses, ...hero.defenseConfig.bonuses]) {
      assert.ok(bonus.gddPercent > 0);
      assert.ok(bonus.normalizedPercent > 0 && bonus.normalizedPercent <= cap);
      assert.equal(bonus.normalizedPercent, normalizeHeroPercent(bonus.gddPercent, hero.rarity));
      assert.equal(bonus.status, "proposta_aguardando_homologacao");
    }
  }
});

test("skins normalizadas aos SKIN_BONUS_CAPS reais por tipo de bônus", () => {
  assert.equal(EQUIPMENT_SKIN_GDD_ANCHOR_PERCENT, 60);
  assert.deepEqual({ ...SKIN_BONUS_CAPS }, {
    attackPercent: 2.5, defensePercent: 2.5, healthPercent: 2, criticalChancePercent: 0.75,
  });
  assert.equal(normalizeSkinPercent(60, "bonus_ataque_todas_tropas_pct"), 2.5);
  assert.equal(normalizeSkinPercent(60, "dano_critico_pct"), 0.75);
  assert.equal(normalizeSkinPercent(100, "bonus_vida_todas_tropas_pct"), 2);
  const all = EQUIPMENT_SKIN_CATALOG.flatMap(s => [...s.attackConfig.bonuses, ...s.defenseConfig.bonuses]);
  assert.ok(all.length >= 100);
  for (const bonus of all) {
    assert.equal(bonus.capPercent, skinBonusCap(bonus.key));
    assert.ok(bonus.normalizedPercent > 0 && bonus.normalizedPercent <= bonus.capPercent);
    assert.equal(bonus.normalizedPercent, normalizeSkinPercent(bonus.gddPercent, bonus.key));
    assert.equal(bonus.status, "proposta_aguardando_homologacao");
  }
});

test("habilidades e bônus de conjunto são proposta, sem poder aplicado", () => {
  for (const hero of HERO_EXPANSION_CATALOG) {
    assert.ok(hero.attackConfig.activeSkill.length > 10);
    assert.ok(hero.defenseConfig.passiveSkill.length > 10);
    assert.ok(hero.supremeSkill.length > 10);
    assert.equal(hero.supremeSkillStatus, "proposta_aguardando_homologacao");
  }
  for (const skin of EQUIPMENT_SKIN_CATALOG) {
    assert.ok(skin.setBonus6Pieces.length > 10);
    assert.equal(skin.setBonusStatus, "proposta_aguardando_homologacao");
  }
});

test("economia valorizada: fragmentos reais por raridade e custo de skin escasso, sem cobrança", () => {
  for (const hero of HERO_EXPANSION_CATALOG) {
    assert.equal(hero.fragmentsProposal, HERO_RARITY[hero.canonicalRarity].fragments);
  }
  const order = ["Comum", "Raro", "Épico", "Lendário", "Mítico"];
  for (let i = 1; i < order.length; i++) {
    for (const resource of ["gold", "iron", "castle"]) {
      assert.ok(EQUIPMENT_SKIN_UNLOCK_COSTS[order[i]][resource] > EQUIPMENT_SKIN_UNLOCK_COSTS[order[i - 1]][resource]);
    }
  }
  for (const skin of EQUIPMENT_SKIN_CATALOG) {
    assert.deepEqual(skin.unlockCostProposal, EQUIPMENT_SKIN_UNLOCK_COSTS[skin.rarity]);
    assert.ok(!("gems" in skin.unlockCostProposal) && !("pix" in skin.unlockCostProposal));
  }
});

test("visão carrega nome oficial; servidor e tela consomem sem inventar poder", async () => {
  const view = getHeroEquipmentExpansionView();
  assert.match(view.title, /Clash of Izzy Oficial/);
  assert.equal(view.heroes.length, 70);
  assert.equal(view.equipmentSkins.length, 25);
  const [worker, page, sw, assetsIgnore, assetsIgnoreBeta] = await Promise.all([
    read("worker.js"), read("kingdom.html"), read("sw.js"), read(".assetsignore"), read(".assetsignore.beta"),
  ]);
  assert.match(worker, /from "\.\/hero-equipment-expansion-catalog\.js"/);
  assert.match(worker, /heroEquipmentExpansion:getHeroEquipmentExpansionView\(\)/);
  assert.match(page, /id="heroEquipmentExpansion"/);
  assert.match(page, /Pacote de expansão: 70 heróis e 25 skins · Clash of Izzy Oficial/);
  assert.match(page, /Retrato em produção/);
  assert.match(page, /proposta aguardando homologação/);
  assert.match(page, /renderHeroEquipmentExpansion\(\)/);
  assert.ok(Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]) >= 140);
  assert.match(assetsIgnore, /^hero-equipment-expansion-catalog\.js$/m);
  assert.match(assetsIgnoreBeta, /^hero-equipment-expansion-catalog\.js$/m);
});
