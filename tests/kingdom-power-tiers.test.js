import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import { troopStats } from "../troop-catalog.js";

const worker = await readFile(new URL("../worker.js", import.meta.url), "utf8");
const start = worker.indexOf("async function recalculateKingdomPower(env,kingdomId)");
const end = worker.indexOf("async function logKingdomAction", start);
assert.ok(start >= 0 && end > start);
const unitsStart = worker.indexOf("const UNITS = {");
const unitsEnd = worker.indexOf("const TRAINING_FACILITIES", unitsStart);
assert.ok(unitsStart >= 0 && unitsEnd > unitsStart);
const recalculate = runInNewContext(
  worker.slice(unitsStart, unitsEnd) + worker.slice(start, end) + "\nrecalculateKingdomPower",
  {
    troopStats,
    advanced4xEnabled: env => env.testAdvanced4x === true,
    defensePowerFromRows: rows => {
      assert.deepEqual(rows, [{ defense_type: "tower", level: 3 }]);
      return 80;
    },
    assigned4xHeroLevel: async (env, id, slot) => {
      assert.equal(id, 1);
      assert.equal(slot, "defense:tower");
      return 2;
    },
    towerHeroMultiplier: level => {
      assert.equal(level, 2);
      return 1.25;
    }
  }
);

function fixture(rows, testAdvanced4x = false) {
  let savedPower;
  const db = {
    prepare(query) {
      return { bind(idOrPower, id) {
        if (query === "UPDATE kingdoms SET power=? WHERE id=?") {
          assert.equal(id, 1);
          return { async run() { savedPower = idOrPower; } };
        }
        assert.equal(idOrPower, 1);
        if (query === "SELECT defense_type,level FROM city_defenses WHERE kingdom_id=?") {
          assert.equal(testAdvanced4x, true);
          return { async all() { return { results: [{ defense_type: "tower", level: 3 }] }; } };
        }
        return { query };
      }};
    },
    async batch(statements) {
      assert.equal(statements.length, 6);
      assert.match(statements[1].query, /SELECT unit_type,tier,quantity FROM army_units WHERE kingdom_id=\?/);
      return [
        { results: [{ building_type: "castle", level: 2 }] },
        { results: rows },
        { results: [{ research_key: "military", level: 2 }] },
        { results: [{ level: 3 }] },
        { results: [{ level: 2 }] },
        { results: [{ prestige: 1 }] }
      ];
    }
  };
  return { env: { DB: db, testAdvanced4x }, saved: () => savedPower };
}
const stack = (tier, quantity=100, unit_type="militia") => ({unit_type, tier, quantity});

test("global power uses the canonical tier once for each troop stack", async () => {
  for (const tier of [1, 10, 16, 19]) {
    const f = fixture([stack(tier)]);
    const result = await recalculate(f.env, 1);
    assert.equal(result.sources.troops, 200*tier);
    assert.equal(result.total, 695+200*tier);
    assert.equal(f.saved(), result.total);
    assert.equal((await recalculate(f.env, 1)).total, result.total);
  }
});

test("global power sums mixed stacks and excludes invalid rows without affecting other sources", async () => {
  const f = fixture([
    stack(1, 100), stack(10, 100), stack(16, 2, "mage"), stack(19, 1, "knight"),
    stack(20), stack(0), stack(1.5), stack(1, -100), stack(1, 0), stack(1, 1.5),
    stack(1, 100, "unknown"), stack(1, 100, "__proto__"), stack(undefined),
  ]);
  const result = await recalculate(f.env, 1);
  const expected = 200+2000+2*12*16+14*19;
  assert.equal(result.sources.troops, expected);
  assert.equal(result.total, 695+expected);
  assert.equal(f.saved(), result.total);
});

test("global power preserves T1 power and applies each tier for all 11 troop types", async () => {
  const base = { militia: 2, swordsman: 5, spearman: 4, archer: 5, cavalry: 9,
    knight: 14, mage: 12, crossbowman: 7, catapult: 22, ram: 20, trebuchet: 30 };
  for (const [type, power] of Object.entries(base)) {
    for (let tier = 1; tier <= 19; tier++) {
      const f = fixture([stack(tier, 3, type)]);
      const result = await recalculate(f.env, 1);
      assert.equal(result.sources.troops, 3 * power * tier, type + " T" + tier);
      assert.equal(f.saved(), 695 + 3 * power * tier);
    }
  }
});

test("tier power preserves the existing advanced 4X defense contribution", async () => {
  const f = fixture([stack(10)], true);
  const result = await recalculate(f.env, 1);
  assert.equal(result.sources.troops, 2000);
  assert.equal(result.sources.defenses, 100);
  assert.equal(result.total, 2795);
  assert.equal(f.saved(), 2795);
  assert.equal((await recalculate(f.env, 1)).total, 2795);
});
