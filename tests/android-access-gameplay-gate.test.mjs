import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {checkAccessServer, HEALTH_URL} from "../scripts/check-android-access-server.mjs";
const sha="a".repeat(40);
const invite=readFileSync(new URL("../beta-access.html",import.meta.url),"utf8");
const health=()=>({
 ok:true,status:"ready",androidApiContract:"eldoria-android-v1",releaseSha:sha,maintenance:false,
 checks:{database:true,session:true,schema:true,expeditionSchema:true,overflowSchema:true},
 gameplayReadiness:{expeditionDispatch:true,expeditionOverflow:true},missingTables:[],missingTriggers:[]
});
const pages=["/kingdom.html","/kingdom","/world.html","/world","/market.html","/market"];
const apis=["/api/game/state","/api/game/resource-expeditions/list","/api/game/resource-expeditions/overflow-list"];
function transport({body=health(),badPath,badResponse}={}){
 const calls=[];
 return {calls,fetch:async (url,options)=>{
  const parsed=new URL(url);
  assert.equal(parsed.origin,new URL(HEALTH_URL).origin);
  assert.equal(options.cache,"no-store");
  assert.equal(options.headers["Cache-Control"],"no-cache");
  const path=parsed.pathname;calls.push(path);
  if(path===badPath)return badResponse();
  if(path==="/api/health")return Response.json(body);
  if(path==="/beta-access.html")return new Response(invite,{headers:{"content-type":"text/html"}});
  if(pages.includes(path)){
   assert.equal(options.redirect,"manual");
   return new Response(null,{status:302,headers:{location:"/beta-access.html"}});
  }
  if(apis.includes(path))return Response.json({code:"BETA_INVITE_REQUIRED"},{status:403});
  throw Error("Unexpected route "+path);
 }};
}
test("o APK beta usa o mesmo SHA publicado, o HTML exato e todas as rotas privadas",async()=>{
 const t=transport();
 await checkAccessServer(t.fetch,sha);
 assert.deepEqual(t.calls,["/api/health","/beta-access.html",...pages,...apis]);
});
test("health 200 não substitui SHA, depósito ou esquema válidos",async()=>{
 for(const mutate of [
  b=>b.releaseSha="b".repeat(40),b=>b.maintenance=true,b=>delete b.maintenance,b=>b.checks.expeditionSchema=false,b=>b.checks.overflowSchema=false,
  b=>b.gameplayReadiness.expeditionDispatch=false,b=>b.gameplayReadiness.expeditionOverflow=false,
  b=>b.missingTriggers=["beta_claim_invite_for_session"],b=>b.checks.session=false,
 ]){
  const body=health();mutate(body);
  const t=transport({body});
  await assert.rejects(checkAccessServer(t.fetch,sha),/distribuição bloqueada/);
  assert.deepEqual(t.calls,["/api/health"]);
 }
});
test("o APK não passa se uma entrada anônima abrir, redirecionar para fora ou aceitar API indevida",async()=>{
 for(const route of pages)for(const response of [
  ()=>new Response("game",{status:200}),()=>new Response(null,{status:302,headers:{location:"https://other.invalid/beta-access.html"}}),
  ()=>new Response(null,{status:307,headers:{location:"/kingdom"}})
 ]){
  const t=transport({badPath:route,badResponse:response});
  await assert.rejects(checkAccessServer(t.fetch,sha),/Proteção por convite/);
 }
 for(const path of apis){
  const t=transport({badPath:path,badResponse:()=>Response.json({code:"OTHER"},{status:403})});
  await assert.rejects(checkAccessServer(t.fetch,sha),/Rota beta sem proteção/);
 }
 for(const status of [200,404]){
  const t=transport({badPath:"/beta-access.html",badResponse:()=>new Response(invite+"\n<!-- outra versão -->",{status,headers:{"content-type":"text/html"}})});
  await assert.rejects(checkAccessServer(t.fetch,sha),/Página de convite/);
 }
});
