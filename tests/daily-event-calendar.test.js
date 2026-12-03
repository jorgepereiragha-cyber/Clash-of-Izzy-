import test from "node:test";
import assert from "node:assert/strict";
import {DAILY_EVENTS,dailyEventAt,dailyEventCalendar,dailyEventsPreviewEnabled,dailyEventPreview,planDailyAttackBonus} from "../daily-event-calendar.js";
test("seven events rotate once per UTC day, including Sunday and year rollover",()=>{
  const week=dailyEventCalendar("2026-12-28T23:59:59.999Z");
  assert.equal(week.current.key,"ascensao_militar");
  assert.deepEqual([week.current,...week.upcoming].map(x=>x.key),DAILY_EVENTS.map(x=>x.key));
  assert.equal(dailyEventAt("2027-01-04T00:00:00Z").key,week.current.key);
  assert.notEqual(dailyEventAt("2027-01-04T00:00:00Z").instanceKey,week.current.instanceKey);
  assert.equal(dailyEventAt("2026-12-29T00:00:00Z").key,"cacada_imperial");
  assert.equal(week.current.endsAt,"2026-12-29T00:00:00.000Z");
  assert.throws(()=>dailyEventAt("invalid"));
});
test("calendar exposes no active rewards or combat grants; gate fails closed",()=>{
  assert.equal(dailyEventCalendar().rewardsEnabled,false);
  assert.equal(dailyEventCalendar().combatBonusesEnabled,false);
  for(const env of [{},{ENVIRONMENT:"production",DAILY_EVENTS_PREVIEW_ENABLED:"true"},{ENVIRONMENT:"beta",DAILY_EVENTS_PREVIEW_ENABLED:true}])
    assert.equal(dailyEventsPreviewEnabled(env),false);
  assert.equal(dailyEventsPreviewEnabled({ENVIRONMENT:"beta",INVITE_ONLY:"true",DAILY_EVENTS_PREVIEW_ENABLED:"true"}),true);
});
test("attack planning obeys 30 percent cap, scope, and explicit switch",()=>{
  for(const event of [dailyEventCalendar("2026-12-28"),dailyEventCalendar("2026-12-29")]){
    const now=event.current.startsAt;
    for(const scope of ["pvp","rally","throne","unknown"])assert.equal(planDailyAttackBonus({basePercent:10,scope,now,enabled:true}).extraPercent,0);
    assert.equal(planDailyAttackBonus({basePercent:10,scope:"pve",now}).extraPercent,0);
    assert.equal(planDailyAttackBonus({basePercent:10,scope:"pve",now,enabled:true}).extraPercent,event.current.attackBonusPercent);
    assert.equal(planDailyAttackBonus({basePercent:29,scope:"pve",now,enabled:true}).totalPercent,30);
  }
  for(const basePercent of [-1,31,NaN,Infinity,"10"])assert.throws(()=>planDailyAttackBonus({basePercent,scope:"pve",enabled:true}));
});

