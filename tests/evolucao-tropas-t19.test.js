import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  TROOP_TYPES as UI_TYPES,
  TIER_EPITHETS as UI_EPITHETS,
  TIER_UNLOCKS as UI_UNLOCKS,
  tierBonusPercent as uiBonus,
  evolveCost as uiCost,
  evolveDurationSeconds as uiDuration,
  stacksFromState,
  evolutionView,
} from "../scripts/troop-evolution.js";
import {
  TROOP_TYPES,
  TIER_EPITHETS,
  TIER_UNLOCKS,
  tierBonusPercent,
  evolveCost,
  evolveDurationSeconds,
  canEvolve,
} from "../troop-catalog.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("espelho da UI não diverge do catálogo do servidor", () => {
  assert.deepEqual(Object.keys(UI_TYPES), Object.keys(TROOP_TYPES));
  for (const [key, def] of Object.entries(TROOP_TYPES)) {
    const ui = UI_TYPES[key];
    assert.equal(ui.label, def.label, key);
    assert.equal(ui.branch, def.branch, key);
    assert.equal(ui.power, def.power, key);
    assert.equal(ui.hp, def.hp, key);
    assert.deepEqual({ ...ui.cost }, { ...def.cost }, key);
    assert.equal(ui.trainingSeconds, def.trainingSeconds, key);
    assert.equal(ui.facility, def.facility, key);
    assert.equal(ui.facilityLabel, def.facilityLabel, key);
    for (let tier = 1; tier <= 19; tier++) {
      assert.deepEqual(uiBonus(tier, def.branch), tierBonusPercent(tier, def.branch), key + " T" + tier);
    }
    for (let from = 1; from <= 18; from++) {
      assert.deepEqual(uiCost(key, from, 7), evolveCost(key, from, 7), key + " custo T" + from);
      assert.equal(uiDuration(key, 7, from, 5), evolveDurationSeconds(key, 7, from, 5), key + " duração T" + from);
    }
  }
  assert.deepEqual([...UI_EPITHETS], [...TIER_EPITHETS]);
  assert.deepEqual(
    UI_UNLOCKS.map((u) => ({ ...u, research: u.research ? { ...u.research, also: u.research.also ? { ...u.research.also } : undefined } : null })),
    TIER_UNLOCKS.map((u) => ({ ...u, research: u.research ? { ...u.research, also: u.research.also ? { ...u.research.also } : undefined } : null })),
  );
});

const baseState = (overrides = {}) => ({
  kingdom: { food: 100000, wood: 100000, iron: 100000, castle_level: 30, prestige: 7 },
  buildings: [
    { building_type: "castle", level: 30 },
    { building_type: "barracks", level: 19 },
    { building_type: "stable", level: 19 },
    { building_type: "academy", level: 10 },
  ],
  research: [
    { research_key: "military", level: 10 },
    { research_key: "defense", level: 10 },
  ],
  queues: [],
  troops: [{ unit_type: "knight", tier: 9, quantity: 50, wounded: 3 }],
  ...overrides,
});

test("pilhas por tipo/tier e visão T9→T10 com poder, % e custo reais", () => {
  const stacks = stacksFromState(baseState());
  assert.deepEqual(stacks, [{ unitType: "knight", tier: 9, quantity: 50, wounded: 3 }]);
  const view = evolutionView(baseState(), stacks[0], 10);
  assert.equal(view.fromName, "Cavaleiro Invicto");
  assert.equal(view.toName, "Cavaleiro Soberano");
  assert.equal(view.powerFrom, 14 * 9);
  assert.equal(view.powerTo, 14 * 10);
  assert.equal(view.hpTo, 240 * 10);
  assert.deepEqual(view.bonusTo, tierBonusPercent(10, "cavalaria"));
  assert.deepEqual(view.cost, evolveCost("knight", 9, 10));
  assert.equal(view.canEvolve, true);
  // Servidor concorda com a mesma ordem.
  const check = canEvolve(
    { castleLevel: 30, prestige: 7, academyLevel: 10, researchMilitary: 10, researchDefense: 10, facilityLevel: 19, ownedAtTier: 50, t11t19Homologated: false },
    "knight", 9, 10,
  );
  assert.equal(check.ok, true);
  assert.deepEqual(check.cost, view.cost);
});

test("T11+ travado sem homologação, liberado só com o sinal do servidor", () => {
  const stack = { unitType: "knight", tier: 10, quantity: 50, wounded: 0 };
  const locked = evolutionView(baseState(), stack, 10);
  assert.equal(locked.lockedT1119, true);
  assert.equal(locked.canEvolve, false);
  assert.ok(locked.requirements.some((req) => req.key === "homologacao" && !req.met));

  const open = evolutionView(baseState({ troopEvolutionT1119Enabled: true }), stack, 10);
  assert.equal(open.lockedT1119, false);
  assert.equal(open.canEvolve, true);

  const t19 = evolutionView(baseState({ troopEvolutionT1119Enabled: true }),
    { unitType: "knight", tier: 19, quantity: 5, wounded: 0 }, 1);
  assert.equal(t19.maxed, true);
  assert.equal(t19.canEvolve, false);
  assert.equal(t19.powerFrom, 14 * 19);
});

test("requisitos faltando bloqueiam: castelo, edifício, recursos e fila", () => {
  const poor = baseState({
    kingdom: { food: 0, wood: 0, iron: 0, castle_level: 1, prestige: 0 },
    buildings: [{ building_type: "castle", level: 1 }, { building_type: "barracks", level: 1 }],
    research: [],
    queues: [
      { queue_type: "training", status: "running" },
      { queue_type: "training", status: "running" },
    ],
    troops: [{ unit_type: "militia", tier: 1, quantity: 20, wounded: 0 }],
  });
  const view = evolutionView(poor, stacksFromState(poor)[0], 10);
  assert.equal(view.canEvolve, false);
  const missing = view.requirements.filter((req) => !req.met).map((req) => req.key);
  assert.ok(missing.includes("castelo"));
  assert.ok(missing.includes("edificio"));
  assert.ok(missing.includes("recursos"));
  assert.ok(missing.includes("fila"));
});

test("ligação no reino: painel, rota existente, nome oficial, sem emoji, cache", async () => {
  const [kingdom, worker, sw, script] = await Promise.all([
    read("kingdom.html"), read("worker.js"), read("sw.js"), read("scripts/troop-evolution.js"),
  ]);
  assert.ok(kingdom.includes("Evolução de tropas T1–T19 · Clash of Izzy Oficial"));
  assert.ok(kingdom.includes('id="troopEvolution"'));
  assert.ok(kingdom.includes("/scripts/troop-evolution.js"));
  assert.ok(kingdom.includes("/styles/troop-evolution.css"));
  assert.ok(kingdom.includes("window.__coiSubmitQueue=submitQueue"));
  assert.ok(script.includes('"troop_evolve"'));
  assert.ok(script.includes("aguardando homologação"));
  assert.ok(script.includes("Nenhum pacote pago concede T19"));
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(script), "sem emoji na tela de evolução");
  // Servidor informa a guarda sem ligá-la; nenhuma config versionada a ativa.
  assert.ok(worker.includes('troopEvolutionT1119Enabled:env.TROOP_EVOLUTION_T11_19_ENABLED==="true"'));
  assert.ok(!/env\.TROOP_EVOLUTION_T11_19_ENABLED\s*=[^=]/.test(worker), "flag nunca ligada no código");
  const cache = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(cache >= 135, "cache v135 ou acima");
  assert.ok(sw.includes("/scripts/troop-evolution.js"));
  assert.ok(sw.includes("/styles/troop-evolution.css"));
});
