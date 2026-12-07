import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {verifyBetaMapOnly} from "../scripts/verify-beta-map-only.mjs";

const sha="a".repeat(40), live="b".repeat(40);
const ready={ok:true,status:"ready",releaseSha:live, checks:{
  database:true,schema:true,session:true,overflowSchema:true,expeditionSchema:true
}, gameplayReadiness:{expeditionOverflow:true,expeditionDispatch:true},missingTables:[],missingTriggers:[]};
function makeOptions({files=["world.html","tests/e2e/visual-world-map.spec.js"], state=ready, checkout=sha, status=200}={}){
  const calls=[];
  const opts={source:".",candidate:sha,live,
    async fetcher(url,options){
      assert.equal(url,"https://clash-of-izzy-beta.jorgepereiragha.workers.dev/api/health");
      assert.equal(options.redirect,"error");
      return {status,async json(){return state;}};
    },
    git(bin,args){
      assert.equal(bin,"git");
      calls.push(args);
      if(args[0]==="rev-parse")return checkout;
      if(args[0]==="diff")return files.join("\0")+"\0";
      assert.deepEqual(args,["fetch","--no-tags","origin",live]);
      return "";
    }
  };
  return {opts,calls};
}
test("the map-only guard compares exact served and approved refs without D1 writes",async()=>{
  const {opts,calls}=makeOptions();
  assert.deepEqual(await verifyBetaMapOnly(opts),["world.html","tests/e2e/visual-world-map.spec.js"]);
  assert.deepEqual(calls.at(-1),["diff","--no-renames","--name-only","-z",live,sha,"--"]);
});
test("schema, bindings, backend and packages cannot change in map-only mode",async()=>{
  for(const file of ["worker.js","wrangler.beta.jsonc","migrations/9999.sql","beta/schema.sql","package.json",".github/workflows/beta.yml"]){
    await assert.rejects(verifyBetaMapOnly(makeOptions({files:["world.html",file]}).opts),/Delta fora/);
  }
});
test("bad health, unexpected live SHA, missing schema and stale checkout abort",async()=>{
  for(const bad of [{status:503},{state:{...ready,releaseSha:"c".repeat(40)}},{state:{...ready,missingTables:["table"]}},{state:{...ready,missingTriggers:["trigger"]}}]){
    const {opts,calls}=makeOptions(bad);
    await assert.rejects(verifyBetaMapOnly(opts),/Beta atual|SHA servido/);
    assert.deepEqual(calls,[]);
  }
  await assert.rejects(verifyBetaMapOnly(makeOptions({checkout:live}).opts),/Checkout/);
});
test("the protected workflow gates both D1 commands behind a different mode",()=>{
  const workflow=readFileSync(new URL("../.github/workflows/launch-isolated-beta.yml",import.meta.url),"utf8");
  assert.match(workflow,/\(\(inputs\.confirm_beta_migrations == true && inputs\.confirm_beta_map_only == false\) \|\| \(inputs\.confirm_beta_migrations == false && inputs\.confirm_beta_map_only == true\)\)/);
  assert.match(workflow,/environment: beta-infrastructure/);
  assert.match(workflow,/name: Apply migrations[^\n]+\n\s+if: \$\{\{ inputs\.confirm_beta_migrations \}\}/);
  const deploy=workflow.split("name: Deploy beta Worker")[1].split("name: Require live beta")[0];
  assert.match(deploy,/verifyBetaMapOnly/);
  assert.doesNotMatch(deploy,/wrangler .*d1|CLOUDFLARE_BETA_D1_TOKEN/);
});