test("Worker exposes the calendar only to authenticated, invited beta sessions; never grants rewards", async () => {
  const { default: worker } = await import("../worker.js");
  const { createHmac } = await import("node:crypto");
  const secret = "synthetic-calendar-route-secret";
  const identity = Buffer.from(JSON.stringify({scope:"game",sub:"qa-calendar",exp:Math.floor(Date.now()/1000)+300})).toString("base64url");
  const session = identity+"."+createHmac("sha256",secret).update(identity).digest("base64url");
  const writes=[];
  const db = {
    prepare(raw) {
      const query=raw.trim();
      return {bind(...params) {
        return {
          async first() {
            if (query.startsWith("SELECT 1 AS permitted FROM beta_access_sessions")) return {permitted:1};
            if (query.startsWith("SELECT COALESCE(a.session_version")) {assert.equal(params[0],"qa-calendar");return {version:null};}
            if (query.startsWith("INSERT INTO api_rate_limits")) {writes.push("rate");return {request_count:1,window_started_at:params[1]};}
            if (query.startsWith("SELECT id FROM world_events WHERE event_key=? AND starts_at=?")) return {id:1};
            if (query.startsWith("SELECT id,event_key,starts_at,ends_at,status,boss_hp_total")) return null;
            if (query.includes("JOIN kingdom_queues q") || query.includes("JOIN resource_expeditions e") || query.includes("JOIN monster_hunt_marches h") || query.includes("JOIN world_event_participants ep") || query.includes("JOIN kingdom_events ke") || query.includes("JOIN resource_ledger l")) {assert.equal(params[0],"qa-calendar");return {completed:1};}
            throw new Error("Unexpected read: "+query);
          },
          async run() {
            if (query.startsWith("INSERT OR IGNORE INTO world_events")) writes.push("weekend-seed");
            else if (query.startsWith("UPDATE world_events SET status='active'")) writes.push("weekend-status");
            else throw new Error("Unexpected game mutation: "+query);
            return {meta:{changes:0}};
          }
        };
      }};
    },
  };
  const beta={ENVIRONMENT:"beta", INVITE_ONLY:"true", DAILY_EVENTS_PREVIEW_ENABLED:"true"};
  async function request(flags, {invite=true,auth=true}={}) {
    writes.length=0;
    const headers={Accept:"application/json"};
    if (auth) headers.Authorization="Bearer "+session;
    if (invite) headers.Cookie="__Host-izzy_beta="+"b".repeat(64);
    const response=await worker.fetch(new Request("https://eldoria.test/api/game/event",{headers}),{DB:db,SESSION_SECRET:secret,...flags});
    assert.equal(response.headers.get("Cache-Control"),"no-store");
    return {status:response.status,body:await response.json(),writes:[...writes]};
  }
  const baseline={event:null,participant:null,leaderboard:[]};
  const unchanged={status:200,body:baseline,writes:["rate","weekend-seed","weekend-status"]};
  assert.deepEqual(await request({ENVIRONMENT:"production",DAILY_EVENTS_PREVIEW_ENABLED:"true"}),unchanged);
  assert.deepEqual(await request({...beta,DAILY_EVENTS_PREVIEW_ENABLED:"false"}),unchanged);
  for (const [options,status] of [[{invite:false},403],[{auth:false},401]]) {
    const denied=await request(beta,options);
    assert.equal(denied.status,status);
    assert.equal(Object.hasOwn(denied.body,"dailyCalendar"),false);
    assert.deepEqual(denied.writes,[]);
  }
  const enabled=await request(beta);
  assert.equal(enabled.status,200);
  const {dailyCalendar,...legacy}=enabled.body;
  assert.deepEqual(legacy,baseline);
  assert.equal(dailyCalendar.rewardsEnabled,false);
  assert.equal(dailyCalendar.combatBonusesEnabled,false);
  assert.equal(new Set([dailyCalendar.current,...dailyCalendar.upcoming].map(event=>event.instanceKey)).size,7);
  assert.deepEqual(enabled.writes,unchanged.writes);
});

