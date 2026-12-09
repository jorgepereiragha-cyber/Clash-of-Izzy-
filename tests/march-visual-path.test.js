import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalMarchTarget,createServerClock,marchCountdown,marchTimestamp,marchVisualProgress,marchVisualPoint,planMarchFormation,readMarchComposition,planMarchRepresentatives} from "../scripts/march-visual-path.js";
test("march uses server timing and clamps at endpoints",()=>{
 assert.equal(marchVisualProgress(50,100,200),0);
 assert.equal(marchVisualProgress(150,100,200),.5);
 assert.equal(marchVisualProgress(250,100,200),1);
 assert.equal(marchVisualProgress(150,NaN,200),0);
 assert.equal(marchVisualProgress(150,200,100),0);
 assert.equal(marchTimestamp("2026-11-27 18:00:00"),marchTimestamp("2026-11-27T18:00:00Z"));
});
test("march follows rendered home rather than throne",()=>{
 const home={x:13,z:-11},target={x:-5,z:7};
 assert.deepEqual(marchVisualPoint(home,target,0),{...home,heading:-Math.PI/4});
 assert.deepEqual(marchVisualPoint(home,target,.5),{x:4,z:-2,heading:-Math.PI/4});
 assert.deepEqual(marchVisualPoint(home,target,1),{...target,heading:-Math.PI/4});
});
test("server snapshots keep countdowns and interpolation in sync after a phone clock change",()=>{
 const serverTime=Date.parse("2026-12-02T12:00:00Z");
 const march={status:"marching",started_at:"2026-12-02T12:00:00Z",arrives_at:"2026-12-02T12:10:00Z"};
 let elapsed=1_000,phoneTime=serverTime-86_400_000;
 const clock=createServerClock(()=>elapsed,()=>phoneTime);
 assert.equal(clock.now(),phoneTime);
 clock.sync(serverTime);
 elapsed+=300_000;
 phoneTime+=365*86_400_000;
 assert.deepEqual(marchCountdown(march,clock.now()),{seconds:300,label:"00:05:00",progress:.5});
 clock.sync(0);
 assert.equal(clock.now(),serverTime+300_000);
 clock.sync(serverTime+600_000);
 assert.equal(marchCountdown(march,clock.now()).seconds,0);
 assert.equal(march.status,"marching");
 assert.equal(marchCountdown({...march,arrives_at:"1970-01-01T00:00:00Z"},clock.now()),null);
 assert.equal(marchCountdown({...march,arrives_at:"2026-12-02T11:59:59Z"},clock.now()),null);
});
test("canonical march targets remain available when the destination is outside the rendered sector",async()=>{
 const march={id:1,status:"marching",arrives_at:"2026-12-02T12:10:00Z",target_x:75,target_z:0};
 assert.deepEqual(canonicalMarchTarget(march,"absolute-v1"),{x:75,z:0});
 assert.equal(canonicalMarchTarget(march,"legacy"),null);
 assert.equal(canonicalMarchTarget({...march,target_x:null},"absolute-v1"),null);
 const {worldVisualKeys}=await import("../scripts/world-map-visual-state.js");
 const state={worldCoordinateSpace:"absolute-v1",homeX:0,homeZ:0,territories:[],marches:[march]};
 assert.notEqual(worldVisualKeys(state).marches,worldVisualKeys({...state,marches:[{...march,target_x:76}]}).marches);
});
test("soldiers are attached, and road and march share visual path",async()=>{
 const src=await readFile(new URL("../world-map-3d.js",import.meta.url),"utf8");
 assert.match(src,/parent\.add\(soldier\)/);
 assert.match(src,/const origin=visualHome\(\)/);
 assert.match(src,/marchVisualPoint\(origin/);
 assert.match(src,/!reduceMotion && quality!=="low"/);
});

test("march formations identify orders and keep the existing GPU representative budget",()=>{
 for(const tier of ["low","balanced","high"]){
  const attack=planMarchFormation("attack",tier),gather=planMarchFormation("gather",tier),scout=planMarchFormation("scout",tier);
  assert.equal(attack.color,"red");assert.equal(gather.color,"green");assert.equal(scout.color,"gold");
  for(const f of [attack,gather,scout,planMarchFormation("unknown",tier)]){
   assert.ok(f.positions.length>0&&f.positions.length<=(tier==="low"?2:3));
   assert.equal(new Set(f.positions.map(p=>p.join(","))).size,f.positions.length);
   assert.ok(f.positions.every(p=>p.length===2&&p.every(Number.isFinite)));
  }
  assert.ok(gather.positions.every(p=>p[0]===0));
 }
 assert.notDeepEqual(planMarchFormation("attack").positions,planMarchFormation("gather").positions);
});
test("castle faction pennant stays independent of equipped cosmetic skin",async()=>{
 const src=await readFile(new URL("../world-map-3d.js",import.meta.url),"utf8");
 assert.match(src,/color==="enemy"\?shared\.enemy:shared\.banner,\.82,roofY\+\.97,0/);
 assert.match(src,/planMarchFormation\(march\.march_type, quality\)/);
});

test("march composition accepts only canonical positive server unit counts",()=>{
 assert.deepEqual(readMarchComposition('{"archer":12,"knight":3,"mage":0,"ram":-1,"__proto__":5,"unknown":10}'),[{type:"archer",tier:1,count:12},{type:"knight",tier:1,count:3}]);
 assert.deepEqual(readMarchComposition('{"knight:16":4,"knight:1":2,"militia":3,"archer":3}'),[{type:"militia",tier:1,count:3},{type:"archer",tier:1,count:3},{type:"knight",tier:1,count:2},{type:"knight",tier:16,count:4}].sort((a,b)=>["militia","swordsman","spearman","archer","crossbowman","cavalry","knight","mage","catapult","ram","trebuchet"].indexOf(a.type)-["militia","swordsman","spearman","archer","crossbowman","cavalry","knight","mage","catapult","ram","trebuchet"].indexOf(b.type)||a.tier-b.tier));
 // T20 é rejeitado (a expectativa antiga pedia uma pilha "militia:20" que
 // não existe em nenhuma entrada: nem pilha T20 nem contagem 3 dela).
 assert.deepEqual(readMarchComposition('{"militia:20":1}'),[]);
 for(const bad of [null,"bad","[]",{"archer":"10"},{"archer":1.2},{"archer":Infinity}])assert.deepEqual(readMarchComposition(bad),[]);
 assert.deepEqual(planMarchRepresentatives('{"ram":1,"archer":10,"knight":2}',3),["archer","knight","ram"]);
 assert.deepEqual(planMarchRepresentatives('{"mage":1}',3),["mage"]);
 assert.equal(planMarchRepresentatives('{"militia":999999}',100).length,3);
});
test("march state invalidates only when canonical composition changes",async()=>{
 const {worldVisualKeys}=await import("../scripts/world-map-visual-state.js");
 const a={territories:[],marches:[{id:1,status:"marching",arrives_at:"2026-11-26T02:00:00Z",units_json:'{"archer":2,"mage":1}'}]};
 const change=units_json=>worldVisualKeys({...a,marches:[{...a.marches[0],units_json}]});
 assert.equal(worldVisualKeys(a).marches,change('{"mage":1,"archer":2}').marches);
 assert.notEqual(worldVisualKeys(a).marches,change('{"mage":1,"archer":3}').marches);
});

test("active expeditions appear before history without mutating the server snapshot",async()=>{
 const {prioritizeMarches}=await import("../scripts/march-visual-path.js");
 const input=[{id:1,status:"completed"},{id:2,status:"marching",arrives_at:"2026-11-28T18:20:00Z"},{id:3,status:"cancelled"},{id:4,status:"marching",arrives_at:"2026-11-28T18:10:00Z"},{id:5,status:"returning"}];
 assert.deepEqual(prioritizeMarches(input).map(x=>x.id),[4,2,5,1,3]);
 assert.deepEqual(input.map(x=>x.id),[1,2,3,4,5]);
 assert.deepEqual(prioritizeMarches(null),[]);
});
test("countdown reflects the server deadline but cannot declare a completed march",async()=>{
 const m={status:"marching",started_at:"2026-11-28 18:00:00",arrives_at:"2026-11-28 18:10:00"};
 assert.deepEqual(marchCountdown(m,Date.parse("2026-11-28T18:05:00Z")),{seconds:300,label:"00:05:00",progress:.5});
 assert.deepEqual(marchCountdown(m,Date.parse("2026-11-28T18:15:00Z")),{seconds:0,label:"00:00:00",progress:1});
 assert.equal(m.status,"marching");
 assert.equal(marchCountdown({...m,status:"completed"}),null);
 assert.equal(marchCountdown({...m,arrives_at:"invalid"}),null);
 assert.equal(marchCountdown({...m,started_at:null},Date.parse("2026-11-28T18:05:00Z")).progress,null);
 const ui=await readFile(new URL("../world-map.js",import.meta.url),"utf8");
 assert.match(ui,/prioritizeMarches\(state\.marches\)/);
 assert.match(ui,/Aguardando confirmação do servidor/);
 assert.match(ui,/if\(!document\.hidden\)\{tacticalMarches\(\);updateMarchCountdowns\(\);\}/);
});


test("march and castle queue clocks use UTC across supported server timestamp formats",()=>{
 const instant=Date.parse("2026-11-28T20:00:00.125Z");
 for(const timestamp of ["2026-11-28 20:00:00.125","2026-11-28T20:00:00.125","2026-11-28T20:00:00.125Z","2026-11-28T17:00:00.125-03:00"]){
  assert.equal(marchTimestamp(timestamp),instant);
 }
 for(const timestamp of [null,123,"","tomorrow","2026-11-28","11/28/2026"])assert.ok(Number.isNaN(marchTimestamp(timestamp)));
});

test("map repaints authoritative march interpolation once after visibility and BFCache recovery",async()=>{
 const src=await readFile(new URL("../world-map-3d.js",import.meta.url),"utf8");
 const resume=src.split("function resumeVisibleMarches() {")[1]?.split("function animateMarches()")[0];
 assert.ok(resume);
 assert.match(resume,/if \(disposed \|\| contextLost\) return;/);
 assert.match(resume,/if \(!document\.hidden && sceneInViewport\) \{\s*updateMarchPositions\(marchNow\(\)\);\s*draw\(\);\s*\}/);
 assert.match(resume,/syncMarchAnimation\(\);/);
 assert.match(src,/visibilityChangeHandler = resumeVisibleMarches;/);
 assert.match(src,/if \(sceneInViewport !== wasVisible\) resumeVisibleMarches\(\);/);
 assert.match(src,/if \(!event\.persisted\) dispose\(\);\s*else stopMarchAnimation\(\);/);
 assert.match(src,/if \(event\.persisted && !disposed\) \{\s*resize\(\);\s*resumeVisibleMarches\(\);/);
 const start=Date.parse("2026-11-28T18:00:00Z"),end=start+60000;
 assert.deepEqual(marchVisualPoint({x:0,z:0},{x:5,z:0},marchVisualProgress(end+5000,start,end)),{x:5,z:0,heading:Math.PI/2});
});
