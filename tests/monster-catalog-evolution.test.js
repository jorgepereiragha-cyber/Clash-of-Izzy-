import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import {
  MONSTER_LADDER, MONSTER_ENERGY_MAX, MONSTER_ENERGY_RECOVERY_SECONDS,
  MONSTER_ELDER_DAILY_CAP, MONSTER_APEX_ID, MONSTER_APEX_LEVEL,
  MONSTER_TYPES, MONSTER_ENTRIES, MONSTER_BY_ID, MONSTER_BY_LEVEL,
  MONSTER_ART_IN_PRODUCTION, MONSTER_ART_PLAN,
  monsterType, monsterEntry, monsterEntriesAtLevel, monsterEvolution,
  monsterApex, isElderLevel, isElderEntry, isApexEntry,
  monsterHpAtLevel, monsterRewardsAtLevel, monsterArtForEntry,
  monsterStageAtLevel, monsterRewardsForLevel,
  elderKillsRemaining, elderHuntAllowed, elderLadderTotals,
  apexReferenceDamage, apexBeatableByReferenceArmy, validateMonsterCatalog,
} from "../monster-catalog.js";
import { HUNT_LEVELS, HUNT_RULES } from "../monster-hunt-policy.js";
import { monsterModelKeys } from "../scripts/world-monster-models.js";
import { DRAGON_CATALOG } from "../dragon-catalog.js";

const read = (rel) => readFile(new URL(rel, import.meta.url), "utf8");

// As 12 canônicas com retrato pintado próprio por espécie (base + Ancião),
// nenhuma reaproveitando arte de outra criatura.
const EIGHT_LINKED_ART = Object.freeze([
  "/assets/art/monsters/izzy-lobo-cinzas-retrato.webp",
  "/assets/art/monsters/izzy-lobo-cinzas-anciao.webp",
  "/assets/art/monsters/izzy-monstro-javali-ferro.webp",
  "/assets/art/monsters/izzy-monstro-javali-ferro-anciao.webp",
  "/assets/art/monsters/izzy-monstro-urso-geada.webp",
  "/assets/art/monsters/izzy-monstro-urso-geada-anciao.webp",
  "/assets/art/monsters/izzy-monstro-serpe-pantano.webp",
  "/assets/art/monsters/izzy-monstro-serpe-pantano-ancia.webp",
  "/assets/art/monsters/izzy-monstro-guardiao-pedra.webp",
  "/assets/art/monsters/izzy-monstro-guardiao-pedra-anciao.webp",
  "/assets/art/monsters/izzy-monstro-draco-brasas.webp",
  "/assets/art/monsters/izzy-monstro-draco-brasas-anciao.webp",
]);

test("catálogo tem 72 entradas: 6 tipos x 12 níveis da escada, sem nome repetido", () => {
  assert.equal(MONSTER_ENTRIES.length, 72);
  assert.equal(MONSTER_TYPES.length, 6);
  for (const type of MONSTER_TYPES) assert.equal(type.stages.length, 12);
  assert.deepEqual(MONSTER_LADDER, [1, 3, 5, 8, 12, 18, 20, 22, 24, 26, 28, 30]);
  assert.deepEqual(HUNT_LEVELS, MONSTER_LADDER);
  const names = MONSTER_ENTRIES.map((e) => e.name);
  assert.equal(new Set(names).size, 72, "nome repetido no catálogo de monstros");
  const ids = MONSTER_ENTRIES.map((e) => e.id);
  assert.equal(new Set(ids).size, 72);
  const hps = MONSTER_ENTRIES.map((e) => e.hp);
  assert.equal(new Set(hps).size, 72, "HP repetido no catálogo de monstros");
  const plannedArts = MONSTER_ENTRIES.filter((e) => e.artStatus === "planejada").map((e) => e.art);
  assert.equal(new Set(plannedArts).size, plannedArts.length, "caminho de arte planejada repetido");
  // Uma entrada canônica por nível (a diagonal semeada no D1) e 6 por nível.
  for (const level of MONSTER_LADDER) {
    assert.equal(monsterEntriesAtLevel(level).length, 6);
    assert.equal(monsterEntriesAtLevel(level).filter((e) => e.canonical).length, 1);
    assert.equal(MONSTER_BY_LEVEL[level].length, 6);
  }
  assert.equal(MONSTER_ENTRIES.filter((e) => e.canonical).length, 12);
  assert.equal(MONSTER_ENTRIES.filter((e) => !e.canonical).length, 60);
  assert.deepEqual(validateMonsterCatalog(), []);
});