test("daily objective uses only settled owner-specific training or research inside the UTC window", async t=>{
  const {DatabaseSync}=await import("node:sqlite");
  const db=new DatabaseSync(":memory:");
  t.after(()=>db.close());
  db.exec(`CREATE TABLE players(id INTEGER,player_id TEXT);
    CREATE TABLE kingdoms(id INTEGER,player_id INTEGER);
    CREATE TABLE kingdom_queues(id INTEGER,kingdom_id INTEGER,queue_type TEXT,status TEXT,completed_at TEXT,completion_token TEXT);
    INSERT INTO players VALUES(1,'one'),(2,'two');
    INSERT INTO kingdoms VALUES(10,1),(20,2);`);
  let queries=0;
  const env={ENVIRONMENT:"beta",INVITE_ONLY:"true",DAILY_EVENTS_PREVIEW_ENABLED:"true",DB:{prepare(sql){
    queries++;
    assert.match(sql,/^SELECT /);
    return {bind(...params){return {first:async()=>db.prepare(sql).get(...params)||null};}};
  }}};
  const insert=db.prepare("INSERT INTO kingdom_queues VALUES(?,?,?,?,?,?)");
  const monday="2026-12-28T12:00:00Z", thursday="2026-12-31T12:00:00Z";
  const status=async(owner,when)=>(await dailyEventPreview(env,owner,when)).progress?.status;
  assert.equal(await dailyEventPreview({...env,ENVIRONMENT:"production"},"one",monday),null);
  assert.equal(queries,0);
  insert.run(1,20,"training","completed","2026-12-28T00:00:00.000Z","other");
  insert.run(2,10,"training","completed","2026-12-27T23:59:59.999Z","previous");
  insert.run(3,10,"training","completed","2026-12-29T00:00:00.000Z","next");
  insert.run(4,10,"training","running","2026-12-28T00:00:00.000Z",null);
  insert.run(5,10,"training","completed","2026-12-28T00:00:00.000Z",null);
  insert.run(6,10,"research","completed","2026-12-28T00:00:00.000Z","wrong-type");
  insert.run(9,10,"training","completed","2026-12-28T12:00:00.001Z","future-training");
  insert.run(10,10,"research","completed","2026-12-31T12:00:00.001Z","future-research");
  assert.equal(await status("one",monday),"pending");
  assert.equal(await status("two",monday),"completed");
  insert.run(7,10,"training","completed","2026-12-28T12:00:00.000Z","settled");
  const first=await dailyEventPreview(env,"one",monday);
  assert.equal(first.progress.status,"completed");
  assert.equal(first.progress.instanceKey,first.current.instanceKey);
  assert.deepEqual(await dailyEventPreview(env,"one",monday),first);
  assert.equal(first.combatBonusesEnabled,false);
  assert.equal(first.rewardsEnabled,false);
  assert.equal(await status("one",thursday),"pending");
  insert.run(8,10,"research","completed","2026-12-31T12:00:00.000Z","tech");
  assert.equal(await status("one",thursday),"completed");
  const unavailable=await dailyEventPreview({...env,DB:{prepare(){throw Error("test D1 outage");}}},"one",monday);
  assert.equal(unavailable.progress.status,"unavailable");
  assert.equal(unavailable.combatBonusesEnabled,false);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM kingdom_queues").get().n,10);
});

test("Expedição Real uses only owner-specific settled loaded returns within the effective UTC day",async t=>{
  const {DatabaseSync}=await import("node:sqlite");
  const {readFile}=await import("node:fs/promises");
  const db=new DatabaseSync(":memory:");
  t.after(()=>db.close());
  db.exec(`CREATE TABLE players(id INTEGER PRIMARY KEY,player_id TEXT);
    CREATE TABLE kingdoms(id INTEGER PRIMARY KEY,player_id INTEGER);
    CREATE TABLE resource_nodes(id TEXT PRIMARY KEY);
    INSERT INTO players VALUES(1,'one'),(2,'two');
    INSERT INTO kingdoms VALUES(10,1),(20,2);
    INSERT INTO resource_nodes VALUES('node_001');`);
  db.exec(await readFile(new URL("../migrations/0051_resource_expeditions.sql",import.meta.url),"utf8"));
  const insert=db.prepare(`INSERT INTO resource_expeditions(id,kingdom_id,node_id,request_id,units_json,origin_x,origin_z,target_x,target_z,phase,phase_started_at,phase_due_at,cargo_resource,cargo_amount)
    VALUES(?,?,'node_001',?,'{}',0,0,1,1,?,?,?,?,?)`);
  const start=Date.parse("2026-12-30T00:00:00Z")/1000, end=start+86400;
  let reads=0;
  const env={ENVIRONMENT:"beta",INVITE_ONLY:"true",DAILY_EVENTS_PREVIEW_ENABLED:"true",DB:{prepare(sql){
    reads++;assert.match(sql,/^SELECT /);
    return {bind(...params){return {first:async()=>db.prepare(sql).get(...params)||null};}};
  }}};
  const now="2026-12-30T12:00:00Z";
  const status=async(owner)=>(await dailyEventPreview(env,owner,now)).progress.status;
  insert.run("other",20,"other","completed",start,null,"food",100);
  insert.run("previous",10,"previous","completed",start-1,null,"food",100);
  insert.run("next",10,"next","completed",end,null,"food",100);
  insert.run("empty",10,"empty","completed",start,null,null,0);
  insert.run("returning",10,"returning","returning",start,start+100,"wood",100);
  insert.run("cancelled",10,"cancelled","cancelled",start,null,null,0);
  insert.run("future",10,"future","completed",start+43201,null,"wood",100);
  assert.equal(await status("one"),"pending");
  assert.equal(await status("two"),"completed");
  insert.run("loaded",10,"loaded","completed",start+43200,null,"wood",100);
  const result=await dailyEventPreview(env,"one",now);
  assert.equal(result.progress.status,"completed");
  assert.equal(result.progress.instanceKey,result.current.instanceKey);
  assert.deepEqual(await dailyEventPreview(env,"one",now),result);
  assert.equal(result.rewardsEnabled,false);
  assert.equal(result.combatBonusesEnabled,false);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM resource_expeditions").get().n,8);
  assert.equal(reads,4);
});

