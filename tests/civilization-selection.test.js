import test from "node:test";
import assert from "node:assert/strict";
import {CIVILIZATIONS,civilizationSciencePreview,CIVILIZATION_COOLDOWN_SECONDS} from "../civilization-catalog.js";
import {civilizationSelectionEnabled,selectCivilization} from "../civilization-state.js";
test("selection is isolated beta opt-in, never production",()=>{
 assert.equal(civilizationSelectionEnabled({ENVIRONMENT:"production",BETA_CIVILIZATION_SELECTION_ENABLED:"true"}),false);
 assert.equal(civilizationSelectionEnabled({ENVIRONMENT:"beta"}),false);
 assert.equal(civilizationSelectionEnabled({ENVIRONMENT:"beta",BETA_CIVILIZATION_SELECTION_ENABLED:"true"}),true);
});
test("each civilization has two original science previews with equal combined budget",()=>{
 for(const civ of CIVILIZATIONS){const rows=civilizationSciencePreview(civ.id);assert.equal(rows.length,2);assert.equal(rows.reduce((sum,r)=>sum+r.attackMax+r.defenseMax,0),3);assert.ok(rows.every(r=>r.maxLevel===10&&r.academyLevel===5));}
 assert.deepEqual(civilizationSciencePreview("constructor"),[]);
 assert.equal(CIVILIZATION_COOLDOWN_SECONDS,604800);
});
test("invalid choice, confirmation or revision never accesses database",async()=>{
 for(const body of [{civilizationId:"constructor",expectedRevision:0,confirm:true},{civilizationId:"aurendal",expectedRevision:0},{civilizationId:"aurendal",expectedRevision:-1,confirm:true}]){
  assert.equal((await selectCivilization(null,1,body)).status,400);
 }
});
test("switch uses revision, idle guards, item check and one conditional debit in a batch",async()=>{
 const sql=[];let params=[];
 const db={prepare(s){sql.push(s);return {bind(...args){params.push(args);return {first:async()=>({civilization_id:"aurendal",revision:1})};}}},async batch(){return [{meta:{changes:1}},{meta:{changes:1}},{meta:{changes:1}}];}};
 assert.equal((await selectCivilization(db,9,{civilizationId:"valeforte",expectedRevision:1,confirm:true},700000)).ok,true);
 assert.match(sql[1],/revision=\? AND civilization_id=\? AND changed_at<=\?/);
 for(const table of ["marches","resource_expeditions","rally_reinforcements","inventory_items"])assert.ok(sql[1].includes(table));
 assert.match(sql[2],/quantity=quantity-1.*changes\(\)=1/);
 assert.ok(params[1].includes(700000-604800));
});
