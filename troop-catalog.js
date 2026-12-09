// Catálogo canônico de tropas do Clash of Izzy — T1–T19.
//
// Módulo puro e autoritativo: nenhuma leitura de banco, rede ou relógio.
// O Worker continua sendo a única autoridade de persistência; este módulo
// só define os dados e as regras que o servidor aplica.
//
// FONTES VIVAS (valores copiados do código, não inventados):
// - Tipos, poder, vida, alcance e linha: game-adapter.js (UNIT_RULES).
// - Custo base por unidade (comida/madeira/ferro): worker.js (UNITS, ~linha 307).
// - Edifício de treinamento por tipo: worker.js (TRAINING_FACILITIES, ~linha 320).
// - Segundos de treinamento por unidade: kingdom-queue-rules.js
//   (UNIT_TRAINING_SECONDS) — a fórmula de duração da evolução espelha a
//   de treinamento, com o multiplicador do tier de origem.
// - Bônus de % por tier e por ramo: troop-tier-bonuses.cjs (base +0,6% por
//   tier acima de T1; infantaria e cavalaria com modificador confirmado;
//   arqueiros e cerco usam só a base até confirmação).
// - Capacidade do exército: 500 tropas por nível de Quartel
//   (worker.js, TROOP_CAPACITY_PER_BARRACKS_LEVEL); 2 filas de treino;
//   lote de 1 a 100 por ordem (worker.js, ação "train").
//
// REGRA — T11–T19 EM COMBATE (issue #746):
// O teto de combate ao vivo é T19 e vive em game-adapter.js (makeStack
// usa o tier real, 1–19, e rejeita T20). Este catálogo espelha esse teto
// em TROOP_LIVE_COMBAT_MAX_TIER. O que continua travado é a OBTENÇÃO de
// T11+: a evolução até esses tiers exige a guarda de homologação no
// servidor (flag TROOP_EVOLUTION_T11_19_ENABLED, ver
// integration/troop-worker-block.txt) até a homologação tier a tier na
// prévia — o catálogo só a descreve em TROOP_T11_19_HOMOLOGATION.
//
// NOMES: cada uma das 209 entradas (11 tipos × 19 tiers) tem um nome
// distinto, formado por "<rótulo do tipo> <epíteto do tier>". Nenhum nome
// se repete dentro deste catálogo nem colide com os catálogos de heróis,
// dragões, monstros, skins e equipamentos (verificado em
// tests/troop-catalog-evolution.test.js). Nenhum nome foi copiado do COK
// ou de asset proprietário.
//
// ARTE: não existe arte WebP de tropa no repositório. Cada tipo tem hoje
// apenas um símbolo SVG genérico em art/eldoria/hud.svg (`troop-<tipo>`),
// compartilhado por todos os tiers — registrado como `svg_generico`.
// A arte distinta por tier está marcada como `em_producao` (webp: null);
// nunca é apresentada como existente.

export const TROOP_CATALOG_VERSION = "1.0.0";
export const TROOP_MIN_TIER = 1;
export const TROOP_MAX_TIER = 19;
// Teto de combate AO VIVO (game-adapter.js, makeStack). T1–T19 em combate;
// T20 é rejeitado. A obtenção de T11+ continua guardada pela flag de
// evolução (issue #746) e não muda aqui.
export const TROOP_LIVE_COMBAT_MAX_TIER = 19;
// Capacidade e filas — espelhos das constantes vivas do worker.js.
export const TROOP_CAPACITY_PER_BARRACKS_LEVEL = 500;
export const TRAINING_SLOTS = 2;
export const TRAINING_BATCH_MIN = 1;
export const TRAINING_BATCH_MAX = 100;
export const EVOLUTION_BATCH_MIN = 1;
export const EVOLUTION_BATCH_MAX = 100;

// Guarda de homologação das T11–T19 (issue #746). Ela trava a OBTENÇÃO
// (evolução para T11+) até a homologação tier a tier na prévia; o código
// de combate já aceita T1–T19 e só rejeita T20.
export const TROOP_T11_19_HOMOLOGATION = Object.freeze({
  issue: "#746",
  status: "pendente",
  combatStatus: "ativo",
  note: "T11–T19 catalogadas e persistíveis após a migração 0062; o combate aceita T1–T19. A evolução para T11+ continua travada pela flag TROOP_EVOLUTION_T11_19_ENABLED até homologação na prévia.",
});

