import test from "node:test";
import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";

// Earlier migrations have historical, intentional duplicate prefixes.
// New expedition-era migrations must have an unambiguous numeric order.
function duplicateModernPrefixes(names) {
  const groups = new Map();
  for (const name of names) {
    const match = /^(\d{4,})_.+\.sql$/i.exec(name);
    if (!match || BigInt(match[1]) < 52n) continue;
    const key = BigInt(match[1]).toString();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(name);
  }
  return [...groups.values()].filter(group => group.length > 1)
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
