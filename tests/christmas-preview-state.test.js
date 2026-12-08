import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {handleChristmasPreviewState} from "../christmas-preview-state.js";
const env={ENVIRONMENT:"preview",GAME_4X_SYSTEMS_ENABLED:"true",CHRISTMAS_EVENT_ENABLED:"true"};
const now=new Date("2026-12-18T21:00:00Z");
const json=(body,status=200)=>({body,status});
const req=method=>new Request("https://preview.invalid/api/game/christmas",{method});
function db(stars=120,tiers=[1]){
 const calls=[];
 return {calls,prepare(sql){
  assert.match(sql,/^SELECT /);return {bind(id){assert.equal(id,"authenticated-player");calls.push(sql);return sql}}
 },async batch(statements){
  assert.equal(statements.length,2);
  return [{results:stars===null?[]:[{stars}]},{results:tiers.map(tier=>({tier}))}];
 }};
}
test("closed flags and production refuse before any DB access",async()=>{
 for(const e of [undefined,{...env,ENVIRONMENT:"production"},{...env,ENVIRONMENT:"beta"},{...env,CHRISTMAS_EVENT_ENABLED:"false"}]){
  const response=await handleChristmasPreviewState(req("GET"),e,"authenticated-player",json,now);
  assert.equal(response.status,404);
 }
});
test("all writes blocked before DB access even in enabled Preview",async()=>{
 for(const method of ["POST","PUT","PATCH","DELETE"]){
  const response=await handleChristmasPreviewState(req(method),env,"authenticated-player",json,now);
  assert.equal(response.status,405);
 }
});
test("read uses only authenticated identity, persisted balance and server clock",async()=>{
 const DB=db();
 const result=await handleChristmasPreviewState(new Request("https://preview.invalid/api/game/christmas?stars=9999&playerId=other&now=2027-01-08"),{...env,DB},"authenticated-player",json,now);
 assert.equal(result.status,200);
 assert.equal(DB.calls.length,2);
 assert.equal(result.body.stars,120);
 assert.equal(result.body.bossWindow,true);
 assert.equal(result.body.writesEnabled,false);
 assert.equal(result.body.milestones[0].claimed,true);
 assert.equal(result.body.milestones[1].eligibleForPreview,true);
 assert.ok(result.body.milestones.every(m=>m.claimEnabled===false));
});
test("missing realm or invalid ledger state never pretends a valid balance",async()=>{
 for(const [stars,tiers,status] of [[null,[],404],[-1,[],503],[1876,[],503],[100,[1,1],503],[100,[99],503]]){
  const response=await handleChristmasPreviewState(req("GET"),{...env,DB:db(stars,tiers)},"authenticated-player",json,now);
  assert.equal(response.status,status);
 }
});
test("worker routes through existing game identity guard",()=>{
 const source=readFileSync(new URL("../worker.js",import.meta.url),"utf8");
 const block=source.slice(source.indexOf('const isGamePath=url.pathname.startsWith("/api/game/")'));
 assert.match(block,/const playerId=await gameIdentity\(request,env\);[\s\S]*?if\(!playerId\)return json\([\s\S]*?401\);[\s\S]*?if\(url\.pathname==="\/api\/game\/christmas"\)\{\s*return await handleChristmasPreviewState\(request,env,playerId,json\);/);
});
