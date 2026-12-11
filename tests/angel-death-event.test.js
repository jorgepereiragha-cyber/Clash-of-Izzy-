import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  ANGEL_DEATH_EVENT,
  getAngelDeathWeekendWindow,
  simulateAngelDeathAttack,
  angelDeathRewardForRank,
  sameAngelDeathAttackUnits
} from "../angel-death-event.js";

test("replayed event attacks require the identical saved troop composition", () => {
  const snapshot={militia_1:{quantity:8,loss:1},archer_2:{quantity:4,loss:0}};
  assert.equal(sameAngelDeathAttackUnits(snapshot,{militia_1:8,archer_2:4}),true);
  assert.equal(sameAngelDeathAttackUnits(snapshot,{archer_2:4,militia_1:"8",knight_1:0}),true);
  assert.equal(sameAngelDeathAttackUnits(snapshot,{militia_1:8,archer_2:5}),false);
  assert.equal(sameAngelDeathAttackUnits(snapshot,{militia_1:8}),false);
  assert.equal(sameAngelDeathAttackUnits(snapshot,{militia_1:8,archer_2:4,knight_1:1}),false);
  assert.equal(sameAngelDeathAttackUnits(snapshot,null),false);
  assert.equal(sameAngelDeathAttackUnits(snapshot,{militia_1:"NaN",archer_2:4}),false);
});

test("Anjo da Morte uses the Brasília weekend window consistently", () => {
  const beforeStart = getAngelDeathWeekendWindow(new Date("2026-11-20T20:00:00.000Z"));
  assert.equal(beforeStart.startsAt, "2026-11-20T21:00:00.000Z");
  assert.equal(beforeStart.endsAt, "2026-11-23T03:00:00.000Z");
  const saturday = getAngelDeathWeekendWindow(new Date("2026-11-21T15:00:00.000Z"));
  assert.deepEqual(saturday, beforeStart);
  const afterEnd = getAngelDeathWeekendWindow(new Date("2026-11-23T03:00:00.000Z"));
  assert.equal(afterEnd.startsAt, "2026-11-27T21:00:00.000Z");
  assert.equal(afterEnd.timezone, "America/Sao_Paulo");
});

test("Anjo da Morte attack simulation is deterministic and losses never exceed selected troops", () => {
  const input = {
    army: [
      { unit_type: "militia", tier: 1, quantity: 100 },
      { unit_type: "swordsman", tier: 2, quantity: 40 }
    ],
    castleLevel: 12,
    heroLevel: 20,
    dragonLevel: 5,
    militaryLevel: 3,
    seed: 123456
  };
  const first = simulateAngelDeathAttack(input);
  const second = simulateAngelDeathAttack(input);
  assert.deepEqual(first, second);
  assert.ok(first.damage > 0);
  assert.equal(first.totalTroops, 140);
  assert.ok(first.troopsLost > 0 && first.troopsLost <= 140);
  assert.ok(first.losses.militia_1 <= 100);
  assert.ok(first.losses.swordsman_2 <= 40);
});

test("Anjo da Morte rewards are monotonic by rank and include death essence", () => {
  const first = angelDeathRewardForRank(1);
  const tenth = angelDeathRewardForRank(10);
  const hundredth = angelDeathRewardForRank(100);
  const participant = angelDeathRewardForRank(101);
  assert.ok(first.gems > tenth.gems && tenth.gems > hundredth.gems);
  assert.ok(hundredth.gems > participant.gems);
  assert.ok(first.deathEssence > participant.deathEssence);
  assert.equal(ANGEL_DEATH_EVENT.key, "angel_of_death");
});


test("event rewards and lifecycle are idempotent and scheduled by the Worker", async () => {
  const worker = await readFile(new URL("../worker.js", import.meta.url), "utf8");
  const migration = await readFile(new URL("../migrations/0014_search_quality_angel_death.sql", import.meta.url), "utf8");
  assert.ok(worker.includes("async function processAngelDeathEventLifecycle"));
  assert.ok(worker.includes("await processAngelDeathEventLifecycle(env)"));
  assert.ok(worker.includes("ON CONFLICT(event_id,kingdom_id) DO NOTHING"));
  assert.ok(worker.includes("rewards_distributed_at"));
  assert.ok(migration.includes("UNIQUE(event_key,starts_at)"));
  assert.ok(migration.includes("UNIQUE(event_id,kingdom_id,request_id)"));
  assert.ok(migration.includes("UNIQUE(event_id,kingdom_id)"));
});

