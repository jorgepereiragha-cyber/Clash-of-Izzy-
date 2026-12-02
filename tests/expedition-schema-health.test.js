import test from "node:test";
import assert from "node:assert/strict";
import { inspectExpeditionSchema } from "../expedition-schema-health.js";

const indexes = [
  {name:"idx_resource_expeditions_active_node",sql:"CREATE UNIQUE INDEX idx_resource_expeditions_active_node ON resource_expeditions(node_id)\n WHERE phase IN ('outbound','gathering')"},
  {name:"idx_resource_expeditions_due",sql:"CREATE INDEX idx_resource_expeditions_due ON resource_expeditions(phase,phase_due_at,id) WHERE phase IN ('outbound','returning')"},
  {name:"idx_resource_expeditions_kingdom",sql:"CREATE INDEX idx_resource_expeditions_kingdom ON resource_expeditions(kingdom_id,phase)"},
  {name:"idx_expedition_return_due",sql:"CREATE INDEX IF NOT EXISTS idx_expedition_return_due ON resource_expeditions(kingdom_id,phase_due_at,id) WHERE phase='returning';"},
];
const requestIndex = {name:"sqlite_autoindex_resource_expeditions_2",unique:1,origin:"u",partial:0};
const requestColumns = [{seqno:0,name:"kingdom_id"},{seqno:1,name:"request_id"}];
function fixture(rows, failColumns = false, uniqueIndexes = [requestIndex], columns = requestColumns) {
  const calls = [];
  const db = { prepare(sql) {
    calls.push(sql);
    return { async all() {
      if (sql.includes("sqlite_master")) return { results: rows };
      if (sql === 'PRAGMA index_list("resource_expeditions")') return { results: uniqueIndexes };
      if (sql === 'PRAGMA index_info("sqlite_autoindex_resource_expeditions_2")') return { results: columns };
      if (failColumns) throw new Error("missing column");
      assert.match(sql, /^SELECT .* FROM resource_expeditions LIMIT 0$/);
      return { results: [] };
    }};
  }};
  return {db,calls};
}
test("expedition schema preflight accepts all required index definitions and columns", async () => {
  const {db,calls} = fixture(indexes);
  assert.equal(await inspectExpeditionSchema(db), true);
  assert.equal(calls.length, 4);
  assert.ok(calls.every(sql => /^(SELECT |PRAGMA index_(list|info)\()/.test(sql)));
});
test("expedition schema preflight fails closed on any missing index", async () => {
  for (const missing of indexes) {
    const {db,calls} = fixture(indexes.filter(row => row.name !== missing.name));
    assert.equal(await inspectExpeditionSchema(db), false);
    assert.equal(calls.length, 1);
  }
});
test("expedition schema preflight fails closed on missing columns or database errors", async () => {
  assert.equal(await inspectExpeditionSchema(fixture(indexes,true).db), false);
  assert.equal(await inspectExpeditionSchema({prepare(){throw new Error("D1 unavailable");}}), false);
});
test("a correctly named but unsafe reservation index is rejected", async () => {
  for (const sql of [null,indexes[0].sql.replace("UNIQUE ",""),indexes[0].sql.replace("'gathering'","'completed'"),indexes[0].sql.replace("'outbound'","'OUTBOUND'"),indexes[0].sql.replace("'outbound'","'out bound'")]) {
    const rows = [{...indexes[0],sql},...indexes.slice(1)];
    assert.equal(await inspectExpeditionSchema(fixture(rows).db), false);
  }
});
test("incorrect return index column order is rejected", async () => {
  const rows = [...indexes.slice(0,3),{...indexes[3],sql:indexes[3].sql.replace("kingdom_id,phase_due_at,id","phase_due_at,kingdom_id,id")}];
  assert.equal(await inspectExpeditionSchema(fixture(rows).db), false);
});

test("preflight rejects missing or unsafe request id uniqueness", async () => {
  for (const uniqueIndexes of [
    [], [{...requestIndex,unique:0}], [{...requestIndex,partial:1}],
    [{...requestIndex,origin:"pk"}], [{...requestIndex,name:'invalid"name'}],
  ]) {
    assert.equal(await inspectExpeditionSchema(fixture(indexes,false,uniqueIndexes).db), false);
  }
  for (const columns of [
    [], [{seqno:0,name:"kingdom_id"}],
    [{seqno:0,name:"request_id"},{seqno:1,name:"kingdom_id"}],
    [...requestColumns,{seqno:2,name:"id"}],
  ]) {
    assert.equal(await inspectExpeditionSchema(fixture(indexes,false,[requestIndex],columns).db), false);
  }
});
