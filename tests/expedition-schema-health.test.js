import test from "node:test";
import assert from "node:assert/strict";
import { inspectExpeditionSchema } from "../expedition-schema-health.js";

const indexes = [
  "idx_resource_expeditions_active_node",
  "idx_resource_expeditions_due",
  "idx_resource_expeditions_kingdom",
  "idx_expedition_return_due",
];
function fixture(names, failColumns = false) {
  const calls = [];
  const db = { prepare(sql) {
    calls.push(sql);
    return { async all() {
      if (sql.includes("sqlite_master")) return { results: names.map(name => ({name})) };
      if (failColumns) throw new Error("missing column");
      assert.match(sql, /^SELECT .* FROM resource_expeditions LIMIT 0$/);
      return { results: [] };
    }};
  }};
  return {db,calls};
}
test("expedition schema preflight accepts all required indexes and columns", async () => {
  const {db,calls} = fixture(indexes);
  assert.equal(await inspectExpeditionSchema(db), true);
  assert.equal(calls.length, 2);
  assert.ok(calls.every(sql => sql.startsWith("SELECT ")));
});
test("expedition schema preflight fails closed on any missing index", async () => {
  for (const missing of indexes) {
    const {db,calls} = fixture(indexes.filter(name => name !== missing));
    assert.equal(await inspectExpeditionSchema(db), false);
    assert.equal(calls.length, 1);
  }
});
test("expedition schema preflight fails closed on missing columns or database errors", async () => {
  assert.equal(await inspectExpeditionSchema(fixture(indexes,true).db), false);
  assert.equal(await inspectExpeditionSchema({prepare(){throw new Error("D1 unavailable");}}), false);
});