// Epítetos de tier — um por tier, em progressão de patente a mito.
// O nome de cada tropa é "<rótulo do tipo> <epíteto do tier>".
export const TIER_EPITHETS = Object.freeze([
  "Recruta", // T1
  "Vigia", // T2
  "Guarda", // T3
  "Sentinela", // T4
  "Juramentado", // T5
  "Veterano", // T6
  "Escolhido", // T7
  "Campeão", // T8
  "Invicto", // T9
  "Soberano", // T10
  "Auroral", // T11
  "Rúnico", // T12
  "Celeste", // T13
  "Imperial", // T14
  "Eterno", // T15
  "Titânico", // T16
  "Mítico", // T17
  "Divino", // T18
  "Transcendente", // T19
]);

// Desbloqueio por tier — PROPOSTA deste catálogo (não existe mapeamento
// tier→castelo/academia no código hoje; treino atual só produz T1).
// Castelo 1–30; Prestígio P1–P7 exige castelo 30 (worker.js, ação
// "castle_vip_upgrade"/"prestige"). Academia nível 10 e pesquisas
// "military"/"defense" são as chaves de pesquisa já existentes no worker.js.
// Regra: T1–T10 sobem com o castelo (+3 níveis por tier); T11–T17 exigem
// castelo 30 + Prestígio; T18–T19 exigem ainda Academia 10 + pesquisa.
export const TIER_UNLOCKS = Object.freeze([
  Object.freeze({ tier: 1, castleLevel: 1, prestige: 0, academyLevel: 0, research: null }),
  Object.freeze({ tier: 2, castleLevel: 4, prestige: 0, academyLevel: 0, research: null }),
  Object.freeze({ tier: 3, castleLevel: 7, prestige: 0, academyLevel: 0, research: null }),
  Object.freeze({ tier: 4, castleLevel: 10, prestige: 0, academyLevel: 0, research: null }),
  Object.freeze({ tier: 5, castleLevel: 13, prestige: 0, academyLevel: 0, research: null }),
  Object.freeze({ tier: 6, castleLevel: 16, prestige: 0, academyLevel: 0, research: { key: "military", level: 1 } }),
  Object.freeze({ tier: 7, castleLevel: 19, prestige: 0, academyLevel: 0, research: { key: "military", level: 2 } }),
  Object.freeze({ tier: 8, castleLevel: 22, prestige: 0, academyLevel: 0, research: { key: "military", level: 3 } }),
  Object.freeze({ tier: 9, castleLevel: 25, prestige: 0, academyLevel: 0, research: { key: "military", level: 4 } }),
  Object.freeze({ tier: 10, castleLevel: 28, prestige: 0, academyLevel: 0, research: { key: "military", level: 5 } }),
  Object.freeze({ tier: 11, castleLevel: 30, prestige: 1, academyLevel: 0, research: { key: "military", level: 5 } }),
  Object.freeze({ tier: 12, castleLevel: 30, prestige: 2, academyLevel: 0, research: { key: "military", level: 5 } }),
  Object.freeze({ tier: 13, castleLevel: 30, prestige: 3, academyLevel: 0, research: { key: "military", level: 5 } }),
  Object.freeze({ tier: 14, castleLevel: 30, prestige: 4, academyLevel: 0, research: { key: "military", level: 5 } }),
  Object.freeze({ tier: 15, castleLevel: 30, prestige: 5, academyLevel: 0, research: { key: "military", level: 5 } }),
  Object.freeze({ tier: 16, castleLevel: 30, prestige: 6, academyLevel: 0, research: { key: "military", level: 5 } }),
  Object.freeze({ tier: 17, castleLevel: 30, prestige: 7, academyLevel: 0, research: { key: "military", level: 5 } }),
  Object.freeze({ tier: 18, castleLevel: 30, prestige: 7, academyLevel: 10, research: { key: "military", level: 10 } }),
  Object.freeze({ tier: 19, castleLevel: 30, prestige: 7, academyLevel: 10, research: { key: "military", level: 10, also: { key: "defense", level: 10 } } }),
]);

