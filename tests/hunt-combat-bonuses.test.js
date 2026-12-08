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
test("daily mission bonus adds once on top of hero and dragon bonuses",()=>{
 const unit=Object.keys(HUNT_UNIT_DAMAGE)[0],units={[unit]:100};
 const base=HUNT_UNIT_DAMAGE[unit]*100;
 assert.equal(calculateHuntDamage(units,{},{},5),Math.floor(base*1.05));
 assert.equal(calculateHuntDamage(units,{attackPercent:10},{attackPercent:20},5),Math.floor(base*1.35));
 assert.equal(calculateHuntDamage(units,{},{},0),base);
 // Extra inválido ou negativo é ignorado; nunca vem do cliente.
 assert.equal(calculateHuntDamage(units,{},{},-5),base);
 assert.equal(calculateHuntDamage(units,{},{}),base);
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