test("nenhum nome de monstro se repete em nenhum outro catálogo", async () => {
  const other = new Set();
  // hero-catalog.js importa hero-expansion.js, que tem erro de sintaxe
  // neste head (linha 1133, vírgula dupla) e não pode ser importado: os
  // nomes de heróis são extraídos por texto dos dois arquivos.
  for (const file of ["../hero-catalog.js", "../hero-expansion.js"]) {
    const text = await read(file);
    for (const m of text.matchAll(/name:\s*"([^"]+)"/g)) other.add(m[1]);
  }
  for (const dragon of DRAGON_CATALOG) other.add(dragon.name);
  // Skins de panteão/castelo (skin-sets.js) e monstros natalinos (0058).
  const skins = await read("../skin-sets.js");
  for (const m of skins.matchAll(/name:\s*"([^"]+)"/g)) other.add(m[1]);
  const xmas = await read("../migrations/0058_christmas_event.sql");
  for (const m of xmas.matchAll(/'((?:Rena|Urso|Senhor)[^']+)'/g)) other.add(m[1]);
  assert.ok(other.has("Rena da Nevasca") && other.has("Urso da Aurora") && other.has("Senhor da Nevasca"));
  const collisions = MONSTER_ENTRIES.map((e) => e.name).filter((n) => other.has(n));
  assert.deepEqual(collisions, [], "nome de monstro repetido em outro catálogo: " + collisions.join(", "));
  // Os natalinos são variantes de evento, não entram nos 72.
  for (const name of ["Rena da Nevasca", "Urso da Aurora", "Senhor da Nevasca"])
    assert.ok(!MONSTER_ENTRIES.some((e) => e.name === name));
});

test("escada completa 1–30: HP crescente por tipo, ATQ/DEF na regra, estágios Anciãos", () => {
  for (const type of MONSTER_TYPES) {
    const stages = monsterEvolution(type.key);
    assert.equal(stages.length, 12);
    for (let i = 1; i < stages.length; i++)
      assert.ok(stages[i].hp > stages[i - 1].hp, type.key + " HP não crescente no nível " + stages[i].level);
    for (const stage of stages) {
      assert.equal(stage.attack, Math.round(stage.hp / 20), stage.id + " ATQ fora de HP/20");
      assert.equal(stage.defense, Math.round(stage.hp / 40), stage.id + " DEF fora de HP/40");
      assert.equal(stage.stage, stage.level >= 20 ? "anciao" : "base");
      assert.equal(isElderEntry(stage), stage.level >= 20);
      assert.equal(stage.status, stage.canonical && stage.level < 20 ? "real" : "proposta");
    }
    assert.ok(monsterModelKeys.includes(type.model3d), type.key + " sem modelo 3D em world-monster-models.js");
  }
  assert.equal(isElderLevel(18), false);
  assert.equal(isElderLevel(20), true);
  assert.equal(isElderLevel(30), true);
  assert.equal(isElderLevel(2), false);
  assert.equal(monsterHpAtLevel("ash_wolf", 1), 240);
  assert.equal(monsterHpAtLevel("ember_drake", 18), 18000);
  assert.equal(monsterHpAtLevel("ash_wolf", 2), null);
  assert.equal(monsterEntry("ash_wolf", 30).name, "Lobo Ancião do Fim das Cinzas");
  assert.equal(monsterType("stone_golem").elderName, "Guardião Ancião de Pedra");
});

test("Ápice Draco Ancião nv 30 tem 360.000 HP, é o maior do catálogo e é vencível", () => {
  const apex = monsterApex();
  assert.equal(apex.id, MONSTER_APEX_ID);
  assert.equal(apex.level, MONSTER_APEX_LEVEL);
  assert.equal(apex.name, "Draco Ancião das Brasas");
  assert.equal(apex.hp, 360000);
  assert.equal(apex.attack, 18000);
  assert.equal(apex.defense, 9000);
  assert.equal(apex.energyCost, 55);
  assert.equal(Math.max(...MONSTER_ENTRIES.map((e) => e.hp)), 360000);
  assert.equal(isApexEntry(apex), true);
  assert.equal(isApexEntry(monsterEntry("ash_wolf", 30)), false);
  // Exército final de referência: 3.250 cavaleiros (poder 14, dano x4) com
  // +100% de bônus dão 364.000 de dano contra 360.000 HP.
  assert.equal(apexReferenceDamage(), 364000);
  assert.equal(apexReferenceDamage({ knights: 3250, knightPower: 14, bonusPercent: 100 }), 364000);
  assert.equal(apexReferenceDamage({ knights: 3250, knightPower: 14, bonusPercent: 0 }), 182000);
  assert.equal(apexBeatableByReferenceArmy(), true);
});

