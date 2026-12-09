import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import {
  TROOP_CATALOG,
  TROOP_TYPES,
  TIER_UNLOCKS,
  TROOP_LIVE_COMBAT_MAX_TIER,
  TROOP_T11_19_HOMOLOGATION,
  getTroop,
  listTroopsByTier,
  listTroopsByBranch,
  allTroopNames,
  validateCatalog,
  troopStats,
  trainCostPerUnit,
  evolveCostPerUnit,
  evolveCost,
  evolveDurationSeconds,
  trainDurationSeconds,
  tierBonusPercent,
  tierUnlock,
  requiredFacilityLevel,
  isCombatAllowed,
  combatStatus,
  canEvolve,
  applyEvolution,
  evolutionQueueKey,
  parseEvolutionQueueKey,
} from "../troop-catalog.js";
import { COMBAT_UNIT_RULES } from "../game-adapter.js";
import { HERO_TEMPLATES } from "../hero-catalog.js";
import { EXPANSION_HERO_TEMPLATES } from "../hero-expansion.js";
import { DRAGON_CATALOG } from "../dragon-catalog.js";

const require = createRequire(import.meta.url);
const { tierBonus } = require("../troop-tier-bonuses.cjs");

// Custos base por unidade — worker.js (UNITS), copiados para conferência.
const LIVE_BASE_COST = {
  militia: { food: 12, wood: 2, iron: 0 },
  swordsman: { food: 22, wood: 4, iron: 3 },
  spearman: { food: 18, wood: 5, iron: 2 },
  archer: { food: 20, wood: 7, iron: 1 },
  crossbowman: { food: 28, wood: 9, iron: 5 },
  cavalry: { food: 35, wood: 8, iron: 8 },
  knight: { food: 50, wood: 10, iron: 15 },
  mage: { food: 42, wood: 18, iron: 10 },
  catapult: { food: 70, wood: 45, iron: 20 },
  ram: { food: 60, wood: 55, iron: 18 },
  trebuchet: { food: 90, wood: 75, iron: 30 },
};
// Segundos de treino por unidade — kingdom-queue-rules.js.
const LIVE_TRAINING_SECONDS = {
  militia: 2, swordsman: 3, spearman: 3, archer: 3, crossbowman: 4,
  cavalry: 6, knight: 8, mage: 7, catapult: 15, ram: 13, trebuchet: 18,
};

const UNIT_TYPES = Object.keys(TROOP_TYPES);
const MAX_STATE = {
  castleLevel: 30, prestige: 7, academyLevel: 10,
  researchMilitary: 10, researchDefense: 10,
  facilityLevel: 19, ownedAtTier: 100, t11t19Homologated: true,
};

test("catálogo completo: 11 tipos × 19 tiers = 209 entradas, sem duplicados", () => {
  assert.equal(TROOP_CATALOG.length, 209);
  assert.equal(UNIT_TYPES.length, 11);
  assert.deepEqual(validateCatalog(), { entries: 209, types: 11, tiers: 19, uniqueNames: 209 });
  for (let tier = 1; tier <= 19; tier++) {
    assert.equal(listTroopsByTier(tier).length, 11, "tier " + tier);
  }
  for (const branch of ["infantaria", "arqueiros", "cavalaria", "cerco"]) {
    assert.ok(listTroopsByBranch(branch).length > 0, branch);
  }
  assert.equal(listTroopsByBranch("infantaria").length, 3 * 19);
  assert.equal(listTroopsByBranch("arqueiros").length, 3 * 19);
  assert.equal(listTroopsByBranch("cavalaria").length, 2 * 19);
  assert.equal(listTroopsByBranch("cerco").length, 3 * 19);
});

test("nenhum nome de tropa se repete nem colide com heróis e dragões", () => {
  const names = allTroopNames();
  assert.equal(new Set(names).size, names.length);
  const otherNames = new Set([
    ...Object.values(HERO_TEMPLATES).map((h) => h.name),
    ...Object.values(EXPANSION_HERO_TEMPLATES).map((h) => h.name),
    ...DRAGON_CATALOG.map((d) => d.name),
  ]);
  assert.ok(otherNames.size > 70, "catálogos de referência carregados");
  for (const name of names) {
    assert.ok(!otherNames.has(name), "colisão de nome: " + name);
  }
  // O nome inclui o rótulo do tipo + epíteto do tier: 209 combinações únicas.
  for (const entry of TROOP_CATALOG) {
    assert.equal(entry.name, TROOP_TYPES[entry.unitType].label + " " + entry.epithet);
  }
});

