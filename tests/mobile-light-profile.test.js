import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {runInNewContext} from "node:vm";
import {selectKingdomQualityProfile,calculateKingdomPixelRatio} from "../scripts/kingdom-quality.js";
const mid={deviceMemory:6,hardwareConcurrency:8,maxTextureSize:4096,viewportWidth:390};
const strong={deviceMemory:8,hardwareConcurrency:8,maxTextureSize:8192,viewportWidth:390};
test("automatic mobile starts lighter without changing desktop or manually selected safe tiers",()=>{
 for(const [device,desktopTier,mobileTier] of [[mid,"balanced","low"],[strong,"high","balanced"]]){
  assert.equal(selectKingdomQualityProfile(device).tier,desktopTier);
  const mobile=selectKingdomQualityProfile({...device,mobilePerformanceMode:true});
  assert.equal(mobile.tier,mobileTier);
  assert.equal(mobile.shadows,false);
  assert.ok(mobile.pixelRatioCap<selectKingdomQualityProfile(device).pixelRatioCap);
  assert.ok(calculateKingdomPixelRatio({width:390,height:740,devicePixelRatio:3,profile:mobile})<=mobile.pixelRatioCap);
 }
 assert.equal(selectKingdomQualityProfile({...strong,mobilePerformanceMode:true,preferredTier:"high"}).tier,"high");
 assert.equal(selectKingdomQualityProfile({...mid,mobilePerformanceMode:true,preferredTier:"balanced"}).tier,"balanced");
 assert.equal(selectKingdomQualityProfile({...strong,mobilePerformanceMode:true,preferredTier:"high",saveData:true}).tier,"low");
});
test("city and world pass touch-first policy; world binds actual shadow work to the budget",async()=>{
 const [city,map]=await Promise.all(["scripts/kingdom-3d.js","world-map-3d.js"].map(p=>readFile(new URL("../"+p,import.meta.url),"utf8")));
 assert.ok(city.includes('mobilePerformanceMode: window.matchMedia?.("(pointer: coarse)")?.matches === true'));
 assert.ok(map.includes('const mobilePerformanceMode = window.matchMedia?.("(pointer: coarse)")?.matches === true'));
 assert.ok(map.includes('preferredTier:preference,mobilePerformanceMode'));
 assert.ok(map.includes('antialias: mobilePerformanceMode ? quality === "high" : quality !== "low"'));
 assert.ok(map.includes("renderer.getContext().getContextAttributes()?.antialias"));
 assert.ok(map.includes("staticFramesSkipped, renderCount, projectionWrites, actualAntialias"));
 assert.ok(map.includes('worldSunLight.castShadow = renderer.shadowMap.enabled'));
});


test("unchanged static world refreshes skip GPU drawing while preserving HTML projection",async()=>{
 const map=await readFile(new URL("../world-map-3d.js",import.meta.url),"utf8");
 const state=map.slice(map.indexOf("function setWorldState("),map.indexOf("function resize()"));
 assert.ok(state.includes("homeVisibilityChanged"));
 assert.ok(state.includes("else if(sceneChanged||activeMarches.length)draw()"));
 assert.match(state,/staticFramesSkipped\+\+;\s*projectTerritories\(\)/);
 assert.ok(map.includes("staticFramesSkipped,"));
});

// Execute the actual projection function with a small scene/DOM double. The
// Chromium/physical-device test still needs to validate real CSS and WebGL.
test("projection avoids redundant DOM writes and positions replacement buttons",async()=>{
 const map=await readFile(new URL("../world-map-3d.js",import.meta.url),"utf8");
 const source=map.slice(map.indexOf("  function projectTerritories()"),map.indexOf("  function draw()"));
 let writes=0;
 const newButton=()=>({style:new Proxy({}, {set(target,key,value){writes++;target[key]=value;return true;}})});
 const first=newButton(), replacement=newButton();
 const point={set(x,y,z){this.x=x;this.y=z;return this;},project(){return this;}};
 const ctx={disposed:false,contextLost:false,camera:{},renderer:{},host:{clientWidth:400,clientHeight:600},
  worldState:{kingdomId:1,territories:[{id:1,x:0,z:0}]},projectionButtons:new Map([[1,first]]),
  terrainHeight:()=>0,worldCastleTier:()=>1,territoryProjectionPoint:point,projectionWrites:0};
 runInNewContext(source,ctx);
 ctx.projectTerritories();
 assert.equal(writes,2);assert.equal(first.style.left,"200px");assert.equal(first.style.top,"300px");
 ctx.projectTerritories();assert.equal(writes,2);
 ctx.projectionButtons.set(1,replacement);ctx.projectTerritories();assert.equal(writes,4);
 ctx.worldState.territories[0].x=.5;ctx.projectTerritories();assert.equal(writes,5);assert.equal(replacement.style.left,"300px");
 ctx.host.clientHeight=800;ctx.projectTerritories();assert.equal(writes,6);assert.equal(replacement.style.top,"400px");
 assert.equal(ctx.projectionWrites,writes);
});

