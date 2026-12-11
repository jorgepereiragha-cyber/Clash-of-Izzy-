// Catálogo do mapa mundial do Clash of Izzy — biomas, nós, territórios,
// pontos de interesse, rotas e evolução do mapa.
//
// Fontes reais (lidas no worktree, head 66fc950b):
// - migrations/0002_world.sql (world_territories, marches, battle_reports)
// - migrations/0021_advanced_warfare.sql (resource_nodes: 100 seeds, 4 tipos, nv 1-5)
// - migrations/0025_kingdom_world_queues_defense_audit.sql (castelos no mapa)
// - migrations/0034_progressive_realms.sql + realm-progression.js (3 mapas)
// - migrations/0035_throne_war.sql + throne-war.js (Trono: 35 d / 24 h / 8 h / 7 d / 150 min)
// - migrations/0048_world_monsters.sql + 0059_monster_levels_30.sql (covis, nv 1-30)
// - migrations/0058_christmas_event.sql (covis sazonais de Natal)
// - worker.js:422-431 WORLD_RESOURCE_SITES (8 sítios, taxa 90)
// - world-map.js (TERRAIN: forest/plains/mountain; RESOURCE; zoom 1-5; minimapa)
// - world-map-viewport.js (setor 49x41, WORLD_MAP_ZOOM_LEVELS [1,1.5,2,3,5])
// - world-map-3d.js + scripts/world-map-terrain.js (isométrico ortográfico, rio, cores)
// - march-capacity.js (capacidade), march-slots.js (1-5 slots), rally.js (60-900 s)
// - monster-hunt-policy.js (energia 120, recuperação 300 s, custos por nível)
//
// Vocabulário de status:
// - "real": existe no servidor ou no repositório e é referenciado pelo código.
// - "previa": existe no repositório (migração/arquivo) mas ainda não está em produção.
// - "proposta": desenho novo deste catálogo; não existe no servidor.
// - "em_producao": arte ainda não existe; o caminho NUNCA é inventado.
// - "procedural": visual gerado pelo 3D (cor/altura), sem arquivo de arte.
//
// Regras do catálogo:
// - Nenhum nome se repete dentro deste módulo nem colide com nomes de heróis,
//   dragões, monstros, skins, territórios ou mapas já catalogados.
// - Nenhum nome, arte, texto ou asset de terceiros foi copiado.
// - Funções puras: nenhuma lê D1, relógio do navegador ou rede. O servidor
//   decide; este módulo só calcula. Custos, requisitos, tetos e idempotência
//   vivem aqui para o Worker e o cliente usarem a mesma regra.

export const MAP_CATALOG_VERSION = "1.0.0";

// Limites do mundo jogável (migrations 0048/0059: |x| <= 50, |z| <= 45).
export const MAP_WORLD_LIMITS = Object.freeze({ minX: -50, maxX: 50, minZ: -45, maxZ: 45 });
// Limites do quadro tático carregado (world-map-viewport.js: tacticalWorldBounds).
export const MAP_TACTICAL_BOUNDS = Object.freeze({ minX: -56, maxX: 56, minZ: -56, maxZ: 56 });
// Janela de um setor (world-map-sector.js: HALF_WIDTH 24, HALF_HEIGHT 20).
export const MAP_SECTOR_HALF = Object.freeze({ halfWidth: 24, halfHeight: 20 });

