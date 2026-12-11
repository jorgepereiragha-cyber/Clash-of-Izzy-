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
  assert.ok(worker.includes("INSERT OR IGNORE INTO world_event_rewards"));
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
  assert.ok(worker.includes("ORDER BY ranked.final_rank LIMIT 10"));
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

test("attack with a partial stack guards on the available quantity, not the selected quantity", async () => {
  const source=await readFile(new URL("../worker.js",import.meta.url),"utf8");
  const start=source.indexOf("async function angelDeathEventAttack(");
  const end=source.indexOf("async function distributeAngelDeathRewards(",start);
  assert.ok(start>=0&&end>start);
  const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
  const attack=new AsyncFunction(
    "env","playerId","body","now","json","ANGEL_DEATH_EVENT",
    "sameAngelDeathAttackUnits","simulateAngelDeathAttack","ensureEquipmentTables",
    "equipmentBonuses","getHeroCombatBonuses","getEquippedCastleSkinCombatBonuses","dailyMissionAttackBonus",
    source.slice(start,end)+"\nreturn angelDeathEventAttack(env,playerId,body,now);"
  );
  let batchStatements=null;
  const db={
    prepare(sql){
      return {bind(...args){
        return {sql,args,
          first:async()=>{
            if(sql.startsWith("SELECT id FROM players"))return {id:1};
            if(sql.startsWith("SELECT * FROM kingdoms"))return {id:10,castle_level:1,equipped_skin_id:null};
            if(sql.startsWith("SELECT id,boss_hp_remaining,status FROM world_events"))return {id:8,boss_hp_remaining:1000000,status:"active"};
            if(sql.startsWith("SELECT damage,score,troop_losses_json"))return null;
            if(sql.startsWith("SELECT battle_token"))return {battle_token:""};
            if(sql.startsWith("SELECT boss_hp_remaining"))return {boss_hp_remaining:999000};
            if(sql.startsWith("SELECT damage,score FROM world_event_attacks"))return {damage:10,score:10};
            return null;
          },
          all:async()=>sql.startsWith("SELECT unit_type,tier,quantity FROM army_units")
            ? {results:[{unit_type:"militia",tier:1,quantity:30}]}
            : {results:[]}
        };
      }};
    },
    batch:async(statements)=>{
      batchStatements=statements;
      return statements.map(()=>({meta:{changes:1}}));
    }
  };
  const json=(body,status=200)=>({body,status});
  const response=await attack(
    {DB:db},"one",
    {requestId:"22222222-2222-4222-8222-222222222222",eventId:8,units:{militia_1:1}},
    new Date("2026-12-26T12:00:00Z"),json,ANGEL_DEATH_EVENT,
    sameAngelDeathAttackUnits,simulateAngelDeathAttack,async()=>{},
    ()=>({attackPercent:0,defensePercent:0}),()=>({attackPercent:0,defensePercent:0}),
    async()=>({attackPercent:0,defensePercent:0}),async()=>0
  );
  assert.equal(response.status,200,JSON.stringify(response.body));
  assert.equal(response.body.success,true);
  const troopUpdate=batchStatements[1];
  const snapshot=JSON.parse(troopUpdate.args[0]);
  assert.equal(snapshot.militia_1.quantity,1,"selected quantity stays the idempotency composition");
  const expectedStacks=JSON.parse(troopUpdate.args[3]);
  assert.equal(expectedStacks.militia_1.quantity,30,"concurrency guard compares the stored stack with the full quantity read before the attack");
});

