import test from "node:test";
import assert from "node:assert/strict";
import {checkPreviewGameplay} from "../scripts/check-preview-gameplay-readiness.mjs";
const targetUrl="https://clash-of-izzy-preview.jorgepereiragha.workers.dev/";
const health={ok:true,status:"ready",checks:{database:true,session:true,schema:true,expeditionSchema:true,overflowSchema:true},missingTables:[],androidApiContract:"eldoria-android-v1",gameplayReadiness:{advanced4x:true,canonicalWorld:true,specialCity:true,expeditionAccounting:true,expeditionDispatch:true,expeditionOverflow:true,monsterHunts:true,worldInvalidation:true}};
test("preview readiness uses one read-only uncached GET",async()=>{
 let count=0;
 const result=await checkPreviewGameplay({targetUrl,fetchImpl:async(url,options)=>{
   count++;
   assert.equal(url,new URL("/api/health",targetUrl).href);
   assert.equal(options.method,"GET");
   assert.equal(options.redirect,"error");
   assert.equal(options.cache,"no-store");
   return new Response(JSON.stringify(health),{status:200});
 }});
 assert.equal(count,1);
 assert.equal(result.compatible,true);
 assert.equal(result.scope,"preview-health-only");
});
test("legacy ready health or any disabled gameplay feature rejects full preview readiness",async()=>{
 for(const key of Object.keys(health.gameplayReadiness)){
   const partial={...health,gameplayReadiness:{...health.gameplayReadiness,[key]:false}};
   await assert.rejects(checkPreviewGameplay({targetUrl,fetchImpl:async()=>new Response(JSON.stringify(partial),{status:200})}),new RegExp(key));
 }
 await assert.rejects(checkPreviewGameplay({targetUrl,fetchImpl:async()=>new Response(JSON.stringify({...health,gameplayReadiness:undefined}),{status:200})}));
});
test("production or malformed target is rejected before any fetch",async()=>{
 let count=0;
 for(const url of ["https://clash-of-izzy.jorgepereiragha.workers.dev/","https://clashofbrazil.com/","https://evil.example/"]){
   await assert.rejects(checkPreviewGameplay({targetUrl:url,fetchImpl:async()=>{count++;}}));
 }
 assert.equal(count,0);
});


test("isolated beta preflight requires expedition schema and empty missing triggers",async()=>{
 const targetUrl="https://clash-of-izzy-beta.jorgepereiragha.workers.dev/";
 const beta={...health,checks:{...health.checks,expeditionSchema:true},missingTriggers:[]};
 for(const broken of [health,{...beta,checks:{...beta.checks,expeditionSchema:false}},{...beta,missingTriggers:["required"]}]){
   await assert.rejects(checkPreviewGameplay({targetUrl,fetchImpl:async()=>Response.json(broken)}),/expeditionSchema/);
 }
 const result=await checkPreviewGameplay({targetUrl,fetchImpl:async()=>Response.json(beta)});
 assert.equal(result.compatible,true);
});
