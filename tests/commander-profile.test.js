import test from "node:test";
import assert from "node:assert/strict";
import { commanderProfile } from "../commander-profile.js";
import { progressionFromXp, requiredXpForLevel, PLAYER_MAX_LEVEL } from "../player-progression-4x.js";

test("commander profile reports progress within the current level and the next recovery", () => {
  const power = { total: 50, sources: { troops: 50 } };
  const view = commanderProfile({ progression: progressionFromXp(40), power,
    gear: [{ slot: "weapon", id: "iron_sword", name: "Lâmina de Ferro", level: 2, rarity: "comum", tierLabel: "Comum", enhancement: 3, stats: { attack: 25, critical: 0.35 } }],
    energyRow: { energy: 97, updated_at: 1_000 }, now: 1_650 });
  assert.equal(view.level, 2);
  assert.deepEqual(view.experience, { current: 10, required: 90 });
  assert.deepEqual(view.stamina, { current: 99, max: 120, nextRecoveryAt: 1_900 });
  assert.deepEqual(view.power, power);
  assert.equal(view.equippedSlots.length, 8);
  assert.deepEqual(view.equippedSlots[0].item, { id: "iron_sword", name: "Lâmina de Ferro", level: 2,
    rarity: "comum", tierLabel: "Comum", enhancement: 3, percentStats: { attack: 2.5, critical: 0.35 } });
  assert.equal(view.equippedSlots.at(-1).locked, true);
});

test("a disabled hunt system is distinct from a new commander with full energy", () => {
  const input = { gear: [], now: 1_000 };
  assert.equal(commanderProfile(input).stamina, null);
  assert.deepEqual(commanderProfile({ ...input, energyRow: null }).stamina,
    { current: 120, max: 120, nextRecoveryAt: null });
  const max = progressionFromXp(requiredXpForLevel(PLAYER_MAX_LEVEL));
  assert.deepEqual(commanderProfile({ ...input, progression: max }).experience, { current: 0, required: null });
});