test("concurrent duplicate attacks settle boss HP and participant score exactly once", async () => {
  const {DatabaseSync}=await import("node:sqlite");
  const sqlite=new DatabaseSync(":memory:");
  sqlite.exec(`
    CREATE TABLE players(id INTEGER PRIMARY KEY,player_id TEXT);
    CREATE TABLE kingdoms(id INTEGER PRIMARY KEY,player_id INTEGER,castle_level INTEGER,equipped_skin_id INTEGER,battle_token TEXT);
    CREATE TABLE world_events(id INTEGER PRIMARY KEY,event_key TEXT,boss_hp_remaining INTEGER,status TEXT,starts_at TEXT,ends_at TEXT,boss_defeated_at TEXT);
    CREATE TABLE army_units(kingdom_id INTEGER,unit_type TEXT,tier INTEGER,quantity INTEGER);
    CREATE TABLE heroes(id INTEGER,kingdom_id INTEGER,hero_key TEXT,level INTEGER);
    CREATE TABLE hero_inventory(kingdom_id INTEGER,hero_key TEXT,rarity TEXT,stars INTEGER,level INTEGER);
    CREATE TABLE dragons(kingdom_id INTEGER,level INTEGER);
    CREATE TABLE research(kingdom_id INTEGER,research_key TEXT,level INTEGER);
    CREATE TABLE world_event_attacks(event_id INTEGER,kingdom_id INTEGER,request_id TEXT,damage INTEGER,score INTEGER,troop_losses_json TEXT,UNIQUE(event_id,kingdom_id,request_id));
    CREATE TABLE world_event_participants(event_id INTEGER,kingdom_id INTEGER,score INTEGER NOT NULL DEFAULT 0,damage INTEGER NOT NULL DEFAULT 0,attacks INTEGER NOT NULL DEFAULT 0,troops_lost INTEGER NOT NULL DEFAULT 0,first_attack_at TEXT,last_attack_at TEXT,PRIMARY KEY(event_id,kingdom_id));
    INSERT INTO players VALUES(1,'one');
    INSERT INTO kingdoms VALUES(10,1,1,NULL,'');
    INSERT INTO world_events VALUES(8,'angel_of_death',1000000,'active','2026-12-25T00:00:00.000Z','2026-12-28T00:00:00.000Z',NULL);
    INSERT INTO army_units VALUES(10,'militia',1,30);
  `);
  // Hold both batches until both requests passed the duplicate check, then
  // execute them sequentially: the exact race that double-settled before.
  let arrived=0,release;
  const gate=new Promise(resolve=>{release=resolve;});
  let gating=true;
  const db={
    prepare(sql){
      return {bind(...args){
        return {sql,args,
          first:async()=>sqlite.prepare(sql).get(...args)??null,
          all:async()=>({results:sqlite.prepare(sql).all(...args)})
        };
      }};
    },
    batch:async(statements)=>{
      if(gating){
        arrived+=1;
        if(arrived<2)await gate;else release();
      }
      sqlite.exec("BEGIN");
      try{
        const results=statements.map(statement=>{
          const info=sqlite.prepare(statement.sql).run(...statement.args);
          return {meta:{changes:Number(info.changes)}};
        });
        sqlite.exec("COMMIT");
        return results;
      }catch(error){
        sqlite.exec("ROLLBACK");
        throw error;
      }
    }
  };
  const source=await readFile(new URL("../worker.js",import.meta.url),"utf8");
  const start=source.indexOf("async function angelDeathEventAttack(");
  const end=source.indexOf("async function distributeAngelDeathRewards(",start);
  const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
  const attack=new AsyncFunction(
    "env","playerId","body","now","json","ANGEL_DEATH_EVENT",
    "sameAngelDeathAttackUnits","simulateAngelDeathAttack","ensureEquipmentTables",
    "equipmentBonuses","getHeroCombatBonuses","getEquippedCastleSkinCombatBonuses","dailyMissionAttackBonus",
    source.slice(start,end)+"\nreturn angelDeathEventAttack(env,playerId,body,now);"
  );
  const json=(body,status=200)=>({body,status});
  const run=requestId=>attack(
    {DB:db},"one",
    {requestId,eventId:8,units:{militia_1:1}},
    new Date("2026-12-26T12:00:00Z"),json,ANGEL_DEATH_EVENT,
    sameAngelDeathAttackUnits,simulateAngelDeathAttack,async()=>{},
    ()=>({attackPercent:0,defensePercent:0}),()=>({attackPercent:0,defensePercent:0}),
    async()=>({attackPercent:0,defensePercent:0}),async()=>0
  );
  const requestId="33333333-3333-4333-8333-333333333333";
  const [first,second]=await Promise.all([run(requestId),run(requestId)]);
  assert.equal(first.status,200,JSON.stringify(first.body));
  assert.equal(second.status,200,JSON.stringify(second.body));
  assert.equal([first,second].filter(response=>response.body.duplicate).length,1,
    "the losing concurrent request replays the winner's receipt");
  assert.equal(first.body.damage,second.body.damage);
  const damage=first.body.damage;
  assert.ok(damage>0);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM world_event_attacks").get().n,1);
  assert.equal(sqlite.prepare("SELECT boss_hp_remaining AS hp FROM world_events WHERE id=8").get().hp,1000000-damage,
    "boss HP is deducted exactly once");
  const participant=sqlite.prepare("SELECT score,damage,attacks,troops_lost FROM world_event_participants WHERE event_id=8 AND kingdom_id=10").get();
  assert.equal(participant.attacks,1);
  assert.equal(participant.score,damage);
  assert.equal(participant.damage,damage);
  assert.equal(participant.troops_lost,first.body.troopsLost);
  assert.equal(sqlite.prepare("SELECT quantity FROM army_units WHERE kingdom_id=10").get().quantity,30-first.body.troopsLost,
    "permanent losses are applied exactly once");
  // A later, distinct attack still accumulates on the existing participant.
  gating=false;
  const third=await run("44444444-4444-4444-8444-444444444444");
  assert.equal(third.status,200,JSON.stringify(third.body));
  const after=sqlite.prepare("SELECT score,attacks FROM world_event_participants WHERE event_id=8 AND kingdom_id=10").get();
  assert.equal(after.attacks,2);
  assert.equal(after.score,damage+third.body.damage);
  assert.equal(sqlite.prepare("SELECT boss_hp_remaining AS hp FROM world_events WHERE id=8").get().hp,1000000-damage-third.body.damage);
});

