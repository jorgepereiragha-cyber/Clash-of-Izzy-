import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {runInNewContext} from "node:vm";
import {worldHomePosition,worldVisualKeys} from "../scripts/world-map-visual-state.js";

test("um mapa absoluto incompleto não redesenha o castelo na origem legada",()=>{
 const state={worldCoordinateSpace:"absolute-v1",homeX:0,homeZ:-48,territories:[{territory_kind:"throne"}]};
 assert.deepEqual(worldHomePosition(state),{x:0,z:-48});
 for(const homeX of [null,undefined,NaN,Infinity,"0",1.5,1000001]){
  assert.equal(worldHomePosition({...state,homeX}),null);
  assert.equal(worldVisualKeys({...state,homeX}),null);
 }
 // Legado: o castelo é a origem do quadro relativo (0,0) — a posição
 // absoluta do reino não desloca o marcador nem as marchas.
 assert.deepEqual(worldHomePosition({territories:state.territories,homeX:-50,homeZ:45}),{x:0,z:0});
 assert.deepEqual(worldHomePosition({territories:state.territories}),{x:0,z:0});
 assert.equal(worldHomePosition({territories:[{territory_kind:"throne",x:0,z:0,world_x:0,world_z:0}],homeX:0,homeZ:0}),null);
});

test("o cliente preserva a posição boa, suspende ordens e recupera com a próxima posição válida",async()=>{
 const source=await readFile(new URL("../world-map.js",import.meta.url),"utf8");
 const start=source.indexOf("function applyWorldState("),stop=source.indexOf("async function sendExpeditionAction(",start);
 assert.ok(start>=0&&stop>start);
 const valid={worldCoordinateSpace:"absolute-v1",kingdom:{id:7,map_x:0,map_z:-20,map_region:1},territories:[{id:1}]};
 let paints=0,buttonChecks=0,clockSyncs=0;
 const statuses=[],context={
  worldHomePosition,state:valid,mapCoordinateSyncFailed:false,worldClock:{sync:()=>clockSyncs++},
  overflowPanel:{configure(){}},mapSector:null,requestedTerritoryApplied:true,
  selectedHunt:null,selectedResourceNode:null,getSelectedTerritory:()=>({}),
  updateActionButtons:()=>buttonChecks++,renderMarches(){},renderSectorControls(){},
  render:()=>paints++,setStatus:(...args)=>statuses.push(args),token:"synthetic"
 };
 runInNewContext(source.slice(start,stop),context);
 for(let i=0;i<2;i++)assert.throws(()=>context.applyWorldState({state:{...valid,kingdom:{...valid.kingdom,map_x:null}}}),/não confirmada/);
 assert.equal(context.state,valid);
 assert.equal(context.mapCoordinateSyncFailed,true);
 assert.deepEqual([buttonChecks,paints,clockSyncs,statuses.length],[1,0,0,1]);
 const recovered={...valid,kingdom:{...valid.kingdom,map_x:19}};
 context.applyWorldState({state:recovered});
 assert.equal(context.state,recovered);
 assert.equal(context.mapCoordinateSyncFailed,false);
 assert.deepEqual([paints,clockSyncs,statuses.at(-1)[0]],[1,1,"● Reino sincronizado"]);
 for(const name of ["sendMarch","sendThroneAssault","sendExpeditionAction"]){
  const index=source.indexOf("async function "+name+"(");
  assert.match(source.slice(index,index+320),/if\s*\([^\n]*mapCoordinateSyncFailed/,name);
 }
 const scene=await readFile(new URL("../world-map-3d.js",import.meta.url),"utf8");
 assert.match(scene,/const keys = worldVisualKeys\(nextState\);\s*if\(!keys\)return;[\s\S]*worldState = nextState;/);
});