// ---------------------------------------------------------------- biomas
// Antes: 0 biomas nomeados. O cliente conhecia só 3 terrenos (forest, plains,
// mountain) e o banco só 4 valores (plains, forest, mountain, royal).
// Cada bioma tem identidade, função, recurso e arte próprios. Os valores
// 'marsh', 'river' e 'desert' são novos, mas a coluna terrain é TEXT sem
// CHECK — nenhum deles exige migração; o 3D continua procedural até a arte
// existir.
export const MAP_BIOMES = Object.freeze([
  {
    key: "planicie_valdoria", name: "Planície de Valdoria", terrain: "plains",
    description: "Campo aberto de grama alta onde ficam as roças do reino. Terreno plano, marcha sem obstáculo.",
    function: "Coleta de comida; rota de marcha livre.",
    resources: ["food"], monsters: [],
    color3d: 0x668b4f, art: { status: "procedural", path: null },
  },
  {
    key: "bosque_thalor", name: "Bosque de Thalor", terrain: "forest",
    description: "Mata fechada de carvalhos antigos. A madeira daqui alimenta serrarias e cercas.",
    function: "Coleta de madeira; esconderijo de caça de nível baixo.",
    resources: ["wood"], monsters: ["ash_wolf"],
    color3d: 0x315f43, art: { status: "procedural", path: null },
  },
  {
    key: "serra_kessar", name: "Serra de Kessar", terrain: "mountain",
    description: "Montanha cinzenta de pedra e ferro. Subir custa marcha; descer rende pedra e minério.",
    function: "Coleta de pedra e ferro; covil de monstros de nível alto.",
    resources: ["stone", "iron"], monsters: ["stone_golem", "iron_boar"],
    color3d: 0x89918e, art: { status: "procedural", path: null },
  },
  {
    key: "pantano_mirel", name: "Pântano de Mirel", terrain: "marsh",
    description: "Água parada, névoa baixa e raízes retorcidas. Só a Serpe do Pântano vive aqui.",
    function: "Coleta de comida e madeira em terreno difícil; covil da Serpe do Pântano.",
    resources: ["food", "wood"], monsters: ["marsh_wyrm"],
    color3d: 0x4a6b4f, art: { status: "em_producao", path: null },
  },
  {
    key: "rio_ondar", name: "Rio Ondar", terrain: "river",
    description: "Rio que corta o mapa de oeste a leste, com pontes nas travessias. Marca o meio do mundo.",
    function: "Orientação e travessia; divide o mapa em margem norte e margem sul.",
    resources: [], monsters: [],
    color3d: 0x315f78, art: { status: "procedural", path: null },
  },
  {
    key: "areias_sildor", name: "Areias de Sildor", terrain: "desert",
    description: "Faixa seca de areia e rocha clara ao sul. Pouca água, muito ferro enterrado.",
    function: "Coleta de ferro e pedra em terreno aberto e exposto.",
    resources: ["iron", "stone"], monsters: ["ember_drake"],
    color3d: 0xc2a06b, art: { status: "em_producao", path: null },
  },
  {
    key: "coroa_izzy", name: "Coroa de Izzy", terrain: "royal",
    description: "Centro exato do mapa, onde fica o Trono Imperial. Um só por mapa; quem o segura é coroado.",
    function: "Sede do Trono Imperial; disputa por Guerra do Trono, nunca por marcha comum.",
    resources: [], monsters: [],
    color3d: 0xe7bd68, art: { status: "real", path: "/assets/art/izzy-throne.webp" },
  },
]);

export function mapBiome(key) {
  return MAP_BIOMES.find((b) => b.key === key) || null;
}
export function mapBiomeForTerrain(terrain) {
  return MAP_BIOMES.find((b) => b.terrain === terrain) || null;
}

// ---------------------------------------------------------------- nós
// Antes: 100 nós sem nome (node_001..node_100, ficha "Tipo · node_id").
// Valores-base reais da migração 0021: farm 10000/400, forest 8000/300,
// quarry 6000/250, mine 5000/200 por nível; estoque inicial 80% do máximo.
// Cada arquétipo (tipo x nível) ganha nome, ficha e desbloqueio próprios.
// O desbloqueio por nível de castelo é proposta: hoje o servidor não trava
// nó por castelo.
export const MAP_NODE_BASE = Object.freeze({
  farm: Object.freeze({ resource: "food", baseMax: 10000, baseRegen: 400 }),
  forest: Object.freeze({ resource: "wood", baseMax: 8000, baseRegen: 300 }),
  quarry: Object.freeze({ resource: "stone", baseMax: 6000, baseRegen: 250 }),
  mine: Object.freeze({ resource: "iron", baseMax: 5000, baseRegen: 200 }),
});
export const MAP_NODE_TYPE_LABEL = Object.freeze({
  farm: "Fazenda", forest: "Floresta", quarry: "Pedreira", mine: "Mina",
});
const MAP_NODE_NAMES = Object.freeze({
  farm: ["Roça de Valdoria", "Celeiro de Thalor", "Fazenda de Mirel", "Silo de Kessar", "Terraço de Ondar"],
  forest: ["Clareira de Thalor", "Bosque de Kessar", "Mata de Valdoria", "Arvoredo de Mirel", "Carvalhal de Ondar"],
  quarry: ["Pedreira de Kessar", "Rochedo de Valdoria", "Canteira de Thalor", "Bloco de Mirel", "Cume de Ondar"],
  mine: ["Veio de Valdoria", "Mina de Thalor", "Forja de Kessar", "Filão de Mirel", "Galeria de Ondar"],
});
// Desbloqueio de nó por nível de castelo (proposta).
export const MAP_NODE_UNLOCK_CASTLE_LEVEL = Object.freeze([1, 3, 6, 10, 15]);