// Ramo de cada tipo + contra (game-adapter.js: CLASS/COUNTER).
// infantaria vence arqueiros; arqueiros vencem cavalaria; cavalaria vence
// infantaria (multiplicador tático 1,15). Cerco é neutro (sem contra).
// O mago é classe "ranged" em combate e pertence ao ramo arqueiros aqui.
export const TROOP_BRANCHES = Object.freeze({
  infantaria: Object.freeze({ strongAgainst: "arqueiros", weakAgainst: "cavalaria", counterMultiplier: 1.15 }),
  arqueiros: Object.freeze({ strongAgainst: "cavalaria", weakAgainst: "infantaria", counterMultiplier: 1.15 }),
  cavalaria: Object.freeze({ strongAgainst: "infantaria", weakAgainst: "arqueiros", counterMultiplier: 1.15 }),
  cerco: Object.freeze({ strongAgainst: null, weakAgainst: null, counterMultiplier: 1 }),
});

// Definição base por tipo. power/hp/range/lane de game-adapter.js;
// cost de worker.js (UNITS); trainingSeconds de kingdom-queue-rules.js;
// facility de worker.js (TRAINING_FACILITIES).
export const TROOP_TYPES = Object.freeze({
  militia: Object.freeze({
    key: "militia", label: "Milícia", branch: "infantaria", lane: "front", range: 1,
    power: 2, hp: 100, cost: Object.freeze({ food: 12, wood: 2, iron: 0 }),
    trainingSeconds: 2, facility: "barracks", facilityLabel: "Quartel",
    role: "Linha de frente barata: absorve o primeiro choque e protege os arqueiros.",
  }),
  swordsman: Object.freeze({
    key: "swordsman", label: "Espadachim", branch: "infantaria", lane: "front", range: 1,
    power: 5, hp: 150, cost: Object.freeze({ food: 22, wood: 4, iron: 3 }),
    trainingSeconds: 3, facility: "barracks", facilityLabel: "Quartel",
    role: "Infantaria de lâmina: dano equilibrado na linha de frente.",
  }),
  spearman: Object.freeze({
    key: "spearman", label: "Lanceiro", branch: "infantaria", lane: "front", range: 2,
    power: 4, hp: 130, cost: Object.freeze({ food: 18, wood: 5, iron: 2 }),
    trainingSeconds: 3, facility: "barracks", facilityLabel: "Quartel",
    role: "Infantaria de lança: segura a linha e alcança um passo além.",
  }),
  archer: Object.freeze({
    key: "archer", label: "Arqueiro", branch: "arqueiros", lane: "back", range: 6,
    power: 5, hp: 85, cost: Object.freeze({ food: 20, wood: 7, iron: 1 }),
    trainingSeconds: 3, facility: "archery_range", facilityLabel: "Campo de arqueiros",
    role: "Dano à distância da retaguarda; vence cavalaria, teme infantaria.",
  }),
  crossbowman: Object.freeze({
    key: "crossbowman", label: "Besteiro", branch: "arqueiros", lane: "back", range: 7,
    power: 7, hp: 95, cost: Object.freeze({ food: 28, wood: 9, iron: 5 }),
    trainingSeconds: 4, facility: "archery_range", facilityLabel: "Campo de arqueiros",
    role: "Besta pesada: mais dano e alcance que o arqueiro, mesma retaguarda.",
  }),
  cavalry: Object.freeze({
    key: "cavalry", label: "Cavalaria", branch: "cavalaria", lane: "front", range: 2,
    power: 9, hp: 180, cost: Object.freeze({ food: 35, wood: 8, iron: 8 }),
    trainingSeconds: 6, facility: "stable", facilityLabel: "Estábulo",
    role: "Choque montado: rápida, vence infantaria e chega primeiro à coleta.",
  }),
  knight: Object.freeze({
    key: "knight", label: "Cavaleiro", branch: "cavalaria", lane: "front", range: 2,
    power: 14, hp: 240, cost: Object.freeze({ food: 50, wood: 10, iron: 15 }),
    trainingSeconds: 8, facility: "stable", facilityLabel: "Estábulo",
    role: "Cavalaria pesada: o maior poder por unidade antes do cerco.",
  }),
  mage: Object.freeze({
    key: "mage", label: "Mago", branch: "arqueiros", lane: "back", range: 8,
    power: 12, hp: 90, cost: Object.freeze({ food: 42, wood: 18, iron: 10 }),
    trainingSeconds: 7, facility: "academy", facilityLabel: "Academia",
    role: "Artilharia arcana da retaguarda: maior alcance entre as tropas vivas.",
  }),
  catapult: Object.freeze({
    key: "catapult", label: "Catapulta", branch: "cerco", lane: "siege", range: 12,
    power: 22, hp: 260, cost: Object.freeze({ food: 70, wood: 45, iron: 20 }),
    trainingSeconds: 15, facility: "siege_workshop", facilityLabel: "Oficina de cerco",
    role: "Cerco de longo alcance: derruba muralhas e construções.",
  }),
  ram: Object.freeze({
    key: "ram", label: "Aríete", branch: "cerco", lane: "siege", range: 2,
    power: 20, hp: 300, cost: Object.freeze({ food: 60, wood: 55, iron: 18 }),
    trainingSeconds: 13, facility: "siege_workshop", facilityLabel: "Oficina de cerco",
    role: "Cerco de choque: a maior vida por unidade; abre a muralha de perto.",
  }),
  trebuchet: Object.freeze({
    key: "trebuchet", label: "Trabuco", branch: "cerco", lane: "siege", range: 14,
    power: 30, hp: 220, cost: Object.freeze({ food: 90, wood: 75, iron: 30 }),
    trainingSeconds: 18, facility: "siege_workshop", facilityLabel: "Oficina de cerco",
    role: "Cerco supremo: maior poder e maior alcance do catálogo.",
  }),
});

