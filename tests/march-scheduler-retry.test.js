import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { resolveDueMarchKingdoms } from "../march-scheduler-policy.js";

test("persistent retry lets healthy realms progress and failed realms recover", async () => {
  const sql = new DatabaseSync(":memory:");
  try {
    sql.exec("CREATE TABLE kingdoms(id INTEGER PRIMARY KEY); CREATE TABLE marches(id INTEGER PRIMARY KEY, kingdom_id INTEGER, status TEXT, arrives_at TEXT);");
    sql.exec(readFileSync(new URL("../migrations/0065_march_scheduler_retry.sql", import.meta.url), "utf8"));
    const t0 = Date.parse("2026-12-08T03:00:00.000Z");
    const insert = sql.prepare("INSERT INTO marches VALUES(?,?,?,?)");
    for (let i=1;i<=900;i++) {
      sql.prepare("INSERT INTO kingdoms VALUES(?)").run(i);
      insert.run(i,i,"marching",new Date(t0).toISOString());
    }
    const db = {prepare:q=>({bind:(...args)=>({
      all:async()=>({results:sql.prepare(q).all(...args)}),
      run:async()=>sql.prepare(q).run(...args)
    })})};
    const seen = new Set();
    let recovered = false;
    const resolveKingdom = async id => {
      if(id<=4 && !recovered) throw Error("synthetic persistent error");
      assert.ok(!seen.has(id));
      assert.equal(sql.prepare("UPDATE marches SET status='done' WHERE kingdom_id=? AND status='marching'").run(id).changes,1);
      seen.add(id);
    };
    const tick = async (i,persistentRetry) => resolveDueMarchKingdoms({
      db,now:new Date(t0+i*60000).toISOString(),persistentRetry,resolveKingdom
    });
    for(let i=0;i<10;i++) await tick(i,false);
    assert.equal(seen.size,0);
    for(let i=10;i<310;i++) await tick(i,true);
    assert.equal(seen.size,896);
    assert.equal(sql.prepare("SELECT COUNT(*) n FROM march_scheduler_retry").get().n,4);
    recovered=true;
    for(let i=310;i<320;i++) await tick(i,true);
    assert.equal(seen.size,900);
    assert.equal(sql.prepare("SELECT COUNT(*) n FROM march_scheduler_retry").get().n,0);
  } finally {sql.close();}
});
