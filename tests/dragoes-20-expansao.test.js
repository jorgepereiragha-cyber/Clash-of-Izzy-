import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DRAGON_CATALOG, DRAGON_BY_KEY, DRAGON_BONUS_CAP, getDragonCombatBonuses } from "../dragon-catalog.js";
import {
  DRAGON_EXPANSION_CATALOG, DRAGON_EXPANSION_GDD_ANCHOR_PERCENT,
  DRAGON_EXPANSION_UNLOCK_COSTS, DRAGON_ELEMENTAL_MATRIX_PROPOSAL,
  normalizeGddPercent, dragonStanceView, getDragonExpansionView,
} from "../dragon-expansion-catalog.js";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");

test("pacote tem 20 dragões DRG_01..20 únicos, sem duplicar o sistema canônico", () => {
  assert.equal(DRAGON_EXPANSION_CATALOG.length, 20);
  assert.deepEqual(
    DRAGON_EXPANSION_CATALOG.map(d => d.id),
    Array.from({ length: 20 }, (_, i) => "DRG_" + String(i + 1).padStart(2, "0")),
  );
  assert.equal(new Set(DRAGON_EXPANSION_CATALOG.map(d => d.name)).size, 20);
  // Nenhum nome do pacote colide com um canônico: são catálogos distintos.
  const canonicalNames = new Set(DRAGON_CATALOG.map(d => d.name));
  assert.ok(DRAGON_EXPANSION_CATALOG.every(d => !canonicalNames.has(d.name)));
});

test("9 correspondem 1-para-1 aos canônicos por elemento/papel; 11 são expansão futura", () => {
  const mapped = DRAGON_EXPANSION_CATALOG.filter(d => d.canonicalKey);
  const future = DRAGON_EXPANSION_CATALOG.filter(d => !d.canonicalKey);
  assert.equal(mapped.length, 9);
  assert.equal(future.length, 11);
  // Trava anti-divergência: cada canônico aparece exatamente uma vez e o
  // nome exibido é o do dragon-catalog.js, nunca uma cópia divergente.
  assert.deepEqual(new Set(mapped.map(d => d.canonicalKey)), new Set(DRAGON_CATALOG.map(d => d.key)));
  for (const dragon of mapped) {
    assert.equal(dragon.status, "correspondente_jogavel");
    assert.equal(dragon.canonicalName, DRAGON_BY_KEY[dragon.canonicalKey].name);
  }
  for (const dragon of future) {
    assert.equal(dragon.status, "expansao_futura");
    assert.equal(dragon.canonicalName, null);
  }
  const byId = Object.fromEntries(DRAGON_EXPANSION_CATALOG.map(d => [d.id, d]));
  assert.equal(byId.DRG_01.canonicalKey, "ember_wyrm");    // Ignis (Fogo) ~ Brasa de Arven
  assert.equal(byId.DRG_02.canonicalKey, "frost_glimmer"); // Glacius (Gelo) ~ Aurora Glacial
  assert.equal(byId.DRG_03.canonicalKey, "storm_rune");    // Valkor (Raio) ~ Fúria Rúnica
  assert.equal(byId.DRG_05.canonicalKey, "abyss_wing");    // Umbra (Trevas) ~ Asa do Abismo
  assert.equal(byId.DRG_06.canonicalKey, "sun_ascendant"); // Aurelius (Luz) ~ Ascendente Solar
  assert.equal(byId.DRG_07.canonicalKey, "jade_guardian"); // Terrak (Terra) ~ Guardião Esmeralda
  assert.equal(byId.DRG_08.canonicalKey, "mist_talon");    // Zephyra (Vento) ~ Garra da Névoa
  assert.equal(byId.DRG_16.canonicalKey, "imperial_drake");// Midas (Ouro) ~ Dragão da Coroa
  assert.equal(byId.DRG_19.canonicalKey, "astral_aegis");  // Aether (Cósmico) ~ Égide Astral
});