// Bônus de % por tier — espelho de troop-tier-bonuses.cjs (autoridade).
// Base +0,6% de ataque e defesa por tier acima de T1; infantaria
// +0,2%/+0,4% e cavalaria +0,5%/+0,1% por tier (confirmados); arqueiros e
// cerco usam só a base (proposta NÃO aplicada até confirmação).
const BASE_PER_TIER = 0.6;
const BRANCH_MODIFIERS = Object.freeze({
  infantaria: Object.freeze({ attack: 0.2, defense: 0.4 }),
  cavalaria: Object.freeze({ attack: 0.5, defense: 0.1 }),
  arqueiros: Object.freeze({ attack: 0, defense: 0 }),
  cerco: Object.freeze({ attack: 0, defense: 0 }),
});
const round2 = (value) => Math.round(value * 100) / 100;

/** Bônus de % da tropa por tier e ramo (pontos percentuais). */
export function tierBonusPercent(tier, branch) {
  if (!Number.isInteger(tier) || tier < TROOP_MIN_TIER || tier > TROOP_MAX_TIER) {
    throw new Error("Tier inválido: esperado 1 a 19, recebido " + tier);
  }
  if (!Object.hasOwn(BRANCH_MODIFIERS, branch)) throw new Error("Ramo inválido: " + branch);
  const steps = tier - 1;
  const mod = BRANCH_MODIFIERS[branch];
  return {
    attack: round2(steps * (BASE_PER_TIER + mod.attack)),
    defense: round2(steps * (BASE_PER_TIER + mod.defense)),
  };
}

/** Desbloqueio do tier (cópia congelada da tabela). */
export function tierUnlock(tier) {
  if (!Number.isInteger(tier) || tier < TROOP_MIN_TIER || tier > TROOP_MAX_TIER) {
    throw new Error("Tier inválido: esperado 1 a 19, recebido " + tier);
  }
  return TIER_UNLOCKS[tier - 1];
}

/** Nível exigido do edifício de treinamento para o tier (regra: nível = tier). */
export function requiredFacilityLevel(tier) {
  if (!Number.isInteger(tier) || tier < TROOP_MIN_TIER || tier > TROOP_MAX_TIER) {
    throw new Error("Tier inválido: esperado 1 a 19, recebido " + tier);
  }
  return tier;
}

/** true quando o tier pode entrar em combate ao vivo (teto T19, issue #746). */
export function isCombatAllowed(tier) {
  return Number.isInteger(tier) && tier >= TROOP_MIN_TIER && tier <= TROOP_LIVE_COMBAT_MAX_TIER;
}

