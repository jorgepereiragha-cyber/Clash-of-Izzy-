import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";

// Dissolver a aliança (líder sozinho) não pode deixar chat, denúncias nem
// associação órfãos, mesmo sem cascade de FK ativo no D1.
const worker = readFileSync(new URL("../worker.js", import.meta.url), "utf8");
const section = worker.slice(worker.indexOf('}else if(type==="alliance_leave"){'));
const sqls = [...section.slice(0, section.indexOf('}else if(type==="dragon_unlock"){'))
  .matchAll(/prepare\("(DELETE FROM [^"]+)"\)/g)].map(m => m[1]);

function fixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(`
    PRAGMA foreign_keys=OFF;
    CREATE TABLE alliances(id INTEGER PRIMARY KEY,leader_kingdom_id INTEGER);
    CREATE TABLE alliance_members(alliance_id INTEGER,kingdom_id INTEGER,role TEXT);
    CREATE TABLE alliance_chat(id INTEGER PRIMARY KEY,alliance_id INTEGER,kingdom_id INTEGER,message TEXT);
    CREATE TABLE alliance_chat_reports(id INTEGER PRIMARY KEY,alliance_id INTEGER,message_id INTEGER,reporter_kingdom_id INTEGER);
    CREATE TABLE rallies(alliance_id INTEGER,status TEXT);
    INSERT INTO alliances VALUES(10,1),(20,4);
    INSERT INTO alliance_members VALUES(10,1,'leader'),(20,4,'leader');
    INSERT INTO alliance_chat VALUES(1,10,1,'oi'),(2,20,4,'fica');
    INSERT INTO alliance_chat_reports VALUES(1,10,1,1),(2,20,2,4);
  `);
  return db;
}
const count = (db, table, alliance) =>
  db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE alliance_id=?`).get(alliance).n;

test("dissolução limpa denúncias, chat e associação da aliança extinta", t => {
  const db = fixture(t);
  const [dissolve, reports, chat, members] = sqls;
  assert.equal(db.prepare(dissolve).run(10, 1, 10, 10).changes, 1);
  assert.equal(db.prepare(reports).run(10, 10).changes, 1);
  assert.equal(db.prepare(chat).run(10, 10).changes, 1);
  assert.equal(db.prepare(members).run(10, 10).changes, 1);
  for (const table of ["alliance_chat_reports", "alliance_chat", "alliance_members"]) {
    assert.equal(count(db, table, 10), 0, table);
    assert.equal(count(db, table, 20), 1, table);
  }
});

test("dissolução recusada não apaga nada da aliança viva", t => {
  const db = fixture(t);
  db.exec("INSERT INTO alliance_members VALUES(10,2,'member')");
  const [dissolve, reports, chat, members] = sqls;
  assert.equal(db.prepare(dissolve).run(10, 1, 10, 10).changes, 0);
  assert.equal(db.prepare(reports).run(10, 10).changes, 0);
  assert.equal(db.prepare(chat).run(10, 10).changes, 0);
  assert.equal(db.prepare(members).run(10, 10).changes, 0);
  assert.equal(count(db, "alliance_chat_reports", 10), 1);
  assert.equal(count(db, "alliance_members", 10), 2);
});
