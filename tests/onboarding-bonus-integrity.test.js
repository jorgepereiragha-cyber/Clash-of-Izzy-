import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFile } from "node:fs/promises";
import { handleOnboarding, WELCOME_BONUS, processAutomaticWelcome } from "../onboarding-bonus.js";

test("welcome reward is earned once per player and survives a failed credit without duplication", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(`PRAGMA foreign_keys=ON;
      CREATE TABLE players(id INTEGER PRIMARY KEY,player_id TEXT UNIQUE,gems INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE kingdoms(id INTEGER PRIMARY KEY,player_id INTEGER UNIQUE REFERENCES players(id), food INTEGER NOT NULL DEFAULT 0, wood INTEGER NOT NULL DEFAULT 0, stone INTEGER NOT NULL DEFAULT 0, iron INTEGER NOT NULL DEFAULT 0, food_capacity INTEGER NOT NULL DEFAULT 50000, wood_capacity INTEGER NOT NULL DEFAULT 50000, stone_capacity INTEGER NOT NULL DEFAULT 30000, iron_capacity INTEGER NOT NULL DEFAULT 25000);
      CREATE TABLE shop_inventory(kingdom_id INTEGER REFERENCES kingdoms(id),item_id TEXT,quantity INTEGER NOT NULL,PRIMARY KEY(kingdom_id,item_id));
      CREATE TABLE player_nicknames(player_id INTEGER PRIMARY KEY REFERENCES players(id));
      CREATE TABLE kingdom_queues(kingdom_id INTEGER REFERENCES kingdoms(id),queue_type TEXT,target_key TEXT);
      INSERT INTO players VALUES(1,'a',0),(2,'b',0);
      INSERT INTO kingdoms(id,player_id) VALUES(1,1),(2,2);
      UPDATE kingdoms SET food=50000,wood=50000,stone=30000,iron=25000 WHERE id=1;`);
    db.exec(await readFile(new URL("../migrations/0038_onboarding_bonus.sql",import.meta.url),"utf8"));
    const D1 = {
      prepare(sql) { return {async all(){return {results:db.prepare(sql).all()};},bind(...args){return {sql,args,async first(){return db.prepare(sql).get(...args)||null;}};}}; },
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
    const resources=id=>({...db.prepare("SELECT food,wood,stone,iron FROM kingdoms WHERE id=?").get(id)});
    const capacities=id=>({...db.prepare("SELECT food_capacity,wood_capacity,stone_capacity,iron_capacity FROM kingdoms WHERE id=?").get(id)});
    const items=id=>Object.fromEntries(db.prepare("SELECT item_id,quantity FROM shop_inventory WHERE kingdom_id=?").all(id).map(x=>[x.item_id,x.quantity]));
    const claims=id=>db.prepare("SELECT COUNT(*) AS n FROM onboarding_bonus_claims WHERE player_id=?").get(id).n;
    assert.equal((await call("POST")).status,409);
    assert.equal(gems(1),0);
    db.exec("INSERT INTO player_nicknames VALUES(1),(2); INSERT INTO kingdom_queues VALUES(1,'construction','farm'),(1,'training','militia'),(2,'construction','farm'),(2,'training','militia')");
    const responses=await Promise.all(Array.from({length:20},()=>call("POST")));
    assert.equal(responses.filter(r=>r.status===201).length,1);
    assert.equal(responses.filter(r=>r.status===409).length,19);
    assert.equal(gems(1),500);assert.equal(claims(1),1);
    assert.deepEqual(resources(1),{food:100000,wood:100000,stone:55000,iron:35000});
    assert.deepEqual(capacities(1),{food_capacity:100000,wood_capacity:100000,stone_capacity:55000,iron_capacity:35000});
    assert.deepEqual(items(1),WELCOME_BONUS.items);
    db.exec("CREATE TRIGGER fail_welcome BEFORE UPDATE OF gems ON players WHEN NEW.id=2 BEGIN SELECT RAISE(ABORT,'synthetic credit failure'); END");
    await assert.rejects(call("POST","b"),/synthetic credit failure/);
    assert.equal(gems(2),0);assert.equal(claims(2),0);
    db.exec("DROP TRIGGER fail_welcome");
    db.exec("CREATE TRIGGER fail_items BEFORE INSERT ON shop_inventory WHEN NEW.kingdom_id=2 BEGIN SELECT RAISE(ABORT,\'synthetic inventory failure\'); END");
    await assert.rejects(call("POST","b"),/synthetic inventory failure/);
    assert.equal(gems(2),0);assert.equal(claims(2),0);assert.deepEqual(resources(2),{food:0,wood:0,stone:0,iron:0});assert.deepEqual(items(2),{});
    db.exec("DROP TRIGGER fail_items");
    assert.equal((await call("POST","b")).status,201);
    assert.equal((await call("POST","b")).status,409);
    assert.equal(gems(2),500);assert.equal(claims(2),1);
    assert.deepEqual(resources(2),WELCOME_BONUS.resources);assert.deepEqual(items(2),WELCOME_BONUS.items);
    assert.deepEqual(capacities(2),{food_capacity:50000,wood_capacity:50000,stone_capacity:30000,iron_capacity:25000});
    db.exec("ALTER TABLE kingdom_queues ADD COLUMN status TEXT DEFAULT 'completed'");
    db.exec(`INSERT INTO players VALUES(3,'c',0),(4,'d',0),(5,'e',0),(6,'f',0),(7,'g',0);
      INSERT INTO kingdoms(id,player_id) VALUES(3,3),(4,4),(5,5),(6,6),(7,7);
      INSERT INTO player_nicknames VALUES(3),(4),(5),(6),(7);
      INSERT INTO kingdom_queues(kingdom_id,queue_type,target_key,status)
      SELECT id,'construction','farm','completed' FROM kingdoms WHERE id>=3;
      INSERT INTO kingdom_queues(kingdom_id,queue_type,target_key,status)
      SELECT id,'training','militia',CASE WHEN id=7 THEN 'running' ELSE 'completed' END FROM kingdoms WHERE id>=3;`);
    assert.deepEqual(await processAutomaticWelcome({DB:D1,ENVIRONMENT:"production",ONBOARDING_AUTO_GRANT_ENABLED:"true"}),{attempted:0,granted:0,errors:0});
    const autoEnv={DB:D1,ENVIRONMENT:"beta",ONBOARDING_AUTO_GRANT_ENABLED:"true"};
    assert.deepEqual(await processAutomaticWelcome(autoEnv),{attempted:3,granted:3,errors:0});
    assert.equal(gems(3),500);assert.equal(gems(6),0);assert.equal(gems(7),0);
    const pendingManual=await handleOnboarding({method:"GET"},autoEnv,"g",json);
    assert.equal(pendingManual.body.training,false);
    assert.equal(pendingManual.body.eligible,false);
    assert.equal((await handleOnboarding({method:"POST"},autoEnv,"g",json)).status,409);
    assert.equal(gems(7),0);assert.equal(claims(7),0);
    assert.deepEqual(items(7),{});
    assert.equal((await call("GET","g")).body.eligible,true,"legacy policy remains unchanged outside enabled beta");
    assert.deepEqual(await processAutomaticWelcome(autoEnv),{attempted:1,granted:1,errors:0});
    assert.deepEqual(await processAutomaticWelcome(autoEnv),{attempted:0,granted:0,errors:0});
    assert.equal((await call("POST","c")).status,409);
    db.exec("UPDATE kingdom_queues SET status='completed' WHERE kingdom_id=7");
    assert.deepEqual(await processAutomaticWelcome(autoEnv),{attempted:1,granted:1,errors:0});
    for(const id of [3,4,5,6,7]){assert.equal(gems(id),500);assert.equal(claims(id),1);assert.deepEqual(items(id),WELCOME_BONUS.items);}
    // Three persistent credit failures must not block subsequent eligible players.
    db.exec(`INSERT INTO players VALUES(8,'h',0),(9,'i',0),(10,'j',0),(11,'k',0),(12,'l',0),(13,'m',0),(14,'n',0);
      INSERT INTO kingdoms(id,player_id) SELECT id,id FROM players WHERE id>=8;
      INSERT INTO player_nicknames SELECT id FROM players WHERE id>=8;
      INSERT INTO kingdom_queues(kingdom_id,queue_type,target_key,status)
      SELECT id,'construction','farm','completed' FROM kingdoms WHERE id>=8;
      INSERT INTO kingdom_queues(kingdom_id,queue_type,target_key,status)
      SELECT id,'training','militia','completed' FROM kingdoms WHERE id>=8;
      CREATE TRIGGER fail_first_three BEFORE UPDATE OF gems ON players WHEN NEW.id BETWEEN 8 AND 10
      BEGIN SELECT RAISE(ABORT,'synthetic persistent failure'); END;`);
    assert.deepEqual(await processAutomaticWelcome(autoEnv),{attempted:6,granted:3,errors:3});
    for(const id of [8,9,10]){assert.equal(gems(id),0);assert.equal(claims(id),0);}
    for(const id of [11,12,13]){assert.equal(gems(id),500);assert.equal(claims(id),1);}
    assert.equal(gems(14),0);
    db.exec("DROP TRIGGER fail_first_three");
    assert.deepEqual(await processAutomaticWelcome(autoEnv),{attempted:3,granted:3,errors:0});
    assert.deepEqual(await processAutomaticWelcome(autoEnv),{attempted:1,granted:1,errors:0});
    for(const id of [8,9,10,11,12,13,14]){assert.equal(gems(id),500);assert.equal(claims(id),1);assert.deepEqual(items(id),WELCOME_BONUS.items);}
    // Manual claim and simultaneous scheduled sweeps share one receipt.
    db.exec(`INSERT INTO players VALUES(15,'race',0);
      INSERT INTO kingdoms(id,player_id) VALUES(15,15);
      INSERT INTO player_nicknames VALUES(15);
      INSERT INTO kingdom_queues(kingdom_id,queue_type,target_key,status)
      VALUES(15,'construction','farm','completed'),(15,'training','militia','completed');`);
    assert.deepEqual(await processAutomaticWelcome({DB:D1,ENVIRONMENT:"beta",ONBOARDING_AUTO_GRANT_ENABLED:"false"}),{attempted:0,granted:0,errors:0});
    assert.equal(gems(15),0);
    const [manual,...sweeps]=await Promise.all([
      handleOnboarding({method:"POST"},autoEnv,"race",json),
      ...Array.from({length:5},()=>processAutomaticWelcome(autoEnv))
    ]);
    assert.ok([201,409].includes(manual.status));
    assert.equal(Number(manual.status===201)+sweeps.reduce((sum,r)=>sum+r.granted,0),1);
    assert.ok(sweeps.every(r=>r.errors===0));
    assert.equal(gems(15),WELCOME_BONUS.gems);
    assert.equal(claims(15),1);
    assert.deepEqual(resources(15),WELCOME_BONUS.resources);
    assert.deepEqual(items(15),WELCOME_BONUS.items);
    assert.deepEqual(await processAutomaticWelcome(autoEnv),{attempted:0,granted:0,errors:0});
  } finally {db.close();}
});