/** Status de combate do tier: "ativo" (T1–T10) ou bloqueado (T11–T19). */
export function combatStatus(tier) {
  if (!Number.isInteger(tier) || tier < TROOP_MIN_TIER || tier > TROOP_MAX_TIER) {
    throw new Error("Tier inválido: esperado 1 a 19, recebido " + tier);
  }
  return tier <= TROOP_LIVE_COMBAT_MAX_TIER
    ? "ativo"
    : TROOP_T11_19_HOMOLOGATION.combatStatus;
}

/**
 * Atributos de combate por unidade no tier — a MESMA fórmula do combate
 * ao vivo (game-adapter.js makeStack): hp e poder por unidade = base × tier.
 */
export function troopStats(unitType, tier) {
  const def = TROOP_TYPES[unitType];
  if (!def) throw new Error("Tipo de tropa inválido: " + unitType);
  if (!Number.isInteger(tier) || tier < TROOP_MIN_TIER || tier > TROOP_MAX_TIER) {
    throw new Error("Tier inválido: esperado 1 a 19, recebido " + tier);
  }
  return {
    powerPerUnit: def.power * tier,
    hpPerUnit: def.hp * tier,
    range: def.range,
    lane: def.lane,
    branch: def.branch,
  };
}

/**
 * Custo de TREINAR uma unidade no tier 1 (o treino direto só produz T1;
 * worker.js rejeita tier !== 1 com TRAINING_TIER_UNAVAILABLE).
 * Para tier > 1 retorna null: o caminho é a evolução.
 */
export function trainCostPerUnit(unitType, tier = 1) {
  const def = TROOP_TYPES[unitType];
  if (!def) throw new Error("Tipo de tropa inválido: " + unitType);
  if (tier !== 1) return null;
  return { ...def.cost };
}

/**
 * Custo de EVOLUIR uma unidade do tier `fromTier` para `fromTier + 1`.
 * Regra: custo base × tier de origem, por recurso e por unidade. O custo
 * total T1→T19 por unidade é a soma base × (1+2+…+18) = base × 171.
 */
export function evolveCostPerUnit(unitType, fromTier) {
  const def = TROOP_TYPES[unitType];
  if (!def) throw new Error("Tipo de tropa inválido: " + unitType);
  if (!Number.isInteger(fromTier) || fromTier < TROOP_MIN_TIER || fromTier >= TROOP_MAX_TIER) {
    return null;
  }
  return {
    food: Math.ceil(def.cost.food * fromTier),
    wood: Math.ceil(def.cost.wood * fromTier),
    iron: Math.ceil(def.cost.iron * fromTier),
  };
}

/** Custo total de evoluir `quantity` unidades de `fromTier` para `fromTier + 1`. */
export function evolveCost(unitType, fromTier, quantity) {
  const perUnit = evolveCostPerUnit(unitType, fromTier);
  if (perUnit === null) return null;
  if (!Number.isSafeInteger(quantity) || quantity < EVOLUTION_BATCH_MIN || quantity > EVOLUTION_BATCH_MAX) {
    return null;
  }
  return {
    food: perUnit.food * quantity,
    wood: perUnit.wood * quantity,
    iron: perUnit.iron * quantity,
  };
}

/**
 * Duração da evolução em segundos — espelha calculateQueueDurationSeconds
 * ("training") com o multiplicador do tier de origem. Redução do edifício:
 * até 35%, 1,5% por nível acima de 1 (mesma regra do treino).
 */
export function evolveDurationSeconds(unitType, quantity, fromTier, facilityLevel = 1) {
  const def = TROOP_TYPES[unitType];
  if (!def) throw new Error("Tipo de tropa inválido: " + unitType);
  if (!Number.isInteger(fromTier) || fromTier < TROOP_MIN_TIER || fromTier >= TROOP_MAX_TIER) {
    throw new Error("Evolução inválida: tier de origem " + fromTier);
  }
  if (!Number.isSafeInteger(quantity) || quantity < EVOLUTION_BATCH_MIN || quantity > EVOLUTION_BATCH_MAX) {
    throw new Error("Quantidade inválida para evolução: esperado 1 a 100, recebido " + quantity);
  }
  const level = Math.max(1, Math.min(30, Math.floor(Number(facilityLevel) || 1)));
  const facilityReduction = Math.min(0.35, (level - 1) * 0.015);
  return Math.max(15, Math.ceil(def.trainingSeconds * quantity * fromTier * (1 - facilityReduction)));
}