test("atributos seguem a fórmula viva do combate (base × tier)", () => {
  for (const unitType of UNIT_TYPES) {
    const rule = COMBAT_UNIT_RULES[unitType];
    for (let tier = 1; tier <= 19; tier++) {
      const stats = troopStats(unitType, tier);
      assert.equal(stats.powerPerUnit, rule.power * tier, unitType + " T" + tier + " poder");
      assert.equal(stats.hpPerUnit, rule.hp * tier, unitType + " T" + tier + " vida");
      assert.equal(stats.range, rule.range);
      assert.equal(stats.lane, rule.lane);
      const entry = getTroop(unitType, tier);
      assert.equal(entry.powerPerUnit, rule.power * tier);
      assert.equal(entry.hpPerUnit, rule.hp * tier);
    }
  }
  assert.throws(() => troopStats("militia", 0), /Tier inválido/);
  assert.throws(() => troopStats("militia", 20), /Tier inválido/);
  assert.throws(() => troopStats("dragao", 1), /Tipo de tropa inválido/);
});

test("custo de treino T1 é o custo vivo do worker.js; tier > 1 não treina direto", () => {
  for (const unitType of UNIT_TYPES) {
    assert.deepEqual(trainCostPerUnit(unitType, 1), LIVE_BASE_COST[unitType]);
    assert.deepEqual(getTroop(unitType, 1).trainCostPerUnit, LIVE_BASE_COST[unitType]);
    assert.equal(trainCostPerUnit(unitType, 2), null);
    assert.equal(getTroop(unitType, 5).trainCostPerUnit, null);
    assert.equal(TROOP_TYPES[unitType].trainingSeconds, LIVE_TRAINING_SECONDS[unitType]);
  }
});

test("desbloqueios por tier: castelo crescente, Prestígio só em T11+, Academia em T18–T19", () => {
  assert.deepEqual(tierUnlock(1), { tier: 1, castleLevel: 1, prestige: 0, academyLevel: 0, research: null });
  assert.equal(tierUnlock(10).castleLevel, 28);
  assert.equal(tierUnlock(10).research.key, "military");
  assert.equal(tierUnlock(10).research.level, 5);
  for (let tier = 2; tier <= 10; tier++) {
    assert.ok(tierUnlock(tier).castleLevel > tierUnlock(tier - 1).castleLevel, "T" + tier);
    assert.equal(tierUnlock(tier).prestige, 0);
  }
  for (let tier = 11; tier <= 17; tier++) {
    assert.equal(tierUnlock(tier).castleLevel, 30);
    assert.equal(tierUnlock(tier).prestige, tier - 10, "T" + tier + " exige P" + (tier - 10));
  }
  assert.equal(tierUnlock(18).academyLevel, 10);
  assert.equal(tierUnlock(18).research.level, 10);
  assert.equal(tierUnlock(19).research.also.key, "defense");
  assert.equal(tierUnlock(19).research.also.level, 10);
  assert.equal(TIER_UNLOCKS.length, 19);
  for (let tier = 1; tier <= 19; tier++) {
    assert.equal(requiredFacilityLevel(tier), tier);
  }
});

test("T1–T19 ativas em combate (issue #746); obter T11+ segue travado pela homologação", () => {
  assert.equal(TROOP_LIVE_COMBAT_MAX_TIER, 19);
  assert.equal(TROOP_T11_19_HOMOLOGATION.issue, "#746");
  assert.equal(TROOP_T11_19_HOMOLOGATION.status, "pendente");
  for (let tier = 1; tier <= 19; tier++) {
    assert.equal(isCombatAllowed(tier), true, "T" + tier);
    assert.equal(combatStatus(tier), "ativo");
    assert.equal(getTroop("militia", tier).combatAllowed, true);
    assert.equal(getTroop("militia", tier).combatBlockedReason, null);
    assert.equal(getTroop("trebuchet", tier).combatAllowed, true);
  }
  // A evolução PARA T11+ continua exigindo a homologação (flag), mesmo com o combate ativo.
  const blocked = canEvolve({ ...MAX_STATE, t11t19Homologated: false }, "knight", 10, 5);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.code, "T11_19_NOT_HOMOLOGATED");
  const allowed = canEvolve(MAX_STATE, "knight", 10, 5);
  assert.equal(allowed.ok, true);
});

test("bônus de % por tier é idêntico ao módulo troop-tier-bonuses.cjs", () => {
  for (const branch of ["infantaria", "arqueiros", "cavalaria", "cerco"]) {
    for (let tier = 1; tier <= 19; tier++) {
      assert.deepEqual(tierBonusPercent(tier, branch), tierBonus(tier, branch), branch + " T" + tier);
    }
  }
  assert.deepEqual(tierBonusPercent(1, "infantaria"), { attack: 0, defense: 0 });
  assert.deepEqual(tierBonusPercent(19, "arqueiros"), { attack: 10.8, defense: 10.8 });
});

