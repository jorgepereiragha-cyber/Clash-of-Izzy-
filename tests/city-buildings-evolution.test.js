import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  CITY_BUILDINGS_MANIFEST, CITY_BUILDINGS_EVOLUTION,
  BUILDING_EVOLUTION_CAPS, cityBuildingsView,
} from "../city-buildings-catalog.js";
import { BUILDING_CATALOG, buildingUpgradeCost } from "../castle-catalog.js";
import { SKIN_BONUS_CAPS } from "../skin-catalog.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("evolução: 20 edifícios com escada 1–30 e depois P1–P7, na ordem", () => {
  const view = cityBuildingsView();
  assert.equal(view.counts.evolutionLevels, 30);
  assert.equal(view.counts.evolutionPrestige, 7);
  assert.equal(Object.keys(CITY_BUILDINGS_EVOLUTION).length, 20);
  for (const building of CITY_BUILDINGS_MANIFEST) {
    const evo = CITY_BUILDINGS_EVOLUTION[building.id];
    assert.deepEqual(evo.levels.map((l) => l.level),
      Array.from({ length: 30 }, (_, i) => i + 1), building.id);
    assert.deepEqual(evo.prestige.map((p) => p.label),
      ["P1", "P2", "P3", "P4", "P5", "P6", "P7"], building.id);
    assert.equal(evo.levels[0].costToReach, null, building.id);
    assert.match(evo.levels[29].requirement, /Castelo nível 30/, building.id);
    assert.match(evo.prestige[0].requirement, /nível 30 e castelo nível 30/, building.id);
    assert.match(evo.prestige[6].visualReference, /celestial P7 SVIP/, building.id);
    assert.deepEqual(evo.milestones.map((m) => m.label),
      ["Nv. 1", "Nv. 10", "Nv. 20", "Nv. 30", "P1", "P7"], building.id);
    // Custo cresce degrau a degrau, sem economia inflada nem custo zero.
    const totals = [...evo.levels.slice(1), ...evo.prestige]
      .map((s) => Object.values(s.costToReach).reduce((a, b) => a + b, 0));
    for (let i = 1; i < totals.length; i++) {
      assert.ok(totals[i] > totals[i - 1], building.id + " custo degrau " + i);
    }
  }
});

test("ativo espelha o servidor; proposta rotulada; % dentro do teto real", () => {
  assert.equal(BUILDING_EVOLUTION_CAPS.bonusCapPercent, SKIN_BONUS_CAPS.attackPercent);
  assert.equal(BUILDING_EVOLUTION_CAPS.bonusCapPercent, SKIN_BONUS_CAPS.defensePercent);
  let active = 0;
  for (const building of CITY_BUILDINGS_MANIFEST) {
    const evo = CITY_BUILDINGS_EVOLUTION[building.id];
    const systemDef = building.system ? BUILDING_CATALOG[building.system] : null;
    if (systemDef) {
      active++;
      assert.equal(evo.levelsStatus, "ativo", building.id);
      for (const level of [2, 10, 20, 30]) {
        assert.deepEqual(evo.levels[level - 1].costToReach,
          buildingUpgradeCost(building.system, level - 1).cost,
          building.id + " custo real Nv. " + level);
      }
    } else {
      assert.equal(evo.levelsStatus, "proposta", building.id);
      assert.ok(evo.levels.every((l) => l.status === "proposta"), building.id);
    }
    // Prestígio por edifício não tem backend: sempre proposta, sem poder.
    assert.equal(evo.prestigeStatus, "proposta", building.id);
    assert.ok(evo.prestige.every((p) => p.status === "proposta"), building.id);
    assert.match(evo.bonusNote, /aguardando homologação, sem poder aplicado/, building.id);
    for (const step of [...evo.levels, ...evo.prestige]) {
      assert.ok(step.bonusPercent > 0, building.id);
      assert.ok(step.bonusPercent <= SKIN_BONUS_CAPS.attackPercent,
        building.id + " " + step.label + " " + step.bonusPercent);
    }
    assert.equal(evo.levels[29].bonusPercent, 1.5, building.id);
    assert.equal(evo.maxBonusPercent, 2.2, building.id);
  }
  assert.equal(active, 14);
  assert.equal(cityBuildingsView().counts.evolutionActive, 14);
});

test("ligação painel/cache: escada visível, sem compra nem cobrança", async () => {
  const [panel, sw] = await Promise.all([read("scripts/city-buildings-panel.js"), read("sw.js")]);
  assert.match(panel, /Evolução Nv\. 1–30 → Prestígio P1–P7/);
  assert.match(panel, /Escada de evolução/);
  assert.match(panel, /castelos celestiais P1–P7/);
  assert.doesNotMatch(panel, /comprar|checkout|pix|<button/i);
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)?.[1]);
  assert.ok(version >= 160, "cache v160 ou acima: " + version);
});