/** Duração do treino T1 em segundos (fórmula viva de kingdom-queue-rules.js). */
export function trainDurationSeconds(unitType, quantity, facilityLevel = 1) {
  const def = TROOP_TYPES[unitType];
  if (!def) throw new Error("Tipo de tropa inválido: " + unitType);
  if (!Number.isSafeInteger(quantity) || quantity < TRAINING_BATCH_MIN || quantity > TRAINING_BATCH_MAX) {
    throw new Error("Quantidade inválida para treino: esperado 1 a 100, recebido " + quantity);
  }
  const level = Math.max(1, Math.min(30, Math.floor(Number(facilityLevel) || 1)));
  const facilityReduction = Math.min(0.35, (level - 1) * 0.015);
  return Math.max(15, Math.ceil(def.trainingSeconds * quantity * (1 - facilityReduction)));
}

// Chave de fila da evolução no kingdom_queues (reutiliza queue_type
// "training": o CHECK da migração 0016 só aceita construction/training/
// research — ver integration/troop-worker-block.txt).
export function evolutionQueueKey(unitType, toTier) {
  if (!Object.hasOwn(TROOP_TYPES, unitType)) throw new Error("Tipo de tropa inválido: " + unitType);
  if (!Number.isInteger(toTier) || toTier < 2 || toTier > TROOP_MAX_TIER) {
    throw new Error("Tier de destino inválido para evolução: " + toTier);
  }
  return "evolve:" + unitType + ":" + toTier;
}

export function parseEvolutionQueueKey(targetKey) {
  if (typeof targetKey !== "string" || !targetKey.startsWith("evolve:")) return null;
  const [, unitType, tierText] = targetKey.split(":");
  const toTier = Number(tierText);
  if (!Object.hasOwn(TROOP_TYPES, unitType) || !Number.isInteger(toTier) || toTier < 2 || toTier > TROOP_MAX_TIER) {
    return null;
  }
  return { unitType, toTier, fromTier: toTier - 1 };
}

/**
 * Validação pura de uma ordem de evolução. NÃO persiste nada e NÃO autoriza
 * combate: o servidor revalida tudo no D1 e aplica a guarda de homologação.
 *
 * state = {
 *   castleLevel, prestige, academyLevel,
 *   researchMilitary, researchDefense,   // níveis 0–30
 *   facilityLevel,                       // nível do edifício do tipo
 *   ownedAtTier,                         // unidades possuídas no tier de origem
 *   t11t19Homologated                    // false por padrão; só true na prévia após homologação (#746)
 * }
 * Retorna { ok: true, toTier, cost, durationSeconds } ou
 * { ok: false, code, reason }.
 */
