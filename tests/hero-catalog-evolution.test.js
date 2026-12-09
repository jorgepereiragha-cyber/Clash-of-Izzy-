import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  HERO_TEMPLATES, HERO_RARITY, HERO_STAR_COST, HERO_SUMMON_RARITY_ODDS,
  heroView, getHeroSummonOdds, getStandardHeroSummonPool, resolveHeroPortrait, getHeroEvolution,
  heroEvolutionMultiplier,
} from "../hero-catalog.js";
import { HERO_DESIGN_REGISTRY, getDesignHero } from "../hero-catalog-design.js";

const entries = Object.entries(HERO_TEMPLATES);
const playable = entries.filter(([, h]) => h.status !== "design");
const design = entries.filter(([, h]) => h.status === "design");

test("catálogo completo: 77 templates, 65 invocáveis, 12 deuses em desenho", () => {
  assert.equal(entries.length, 77);
  assert.equal(playable.length, 65);
  assert.equal(design.length, 12);
  assert.deepEqual(
    Object.fromEntries(Object.entries(Object.groupBy(Object.values(HERO_TEMPLATES), (h) => h.rarity)).map(([k, v]) => [k, v.length])),
    { white: 18, blue: 19, purple: 22, gold: 18 },
  );
  // Taxas de invocação intactas (55/30/13/2) e contadas só sobre o pool real
  // (65 invocáveis: 1 azul e 4 roxos e 7 dourados são deuses em desenho).
  assert.deepEqual(getHeroSummonOdds().map((o) => [o.rarity, o.chancePercent, o.heroCount]), [
    ["white", 55, 18], ["blue", 30, 18], ["purple", 13, 18], ["gold", 2, 11],
  ]);
  assert.equal(HERO_SUMMON_RARITY_ODDS.white + HERO_SUMMON_RARITY_ODDS.blue + HERO_SUMMON_RARITY_ODDS.purple + HERO_SUMMON_RARITY_ODDS.gold, 100);
});

test("convocação e probabilidades usam o mesmo pool, sem deuses em proposta ou Valhalla", () => {
  const seasonal = ["odin_awakened", "thor_ragnarok", "freya_vanir", "loki_chaos", "valhalla_king"];
  const planned = new Set([...design.map(([key]) => key), ...seasonal, ...Object.keys(HERO_DESIGN_REGISTRY)]);
  const seen = new Set();
  for (const { rarity, heroCount } of getHeroSummonOdds()) {
    const keys = getStandardHeroSummonPool(rarity);
    assert.deepEqual(keys, playable.filter(([, hero]) => hero.rarity === rarity).map(([key]) => key));
    assert.equal(keys.length, heroCount);
    assert.ok(Object.isFrozen(keys));
    for (const key of keys) {
      assert.ok(!planned.has(key) && !seen.has(key), key);
      seen.add(key);
    }
  }
  assert.equal(seen.size, 65);
  assert.deepEqual(getStandardHeroSummonPool("unknown"), []);
});

test("nenhum nome, título, habilidade ou vetor de atributos se repete", () => {
  for (const field of ["name", "title", "skill"]) {
    const values = entries.map(([, h]) => h[field]);
    assert.equal(new Set(values).size, values.length, field + " repetido");
  }
  const statVectors = new Set(entries.map(([, h]) => JSON.stringify(h.stats)));
  assert.equal(statVectors.size, entries.length, "vetor de atributos repetido");
  // Habilidades dos 4 mais fortes mantêm as âncoras documentadas.
  assert.equal(HERO_TEMPLATES.eldoria_gold_41.skillPower, 6.6);
  assert.equal(HERO_TEMPLATES.eldoria_gold_47.skillPower, 6.6);
  assert.equal(HERO_TEMPLATES.eldoria_gold_39.skillPower, 6.36);
  assert.equal(HERO_TEMPLATES.eldoria_gold_45.skillPower, 6.36);
  assert.equal(HERO_TEMPLATES.eldoria_gold_40.skillPower, 6.48);
  assert.equal(HERO_TEMPLATES.eldoria_gold_46.skillPower, 6.48);
  // Nenhuma descrição de habilidade usa mais o molde genérico.
  for (const [key, h] of entries) {
    assert.ok(!/^Comando de /.test(h.skillDesc || ""), key + " ainda com descrição genérica");
  }
  const descs = new Set(entries.map(([, h]) => h.skillDesc));
  assert.equal(descs.size, entries.length, "descrição de habilidade repetida");
});

