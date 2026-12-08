import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
const yaml=readFileSync(new URL("../.github/workflows/publicar-apk-android.yml",import.meta.url),"utf8");
const guard=(fragment)=>{
 const found=yaml.split("\n").map(s=>s.trim()).filter(s=>s.startsWith("[[ ")&&s.includes(fragment));
 assert.equal(found.length,1,fragment);return found[0];
};
const run=(line,env)=>spawnSync("bash",["-c","set -euo pipefail; "+line],{env:{...process.env,...env},encoding:"utf8"});
test("release preflight pins approved source and rejects malformed QA APK digest",()=>{
 const source=guard('QA_APPROVED_SOURCE_SHA" =~'),format=guard('QA_APPROVED_APK_SHA256" =~');
 const sha="a".repeat(40);
 assert.equal(run(source,{GITHUB_SHA:sha,QA_APPROVED_SOURCE_SHA:sha}).status,0);
 assert.notEqual(run(source,{GITHUB_SHA:sha,QA_APPROVED_SOURCE_SHA:"b".repeat(40)}).status,0);
 assert.equal(run(format,{QA_APPROVED_APK_SHA256:"c".repeat(64)}).status,0);
 for(const invalid of ["","abc","g".repeat(64)])assert.notEqual(run(format,{QA_APPROVED_APK_SHA256:invalid}).status,0);
});
test("release and uploaded draft must contain the exact QA-approved bytes",()=>{
 const dir=mkdtempSync(join(tmpdir(),"izzy-apk-digest-"));
 try{
  const data=Buffer.from("synthetic QA fixture");
  writeFileSync(join(dir,"clash-of-izzy-android.apk"),data);
  const digest=createHash("sha256").update(data).digest("hex");
  const local=guard('sha256sum "$RUNNER_TEMP/clash-of-izzy-android.apk"'),remote=guard('sha256sum "$verified/clash-of-izzy-android.apk"');
  assert.ok(yaml.indexOf(local)<yaml.indexOf("gh release create "));
  assert.ok(yaml.indexOf("gh release create ")<yaml.indexOf(remote));
  assert.ok(yaml.indexOf(remote)<yaml.indexOf("gh release edit "));
  for(const line of [local,remote]){
   const env={RUNNER_TEMP:dir,verified:dir,QA_APPROVED_APK_SHA256:digest};
   assert.equal(run(line,env).status,0);
   assert.notEqual(run(line,{...env,QA_APPROVED_APK_SHA256:"0".repeat(64)}).status,0);
  }
 }finally{rmSync(dir,{recursive:true,force:true})}
});