test("permanent troop loss is isolated to Anjo da Morte attacks", async () => {
  const worker = await readFile(new URL("../worker.js", import.meta.url), "utf8");
  const eventAttack = worker.slice(worker.indexOf("async function angelDeathEventAttack"), worker.indexOf("async function distributeAngelDeathRewards"));
  const normalBattleStart = worker.indexOf('}else if(type==="battle"){');
  const normalBattleEnd = worker.indexOf('}else if(type==="rename"){', normalBattleStart);
  const normalBattle = worker.slice(normalBattleStart, normalBattleEnd);
  assert.ok(eventAttack.includes("SET quantity=quantity-CAST"));
  assert.ok(!normalBattle.includes("SET quantity=quantity-CAST"));
  assert.ok(normalBattle.includes("SET quantity=quantity"));
  assert.ok(worker.includes('survivors[u.unit_type+":"+u.tier]=u.quantity'));
});


test("first deployment during an already-started weekend schedules the next complete event", async () => {
  const worker = await readFile(new URL("../worker.js", import.meta.url), "utf8");
  assert.ok(worker.includes("const history=await env.DB.prepare"));
  assert.ok(worker.includes("now.getTime()-Date.parse(window.startsAt)>15*60*1000"));
  assert.ok(worker.includes("getAngelDeathWeekendWindow(new Date(Date.parse(window.startsAt)+7*86400000))"));
});

test("leaderboard ties follow the same stable ordering as final reward payout", async () => {
  const worker = await readFile(new URL("../worker.js", import.meta.url), "utf8");
  assert.ok(worker.includes("last_attack_at<?"));
  assert.ok(worker.includes("kingdom_id<?"));
  assert.ok(worker.includes("ORDER BY ep.score DESC,ep.damage DESC,ep.last_attack_at ASC,ep.kingdom_id ASC"));
  assert.ok(worker.includes("ROW_NUMBER() OVER (ORDER BY ep.score DESC,ep.damage DESC,ep.last_attack_at ASC,ep.kingdom_id ASC) AS final_rank"));
  assert.ok(worker.includes("ORDER BY ranked.final_rank LIMIT 5"));
  assert.ok(worker.includes("Number(participant.final_rank)||index+1"));
});

test("successful Angel of Death attack refreshes authoritative scores despite the mutation lock", async () => {
  const client = await readFile(new URL("../events.js", import.meta.url), "utf8");
  assert.ok(client.includes("async function refresh(force=false){if(busy&&!force)return;"),
    "normal polling must pause during a mutation, while a forced post-attack refresh can run");
  assert.ok(client.includes("const generation=++refreshGeneration"),
    "every refresh has a monotonically increasing generation");
  assert.ok(client.includes("if(generation!==refreshGeneration)return;state="),
    "a slow pre-attack state response cannot overwrite fresher post-attack data");
  assert.match(client, /const resultMessage="Dano: "[\s\S]*?const refreshed=await refresh\(true\);[\s\S]*?\}catch\(error\)/,
    "after a confirmed attack, force server-state reconciliation before releasing the lock");
  assert.ok(client.includes("withEventDeadline(signal=>loadValhallaEventConfig({signal})).catch(()=>valhallaConfig)"),
    "an optional event catalog failure must not suppress the authoritative fight scoreboard");
  assert.ok(client.includes('if(!refreshed)message(resultMessage+'),
    "a confirmed attack must not look unprocessed when only post-attack refresh fails");
  assert.ok(client.includes("finally{busy=false;updateAttackButton();}"),
    "the mutation lock is always released, including after a failed refresh");
});

