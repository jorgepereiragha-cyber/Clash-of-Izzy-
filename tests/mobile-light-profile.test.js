import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {runInNewContext} from "node:vm";
import {selectKingdomQualityProfile,calculateKingdomPixelRatio} from "../scripts/kingdom-quality.js";
import {canonicalMarchTarget,createServerClock} from "../scripts/march-visual-path.js";
import {worldCastleTier,territoryRelation,worldTerritoryPoint,worldAbsolutePoint} from "../scripts/world-map-visual-state.js";
import {marchFormationSummary} from "../scripts/march-presentation.js";
import {marchDragonArt,marchDragonRarity,marchDragonTitle} from "../scripts/march-dragon-visual.js";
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
  terrainHeight:()=>0,worldCastleTier:()=>1,worldTerritoryPoint,territoryProjectionPoint:point,projectionWrites:0};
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
  marchNow:()=>1234,projectTerritories(){projections++;},updateMarchPositions(now){assert.equal(now,1234);positions++;},syncMarchAnimation(){syncs++;}};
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


test("world map reuses markers, updates visible content, and evicts unloaded entities",async()=>{
 const source=await readFile(new URL("../world-map.js",import.meta.url),"utf8");
 const render=source.slice(source.indexOf("let territoryMarkerPool ="),source.indexOf("// Rebuild tactical positions"));
 // toRoman vive em world-map.js fora do trecho avaliado; extrai a definição real do arquivo,
 // sem duplicar a lógica no teste.
 const toRomanStart=source.indexOf("function toRoman(value) {");
 const toRomanEnd=source.indexOf("\n}\n",toRomanStart)+3;
 const toRomanSource=source.slice(toRomanStart,toRomanEnd);
 assert.ok(toRomanStart>=0&&toRomanEnd>toRomanStart);
 let created=0,detailCalls=0,focusCalls=0;
 const document={activeElement:null,createDocumentFragment(){return node("fragment");}};
 function node(tag,className="",text=""){
  created++;
  const n={tag,className,textContent:String(text),style:{},dataset:{},children:[],parentNode:null,attributes:new Map(),listeners:new Map(),
   classList:{add(){},remove(){},toggle(){},contains(){return false;}},setAttribute(k,v){this.attributes.set(k,String(v));},getAttribute(k){return this.attributes.get(k)??null;},removeAttribute(k){this.attributes.delete(k);},toggleAttribute(k,v){if(v)this.attributes.set(k,"");else this.attributes.delete(k);},querySelector(){return null;},
   append(...children){for(const child of children){if(child.tag==="fragment"){this.append(...[...child.children]);continue;}child.remove();child.parentNode=this;this.children.push(child);}},
   replaceChildren(){for(const child of [...this.children])child.remove();},
   remove(){if(this.parentNode){const p=this.parentNode;p.children.splice(p.children.indexOf(this),1);this.parentNode=null;}},
   addEventListener(k,fn){assert.ok(!this.listeners.has(k));this.listeners.set(k,fn);},
   focus(){focusCalls++;document.activeElement=this;}
  };
  return n;
 }
 const root=node("root");
 let ready3D=false;
 const map={classList:{contains(name){return name==="map-3d-ready"&&ready3D;}}};
 const state={kingdom:{id:1,kingdom_name:"Eldoria"},territories:[{id:1,name:"Floresta",x:1,z:2,resource_type:"wood",terrain:"forest"},{id:2,name:"Castelo",x:3,z:4,territory_kind:"castle",owner_kingdom_id:2,castle_level:3,castle_skin_id:5,power:10}],marches:[{id:20,status:"marching",march_type:"gather",target_territory_id:1,started_at:1,arrives_at:2}]};
 // This VM tests marker pooling, not browser geometry. Capture the browser observer registration;
 // actual collision layout is exercised by the Chromium visual suite.
 const observerRegistrations=[],windowEvents=new Map();
 class MutationObserver {
  constructor(callback){assert.equal(typeof callback,"function");this.callback=callback;}
  observe(target,options){observerRegistrations.push({target,options});}
 }
 const window={dispatchEvent(){},addEventListener(name,callback){windowEvents.set(name,callback);}};
 const ctx={state,window,document,MutationObserver,Event:class{},mapSector:null,tacticalBounds:null,selectedTerritoryId:1,selectedHunt:null,selectedResourceNode:null,
  $:id=>id==="mapContent"?root:map,make:node,fmt:String,RESOURCE:{wood:{label:"Madeira",icon:"W"}},TERRAIN:{forest:{label:"Floresta"}},
  tacticalHome:()=>({x:0,z:0}),mapTerritories:()=>state.territories,tacticalWorldBounds:()=>({}),projectTacticalPoint:(x,z)=>({left:x,top:z}),pointInMapSector:()=>true,
  createEntityArtElement:({src})=>{const art=node("art");art.dataset.src=src;return art;},castleCityArtId:id=>Number(id)===0?"castle":String(id),worldCastleTier,worldResourceArt:()=>node("resource-art"),territoryOwner:t=>t.owner_kingdom_id?"Outro reino":"Território neutro",
  throneVisualState:()=> "shield",worldRenderMarches:s=>s.marches,expeditionVisualCue:m=>m.cue||null,marchTimestamp:Number,canonicalMarchTarget,worldClock:createServerClock(),
  marchFormationSummary,marchDragonArt,marchDragonRarity,marchDragonTitle,tacticalMarches(){},applyMapViewport(){},renderDetails(){detailCalls++},territoryRelation,worldTerritoryPoint,worldAbsolutePoint};
 runInNewContext(toRomanSource,ctx);
 runInNewContext(render,ctx);
 assert.equal(observerRegistrations.length,1);
 assert.equal(observerRegistrations[0].target,map);
 assert.equal(observerRegistrations[0].options.subtree,true);
 assert.equal(observerRegistrations[0].options.attributes,true);
 assert.equal(typeof windowEvents.get("coi:world-map-2d-fallback"),"function");
 const markers=()=>root.children.filter(n=>n.className.includes("tactical-march"));
 ctx.renderMap();
 const first=window.__coiWorldMapButtons.get(1),castle=window.__coiWorldMapButtons.get(2),march=markers()[0],home=root.children.find(n=>n.className==="map-center");
 first.focus();
 const firstArt=first.children[0],castleArt=castle.children[0],baseline=created;
 ctx.renderMap();
 assert.equal(created-baseline,1,"only the empty fragment should be allocated");
 assert.equal(window.__coiWorldMapButtons.get(1),first);assert.equal(first.children[0],firstArt);
 assert.equal(window.__coiWorldMapButtons.get(2),castle);assert.equal(markers()[0],march);
 assert.equal(root.children.find(n=>n.className==="map-center"),home);assert.equal(focusCalls,1);
 assert.match(home.children[0].dataset.src,/#castle$/);
 state.kingdom.castle_level=10;ctx.renderMap();
 const upgradedHome=root.children.find(n=>n.className==="map-center");
 assert.notEqual(upgradedHome,home);assert.equal(home.parentNode,null);
 assert.match(upgradedHome.children[0].dataset.src,/#castle-stage-2$/);
 assert.match(upgradedHome.getAttribute("aria-label"),/nível 10/);
 // Use only the player's persisted Prestige, never a commercial VIP tier.
 state.kingdom.castle_level=30;state.kingdom.prestige=7;ctx.renderMap();
 const prestigiousHome=root.children.find(n=>n.className==="map-center");
 assert.equal(window.__coiWorldMapState.castlePrestige,7);
 assert.match(prestigiousHome.getAttribute("aria-label"),/Prestígio P7/);
 assert.equal(prestigiousHome.children[1].children[1].textContent," · P7");
 ctx.renderMap();
 assert.equal(root.children.find(n=>n.className==="map-center"),prestigiousHome);
 state.castleVip={level:2};ctx.renderMap();
 assert.equal(window.__coiWorldMapState.castlePrestige,2);
 assert.match(root.children.find(n=>n.className==="map-center").getAttribute("aria-label"),/Prestígio P2/);
 state.castleVip={level:8};ctx.renderMap();
 assert.equal(window.__coiWorldMapState.castlePrestige,0);
 assert.doesNotMatch(root.children.find(n=>n.className==="map-center").getAttribute("aria-label"),/Prestígio/);
 first.listeners.get("click")();assert.equal(detailCalls,1);
 state.territories[1].castle_level=4;state.territories[1].power=20;
 ctx.renderMap();assert.equal(window.__coiWorldMapButtons.get(2),castle);
 assert.notEqual(castle.children[0],castleArt);assert.match(castle.getAttribute("aria-label"),/nível 4/);
 // Rival castles must follow the same unskinned 1/10/20/30 stages as home.
 state.territories[1].castle_skin_id=0;
 for(const [level,symbol] of [[1,"castle"],[10,"castle-stage-2"],[20,"castle-stage-3"],[30,"castle-stage-4"]]){
  state.territories[1].castle_level=level;ctx.renderMap();
  assert.equal(window.__coiWorldMapButtons.get(2),castle);
  assert.equal(castle.children[0].dataset.src,"/assets/art/buildings/icons.svg#"+symbol);
  assert.match(castle.getAttribute("aria-label"),new RegExp("nível "+level));
 }
 state.territories[1].castle_skin_id=5;ctx.renderMap();
 assert.equal(castle.children[0].dataset.src,"/assets/art/buildings/icons.svg#5");
 const retained=castle.children[0];ctx.renderMap();
 assert.equal(castle.children[0],retained,"unchanged snapshot retains the same artwork");
 ready3D=true;first.style.left="99px";ctx.renderMap();assert.equal(first.style.left,"99px");
 ready3D=false;state.territories[0].x=7;ctx.renderMap();assert.equal(first.style.left,"7%");assert.equal(march.dataset.x,7);
 state.marches[0].cue={glyph:"▣",phase:"returning",loaded:true};state.marches[0].expeditionOrigin={x:2,z:3};
 ctx.renderMap();assert.equal(markers()[0],march);assert.equal(march.dataset.phase,"returning");assert.equal(march.dataset.originX,2);
 delete state.marches[0].cue;delete state.marches[0].expeditionOrigin;
 ctx.renderMap();assert.equal(march.dataset.phase,undefined);assert.equal(march.dataset.originX,undefined);
 state.territories=state.territories.slice(1);state.marches=[];
 ctx.renderMap();assert.equal(first.parentNode,null);assert.equal(march.parentNode,null);
 assert.equal(window.__coiWorldMapButtons.size,1);assert.equal(window.__coiWorldMapButtons.get(2),castle);
});
