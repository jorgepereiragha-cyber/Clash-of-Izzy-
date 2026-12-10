import assert from "node:assert/strict";
import {test} from "node:test";
import {equipmentBonuses,marchReplayResearch} from "../worker.js";

const row=(item_key,level=1,enhancement=0)=>({item_key,level,enhancement,is_locked:0});
const research=(research_key,level)=>({research_key,level});
const zeros={attack:0,defense:0,health:0,critical:0};
const verify=(rows,researchRows)=>{
  const {equipmentOnly,equipmentResearch,...aggregate}=equipmentBonuses(rows,researchRows,true);
  assert.deepEqual(aggregate,equipmentBonuses(rows,researchRows));
  assert.equal(equipmentResearch.critical,0);
  for(const stat of ["attack","defense","health"]){
    const expected=Math.min(30,Number((equipmentOnly[stat]+equipmentResearch[stat]).toFixed(2)));
    assert.ok(Math.abs(expected-aggregate[stat+"Percent"])<=0.01);
  }
  assert.equal(aggregate.criticalChancePercent,Math.min(15,equipmentOnly.critical));
  return {equipmentOnly,equipmentResearch,aggregate};
};

test("B2: no gear or gear research emits explicit numeric zero sources",()=>{
  const v=verify([],[]);
  assert.deepEqual(v.equipmentOnly,zeros);
  assert.deepEqual(v.equipmentResearch,zeros);
});

test("B2: research without equipment remains independent",()=>{
  const v=verify([], [research("gear_forging",2),research("gear_ward",4),research("gear_vitality",5),research("military",9),research("defense",8),research("imperial_attack",6)]);
  assert.deepEqual(v.equipmentOnly,zeros);
  assert.deepEqual(v.equipmentResearch,{attack:1.5,defense:3,health:2.5,critical:0});
});

test("B2: below-cap sources preserve equipment precision and sum independently",()=>{
  const v=verify([row("iron_sword",1,1)], [research("gear_forging",3)]);
  assert.equal(v.equipmentOnly.attack,1.23);
  assert.equal(v.equipmentResearch.attack,2.25);
  assert.equal(v.aggregate.attackPercent,3.48);
  assert.equal(v.equipmentOnly.critical,0.205);
});

test("B2: saturated attack preserves each nonzero source before cap",()=>{
  const rows=["mjolnir_fragment","coroa_izzy","aegis_asgard","asgardian_greaves","valkyrie_charm"].map(k=>row(k,20,10));
  const v=verify(rows,[research("gear_forging",10)]);
  assert.equal(v.aggregate.attackPercent,30);
  assert.ok(v.equipmentOnly.attack>0);
  assert.equal(v.equipmentResearch.attack,7.5);
  assert.ok(v.equipmentOnly.attack+v.equipmentResearch.attack>30);
  assert.equal(v.equipmentOnly.attack,verify(rows,[]).equipmentOnly.attack);
});

test("B2: critical includes enhancement and caps independently at 15",()=>{
  const sword=row("mjolnir_fragment",20,10);
  const v=verify([sword], [research("gear_forging",10)]);
  assert.equal(v.equipmentOnly.critical,3.85);
  assert.equal(verify([row("mjolnir_fragment",20)],[]).equipmentOnly.critical,3.08);
  // Repeated rows here exercise the limiter in isolation, not inventory eligibility.
  const saturation=verify(Array.from({length:4},()=>sword),[research("gear_forging",10)]);
  assert.equal(saturation.equipmentOnly.critical,15.4);
  assert.equal(saturation.aggregate.criticalChancePercent,15);
});

test("B2: new march gets frozen equipment research and keeps positive live research distinct",()=>{
  const equipment=verify([],[research("gear_forging",4)]).equipmentResearch;
  const imperial={attackPercent:1,defensePercent:2,healthPercent:3};
  assert.deepEqual(marchReplayResearch({equipment:[],gearResearch:[research("gear_forging",4)]},equipment,7,6,imperial),
    {equipment,frozen:{equipment:{attack:3,defense:0,health:0,critical:0}},
      live:{military:{level:7},defense:{level:6},imperialScience:imperial}});
  assert.deepEqual(marchReplayResearch(null,equipment,7,6,imperial),
    {equipment,frozen:null,live:{military:{level:7},defense:{level:6},imperialScience:imperial,equipment}});
});
