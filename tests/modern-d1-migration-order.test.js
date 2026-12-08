import test from "node:test";
import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";

// Earlier migrations have historical, intentional duplicate prefixes.
// New expedition-era migrations must have an unambiguous numeric order.
// Audited exception (DV-10, 08/12/2026): prefix 0054 is shared by exactly
// two files, both recorded in D1 by full filename, so there is no application
// conflict and Wrangler applies them in deterministic filename order
// ("0054_civilizations.sql" < "0054_hero_summon_pity.sql"):
// - 0054_civilizations.sql — applied to production D1 2026-12-06, recovered
//   from the live schema; the original file was never committed.
// - 0054_hero_summon_pity.sql — candidate migration (PR #820).
// Neither can be renamed without breaking the D1 ledger. Any other duplicate
// modern prefix is still rejected.
const AUDITED_DUPLICATE_PREFIXES = new Map([
  ["54", ["0054_civilizations.sql", "0054_hero_summon_pity.sql"]],
]);

function duplicateModernPrefixes(names) {
  const groups = new Map();
  for (const name of names) {
    const match = /^(\d{4,})_.+\.sql$/i.exec(name);
    if (!match || BigInt(match[1]) < 52n) continue;
    const key = BigInt(match[1]).toString();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(name);
  }
  return [...groups.values()].filter(group => {
    if (group.length <= 1) return false;
    const audited = AUDITED_DUPLICATE_PREFIXES.get(BigInt(group[0].slice(0, 4)).toString());
    return !(audited && JSON.stringify([...group].sort()) === JSON.stringify(audited));
  })
    .map(group => group.sort()).sort((a,b) => a[0].localeCompare(b[0]));
}

test("modern D1 migrations have unique numeric prefixes", async () => {
  const entries = await readdir(new URL("../migrations/", import.meta.url), { withFileTypes: true });
  const duplicates = duplicateModernPrefixes(entries.filter(entry => entry.isFile()).map(entry => entry.name));
  assert.deepEqual(duplicates, [], "Conflicting migration prefixes: " + duplicates.flat().join(", "));
});

test("migration guard rejects the 0053 and 0054 collisions but preserves legacy numbering", () => {
  assert.deepEqual(duplicateModernPrefixes([
    "0002_legacy_a.sql", "0002_legacy_b.sql",
    "0052_index.sql", "0053_overflow.sql", "0054_civilization.sql"
  ]), []);
  assert.deepEqual(duplicateModernPrefixes([
    "0053_civilization.sql", "0053_overflow.sql", "0054_civilization.sql", "0054_reserves.sql"
  ]), [
    ["0053_civilization.sql", "0053_overflow.sql"],
    ["0054_civilization.sql", "0054_reserves.sql"]
  ]);
  assert.deepEqual(duplicateModernPrefixes(["0054_reserves.sql","00054_other.SQL"]), [
    ["00054_other.SQL","0054_reserves.sql"]
  ]);
});

test("audited 0054 pair (DV-10) is the only accepted modern duplicate prefix", () => {
  // Both filenames are recorded in D1 by full name; renaming either would
  // break the ledger. Any third 0054 file, or any other duplicate, is rejected.
  assert.deepEqual(duplicateModernPrefixes([
    "0054_civilizations.sql", "0054_hero_summon_pity.sql"
  ]), []);
  assert.deepEqual(duplicateModernPrefixes([
    "0054_civilizations.sql", "0054_hero_summon_pity.sql", "0054_other.sql"
  ]), [
    ["0054_civilizations.sql", "0054_hero_summon_pity.sql", "0054_other.sql"]
  ]);
  assert.deepEqual(duplicateModernPrefixes([
    "0054_civilizations.sql", "0054_reserves.sql"
  ]), [
    ["0054_civilizations.sql", "0054_reserves.sql"]
  ]);
  assert.deepEqual(duplicateModernPrefixes([
    "0055_mailbox_hunt_loot.sql", "0055_other.sql"
  ]), [
    ["0055_mailbox_hunt_loot.sql", "0055_other.sql"]
  ]);
});
