import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {enhancedStats, enhancementLevel, enhancementCost, reinforcementSetBonus} from "../equipment-enhancement.js";
test("legendary primary attributes and all equipment levels are bounded and monotonic",async()=>{
 const w=await readFile(new URL("../worker.js",import.meta.url),"utf8");
 // The catalogue is a trusted static literal in the checked-out code, not user input.
 const data=new Function(w.slice(w.indexOf("const EQUIPMENT_CATALOG="),w.indexOf("const EQUIPMENT_PROGRESSION="))+";return EQUIPMENT_CATALOG;")();
 assert.equal(Object.keys(data).length,33);
 const max=k=>enhancedStats(data[k],data[k].maxLevel,10);
 assert.ok(max("coroa_izzy").defense>=max("runic_helm").defense);
 assert.ok(max("aegis_asgard").defense>=max("warden_plate").defense);
 assert.ok(max("asgardian_greaves").march>=max("storm_boots").march);
 assert.ok(max("valkyrie_charm").attack>=max("moon_charm").attack);
 for(const d of Object.values(data)){
  let previous=enhancedStats(d,1,0);
  for(let level=1;level<=d.maxLevel;level++){
   const now=enhancedStats(d,level,0);
   for(const key of Object.keys(now))assert.ok(Number.isFinite(now[key])&&now[key]>=previous[key]);
   assert.ok(Object.entries(enhancedStats(d,level,10)).every(([key,v])=>v>=now[key]));
   previous=now;
  }
 }
});

test("eight-slot Worker bonuses equal independent sums and preserve all existing caps",async()=>{
 const w=await readFile(new URL("../worker.js",import.meta.url),"utf8");
 const catalogue=w.slice(w.indexOf("const EQUIPMENT_CATALOG="),w.indexOf("const EQUIPMENT_PROGRESSION="));
 const functions=w.slice(w.indexOf("function equipmentBonuses("),w.indexOf("function buildEquipmentProgression("));
 const {catalog,bonuses}=new Function("enhancedStats","enhancementLevel","enhancementCost","reinforcementSetBonus",catalogue+functions+";return {catalog:EQUIPMENT_CATALOG,bonuses:equipmentBonuses};")(enhancedStats,enhancementLevel,enhancementCost,reinforcementSetBonus);
 const keys=["mjolnir_fragment","coroa_izzy","aegis_asgard","asgardian_greaves","valkyrie_charm","eldoria_royal_leggings","eldoria_royal_amulet","eldoria_royal_insignia"];
 const research=["gear_forging","gear_ward","gear_vitality","gear_logistics"].map(research_key=>({research_key,level:10}));
 for(const level of [1,10,20])for(const enhancement of [0,5,10]){
  const rows=keys.map(item_key=>({item_key,level,enhancement,is_locked:0}));
  const actual=bonuses(rows,research);
  const stats={attack:0,defense:0,health:0,resourceBonus:0,critical:0,march:0};
  for(const row of rows)for(const [key,value] of Object.entries(enhancedStats(catalog[row.item_key],level,enhancement)))stats[key]+=value;
  const reinforcement=reinforcementSetBonus(Array(5).fill(enhancement));
  const rounded=(v,cap)=>Math.min(cap,Number(v.toFixed(2)));
  assert.equal(actual.attackPercent,rounded(stats.attack/10+1+reinforcement.attackPercent+7.5,30));
  assert.equal(actual.defensePercent,rounded(stats.defense/10+1+reinforcement.defensePercent+7.5,30));
  assert.equal(actual.healthPercent,rounded(stats.health/25+0.5+reinforcement.healthPercent+5,30));
  assert.equal(actual.resourcePercent,Math.min(50,stats.resourceBonus));
  assert.equal(actual.criticalChancePercent,Math.min(15,stats.critical));
  assert.equal(actual.marchSpeedPercent,Math.min(25,stats.march+5));
  const legacy=bonuses(rows.slice(0,5),research);
  assert.deepEqual(bonuses(rows.map((row,i)=>i>=5?{...row,is_locked:1}:row),research),legacy);
  assert.equal(actual.legendarySetActive,true);
 }
 // A common piece in each additional slot must contribute before the cap is reached.
 const common=["eldoria_leather_leggings","eldoria_amber_amulet","eldoria_bronze_insignia"].map(item_key=>({item_key,level:1,enhancement:0,is_locked:0}));
 const low=bonuses(common,[]);
 assert.equal(low.attackPercent,0.3);
 assert.equal(low.defensePercent,0.3);
 assert.equal(low.healthPercent,0.32);
});