test("20/20 com arte: 11 de expansão pintados próprios, 9 com arte do correspondente jogável", () => {
  for (const dragon of DRAGON_EXPANSION_CATALOG) {
    assert.match(dragon.portrait, /^\/assets\/art\/dragons\/izzy-[a-z-]+\.webp$/);
    assert.equal(dragon.portraitStatus, dragon.canonicalKey ? "correspondente_jogavel" : "pintado_expansao");
    if (dragon.canonicalKey) assert.equal(dragon.portrait, DRAGON_BY_KEY[dragon.canonicalKey].art);
    assert.ok(dragon.artDirection.length > 10);
  }
  const futureArt = DRAGON_EXPANSION_CATALOG.filter(d => !d.canonicalKey).map(d => d.portrait);
  assert.equal(new Set(futureArt).size, 11);
});

test("normalização proporcional ao teto de 5,5%: âncora 48% vira 5,5% e nada estoura", () => {
  assert.equal(DRAGON_BONUS_CAP, 5.5);
  assert.equal(DRAGON_EXPANSION_GDD_ANCHOR_PERCENT, 48);
  assert.equal(normalizeGddPercent(48), 5.5);
  assert.equal(normalizeGddPercent(24), 2.75);
  assert.equal(normalizeGddPercent(100), 5.5); // teto duro (ex.: bloqueio de espionagem do GDD)
  assert.equal(normalizeGddPercent(0), 0);
  assert.equal(normalizeGddPercent(-10), 0);
  assert.equal(normalizeGddPercent("lixo"), 0);
  const allBonuses = DRAGON_EXPANSION_CATALOG.flatMap(d => [...d.attackConfig.bonuses, ...d.defenseConfig.bonuses]);
  assert.ok(allBonuses.length >= 80);
  for (const bonus of allBonuses) {
    assert.ok(bonus.gddPercent > 0);
    assert.ok(bonus.normalizedPercent > 0 && bonus.normalizedPercent <= DRAGON_BONUS_CAP);
    assert.equal(bonus.normalizedPercent, normalizeGddPercent(bonus.gddPercent));
    assert.equal(bonus.status, "proposta_aguardando_homologacao");
  }
  for (const dragon of DRAGON_EXPANSION_CATALOG) {
    assert.ok(dragon.base.marchSpeedBonusNormalizedPercent <= DRAGON_BONUS_CAP);
  }
});

test("habilidades ativa/passiva/suprema e matriz elemental são proposta, sem poder aplicado", () => {
  for (const dragon of DRAGON_EXPANSION_CATALOG) {
    assert.equal(dragon.attackConfig.activeSkill.status, "proposta_aguardando_homologacao");
    assert.ok(dragon.attackConfig.activeSkill.name && dragon.attackConfig.activeSkill.effect);
    assert.ok(Number.isInteger(dragon.attackConfig.activeSkill.cooldownTurns));
    assert.equal(dragon.defenseConfig.passiveSkill.status, "proposta_aguardando_homologacao");
    assert.ok(dragon.defenseConfig.passiveSkill.name && dragon.defenseConfig.passiveSkill.effect);
    assert.equal(dragon.supremeSkillStatus, "proposta_aguardando_homologacao");
    assert.ok(dragon.supremeSkill.length > 10);
    assert.ok(dragon.attackConfig.focus && dragon.defenseConfig.focus);
  }
  assert.equal(DRAGON_ELEMENTAL_MATRIX_PROPOSAL.status, "proposta_aguardando_homologacao");
  assert.equal(DRAGON_ELEMENTAL_MATRIX_PROPOSAL.damageBonusGddPercent, 15);
  assert.ok(DRAGON_ELEMENTAL_MATRIX_PROPOSAL.rules.length >= 8);
});