export const MAP_NODE_ARCHETYPES = Object.freeze(
  Object.entries(MAP_NODE_BASE).flatMap(([nodeType, base]) =>
    [1, 2, 3, 4, 5].map((level) => Object.freeze({
      key: `${nodeType}_${level}`,
      nodeType, level,
      name: MAP_NODE_NAMES[nodeType][level - 1],
      resource: base.resource,
      maxResources: base.baseMax * level,
      initialResources: Math.floor(base.baseMax * level * 0.8),
      regenRate: base.baseRegen * level,
      unlockCastleLevel: MAP_NODE_UNLOCK_CASTLE_LEVEL[level - 1],
      unlockStatus: "proposta",
      art: { status: "em_producao", path: null, note: "Hoje o cliente usa só emoji (🌾🪵🪨⛓️)." },
    }))),
);

export function nodeArchetypeFor(nodeType, level) {
  const lv = Number(level);
  if (!Object.hasOwn(MAP_NODE_BASE, nodeType) || !Number.isSafeInteger(lv) || lv < 1 || lv > 5) return null;
  return MAP_NODE_ARCHETYPES.find((a) => a.nodeType === nodeType && a.level === lv) || null;
}
// Mapeia um seed node_001..node_100 para o arquétipo, pela mesma fórmula da
// migração 0021: tipo por (n*7+3)%4, nível por ((n*13+7)%5)+1, n = id-1.
export function seedNodeArchetype(nodeId) {
  const match = /^node_(\d{3})$/.exec(String(nodeId || ""));
  if (!match) return null;
  const n = Number(match[1]) - 1;
  if (!Number.isSafeInteger(n) || n < 0 || n > 99) return null;
  const nodeType = ["mine", "forest", "farm", "quarry"][(n * 7 + 3) % 4];
  const level = ((n * 13 + 7) % 5) + 1;
  return nodeArchetypeFor(nodeType, level);
}

// ---------------------------------------------------------------- territórios
// Sítios de recurso: os 8 de WORLD_RESOURCE_SITES (worker.js:422-431), reais,
// taxa 90, nível 1, um por região (a chave ganha sufixo _realm_2/_realm_3).
// Castelos: um por reino, nome "Castelo de <nome do reino>", terreno plains.
// Trono: ver MAP_THRONE abaixo.
export const MAP_TERRITORY_SITES = Object.freeze([
  { key: "forest_east", name: "Bosque Antigo", terrain: "forest", x: 18, z: 12, resource: "wood", rate: 90, level: 1, biome: "bosque_thalor", art: { status: "em_producao", path: null } },
  { key: "forest_west", name: "Bosque Nebuloso", terrain: "forest", x: -22, z: 8, resource: "wood", rate: 90, level: 1, biome: "bosque_thalor", art: { status: "em_producao", path: null } },
  { key: "golden_fields", name: "Campos Dourados", terrain: "plains", x: 12, z: -24, resource: "food", rate: 90, level: 1, biome: "planicie_valdoria", art: { status: "em_producao", path: null } },
  { key: "fertile_vale", name: "Vale Fértil", terrain: "plains", x: -18, z: -20, resource: "food", rate: 90, level: 1, biome: "planicie_valdoria", art: { status: "em_producao", path: null } },
  { key: "north_quarry", name: "Pedreira do Norte", terrain: "mountain", x: 30, z: 18, resource: "stone", rate: 90, level: 1, biome: "serra_kessar", art: { status: "em_producao", path: null } },
  { key: "grey_rock", name: "Rochedo Cinzento", terrain: "mountain", x: -32, z: -14, resource: "stone", rate: 90, level: 1, biome: "serra_kessar", art: { status: "em_producao", path: null } },
  { key: "iron_vein", name: "Veio de Ferro", terrain: "mountain", x: 34, z: -25, resource: "iron", rate: 90, level: 1, biome: "serra_kessar", art: { status: "em_producao", path: null } },
  { key: "old_mine", name: "Mina Abandonada", terrain: "mountain", x: -35, z: 28, resource: "iron", rate: 90, level: 1, biome: "serra_kessar", art: { status: "em_producao", path: null } },
]);

export function territorySite(key) {
  return MAP_TERRITORY_SITES.find((s) => s.key === key) || null;
}