export function canEvolve(state, unitType, fromTier, quantity) {
  const fail = (code, reason) => ({ ok: false, code, reason });
  if (!Object.hasOwn(TROOP_TYPES, unitType)) return fail("INVALID_UNIT", "Tipo de tropa inválido: " + unitType);
  if (!Number.isInteger(fromTier) || fromTier < TROOP_MIN_TIER || fromTier >= TROOP_MAX_TIER) {
    return fail("INVALID_TIER", "Só é possível evoluir dos tiers 1 a 18.");
  }
  if (!Number.isSafeInteger(quantity) || quantity < EVOLUTION_BATCH_MIN || quantity > EVOLUTION_BATCH_MAX) {
    return fail("INVALID_QUANTITY", "Quantidade de evolução: 1 a 100 por ordem.");
  }
  const toTier = fromTier + 1;
  const s = state || {};
  if (toTier >= 11 && s.t11t19Homologated !== true) {
    return fail("T11_19_NOT_HOMOLOGATED", "Evolução para T" + toTier + " travada: tiers 11–19 aguardam homologação na prévia (issue #746).");
  }
  const unlock = tierUnlock(toTier);
  if (Math.floor(Number(s.castleLevel) || 0) < unlock.castleLevel) {
    return fail("CASTLE_LEVEL", "T" + toTier + " exige castelo nível " + unlock.castleLevel + ".");
  }
  if (Math.floor(Number(s.prestige) || 0) < unlock.prestige) {
    return fail("PRESTIGE", "T" + toTier + " exige Prestígio P" + unlock.prestige + " (castelo 30).");
  }
  if (Math.floor(Number(s.academyLevel) || 0) < unlock.academyLevel) {
    return fail("ACADEMY_LEVEL", "T" + toTier + " exige Academia nível " + unlock.academyLevel + ".");
  }
  if (unlock.research) {
    const have = unlock.research.key === "military"
      ? Math.floor(Number(s.researchMilitary) || 0)
      : Math.floor(Number(s.researchDefense) || 0);
    if (have < unlock.research.level) {
      return fail("RESEARCH", "T" + toTier + " exige pesquisa " + unlock.research.key + " nível " + unlock.research.level + ".");
    }
    if (unlock.research.also) {
      const alsoHave = Math.floor(Number(s.researchDefense) || 0);
      if (alsoHave < unlock.research.also.level) {
        return fail("RESEARCH", "T" + toTier + " exige pesquisa defense nível " + unlock.research.also.level + ".");
      }
    }
  }
  if (Math.floor(Number(s.facilityLevel) || 0) < requiredFacilityLevel(toTier)) {
    return fail("FACILITY_LEVEL", "T" + toTier + " exige " + TROOP_TYPES[unitType].facilityLabel + " nível " + requiredFacilityLevel(toTier) + ".");
  }
  if (Math.floor(Number(s.ownedAtTier) || 0) < quantity) {
    return fail("INSUFFICIENT_TROOPS", "É preciso possuir " + quantity + " unidades no tier " + fromTier + ".");
  }
  return {
    ok: true,
    toTier,
    cost: evolveCost(unitType, fromTier, quantity),
    durationSeconds: evolveDurationSeconds(unitType, quantity, fromTier, s.facilityLevel),
  };
}

/**
 * Aplica uma evolução concluída a um exército em memória (pura e
 * determinística). `army` é um array de { unit_type, tier, quantity }.
 * Devolve um NOVO array; nunca altera o original. Lança erro se a origem
 * não tiver unidades suficientes — ou seja, reaplicar a mesma evolução
 * sobre o estado já convertido NÃO duplica tropas: a segunda aplicação
 * falha por falta de origem. A idempotência no servidor vem do
 * completion_token da fila (mesmo padrão do treino); esta função garante
 * que a conversão, quando aplicada, é exata e sem duplicação.
 */
export function applyEvolution(army, { unitType, fromTier, quantity }) {
  if (!Array.isArray(army)) throw new Error("Exército inválido.");
  if (!Object.hasOwn(TROOP_TYPES, unitType)) throw new Error("Tipo de tropa inválido: " + unitType);
  if (!Number.isInteger(fromTier) || fromTier < TROOP_MIN_TIER || fromTier >= TROOP_MAX_TIER) {
    throw new Error("Evolução inválida: tier de origem " + fromTier);
  }
  if (!Number.isSafeInteger(quantity) || quantity < EVOLUTION_BATCH_MIN || quantity > EVOLUTION_BATCH_MAX) {
    throw new Error("Quantidade inválida para evolução: esperado 1 a 100, recebido " + quantity);
  }
  const toTier = fromTier + 1;
  const owned = army
    .filter((row) => row.unit_type === unitType && row.tier === fromTier)
    .reduce((sum, row) => sum + Math.max(0, Math.floor(Number(row.quantity) || 0)), 0);
  if (owned < quantity) throw new Error("Tropas insuficientes no tier " + fromTier + " para evoluir.");
  const next = [];
  let remaining = quantity;
  let targetFound = false;
  for (const row of army) {
    if (row.unit_type === unitType && row.tier === fromTier) {
      const take = Math.min(Math.max(0, Math.floor(Number(row.quantity) || 0)), remaining);
      remaining -= take;
      const left = Math.floor(Number(row.quantity) || 0) - take;
      if (left > 0) next.push({ unit_type: unitType, tier: fromTier, quantity: left });
    } else if (row.unit_type === unitType && row.tier === toTier) {
      targetFound = true;
      next.push({ unit_type: unitType, tier: toTier, quantity: Math.floor(Number(row.quantity) || 0) + quantity });
    } else {
      next.push({ ...row });
    }
  }
  if (!targetFound) next.push({ unit_type: unitType, tier: toTier, quantity });
  return next.sort((a, b) => a.unit_type.localeCompare(b.unit_type, "en") || a.tier - b.tier);
}

