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
