import test from "node:test";
import assert from "node:assert/strict";
import {listKingdomResourceExpeditions} from "../resource-expeditions.js";
import {expeditionVisualRows} from "../scripts/resource-expedition-visuals.js";
import {planMarchRepresentatives} from "../scripts/march-visual-path.js";
import {worldVisualKeys} from "../scripts/world-map-visual-state.js";

const row={id:"9:request",node_id:"node_001",origin_x:20,origin_z:30,target_x:50,target_z:60,phase:"outbound",phase_started_at:100,phase_due_at:200,cargo_resource:null,cargo_amount:0,revision:1};
function dbFor(units_json){
 return {prepare(sql){
  assert.match(sql,/SELECT .*units_json/);
  assert.match(sql,/WHERE kingdom_id=\?/);
  return {bind(...args){assert.deepEqual(args,[9,10]);return {async all(){return {results:[{...row,units_json}]};}};}};
 }};
}
const state=(rows)=>({worldCoordinateSpace:"absolute-v1",resourceExpeditions:rows,territories:[]});
test("owner-scoped expedition read model carries canonical real troops into the renderer",async()=>{
 const rows=await listKingdomResourceExpeditions(dbFor('{"archer":80,"cavalry":20}'),{kingdomId:9});
 assert.deepEqual(rows[0].units,{archer:80,cavalry:20});
 const visual=expeditionVisualRows(state(rows))[0];
 assert.deepEqual(planMarchRepresentatives(visual.units_json,3),["archer","cavalry","archer"]);
 assert.notEqual(worldVisualKeys(state(rows)).marches,worldVisualKeys(state([{...rows[0],units:{mage:10}}])).marches);
});
test("malformed stored formation is not forwarded to the client",async()=>{
 for(const bad of ['{"archer":-1}','{"invented":3}','{"archer":1.5}',"invalid",null]){
  const rows=await listKingdomResourceExpeditions(dbFor(bad),{kingdomId:9});
  assert.equal(rows[0].units,null);
  assert.deepEqual(expeditionVisualRows(state(rows))[0].units_json,{});
 }
});
test("older snapshots and invalid client-side unit fields remain compatible",()=>{
 const legacy={id:"9:old",phase:"outbound",origin:{x:20,z:30},destination:{x:50,z:60},startedAt:100,dueAt:200};
 assert.deepEqual(expeditionVisualRows(state([legacy]))[0].units_json,{});
 const visual=expeditionVisualRows(state([{...legacy,units:{archer:12,unknown:9,mage:-1}}]))[0];
 assert.deepEqual(visual.units_json,{archer:12});
});