// ---------------------------------------------------------------------------
// Catálogo completo: 11 tipos × 19 tiers = 209 entradas congeladas.
// ---------------------------------------------------------------------------

function buildCatalog() {
  const entries = [];
  for (const def of Object.values(TROOP_TYPES)) {
    for (let tier = TROOP_MIN_TIER; tier <= TROOP_MAX_TIER; tier++) {
      const epithet = TIER_EPITHETS[tier - 1];
      const unlock = tierUnlock(tier);
      const stats = troopStats(def.key, tier);
      const bonus = tierBonusPercent(tier, def.branch);
      const allowed = isCombatAllowed(tier);
      entries.push(Object.freeze({
        key: def.key + ":" + tier,
        unitType: def.key,
        tier,
        name: def.label + " " + epithet,
        epithet,
        branch: def.branch,
        lane: def.lane,
        range: def.range,
        role: def.role,
        powerPerUnit: stats.powerPerUnit,
        hpPerUnit: stats.hpPerUnit,
        // Treino direto só existe em T1; acima disso, só evolução.
        trainCostPerUnit: tier === 1 ? { ...def.cost } : null,
        // Custo para evoluir UMA unidade do tier anterior para este.
        evolveCostPerUnit: tier === 1 ? null : evolveCostPerUnit(def.key, tier - 1),
        trainDurationSecondsPerUnit: def.trainingSeconds,
        facility: def.facility,
        facilityLabel: def.facilityLabel,
        requiredFacilityLevel: requiredFacilityLevel(tier),
        unlock: { ...unlock },
        tierBonusPercent: bonus,
        combatAllowed: allowed,
        combatStatus: combatStatus(tier),
        combatBlockedReason: allowed ? null : "Tier fora do teto de combate ao vivo (issue #746).",
        // Arte: símbolo SVG genérico por tipo (existe); WebP distinta por
        // tier NÃO existe — marcada em_producao, nunca fingida.
        art: Object.freeze({
          symbol: "troop-" + def.key,
          atlas: "art/eldoria/hud.svg",
          status: "svg_generico",
          webp: null,
          tierArtStatus: "em_producao",
          note: "Símbolo SVG genérico por tipo, compartilhado por todos os tiers. Arte WebP distinta por tier em produção.",
        }),
      }));
    }
  }
  return Object.freeze(entries);
}

export const TROOP_CATALOG = buildCatalog();

export function getTroop(unitType, tier) {
  const entry = TROOP_CATALOG.find((row) => row.unitType === unitType && row.tier === tier);
  if (!entry) throw new Error("Tropa inválida: " + unitType + " T" + tier);
  return entry;
}

export function listTroopsByTier(tier) {
  if (!Number.isInteger(tier) || tier < TROOP_MIN_TIER || tier > TROOP_MAX_TIER) {
    throw new Error("Tier inválido: esperado 1 a 19, recebido " + tier);
  }
  return TROOP_CATALOG.filter((row) => row.tier === tier);
}

export function listTroopsByBranch(branch) {
  if (!Object.hasOwn(TROOP_BRANCHES, branch)) throw new Error("Ramo inválido: " + branch);
  return TROOP_CATALOG.filter((row) => row.branch === branch);
}

export function allTroopNames() {
  return TROOP_CATALOG.map((row) => row.name);
}

/** Checagem interna do catálogo: chaves e nomes únicos, 209 entradas. */
export function validateCatalog() {
  const keys = new Set();
  const names = new Set();
  for (const row of TROOP_CATALOG) {
    if (keys.has(row.key)) throw new Error("Chave de tropa duplicada: " + row.key);
    if (names.has(row.name)) throw new Error("Nome de tropa duplicado: " + row.name);
    keys.add(row.key);
    names.add(row.name);
  }
  if (TROOP_CATALOG.length !== 11 * 19) {
    throw new Error("Catálogo incompleto: esperado 209 entradas, encontrado " + TROOP_CATALOG.length);
  }
  return { entries: TROOP_CATALOG.length, types: 11, tiers: 19, uniqueNames: names.size };
}