test("events page survives blocked localStorage and never creates a guest kingdom while recovering auth", async () => {
  const client=await readFile(new URL("../events.js",import.meta.url),"utf8");
  assert.ok(client.includes("function readEventSession()"));
  assert.match(client,/try\{const saved=localStorage\.getItem\("coi_game_token"\)/);
  assert.match(client,/try\{const saved=sessionStorage\.getItem\("coi_game_token"\)/);
  assert.ok(client.includes('account.href="/account.html"'));
  assert.ok(client.includes("Nenhuma tropa será enviada."));
  assert.ok(!client.includes('if(!token){location.replace("/kingdom.html");}'));
  assert.ok(!client.includes('request("/game/start"'));
});

test("the browser reuses a pending attack request ID after a network retry", async () => {
  const client = await readFile(new URL("../events.js", import.meta.url), "utf8");
  assert.ok(client.includes('sessionStorage.getItem("coi_angel_death_request")'));
  assert.ok(client.includes('sessionStorage.setItem("coi_angel_death_request",pendingRequestId)'));
  assert.ok(client.includes("requestId:pendingRequestId"));
  assert.ok(client.includes('sessionStorage.removeItem("coi_angel_death_request")'));
  assert.ok(client.includes('sessionStorage.getItem("coi_angel_death_units")'),
    "restore the original troops of an ambiguous previous attack");
  assert.ok(client.includes('sessionStorage.setItem("coi_angel_death_units",JSON.stringify(pendingAttackUnits))'),
    "persist the same troop payload as the idempotency key before sending");
  assert.ok(client.includes('sessionStorage.removeItem("coi_angel_death_units")'),
    "clear both only after a confirmed response");
  assert.ok(client.includes('units:pendingAttackUnits'),
    "retry must send the original army rather than new inputs with an old key");
  assert.ok(client.includes('sessionStorage.setItem("coi_angel_death_event_id",String(pendingEventId))'),
    "bind attack retries to their original event cycle");
  assert.ok(client.includes("currentEventId!==pendingEventId"),
    "never apply a previous weekend retry to a new active event");
  assert.ok(client.includes('sessionStorage.removeItem("coi_angel_death_event_id")'),
    "release event identity after success or detected rollover");
  const page = await readFile(new URL("../events.html", import.meta.url), "utf8");
  assert.ok(page.includes('id="discardPendingAttack"'), "provide explicit recovery for legacy pending requests");
  assert.ok(client.includes('const legacy=Boolean(pendingRequestId&&!pendingMatches())'),
    "unscoped legacy request IDs must never silently replay into a new weekend");
  assert.ok(client.includes('$("attack").disabled=busy||legacy'),
    "require explicit acknowledgment before creating a new attack after a legacy retry");
  assert.ok(client.includes('$("discardPendingAttack").addEventListener("click"'),
    "allow the player to discard a local retry only after a clear confirmation");
  assert.ok(client.includes("pendingOwner?.playerId===currentOwner"));
  assert.ok(client.includes("pendingOwner?.requestId===pendingRequestId"));
  assert.ok(client.includes('sessionStorage.setItem("coi_angel_death_owner",JSON.stringify(pendingOwner))'));
  assert.ok(client.includes("!sessionMatches()||(pendingRequestId&&!pendingMatches())"));
  assert.ok(client.includes("const units=pendingReplay?pendingAttackUnits:"),
    "user cannot silently change army composition for a pending idempotency key");
});




test("event page includes accessible original boss artwork and reduced-motion support", async () => {
  const html = await readFile(new URL("../events.html", import.meta.url), "utf8");
  assert.ok(html.includes('role="img" aria-label="Anjo da Morte'));
  assert.ok(html.includes("death-wing"));
  assert.ok(html.includes("death-cloak"));
  assert.ok(html.includes("prefers-reduced-motion:reduce"));
});


test("event page shows the player's Death Essence inventory balance", async () => {
  const html = await readFile(new URL("../events.html", import.meta.url), "utf8");
  const client = await readFile(new URL("../events.js", import.meta.url), "utf8");
  assert.ok(html.includes('id="myEssence"'));
  assert.ok(client.includes('item.item_key==="death_essence"'));
});


test("Anjo da Morte top rewards exceed the largest existing gem collection reward", () => {
  const first=angelDeathRewardForRank(1),second=angelDeathRewardForRank(2),third=angelDeathRewardForRank(3);
  const top10=angelDeathRewardForRank(10),top50=angelDeathRewardForRank(50),top100=angelDeathRewardForRank(100);
  const participation=angelDeathRewardForRank(101);
  assert.ok(first.gems>5000&&second.gems>5000&&third.gems>5000&&top10.gems>5000);
  assert.ok(first.gems>second.gems&&second.gems>third.gems&&third.gems>top10.gems);
  assert.ok(top10.gems>top50.gems&&top50.gems>top100.gems&&top100.gems>participation.gems);
  assert.equal(participation.gems,100);
  assert.ok(first.deathEssence>top10.deathEssence&&top10.deathEssence>participation.deathEssence);
});

test("Anjo da Morte distribui as baixas pelo exército inteiro, sem punir pilhas pequenas", () => {
  const seed = 98765;
  const singleStack = simulateAngelDeathAttack({
    army: [{ unit_type: "militia", tier: 1, quantity: 10 }],
    castleLevel: 12,
    seed
  });
  const splitStacks = simulateAngelDeathAttack({
    army: Array.from({ length: 10 }, (_, index) => ({
      unit_type: "militia",
      tier: index + 1,
      quantity: 1
    })),
    castleLevel: 12,
    seed
  });

  assert.equal(splitStacks.totalTroops, 10);
  assert.equal(splitStacks.troopsLost, singleStack.troopsLost);
  assert.equal(splitStacks.troopsLost, Math.max(1, Math.floor(splitStacks.totalTroops * splitStacks.lossRate)));
  assert.equal(
    Object.values(splitStacks.losses).reduce((total, loss) => total + loss, 0),
    splitStacks.troopsLost
  );
  assert.ok(splitStacks.troopsLost < splitStacks.totalTroops);
  assert.ok(Object.values(splitStacks.losses).every(loss => loss === 0 || loss === 1));
});

test("attack rejects missing or stale event identity before any mutation", async () => {
  const source=await readFile(new URL("../worker.js",import.meta.url),"utf8");
  const start=source.indexOf("async function angelDeathEventAttack(");
  const end=source.indexOf("async function distributeAngelDeathRewards(",start);
  assert.ok(start>=0&&end>start);
  const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
  const attack=new AsyncFunction("env","playerId","body","now","json","ANGEL_DEATH_EVENT",source.slice(start,end)+"\nreturn angelDeathEventAttack(env,playerId,body,now);");
  const reads=[];
  const db={prepare(sql){
    assert.match(sql,/^SELECT /);
    reads.push(sql);
    return {bind(){return {first:async()=>{
      if(sql.startsWith("SELECT id FROM players"))return {id:1};
      if(sql.startsWith("SELECT * FROM kingdoms"))return {id:10};
      if(sql.startsWith("SELECT id,boss_hp_remaining,status FROM world_events"))return {id:8,boss_hp_remaining:100,status:"active"};
      throw Error("Unexpected query: "+sql);
    }}}};
  },batch(){throw Error("No mutations permitted for stale event");}};
  const json=(body,status=200)=>({body,status});
  const run=body=>attack({DB:db},"one",{requestId:"11111111-1111-4111-8111-111111111111",units:{militia_1:1},...body},new Date("2026-12-26T12:00:00Z"),json,ANGEL_DEATH_EVENT);
  for(const body of [{},{eventId:null},{eventId:"8"},{eventId:0}]){
    const response=await run(body);
    assert.equal(response.status,400);
    assert.equal(response.body.code,"EVENT_ATTACK_CYCLE_REQUIRED");
  }
  assert.equal(reads.length,0);
  const response=await run({eventId:7});
  assert.equal(response.status,409);
  assert.equal(response.body.code,"EVENT_ATTACK_CYCLE_MISMATCH");
  assert.equal(reads.length,3);
  const client=await readFile(new URL("../events.js",import.meta.url),"utf8");
  assert.ok(client.includes("requestId:pendingRequestId,eventId:pendingEventId,units:pendingAttackUnits"));
});


test("actual payout SQL rolls back missed credits and finalization, and replays cannot pay twice", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const sqlite=new DatabaseSync(":memory:");
  try {
    sqlite.exec(`
      CREATE TABLE kingdoms(id INTEGER PRIMARY KEY,player_id INTEGER,food INTEGER,wood INTEGER,stone INTEGER,iron INTEGER,gold INTEGER,updated_at TEXT);
      CREATE TABLE players(id INTEGER PRIMARY KEY,gems INTEGER);
      CREATE TABLE inventory_items(kingdom_id INTEGER,item_key TEXT,quantity INTEGER,PRIMARY KEY(kingdom_id,item_key));
      CREATE TABLE world_events(id INTEGER PRIMARY KEY,event_key TEXT,status TEXT,ends_at TEXT,rewards_distributed_at TEXT);
      CREATE TABLE world_event_participants(event_id INTEGER,kingdom_id INTEGER,score INTEGER,damage INTEGER,last_attack_at TEXT);
      CREATE TABLE world_event_rewards(id INTEGER PRIMARY KEY,event_id INTEGER,kingdom_id INTEGER,rank INTEGER,score INTEGER,reward_json TEXT,paid_at TEXT,UNIQUE(event_id,kingdom_id));
      INSERT INTO kingdoms VALUES(1,11,0,0,0,0,0,NULL),(2,22,0,0,0,0,0,NULL),(3,33,0,0,0,0,0,NULL);
      INSERT INTO players VALUES(11,0),(22,0),(33,0);
      INSERT INTO world_events VALUES(1,'angel_death','active','2026-01-01T00:00:00Z',NULL);
      INSERT INTO world_event_participants VALUES(1,1,30,30,'2025-12-31'),(1,2,20,20,'2025-12-31'),(1,3,10,10,'2025-12-31');
      INSERT INTO world_event_rewards(event_id,kingdom_id,rank,score,reward_json) VALUES(1,1,1,30,'{}');
    `);
    const db={prepare(sql){return {bind(...args){return {
      async all(){return {results:sqlite.prepare(sql).all(...args)};},
      async first(){return sqlite.prepare(sql).get(...args);},
      async run(){return {success:true,meta:sqlite.prepare(sql).run(...args)};},
      execute(){const stmt=sqlite.prepare(sql);return /^SELECT /.test(sql)?{success:true,results:stmt.all(...args)}:{success:true,meta:stmt.run(...args)};}
    };}};},async batch(statements){
      sqlite.exec("BEGIN");
      try{const result=statements.map(s=>s.execute());sqlite.exec("COMMIT");return result;}
      catch(error){sqlite.exec("ROLLBACK");throw error;}
    }};
    const src=await readFile(new URL("../worker.js",import.meta.url),"utf8");
    const first=src.indexOf("async function distributeAngelDeathRewards("),last=src.indexOf("async function processDueKingdomQueues(",first);
    assert.ok(first>=0&&last>first);
    const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
    const payout=new AsyncFunction("env","eventId","now","angelDeathRewardForRank",src.slice(first,last)+"\nreturn distributeAngelDeathRewards(env,eventId,now);");
    const run=(id=1)=>payout({DB:db},id,new Date("2026-01-02T00:00:00Z"),angelDeathRewardForRank);
    const read=()=>sqlite.prepare("SELECT id,gems FROM players ORDER BY id").all().map(r=>r.gems);
    sqlite.exec("CREATE TRIGGER suppress_reward BEFORE UPDATE OF gems ON players WHEN NEW.id=33 BEGIN SELECT RAISE(IGNORE); END");
    await assert.rejects(run,/overflow/i);
    assert.deepEqual(read(),[0,0,0]);
    assert.equal(sqlite.prepare("SELECT SUM(food) AS n FROM kingdoms").get().n,0);
    assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM world_event_rewards").get().n,1);
    sqlite.exec("DROP TRIGGER suppress_reward");
    sqlite.exec("CREATE TRIGGER suppress_receipt BEFORE UPDATE OF paid_at ON world_event_rewards WHEN OLD.kingdom_id=3 BEGIN SELECT RAISE(IGNORE); END");
    await assert.rejects(run,/overflow/i);
    assert.deepEqual(read(),[0,0,0]);
    assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM inventory_items").get().n,0);
    sqlite.exec("DROP TRIGGER suppress_receipt");
    await Promise.all([run(),run()]);
    const expected=[0,angelDeathRewardForRank(2).gems,angelDeathRewardForRank(3).gems];
    assert.deepEqual(read(),expected);
    assert.equal(sqlite.prepare("SELECT paid_at FROM world_event_rewards WHERE kingdom_id=1").get().paid_at,null);
    assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM world_event_rewards WHERE paid_at='2026-01-02T00:00:00.000Z'").get().n,2);
    assert.equal(sqlite.prepare("SELECT status FROM world_events WHERE id=1").get().status,"active");
    await run();
    assert.deepEqual(read(),expected);
    assert.equal(sqlite.prepare("SELECT SUM(quantity) AS n FROM inventory_items").get().n,angelDeathRewardForRank(2).deathEssence+angelDeathRewardForRank(3).deathEssence);
    // An unresolved historic receipt must not block subsequent event cycles.
    sqlite.exec("INSERT INTO world_events VALUES(2,'angel_death','active','2026-01-01T12:00:00Z',NULL); INSERT INTO world_event_participants VALUES(2,2,10,10,'2026-01-01')");
    const lifecycle=new AsyncFunction("env","now","angelDeathRewardForRank","ensureAngelDeathWeekend","ANGEL_DEATH_EVENT",src.slice(first,last)+"\nreturn processAngelDeathEventLifecycle(env,now);");
    await lifecycle({DB:db},new Date("2026-01-02T00:00:00Z"),angelDeathRewardForRank,async()=>{}, {key:"angel_death"});
    assert.equal(sqlite.prepare("SELECT status FROM world_events WHERE id=2").get().status,"completed");
    assert.deepEqual(read(),[0,expected[1]+angelDeathRewardForRank(1).gems,expected[2]]);
  } finally {sqlite.close();}
});
