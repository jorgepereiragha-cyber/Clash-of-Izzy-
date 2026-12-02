import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFile } from "node:fs/promises";
import { handleDailyReward } from "../daily-rewards.js";

test("daily claim requires a kingdom and credits each UTC day once", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(`PRAGMA foreign_keys=ON;
      CREATE TABLE players(id INTEGER PRIMARY KEY, player_id TEXT UNIQUE, gems INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE kingdoms(id INTEGER PRIMARY KEY, player_id INTEGER UNIQUE REFERENCES players(id),
        wood INTEGER DEFAULT 0, stone INTEGER DEFAULT 0, iron INTEGER DEFAULT 0, updated_at TEXT);
      CREATE TABLE inventory_items(kingdom_id INTEGER REFERENCES kingdoms(id), item_key TEXT,
        quantity INTEGER NOT NULL, PRIMARY KEY(kingdom_id,item_key));
      INSERT INTO players(id,player_id) VALUES(1,'player-a'),(2,'player-b');`);
    db.exec(await readFile(new URL("../migrations/0037_daily_login_rewards.sql",import.meta.url),"utf8"));
    let simulatedDay=null, rollAfterInsert=false;
    const D1 = {
      prepare(sql) { return { bind(...args) { return {sql,args}; } }; },
      async batch(statements) {
        db.exec("BEGIN");
        try {
          const results = statements.map(({sql,args}) => {
            const stmt = db.prepare(simulatedDay ? sql.replaceAll("date('now')", "date('"+simulatedDay+"')") : sql);
            if (/^\s*SELECT\b/i.test(sql)) return {results:stmt.all(...args)};
            const changes=Number(stmt.run(...args).changes);
            if(rollAfterInsert && sql.includes("INSERT OR IGNORE INTO daily_reward_claims")) { simulatedDay="2030-01-02"; rollAfterInsert=false; }
            return {meta:{changes}};
          });
          db.exec("COMMIT");
          return results;
        } catch(error) { db.exec("ROLLBACK"); throw error; }
      }
    };
    const json = (body,status=200) => ({body,status});
    const call = (method,player="player-a") => handleDailyReward({method},{DB:D1},player,json);
    const gems = id => db.prepare("SELECT gems FROM players WHERE id=?").get(id).gems;
    const claims = id => db.prepare("SELECT COUNT(*) AS n FROM daily_reward_claims WHERE player_id=?").get(id).n;
    assert.equal((await call("GET")).status,404);
    assert.equal((await call("POST")).status,404);
    assert.equal(gems(1),0);
    assert.equal(claims(1),0);
    db.exec("INSERT INTO kingdoms(id,player_id) VALUES(1,1),(2,2)");
    assert.equal((await call("POST")).status,201);
    assert.equal((await call("POST")).status,409);
    assert.equal(gems(1),50);
    assert.equal(claims(1),1);
    db.exec("INSERT INTO daily_reward_claims(player_id,claim_date,cycle_day) VALUES(2,date('now','-1 day'),6)");
    const responses = await Promise.all(Array.from({length:4},()=>call("POST","player-b")));
    assert.equal(responses.filter(r=>r.status===201).length,1);
    assert.equal(responses.filter(r=>r.status===409).length,3);
    assert.equal(gems(2),500);
    assert.equal(claims(2),2);
    assert.equal(db.prepare("SELECT quantity FROM inventory_items WHERE kingdom_id=2 AND item_key='hero_fragment_common'").get().quantity,1);
    // Synthetic clock crosses midnight after the claim INSERT, not before.
    db.exec("INSERT INTO players(id,player_id) VALUES(3,'player-c'),(4,'player-d'); INSERT INTO kingdoms(id,player_id) VALUES(3,3),(4,4); INSERT INTO daily_reward_claims(player_id,claim_date,cycle_day) VALUES(3,'2029-12-31',6),(4,'2029-12-31',6)");
    simulatedDay="2030-01-01";
    rollAfterInsert=true;
    const midnight=await call("POST","player-c");
    assert.equal(midnight.status,201);
    assert.equal(midnight.body.claimedDate,"2030-01-01");
    assert.equal(gems(3),500);
    assert.equal(db.prepare("SELECT quantity FROM inventory_items WHERE kingdom_id=3 AND item_key='hero_fragment_common'").get().quantity,1);
    assert.equal((await call("POST","player-c")).status,201);
    assert.equal(gems(3),550);
    assert.equal((await call("POST","player-c")).status,409);
    // Failure in the last credit rolls back all preceding writes.
    simulatedDay="2030-01-01";
    db.exec("CREATE TRIGGER fail_daily_fragment BEFORE INSERT ON inventory_items WHEN NEW.kingdom_id=4 BEGIN SELECT RAISE(ABORT,'synthetic inventory failure'); END");
    await assert.rejects(call("POST","player-d"),/synthetic inventory failure/);
    assert.equal(gems(4),0);
    assert.equal(claims(4),1);
    db.exec("DROP TRIGGER fail_daily_fragment");
    assert.equal((await call("POST","player-d")).status,201);
    assert.equal(gems(4),500);
    assert.equal(claims(4),2);
    assert.equal((await call("POST","player-d")).status,409);

  } finally { db.close(); }
});