test("custo de evolução: base × tier de origem, crescente, sem evolução além de T19", () => {
  for (const unitType of UNIT_TYPES) {
    const base = LIVE_BASE_COST[unitType];
    for (let from = 1; from <= 18; from++) {
      assert.deepEqual(evolveCostPerUnit(unitType, from), {
        food: base.food * from,
        wood: base.wood * from,
        iron: base.iron * from,
      });
      const total = evolveCost(unitType, from, 10);
      assert.deepEqual(total, {
        food: base.food * from * 10,
        wood: base.wood * from * 10,
        iron: base.iron * from * 10,
      });
    }
    assert.equal(evolveCostPerUnit(unitType, 19), null);
    assert.equal(evolveCost(unitType, 19, 10), null);
    assert.equal(evolveCost(unitType, 1, 0), null);
    assert.equal(evolveCost(unitType, 1, 101), null);
    assert.equal(getTroop(unitType, 1).evolveCostPerUnit, null);
    assert.deepEqual(getTroop(unitType, 2).evolveCostPerUnit, base);
  }
});

test("duração da evolução espelha a fórmula de treino com multiplicador do tier", () => {
  for (const unitType of UNIT_TYPES) {
    // Evoluir a partir de T1 custa o mesmo tempo que treinar a mesma leva.
    assert.equal(
      evolveDurationSeconds(unitType, 10, 1, 1),
      trainDurationSeconds(unitType, 10, 1),
    );
    // Tier maior demora mais; edifício maior reduz (teto 35%).
    assert.ok(evolveDurationSeconds(unitType, 10, 5, 1) > evolveDurationSeconds(unitType, 10, 1, 1));
    assert.ok(evolveDurationSeconds(unitType, 10, 5, 30) < evolveDurationSeconds(unitType, 10, 5, 1));
    assert.ok(evolveDurationSeconds(unitType, 1, 18, 1) >= 15);
  }
  assert.throws(() => evolveDurationSeconds("militia", 10, 19, 1), /Evolução inválida/);
  assert.throws(() => evolveDurationSeconds("militia", 0, 1, 1), /Quantidade inválida/);
});

test("canEvolve: caminho feliz e cada trava com seu código", () => {
  const ok = canEvolve(MAX_STATE, "swordsman", 1, 10);
  assert.equal(ok.ok, true);
  assert.equal(ok.toTier, 2);
  assert.deepEqual(ok.cost, { food: 220, wood: 40, iron: 30 });
  assert.ok(ok.durationSeconds >= 15);

  const lowCastle = canEvolve({ ...MAX_STATE, castleLevel: 3 }, "swordsman", 1, 10);
  assert.deepEqual([lowCastle.ok, lowCastle.code], [false, "CASTLE_LEVEL"]);

  const lowPrestige = canEvolve({ ...MAX_STATE, prestige: 0 }, "swordsman", 10, 10);
  assert.deepEqual([lowPrestige.ok, lowPrestige.code], [false, "PRESTIGE"]);

  const lowAcademy = canEvolve({ ...MAX_STATE, academyLevel: 9 }, "swordsman", 17, 10);
  assert.deepEqual([lowAcademy.ok, lowAcademy.code], [false, "ACADEMY_LEVEL"]);

  const lowResearch = canEvolve({ ...MAX_STATE, researchMilitary: 4 }, "swordsman", 9, 10);
  assert.deepEqual([lowResearch.ok, lowResearch.code], [false, "RESEARCH"]);

  const lowFacility = canEvolve({ ...MAX_STATE, facilityLevel: 1 }, "swordsman", 1, 10);
  assert.deepEqual([lowFacility.ok, lowFacility.code], [false, "FACILITY_LEVEL"]);

  const fewTroops = canEvolve({ ...MAX_STATE, ownedAtTier: 5 }, "swordsman", 1, 10);
  assert.deepEqual([fewTroops.ok, fewTroops.code], [false, "INSUFFICIENT_TROOPS"]);

  assert.deepEqual(
    [canEvolve(MAX_STATE, "swordsman", 19, 10).ok, canEvolve(MAX_STATE, "swordsman", 19, 10).code],
    [false, "INVALID_TIER"],
  );
  assert.deepEqual(
    [canEvolve(MAX_STATE, "swordsman", 1, 101).ok, canEvolve(MAX_STATE, "swordsman", 1, 101).code],
    [false, "INVALID_QUANTITY"],
  );
});

