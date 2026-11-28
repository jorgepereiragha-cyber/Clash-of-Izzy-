import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {expeditionVisualRows,worldRenderMarches} from "../scripts/resource-expedition-visuals.js";
import {worldVisualKeys} from "../scripts/world-map-visual-state.js";
import {marchVisualPoint,marchVisualProgress,marchTimestamp} from "../scripts/march-visual-path.js";
const home={x:1000,z:20},node={x:0,z:0};
const row={id:"1:request",nodeId:"node_001",phase:"outbound",origin:home,destination:node,startedAt:100,dueAt:200,cargoAmount:0};
const state=(...resourceExpeditions)=>({worldCoordinateSpace:"absolute-v1",homeX:home.x,homeZ:home.z,resourceExpeditions,marches:[{id:9,status:"completed"}]});
test("visual adapter preserves both directions, gathering position and loaded return",()=>{
 const out=expeditionVisualRows(state(row))[0];
 assert.deepEqual(out.expeditionOrigin,home);assert.deepEqual(out.expeditionTarget,node);
 assert.equal(marchVisualPoint(out.expeditionOrigin,out.expeditionTarget,marchVisualProgress(150000,marchTimestamp(out.started_at),marchTimestamp(out.arrives_at))).x,500);
 const gather=expeditionVisualRows(state({...row,phase:"gathering",origin:node,destination:node,startedAt:200,dueAt:null}))[0];
 assert.equal(gather.status,"arrived");assert.deepEqual(gather.expeditionOrigin,gather.expeditionTarget);
 const back=expeditionVisualRows(state({...row,phase:"returning",origin:node,destination:home,startedAt:200,dueAt:300,cargoAmount:5000000,cargoResource:"wood"}))[0];
 assert.equal(back.march_type,"return");assert.deepEqual(back.expeditionTarget,home);assert.equal(back.cargoAmount,5000000);
 assert.equal(worldRenderMarches(state(row)).length,2);
});
test("malformed, duplicate and legacy expedition projections are ignored",()=>{
 assert.equal(expeditionVisualRows(state(row,row)).length,1);
 assert.deepEqual(expeditionVisualRows({...state(row),worldCoordinateSpace:"legacy"}),[]);
 assert.deepEqual(expeditionVisualRows(state({...row,dueAt:99},{...row,origin:{x:"1000",z:20}},{...row,phase:"completed"})),[]);
});
test("visual keys invalidate march layer on phase and coordinate changes only",()=>{
 const a=worldVisualKeys(state(row)),b=worldVisualKeys(state({...row,phase:"returning",origin:node,destination:home,startedAt:200,dueAt:300}));
 assert.notEqual(a.marches,b.marches);
 assert.equal(a.home,b.home);assert.equal(a.features,b.features);assert.equal(a.routes,b.routes);
 assert.equal(worldVisualKeys(state(row)).marches,a.marches);
});
test("both renderers use the same expedition projection and actual route origin",async()=>{
 const [map,gl]=await Promise.all(["world-map.js","world-map-3d.js"].map(p=>readFile(new URL("../"+p,import.meta.url),"utf8")));
 assert.ok(map.includes("worldRenderMarches(visualState)"));assert.ok(map.includes("marker.dataset.originX=march.expeditionOrigin.x"));
 assert.ok(gl.includes("worldRenderMarches(worldState)"));assert.ok(gl.includes("march.expeditionOrigin||visualHome()"));assert.ok(gl.includes("march.expeditionTarget || march.monsterTarget"));
});
