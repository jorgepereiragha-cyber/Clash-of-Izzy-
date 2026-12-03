import test from "node:test";
import assert from "node:assert/strict";
import {calculateHuntDamage,HUNT_UNIT_DAMAGE} from "../monster-hunt-policy.js";
import {HERO_TEMPLATES,getHeroCombatBonuses} from "../hero-catalog.js";
import {DRAGON_CATALOG,getDragonCombatBonuses} from "../dragon-catalog.js";

test("hunt damage retains the troop baseline and adds existing attack bonuses once",()=>{
 const unit=Object.keys(HUNT_UNIT_DAMAGE)[0],units={[unit]:100};
 const base=HUNT_UNIT_DAMAGE[unit]*100;
 assert.equal(calculateHuntDamage(units),base);
 assert.equal(calculateHuntDamage(units,{attackPercent:10},{attackPercent:20}),Math.floor(base*1.3));
 assert.equal(calculateHuntDamage(units,{defensePercent:99},{attackPercent:-10}),base);
 assert.equal(calculateHuntDamage(units,{attackPercent:Infinity},null),base);
});
test("real hero and dragon catalog bonuses change damage",()=>{
 const key=Object.keys(HERO_TEMPLATES).find(k=>HERO_TEMPLATES[k].rarity==="gold");
 const hero=getHeroCombatBonuses({hero_key:key,level:1,stars:1});
 const dragon=getDragonCombatBonuses({dragon_key:DRAGON_CATALOG[0].key,level:1,bond:1});
 const units={[Object.keys(HUNT_UNIT_DAMAGE)[0]]:100};
 const base=calculateHuntDamage(units);
 assert.ok(hero.attackPercent>0&&dragon.attackPercent>0);
 assert.ok(calculateHuntDamage(units,hero)>base);
 assert.ok(calculateHuntDamage(units,hero,dragon)>calculateHuntDamage(units,hero));
});


test("hunt preview and dispatch agree at the server's UTC rollover",async()=>{
 const {huntProgressView}=await import("../monster-hunt-state.js");
 const db={prepare(sql){return{bind(id){assert.equal(id,1);return{first:async()=>null}}}}};
 const beta={ENVIRONMENT:"beta",INVITE_ONLY:"true",DAILY_EVENTS_PREVIEW_ENABLED:"true",DAILY_PVE_ATTACK_BONUS_ENABLED:"true"};
 const units={militia:100},base=calculateHuntDamage(units);
 for(const [date,bonus] of [["2026-12-28T23:59:59Z",3],["2026-12-29T00:00:00Z",5]]){
  const now=Date.parse(date);
  const view=await huntProgressView(db,1,now/1000,beta);
  const legacy=await huntProgressView(db,1,now/1000,{...beta,ENVIRONMENT:"production"});
  assert.equal(view.attackBonusPercent,bonus);
  assert.equal(legacy.attackBonusPercent,0);
  assert.equal(view.energy,legacy.energy);
  assert.equal(calculateHuntDamage(units,{},{},{env:beta,now}),Math.floor(base*(1+view.attackBonusPercent/100)));
 }
});