// Níveis de território (evolução — proposta; hoje todo sítio nasce no nível 1
// e não há subida de nível no servidor). A coluna world_territories.level já
// existe, então a subida usa só tabelas atuais (ver integration/map-worker-block.txt).
export const MAP_TERRITORY_LEVELS = Object.freeze([
  { level: 1, title: "Posto", rateMultiplier: 1, defenseBonusPct: 0, castleRequired: 1, upgradeCost: null },
  { level: 2, title: "Acampamento", rateMultiplier: 1.25, defenseBonusPct: 10, castleRequired: 5, upgradeCost: { food: 10000, wood: 10000 } },
  { level: 3, title: "Fortim", rateMultiplier: 1.5, defenseBonusPct: 20, castleRequired: 10, upgradeCost: { food: 25000, wood: 25000, stone: 10000 } },
  { level: 4, title: "Bastião", rateMultiplier: 1.75, defenseBonusPct: 30, castleRequired: 15, upgradeCost: { food: 60000, wood: 60000, stone: 30000, iron: 10000 } },
  { level: 5, title: "Cidadela", rateMultiplier: 2, defenseBonusPct: 50, castleRequired: 20, upgradeCost: { food: 150000, wood: 150000, stone: 80000, iron: 40000, gold: 2000 } },
]);
export const MAP_TERRITORY_MAX_LEVEL = 5;

export function territoryLevelRules(level) {
  const lv = Number(level);
  if (!Number.isSafeInteger(lv) || lv < 1 || lv > MAP_TERRITORY_MAX_LEVEL) return null;
  return MAP_TERRITORY_LEVELS[lv - 1];
}
export function territoryUpgradeCost(fromLevel) {
  const next = territoryLevelRules(Number(fromLevel) + 1);
  return next ? next.upgradeCost : null;
}
export function validateTerritoryUpgrade({ castleLevel, fromLevel, ownerKingdomId, kingdomId, territoryKind } = {}) {
  const castle = Math.floor(Number(castleLevel) || 0);
  const from = Number(fromLevel);
  if (!Number.isSafeInteger(kingdomId) || kingdomId < 1) return { ok: false, code: "KINGDOM_INVALID", error: "Reino inválido." };
  if (territoryKind !== "resource") return { ok: false, code: "TERRITORY_KIND", error: "Só territórios de recurso sobem de nível." };
  if (ownerKingdomId !== kingdomId) return { ok: false, code: "NOT_OWNER", error: "Só o dono do território pode melhorá-lo." };
  if (!Number.isSafeInteger(from) || from < 1 || from >= MAP_TERRITORY_MAX_LEVEL)
    return { ok: false, code: "TERRITORY_MAX_LEVEL", error: "Território já está no nível máximo." };
  const next = territoryLevelRules(from + 1);
  if (castle < next.castleRequired)
    return { ok: false, code: "CASTLE_TOO_LOW", error: `Castelo nível ${next.castleRequired} necessário para o nível ${next.level}.`, requiredCastleLevel: next.castleRequired };
  return { ok: true, toLevel: next.level, cost: next.upgradeCost, rateMultiplier: next.rateMultiplier };
}

// ---------------------------------------------------------------- trono e mapas
// Regras reais de throne-war.js. O nome canônico é o do Worker
// ("Trono Imperial do Clash of Izzy"); a migração 0035 traz o texto antigo
// ("Trono Imperial de Eldoria") — divergência registrada, sem renomear o dado.
export const MAP_THRONE_RULES = Object.freeze({
  name: "Trono Imperial do Clash of Izzy",
  territoryKeyPrefix: "royal_throne_",
  terrain: "royal", x: 0, z: 0, level: 30,
  shieldDays: 35, preparationHours: 24, contestHours: 8, cycleDays: 7, holdMinutes: 150,
  minimumCastleLevel: 10, minimumSiegeTroops: 200, maximumSiegeTroops: 10000,
  allianceRequired: true,
  art: { status: "real", path: "/assets/art/izzy-throne.webp" },
});
export function throneRulesForRealm(realmId) {
  const realm = Number(realmId);
  if (!Number.isSafeInteger(realm) || realm < 1 || realm > 3) return null;
  return { ...MAP_THRONE_RULES, realmId: realm, territoryKey: `royal_throne_${realm}` };
}
// Mapas progressivos reais (realm-progression.js): 1 aberto, 2 com 700 reinos,
// 3 com 1000. Um trono por mapa, sempre no centro (0,0).
export const MAP_REALMS = Object.freeze([
  { id: 1, name: "Clash of Izzy • Origem", unlockAtKingdoms: 0, throneKey: "royal_throne_1" },
  { id: 2, name: "Clash of Izzy • Fronteira", unlockAtKingdoms: 700, throneKey: "royal_throne_2" },
  { id: 3, name: "Clash of Izzy • Ascensão", unlockAtKingdoms: 1000, throneKey: "royal_throne_3" },
]);
export function mapRealm(id) {
  return MAP_REALMS.find((r) => r.id === Number(id)) || null;
}

