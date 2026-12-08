import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,writeFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {spawnSync} from "node:child_process";

const db={binding:"DB",database_id:"6674c0ac-3636-4e57-bff8-23cf60ab9637"};
const closed={ENVIRONMENT:"preview",GAME_4X_SYSTEMS_ENABLED:"true",COMMERCIAL_SALES_ENABLED:"false",MP_PAYMENTS_ENABLED:"false",NUBANK_PIX_ENABLED:"false",PAYMENTS_LIVE_ENABLED:"false"};
const config={name:"clash-of-izzy-4x-api-smoke",workers_dev:false,triggers:{crons:[]},vars:closed,d1_databases:[db]};
const networkGuard="data:text/javascript,"+encodeURIComponent("globalThis.fetch=()=>{console.error('UNEXPECTED_NETWORK');process.exit(98)}");

for(const [label,change,base] of [
 ["production database",c=>c.d1_databases[0].database_id="7e63af59-d9ff-4159-a9cf-b02e35b92605"],
 ["additional database binding",c=>c.d1_databases.push({...db,binding:"OTHER"})],
 ["non-preview environment",c=>c.vars.ENVIRONMENT="production"],
 ["enabled payments",c=>c.vars.NUBANK_PIX_ENABLED="true"],
 ["public worker route",c=>c.workers_dev=true],
 ["live cron",c=>c.triggers.crons=["* * * * *"]],
 ["public HTTP target",()=>{},"https://clash-of-izzy.invalid:8787"],
]) test("two-account smoke rejects "+label+" before any network request",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"izzy-preview-guard-"));
 try{
  const copy=structuredClone(config);
  change(copy);
  const cfg=join(dir,"preview.json");
  await writeFile(cfg,JSON.stringify(copy));
  const result=spawnSync(process.execPath,["--import",networkGuard,"scripts/4x-preview-live-smoke.mjs"],{
    encoding:"utf8",env:{...process.env,STAGING_CONFIG_PATH:cfg,GAME_SMOKE_BASE:base||"http://127.0.0.1:8787",
      CLOUDFLARE_ACCOUNT_ID:"0".repeat(32),CLOUDFLARE_API_TOKEN:"fake-not-a-secret"}});
  assert.equal(result.status,1,result.stderr);
  assert.match(result.stderr,/AssertionError/);
  assert.doesNotMatch(result.stderr,/UNEXPECTED_NETWORK/);
 }finally{await rm(dir,{recursive:true,force:true})}
});