test("canEvolve: T11+ travada sem homologação, liberada só com a flag da prévia", () => {
  const blocked = canEvolve({ ...MAX_STATE, t11t19Homologated: false }, "knight", 10, 5);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.code, "T11_19_NOT_HOMOLOGATED");
  assert.match(blocked.reason, /#746/);
  const absent = canEvolve({ castleLevel: 30, prestige: 1, academyLevel: 0, researchMilitary: 5, researchDefense: 0, facilityLevel: 11, ownedAtTier: 5 }, "knight", 10, 5);
  assert.equal(absent.ok, false);
  assert.equal(absent.code, "T11_19_NOT_HOMOLOGATED");
  const allowed = canEvolve(MAX_STATE, "knight", 10, 5);
  assert.equal(allowed.ok, true);
  assert.equal(allowed.toTier, 11);
});

test("chave de fila da evolução: ida e volta, inválidas rejeitadas", () => {
  assert.equal(evolutionQueueKey("swordsman", 2), "evolve:swordsman:2");
  assert.deepEqual(parseEvolutionQueueKey("evolve:trebuchet:19"), { unitType: "trebuchet", toTier: 19, fromTier: 18 });
  assert.equal(parseEvolutionQueueKey("swordsman"), null);
  assert.equal(parseEvolutionQueueKey("evolve:swordsman:1"), null);
  assert.equal(parseEvolutionQueueKey("evolve:swordsman:20"), null);
  assert.equal(parseEvolutionQueueKey("evolve:dragao:2"), null);
  assert.throws(() => evolutionQueueKey("swordsman", 1), /Tier de destino inválido/);
});

test("applyEvolution: conversão exata, determinística, sem duplicação na reaplicação", () => {
  const army = [
    { unit_type: "swordsman", tier: 1, quantity: 100 },
    { unit_type: "archer", tier: 1, quantity: 50 },
  ];
  const once = applyEvolution(army, { unitType: "swordsman", fromTier: 1, quantity: 40 });
  assert.deepEqual(once, [
    { unit_type: "archer", tier: 1, quantity: 50 },
    { unit_type: "swordsman", tier: 1, quantity: 60 },
    { unit_type: "swordsman", tier: 2, quantity: 40 },
  ]);
  // Determinística: mesma entrada, mesma saída.
  assert.deepEqual(applyEvolution(army, { unitType: "swordsman", fromTier: 1, quantity: 40 }), once);
  // Não altera o original.
  assert.deepEqual(army, [
    { unit_type: "swordsman", tier: 1, quantity: 100 },
    { unit_type: "archer", tier: 1, quantity: 50 },
  ]);
  // Reaplicar a mesma evolução sobre o estado convertido NÃO duplica:
  // com 60 restantes, evoluir 40 de novo é outra conversão legítima...
  const twice = applyEvolution(once, { unitType: "swordsman", fromTier: 1, quantity: 40 });
  assert.equal(twice.find((r) => r.unit_type === "swordsman" && r.tier === 2).quantity, 80);
  assert.equal(twice.find((r) => r.unit_type === "swordsman" && r.tier === 1).quantity, 20);
  // ...mas tentar converter mais do que resta falha — nunca cria tropa do nada.
  assert.throws(() => applyEvolution(twice, { unitType: "swordsman", fromTier: 1, quantity: 40 }), /insuficientes/);
  assert.throws(() => applyEvolution(army, { unitType: "swordsman", fromTier: 1, quantity: 101 }), /Quantidade inválida/);
  assert.throws(() => applyEvolution(army, { unitType: "swordsman", fromTier: 19, quantity: 1 }), /Evolução inválida/);
  // Funde no stack de destino já existente.
  const withTarget = applyEvolution(
    [{ unit_type: "militia", tier: 1, quantity: 10 }, { unit_type: "militia", tier: 2, quantity: 5 }],
    { unitType: "militia", fromTier: 1, quantity: 10 },
  );
  assert.deepEqual(withTarget, [{ unit_type: "militia", tier: 2, quantity: 15 }]);
});

test("arte: símbolo SVG genérico por tipo existe; WebP por tier está em produção, nunca fingida", () => {
  for (const entry of TROOP_CATALOG) {
    assert.equal(entry.art.symbol, "troop-" + entry.unitType);
    assert.equal(entry.art.atlas, "art/eldoria/hud.svg");
    assert.equal(entry.art.status, "svg_generico");
    assert.equal(entry.art.webp, null);
    assert.equal(entry.art.tierArtStatus, "em_producao");
  }
});
