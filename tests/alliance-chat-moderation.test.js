import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { reportAllianceChatSql, deleteAllianceChatSql } from "../alliance-chat-moderation.js";

const worker = readFileSync(new URL("../worker.js", import.meta.url), "utf8");
const pruneSql = worker.match(/prepare\("(DELETE FROM alliance_chat WHERE alliance_id=\? AND id NOT IN [^"]+)"\)/)[1];
const deleteReportsSql = worker.match(/prepare\("(DELETE FROM alliance_chat_reports WHERE message_id=\? AND alliance_id=\? AND changes\(\)=1)"\)/)[1];

function fixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(`
    CREATE TABLE kingdoms(id INTEGER PRIMARY KEY);
    CREATE TABLE alliances(id INTEGER PRIMARY KEY);
    CREATE TABLE alliance_members(alliance_id INTEGER,kingdom_id INTEGER,rank TEXT);
    CREATE TABLE alliance_chat(id INTEGER PRIMARY KEY,alliance_id INTEGER,kingdom_id INTEGER,message TEXT);
    INSERT INTO kingdoms VALUES(1),(2),(3),(4);
    INSERT INTO alliances VALUES(10),(20);
    INSERT INTO alliance_members VALUES(10,1,'lider'),(10,2,'membro'),(10,3,'oficial'),(20,4,'lider');
  `);
  db.exec(readFileSync(new URL("../migrations/0072_alliance_chat_reports.sql", import.meta.url), "utf8"));
  db.prepare("INSERT INTO alliance_chat VALUES(1,10,2,?)").run("mensagem de teste");
  return db;
}

test("membro pode denunciar outra mensagem da própria aliança apenas uma vez", t => {
  const db = fixture(t);
  const report = db.prepare(reportAllianceChatSql);
  assert.equal(report.run(1, 1, 10).changes, 1);
  assert.equal(report.run(1, 1, 10).changes, 0);
  assert.equal(report.run(2, 1, 10).changes, 0);
  assert.equal(report.run(4, 1, 20).changes, 0);
});

test("moderação mantém uma denúncia associada à mensagem e a encerra na remoção explícita", t => {
  const db = fixture(t);
  assert.equal(db.prepare(reportAllianceChatSql).run(1, 1, 10).changes, 1);
  const append = db.prepare("INSERT INTO alliance_chat VALUES(?,10,2,'mensagem nova')");
  for (let i = 2; i <= 52; i++) append.run(i);
  assert.equal(db.prepare(pruneSql).run(10, 10).changes, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM alliance_chat").get().n, 51);
  assert.equal(db.prepare("SELECT message FROM alliance_chat WHERE id=1").get().message, "mensagem de teste");
  db.exec("BEGIN");
  assert.equal(db.prepare(deleteAllianceChatSql).run(1, 10, 3).changes, 1);
  assert.equal(db.prepare(deleteReportsSql).run(1, 10).changes, 1);
  db.exec("COMMIT");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM alliance_chat_reports").get().n, 0);
});

test("autor pode remover sua mensagem sem cargo de moderação", t => {
  const db = fixture(t);
  assert.equal(db.prepare(deleteAllianceChatSql).run(1, 10, 2).changes, 1);
});


test("denúncia e remoção recusam associação obsoleta e remoção recusa cargo revogado", t => {
  const db = fixture(t);
  assert.equal(db.prepare(reportAllianceChatSql).run(1, 1, 10).changes, 1);
  db.exec("UPDATE alliance_members SET rank='membro' WHERE kingdom_id=1");
  db.exec("BEGIN");
  assert.equal(db.prepare(deleteAllianceChatSql).run(1, 10, 1).changes, 0);
  assert.equal(db.prepare(deleteReportsSql).run(1, 10).changes, 0);
  db.exec("COMMIT");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM alliance_chat_reports").get().n, 1);
  db.exec("UPDATE alliance_members SET alliance_id=20 WHERE kingdom_id=3");
  assert.equal(db.prepare(reportAllianceChatSql).run(3, 1, 10).changes, 0);
  assert.equal(db.prepare(deleteAllianceChatSql).run(1, 10, 3).changes, 0);
});

test("moderação aplica limites independentes antes da gravação", () => {
  const reportStart = worker.indexOf('}else if(type==="alliance_chat_report"){');
  const deleteStart = worker.indexOf('}else if(type==="alliance_chat_delete"){', reportStart);
  const nextStart = worker.indexOf('}else if(type==="alliance_war_declare"){', deleteStart);
  assert.ok(reportStart >= 0 && deleteStart > reportStart && nextStart > deleteStart);
  for (const [section, scope, mutation] of [
    [worker.slice(reportStart, deleteStart), "report", "prepare(reportAllianceChatSql)"],
    [worker.slice(deleteStart, nextStart), "delete", "prepare(deleteAllianceChatSql)"],
  ]) {
    const guard = section.indexOf('rateLimitDecision(env,"alliance-chat-'+scope+'-player",playerId,12,60)');
    const early = section.indexOf("if(moderationLimit)return moderationLimit;");
    const write = section.indexOf(mutation);
    assert.ok(guard >= 0 && early > guard && write > early);
  }
});
