import test from "node:test";
import assert from "node:assert/strict";
import {runInNewContext} from "node:vm";
import {readFile} from "node:fs/promises";
import {expeditionVisualRows,worldRenderMarches,expeditionVisualCue} from "../scripts/resource-expedition-visuals.js";
import {worldVisualKeys,worldAbsolutePoint,worldTerritoryPoint,worldHomePosition} from "../scripts/world-map-visual-state.js";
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
 assert.deepEqual(expeditionVisualRows(state({...row,dueAt:99},{...row,origin:{x:"1000",z:20}},{...row,phase:"completed"},{...row,startedAt:0})),[]);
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
 assert.ok(gl.includes("worldRenderMarches(worldState)"));assert.ok(gl.includes("march.expeditionOrigin||visualHome()"));
 const source=gl.slice(gl.indexOf("  function updateMarchPositions("),gl.indexOf("  // Read-only projection"));
 const positions=[];
 const group={position:{set(x,y,z){positions.push([x,z]);}},rotation:{}};
 const base={startAt:100000,endAt:200000,soldiers:[],group};
 const ctx={worldState:state(row),activeMarches:[{...base,expeditionOrigin:home,expeditionTarget:node,monsterTarget:{x:96,z:80}}],territoryLookup:new Map(),
  worldAbsolutePoint,worldTerritoryPoint,visualHome:()=>worldHomePosition(ctx.worldState),marchVisualProgress,marchVisualPoint,
  worldPointVisible:()=>true,terrainHeight:()=>0,reduceMotion:true,quality:"low"};
 const update=runInNewContext(source+"\nupdateMarchPositions",ctx);
 update(150000);
 assert.deepEqual(positions.pop(),[500,10],"o destino explícito da expedição vence o alvo de monstro");
 ctx.activeMarches=[{...base,expeditionOrigin:node,expeditionTarget:home}];
 update(125000);
 assert.deepEqual(positions.pop(),[250,5],"a volta começa no nó, não no castelo");
 ctx.worldState={worldCoordinateSpace:"legacy",homeX:20,homeZ:-10};
 ctx.activeMarches=[{...base,monsterTarget:{x:30,z:0}}];
 update(150000);
 assert.deepEqual(positions.pop(),[5,5],"só o alvo absoluto de monstro é traduzido no mapa legado");
});

test("expedition map cues distinguish departure, gathering, empty and loaded return",()=>{
 assert.deepEqual(expeditionVisualCue({expeditionPhase:"outbound"}),{phase:"outbound",glyph:"◇",tint:"green",loaded:false});
 assert.equal(expeditionVisualCue({expeditionPhase:"gathering"}).tint,"gold");
 assert.equal(expeditionVisualCue({expeditionPhase:"returning",cargoAmount:0}).glyph,"↩");
 assert.equal(expeditionVisualCue({expeditionPhase:"returning",cargoAmount:5000000,cargoResource:"wood"}).glyph,"▣");
 assert.equal(expeditionVisualCue({expeditionPhase:"returning",cargoAmount:5000000,cargoResource:"unknown"}).loaded,false);
 assert.equal(expeditionVisualCue({march_type:"attack"}),null);
 const back={...row,phase:"returning",origin:node,destination:home,startedAt:200,dueAt:300};
 assert.notEqual(worldVisualKeys(state(back)).marches,worldVisualKeys(state({...back,cargoAmount:5000000,cargoResource:"wood"})).marches);
});
test("both map renderers use shared phase cues without changing authoritative state",async()=>{
 const [map,gl,html]=await Promise.all(["world-map.js","world-map-3d.js","world.html"].map(p=>readFile(new URL("../"+p,import.meta.url),"utf8")));
 assert.ok(map.includes("const cue=expeditionVisualCue(march)"));
 assert.ok(gl.includes("const cue=expeditionVisualCue(march)"));
 assert.ok(gl.includes("if(cue?.loaded)"));
 assert.ok(html.includes('data-phase="returning"'));
});