test("hidden world skips drawing and resumes with current state",async()=>{
 const map=await readFile(new URL("../world-map-3d.js",import.meta.url),"utf8");
 const drawSource=map.slice(map.indexOf("  function draw()"),map.indexOf("  function canAnimateMarches()"));
 const resumeSource=map.slice(map.indexOf("  function resumeVisibleMarches()"),map.indexOf("  function animateMarches()"));
 let renders=0,projections=0,positions=0,syncs=0;
 const ctx={disposed:false,contextLost:false,renderer:{render(){renders++;}},scene:{},camera:{},
  document:{hidden:true},sceneInViewport:true,hiddenFramesSkipped:0,renderCount:0,
  projectTerritories(){projections++;},updateMarchPositions(){positions++;},syncMarchAnimation(){syncs++;}};
 runInNewContext(drawSource+resumeSource,ctx);
 ctx.draw();assert.equal(renders,0);
 ctx.document.hidden=false;ctx.sceneInViewport=false;ctx.draw();assert.equal(renders,0);
 assert.equal(ctx.hiddenFramesSkipped,2);
 ctx.sceneInViewport=true;ctx.resumeVisibleMarches();
 assert.equal(renders,1);assert.equal(projections,1);assert.equal(positions,1);assert.equal(syncs,1);
 ctx.disposed=true;ctx.draw();assert.equal(renders,1);
});
test("world changes size and DPR in one allocation and skips unchanged buffer",async()=>{
 const map=await readFile(new URL("../world-map-3d.js",import.meta.url),"utf8");
 const source=map.slice(map.indexOf("  function applyWorldResolution()"),map.indexOf("  function dispose()"));
 const calls=[];let w=100,h=100,dpr=1;
 const ctx={disposed:false,contextLost:false,quality:"balanced",preference:"auto",qualityDowngraded:false,
  adaptivePixelScale:{scale:1},host:{clientWidth:400,clientHeight:600},window:{devicePixelRatio:2},rendererSize:{},
  renderer:{getSize(target){target.x=w;target.y=h;return target;},getPixelRatio(){return dpr;},
   setDrawingBufferSize(width,height,ratio){calls.push([width,height,ratio]);w=width;h=height;dpr=ratio;}}};
 runInNewContext(source,ctx);
 ctx.applyWorldResolution();assert.deepEqual(calls,[[400,600,1.15]]);
 ctx.applyWorldResolution();assert.equal(calls.length,1);
 ctx.adaptivePixelScale.scale=.8;ctx.host.clientWidth=450;ctx.applyWorldResolution();
 assert.equal(calls.length,2);assert.equal(calls[1][0],450);assert.ok(Math.abs(calls[1][2]-.92)<1e-10);
 ctx.host.clientWidth=0;ctx.applyWorldResolution();assert.equal(calls.length,2);
});
test("lighting mode is idempotent and redraws a static initialized world",async()=>{
 const map=await readFile(new URL("../world-map-3d.js",import.meta.url),"utf8");
 const source=map.slice(map.indexOf("  function setValhallaMode("),map.indexOf("  const valhallaModeHandler"));
 let adds=0,removes=0,draws=0;
 const ctor=class {constructor(){this.position={set(){}};}};
 const ctx={valhallaModeActive:false,appliedValhallaMode:null,worldState:{},valhallaAuroraLight:null,
  scene:{add(){adds++;},remove(){removes++;}},worldHemisphereLight:{},worldSunLight:{},
  THREE:{Color:ctor,Fog:ctor,FogExp2:ctor,DirectionalLight:ctor},draw(){draws++;}};
 runInNewContext(source,ctx);
 ctx.setValhallaMode(true);ctx.setValhallaMode(true);assert.equal(adds,1);assert.equal(draws,1);
 ctx.setValhallaMode(false);ctx.setValhallaMode(false);assert.equal(removes,1);assert.equal(draws,2);
});