// ---------------------------------------------------------------- covis (POIs)
// Antes: monstros sem ficha de lugar — só pin e nível. Cada covil é um ponto
// de interesse com nome, coordenadas reais (0048/0059), energia e respawn
// reais (monster-hunt-policy.js). Os covis existem iguais nas 3 regiões.
// Arte: em_producao — assets/art/monsters/ não existe; o monster-catalog.js
// aponta 8 caminhos que não estão no disco.
const MAP_LAIR_BASE = Object.freeze([
  { monsterKey: "ash_wolf", name: "Covil do Lobo das Cinzas", spawnKey: "wolf_north", x: -12, z: 24, level: 1, energyCost: 10, respawnSeconds: 120, biome: "bosque_thalor", stage: "base", status: "real" },
  { monsterKey: "iron_boar", name: "Covil do Javali de Ferro", spawnKey: "boar_east", x: 22, z: -8, level: 3, energyCost: 12, respawnSeconds: 180, biome: "serra_kessar", stage: "base", status: "real" },
  { monsterKey: "frost_bear", name: "Covil do Urso da Geada", spawnKey: "bear_west", x: -28, z: 2, level: 5, energyCost: 15, respawnSeconds: 240, biome: "bosque_thalor", stage: "base", status: "real" },
  { monsterKey: "marsh_wyrm", name: "Covil da Serpe do Pântano", spawnKey: "wyrm_south", x: 8, z: -34, level: 8, energyCost: 20, respawnSeconds: 300, biome: "pantano_mirel", stage: "base", status: "real" },
  { monsterKey: "stone_golem", name: "Covil do Guardião de Pedra", spawnKey: "golem_north", x: 3, z: 35, level: 12, energyCost: 25, respawnSeconds: 420, biome: "serra_kessar", stage: "base", status: "real" },
  { monsterKey: "ember_drake", name: "Covil do Draco das Brasas", spawnKey: "drake_east", x: 42, z: 6, level: 18, energyCost: 30, respawnSeconds: 600, biome: "areias_sildor", stage: "base", status: "real" },
]);
const MAP_LAIR_ELDER = Object.freeze([
  { monsterKey: "ash_wolf", name: "Covil do Lobo Ancião das Cinzas", spawnKey: "wolf_elder_north", x: -30, z: -20, level: 20, energyCost: 35, respawnSeconds: 720, biome: "bosque_thalor", stage: "anciao", status: "previa" },
  { monsterKey: "iron_boar", name: "Covil do Javali Ancião de Ferro", spawnKey: "boar_elder_east", x: 30, z: 18, level: 22, energyCost: 38, respawnSeconds: 840, biome: "serra_kessar", stage: "anciao", status: "previa" },
  { monsterKey: "frost_bear", name: "Covil do Urso Ancião da Geada", spawnKey: "bear_elder_west", x: -8, z: -38, level: 24, energyCost: 42, respawnSeconds: 960, biome: "bosque_thalor", stage: "anciao", status: "previa" },
  { monsterKey: "marsh_wyrm", name: "Covil da Serpe Anciã do Pântano", spawnKey: "wyrm_elder_south", x: 40, z: -22, level: 26, energyCost: 46, respawnSeconds: 1080, biome: "pantano_mirel", stage: "anciao", status: "previa" },
  { monsterKey: "stone_golem", name: "Covil do Guardião Ancião de Pedra", spawnKey: "golem_elder_north", x: -38, z: 28, level: 28, energyCost: 50, respawnSeconds: 1200, biome: "serra_kessar", stage: "anciao", status: "previa" },
  { monsterKey: "ember_drake", name: "Covil do Draco Ancião das Brasas", spawnKey: "drake_elder_east", x: 12, z: 40, level: 30, energyCost: 55, respawnSeconds: 1440, biome: "areias_sildor", stage: "anciao", status: "previa" },
]);
export const MAP_MONSTER_LAIRS = Object.freeze(
  [...MAP_LAIR_BASE, ...MAP_LAIR_ELDER].map((l) => Object.freeze({
    ...l, art: { status: "em_producao", path: null },
  })),
);
// Covis sazonais de Natal (migração 0058, prévia). Janela real de
// world-monsters.js: 18/12/2026 00:00 → 01/01/2027 23:59:59 (Brasília).
// Fora da janela, não aparecem no mapa e a caça é recusada.
export const MAP_CHRISTMAS_WINDOW = Object.freeze({
  start: "2026-12-18T00:00:00-03:00", end: "2027-01-01T23:59:59-03:00",
});
export const MAP_SEASONAL_LAIRS = Object.freeze([
  {
    key: "covil_rena_nevasca", monsterKey: "rena_nevasca", name: "Covil da Rena da Nevasca",
    level: 3, energyCost: 12, respawnSeconds: 180, stage: "sazonal", status: "previa",
    spawns: Object.freeze([{ x: -18, z: 18 }, { x: 26, z: -14 }, { x: -30, z: -6 }]),
    art: { status: "em_producao", path: null },
  },
  {
    key: "covil_urso_aurora", monsterKey: "urso_aurora", name: "Covil do Urso da Aurora",
    level: 8, energyCost: 20, respawnSeconds: 300, stage: "sazonal", status: "previa",
    spawns: Object.freeze([{ x: -8, z: 30 }, { x: 14, z: -30 }]),
    art: { status: "em_producao", path: null },
  },
  {
    key: "covil_senhor_nevasca", monsterKey: "senhor_nevasca_caca", name: "Covil do Senhor da Nevasca",
    level: 18, energyCost: 30, respawnSeconds: 600, stage: "sazonal", status: "previa",
    spawns: Object.freeze([{ x: 0, z: 0 }]),
    art: { status: "em_producao", path: null },
  },
]);
export function monsterLair(spawnKey) {
  return MAP_MONSTER_LAIRS.find((l) => l.spawnKey === spawnKey) || null;
}
export function seasonalLairsVisibleAt(nowMs = Date.now(), env = null) {
  // Mesma trava dos monstros: janela de datas E flag do evento ligada.
  if (env?.CHRISTMAS_EVENT_ENABLED !== "true") return false;
  const start = Date.parse(MAP_CHRISTMAS_WINDOW.start);
  const end = Date.parse(MAP_CHRISTMAS_WINDOW.end);
  return Number.isFinite(nowMs) && nowMs >= start && nowMs <= end;
}