test("Caçada Imperial counts only the owner's atomically settled victories inside the UTC day",async t=>{
  const {DatabaseSync}=await import("node:sqlite");
  const db=new DatabaseSync(":memory:");
  t.after(()=>db.close());
  db.exec(`CREATE TABLE players(id INTEGER PRIMARY KEY,player_id TEXT);
    CREATE TABLE kingdoms(id INTEGER PRIMARY KEY,player_id INTEGER);
    CREATE TABLE marches(id INTEGER PRIMARY KEY,kingdom_id INTEGER,status TEXT,resolved_at TEXT,resolution_token TEXT);
    CREATE TABLE monster_hunt_marches(march_id INTEGER PRIMARY KEY,outcome TEXT,damage_dealt INTEGER);
    INSERT INTO players VALUES(1,'one'),(2,'two');
    INSERT INTO kingdoms VALUES(10,1),(20,2);`);
  const env={ENVIRONMENT:"beta",INVITE_ONLY:"true",DAILY_EVENTS_PREVIEW_ENABLED:"true",DB:{prepare(sql){
    assert.match(sql,/^SELECT /);
    return {bind(...args){return {first:async()=>db.prepare(sql).get(...args)||null};}};
  }}};
  const start="2026-12-29T00:00:00.000Z",end="2026-12-30T00:00:00.000Z";
  const now="2026-12-29T12:00:00Z";
  const add=(id,owner,status,when,token,outcome,damage)=>{
    db.prepare("INSERT INTO marches VALUES(?,?,?,?,?)").run(id,owner,status,when,token);
    db.prepare("INSERT INTO monster_hunt_marches VALUES(?,?,?)").run(id,outcome,damage);
  };
  const status=async owner=>(await dailyEventPreview(env,owner,now)).progress.status;
  add(1,20,"completed",start,"other","victory",10);
  add(2,10,"completed","2026-12-28T23:59:59.999Z","previous","victory",10);
  add(3,10,"completed",end,"next","victory",10);
  add(4,10,"completed",start,"wounded","wounded",5);
  add(5,10,"completed",start,null,"victory",10);
  add(6,10,"marching",start,"not-settled","victory",10);
  add(7,10,"completed",start,"zero","victory",0);
  add(8,10,"completed",start,"unavailable","unavailable",0);
  add(10,10,"completed","2026-12-29T12:00:00.001Z","future","victory",10);
  assert.equal(await status("one"),"pending");
  assert.equal(await status("two"),"completed");
  add(9,10,"completed","2026-12-29T12:00:00.000Z","victory","victory",10);
  const result=await dailyEventPreview(env,"one",now);
  assert.equal(result.progress.status,"completed");
  assert.equal(result.progress.instanceKey,result.current.instanceKey);
  assert.deepEqual(await dailyEventPreview(env,"one",now),result);
  assert.equal(result.rewardsEnabled,false);
  assert.equal(result.combatBonusesEnabled,false);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM marches").get().n,10);
});

