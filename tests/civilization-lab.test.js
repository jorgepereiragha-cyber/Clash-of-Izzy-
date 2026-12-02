import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {CIVILIZATIONS,civilizationBonuses,civilizationStatPreview} from "../civilization-catalog.js";
import {simulateBattle} from "../game-adapter.js";
const base={army:[{unit_type:"swordsman",tier:2,quantity:80},{unit_type:"archer",tier:2,quantity:60}],castleLevel:8,defenderLevel:8,criticalSeed:1,roll:1};
test("five civilizations have different attack and defense with equal total budget",()=>{
 assert.equal(CIVILIZATIONS.length,5);
 assert.equal(new Set(CIVILIZATIONS.map(c=>c.id)).size,5);
 assert.equal(new Set(CIVILIZATIONS.map(c=>c.attackPercent)).size,5);
 assert.equal(new Set(CIVILIZATIONS.map(c=>c.defensePercent)).size,5);
 for(const c of CIVILIZATIONS)assert.equal(c.attackPercent+c.defensePercent,6);
 assert.deepEqual(civilizationBonuses("constructor"),{attackPercent:0,defensePercent:0});
});
test("simulation preserves default combat and ranks offensive power",()=>{
 const old=simulateBattle(base);
 assert.deepEqual(simulateBattle({...base,civilizationId:"invalid"}),old);
 for(const rulesVersion of [1,2]){
  const scores=["valeforte","saharim","celestia","drakoria","aurendal"].map(civilizationId=>simulateBattle({...base,rulesVersion,civilizationId}).attackerPower);
  assert.ok(scores.every((score,i)=>i===0||score>scores[i-1]));
 }
});
test("civilization shares the existing combined combat cap; no double stacking",()=>{
 for(const rulesVersion of [1,2]){
  const capped={...base,rulesVersion,equipmentAttackBonusPercent:30,defenseBonusPercent:30};
  for(const c of CIVILIZATIONS)assert.deepEqual(simulateBattle({...capped,civilizationId:c.id}),simulateBattle(capped));
 }
});
test("defensive specialization mitigates incoming damage compared to neutral",()=>{
 const army=[{unit_type:"militia",tier:1,quantity:200}];
 const options={...base,army,defenderLevel:20};
 const neutral=simulateBattle(options),defensive=simulateBattle({...options,civilizationId:"valeforte"});
 const hit=s=>s.log.find(x=>x.side==="defender")?.damage;
 assert.ok(hit(neutral)>0);assert.ok(hit(defensive)<hit(neutral));
});
test("laboratory does not authorize a civilization or mutate server state",async()=>{
 const [html,ui]=await Promise.all(["kingdom.html","scripts/civilization-lab.js"].map(p=>readFile(new URL("../"+p,import.meta.url),"utf8")));
 assert.match(html,/id="civilizationLab"/);assert.match(html,/civilization-lab\.js/);
 assert.match(ui,/civilizationStatPreview\(civ.id\)/);
 assert.doesNotMatch(ui,/game-adapter\.js|civilization-state\.js/);
 assert.doesNotMatch(ui,/fetch\(|localStorage|sessionStorage|runKingdomPanelAction/);
});


test("public comparison uses canonical stats and keeps server modules excluded from both bundles",async()=>{
 assert.deepEqual(civilizationStatPreview("aurendal"),{baseAttack:1000,baseIncomingDamage:1000,attack:1050,incomingDamage:990});
 assert.equal(civilizationStatPreview("valeforte").incomingDamage,950);
 assert.equal(civilizationStatPreview("celestia").attack,1030);
 assert.equal(civilizationStatPreview("constructor").attack,1000);
 for(const path of [".assetsignore",".assetsignore.beta"]){
  const excluded=(await readFile(new URL("../"+path,import.meta.url),"utf8")).split(/\r?\n/);
  for(const server of ["game-adapter.js","civilization-state.js"])assert.ok(excluded.includes(server),path+": "+server);
  for(const publicFile of ["civilization-catalog.js","scripts/civilization-lab.js"])assert.ok(!excluded.includes(publicFile),path+": "+publicFile);
 }
});