// ---------------------------------------------------------------- rotas
// Antes: 0 linhas de rota no mapa; a marcha é um ponto tático + lista.
// Tempo de viagem real do servidor (worker.js): base fixa por tipo —
// exploração 15 s, ataque 120 s, coleta 60 s — sem fator de distância.
// A distância hoje não muda o tempo; mudar isso é proposta futura, fora
// deste catálogo. Fases reais: outbound → gathering → returning → completed.
export const MAP_ROUTES = Object.freeze([
  { marchType: "gather", name: "Rota de Coleta", baseSeconds: 60, target: "território de recurso ou nó", phases: ["outbound", "gathering", "returning", "completed"], slotCost: 1, status: "real" },
  { marchType: "scout", name: "Rota de Exploração", baseSeconds: 15, target: "território neutro ou próprio", phases: ["outbound", "returning", "completed"], slotCost: 1, status: "real" },
  { marchType: "attack", name: "Rota de Conquista", baseSeconds: 120, target: "território neutro sem dono", phases: ["outbound", "returning", "completed"], slotCost: 1, status: "real" },
  { marchType: "hunt", name: "Rota de Caça", baseSeconds: 60, target: "covil de monstro", phases: ["outbound", "returning", "completed"], slotCost: 1, status: "real" },
  { marchType: "rally", name: "Rota de Rally", baseSeconds: 60, target: "nó de recurso (rally da aliança)", phases: ["gathering", "marching", "completed"], slotCost: 1, rallyDurationSeconds: { min: 60, max: 900 }, status: "real" },
]);
export function mapRoute(marchType) {
  return MAP_ROUTES.find((r) => r.marchType === marchType) || null;
}
export function marchBaseSeconds(marchType) {
  const route = mapRoute(marchType);
  return route ? route.baseSeconds : null;
}