test("Sunday counts only this weekend's defeated boss and the player's settled contribution", async t=>{
 const {DatabaseSync}=await import("node:sqlite");
 const db=new DatabaseSync(":memory:");t.after(()=>db.close());
 db.exec(`CREATE TABLE players(id INTEGER,player_id TEXT);
 CREATE TABLE kingdoms(id INTEGER,player_id INTEGER);
 CREATE TABLE world_events(id INTEGER,event_key TEXT,starts_at TEXT,ends_at TEXT,boss_hp_remaining INTEGER,boss_defeated_at TEXT);
 CREATE TABLE world_event_participants(event_id INTEGER,kingdom_id INTEGER,attacks INTEGER,damage INTEGER);
 INSERT INTO players VALUES(1,'contributor'),(2,'other'),(3,'no-damage');
 INSERT INTO kingdoms VALUES(10,1),(20,2),(30,3);
 INSERT INTO world_events VALUES(1,'angel_of_death','2026-12-18T21:00:00.000Z','2026-12-21T03:00:00.000Z',0,'2026-12-20T10:00:00.000Z'),
 (2,'angel_of_death','2026-12-25T21:00:00.000Z','2026-12-28T03:00:00.000Z',500,NULL);
 INSERT INTO world_event_participants VALUES(1,10,1,20),(2,10,2,20),(2,30,1,0);`);
 const env={ENVIRONMENT:"beta",INVITE_ONLY:"true",DAILY_EVENTS_PREVIEW_ENABLED:"true",DB:{prepare(sql){
  assert.match(sql,/^SELECT /);
  return {bind(...args){return {first:async()=>db.prepare(sql).get(...args)||null}}};
 }}};
 const sunday="2026-12-27T12:00:00.000Z";
 const preview=(player,now=sunday)=>dailyEventPreview(env,player,now);
 assert.equal((await preview("contributor")).progress.status,"pending");
 db.exec("UPDATE world_events SET boss_hp_remaining=0,boss_defeated_at='2026-12-27T18:00:00.000Z' WHERE id=2");
 assert.equal((await preview("contributor")).progress.status,"pending");
 db.exec("UPDATE world_events SET boss_defeated_at='2026-12-26T22:00:00.000Z' WHERE id=2");
 const counted=await preview("contributor");
 assert.equal(counted.progress.status,"completed");
 assert.deepEqual(await preview("contributor"),counted);
 assert.equal(counted.combatBonusesEnabled,false);
 assert.equal(counted.rewardsEnabled,false);
 assert.equal((await preview("other")).progress.status,"pending");
 assert.equal((await preview("no-damage")).progress.status,"pending");
 assert.equal((await preview("contributor","2027-01-03T12:00:00.000Z")).progress.status,"pending");
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM world_event_participants").get().n,3);
});