test("duplicate that reads fresh token after the winner commits replays without debiting again", async () => {
  const {DatabaseSync}=await import("node:sqlite");
  const source=await readFile(new URL("../worker.js",import.meta.url),"utf8");
  const start=source.indexOf("async function angelDeathEventAttack(");
  const end=source.indexOf("async function distributeAngelDeathRewards(",start);
  const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
  const attack=new AsyncFunction(
    "env","playerId","body","now","json","ANGEL_DEATH_EVENT",
    "sameAngelDeathAttackUnits","simulateAngelDeathAttack","ensureEquipmentTables",
    "equipmentBonuses","getHeroCombatBonuses","getEquippedCastleSkinCombatBonuses","dailyMissionAttackBonus",
    source.slice(start,end)+"\nreturn angelDeathEventAttack(env,playerId,body,now);"
  );
  const json=(body,status=200)=>({body,status});

  async function scenario(secondUnits){
    const sqlite=new DatabaseSync(":memory:");
    sqlite.exec(`
      CREATE TABLE players(id INTEGER PRIMARY KEY,player_id TEXT);
      CREATE TABLE kingdoms(id INTEGER PRIMARY KEY,player_id INTEGER,castle_level INTEGER,equipped_skin_id INTEGER,battle_token TEXT);
      CREATE TABLE world_events(id INTEGER PRIMARY KEY,event_key TEXT,boss_hp_remaining INTEGER,status TEXT,starts_at TEXT,ends_at TEXT,boss_defeated_at TEXT);
      CREATE TABLE army_units(kingdom_id INTEGER,unit_type TEXT,tier INTEGER,quantity INTEGER);
      CREATE TABLE heroes(id INTEGER,kingdom_id INTEGER,hero_key TEXT,level INTEGER);
      CREATE TABLE hero_inventory(kingdom_id INTEGER,hero_key TEXT,rarity TEXT,stars INTEGER,level INTEGER);
      CREATE TABLE dragons(kingdom_id INTEGER,level INTEGER);
      CREATE TABLE research(kingdom_id INTEGER,research_key TEXT,level INTEGER);
      CREATE TABLE world_event_attacks(event_id INTEGER,kingdom_id INTEGER,request_id TEXT,damage INTEGER,score INTEGER,troop_losses_json TEXT,UNIQUE(event_id,kingdom_id,request_id));
      CREATE TABLE world_event_participants(event_id INTEGER,kingdom_id INTEGER,score INTEGER NOT NULL DEFAULT 0,damage INTEGER NOT NULL DEFAULT 0,attacks INTEGER NOT NULL DEFAULT 0,troops_lost INTEGER NOT NULL DEFAULT 0,first_attack_at TEXT,last_attack_at TEXT,PRIMARY KEY(event_id,kingdom_id));
      INSERT INTO players VALUES(1,'one');
      INSERT INTO kingdoms VALUES(10,1,1,NULL,'');
      INSERT INTO world_events VALUES(8,'angel_of_death',1000000,'active','2026-12-25T00:00:00.000Z','2026-12-28T00:00:00.000Z',NULL);
      INSERT INTO army_units VALUES(10,'militia',1,30);
    `);
    // Pause the first request right after its duplicate check (when it reads
    // the army), let the second commit fully, then release the first so it
    // reads the winner's fresh battle_token and remaining stack.
    let armyReads=0,pausedResolve,releasePaused;
    const paused=new Promise(resolve=>{pausedResolve=resolve;});
    const releaseGate=new Promise(resolve=>{releasePaused=resolve;});
    const db={
      prepare(sql){
        return {bind(...args){
          return {sql,args,
            first:async()=>sqlite.prepare(sql).get(...args)??null,
            all:async()=>{
              if(sql.startsWith("SELECT unit_type,tier,quantity FROM army_units")){
                armyReads+=1;
                if(armyReads===1){pausedResolve();await releaseGate;}
              }
              return {results:sqlite.prepare(sql).all(...args)};
            }
          };
        }};
      },
      batch:async(statements)=>{
        sqlite.exec("BEGIN");
        try{
          const results=statements.map(statement=>{
            const info=sqlite.prepare(statement.sql).run(...statement.args);
            return {meta:{changes:Number(info.changes)}};
          });
          sqlite.exec("COMMIT");
          return results;
        }catch(error){
          sqlite.exec("ROLLBACK");
          throw error;
        }
      }
    };
    const run=units=>attack(
      {DB:db},"one",
      {requestId:"55555555-5555-4555-8555-555555555555",eventId:8,units},
      new Date("2026-12-26T12:00:00Z"),json,ANGEL_DEATH_EVENT,
      sameAngelDeathAttackUnits,simulateAngelDeathAttack,async()=>{},
      ()=>({attackPercent:0,defensePercent:0}),()=>({attackPercent:0,defensePercent:0}),
      async()=>({attackPercent:0,defensePercent:0}),async()=>0
    );
    const delayed=run(secondUnits);
    await paused;
    const winner=await run({militia_1:1});
    assert.equal(winner.status,200,JSON.stringify(winner.body));
    releasePaused();
    const late=await delayed;
    return {sqlite,winner,late};
  }

  const same=await scenario({militia_1:1});
  assert.equal(same.late.status,200,JSON.stringify(same.late.body));
  assert.equal(same.late.body.duplicate,true,"late duplicate replays the committed receipt instead of erroring");
  assert.equal(same.late.body.damage,same.winner.body.damage);
  assert.equal(same.sqlite.prepare("SELECT COUNT(*) AS n FROM world_event_attacks").get().n,1);
  assert.equal(same.sqlite.prepare("SELECT boss_hp_remaining AS hp FROM world_events WHERE id=8").get().hp,1000000-same.winner.body.damage);
  assert.equal(same.sqlite.prepare("SELECT attacks FROM world_event_participants WHERE event_id=8 AND kingdom_id=10").get().attacks,1);
  assert.equal(same.sqlite.prepare("SELECT quantity FROM army_units WHERE kingdom_id=10").get().quantity,30-same.winner.body.troopsLost,
    "late duplicate debits no troops");

  const divergent=await scenario({militia_1:2});
  assert.equal(divergent.late.status,409,JSON.stringify(divergent.late.body));
  assert.equal(divergent.late.body.code,"EVENT_ATTACK_PAYLOAD_MISMATCH");
  assert.equal(divergent.sqlite.prepare("SELECT COUNT(*) AS n FROM world_event_attacks").get().n,1);
  assert.equal(divergent.sqlite.prepare("SELECT boss_hp_remaining AS hp FROM world_events WHERE id=8").get().hp,1000000-divergent.winner.body.damage);
  assert.equal(divergent.sqlite.prepare("SELECT quantity FROM army_units WHERE kingdom_id=10").get().quantity,30-divergent.winner.body.troopsLost,
    "divergent late duplicate debits no troops");
});