// ---------------------------------------------------------------- evolução
// Exploração em 5 degraus, travada pelo nível do castelo (1-30). Cada degrau
// amplia o que o jogador enxerga no mapa (raio do setor), o nível máximo de
// nó coletável e o nível máximo de monstro caçável. O degrau 1 é grátis, na
// fundação do reino; os demais custam recursos e pagam uma recompensa única.
// Regra de idempotência: um degrau só é pago uma vez por reino — o resgate é
// guardado em kingdom_events (event_type 'map_exploration_claim', com o
// degrau no payload) e o débito exige NOT EXISTS desse evento, no mesmo lote
// D1. Sem tabela nova: a lista de migrações do preflight não muda.
export const MAP_EXPLORATION_TIERS = Object.freeze([
  {
    tier: 1, name: "Batedor", castleRequired: 1, visibleRadius: 24,
    maxNodeLevel: 1, maxMonsterLevel: 3, elderVisible: false,
    cost: {}, reward: { gems: 50, food: 1000, wood: 1000 },
  },
  {
    tier: 2, name: "Explorador", castleRequired: 5, visibleRadius: 32,
    maxNodeLevel: 2, maxMonsterLevel: 5, elderVisible: false,
    cost: { food: 5000, wood: 5000 }, reward: { gems: 100, food: 5000, wood: 5000, stone: 2000 },
  },
  {
    tier: 3, name: "Desbravador", castleRequired: 10, visibleRadius: 40,
    maxNodeLevel: 3, maxMonsterLevel: 8, elderVisible: false,
    cost: { food: 20000, wood: 20000, stone: 10000 }, reward: { gems: 200, food: 15000, wood: 15000, stone: 10000, iron: 5000 },
  },
  {
    tier: 4, name: "Cartógrafo", castleRequired: 15, visibleRadius: 48,
    maxNodeLevel: 4, maxMonsterLevel: 12, elderVisible: false,
    cost: { food: 50000, wood: 50000, stone: 30000, iron: 15000 }, reward: { gems: 300, food: 40000, wood: 40000, stone: 25000, iron: 15000 },
  },
  {
    tier: 5, name: "Mestre do Mapa", castleRequired: 20, visibleRadius: 56,
    maxNodeLevel: 5, maxMonsterLevel: 18, elderVisible: true,
    cost: { food: 120000, wood: 120000, stone: 80000, iron: 50000, gold: 5000 },
    reward: { gems: 500, food: 100000, wood: 100000, stone: 60000, iron: 40000, gold: 5000 },
  },
]);
export const MAP_EXPLORATION_MAX_TIER = 5;
export const MAP_EXPLORATION_EVENT_TYPE = "map_exploration_claim";
export const MAP_TERRITORY_UPGRADE_EVENT_TYPE = "map_territory_upgrade";