test("Friday and Saturday read committed owner-specific records without carrying progress across rollover",async t=>{
  const {DatabaseSync}=await import("node:sqlite");
  const db=new DatabaseSync(":memory:"); t.after(()=>db.close());
  db.exec(`CREATE TABLE players(id INTEGER PRIMARY KEY,player_id TEXT);
    CREATE TABLE kingdoms(id INTEGER PRIMARY KEY,player_id INTEGER);
    CREATE TABLE kingdom_events(kingdom_id INTEGER,event_type TEXT,created_at TEXT);
    CREATE TABLE resource_ledger(kingdom_id INTEGER,resource TEXT,amount INTEGER,reason TEXT,created_at TEXT);
    INSERT INTO players VALUES(1,'one'),(2,'two');
    INSERT INTO kingdoms VALUES(10,1),(20,2);
    INSERT INTO kingdom_events VALUES(20,'hero_trained','2026-12-25 00:00:00'),
      (10,'hero_trained','2026-12-24 23:59:59'),(10,'equipment_upgraded','2026-12-26 00:00:00'),
      (10,'hero_star_evolved','2026-12-25 17:00:00'),(10,'alliance_help','2026-12-25 01:00:00');
    INSERT INTO resource_ledger VALUES(20,'food',-100,'doação para aliança','2026-12-26 00:00:00'),
      (10,'food',-100,'doação para aliança','2026-12-25 23:59:59'),
      (10,'food',-100,'doação para aliança','2026-12-27 00:00:00'),
      (10,'food',-100,'doação para aliança','2026-12-26 17:00:00'),
      (10,'food',100,'doação para aliança','2026-12-26 01:00:00'),
      (10,'food',-100,'outro débito','2026-12-26 01:00:00');`);
  const env={ENVIRONMENT:"beta",INVITE_ONLY:"true",DAILY_EVENTS_PREVIEW_ENABLED:"true",DB:{prepare(sql){
    assert.match(sql,/^SELECT /);
    return {bind(...args){return {first:async()=>db.prepare(sql).get(...args)||null}}};
  }}};
  const friday="2026-12-25T12:00:00.000Z",saturday="2026-12-26T12:00:00.000Z";
  for(const date of [friday,saturday]){
    assert.equal((await dailyEventPreview(env,"one",date)).progress?.status,"pending");
    assert.equal((await dailyEventPreview(env,"two",date)).progress?.status,"completed");
  }
  db.exec(`INSERT INTO kingdom_events VALUES(10,'equipment_upgraded','2026-12-25 00:00:00');
    INSERT INTO resource_ledger VALUES(10,'wood',-100,'doação para aliança','2026-12-26 00:00:00');`);
  for(const date of [friday,saturday]){
    const result=await dailyEventPreview(env,"one",date);
    assert.equal(result.progress.status,"completed");
    assert.equal(result.progress.instanceKey,result.current.instanceKey);
    assert.deepEqual(await dailyEventPreview(env,"one",date),result);
    assert.equal(result.rewardsEnabled,false);
    assert.equal(result.combatBonusesEnabled,false);
    assert.equal((await dailyEventPreview(env,"one",new Date(Date.parse(date)+7*86400000))).progress.status,"pending");
  }
  // The server also journals successful equipment reinforcement separately.
  db.exec("UPDATE kingdom_events SET event_type='equipment_enhanced' WHERE kingdom_id=10 AND created_at='2026-12-25 00:00:00'");
  assert.equal((await dailyEventPreview(env,"one",friday)).progress.status,"completed");
  assert.equal((await dailyEventPreview(env,"one",new Date(Date.parse(friday)+7*86400000))).progress.status,"pending");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM kingdom_events").get().n,6);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM resource_ledger").get().n,7);
});