test("economia valorizada: custo proposto escasso e crescente por raridade, sem cobrança", () => {
  const order = ["Raro", "Épico", "Lendário", "Mítico"];
  for (let i = 1; i < order.length; i++) {
    for (const resource of ["food", "wood", "stone", "gold", "castle"]) {
      assert.ok(DRAGON_EXPANSION_UNLOCK_COSTS[order[i]][resource] > DRAGON_EXPANSION_UNLOCK_COSTS[order[i - 1]][resource]);
    }
  }
  // Mesma ordem de grandeza dos canônicos: azul 9-10 mil e roxo 22-24 mil de comida.
  assert.ok(DRAGON_EXPANSION_UNLOCK_COSTS["Raro"].food >= 9000);
  assert.ok(DRAGON_EXPANSION_UNLOCK_COSTS["Épico"].food >= 22000);
  for (const dragon of DRAGON_EXPANSION_CATALOG) {
    assert.deepEqual(dragon.unlockCostProposal, DRAGON_EXPANSION_UNLOCK_COSTS[dragon.rarity]);
    assert.ok(!("gems" in dragon.unlockCostProposal) && !("pix" in dragon.unlockCostProposal));
  }
});

test("estados Marchando x Guarnecido: % canônicos antes/depois, guarnecido rotulado aguardando servidor", () => {
  for (const canonical of DRAGON_CATALOG) {
    const row = { dragon_key: canonical.key, level: 100, bond: 100 };
    const stance = dragonStanceView(row);
    const bonuses = getDragonCombatBonuses(row);
    assert.equal(stance.equippedKey, canonical.key);
    assert.equal(stance.equippedName, canonical.name);
    assert.match(stance.rule, /1 dragão guarnece a muralha; 1 dragão acompanha cada fila de marcha/);
    assert.equal(stance.marching.applied, true);
    assert.equal(stance.marching.attackPercent, bonuses.attackPercent);
    assert.equal(stance.marching.defensePercent, bonuses.defensePercent);
    assert.equal(stance.garrisoned.applied, false);
    assert.equal(stance.garrisoned.status, "aguardando_servidor_defesa_cidade");
    assert.equal(stance.garrisoned.attackPercent, 0);
    assert.equal(stance.garrisoned.defensePercent, bonuses.defensePercent);
    assert.ok(stance.marching.attackPercent <= DRAGON_BONUS_CAP);
    assert.ok(stance.garrisoned.defensePercent <= DRAGON_BONUS_CAP);
  }
  assert.equal(dragonStanceView({ dragon_key: "DRG_01" }), null); // id do pacote não inventa poder
  assert.equal(dragonStanceView(null), null);
  assert.equal(dragonStanceView({}), null);
});

test("visão de expansão carrega nome oficial e teto; servidor e tela consomem sem emoji-ícone", async () => {
  const view = getDragonExpansionView();
  assert.match(view.title, /Clash of Izzy Oficial/);
  assert.equal(view.capPercent, 5.5);
  assert.equal(view.dragons.length, 20);
  const [worker, page, sw, assetsIgnore, assetsIgnoreBeta] = await Promise.all([
    read("worker.js"), read("kingdom.html"), read("sw.js"), read(".assetsignore"), read(".assetsignore.beta"),
  ]);
  assert.match(worker, /from "\.\/dragon-expansion-catalog\.js"/);
  assert.match(worker, /dragonExpansion:getDragonExpansionView\(\)/);
  assert.match(worker, /dragonStance:dragonStanceView\(dragon\)/);
  assert.match(page, /id="dragonStance"/);
  assert.match(page, /id="dragonExpansion"/);
  assert.match(page, /Pacote de expansão: 20 dragões · Clash of Izzy Oficial/);
  assert.match(page, /Arte pintada · expansão futura/);
  assert.match(page, /proposta aguardando homologação/);
  assert.match(page, /\(aguardando servidor de defesa de cidade\)/);
  assert.match(page, /renderDragonStance\(\)/);
  assert.match(page, /renderDragonExpansion\(\)/);
  assert.ok(Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]) >= 140);
  assert.match(assetsIgnore, /^dragon-expansion-catalog\.js$/m);
  assert.match(assetsIgnoreBeta, /^dragon-expansion-catalog\.js$/m);
});