export function explorationTier(tier) {
  const t = Number(tier);
  if (!Number.isSafeInteger(t) || t < 1 || t > MAP_EXPLORATION_MAX_TIER) return null;
  return MAP_EXPLORATION_TIERS[t - 1];
}
// Degrau que o nível do castelo destrava (sem considerar resgates).
export function explorationTierForCastleLevel(castleLevel) {
  const castle = Math.min(30, Math.max(1, Math.floor(Number(castleLevel) || 1)));
  let tier = 1;
  for (const t of MAP_EXPLORATION_TIERS) if (castle >= t.castleRequired) tier = t.tier;
  return tier;
}
export function explorationTierCost(tier) {
  const t = explorationTier(tier);
  return t ? { ...t.cost } : null;
}
export function explorationTierReward(tier) {
  const t = explorationTier(tier);
  return t ? { ...t.reward } : null;
}
// Chave determinística de idempotência do resgate (vai no payload do evento).
export function explorationClaimRequestKey(kingdomId, tier) {
  if (!Number.isSafeInteger(Number(kingdomId)) || Number(kingdomId) < 1) return null;
  const t = explorationTier(tier);
  if (!t) return null;
  return `map-exploration:${kingdomId}:tier-${t.tier}`;
}
export function territoryUpgradeRequestKey(kingdomId, territoryId, toLevel) {
  if (!Number.isSafeInteger(Number(kingdomId)) || Number(kingdomId) < 1) return null;
  if (!Number.isSafeInteger(Number(territoryId)) || Number(territoryId) < 1) return null;
  const rules = territoryLevelRules(toLevel);
  if (!rules) return null;
  return `map-territory-upgrade:${kingdomId}:${territoryId}:level-${rules.level}`;
}
export function validateExplorationClaim({ castleLevel, tier, claimedTiers = [] } = {}) {
  const t = explorationTier(tier);
  if (!t) return { ok: false, code: "TIER_INVALID", error: "Degrau de exploração inválido." };
  const castle = Math.floor(Number(castleLevel) || 0);
  if (castle < t.castleRequired)
    return { ok: false, code: "CASTLE_TOO_LOW", error: `Castelo nível ${t.castleRequired} necessário para ${t.name}.`, requiredCastleLevel: t.castleRequired };
  const claimed = new Set((Array.isArray(claimedTiers) ? claimedTiers : []).map(Number));
  if (claimed.has(t.tier))
    return { ok: false, code: "ALREADY_CLAIMED", error: `O degrau ${t.name} já foi resgatado.` };
  for (let lower = 1; lower < t.tier; lower++)
    if (!claimed.has(lower))
      return { ok: false, code: "PREVIOUS_TIER_MISSING", error: `Resgate primeiro o degrau ${explorationTier(lower).name}.`, requiredTier: lower };
  return { ok: true, tier: t.tier, cost: { ...t.cost }, reward: { ...t.reward } };
}
// Visão de exploração: o que o castelo enxerga hoje, com o que já foi resgatado.
export function explorationProgressView({ castleLevel, claimedTiers = [] } = {}) {
  const castle = Math.min(30, Math.max(1, Math.floor(Number(castleLevel) || 1)));
  const unlockedTier = explorationTierForCastleLevel(castle);
  const claimed = [...new Set((Array.isArray(claimedTiers) ? claimedTiers : []).map(Number))]
    .filter((t) => t >= 1 && t <= MAP_EXPLORATION_MAX_TIER).sort((a, b) => a - b);
  const currentTier = Math.max(0, ...claimed);
  const effective = explorationTier(Math.max(1, currentTier));
  const nextTier = currentTier < MAP_EXPLORATION_MAX_TIER ? explorationTier(currentTier + 1) : null;
  const nextClaim = nextTier
    ? validateExplorationClaim({ castleLevel: castle, tier: nextTier.tier, claimedTiers: claimed })
    : null;
  return {
    castleLevel: castle,
    unlockedTier,
    claimedTiers: claimed,
    currentTier,
    visibleRadius: effective.visibleRadius,
    maxNodeLevel: effective.maxNodeLevel,
    maxMonsterLevel: effective.maxMonsterLevel,
    elderVisible: effective.elderVisible,
    nextTier: nextTier ? {
      tier: nextTier.tier, name: nextTier.name, castleRequired: nextTier.castleRequired,
      cost: { ...nextTier.cost }, reward: { ...nextTier.reward },
      claimable: nextClaim?.ok === true, blockedReason: nextClaim?.ok === true ? null : nextClaim?.code || null,
    } : null,
  };
}
export function mapVisibilityForCastleLevel(castleLevel) {
  const tier = explorationTier(explorationTierForCastleLevel(castleLevel));
  return {
    tier: tier.tier, name: tier.name,
    visibleRadius: tier.visibleRadius,
    maxNodeLevel: tier.maxNodeLevel,
    maxMonsterLevel: tier.maxMonsterLevel,
    elderVisible: tier.elderVisible,
  };
}

// ---------------------------------------------------------------- contagens
export const MAP_CATALOG_COUNTS = Object.freeze({
  biomes: MAP_BIOMES.length,
  nodeArchetypes: MAP_NODE_ARCHETYPES.length,
  resourceNodesSeeded: 100,
  territorySites: MAP_TERRITORY_SITES.length,
  territoryLevels: MAP_TERRITORY_LEVELS.length,
  monsterLairs: MAP_MONSTER_LAIRS.length,
  seasonalLairs: MAP_SEASONAL_LAIRS.length,
  realms: MAP_REALMS.length,
  thrones: MAP_REALMS.length,
  routes: MAP_ROUTES.length,
  explorationTiers: MAP_EXPLORATION_TIERS.length,
});

// Todos os nomes de exibição deste catálogo — a unicidade é testada em
// tests/map-catalog-evolution.test.js (dentro do módulo e contra os outros
// catálogos do repo).
export function allMapNames() {
  const names = [
    ...MAP_BIOMES.map((b) => b.name),
    ...MAP_NODE_ARCHETYPES.map((n) => n.name),
    ...MAP_TERRITORY_SITES.map((s) => s.name),
    ...MAP_TERRITORY_LEVELS.map((l) => l.title),
    ...MAP_MONSTER_LAIRS.map((l) => l.name),
    ...MAP_SEASONAL_LAIRS.map((l) => l.name),
    ...MAP_REALMS.map((r) => r.name),
    ...MAP_ROUTES.map((r) => r.name),
    ...MAP_EXPLORATION_TIERS.map((t) => t.name),
    MAP_THRONE_RULES.name,
  ];
  return names;
}
