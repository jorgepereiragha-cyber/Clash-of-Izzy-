import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { inspectExpeditionSchema } from "../expedition-schema-health.js";

const migration51 = readFileSync(new URL("../migrations/0051_resource_expeditions.sql", import.meta.url), "utf8");
const migration52 = readFileSync(new URL("../migrations/0052_resource_expedition_return_due_index.sql", import.meta.url), "utf8");
function fixture(t, sql = migration51) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec("PRAGMA foreign_keys=ON; CREATE TABLE kingdoms(id INTEGER PRIMARY KEY); CREATE TABLE resource_nodes(id TEXT PRIMARY KEY); INSERT INTO kingdoms VALUES(1),(2); INSERT INTO resource_nodes VALUES('a'),('b'),('c');");
  db.exec(sql);
  const adapter = {prepare(query) {return {async all() {return {results:db.prepare(query).all()};}};}};
  return {db,adapter};
}

test("actual expedition migrations reject missing 0052 and accept it after application", async t => {
  const {db,adapter} = fixture(t);
  assert.equal(await inspectExpeditionSchema(adapter), false);
  db.exec(migration52);
  assert.equal(await inspectExpeditionSchema(adapter), true);
  db.exec("DROP INDEX idx_expedition_return_due");
  assert.equal(await inspectExpeditionSchema(adapter), false);
});

test("real SQLite metadata rejects a table missing the request uniqueness constraint", async t => {
  const unsafe = migration51.replace(/UNIQUE\s*\(kingdom_id,request_id\),/, "");
  assert.notEqual(unsafe, migration51);
  const {db,adapter} = fixture(t, unsafe);
  db.exec(migration52);
  assert.equal(await inspectExpeditionSchema(adapter), false);
});

test("real SQLite enforces per-kingdom request uniqueness and active node exclusivity", async t => {
  const {db,adapter} = fixture(t);
  db.exec(migration52);
  assert.equal(await inspectExpeditionSchema(adapter), true);
  const insert = db.prepare("INSERT INTO resource_expeditions(id,kingdom_id,node_id,request_id,units_json,origin_x,origin_z,target_x,target_z,phase,phase_started_at,phase_due_at) VALUES(?,?,?,?,'{}',0,0,1,1,'outbound',0,1)");
  insert.run("e1",1,"a","same");
  assert.throws(() => insert.run("e2",1,"b","same"), /UNIQUE constraint failed: resource_expeditions.kingdom_id, resource_expeditions.request_id/);
  insert.run("e3",2,"b","same");
  assert.throws(() => insert.run("e4",2,"a","other"), /UNIQUE constraint failed: resource_expeditions.node_id/);
  assert.equal(db.prepare("SELECT count(*) AS n FROM resource_expeditions").get().n,2);
});
