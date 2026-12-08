import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");

test("low-memory phones force the existing 2D map before module boot", async () => {
  const html = await read("world.html");
  const boot = await read("scripts/world-map-visual-boot.js");
  assert.match(html,/navigator\.deviceMemory \|\| 4/);
  assert.match(html,/navigator\.hardwareConcurrency \|\| 4/);
  assert.match(html,/mem <= 2 \|\| \(mem <= 3 && cores <= 4\)/);
  assert.ok(html.indexOf("force-2d-map") < html.indexOf('src="/scripts/world-map-visual-boot.js"'));
  assert.match(boot,/classList\.contains\("force-2d-map"\)/);
  assert.match(boot,/choice === "2d"/);
  assert.match(boot,/useFallback\(/);
  assert.match(boot,/map-3d-fallback/);
});

test("world map 3D is imported only by one lazy boot after load and visibility", async () => {
  const html = await read("world.html");
  const boot = await read("scripts/world-map-visual-boot.js");
  assert.equal((html.match(/world-map-visual-boot\.js/g)||[]).length,1);
  assert.doesNotMatch(html,/import\(['"]\/world-map-3d\.js['"]\)/);
  assert.equal((boot.match(/await import\("\/world-map-3d\.js"\)/g)||[]).length,1);
  assert.match(boot,/window\.addEventListener\("load", deferWorld3D/);
  assert.match(boot,/new IntersectionObserver\(/);
  assert.match(boot,/observer\.disconnect\(\)/);
  assert.match(boot,/loaded \|\| loading/);
  assert.match(boot,/canvas\.dataset\.loaded = "true"/);
});

test("FPS downgrade changes actual renderer cost, not just an indicator", async () => {
  const html = await read("world.html");
  const scene = await read("world-map-3d.js");
  assert.match(scene,/let quality = mapProfile\(8192\)\.tier/);
  assert.match(scene,/function checkAndDowngradeQuality\(timestamp\)/);
  assert.ok(scene.includes("timestamp - lastFpsCheck < 3000 || fpsSamples.length < 20"));
  assert.match(scene,/avg >= 22/);
  assert.match(scene,/fpsSamples\.length > 60/);
  assert.match(scene,/delta >= 8 && delta <= 1000/);
  assert.match(scene,/quality = "low"/);
  assert.match(scene,/renderer\.shadowMap\.enabled = false/);
  assert.match(scene,/worldSunLight\.castShadow = false/);
  assert.match(scene,/resize\(\); \/\/ Reapplies the low-end pixel budget/);
  assert.match(scene,/new CustomEvent\("coi:quality-downgraded"/);
  assert.match(html,/addEventListener\('coi:quality-downgraded'/);
  assert.match(html,/Qualidade reduzida para melhor desempenho/);
});

test("existing GPU safety guards remain intact", async () => {
  const scene = await read("world-map-3d.js");
  const boot = await read("scripts/world-map-visual-boot.js");
  for (const marker of ["navigator.deviceMemory","navigator.hardwareConcurrency","saveData",
    "webglcontextlost","map-3d-fallback","sceneInViewport","stopMarchAnimation",
    "IntersectionObserver"]) assert.ok(scene.includes(marker),marker);
  assert.match(scene,/const maxPixelCount = quality === "high" \? 3200000/);
  assert.match(boot,/WebGLRenderingContext/);
});

test("storage-denied WebViews retain graphics fallback without throwing during module boot", async () => {
  const boot=await read("scripts/world-map-visual-boot.js");
  const scene=await read("world-map-3d.js");
  assert.match(boot,/let choice = "auto"/);
  assert.match(boot,/try \{ choice = readGraphicsChoice\(window\.localStorage\); \} catch/);
  assert.match(scene,/let preference = "auto"/);
  assert.match(scene,/try \{ preference = readGraphicsChoice\(window\.localStorage\); \} catch/);
});


test("map and city share hardware tier policy, including real texture limit",async()=>{
 const scene=await read("world-map-3d.js");
 assert.match(scene,/import \{ selectKingdomQualityProfile \} from "\.\/scripts\/kingdom-quality\.js"/);
 assert.match(scene,/const mapProfile = maxTextureSize => selectKingdomQualityProfile/);
 assert.match(scene,/quality = mapProfile\(renderer\.capabilities\.maxTextureSize\)\.tier/);
 const {selectKingdomQualityProfile}=await import("../scripts/kingdom-quality.js");
 assert.equal(selectKingdomQualityProfile({deviceMemory:8,hardwareConcurrency:8,maxTextureSize:2048,preferredTier:"high"}).tier,"balanced");
 assert.equal(selectKingdomQualityProfile({deviceMemory:8,hardwareConcurrency:8,maxTextureSize:1024,preferredTier:"high"}).tier,"low");
 assert.equal(selectKingdomQualityProfile({deviceMemory:12,hardwareConcurrency:12,maxTextureSize:16384,saveData:true,preferredTier:"high"}).tier,"low");
});
test("march animation never rewrites static territory label positions each frame",async()=>{
 const scene=await read("world-map-3d.js");
 const tick=scene.slice(scene.indexOf("const tick = timestamp =>"),scene.indexOf("function setWorldState"));
 assert.match(tick,/updateMarchPositions\(now\)/);
 assert.doesNotMatch(tick,/projectTerritories\(\)/);
 assert.match(scene,/function draw\(\)[\s\S]*?projectTerritories\(\)/);
});


test("world visual keys ignore resource balances but detect ownership, geometry, skins and marches",async()=>{
 const {worldVisualKeys}=await import("../scripts/world-map-visual-state.js");
 const s={kingdomId:1,castleSkinId:2,throneShielded:true,territories:[{id:7,x:2,z:3,terrain:"forest",resource_type:"wood",owner_kingdom_id:1}],marches:[]};
 const a=worldVisualKeys(s);assert.deepEqual(a,worldVisualKeys({...s,territories:[{...s.territories[0],resource_amount:400,power:999}]}));
 const changed=patch=>worldVisualKeys({...s,territories:[{...s.territories[0],...patch}]});
 assert.notEqual(a.features,changed({owner_kingdom_id:9}).features);assert.equal(a.routes,changed({owner_kingdom_id:9}).routes);
 assert.notEqual(a.routes,changed({x:4}).routes);assert.notEqual(a.features,changed({castle_skin_id:5}).features);
 assert.notEqual(a.home,worldVisualKeys({...s,castleSkinId:4}).home);
 assert.notEqual(a.features,worldVisualKeys({...s,throneShielded:false}).features);
 const contest=worldVisualKeys({...s,throneShielded:false,thronePhase:"contest"});
 const claimed=worldVisualKeys({...s,throneShielded:false,thronePhase:"contest",throneClaimed:true});
 assert.notEqual(contest.features,claimed.features);
 assert.equal(contest.routes,claimed.routes);
 assert.equal(contest.marches,claimed.marches);
 assert.notEqual(a.marches,worldVisualKeys({...s,marches:[{id:1,status:"marching",march_type:"attack",target_territory_id:7,started_at:"2026-01-01T00:00:00Z",arrives_at:"2026-01-01T01:00:00Z"}]}).marches);
});
test("renderer skips unchanged mesh layers and reuses territory lookup during frames",async()=>{
 const scene=await read("world-map-3d.js");
 for(const [key,fn] of [["features","rebuildTerritories"],["routes","rebuildRoads"],["marches","rebuildMarches"]])assert.ok(scene.includes("if(keys."+key+"!==previous?."+key+"){"+fn+"();"));
 assert.ok(scene.includes("territoryLookup.get(march.targetId)"));
 assert.ok(scene.includes("diagnostics: () => ({ rebuilds: {...visualRebuilds}, tier: quality,"));
 assert.ok(scene.includes("session: marchSessionTiming.snapshot()"));
});

test("world castle silhouettes follow the same 1/10/20/30 tier thresholds as city",async()=>{
 const {worldCastleTier,worldVisualKeys}=await import("../scripts/world-map-visual-state.js");
 assert.deepEqual([NaN,1,9,10,19,20,29,30,80].map(worldCastleTier),[1,1,1,2,2,3,3,4,4]);
 const s={castleLevel:1,territories:[{id:1,territory_kind:"castle",castle_level:9}]};const a=worldVisualKeys(s);
 assert.notEqual(a.home,worldVisualKeys({...s,castleLevel:10}).home);
 assert.notEqual(a.features,worldVisualKeys({...s,territories:[{...s.territories[0],castle_level:10}]}).features);
 assert.equal(a.routes,worldVisualKeys({...s,territories:[{...s.territories[0],castle_level:10}]}).routes);
 const scene=await read("world-map-3d.js");assert.match(scene,/territory\.castle_level \?\? territory\.level/);
 assert.match(scene,/const tier=worldCastleTier\(level\)/);
});

test("world terrain blends and river ribbons are deterministic, bounded, above ground and below route surfaces",async()=>{
 const {worldTerrainHeight,worldTerrainBlend,worldRiverZ,worldRiverDistance,worldRiverRibbon}=await import("../scripts/world-map-terrain.js");
 assert.equal(worldRiverZ(-50),-22);assert.equal(worldRiverZ(12),-5);
 assert.equal(worldRiverDistance(12,-5),0);assert.equal(worldRiverDistance(53,-5),Infinity);
 for(const [x,z] of [[0,0],[-50,-22],[56,46],[12,-5]]){
  const blend=worldTerrainBlend(x,z);assert.ok(Object.values(blend).every(v=>Number.isFinite(v)&&v>=0&&v<=1));
 }
 const ribbon=worldRiverRibbon({segments:48,halfWidth:.82,offset:-.045});
 assert.deepEqual(ribbon,worldRiverRibbon({segments:48,halfWidth:.82,offset:-.045}));
 assert.equal(ribbon.positions.length,49*2*3);assert.equal(ribbon.indices.length,48*6);
 for(let i=0;i<ribbon.positions.length;i+=3){const [x,y,z]=ribbon.positions.slice(i,i+3);assert.ok(y>worldTerrainHeight(x,z)-.25&&y<worldTerrainHeight(x,z)+.1);}
 assert.ok(ribbon.indices.every(i=>Number.isInteger(i)&&i>=0&&i<98));
 const source=await read("world-map-3d.js");assert.match(source,/worldRiverRibbon\(/);assert.match(source,/worldTerrainBlend\(x,z\)/);assert.match(source,/worldRiverRibbon\(\{segments,halfWidth:width,offset\}\)/);assert.doesNotMatch(source,/addInstancedForest|forestPositions/);assert.match(source,/shared\.terrainGround/);
 assert.doesNotMatch(source,/TubeGeometry\(river,/);
});

test("GPU failure disables projection and restores tactical markers and accessible status",async()=>{
 const [scene,map,boot]=await Promise.all([read("world-map-3d.js"),read("world-map.js"),read("scripts/world-map-visual-boot.js")]);
 const fallback=scene.slice(scene.indexOf("function activateMapFallback()"),scene.indexOf("function init()"));
 assert.match(fallback,/delete window\.__coiWorldMap3D/);
 assert.match(fallback,/__coiWorldGraphicsQuality = "2d"/);
 assert.match(fallback,/try \{ dispose\(\); \} finally/);
 assert.ok(fallback.indexOf("delete window.__coiWorldMap3D")<fallback.indexOf('new CustomEvent("coi:world-map-2d-fallback")'));
 assert.match(scene,/function projectTerritories\(\) \{\s*if \(disposed \|\| contextLost/);
 assert.match(scene,/function draw\(\) \{\s*if \(disposed \|\| contextLost/);
 assert.match(scene,/function resize\(\) \{\s*if \(disposed \|\| contextLost/);
 assert.match(map,/addEventListener\("coi:world-map-2d-fallback", \(\) => \{\s*if \(state\?\.kingdom\) renderMap\(\)/);
 assert.match(boot,/addEventListener\("coi:world-map-2d-fallback", \(\) => \{\s*useFallback\("Mapa em 2D/);
});

test("collection nodes distinguish own occupancy, foreign occupancy, rally reservation and free status",async()=>{
 const source=await read("rally-ui.js");
 const start=source.indexOf("function nodeAvailability(node){");
 const end=source.indexOf("function nodeLabel(node){",start);
 assert.ok(start>=0&&end>start);
 const {runInNewContext}=await import("node:vm");
 const availability=runInNewContext(source.slice(start,end)+"\nnodeAvailability");
 assert.equal(availability({is_mine:true,occupied_by:1}),"Sua ocupação");
 assert.equal(availability({occupied_by:2}),"Ocupado por outro reino");
 assert.equal(availability({reserved_by_rally:"rally-1"}),"Reservado para rally");
 assert.equal(availability({}),"Livre para ocupação");
 assert.match(source,/pin\.dataset\.nodeId===String\(selectedNodeId\)/);
 assert.match(source,/pin\.setAttribute\("aria-pressed",String\(selected\)\)/);
 assert.match(source,/button\.style\.borderStyle="dashed"/);
 assert.match(source,/button\.setAttribute\("aria-label",button\.title\)/);
});

test("resource filters preserve distinct collection states and use shared isometric projection",async()=>{
 const [ui,html,css]=await Promise.all([read("rally-ui.js"),read("world.html"),read("styles/rally.css")]);
 const {runInNewContext}=await import("node:vm");
 const start=ui.indexOf("function nodeMatchesMapFilter("),end=ui.indexOf("for(const event",start);
 assert.ok(start>=0&&end>start);
 const amountStart=ui.indexOf("function collectableNodeAmount("),amountEnd=ui.indexOf("function nodeReadyLabel(",amountStart);
 const filter=runInNewContext(ui.slice(amountStart,amountEnd)+ui.slice(start,end)+"\nnodeMatchesMapFilter");
 assert.equal(filter({node_type:"farm"},"free"),true);
 assert.equal(filter({node_type:"farm",reserved_by_rally:"r"},"free"),false);
 assert.equal(filter({node_type:"farm",occupied_by:2},"free"),false);
 assert.equal(filter({is_mine:true},"mine-owned"),true);
 assert.equal(filter({is_mine:false},"mine-owned"),false);
 assert.equal(filter({node_type:"farm"},"forest"),false);
 assert.equal(filter({node_type:"forest"},"forest"),true);
 assert.equal(filter({node_type:"forest"},"all"),true);
 assert.equal(filter({collection_amount:5000000},"ready"),true);
 assert.equal(filter({is_mine:true,occupied_by:1,collection_amount:5000000},"ready"),true);
 assert.equal(filter({occupied_by:2,collection_amount:5000000},"ready"),false);
 assert.equal(filter({reserved_by_rally:"r",collection_amount:5000000},"ready"),false);
 assert.equal(filter({collection_amount:0},"ready"),false);
 assert.equal(filter({occupied_by:2},"foreign"),true);
 assert.equal(filter({occupied_by:2,is_mine:true},"foreign"),false);
 assert.equal(filter({reserved_by_rally:"r"},"reserved"),true);
 assert.equal(filter({collection_amount:0},"regenerating"),true);
 assert.equal(filter({collection_amount:0,reserved_by_rally:"r"},"regenerating"),false);
 assert.equal(filter({collection_amount:5000000},"regenerating"),false);
 assert.match(html,/id="resourceMapType"/);
 assert.match(html,/id="resourceMapLevel"/);
 const levelMatch=runInNewContext(ui.slice(start,end)+"\nnodeMatchesLevel");
 assert.equal(levelMatch({level:3},"3"),true);
 assert.equal(levelMatch({level:3},"2"),false);
 assert.equal(levelMatch({level:3},"all"),true);
 assert.equal(levelMatch({level:3},"3.5"),false);
 assert.equal(levelMatch({level:3},"invalid"),false);
 assert.match(ui,/resourceTypeFilter\.value=target/);
 assert.match(ui,/nodeMatchesLevel\(node,resourceLevelFilter\?\.value\)/);
 assert.match(ui,/nodeMatchesMapFilter\(node,resourceFilter\?\.value\)&&nodeMatchesMapFilter\(node,resourceTypeFilter\?\.value\)/);
 assert.match(html,/value="ready">Prontos para coleta/);
 assert.match(ui,/if\(selectedNodeId&&!filteredNodes\(\)\.some\(node=>node\.id===selectedNodeId\)\)selectNode\(null\)/);
 const a=ui.indexOf("function projectResourceNodes()"),b=ui.indexOf("function nodeMatchesMapFilter(",a);
 const button={dataset:{mapX:"10",mapZ:"-20"},style:{},toggleAttribute(name,value){this[name]=value;}};
 let fallback=false;
 const map={querySelectorAll:()=>[button]},host={classList:{contains:()=>fallback}};
 const window={__coiWorldMap3D:{projectPoint:(x,z)=>({left:x*2,top:z+100})}};
 let inSector=true;
 const project=runInNewContext(ui.slice(a,b)+"\nprojectResourceNodes",{$:id=>id==="mapContent"?map:host,window,pointInMapSector:()=>inSector,worldOverlayPoint:(x,z)=>({x:Number(x),z:Number(z)}),projectTacticalPoint:(x,z)=>({left:50+x*.9,top:50-z*.9})});
 project();assert.equal(button.style.left,"20px");assert.equal(button.style.top,"80px");
 fallback=true;project();assert.equal(button.style.left,"59%");assert.equal(button.style.top,"68%");
 inSector=false;project();assert.equal(button["data-outside-sector"],true);
 assert.match(ui,/coi:world-map-projection-changed/);
 assert.match(html,/id="resourceMapFilter"/);
 assert.match(css,/\.resource-node-pin\.foreign/);
});


test("map collection markers and resource HUD reuse the canonical local art",async()=>{
 const {worldResourceArt}=await import("../scripts/kingdom-2d-art-atlas.js");
 const atlas=await read("assets/art/eldoria/hud.svg");
 const node=()=>({attrs:{},children:[],classList:{add(){}},setAttribute(k,v){this.attrs[k]=v;},append(v){this.children.push(v);}});
 const doc={createElementNS:()=>node()};
 for(const key of ["food","wood","stone","iron","gold","gems"]){
  const icon=worldResourceArt(key,doc);
  assert.ok(atlas.includes('id="resource-'+key+'"'));
  assert.equal(icon.children[0].attrs.href,"/assets/art/eldoria/hud.svg#resource-"+key);
  assert.equal(icon.attrs["aria-hidden"],"true");
 }
 for(const key of ["__proto__","unknown","../wood",null])assert.equal(worldResourceArt(key,doc),null);
 const [map,rally,css]=await Promise.all([read("world-map.js"),read("rally-ui.js"),read("styles/rally.css")]);
 assert.match(map,/worldResourceArt\(key,document\)/);
 assert.match(map,/worldResourceArt\(territory\.resource_type,document\)/);
 assert.match(rally,/mine:"iron",forest:"wood",farm:"food",quarry:"stone"/);
 assert.match(rally,/button\.append\(nodeResourceArt\(node\)\)/);
 assert.match(rally,/resource-node-level/);
 assert.match(css,/min-height:36px;touch-action:manipulation/);
});

test("resource locator prioritizes available productive nodes before nearer blocked or empty nodes",async()=>{
 const ui=await read("rally-ui.js");
 const {runInNewContext}=await import("node:vm");
 const start=ui.indexOf("function rankResourceNode(");
 const end=ui.indexOf('$("resourceMapLocate")?.addEventListener',start);
 assert.ok(start>=0&&end>start);
 const amountStart=ui.indexOf("function collectableNodeAmount("),amountEnd=ui.indexOf("function selectNode(",amountStart);
 let home={x:0,z:0};
 const compare=runInNewContext(ui.slice(amountStart,amountEnd)+ui.slice(start,end)+"\ncompareResourceNodes",{tacticalHome:()=>home,worldOverlayPoint:(x,z)=>({x,z})});
 const nodes=[
  {id:"foreign",map_x:0,map_y:0,occupied_by:2,current_resources:100},
  {id:"reserved",map_x:1,map_y:0,reserved_by_rally:"r",current_resources:100},
  {id:"empty",map_x:2,map_y:0,current_resources:0},
  {id:"far-free",map_x:10,map_y:0,current_resources:100},
  {id:"own",map_x:5,map_y:0,is_mine:true,occupied_by:1,current_resources:100}
 ];
 assert.deepEqual(nodes.sort(compare).map(node=>node.id),["own","far-free","empty","foreign","reserved"]);
 home={x:13,z:-11};
 const nearby=[{id:"origin",map_x:0,map_y:0,collection_amount:5000000},{id:"castle",map_x:13,map_y:-10,collection_amount:5000000}];
 assert.equal(nearby.sort(compare)[0].id,"castle");
 assert.match(ui,/filteredNodes\(\)\.sort\(compareResourceNodes\)/);
});

test("collection estimate matches server rounding and disables empty node collection",async()=>{
 const [ui,server]=await Promise.all([read("rally-ui.js"),read("rally.js")]);
 const {runInNewContext}=await import("node:vm");
 const start=ui.indexOf("function collectableNodeAmount(");
 const end=ui.indexOf("function selectNode(",start);
 assert.ok(start>=0&&end>start);
 const estimate=runInNewContext(ui.slice(start,end)+"\ncollectableNodeAmount");
 for(const [available,expected] of [[0,0],[1,0],[2,1],[3,1],[101,50],[-1,0],[undefined,0],[Infinity,0]]){
  assert.equal(estimate({current_resources:available}),expected);
 }
 assert.equal(estimate({current_resources:4000000,collection_amount:0}),0);
 assert.equal(estimate({current_resources:5000000,collection_amount:5000000}),5000000);
 assert.match(server,/available>=betaHarvestThreshold\(node\)\?5000000:0/);
 assert.match(ui,/addAction\(actions,"Coletar",\(\)=>runNodeAction\("collect",node\),busy\|\|!rallySnapshotFresh\|\|amount<1\)/);
 assert.match(ui,/Aguardando regeneração para coletar/);
});
test("monster search favors living unlocked targets with sufficient hunt energy",async()=>{
 const ui=await read("scripts/world-monster-preview.js");
 const {runInNewContext}=await import("node:vm");
 const start=ui.indexOf("function monsterSearchRank(");
 const end=ui.indexOf('locate.addEventListener("click"',start);
 assert.ok(start>=0&&end>start);
 const readinessStart=ui.indexOf("function monsterReadiness("),readinessEnd=ui.indexOf("const READINESS_LABEL",readinessStart);
 assert.ok(readinessStart>=0&&readinessEnd>readinessStart);
 const rank=runInNewContext(ui.slice(readinessStart,readinessEnd)+"\n"+ui.slice(start,end)+"\nmonsterSearchRank");
 const progress={unlockedLevel:3,energy:5,energyCosts:{1:3,2:5,3:8,4:10}};
 assert.equal(rank({hp:100,level:1},progress,true),0);
 assert.equal(rank({hp:100,level:2},progress,true),0);
 assert.equal(rank({hp:100,level:3},progress,true),1);
 assert.equal(rank({hp:100,level:4},progress,true),2);
 assert.equal(rank({hp:0,level:1},progress,true),3);
 assert.equal(rank({hp:100,level:1},progress,false),2);
 assert.match(ui,/Energia insuficiente/);
 assert.match(ui,/Math\.hypot\(at\.x-home\.x,at\.z-home\.z\)/);
});
test("accelerated beta harvest is ready at the initial seeded stock and regenerates after depletion",async()=>{
 const server=await read("rally.js");
 const {runInNewContext}=await import("node:vm");
 const start=server.indexOf("function betaHarvestThreshold(");
 const end=server.indexOf("async function kingdomForPlayer(",start);
 assert.ok(start>=0&&end>start);
 const policy=runInNewContext(server.slice(start,end)+"\n({betaHarvestThreshold,nodeReadyAt,nodeRegeneration})");
 const node={max_resources:10000,current_resources:8000,regen_rate:400,last_regen:1000};
 const required=policy.betaHarvestThreshold(node);
 assert.equal(required,8000);
 assert.equal(policy.nodeReadyAt(node,1000,required),1000);
 const depleted={...node,current_resources:0};
 assert.equal(policy.nodeReadyAt(depleted,1000,required),73000);
 assert.equal(policy.nodeRegeneration(depleted,72999),7999);
 assert.equal(policy.nodeRegeneration(depleted,73000),8000);
});

test("world map resets all authenticated panels when the stored session changes",async()=>{
 const ui=await read("world-map.js");
 const {runInNewContext}=await import("node:vm");
 const start=ui.indexOf("function worldSessionChanged(");
 const end=ui.indexOf("const RESOURCE",start);
 assert.ok(start>=0&&end>start);
 let current="session-a",listener,reloads=0,invalidations=0;
 const gate={invalidate(){invalidations++;}};
 runInNewContext(ui.slice(start,end),{
  token:"session-a",readWorldSession:()=>({token:current}),
  worldRefreshGate:gate,realmRefreshGate:gate,sectorRefreshGate:gate,
  window:{addEventListener(name,callback){assert.equal(name,"storage");listener=callback;},location:{reload(){reloads++;}}}
 });
 listener({key:"theme"});listener({key:"coi_game_token"});
 assert.equal(reloads,0);
 current="session-b";listener({key:"coi_game_token"});
 assert.equal(reloads,1);assert.equal(invalidations,3);
 current="";listener({key:null});
 assert.equal(reloads,2);assert.equal(invalidations,6);
});
test("expedition preview shows authoritative resource yield before occupation",async()=>{
 const [ui,map]=await Promise.all([read("rally-ui.js"),read("world-map.js")]);
 const {runInNewContext}=await import("node:vm");
 const start=ui.indexOf("function collectableNodeAmount("),end=ui.indexOf("function nodeStockMeter(",start);
 assert.ok(start>=0&&end>start);
 const preview=runInNewContext(ui.slice(start,end)+"\nnodeHarvestPreview",{NODE_TYPES:{farm:{resource:"Comida"}}});
 const full={node_type:"farm",collection_amount:5000000,current_resources:5000000,max_resources:5000000};
 assert.equal(preview(full).amount,5000000);
 assert.equal(preview(full).resource,"Comida");
 assert.equal(preview({...full,occupied_by:2}).blocked,true);
 assert.equal(preview({...full,is_mine:true,occupied_by:1}).blocked,false);
 assert.equal(preview({...full,reserved_by_rally:"r"}).blocked,true);
 const regenerating=preview({...full,collection_amount:0,current_resources:1000,collection_ready_at:160,server_time:100});
 assert.equal(regenerating.amount,0);
 assert.match(regenerating.readyLabel,/1 min/);
 assert.match(map,/addStat\(grid,"Coleta estimada",harvest.blocked\?"Indisponível"/);
});

// The offline visual workflow intentionally has no npm install. Exercise the
// same construction function with a recording scene graph there; the full
// installed suite uses the real Three.js classes and real bounding boxes.
async function castleTestThree(t){
 try{return await import("three");}
 catch(error){if(error.code!=="ERR_MODULE_NOT_FOUND"||!error.message.includes("Cannot find package 'three'"))throw error;}
 t.diagnostic("Offline scene-graph contract; real Three.js bounds require installed suite.");
 class Vector{
  constructor(){this.set(0,0,0);}
  set(x,y,z){Object.assign(this,{x,y,z});}
  setScalar(v){this.set(v,v,v);}
 }
 class Object3D{
  constructor(){this.position=new Vector();this.scale=new Vector();this.scale.setScalar(1);this.rotation=new Vector();this.children=[];this.userData={};}
  add(child){this.children.push(child);}
  traverse(fn){fn(this);for(const child of this.children)child.traverse(fn);}
  updateMatrix(){this.matrix={position:{...this.position},scale:{...this.scale}};}
 }
 class Group extends Object3D{}
 class BoxGeometry{constructor(w,h,d){this.height=h;}dispose(){}}
 class ConeGeometry{constructor(r,h,sides){this.height=h;}dispose(){}}
 class CylinderGeometry{constructor(rt,rb,h,sides){this.height=h;}dispose(){}}
 class TorusGeometry{constructor(radius,tube){this.height=2*(radius+tube);}dispose(){}}
 class OctahedronGeometry{constructor(radius){this.height=2*radius;}dispose(){}}
 class MeshStandardMaterial{dispose(){}}
 class Mesh extends Object3D{constructor(geometry,material){super();Object.assign(this,{geometry,material,isMesh:true});}}
 class InstancedMesh extends Mesh{
  constructor(geometry,material,count){super(geometry,material);Object.assign(this,{count,isInstancedMesh:true,instanceMatrix:{},matrices:[]});}
  setMatrixAt(i,matrix){this.matrices[i]=matrix;}
  computeBoundingSphere(){assert.equal(this.matrices.length,this.count);}
  dispose(){}
 }
 class Box3{
  setFromObject(root){
   let max=-Infinity;
   function visit(n,y=0,scale=1){
    const py=y+n.position.y*scale, sy=scale*n.scale.y;
    if(n.isInstancedMesh){
     for(const m of n.matrices)max=Math.max(max,py+(m.position.y+n.geometry.height*m.scale.y/2)*sy);
    }else if(n.isMesh)max=Math.max(max,py+n.geometry.height*sy/2);
    for(const child of n.children)visit(child,py,sy);
   }
   visit(root);this.max={y:max};return this;
  }
 }
 return {Object3D,Group,BoxGeometry,ConeGeometry,CylinderGeometry,TorusGeometry,OctahedronGeometry,MeshStandardMaterial,Mesh,InstancedMesh,Box3};
}
test("map citadels gain four distinct silhouettes with bounded batched stonework",async(t)=>{
 const THREE=await castleTestThree(t);
 const {runInNewContext}=await import("node:vm");
 const {worldCastleTier,worldCastlePrestige}=await import("../scripts/world-map-visual-state.js");
 const {castleSkinSilhouette}=await import("../scripts/castle-skin-visuals.js");
 const scene=await read("world-map-3d.js");
 const start=scene.indexOf("function castleStonework("),end=scene.indexOf("function createRoyalThrone(",start);
 assert.ok(start>=0&&end>start);
 const materials=Object.fromEntries(["stone","stoneLight","enemy","roof","banner","gold","leather"].map(k=>[k,new THREE.MeshStandardMaterial()]));
 const skin={wall:new THREE.MeshStandardMaterial(),wallLight:materials.stoneLight,roof:materials.roof,banner:materials.banner,accent:materials.gold};
 const mesh=(geometry,material,parent,x,y,z)=>{const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);parent.add(m);return m;};
 const upgradeCalls=[];
 // createCastle aplica os upgrades da cidade (asas, trono, coroa, joias de Prestígio);
 // aqui o stub só registra a chamada, para não alterar as contagens de malha deste teste.
 const applyCastleVisualUpgrades=(group,level,prestige)=>{upgradeCalls.push([level,prestige]);};
 for(const quality of ["low","balanced","high"]){
  const create=runInNewContext(scene.slice(start,end)+"\ncreateCastle",{THREE,quality,worldCastleTier,worldCastlePrestige,castleSkinSilhouette,applyCastleVisualUpgrades,terrainHeight:()=>0,shared:materials,castleSkinMaterials:{2:skin},box:(p,w,h,d,m,x,y,z)=>mesh(new THREE.BoxGeometry(w,h,d),m,p,x,y,z),cone:(p,r,h,m,x,y,z,n)=>mesh(new THREE.ConeGeometry(r,h,n),m,p,x,y,z)});
  let lastHeight=0;
  for(const level of [1,10,20,30]){
   const root=new THREE.Group();
   const castle=create(root,7,-4,1,"enemy",2,level);
   const bounds=new THREE.Box3().setFromObject(castle);
   assert.ok(bounds.max.y>lastHeight);lastHeight=bounds.max.y;
   assert.equal(castle.position.x,7);assert.equal(castle.position.z,-4);
   assert.equal(castle.userData.coICastleTier,worldCastleTier(level));
   assert.equal(castle.userData.coICastlePrestige,0);
   const meshes=[],batches=[];castle.traverse(n=>{if(n.isMesh)meshes.push(n);if(n.isInstancedMesh)batches.push(n);});
   assert.ok(meshes.length<=32);
   assert.ok(batches.length>=2&&batches.length<=3);
   assert.ok(batches.every(n=>n.count<=24&&n.castShadow===(quality!=="low")));
   assert.ok(meshes.some(n=>n.material===skin.wall));
   assert.ok(meshes.some(n=>n.material===materials.enemy));
   for(const n of meshes){if(n.isInstancedMesh)n.dispose();n.geometry.dispose();}
  }
  assert.deepEqual(upgradeCalls,[[1,0],[10,0],[20,0],[30,0]]);
  upgradeCalls.length=0;
  for(const [value,expectedRank] of [[1,1],[7,7],[8,0],[2.5,0]]){
   const root=new THREE.Group();
   const castle=create(root,7,-4,1,"enemy",2,30,value);
   assert.equal(castle.userData.coICastlePrestige,expectedRank);
   assert.equal(castle.position.x,7);assert.equal(castle.position.z,-4);
   const meshes=[];castle.traverse(n=>{if(n.isMesh)meshes.push(n);});
   assert.ok(meshes.length<=32+Number(expectedRank>0));
   assert.ok(meshes.some(n=>n.material===skin.wall));
   assert.ok(meshes.some(n=>n.material===materials.enemy));
   const markers=meshes.filter(n=>n.name==="coi-world-prestige");
   assert.equal(markers.length,Number(expectedRank>0));
   if(expectedRank){
    const [marker]=markers;
    assert.ok(marker.isInstancedMesh);
    assert.equal(marker.count,expectedRank);
    assert.equal(marker.material,materials.gold);
    assert.equal(marker.castShadow,false);
    assert.equal(marker.receiveShadow,false);
   }
   for(const n of meshes){if(n.isInstancedMesh)n.dispose();n.geometry.dispose();}
  }
  assert.deepEqual(upgradeCalls,[[30,1],[30,7],[30,8],[30,2.5]]);
  upgradeCalls.length=0;
 }
 for(const m of [...Object.values(materials),skin.wall])m.dispose();
});

test("world resource landmarks have distinct forms and bounded mesh counts",async(t)=>{
 const THREE=await castleTestThree(t);
 const {runInNewContext}=await import("node:vm");
 const scene=await read("world-map-3d.js");
 const batchStart=scene.indexOf("function castleStonework("),batchEnd=scene.indexOf("function createCastle(",batchStart);
 const start=scene.indexOf("function createResourceSite("),end=scene.indexOf("function createTerritoryFeature(",start);
 assert.ok(batchStart>=0&&batchEnd>batchStart&&start>=0&&end>start);
 const shared=Object.fromEntries(["wood","food","roof","trunk","stone","stoneLight","leather","iron"].map(k=>[k,new THREE.MeshStandardMaterial()]));
 const makeMesh=(geometry,material,parent,x,y,z)=>{const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);parent.add(m);return m;};
 const create=runInNewContext(scene.slice(batchStart,batchEnd)+scene.slice(start,end)+"\ncreateResourceSite",{THREE,quality:"low",shared,terrainHeight:()=>2,makeMesh,box:(p,w,h,d,m,x,y,z)=>makeMesh(new THREE.BoxGeometry(w,h,d),m,p,x,y,z),cone:(p,r,h,m,x,y,z,n)=>makeMesh(new THREE.ConeGeometry(r,h,n),m,p,x,y,z)});
 const expected={food:"food",wood:"trunk",stone:"stoneLight",iron:"iron"};
 const signatures=new Set();
 for(const [resource,key] of Object.entries(expected)){
  const parent=new THREE.Group();
  create(parent,8,9,resource);
  assert.equal(parent.children.length,1);
  const group=parent.children[0];
  assert.equal(group.position.x,8);assert.equal(group.position.z,9);
  assert.equal(group.userData.coIResourceSite,resource);
  const meshes=[];group.traverse(n=>{if(n.isMesh)meshes.push(n);});
  assert.ok(meshes.length>=4&&meshes.length<=8);
  assert.ok(meshes.some(n=>n.material===shared[key]));
  signatures.add(meshes.map(n=>Object.keys(shared).find(k=>shared[k]===n.material)).join(","));
  for(const n of meshes){if(n.isInstancedMesh)n.dispose();n.geometry.dispose();}
 }
 assert.equal(signatures.size,4);
 const unknown=new THREE.Group();create(unknown,0,0,"unknown");assert.equal(unknown.children.length,0);
 assert.match(scene,/createResourceSite\(parent,x,z,resource\)/);
 for(const material of Object.values(shared))material.dispose();
});

test("3D castle nameplates clear the architecture without weakening 2D touch controls",async()=>{
 const [scene,html]=await Promise.all([read("world-map-3d.js"),read("world.html")]);
 const {runInNewContext}=await import("node:vm");
 const {worldCastleTier,worldTerritoryPoint}=await import("../scripts/world-map-visual-state.js");
 const start=scene.indexOf("function projectTerritories("),end=scene.indexOf("function draw(",start);
 assert.ok(start>=0&&end>start);
 const territories=[{id:1,territory_kind:"castle",castle_level:1,owner_kingdom_id:7},{id:2,territory_kind:"castle",castle_level:30,owner_kingdom_id:7},{id:3,territory_kind:"castle",castle_level:30,owner_kingdom_id:9},{id:4,territory_kind:"resource"},{id:5,territory_kind:"throne"}];
 for(const territory of territories)Object.assign(territory,{x:0,z:0});
 const heights=[];
 const territoryProjectionPoint={set(x,y,z){heights.push(y);this.x=0;this.y=0;return this;},project(){return this;}};
 const projectionButtons=new Map(territories.map(row=>[row.id,{style:{}}]));
 const project=runInNewContext(scene.slice(start,end)+"\nprojectTerritories",{disposed:false,contextLost:false,camera:{},renderer:{},worldState:{kingdomId:7,territories},host:{clientWidth:100,clientHeight:100},projectionButtons,territoryProjectionPoint,projectionWrites:0,terrainHeight:()=>0,worldCastleTier,worldTerritoryPoint});
 project();
 assert.equal(heights.length,5);
 assert.ok(heights[1]>heights[0]&&heights[1]>heights[2]&&heights[2]>heights[3]);
 assert.equal(heights[3],2.45);
 assert.equal(heights[4],6.65); // Above the imperial sanctuary, not over its model.
 assert.match(html,/\.world-map\.map-3d-ready:not\(\.map-3d-fallback\) \.territory-pin\.throne span\{display:none\}/);
 assert.match(html,/\.world-map\.map-3d-ready:not\(\.map-3d-fallback\) \.territory-pin\.throne\{min-width:44px;min-height:44px/);
 assert.match(html,/\.territory-pin\.throne\[data-throne-state="shielded"\] small\{border-color:#83cafa\}/);
 assert.match(html,/\.territory-pin\.throne\[data-throne-state="contest"\] small\{border-color:#ed8b80\}/);
 assert.match(scene,/host\.classList\.add\("map-3d-ready"\)/);
 assert.match(scene,/host\.classList\.remove\("map-3d-ready"\)/);
 assert.match(html,/\.world-map\.map-3d-ready:not\(\.map-3d-fallback\) \.territory-pin\.castle\{min-width:44px;min-height:44px/);
 assert.match(html,/\.world-map\.map-3d-ready:not\(\.map-3d-fallback\) \.territory-pin\.castle \.territory-castle-art\{display:none\}/);
});

test("imperial throne preserves server phase colors and uses a bounded sanctuary model",async(t)=>{
 const THREE=await castleTestThree(t);
 const {runInNewContext}=await import("node:vm");
 const scene=await read("world-map-3d.js");
 const batchStart=scene.indexOf("function castleStonework("),batchEnd=scene.indexOf("function createCastle(",batchStart);
 const start=scene.indexOf("function createRoyalThrone("),end=scene.indexOf("// Resource landmarks",start);
 assert.ok(batchStart>=0&&batchEnd>batchStart&&start>=0&&end>start);
 const shared=Object.fromEntries(["stone","stoneLight","gold","roof","blueTroop","enemy"].map(k=>[k,new THREE.MeshStandardMaterial()]));
 const makeMesh=(geometry,material,parent,x,y,z)=>{const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);parent.add(m);return m;};
 const create=runInNewContext(scene.slice(batchStart,batchEnd)+scene.slice(start,end)+"\ncreateRoyalThrone",{THREE,quality:"low",shared,terrainHeight:()=>3,makeMesh,box:(p,w,h,d,m,x,y,z)=>makeMesh(new THREE.BoxGeometry(w,h,d),m,p,x,y,z),cone:(p,r,h,m,x,y,z,n)=>makeMesh(new THREE.ConeGeometry(r,h,n),m,p,x,y,z)});
 for(const [phase,key] of Object.entries({idle:null,shielded:"blueTroop",contest:"enemy",claimed:"gold"})){
  const parent=new THREE.Group(),group=create(parent,4,6,phase);
  assert.equal(group.position.x,4);assert.equal(group.position.z,6);
  assert.equal(group.userData.coIThroneState,phase);
  const meshes=[];group.traverse(n=>{if(n.isMesh)meshes.push(n);});
  assert.ok(meshes.length>=12&&meshes.length<=18);
  const rings=meshes.filter(n=>n.geometry instanceof THREE.TorusGeometry);
  assert.equal(rings.length,key?1:0);
  if(key){assert.equal(rings[0].material,shared[key]);assert.equal(rings[0].castShadow,false);}
  assert.equal(meshes.filter(n=>n.isInstancedMesh).length,4);
  for(const n of meshes){if(n.isInstancedMesh)n.dispose();n.geometry.dispose();}
 }
 for(const m of Object.values(shared))m.dispose();
});
test("collection receipt reports authoritative resource and own/allied troop returns",async()=>{
 const ui=await read("rally-ui.js");
 const {runInNewContext}=await import("node:vm");
 const start=ui.indexOf("function nodeActionReceipt("),end=ui.indexOf("async function runNodeAction(",start);
 assert.ok(start>=0&&end>start);
 const receipt=runInNewContext(ui.slice(start,end)+"\nnodeActionReceipt",{NODE_TYPES:{farm:{resource:"Comida"}},fmt:value=>String(Number(value||0))});
 assert.equal(receipt("collect",{node_type:"farm"},{collected:5000000}),"Coleta concluída: 5000000 comida.");
 assert.equal(receipt("collect-return",{node_type:"farm"},{collected:5000000,returned:12,returned_allies:3}),"Coleta concluída: 5000000 comida. 12 tropas próprias retornaram. 3 tropas aliadas retornaram.");
 assert.equal(receipt("collect-return",{node_type:"unknown"},{collected:5,returned:2,returned_allies:0}),"Coleta concluída: 5 recursos. 2 tropas próprias retornaram.");
 assert.match(ui,/data=>nodeActionReceipt\(action,node,data\)/);
});

test("rally and gathering action controls maintain mobile touch targets and visible focus",async()=>{
 const css=await read("styles/rally.css");
 const rule=css.match(/\.rally-action\{([^}]+)\}/)?.[1];
 assert.ok(rule);
 assert.match(rule,/min-height:44px/);
 assert.match(rule,/min-width:44px/);
 assert.match(rule,/font-size:12px/);
 assert.match(rule,/touch-action:manipulation/);
 assert.match(css,/\.rally-action:focus-visible\{[^}]*outline:/);
 assert.match(css,/\.resource-node-yield\{[^}]*font-variant-numeric:tabular-nums/);
});

test("committed gathering receipt survives a temporary map refresh failure",async()=>{
 const ui=await read("rally-ui.js");
 const {runInNewContext}=await import("node:vm");
 const start=ui.indexOf("async function loadRallyState("),end=ui.indexOf("function init(",start);
 assert.ok(start>=0&&end>start);
 const messages=[];
 let current="original";
 const load=runInNewContext(ui.slice(start,end)+"\nloadRallyState",{
  token:"original",readRallySession:()=>({token:current}),
  api:async()=>{throw new Error("offline");},
  rallySnapshotFresh:true,renderNodeList:()=>{},renderRallies:()=>{},
  notify:(message,error)=>messages.push({message,error})
 });
 await load("Coleta concluída.");
 assert.equal(messages[0].message,"Coleta concluída. Não foi possível atualizar o mapa; aguarde a próxima sincronização.");
 assert.equal(messages[0].error,true);
 current="other";
 await load("Coleta concluída.");
 assert.equal(messages.length,1);
});

test("late unauthorized map response cannot clear another session's UI",async()=>{
 const ui=await read("rally-ui.js");
 const {runInNewContext}=await import("node:vm");
 const start=ui.indexOf("async function loadRallyState("),end=ui.indexOf("function init(",start);
 assert.ok(start>=0&&end>start);
 let renders=0, notices=0;
 const context={token:"old",readRallySession:()=>({token:"new"}),api:async()=>{throw Object.assign(new Error("expired"),{status:401});},nodes:[{id:"preserved"}],rallies:[],inAlliance:true,collectReturnEnabled:true,selectedNodeId:"preserved",selectNode:()=>{renders++;},renderMapNodes:()=>{renders++;},renderNodeList:()=>{renders++;},renderRallies:()=>{renders++;},notify:()=>{notices++;}};
 const load=runInNewContext(ui.slice(start,end)+"\nloadRallyState",context);
 await load();
 assert.equal(renders,0);
 assert.equal(notices,0);
 assert.equal(context.nodes[0].id,"preserved");
 assert.equal(context.collectReturnEnabled,true);
 assert.match(ui,/finally\{\s*busy=false;\s*if\(readRallySession\(\)\.token===token\)\{renderNodeList\(\);renderRallies\(\);\}/);
});

test("realtime invalidations during a resource refresh produce one trailing read",async()=>{
 const ui=await read("rally-ui.js");
 const {runInNewContext}=await import("node:vm");
 const start=ui.indexOf("let refreshQueued=false;"),end=ui.indexOf("async function loadRallyState(",start);
 assert.ok(start>=0&&end>start);
 const releases=[];
 let session="original",reads=0;
 const context={token:"original",refreshing:null,readRallySession:()=>({token:session}),
  loadRallyState:()=>{reads++;return new Promise(resolve=>releases.push(resolve));}};
 const refresh=runInNewContext(ui.slice(start,end)+"\nrefresh",context);
 const first=refresh();
 assert.equal(reads,1);
 assert.equal(refresh(),first);
 assert.equal(refresh(),first);
 releases.shift()();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(reads,2);
 releases.shift()();
 await first;
 assert.equal(reads,2);
 assert.equal(context.refreshing,null);
 const second=refresh();
 refresh();
 session="replacement";
 releases.shift()();
 await second;
 assert.equal(reads,3);
 assert.equal(refresh(),null);
});

test("absolute world anchors are persistent and invalidate home, routes and marches together",async()=>{
 const {worldHomePosition,worldVisualKeys}=await import("../scripts/world-map-visual-state.js");
 const state={worldCoordinateSpace:"absolute-v1",homeX:-50,homeZ:45,territories:[{id:1,territory_kind:"throne",x:0,z:0}],marches:[]};
 assert.deepEqual(worldHomePosition(state),{x:-50,z:45});
 assert.deepEqual(worldHomePosition({...state,homeX:0,homeZ:0}),{x:0,z:0});
 const before=worldVisualKeys(state),after=worldVisualKeys({...state,homeX:45});
 for(const key of ["home","routes","marches"])assert.notEqual(before[key],after[key]);
 assert.deepEqual(worldHomePosition({territories:state.territories,homeX:-50,homeZ:45}),{x:0,z:0});
 assert.equal(worldHomePosition({territories:[{territory_kind:"throne",x:0,z:0,world_x:0,world_z:0}],homeX:0,homeZ:0}),null);
 const [map,scene]=await Promise.all([read("world-map.js"),read("world-map-3d.js")]);
 assert.match(map,/return worldHomePosition\(\{worldCoordinateSpace:state\?\.worldCoordinateSpace/);
 assert.match(scene,/const home=worldHomePosition\(worldState\);\s*homeCastleGroup=home\?createCastle\(terrainRoot,home\.x,home\.z/);
});

test("resource snapshot failure disables mutations while preserving map inspection",async()=>{
 const {runInNewContext}=await import("node:vm");
 const ui=await read("rally-ui.js");
 const start=ui.indexOf("async function loadRallyState("),end=ui.indexOf("function init(",start);
 const node={id:"node_001"};
 let renders=0,success=false,syncedTime=0;
 const context={token:"current",readRallySession:()=>({token:"current"}),rallySnapshotFresh:true,
  nodes:[node],rallies:[],inAlliance:true,collectReturnEnabled:true,legacyGatherClosed:false,selectedNodeId:null,
  api:async()=>{if(!success)throw Error("offline");return {nodes:[node],rallies:[],in_alliance:true,collect_return_enabled:true,serverTimeMs:1234};},
  rallyClock:{sync(time){syncedTime=time;}},
  updateResourceLevels(){},renderMapNodes(){},renderNodeList(){renders++;},renderRallies(){renders++;},notify(){}};
 const load=runInNewContext(ui.slice(start,end)+"\nloadRallyState",context);
 await load();
 assert.equal(context.rallySnapshotFresh,false);
 assert.equal(context.nodes[0],node);
 assert.equal(renders,2);
 success=true;
 await load();
 assert.equal(context.rallySnapshotFresh,true);
 assert.equal(syncedTime,1234);
 assert.equal(renders,4);
 assert.match(ui,/if\(!rallySnapshotFresh\)\{notify\(/);
 assert.match(ui,/busy\|\|!rallySnapshotFresh\|\|amount<1/);
 assert.match(ui,/addAction\(actions,"Ver no mapa",\(\)=>locateNode\(node\)\)/);
});


test("world terrain uses one bounded periodic detail texture anchored to absolute coordinates",async()=>{
 const {worldGroundUV,createWorldGroundDetail}=await import("../scripts/world-map-terrain.js");
 const a=createWorldGroundDetail(),b=createWorldGroundDetail();
 assert.equal(a.size,128);assert.equal(a.data.length,128*128*4);assert.deepEqual(a,b);
 const values=new Set();for(let i=0;i<a.data.length;i+=4){assert.equal(a.data[i+3],255);assert.equal(a.data[i],a.data[i+1]);assert.equal(a.data[i],a.data[i+2]);assert.ok(a.data[i]>=170);values.add(a.data[i]);}
 assert.ok(values.size>30);
 assert.deepEqual(worldGroundUV(16,-8),[2,1]);assert.deepEqual(worldGroundUV(-8,16),[-1,-2]);
 const source=await read("world-map-3d.js");
 assert.match(source,/quality==="low"\|\|shared\.terrainGround\.map/);
 assert.match(source,/uvs\.push\(\.\.\.worldGroundUV\(x,z\)\)/);
 assert.match(source,/texture\.generateMipmaps=true/);
 assert.match(source,/renderer\.shadowMap\.enabled = false;\s*releaseGroundDetail\(\)/);
 assert.match(source,/releaseGroundDetail\(\);\s*Object\.values\(shared\)/);
});


test("castle stone and roof detail is deterministic, bounded and shared across skins",async()=>{
 const {createWorldArchitectureDetail}=await import("../scripts/world-map-terrain.js");
 const stone=createWorldArchitectureDetail("stone"),roof=createWorldArchitectureDetail("roof");
 for(const [kind,detail] of [["stone",stone],["roof",roof]]){
  assert.equal(detail.size,128);assert.equal(detail.data.length,65536);
  assert.deepEqual(detail,createWorldArchitectureDetail(kind));
  assert.ok(detail.data[0]<detail.data[(2*128+2)*4]);
  for(let i=0;i<detail.data.length;i+=4){assert.equal(detail.data[i+3],255);assert.equal(detail.data[i],detail.data[i+1]);assert.equal(detail.data[i],detail.data[i+2]);}
 }
 assert.notDeepEqual(stone.data,roof.data);
 assert.throws(()=>createWorldArchitectureDetail("invalid"),TypeError);
 const source=await read("world-map-3d.js");
 assert.match(source,/quality==="low"\|\|architectureTextures\.size/);
 assert.match(source,/themes\.flatMap\(t=>\[t\.wall,t\.wallLight\]\)/);
 assert.match(source,/for\(const map of architectureTextures\)map\.dispose\(\)/);
 assert.match(source,/releaseGroundDetail\(\);\s*releaseArchitectureDetail\(\)/);
});


test("automatic world resolution adapts during visible marches without moving map anchors",async()=>{
 const scene=await read("world-map-3d.js");
 const {createAdaptivePixelScaleController}=await import("../scripts/kingdom-quality.js");
 const controller=createAdaptivePixelScaleController();
 for(let i=0;i<90;i++)controller.observe(35);
 assert.equal(controller.scale,.9);
 controller.reset();assert.equal(controller.scale,.9);
 for(let i=0;i<270;i++)controller.observe(16);
 assert.equal(controller.scale,.95);
 const res=scene.slice(scene.indexOf("function applyWorldResolution()"),scene.indexOf("function dispose()"));
 assert.match(res,/preference === "auto" && quality !== "low" && !qualityDowngraded/);
 assert.match(res,/const ratio = Math\.min\(window\.devicePixelRatio \|\| 1, profileRatioCap, pixelBudgetRatio\) \* scale/);
 assert.match(res,/renderer\.getPixelRatio\(\) !== ratio/);
 assert.doesNotMatch(res,/projectTerritories|camera\.|coi:world-map-projection-changed/);
 assert.match(scene,/adaptivePixelScale\.observe\(delta\)/);
});

test("world resolution skips redundant drawing-buffer resets but applies real dimension and quality changes",async()=>{
 const scene=await read("world-map-3d.js");
 const start=scene.indexOf("function applyWorldResolution()"),end=scene.indexOf("function dispose()",start);
 const host={clientWidth:400,clientHeight:800};
 const adaptivePixelScale={scale:1};
 let ratio=1.15,width=400,height=800;
 const calls=[];
 const renderer={
  getPixelRatio:()=>ratio,
  getSize:target=>Object.assign(target,{x:width,y:height}),
  setDrawingBufferSize:(w,h,dpr)=>{width=w;height=h;ratio=dpr;calls.push(["buffer",w,h,dpr]);}
 };
 const apply=runInNewContext(scene.slice(start,end)+"\napplyWorldResolution",{
  disposed:false,contextLost:false,renderer,host,quality:"balanced",preference:"auto",qualityDowngraded:false,
  adaptivePixelScale,window:{devicePixelRatio:2},rendererSize:{}
 });
 apply();apply();
 assert.equal(calls.length,0);
 host.clientWidth=420;apply();apply();
 assert.deepEqual(calls,[["buffer",420,800,1.15]]);
 adaptivePixelScale.scale=.9;apply();apply();
 assert.equal(calls.length,2);
 assert.deepEqual(calls[1].slice(0,3),["buffer",420,800]);
 assert.ok(Math.abs(calls[1][3]-1.035)<1e-9);
});

test("mixed slow and fast world-map frames trigger the existing GPU downgrade using elapsed time", async () => {
  const source=await read("world-map-3d.js");
  const start=source.indexOf("function checkAndDowngradeQuality(");
  const end=source.indexOf("function syncMarchAnimation(",start);
  assert.ok(start>=0 && end>start);
  assert.match(source,/fpsSamples\.push\(delta\)/);
  function run(samples){
    let resizes=0, ground=0, architecture=0;
    const events=[];
    const ctx={qualityDowngraded:false,quality:"balanced",renderer:{shadowMap:{enabled:true}},
      lastFpsCheck:1,fpsSamples:samples,window:{dispatchEvent:event=>events.push(event)},
      worldSunLight:{castShadow:true},worldRoot:{traverse:fn=>fn({castShadow:true})},
      releaseGroundDetail:()=>ground++,releaseArchitectureDetail:()=>architecture++,
      resize:()=>resizes++,console:{warn(){}},CustomEvent:class {constructor(type,opts){this.type=type;this.detail=opts.detail;}}};
    const check=runInNewContext(source.slice(start,end)+"\ncheckAndDowngradeQuality",ctx);
    check(4000);
    return {ctx,resizes,ground,architecture,events};
  }
  const mixed=run([...Array(10).fill(16),...Array(10).fill(100)]);
  assert.equal(mixed.ctx.quality,"low");
  assert.equal(mixed.ctx.renderer.shadowMap.enabled,false);
  assert.equal(mixed.resizes,1);
  assert.equal(mixed.ground,1);
  assert.equal(mixed.architecture,1);
  assert.ok(Math.abs(mixed.events[0].detail.avg-1000/58)<1e-9);
  const stable=run(Array(20).fill(33));
  assert.equal(stable.ctx.quality,"balanced");
  assert.equal(stable.resizes,0);
  assert.equal(stable.events.length,0);
});

test("high map quality reuses bounded architecture textures for relief and releases both references",async()=>{
 const scene=await read("world-map-3d.js");
 const start=scene.indexOf("const architectureTextures=new Set()"),end=scene.indexOf("function installGroundDetail()",start);
 assert.ok(start>=0&&end>start);
 const {createWorldArchitectureDetail}=await import("../scripts/world-map-terrain.js");
 for(const quality of ["low","balanced","high"]){
   let allocated=0,disposed=0;
   class DataTexture{constructor(){allocated++}dispose(){disposed++}}
   const THREE={DataTexture,RGBAFormat:1,NoColorSpace:2,RepeatWrapping:3,LinearFilter:4,LinearMipmapLinearFilter:5};
   const shared={stone:{},stoneLight:{},roof:{}},castleSkinMaterials={1:{wall:{},wallLight:{},roof:{}}};
   const {installArchitectureDetail,releaseArchitectureDetail}=runInNewContext(scene.slice(start,end)+"\n({installArchitectureDetail,releaseArchitectureDetail})",{THREE,quality,shared,castleSkinMaterials,createWorldArchitectureDetail,renderer:{capabilities:{getMaxAnisotropy:()=>4}}});
   installArchitectureDetail();installArchitectureDetail();
   assert.equal(allocated,quality==="low"?0:2);
   if(quality==="high"){assert.equal(shared.stone.bumpMap,shared.stone.map);assert.equal(shared.roof.bumpMap,shared.roof.map);}
   else assert.equal(shared.stone.bumpMap,undefined);
   releaseArchitectureDetail();releaseArchitectureDetail();
   assert.equal(disposed,allocated);
   if(quality==="high")assert.equal(shared.stone.bumpMap,null);
   if(quality!=="low")assert.equal(shared.stone.map,null);
 }
});

test("world high tier shares scanned stone between castle skins and throne, with safe fallback",async()=>{
 const scene=await read("world-map-3d.js");
 const start=scene.indexOf("const architectureTextures=new Set()"),end=scene.indexOf("function installGroundDetail()",start);
 const {createWorldArchitectureDetail}=await import("../scripts/world-map-terrain.js");
 const {CITY_SCANNED_MATERIALS,neutralizeScanColor}=await import("../scripts/city-scanned-materials.js");
 for(const mode of ["success","missing","downgrade","balanced"]){
  let loads=0,draws=0,disposedTextures=0,created=0,unblock;
  const pending=new Promise(resolve=>{unblock=resolve});
  class Texture{constructor(){created++}dispose(){disposedTextures++}}
  class ImageLoader{async loadAsync(url){loads++;if(mode==="missing"&&url===CITY_SCANNED_MATERIALS.stone.normal)throw Error("missing");await pending;return {};}}
  const THREE={DataTexture:Texture,CanvasTexture:Texture,ImageLoader,RGBAFormat:1,NoColorSpace:2,RepeatWrapping:3,LinearFilter:4,LinearMipmapLinearFilter:5,SRGBColorSpace:6};
  const material=()=>({normalScale:{set(){}}});
  const shared={stone:material(),stoneLight:material(),roof:material()};
  const castleSkinMaterials={1:{wall:material(),wallLight:material(),roof:material()}};
  const context={THREE,quality:mode==="balanced"?"balanced":"high",disposed:false,contextLost:false,shared,castleSkinMaterials,createWorldArchitectureDetail,CITY_SCANNED_MATERIALS,neutralizeScanColor,renderer:{capabilities:{getMaxAnisotropy:()=>4}},draw:()=>draws++,document:{createElement:()=>({getContext:()=>({drawImage(){},getImageData:()=>({data:new Uint8ClampedArray(4)}),putImageData(){}})})}};
  const api=runInNewContext(scene.slice(start,end)+"\n({installArchitectureDetail,loadWorldScannedStone,releaseArchitectureDetail})",context);
  api.installArchitectureDetail();
  const old=shared.stone.map,roof=shared.roof.map;
  const task=api.loadWorldScannedStone();
  if(mode==="downgrade"){context.quality="low";api.releaseArchitectureDetail();}
  unblock();await task;
  if(mode==="success"){
   assert.equal(loads,2);assert.equal(draws,1);assert.notEqual(shared.stone.map,old);
   assert.equal(shared.stone.map,castleSkinMaterials[1].wall.map);
   assert.equal(shared.stone.normalMap,castleSkinMaterials[1].wallLight.normalMap);
   assert.equal(shared.stone.bumpMap,null);assert.equal(shared.roof.map,roof);
  }else if(mode==="downgrade"){assert.equal(shared.stone.map,null);assert.equal(created,2);assert.equal(draws,0);}
  else{assert.equal(shared.stone.map,old);assert.equal(created,2);assert.equal(draws,0);}
  if(mode==="balanced")assert.equal(loads,0);
  api.releaseArchitectureDetail();
  assert.equal(disposedTextures,created);
  if(mode==="success")assert.equal(shared.stone.normalMap,null);
 }
});

test("world Prestige changes only the own castle layer and has a bounded instanced ornament",async()=>{
 const {worldCastlePrestige,worldVisualKeys}=await import("../scripts/world-map-visual-state.js");
 const baseline={worldCoordinateSpace:"absolute-v1",homeX:8,homeZ:3,castleLevel:30,castleSkinId:7,territories:[],marches:[]};
 const original=worldVisualKeys(baseline);
 assert.equal(new Set(Array.from({length:8},(_,rank)=>worldVisualKeys({...baseline,castlePrestige:rank}).home)).size,8);
 for(const value of [undefined,null,NaN,-1,0,8,999,1.5,Infinity]){
  assert.equal(worldCastlePrestige(value),0);
  assert.equal(worldVisualKeys({...baseline,castlePrestige:value}).home,original.home);
 }
 for(let rank=1;rank<=7;rank++){
  assert.equal(worldCastlePrestige(rank),rank);
  const changed=worldVisualKeys({...baseline,castlePrestige:rank});
  for(const key of ["features","routes","marches"])assert.equal(changed[key],original[key],key);
 }
 const scene=await read("world-map-3d.js");
 assert.ok(scene.includes("new THREE.InstancedMesh(new THREE.OctahedronGeometry(.16,0),shared.gold,rank)"));
 assert.ok(scene.includes("worldState.castleLevel,worldState.castlePrestige"));
 assert.ok(scene.includes("jewels.castShadow=false"));
 assert.ok(scene.includes("jewels.receiveShadow=false"));
 assert.ok(scene.includes("if(node.isInstancedMesh)node.dispose()"));
});
