// Testes do catálogo do mapa e da evolução — Clash of Izzy.
// Padrão node --test do repo. Roda isolado:
//   node --test tests/map-catalog-evolution.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  MAP_CATALOG_VERSION,
  MAP_BIOMES, MAP_NODE_ARCHETYPES, MAP_NODE_BASE, MAP_TERRITORY_SITES,
  MAP_TERRITORY_LEVELS, MAP_TERRITORY_MAX_LEVEL, MAP_MONSTER_LAIRS,
  MAP_SEASONAL_LAIRS, MAP_CHRISTMAS_WINDOW, MAP_REALMS, MAP_ROUTES,
  MAP_EXPLORATION_TIERS, MAP_EXPLORATION_MAX_TIER, MAP_THRONE_RULES,
  MAP_WORLD_LIMITS, MAP_CATALOG_COUNTS,
  mapBiome, mapBiomeForTerrain, nodeArchetypeFor, seedNodeArchetype,
  territorySite, territoryLevelRules, territoryUpgradeCost,
  validateTerritoryUpgrade, explorationTier, explorationTierForCastleLevel,
  explorationTierCost, explorationTierReward, explorationClaimRequestKey,
  territoryUpgradeRequestKey, validateExplorationClaim, explorationProgressView,
  mapVisibilityForCastleLevel, mapRoute, marchBaseSeconds, throneRulesForRealm,
  mapRealm, monsterLair, seasonalLairsVisibleAt, allMapNames,
} from "../map-catalog.js";

const root = path.dirname(fileURLToPath(new URL("../map-catalog.js", import.meta.url)));
const read = (rel) => readFileSync(path.join(root, rel), "utf8");
const unique = (arr) => new Set(arr).size === arr.length;

