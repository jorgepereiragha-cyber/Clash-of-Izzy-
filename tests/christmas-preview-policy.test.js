import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {christmasSchedule,christmasPreviewEligibility,christmasStarPlan,christmasMilestonePlan} from "../christmas-preview-policy.js";
const config=JSON.parse(readFileSync(new URL("../christmas-event.json",import.meta.url),"utf8"));
const env={ENVIRONMENT:"preview",GAME_4X_SYSTEMS_ENABLED:"true",CHRISTMAS_EVENT_ENABLED:"true"};
const now="2026-12-18T21:00:00Z";
const day={dayUtc:"2026-12-18",stars:0,gifts:0,bossStarAttacks:0,missions:[],selectedMissionKeys:["treinar_tropas","expedicao","pesquisar"]};
const star=(action,changes={})=>christmasStarPlan({env,config,now,day,total:0,action,...changes});
test("calendar uses exact half-open windows including the final fractional second",()=>{
  for(const [time,earning,redemption,boss] of [
    ["2026-12-18T02:59:59.999Z",false,false,false],
    ["2026-12-18T03:00:00Z",true,true,false],
    ["2026-12-18T20:59:59.999Z",true,true,false],
    [now,true,true,true],
    ["2026-12-21T03:00:00Z",true,true,false],
    ["2026-12-25T21:00:00Z",true,true,true],
    ["2026-12-28T03:00:00Z",true,true,false],
    ["2027-01-02T02:59:59.999Z",true,true,false],
    ["2027-01-02T03:00:00Z",false,true,false],
    ["2027-01-08T03:00:00Z",false,false,false]
  ]) {const result=christmasSchedule(config,time);assert.deepEqual([result.earning,result.redemption,result.boss],[earning,redemption,boss],time)}
});
test("both string flags and isolated Preview required",()=>{
  assert.equal(christmasPreviewEligibility(env,config,now).boss,true);
  for(const e of [undefined,{...env,ENVIRONMENT:"production"},{...env,ENVIRONMENT:"beta"},{...env,CHRISTMAS_EVENT_ENABLED:false},{...env,GAME_4X_SYSTEMS_ENABLED:"false"}])
    assert.equal(christmasPreviewEligibility(e,config,now).earning,false);
});
test("missions only use selected canonical rewards and once per UTC day",()=>{
  assert.equal(star({kind:"mission",key:"treinar_tropas",stars:999}).stars,15);
  assert.equal(star({kind:"mission",key:"cacar_monstro"}).accepted,false);
  assert.equal(star({kind:"mission",key:"treinar_tropas"},{day:{...day,missions:["treinar_tropas"]}}).accepted,false);
  assert.equal(star({kind:"mission",key:"treinar_tropas"},{day:{...day,selectedMissionKeys:[]}}).accepted,false);
});
test("gift and star-bearing boss limits, invalid counters, and UTC rollover fail closed",()=>{
  assert.equal(star({kind:"gift",stars:1000}).stars,10);
  assert.equal(star({kind:"gift"},{day:{...day,gifts:5}}).accepted,false);
  assert.equal(star({kind:"boss-star"}).stars,5);
  assert.equal(star({kind:"boss-star"},{day:{...day,bossStarAttacks:1}}).accepted,false);
  assert.equal(star({kind:"gift"},{day:{...day,stars:-1}}).accepted,false);
  assert.equal(star({kind:"gift"},{now:"2026-12-19T00:00:00Z"}).accepted,false);
  assert.equal(star({kind:"monster"}).accepted,false);
});
test("daily and edition caps never allow excess and every accepted plan requires an atomic receipt",()=>{
  assert.equal(star({kind:"gift"},{day:{...day,stars:120},total:120}).accepted,false);
  assert.equal(star({kind:"gift"},{total:1870}).accepted,false);
  assert.equal(star({kind:"gift"},{total:1865}).requiresAtomicReceipt,true);
});
test("milestones remain claims-only during redemption and Lúmina is blocked while in design",()=>{
  const claim=(tier,total,claimedTiers=[],date=now)=>christmasMilestonePlan({env,config,now:date,tier,total,claimedTiers});
  assert.equal(claim(1,49),null);
  assert.equal(claim(1,50,[1]),null);
  assert.equal(claim(1,50,[],"2027-01-05T00:00:00Z").rewards.gems,100);
  assert.equal(claim(1,50,[],"2027-01-08T03:00:00Z"),null);
  assert.equal(claim(10,1200),null);
  assert.equal(config.milestones.reduce((sum,m)=>sum+m.rewards.gems,0),config.economy.totalGemsMilestones);
});