test("territory daily attack is opt-in, invited beta only, and uses UTC resolution time",async()=>{
  const {territoryDailyAttackBonus}=await import("../daily-event-calendar.js");
  const env={ENVIRONMENT:"beta",INVITE_ONLY:"true",DAILY_EVENTS_PREVIEW_ENABLED:"true",DAILY_PVE_ATTACK_BONUS_ENABLED:"true"};
  const monday="2026-12-28T23:59:59.999Z",tuesday="2026-12-29T00:00:00Z";
  assert.equal(territoryDailyAttackBonus(env,monday).extraPercent,3);
  assert.equal(territoryDailyAttackBonus(env,tuesday).extraPercent,5);
  assert.notEqual(territoryDailyAttackBonus(env,monday).instanceKey,territoryDailyAttackBonus(env,tuesday).instanceKey);
  for(const key of Object.keys(env))assert.equal(territoryDailyAttackBonus({...env,[key]:"false"},tuesday).extraPercent,0);
  assert.equal(territoryDailyAttackBonus({...env,ENVIRONMENT:"production"},tuesday).extraPercent,0);
});
test("daily bonus respects the existing aggregate attack cap for both battle rules",async()=>{
  const {simulateBattle}=await import("../game-adapter.js");
  for(const rulesVersion of [1,2]){
    const options={rulesVersion,army:[{unit_type:"militia",tier:1,quantity:1000}],castleLevel:1,defenderLevel:1,roll:1,criticalSeed:17};
    const baseline=simulateBattle(options);
    assert.deepEqual(simulateBattle({...options,dailyAttackBonusPercent:0}),baseline);
    assert.ok(simulateBattle({...options,dailyAttackBonusPercent:5}).attackerPower>baseline.attackerPower);
    const capped=simulateBattle({...options,equipmentAttackBonusPercent:30});
    assert.equal(simulateBattle({...options,equipmentAttackBonusPercent:28,dailyAttackBonusPercent:5}).attackerPower,capped.attackerPower);
    assert.deepEqual(simulateBattle({...options,equipmentAttackBonusPercent:30,dailyAttackBonusPercent:5}),capped);
    assert.deepEqual(simulateBattle({...options,dailyAttackBonusPercent:100}),simulateBattle({...options,dailyAttackBonusPercent:5}));
  }
});
test("only neutral territory PvE connects the daily bonus and records it for replay",async()=>{
  const {readFile}=await import("node:fs/promises");
  const worker=await readFile(new URL("../worker.js",import.meta.url),"utf8");
  assert.equal((worker.match(/dailyAttackBonusPercent:dailyAttack\.extraPercent/g)||[]).length,1);
  const branch=worker.slice(worker.indexOf('if(m.march_type==="attack"&&!m.monster_id)'),worker.indexOf('settlement=planTierSettlement(army,simulation.troopResults)'));
  assert.ok(branch.includes('target.owner_kingdom_id==null'));
  assert.ok(branch.includes('target.territory_kind!=="throne"'));
  assert.ok(branch.includes('territoryDailyAttackBonus(env,resolvedAt)'));
  assert.ok(branch.includes('daily_attack:dailyAttack'));
});

test("daily PvE bonus requires all four server flags and never reduces existing damage", async()=>{
 const {dailyPveBonusEnabled,dailyPveAttackPercent}=await import("../daily-event-calendar.js");
 const {calculateHuntDamage}=await import("../monster-hunt-policy.js");
 const beta={ENVIRONMENT:"beta",INVITE_ONLY:"true",DAILY_EVENTS_PREVIEW_ENABLED:"true",DAILY_PVE_ATTACK_BONUS_ENABLED:"true"};
 for(const patch of [{ENVIRONMENT:"production"},{INVITE_ONLY:"false"},{DAILY_EVENTS_PREVIEW_ENABLED:"false"},{DAILY_PVE_ATTACK_BONUS_ENABLED:"false"},{DAILY_PVE_ATTACK_BONUS_ENABLED:true}]){
   const env={...beta,...patch};
   assert.equal(dailyPveBonusEnabled(env),false);
   assert.equal(dailyPveAttackPercent(env,10,"2026-12-29T00:00:00Z"),10);
 }
 assert.equal(dailyPveBonusEnabled(beta),true);
 for(let i=0;i<7;i++){
   const now=Date.UTC(2026,11,28+i);
   const bonus=DAILY_EVENTS[i].attackBonusPercent;
   assert.equal(dailyPveAttackPercent(beta,0,now),bonus);
   assert.equal(dailyPveAttackPercent(beta,29,now),30);
   assert.equal(dailyPveAttackPercent(beta,35,now),35);
   const units={militia:30};
   const damage=calculateHuntDamage(units);
   assert.equal(calculateHuntDamage(units,{},{},{env:beta,now}),Math.floor(damage*(1+bonus/100)));
   assert.equal(calculateHuntDamage(units,{attackPercent:35},{},{env:beta,now}),calculateHuntDamage(units,{attackPercent:35}));
 }
 assert.equal(dailyPveAttackPercent(beta,0,"2026-12-28T23:59:59.999Z"),3);
 assert.equal(dailyPveAttackPercent(beta,0,"2026-12-29T00:00:00Z"),5);
 const preview=await dailyEventPreview({...beta,DB:{prepare(){return {bind(){return {first:async()=>null}}}}}},"qa","2026-12-29T00:00:00Z");
 assert.equal(preview.combatBonusesEnabled,true);
 assert.equal(preview.rewardsEnabled,false);
});
