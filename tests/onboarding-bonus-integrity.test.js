import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFile } from "node:fs/promises";
import { handleOnboarding } from "../onboarding-bonus.js";

test("welcome reward is earned once per player and survives a failed credit without duplication", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(`PRAGMA foreign_keys=ON;
      CREATE TABLE players(id INTEGER PRIMARY KEY,player_id TEXT UNIQUE,gems INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE kingdoms(id INTEGER PRIMARY KEY,player_id INTEGER UNIQUE REFERENCES players(id));
      CREATE TABLE player_nicknames(player_id INTEGER PRIMARY KEY REFERENCES players(id));
      CREATE TABLE kingdom_queues(kingdom_id INTEGER REFERENCES kingdoms(id),queue_type TEXT,target_key TEXT);
      INSERT INTO players VALUES(1,'a',0),(2,'b',0);
      INSERT INTO kingdoms VALUES(1,1),(2,2);`);
    db.exec(await readFile(new URL("../migrations/0038_onboarding_bonus.sql",import.meta.url),"utf8"));
    const D1 = {
      prepare(sql) { return {bind(...args){return {sql,args,async first(){return db.prepare(sql).get(...args)||null;}};}}; },
      async batch(statements){
        db.exec("BEGIN");
        try {
          const result=statements.map(({sql,args})=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}}));
          db.exec("COMMIT");return result;
        } catch(e){db.exec("ROLLBACK");throw e;}
      }
    };
    const json=(body,status=200)=>({body,status});
    const call=(method,player="a")=>handleOnboarding({method},{DB:D1},player,json);
    const gems=id=>db.prepare("SELECT gems FROM players WHERE id=?").get(id).gems;
    const claims=id=>db.prepare("SELECT COUNT(*) AS n FROM onboarding_bonus_claims WHERE player_id=?").get(id).n;
    assert.equal((await call("POST")).status,409);
    assert.equal(gems(1),0);
    db.exec("INSERT INTO player_nicknames VALUES(1),(2); INSERT INTO kingdom_queues VALUES(1,'construction','farm'),(1,'training','militia'),(2,'construction','farm'),(2,'training','militia')");
    const responses=await Promise.all(Array.from({length:20},()=>call("POST")));
    assert.equal(responses.filter(r=>r.status===201).length,1);
    assert.equal(responses.filter(r=>r.status===409).length,19);
    assert.equal(gems(1),500);assert.equal(claims(1),1);
    db.exec("CREATE TRIGGER fail_welcome BEFORE UPDATE OF gems ON players WHEN NEW.id=2 BEGIN SELECT RAISE(ABORT,'synthetic credit failure'); END");
    await assert.rejects(call("POST","b"),/synthetic credit failure/);
    assert.equal(gems(2),0);assert.equal(claims(2),0);
    db.exec("DROP TRIGGER fail_welcome");
    assert.equal((await call("POST","b")).status,201);
    assert.equal((await call("POST","b")).status,409);
    assert.equal(gems(2),500);assert.equal(claims(2),1);
  } finally {db.close();}
});
