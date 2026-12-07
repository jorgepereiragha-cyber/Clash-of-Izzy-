import test from "node:test";
import assert from "node:assert/strict";
import {assertFrozenHealth,verifyFrozenWorker} from "../scripts/check-frozen-worker-cutover.mjs";
const sha="a".repeat(40);
const healthy=()=>({ok:true,status:"ready",checks:{database:true,schema:true,session:true},missingTables:[],
  releaseSha:sha,maintenance:true,commercialReadiness:{salesDisabled:true,mercadoPagoDisabled:true,nubankPixDisabled:true}});
const reply=(v,status=200)=>new Response(JSON.stringify(v),{status});

test("exact version, healthy D1 and explicit freeze required",()=>{
 assert.doesNotThrow(()=>assertFrozenHealth(healthy(),200,sha));
 for(const maintenance of [undefined,false,"true",null])assert.throws(()=>assertFrozenHealth({...healthy(),maintenance},200,sha),/Pausa/);
 assert.throws(()=>assertFrozenHealth(healthy(),200,"b".repeat(40)),/SHA observado/);
 assert.throws(()=>assertFrozenHealth({...healthy(),missingTables:["kingdoms"]},200,sha),/Infraestrutura/);
 assert.throws(()=>assertFrozenHealth({...healthy(),commercialReadiness:{}},200,sha),/Cobranças/);
});

test("proof reads health first, then requires the maintenance reason on all four routes",async()=>{
 const calls=[];
 const fetchImpl=async(url,opts)=>{
   assert.equal(new URL(url).hostname,"clash-of-izzy.jorgepereiragha.workers.dev");
   assert.equal(opts.method,"GET");
   assert.equal(opts.redirect,"error");
   assert.equal(opts.cache,"no-store");
   const path=new URL(url).pathname;calls.push(path);
   return path==="/api/health"?reply(healthy()):reply({code:"GAME_MAINTENANCE",maintenance:true},503);
 };
 assert.deepEqual(await verifyFrozenWorker({expectedSha:sha,fetchImpl}),{sha,maintenance:true,blockedRoutes:4});
 assert.deepEqual(calls,["/api/health","/api/game/state","/api/admin/health","/api/account/status","/api/store/payment-methods"]);
});

test("incomplete freeze or generic 503 cannot pass",async()=>{
 for(const response of [()=>reply({},401),()=>reply({code:"not_ready"},503)]){
   await assert.rejects(verifyFrozenWorker({expectedSha:sha,fetchImpl:async url=>url.endsWith("/api/health")?reply(healthy()):response()}),/pausa|503 sem/);
 }
});

test("invalid SHA never contacts production; old health never probes game endpoints",async()=>{
 await assert.rejects(verifyFrozenWorker({expectedSha:"old",fetchImpl:()=>assert.fail("fetch forbidden")}),/SHA/);
 let count=0;
 await assert.rejects(verifyFrozenWorker({expectedSha:sha,fetchImpl:async()=>{count++;return reply({...healthy(),maintenance:undefined})}}),/Pausa/);
 assert.equal(count,1);
});