test("recompensas por nível: canônicas iguais à política do servidor, teto diário", () => {
  assert.equal(MONSTER_ENERGY_MAX, 120);
  assert.equal(MONSTER_ENERGY_RECOVERY_SECONDS, 300);
  assert.equal(MONSTER_ELDER_DAILY_CAP, 3);
  for (const level of MONSTER_LADDER) {
    const rules = HUNT_RULES[level];
    const { stage } = monsterStageAtLevel(level);
    assert.equal(stage.energyCost, rules.energy, "energia divergente no nível " + level);
    assert.equal(stage.respawnSeconds, rules.respawnSeconds, "renascimento divergente no nível " + level);
    assert.deepEqual(
      { food: stage.rewards.food, wood: stage.rewards.wood, stone: stage.rewards.stone, gems: stage.rewards.gems, heroFragments: stage.rewards.heroFragments, monsterEssence: stage.rewards.monsterEssence },
      { food: rules.rewardFood, wood: rules.rewardWood, stone: rules.rewardStone, gems: rules.rewardGems, heroFragments: rules.rewardFragments, monsterEssence: rules.rewardEssence },
      "recompensa canônica divergente da política no nível " + level,
    );
    assert.deepEqual(monsterRewardsForLevel(level), stage.rewards);
    assert.deepEqual(monsterRewardsAtLevel(stage.typeKey, level), stage.rewards);
  }
  // Estágios base (nv 1–18) pagam só comida e madeira; Anciãos pagam o resto.
  for (const e of MONSTER_ENTRIES) {
    if (e.level < 20) {
      assert.equal(e.rewards.stone, 0, e.id);
      assert.equal(e.rewards.gems, 0, e.id);
      assert.equal(e.rewards.heroFragments, 0, e.id);
      assert.equal(e.rewards.monsterEssence, 0, e.id);
    } else {
      assert.ok(e.rewards.gems > 0 && e.rewards.monsterEssence > 0, e.id);
    }
  }
  // Os 6 Anciãos canônicos somam 545 gemas — abaixo do 1º do Anjo da Morte.
  assert.deepEqual(elderLadderTotals(), { gems: 545, food: 131300, wood: 87700, stone: 66500, heroFragments: 180, monsterEssence: 21, energy: 266 });
  // Teto anti-fazenda: 3 abates Anciãos por reino e por dia.
  assert.equal(elderKillsRemaining(0), 3);
  assert.equal(elderKillsRemaining(2), 1);
  assert.equal(elderKillsRemaining(3), 0);
  assert.equal(elderKillsRemaining(4), 0);
  assert.equal(elderKillsRemaining(-1), null);
  assert.equal(elderHuntAllowed(2), true);
  assert.equal(elderHuntAllowed(3), false);
});