test("evolução: cada herói cresce no seu ritmo, com marco próprio", () => {
  const growth = new Set(), star = new Set(), milestones = new Set(), effects = new Set();
  for (const [key] of entries) {
    const evo = getHeroEvolution(key);
    assert.ok(evo, key + " sem evolução");
    growth.add(JSON.stringify(evo.growth));
    star.add(JSON.stringify(evo.star));
    milestones.add(evo.milestone.name);
    effects.add(evo.milestone.effect);
    assert.ok(evo.milestone.stars >= 1 && evo.milestone.stars <= HERO_RARITY[HERO_TEMPLATES[key].rarity].maxStars);
    for (const stat of ["hp", "attack", "defense", "speed"]) {
      assert.ok(evo.growth[stat] > 0 && evo.growth[stat] < 0.05, key + " growth fora do teto");
      assert.ok(evo.star[stat] > 0 && evo.star[stat] < 0.2, key + " star fora do teto");
    }
  }
  assert.equal(growth.size, 77, "vetor de crescimento repetido");
  assert.equal(star.size, 77, "bônus de estrela repetido");
  assert.equal(milestones.size, 77, "marco repetido");
  assert.equal(effects.size, 77, "efeito de marco repetido");
  // Em nível 1 e 1 estrela os atributos-base não mudam; no máximo, o teto 5x vale.
  for (const [key, template] of entries) {
    const base = heroView({ hero_key: key, rarity: template.rarity, level: 1, stars: 1 });
    assert.deepEqual(base.stats, template.stats, key + " mudou atributos-base");
    const maxed = heroView({ hero_key: key, rarity: template.rarity, level: HERO_RARITY[template.rarity].maxLevel, stars: HERO_RARITY[template.rarity].maxStars });
    for (const stat of ["hp", "attack", "defense", "speed"]) {
      assert.ok(maxed.stats[stat] <= template.stats[stat] * 5, key + " passou do teto 5x");
      assert.ok(maxed.stats[stat] >= template.stats[stat], key + " não evoluiu");
    }
    assert.equal(maxed.evolution.milestone_unlocked, true, key + " sem marco no máximo");
  }
  // O multiplicador é por atributo e por herói, não um número único.
  const a = heroEvolutionMultiplier("eldoria_gold_41", 50, 5);
  const b = heroEvolutionMultiplier("eldoria_gold_47", 50, 5);
  assert.notDeepEqual(a, b);
  assert.notEqual(a.hp, a.attack);
  // Herói sem template não quebra e mantém os atributos-base.
  assert.deepEqual(heroEvolutionMultiplier("desconhecido", 10, 3), { hp: 1, attack: 1, defense: 1, speed: 1 });
});

test("evolução por estrelas: custos e fragmentos intactos", () => {
  assert.deepEqual(HERO_STAR_COST, { 2: 10, 3: 20, 4: 40, 5: 80, 6: 150, 7: 300, 8: 600 });
  assert.deepEqual(
    [HERO_RARITY.white.fragments, HERO_RARITY.blue.fragments, HERO_RARITY.purple.fragments, HERO_RARITY.gold.fragments],
    [5, 15, 40, 65],
  );
  const kael = heroView({ hero_key: "kael_sunwarden", rarity: "blue", stars: 1, fragments: 100 });
  assert.equal(kael.can_evolve, true);
  assert.equal(kael.fragments_to_next, 10);
  const maxed = heroView({ hero_key: "kael_sunwarden", rarity: "blue", stars: 6, fragments: 1000 });
  assert.equal(maxed.can_evolve, false);
  assert.equal(maxed.fragments_to_next, null);
});

test("retratos: os 4 mais fortes ligados, Iskaria e Orarya em produção", async () => {
  const painted = [
    ["eldoria_gold_39", "izzy-vhaldrin.webp"],
    ["eldoria_gold_41", "izzy-tyren.webp"],
    ["eldoria_gold_45", "izzy-fenrion.webp"],
    ["eldoria_gold_47", "izzy-saryndra.webp"],
  ];
  for (const [key, file] of painted) {
    const card = heroView({ hero_key: key, rarity: "gold", level: 1, stars: 1 });
    assert.equal(card.portrait_webp, "/assets/art/heroes/" + file, key);
    assert.equal(card.portrait_status, "pintado", key);
    const bytes = await readFile(new URL(".." + card.portrait_webp, import.meta.url));
    assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
  }
  for (const key of ["eldoria_gold_40", "eldoria_gold_46"]) {
    const card = heroView({ hero_key: key, rarity: "gold", level: 1, stars: 1 });
    assert.equal(card.portrait_webp, null, key + " não pode fingir retrato");
    assert.equal(card.portrait_status, "em_producao", key);
  }
  // O resolvedor unifica `art` (deuses) e `portrait_webp` (base).
  assert.equal(resolveHeroPortrait(HERO_TEMPLATES.anubis_duat).webp, "/assets/art/heroes/izzy-anubis.webp");
  assert.equal(resolveHeroPortrait(HERO_TEMPLATES.rei_artur).webp, "/assets/art/heroes/izzy-arthelion-aurendal.webp");
  assert.equal(resolveHeroPortrait(HERO_TEMPLATES.kael_sunwarden).webp, null);
  assert.equal(resolveHeroPortrait(HERO_TEMPLATES.kael_sunwarden).status, "em_producao");
  assert.equal(resolveHeroPortrait(null).webp, null);
  // Contagem de retratos pintados no catálogo: 15 art + 8 portrait_webp.
  const withArt = entries.filter(([, h]) => h.art || h.portrait_webp);
  assert.equal(withArt.length, 23);
  assert.equal(withArt.filter(([, h]) => h.status !== "design").length, 11);
});

test("Lúmina está catalogada em desenho, fora do catálogo jogável", () => {
  assert.equal(HERO_TEMPLATES.lumina_guardia_aurora, undefined);
  const lumina = getDesignHero("lumina_guardia_aurora");
  assert.ok(lumina);
  assert.equal(lumina.name, "Lúmina");
  assert.equal(lumina.status, "design");
  assert.equal(lumina.rarity, "gold");
  assert.equal(lumina.skillPower, 5.2);
  assert.equal(lumina.portrait_status, "em_producao");
  assert.equal(lumina.portrait_webp, null);
  assert.equal(Object.keys(HERO_DESIGN_REGISTRY).length, 1);
  assert.equal(getDesignHero("inexistente"), null);
});

test("pity com teto 12% não foi tocado", async () => {
  const source = await readFile(new URL("../worker.js", import.meta.url), "utf8");
  assert.ok(source.includes("HERO_PITY_GOLD_CAP_PERCENT=12") || source.includes("HERO_PITY_GOLD_CAP_PERCENT = 12"));
});
