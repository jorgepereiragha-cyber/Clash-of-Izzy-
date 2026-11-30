import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {checkAccessServer as verifyAccessServer,HEALTH_URL} from "../scripts/check-android-access-server.mjs";
const SHA="a".repeat(40);
const checkAccessServer=fetchImpl=>verifyAccessServer(fetchImpl,SHA);
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const health={ok:true,status:"ready",androidApiContract:"eldoria-android-v1",releaseSha:SHA,checks:{database:true,session:true,schema:true,expeditionSchema:true},missingTables:[],missingTriggers:[]};
function mock(body=health,location="/beta-access.html",status=200,gateStatus=403,pageStatus=200,pageHtml=read("beta-access.html")){
 return async url=>{
  if(url===HEALTH_URL)return Response.json(body,{status});
  if(url.endsWith("/api/game/state")||url.endsWith("/api/game/resource-expeditions/list"))return Response.json({code:"BETA_INVITE_REQUIRED"},{status:gateStatus});
  if(url.endsWith("/beta-access.html"))return new Response(pageHtml,{status:pageStatus,headers:{"content-type":"text/html"}});
  return new Response(null,{status:302,headers:{location}});
 };
}
test("access distribution requires real readiness and closed invitation gate",async()=>{
 await checkAccessServer(mock());
 for(const expeditionSchema of [undefined,false,1,"true"]){
  await assert.rejects(checkAccessServer(mock({...health,checks:{...health.checks,expeditionSchema}})),/distribuição bloqueada/);
 }
 await assert.rejects(checkAccessServer(mock({...health,missingTriggers:["trigger"]})));
 await assert.rejects(checkAccessServer(mock({...health,missingTriggers:undefined})));
 await assert.rejects(checkAccessServer(mock(health,"/kingdom.html")));
 await assert.rejects(checkAccessServer(mock(health,"https://other.example/beta-access.html")));
 await assert.rejects(checkAccessServer(mock(health,"/beta-access.html",503)));
 await assert.rejects(checkAccessServer(mock(health,"/beta-access.html",200,200)));
 await assert.rejects(checkAccessServer(mock(health,"/beta-access.html",200,403,404)));
 await assert.rejects(checkAccessServer(mock(health,"/beta-access.html",200,403,200,read("beta-access.html").replaceAll("Clash of Eldoria","Clash of Izzy"))),/Página de convite/);
 await assert.rejects(checkAccessServer(mock(health,"/beta-access.html",200,403,200,read("beta-access.html")+"<!-- stale asset -->")),/Página de convite/);
});
test("public name is clean; technical identity remains distinct",()=>{
 const gradle=read("android-sideload/app/build.gradle");
 assert.equal((gradle.match(/appLabel: 'Clash of Eldoria'/g)||[]).length,2);
 assert.doesNotMatch(gradle,/appLabel: 'Clash of Izzy/);
 assert.match(read("beta-access.html"),/<h1>Clash of Eldoria<\/h1>/);
 assert.match(read("beta-access.html"),/"session","schema","expeditionSchema"/);
 assert.match(gradle,/applicationIdSuffix '\.beta'/);
 assert.doesNotMatch(read("beta-access.html"),/Beta fechado|Entrar no beta|Servidor beta/i);
 assert.equal(read("portal.html"),read("public-portal/portal.html"));
 const portal=read("portal.html");
 assert.match(portal,/id="download-invite" aria-disabled="true"/);
 assert.match(portal,/r\.prerelease === true/);
 assert.match(portal,/release\.tag_name \+ "\/" \+ expected/);
 const workflow=read(".github/workflows/android-beta-apk.yml");
 assert.match(workflow,/inputs\.publish_invite_installer == true/);
 assert.match(workflow,/--prerelease --draft --latest=false/);
 assert.match(workflow,/node scripts\/check-android-access-server\.mjs/);
 assert.ok(workflow.includes("versionCode='${GITHUB_RUN_NUMBER}'"),"signed APK must match workflow run number");
 assert.ok(workflow.includes("versionName='2.0.${GITHUB_RUN_NUMBER}-acesso'"),"signed APK must be the Eldoria 2.0 access generation");
 assert.ok(workflow.indexOf("APK de acesso nao corresponde") < workflow.indexOf("Publicar somente artefato temporario"),"metadata check precedes distribution");
});