test("12 canônicas com retrato próprio por espécie — disponivel, nenhuma em_producao", async () => {
  assert.deepEqual([...MONSTER_ART_IN_PRODUCTION], []);
  assert.equal(MONSTER_ENTRIES.filter((e) => e.artStatus === "em_producao").length, 0);
  const available = MONSTER_ENTRIES.filter((e) => e.artStatus === "disponivel");
  assert.equal(available.length, 12);
  assert.equal(new Set(available.map((e) => e.art)).size, 12, "arte canônica duplicada");
  assert.deepEqual(available.map((e) => e.art).sort(), [...EIGHT_LINKED_ART].sort());
  assert.deepEqual(
    (await readdir(new URL("../assets/art/monsters/", import.meta.url))).sort(),
    [
      "README.md",
      "ash-wolf.webp",
      "izzy-fera-juizo-chefe.webp",
      "izzy-lobo-cinzas-anciao.webp",
      "izzy-lobo-cinzas-retrato.webp",
      "izzy-monstro-draco-brasas-anciao.webp",
      "izzy-monstro-draco-brasas.webp",
      "izzy-monstro-esqueleto-guerreiro.webp",
      "izzy-monstro-goblin-saqueador.webp",
      "izzy-monstro-golem-magma.webp",
      "izzy-monstro-grifo-real.webp",
      "izzy-monstro-guardiao-pedra-anciao.webp",
      "izzy-monstro-guardiao-pedra.webp",
      "izzy-monstro-hidra-veneno.webp",
      "izzy-monstro-javali-ferro-anciao.webp",
      "izzy-monstro-javali-ferro.webp",
      "izzy-monstro-lobo-atroz.webp",
      "izzy-monstro-serpe-pantano-ancia.webp",
      "izzy-monstro-serpe-pantano.webp",
      "izzy-monstro-troll-montanha.webp",
      "izzy-monstro-urso-geada-anciao.webp",
      "izzy-monstro-urso-geada.webp",
      "izzy-pantera-alebrije-chefe.webp",
    ],
  );
  for (const art of new Set(EIGHT_LINKED_ART))
    assert.equal(existsSync(new URL(".." + art, import.meta.url)), true, art + " deveria existir");
  const planned = MONSTER_ENTRIES.filter((e) => e.artStatus === "planejada");
  assert.equal(planned.length, 60);
  for (const e of MONSTER_ENTRIES)
    assert.deepEqual(monsterArtForEntry(e), { path: e.art, status: e.artStatus });
  assert.equal(MONSTER_ART_PLAN.plannedCount, 60);
  assert.equal(MONSTER_ART_PLAN.plannedSheets, 15);
  assert.deepEqual(MONSTER_ART_PLAN.priority, []);
  assert.equal(MONSTER_ART_PLAN.inProduction.length, 0);
  assert.equal(MONSTER_ART_PLAN.linkedAvailable.length, 12);
});

test("entradas canônicas são idênticas às sementes das migrações 0048 e 0059", async () => {
  const seeds = new Map();
  for (const file of ["../migrations/0048_world_monsters.sql", "../migrations/0059_monster_levels_30.sql"]) {
    const sql = await read(file);
    for (const m of sql.matchAll(/VALUES\((\d),'([^']+)','([^']+)','([^']+)',(\d+),(-?\d+),(-?\d+),(\d+),(\d+)\)/g)) {
      const [, region, spawnKey, monsterKey, name, level, x, z, maxHp] = m;
      seeds.set(region + ":" + spawnKey, { monsterKey, name, level: Number(level), x: Number(x), z: Number(z), maxHp: Number(maxHp) });
    }
  }
  assert.equal(seeds.size, 36, "36 spawns semeados (12 por região x 3 regiões)");
  assert.equal([...seeds.values()].filter((s) => s.level >= 20).length, 18);
  for (const entry of MONSTER_ENTRIES.filter((e) => e.canonical)) {
    assert.ok(entry.spawn, entry.id + " canônico sem spawn");
    for (const region of [1, 2, 3]) {
      const seed = seeds.get(region + ":" + entry.spawn.spawnKey);
      assert.ok(seed, entry.id + " sem semente na região " + region);
      assert.equal(seed.name, entry.name);
      assert.equal(seed.level, entry.level);
      assert.equal(seed.maxHp, entry.hp);
      assert.equal(seed.x, entry.spawn.x);
      assert.equal(seed.z, entry.spawn.z);
      assert.equal(seed.monsterKey, entry.typeKey);
    }
  }
  // Entradas de evolução não têm spawn no D1: são desenho, não semente.
  for (const entry of MONSTER_ENTRIES.filter((e) => !e.canonical)) assert.equal(entry.spawn, null);
});

test("compatibilidade: exports antigos continuam com a mesma semântica canônica", () => {
  assert.deepEqual(
    MONSTER_LADDER.map((level) => monsterStageAtLevel(level).stage.name),
    ["Lobo das Cinzas", "Javali de Ferro", "Urso da Geada", "Serpe do Pântano", "Guardião de Pedra", "Draco das Brasas", "Lobo Ancião das Cinzas", "Javali Ancião de Ferro", "Urso Ancião da Geada", "Serpe Anciã do Pântano", "Guardião Ancião de Pedra", "Draco Ancião das Brasas"],
  );
  assert.equal(monsterStageAtLevel(2), null);
  assert.equal(monsterRewardsForLevel(2), null);
  assert.equal(monsterType("nao_existe"), null);
  assert.equal(MONSTER_BY_ID["ember_drake_lv30"].hp, 360000);
  assert.equal(monsterEntry("frost_bear", 5).hp, 1500);
});
