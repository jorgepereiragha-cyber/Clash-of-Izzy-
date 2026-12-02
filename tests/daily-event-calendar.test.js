import test from "node:test";
import assert from "node:assert/strict";
import {DAILY_EVENTS,dailyEventAt,dailyEventCalendar,dailyEventsPreviewEnabled,planDailyAttackBonus} from "../daily-event-calendar.js";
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
  assert.equal(dailyEventsPreviewEnabled({ENVIRONMENT:"beta",DAILY_EVENTS_PREVIEW_ENABLED:"true"}),true);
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
