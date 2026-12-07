import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {handleResourceExpedition,expeditionDispatchEnabled} from "../resource-expedition-api.js";
const flags={ENVIRONMENT:"beta",GAME_4X_SYSTEMS_ENABLED:"true",BETA_GATHERING_5M_ENABLED:"true",BETA_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED:"true",BETA_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED:"true"};
const request=(method="GET")=>new Request("https://example.invalid/api/game/resource-expeditions/list",{method});
test("expedition routes fail closed before database access without all required flags",async()=>{
 const DB={prepare(){throw Error("unexpected database access")}};
 for(const env of [{},{ENVIRONMENT:"production",...{BETA_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED:"true"}},{ENVIRONMENT:"beta",BETA_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED:"false"}]){
  assert.equal((await handleResourceExpedition(request(),{...env,DB},"player","list")).status,404);
 }
 for(const key of ["GAME_4X_SYSTEMS_ENABLED","BETA_GATHERING_5M_ENABLED","BETA_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED","BETA_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED"]){
  assert.equal(expeditionDispatchEnabled({...flags,[key]:"false"}),false);
 }
 assert.equal(expeditionDispatchEnabled(flags),true);
 assert.equal((await handleResourceExpedition(request("POST"),{...flags,DB,BETA_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED:"false"},"player","dispatch")).status,409);
 assert.equal((await handleResourceExpedition(request(),{...flags,DB},"player","dispatch")).status,405);
 assert.equal((await handleResourceExpedition(request(),{...flags,DB},"","list")).status,401);
});
test("list uses authenticated player ownership and permits recovery with dispatch disabled",async()=>{
 const calls=[];
 const DB={prepare(sql){return {bind(...args){calls.push({sql,args});return {
  first:async()=>({id:7,castle_level:1}),run:async()=>({meta:{changes:0}}),all:async()=>({results:[]})
 }}}}};
 const response=await handleResourceExpedition(request(),{...flags,DB,BETA_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED:"false"},"player-7","list");
 assert.equal(response.status,200);
 assert.equal(response.headers.get("cache-control"),"no-store");
 const body=await response.json();assert.equal(body.dispatchEnabled,false);assert.deepEqual(body.expeditions,[]);
 assert.deepEqual(calls[0].args,["player-7"]);
 assert.ok(calls.slice(1).every(x=>x.args.includes(7)));
 const missing={prepare(){return {bind(){return {first:async()=>null}}}}};
 assert.equal((await handleResourceExpedition(request(),{...flags,DB:missing},"other","list")).status,404);
});
test("worker route shares existing authenticated military quotas and checks migration readiness",async()=>{
 const [worker,config,ignore]=await Promise.all(["worker.js","wrangler.beta.jsonc",".assetsignore"].map(p=>readFile(new URL("../"+p,import.meta.url),"utf8")));
 const route=worker.slice(worker.indexOf('if(url.pathname.startsWith("/api/game/resource-expeditions/"))'),worker.indexOf('if(url.pathname.startsWith("/api/game/rally/"))'));
 assert.ok(route.includes("rateLimitDecision(env,isWrite?"));
 assert.ok(route.includes('rally-write-network'));
 assert.ok(route.includes('handleResourceExpedition(request,env,playerId,path,body)'));
 assert.match(worker, /const\s+requireExpeditionSchema\s*=\s*expeditionAccountingEnabled\s*\(\s*env\s*\)/);
 assert.match(worker, /if\s*\(\s*requireExpeditionSchema\s*\)\s*requiredTables\.push\s*\(\s*["']resource_expeditions["']\s*\)/);
 assert.match(worker, /checks\.expeditionSchema\s*=\s*await\s+inspectExpeditionSchema\s*\(\s*env\.DB\s*\)/);
 assert.match(worker, /\(\s*!requireExpeditionSchema\s*\|\|\s*checks\.expeditionSchema\s*===\s*true\s*\)/);
 const vars=JSON.parse(config).vars;
 assert.equal(vars.ENVIRONMENT,"beta");
 assert.equal(vars.INVITE_ONLY,"true");
 assert.equal(vars.BETA_LIVE_PAYMENTS_APPROVED,"false");
 for(const flag of ["BETA_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED","BETA_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED","BETA_EXPEDITION_OVERFLOW_ACCESS_ENABLED","BETA_EXPEDITION_OVERFLOW_SETTLEMENT_ENABLED"])assert.ok(["true","false"].includes(vars[flag]),flag);
 if(vars.BETA_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED==="true"){
  assert.equal(vars.BETA_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED,"true");
  assert.equal(vars.BETA_GATHERING_5M_ENABLED,"true");
  assert.equal(vars.GAME_4X_SYSTEMS_ENABLED,"true");
 }
 if(vars.BETA_EXPEDITION_OVERFLOW_SETTLEMENT_ENABLED==="true"){
  assert.equal(vars.BETA_EXPEDITION_OVERFLOW_ACCESS_ENABLED,"true");
  assert.equal(vars.BETA_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED,"true");
 }
 for(const file of ["resource-expeditions.js","resource-expedition-accounting.js","resource-expedition-api.js"])assert.ok(ignore.split(/\r?\n/).includes(file));
});


test("game state and scheduled recovery share the disabled accounting guard",async()=>{
 const worker=await readFile(new URL("../worker.js",import.meta.url),"utf8");
 const state=worker.slice(worker.indexOf("async function gameState(env,playerId)"),worker.indexOf("async function gameAction(env,playerId,body)"));
 assert.ok(state.includes("legacyWorldGatherEnabled:!legacyGatherAdmissionBlocked(env)"));
 assert.ok(state.includes("if(expeditionAccountingEnabled(env)){"));
 assert.ok(state.includes("reconcileKingdomResourceExpeditions(env.DB,{kingdomId:kingdom.id,limit:5,settleLoaded:loadedSettlementForEnvironment(env)})"));
 assert.ok(state.includes("expeditionAccountingEnabled(env)?await listKingdomResourceExpeditions(env.DB,{kingdomId:kingdom.id}):[]"));
 const scheduled=worker.slice(worker.indexOf("async scheduled(controller,env)"),worker.indexOf("async fetch(request,env)"));
 assert.ok(scheduled.includes("if(expeditionAccountingEnabled(env)){"));
 assert.ok(scheduled.includes("await reconcileDueResourceExpeditions(env.DB,{settleLoaded:loadedSettlementForEnvironment(env)})"));
 const config=JSON.parse(await readFile(new URL("../wrangler.beta.jsonc",import.meta.url),"utf8"));
 assert.equal(config.triggers,undefined);
});


test("individual node control replaces instant occupation when accounting is active",async()=>{
 const [rally,ui,map]=await Promise.all(["rally.js","rally-ui.js","world-map.js"].map(p=>readFile(new URL("../"+p,import.meta.url),"utf8")));
 assert.ok(rally.includes("individual_expeditions:expeditionAccountingEnabled(env)"));
 assert.ok(rally.includes('if(expeditionAccountingEnabled(env))return reply({error:"Use a marcha individual'));
 assert.ok(ui.includes('if(individualExpeditions)addAction(actions,"Enviar coleta"'));
 assert.ok(ui.includes('else addAction(actions,"Ocupar nó"'));
 assert.ok(ui.includes('requestId:pendingExpedition.id'));
 assert.ok(ui.includes('if(error.status>=400&&error.status<500)pendingExpedition=null'));
 assert.ok(map.includes('sendExpeditionAction("harvest",march.expeditionId)'));
 assert.ok(map.includes('sendExpeditionAction("recall",march.expeditionId)'));
 assert.ok(map.includes("Recursos serão entregues na chegada ao castelo"));
});


test("overflow routes are opt-in, isolated and fail closed before database access",async()=>{
 const DB={prepare(){throw Error("unexpected database access")}};
 for(const env of [flags,{...flags,ENVIRONMENT:"production",BETA_EXPEDITION_OVERFLOW_ACCESS_ENABLED:"true"},{...flags,BETA_EXPEDITION_OVERFLOW_ACCESS_ENABLED:true}]){
  assert.equal((await handleResourceExpedition(request(),{...env,DB},"player","overflow-list")).status,404);
  assert.equal((await handleResourceExpedition(request("POST"),{...env,DB},"player","overflow-claim",{})).status,404);
 }
 const enabled={...flags,DB,BETA_EXPEDITION_OVERFLOW_ACCESS_ENABLED:"true"};
 assert.equal((await handleResourceExpedition(request("POST"),enabled,"player","overflow-list")).status,405);
 assert.equal((await handleResourceExpedition(request(),enabled,"","overflow-list")).status,401);
});
test("overflow read derives kingdom from session; wrong-owner claims never query cargo",async()=>{
 const calls=[];
 const DB={prepare(sql){return {bind(...args){calls.push({sql,args});return {first:async()=>({id:7,castle_level:1}),all:async()=>({results:[{expedition_id:"7:e1",resource:"wood",original_amount:5000000,remaining:5000000}]})}}}}};
 const enabled={...flags,DB,BETA_EXPEDITION_OVERFLOW_ACCESS_ENABLED:"true",BETA_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED:"false"};
 const response=await handleResourceExpedition(request(),enabled,"player-7","overflow-list");
 assert.equal(response.status,200);assert.equal(response.headers.get("cache-control"),"no-store");
 assert.deepEqual(await response.json(),{entries:[{id:"7:e1",resource:"wood",amount:5000000,remaining:5000000}],nextCursor:null});
 assert.deepEqual(calls[0].args,["player-7"]);assert.deepEqual(calls[1].args,[7,"",21]);
 const before=calls.length;
 assert.equal((await handleResourceExpedition(request("POST"),enabled,"player-7","overflow-claim",{id:"8:e1",amount:1})).status,404);
 assert.equal(calls.length,before+1);
});
test("protected storage code is excluded from both public asset bundles",async()=>{
 for(const p of [".assetsignore",".assetsignore.beta"])assert.ok((await readFile(new URL("../"+p,import.meta.url),"utf8")).split(/\r?\n/).includes("resource-expedition-overflow.js"));
});
