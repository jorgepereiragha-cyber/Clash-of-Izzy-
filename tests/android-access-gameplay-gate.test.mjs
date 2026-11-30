import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {checkAccessServer,HEALTH_URL} from "../scripts/check-android-access-server.mjs";
const healthy=()=>({ok:true,status:"ready",androidApiContract:"eldoria-android-v1",checks:{database:true,session:true,schema:true,expeditionSchema:true},missingTables:[],missingTriggers:[]});
function transport(body){
 const calls=[];
 return {calls,fetch:async url=>{
  calls.push(url);
  const path=new URL(url).pathname;
  if(path==="/api/health")return new Response(JSON.stringify(body),{status:200});
  if(path==="/kingdom.html")return new Response(null,{status:302,headers:{location:"/beta-access.html"}});
  if(path==="/api/game/state")return new Response(JSON.stringify({code:"BETA_INVITE_REQUIRED"}),{status:403});
  if(path==="/beta-access.html")return new Response(readFileSync(new URL("../beta-access.html",import.meta.url),"utf8"),{headers:{"content-type":"text/html"}});
  throw Error("unexpected endpoint");
 }};
}
test("access APK requires real expedition schema readiness before distribution",async()=>{
 const current=transport(healthy());await checkAccessServer(current.fetch);assert.equal(current.calls.length,4);
 for(const value of [undefined,false,"true",1]){
  const body=healthy();body.checks.expeditionSchema=value;
  const legacy=transport(body);await assert.rejects(checkAccessServer(legacy.fetch),/distribuição bloqueada/);assert.deepEqual(legacy.calls,[HEALTH_URL]);
 }
});
test("access APK still requires database, session, invitation trigger and exact contract",async()=>{
 for(const mutate of [b=>b.checks.database=false,b=>b.checks.session=false,b=>b.missingTriggers=["beta_claim_invite_for_session"],b=>b.androidApiContract="legacy"]){
  const body=healthy();mutate(body);const legacy=transport(body);await assert.rejects(checkAccessServer(legacy.fetch));assert.equal(legacy.calls.length,1);
 }
});