// Nomes extraídos dos outros catálogos do repo (heróis, dragões, monstros,
// skins, loja VIP). O teste falha alto se a extração voltar pouca coisa,
// para um regex quebrado não passar em silêncio.
function namesFromOtherCatalogs() {
  const files = [
    "hero-catalog.js", "hero-expansion.js", "dragon-catalog.js",
    "monster-catalog.js", "skin-sets.js", "vip-shop-catalog.js",
  ];
  const names = new Set();
  for (const file of files) {
    const text = read(file);
    for (const m of text.matchAll(/name["']?\s*:\s*"([^"]+)"/gi)) names.add(m[1]);
  }
  return names;
}

test("catálogo tem versão e contagens coerentes", () => {
  assert.equal(typeof MAP_CATALOG_VERSION, "string");
  assert.equal(MAP_CATALOG_COUNTS.biomes, MAP_BIOMES.length);
  assert.equal(MAP_CATALOG_COUNTS.nodeArchetypes, MAP_NODE_ARCHETYPES.length);
  assert.equal(MAP_CATALOG_COUNTS.territorySites, MAP_TERRITORY_SITES.length);
  assert.equal(MAP_CATALOG_COUNTS.monsterLairs, MAP_MONSTER_LAIRS.length);
  assert.equal(MAP_CATALOG_COUNTS.realms, MAP_REALMS.length);
  assert.equal(MAP_CATALOG_COUNTS.routes, MAP_ROUTES.length);
  assert.equal(MAP_CATALOG_COUNTS.explorationTiers, MAP_EXPLORATION_TIERS.length);
  assert.equal(MAP_CATALOG_COUNTS.biomes, 7);
  assert.equal(MAP_CATALOG_COUNTS.nodeArchetypes, 20);
  assert.equal(MAP_CATALOG_COUNTS.resourceNodesSeeded, 100);
  assert.equal(MAP_CATALOG_COUNTS.territorySites, 8);
  assert.equal(MAP_CATALOG_COUNTS.monsterLairs, 12);
  assert.equal(MAP_CATALOG_COUNTS.seasonalLairs, 3);
  assert.equal(MAP_CATALOG_COUNTS.explorationTiers, 5);
});

test("nenhum nome se repete dentro do catálogo do mapa", () => {
  const names = allMapNames();
  assert.equal(names.length, 7 + 20 + 8 + 5 + 12 + 3 + 3 + 5 + 5 + 1);
  assert.equal(unique(names), true, `nomes repetidos: ${names.filter((n, i) => names.indexOf(n) !== i)}`);
});

test("nomes novos não colidem com nenhum outro catálogo do repo", () => {
  const other = namesFromOtherCatalogs();
  assert.ok(other.size >= 100, `extração fraca: só ${other.size} nomes de outros catálogos`);
  const fresh = [
    ...MAP_BIOMES.map((b) => b.name),
    ...MAP_NODE_ARCHETYPES.map((n) => n.name),
    ...MAP_MONSTER_LAIRS.map((l) => l.name),
    ...MAP_SEASONAL_LAIRS.map((l) => l.name),
    ...MAP_EXPLORATION_TIERS.map((t) => t.name),
    ...MAP_ROUTES.map((r) => r.name),
    ...MAP_TERRITORY_LEVELS.map((l) => l.title),
  ];
  const collisions = fresh.filter((n) => other.has(n));
  assert.deepEqual(collisions, []);
});

test("referências a nomes existentes conferem com a fonte", () => {
  // Sítios: iguais aos 8 de WORLD_RESOURCE_SITES (worker.js).
  const worker = read("worker.js");
  const sites = [...worker.matchAll(/^\s*\["[a-z_]+","([^"]+)"/gm)].map((m) => m[1]);
  assert.deepEqual([...MAP_TERRITORY_SITES.map((s) => s.name)].sort(), [...new Set(sites)].sort());
  // Trono: nome canônico é o do Worker (aspas simples no código).
  assert.ok(worker.includes(MAP_THRONE_RULES.name));
  assert.equal(MAP_THRONE_RULES.name, "Trono Imperial do Clash of Izzy");
  // Mapas: nomes iguais aos de realm-progression.js.
  const realms = read("realm-progression.js");
  for (const r of MAP_REALMS) assert.ok(realms.includes(`"${r.name}"`), r.name);
});

test("biomas: 7, terrenos distintos, arte honesta", () => {
  assert.equal(unique(MAP_BIOMES.map((b) => b.key)), true);
  assert.equal(unique(MAP_BIOMES.map((b) => b.terrain)), true);
  assert.equal(mapBiome("rio_ondar")?.name, "Rio Ondar");
  assert.equal(mapBiomeForTerrain("royal")?.key, "coroa_izzy");
  assert.equal(mapBiome("inexistente"), null);
  for (const b of MAP_BIOMES) {
    assert.ok(["real", "em_producao", "procedural"].includes(b.art.status), b.key);
    if (b.art.status === "real") assert.ok(existsSync(path.join(root, b.art.path.replace(/^\//, ""))), b.art.path);
    else assert.equal(b.art.path, null, b.key);
    assert.ok(Number.isInteger(b.color3d));
  }
});

test("nós: 20 arquétipos com os valores reais da migração 0021", () => {
  for (const [type, base] of Object.entries(MAP_NODE_BASE)) {
    for (let level = 1; level <= 5; level++) {
      const a = nodeArchetypeFor(type, level);
      assert.ok(a, `${type} ${level}`);
      assert.equal(a.maxResources, base.baseMax * level);
      assert.equal(a.regenRate, base.baseRegen * level);
      assert.equal(a.initialResources, Math.floor(base.baseMax * level * 0.8));
      assert.equal(a.resource, base.resource);
    }
  }
  assert.equal(nodeArchetypeFor("farm", 0), null);
  assert.equal(nodeArchetypeFor("farm", 6), null);
  assert.equal(nodeArchetypeFor("ouro", 1), null);
  assert.deepEqual(MAP_NODE_ARCHETYPES.map((a) => a.unlockCastleLevel).filter((v, i, arr) => arr.indexOf(v) === i).sort((x, y) => x - y), [1, 3, 6, 10, 15]);
});

test("nós: os 100 seeds node_001..node_100 mapeiam para arquétipos", () => {
  const counts = { mine: 0, forest: 0, farm: 0, quarry: 0 };
  const levels = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (let n = 1; n <= 100; n++) {
    const id = `node_${String(n).padStart(3, "0")}`;
    const a = seedNodeArchetype(id);
    assert.ok(a, id);
    counts[a.nodeType]++;
    levels[a.level]++;
  }
  assert.deepEqual(counts, { mine: 25, forest: 25, farm: 25, quarry: 25 });
  assert.deepEqual(levels, { 1: 20, 2: 20, 3: 20, 4: 20, 5: 20 });
  assert.equal(seedNodeArchetype("node_001").key, "quarry_3");
  assert.equal(seedNodeArchetype("node_001").name, "Canteira de Thalor");
  assert.equal(seedNodeArchetype("node_000"), null);
  assert.equal(seedNodeArchetype("node_101"), null);
  assert.equal(seedNodeArchetype("nó_1"), null);
});

test("territórios: 8 sítios reais, taxa 90, nível 1, dentro do mundo", () => {
  assert.equal(unique(MAP_TERRITORY_SITES.map((s) => s.key)), true);
  assert.equal(unique(MAP_TERRITORY_SITES.map((s) => s.name)), true);
  for (const s of MAP_TERRITORY_SITES) {
    assert.equal(s.rate, 90);
    assert.equal(s.level, 1);
    assert.ok(s.x >= MAP_WORLD_LIMITS.minX && s.x <= MAP_WORLD_LIMITS.maxX);
    assert.ok(s.z >= MAP_WORLD_LIMITS.minZ && s.z <= MAP_WORLD_LIMITS.maxZ);
    assert.ok(mapBiome(s.biome), s.biome);
    assert.equal(s.art.status, "em_producao");
    assert.equal(s.art.path, null);
  }
  assert.equal(territorySite("forest_east")?.name, "Bosque Antigo");
  assert.equal(territorySite("inexistente"), null);
});

test("níveis de território: teto 5, custos crescentes, validação", () => {
  assert.equal(MAP_TERRITORY_MAX_LEVEL, 5);
  assert.deepEqual(MAP_TERRITORY_LEVELS.map((l) => l.level), [1, 2, 3, 4, 5]);
  assert.deepEqual(MAP_TERRITORY_LEVELS.map((l) => l.castleRequired), [1, 5, 10, 15, 20]);
  const multipliers = MAP_TERRITORY_LEVELS.map((l) => l.rateMultiplier);
  assert.deepEqual(multipliers, [...multipliers].sort((a, b) => a - b));
  assert.equal(MAP_TERRITORY_LEVELS[0].upgradeCost, null);
  assert.equal(territoryUpgradeCost(1)?.food, 10000);
  assert.equal(territoryUpgradeCost(5), null);
  assert.equal(territoryLevelRules(0), null);
  assert.equal(territoryLevelRules(6), null);
  const base = { fromLevel: 1, ownerKingdomId: 7, kingdomId: 7, territoryKind: "resource" };
  assert.deepEqual(validateTerritoryUpgrade({ ...base, castleLevel: 5 }).toLevel, 2);
  assert.equal(validateTerritoryUpgrade({ ...base, castleLevel: 4 }).code, "CASTLE_TOO_LOW");
  assert.equal(validateTerritoryUpgrade({ ...base, ownerKingdomId: 8 }).code, "NOT_OWNER");
  assert.equal(validateTerritoryUpgrade({ ...base, territoryKind: "castle" }).code, "TERRITORY_KIND");
  assert.equal(validateTerritoryUpgrade({ ...base, fromLevel: 5 }).code, "TERRITORY_MAX_LEVEL");
  assert.equal(validateTerritoryUpgrade({ ...base, kingdomId: 0 }).code, "KINGDOM_INVALID");
});

test("trono e mapas: constantes reais, um trono por mapa", () => {
  assert.equal(MAP_THRONE_RULES.shieldDays, 35);
  assert.equal(MAP_THRONE_RULES.preparationHours, 24);
  assert.equal(MAP_THRONE_RULES.contestHours, 8);
  assert.equal(MAP_THRONE_RULES.cycleDays, 7);
  assert.equal(MAP_THRONE_RULES.holdMinutes, 150);
  assert.equal(MAP_THRONE_RULES.minimumCastleLevel, 10);
  assert.equal(MAP_THRONE_RULES.minimumSiegeTroops, 200);
  assert.equal(MAP_THRONE_RULES.maximumSiegeTroops, 10000);
  assert.equal(MAP_THRONE_RULES.x, 0);
  assert.equal(MAP_THRONE_RULES.z, 0);
  assert.ok(existsSync(path.join(root, MAP_THRONE_RULES.art.path.replace(/^\//, ""))));
  for (const id of [1, 2, 3]) {
    const t = throneRulesForRealm(id);
    assert.equal(t.realmId, id);
    assert.equal(t.territoryKey, `royal_throne_${id}`);
  }
  assert.equal(throneRulesForRealm(0), null);
  assert.equal(throneRulesForRealm(4), null);
  assert.deepEqual(MAP_REALMS.map((r) => r.unlockAtKingdoms), [0, 700, 1000]);
  assert.equal(mapRealm(2)?.name, "Clash of Izzy • Fronteira");
  assert.equal(mapRealm(9), null);
});

test("covis: 12 com coordenadas, energia e respawn reais", () => {
  assert.equal(MAP_MONSTER_LAIRS.length, 12);
  assert.equal(unique(MAP_MONSTER_LAIRS.map((l) => l.spawnKey)), true);
  assert.equal(unique(MAP_MONSTER_LAIRS.map((l) => l.name)), true);
  assert.equal(MAP_MONSTER_LAIRS.filter((l) => l.stage === "base").length, 6);
  assert.equal(MAP_MONSTER_LAIRS.filter((l) => l.stage === "anciao").length, 6);
  for (const l of MAP_MONSTER_LAIRS) {
    assert.ok(l.x >= MAP_WORLD_LIMITS.minX && l.x <= MAP_WORLD_LIMITS.maxX);
    assert.ok(l.z >= MAP_WORLD_LIMITS.minZ && l.z <= MAP_WORLD_LIMITS.maxZ);
    assert.ok(mapBiome(l.biome), l.biome);
    assert.equal(l.art.status, "em_producao");
    assert.equal(l.art.path, null);
  }
  const wolf = monsterLair("wolf_north");
  assert.equal(wolf.name, "Covil do Lobo das Cinzas");
  assert.deepEqual([wolf.x, wolf.z, wolf.level, wolf.energyCost, wolf.respawnSeconds], [-12, 24, 1, 10, 120]);
  const drakeElder = monsterLair("drake_elder_east");
  assert.deepEqual([drakeElder.x, drakeElder.z, drakeElder.level, drakeElder.energyCost, drakeElder.respawnSeconds], [12, 40, 30, 55, 1440]);
  assert.equal(monsterLair("inexistente"), null);
});

test("covis sazonais: 3, janela de Natal real", () => {
  assert.equal(MAP_SEASONAL_LAIRS.length, 3);
  assert.equal(MAP_CHRISTMAS_WINDOW.start, "2026-12-18T00:00:00-03:00");
  assert.equal(MAP_CHRISTMAS_WINDOW.end, "2027-01-01T23:59:59-03:00");
  assert.equal(seasonalLairsVisibleAt(Date.parse("2026-12-25T12:00:00-03:00"), {CHRISTMAS_EVENT_ENABLED:"true"}), true);
  assert.equal(seasonalLairsVisibleAt(Date.parse("2026-12-25T12:00:00-03:00")), false, "data sozinha não liga o evento");
  assert.equal(seasonalLairsVisibleAt(Date.parse("2026-12-25T12:00:00-03:00"), {CHRISTMAS_EVENT_ENABLED:"false"}), false);
  assert.equal(seasonalLairsVisibleAt(Date.parse("2026-12-17T23:59:59-03:00")), false);
  assert.equal(seasonalLairsVisibleAt(Date.parse("2027-01-02T00:00:00-03:00")), false);
  const rena = MAP_SEASONAL_LAIRS.find((l) => l.monsterKey === "rena_nevasca");
  assert.equal(rena.spawns.length, 3);
  assert.equal(MAP_SEASONAL_LAIRS.find((l) => l.monsterKey === "senhor_nevasca_caca").spawns[0].x, 0);
});

test("rotas: tempos-base reais do servidor, sem fator de distância", () => {
  assert.equal(marchBaseSeconds("scout"), 15);
  assert.equal(marchBaseSeconds("attack"), 120);
  assert.equal(marchBaseSeconds("gather"), 60);
  assert.equal(marchBaseSeconds("hunt"), 60);
  assert.equal(marchBaseSeconds("rally"), 60);
  assert.equal(marchBaseSeconds("inexistente"), null);
  assert.deepEqual(mapRoute("rally").rallyDurationSeconds, { min: 60, max: 900 });
  assert.equal(mapRoute("gather").target, "território de recurso ou nó");
  for (const r of MAP_ROUTES) assert.equal(r.slotCost, 1);
});

test("exploração: degraus destravados pelo castelo (1/5/10/15/20)", () => {
  assert.equal(MAP_EXPLORATION_MAX_TIER, 5);
  const cases = [[1, 1], [4, 1], [5, 2], [9, 2], [10, 3], [14, 3], [15, 4], [19, 4], [20, 5], [30, 5], [99, 5], [0, 1]];
  for (const [castle, tier] of cases) assert.equal(explorationTierForCastleLevel(castle), tier, `castelo ${castle}`);
  assert.equal(explorationTier(0), null);
  assert.equal(explorationTier(6), null);
  // Visibilidade, nó e monstro crescem a cada degrau; Anciãos só no degrau 5.
  const views = [1, 2, 3, 4, 5].map((t) => mapVisibilityForCastleLevel([1, 5, 10, 15, 20][t - 1]));
  assert.deepEqual(views.map((v) => v.visibleRadius), [24, 32, 40, 48, 56]);
  assert.deepEqual(views.map((v) => v.maxNodeLevel), [1, 2, 3, 4, 5]);
  assert.deepEqual(views.map((v) => v.maxMonsterLevel), [3, 5, 8, 12, 18]);
  assert.deepEqual(views.map((v) => v.elderVisible), [false, false, false, false, true]);
});

test("exploração: custos e recompensas com teto, degrau 1 grátis", () => {
  assert.deepEqual(explorationTierCost(1), {});
  assert.deepEqual(explorationTierCost(6), null);
  assert.equal(explorationTierCost(5).gold, 5000);
  assert.equal(explorationTierReward(5).gems, 500);
  const totals = [1, 2, 3, 4, 5].map((t) =>
    Object.values(explorationTierCost(t)).reduce((a, b) => a + b, 0));
  assert.deepEqual(totals, [...totals].sort((a, b) => a - b));
  assert.ok(totals[4] > totals[1] * 10, "degrau 5 custa muito mais que o degrau 2");
  const gems = [1, 2, 3, 4, 5].map((t) => explorationTierReward(t).gems);
  assert.deepEqual(gems, [50, 100, 200, 300, 500]);
});

test("exploração: validação recusa castelo baixo, falta de degrau e repetição", () => {
  assert.equal(validateExplorationClaim({ castleLevel: 1, tier: 1, claimedTiers: [] }).ok, true);
  assert.equal(validateExplorationClaim({ castleLevel: 4, tier: 2, claimedTiers: [1] }).code, "CASTLE_TOO_LOW");
  assert.equal(validateExplorationClaim({ castleLevel: 10, tier: 3, claimedTiers: [1] }).code, "PREVIOUS_TIER_MISSING");
  assert.equal(validateExplorationClaim({ castleLevel: 10, tier: 3, claimedTiers: [1, 2] }).ok, true);
  assert.equal(validateExplorationClaim({ castleLevel: 30, tier: 1, claimedTiers: [1] }).code, "ALREADY_CLAIMED");
  assert.equal(validateExplorationClaim({ castleLevel: 30, tier: 9, claimedTiers: [] }).code, "TIER_INVALID");
  assert.equal(validateExplorationClaim({ castleLevel: 30, tier: 5, claimedTiers: [1, 2, 3, 4] }).ok, true);
});

test("exploração: visão de progresso e idempotência da chave", () => {
  const fresh = explorationProgressView({ castleLevel: 1, claimedTiers: [] });
  assert.equal(fresh.currentTier, 0);
  assert.equal(fresh.unlockedTier, 1);
  assert.equal(fresh.nextTier.name, "Batedor");
  assert.equal(fresh.nextTier.claimable, true);
  assert.equal(fresh.visibleRadius, 24);
  const mid = explorationProgressView({ castleLevel: 10, claimedTiers: [1, 2] });
  assert.equal(mid.currentTier, 2);
  assert.equal(mid.nextTier.name, "Desbravador");
  assert.equal(mid.nextTier.claimable, true);
  assert.equal(mid.maxNodeLevel, 2);
  const done = explorationProgressView({ castleLevel: 30, claimedTiers: [1, 2, 3, 4, 5] });
  assert.equal(done.currentTier, 5);
  assert.equal(done.nextTier, null);
  assert.equal(done.elderVisible, true);
  assert.equal(done.visibleRadius, 56);
  const locked = explorationProgressView({ castleLevel: 4, claimedTiers: [1] });
  assert.equal(locked.nextTier.claimable, false);
  assert.equal(locked.nextTier.blockedReason, "CASTLE_TOO_LOW");
  // A chave de idempotência é determinística e única por reino+degrau.
  assert.equal(explorationClaimRequestKey(7, 3), "map-exploration:7:tier-3");
  assert.equal(explorationClaimRequestKey(7, 3), explorationClaimRequestKey(7, 3));
  assert.notEqual(explorationClaimRequestKey(7, 3), explorationClaimRequestKey(8, 3));
  assert.notEqual(explorationClaimRequestKey(7, 3), explorationClaimRequestKey(7, 4));
  assert.equal(explorationClaimRequestKey(0, 1), null);
  assert.equal(explorationClaimRequestKey(7, 9), null);
  assert.equal(territoryUpgradeRequestKey(7, 42, 2), "map-territory-upgrade:7:42:level-2");
  assert.equal(territoryUpgradeRequestKey(7, 42, 9), null);
});

test("arte honesta: nada marcado como real sem arquivo no disco", () => {
  const arts = [
    ...MAP_BIOMES.map((b) => b.art),
    ...MAP_NODE_ARCHETYPES.map((n) => n.art),
    ...MAP_TERRITORY_SITES.map((s) => s.art),
    ...MAP_MONSTER_LAIRS.map((l) => l.art),
    ...MAP_SEASONAL_LAIRS.map((l) => l.art),
    MAP_THRONE_RULES.art,
  ];
  // Só o Trono tem arte real — e o bioma da Coroa referencia o mesmo arquivo.
  assert.equal(arts.filter((a) => a.status === "real").length, 2);
  assert.deepEqual([...new Set(arts.filter((a) => a.status === "real").map((a) => a.path))], ["/assets/art/izzy-throne.webp"]);
  for (const a of arts) {
    if (a.status === "real") assert.ok(existsSync(path.join(root, a.path.replace(/^\//, ""))), a.path);
    if (a.status === "em_producao") assert.equal(a.path, null);
  }
});

test("módulo não menciona assistentes de terceiros", () => {
  const source = read("map-catalog.js");
  // Padrões montados por concatenação para a palavra proibida não aparecer
  // nem neste teste.
  assert.doesNotMatch(source, new RegExp("chat" + "gpt", "i"));
  assert.doesNotMatch(source, new RegExp("Mu" + "se", "i"));
});
