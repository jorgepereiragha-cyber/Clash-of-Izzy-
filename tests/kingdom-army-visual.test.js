import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { UNIT_STYLES, planArmyFigures, troopVisualRank } from "../scripts/kingdom-army-visual.js";
test("all 11 trainable types can appear and invalid rows never create figures", async()=>{
 const worker=await readFile(new URL("../worker.js",import.meta.url),"utf8");
 const catalog=worker.slice(worker.indexOf("const UNITS = {"),worker.indexOf("// Recebedor Pix"));
 for(const type of Object.keys(UNIT_STYLES)) assert.match(catalog,new RegExp("\\b"+type+":"));
 assert.equal(Object.keys(UNIT_STYLES).length,11);
 const rows=Object.keys(UNIT_STYLES).map(unit_type=>({unit_type,quantity:1}));
 assert.deepEqual(new Set(planArmyFigures(rows,"high").map(x=>x.type)),new Set(Object.keys(UNIT_STYLES)));
 assert.deepEqual(planArmyFigures([null,{unit_type:"constructor",quantity:10},{unit_type:"archer",quantity:Infinity},{unit_type:"mage",quantity:-1},{unit_type:"ram",quantity:0}]),[]);
});
test("formation is deterministic, representative and capped independently of army size",()=>{
 const rows=Object.keys(UNIT_STYLES).map(unit_type=>({unit_type,quantity:10000000}));
 for(const [tier,limit] of [["low",4],["balanced",8],["high",12]]){
  const a=planArmyFigures(rows,tier);
  assert.equal(a.length,limit);
  assert.deepEqual(a,planArmyFigures([...rows].reverse(),tier));
  assert.equal(new Set(a.slice(0,Math.min(limit,11)).map(x=>x.type)).size,Math.min(limit,11));
  assert.ok(a.every(x=>Number.isFinite(x.x)&&Number.isFinite(x.z)));
 }
 assert.equal(planArmyFigures([{unit_type:"archer",quantity:1}]).length,1);
});
test("procedural resources are disposed without disposing shared GLB templates",async()=>{
 const renderer=await readFile(new URL("../scripts/kingdom-3d.js",import.meta.url),"utf8");
 assert.match(renderer,/if \(instance.procedural\) disposeDetachedObject3D\(instance.root\)/);
 assert.match(renderer,/instance.mixer\?\.uncacheRoot/);
 assert.match(renderer,/createProceduralUnit\(THREE, entry.type/);
});


test("troop animation phases are stable, distinct and disabled for reduced motion",async()=>{
  const {troopAnimationPhase}=await import("../scripts/kingdom-army-visual.js");
  const phases=Array.from({length:12},(_,i)=>troopAnimationPhase(i,2));
  assert.equal(new Set(phases).size,12);
  assert.ok(phases.every(x=>x>=0&&x<2));
  assert.deepEqual(phases,Array.from({length:12},(_,i)=>troopAnimationPhase(i,2)));
  assert.equal(troopAnimationPhase(4,2,true),0);
  assert.equal(troopAnimationPhase(4,0),0);
  assert.equal(troopAnimationPhase(-1,2),0);
});


test("procedural silhouettes distinguish paired troop roles within the existing figure budget",async()=>{
 // This offline workflow deliberately has no node_modules. Record the renderer's
 // geometry/material constructor arguments without pretending to render WebGL.
 class Group {
  constructor(){this.children=[];this.userData={};}
  add(mesh){this.children.push(mesh);}
  traverse(fn){fn(this);for(const m of this.children)fn(m);}
 }
 class Material {
  constructor(options){this.color={getHex:()=>options.color};}
  dispose(){}
 }
 class Mesh {
  constructor(geometry,material){
   this.isMesh=true;this.geometry=geometry;this.material=material;this.rotation={z:0};
   let position=[];this.position={set:(...v)=>{position=v;},toArray:()=>position};
  }
 }
 const geometry=type=>class {constructor(...parameters){this.type=type;this.parameters=parameters;}dispose(){}};
 const THREE={Group,Mesh,MeshStandardMaterial:Material,BoxGeometry:geometry("box"),CylinderGeometry:geometry("cylinder"),ConeGeometry:geometry("cone")};
 const {createProceduralUnit}=await import("../scripts/kingdom-army-visual.js");
 const signature=type=>{
  const root=createProceduralUnit(THREE,type,"balanced");
  const result=JSON.stringify(root.children.map(m=>[m.geometry.type,m.geometry.parameters,m.position.toArray(),m.rotation.z,m.material.color.getHex()]));
  const materials=new Set();
  root.traverse(m=>{if(m.isMesh){m.geometry.dispose();materials.add(m.material);}});
  for(const material of materials)material.dispose();
  return result;
 };
 for(const [a,b] of [["militia","swordsman"],["archer","crossbowman"],["cavalry","knight"],["catapult","trebuchet"]])assert.notEqual(signature(a),signature(b));
});


test("real troop tiers remain distinct, class coverage and quality budgets are preserved",()=>{
 const rows=[{unit_type:"militia",tier:1,quantity:20},{unit_type:"militia",tier:19,quantity:1},{unit_type:"militia",tier:10,quantity:1},{unit_type:"archer",tier:16,quantity:2},{unit_type:"ram",tier:20,quantity:100},{unit_type:"mage",quantity:1}];
 const figures=planArmyFigures(rows,"high");
 assert.deepEqual(figures.filter(x=>x.type==="militia").slice(0,3).map(x=>x.militaryTier),[19,10,1]);
 assert.deepEqual(new Set(figures.slice(0,3).map(x=>x.type)),new Set(["militia","archer","mage"]));
 assert.ok(figures.every(x=>x.militaryTier>=1&&x.militaryTier<=19));
 assert.ok(figures.filter(x=>x.type==="mage").every(x=>x.militaryTier===1));
 assert.deepEqual(figures,planArmyFigures([...rows].reverse(),"high"));
 for(const [quality,budget] of [["low",4],["balanced",8],["high",12]]) assert.ok(planArmyFigures(rows,quality).length<=budget);
 assert.equal(new Set([1,6,11,16].map(n=>troopVisualRank(n).color)).size,4);
 assert.equal(troopVisualRank(19).tier,19);
 for(const invalid of [0,20,1.5,NaN,null])assert.equal(troopVisualRank(invalid),null);
});

test("rank marker uses the military tier in both GLB and procedural figures and owns its disposal",async()=>{
 const renderer=await readFile(new URL("../scripts/kingdom-3d.js",import.meta.url),"utf8");
 assert.match(renderer,/createTroopRankMarker\(THREE,entry\.militaryTier\)/);
 assert.match(renderer,/else if \(instance\.rankMarker\) disposeDetachedObject3D\(instance\.rankMarker\)/);
 assert.match(renderer,/militaryTier:entry\.root\.userData\.coIMilitaryTier/);
});
