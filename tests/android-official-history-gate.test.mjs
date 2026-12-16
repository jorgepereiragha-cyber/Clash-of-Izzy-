import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const cases=[
 ["android-candidate-apk.yml","configured_cert","Compilar candidato com a chave comercial permanente"],
 ["publicar-apk-android.yml","cert","Compilar release assinada"]
];
for(const [file,pin,build] of cases){
 const s=read(".github/workflows/"+file);
 const lines=s.split("\n").map(l=>l.trim());
 const format=lines.find(l=>l.startsWith("[[ ")&&l.includes('OFFICIAL_200_APK_SHA256" =~'));
 const comparison=lines.find(l=>l.startsWith("[[ ")&&l.includes('"$'+pin+'" == "$historical_cert"'));
 const keycheck=lines.find(l=>l.startsWith("[[ ")&&l.includes('"$key_cert" == "$expected"'));
 const run=(line,env)=>spawnSync("bash",["-c","set -euo pipefail; "+line],{env:{...process.env,...env},encoding:"utf8"}).status;
 test(file+": historical official certificate reference required and compared before signing",()=>{
  assert.ok(format&&comparison&&keycheck);
  assert.ok(s.indexOf(format)<s.indexOf(comparison));
  assert.ok(s.indexOf(comparison)<s.indexOf(build));
  assert.ok(s.indexOf(keycheck)<s.indexOf(build));
  assert.match(s,/vars\.ANDROID_OFFICIAL_200_CERT_SHA256/);
  assert.match(s,/vars\.ANDROID_OFFICIAL_200_APK_SHA256/);
  const digest="a".repeat(64);
  assert.equal(run(format,{historical_cert:digest,OFFICIAL_200_APK_SHA256:digest}),0);
  assert.notEqual(run(format,{historical_cert:"",OFFICIAL_200_APK_SHA256:digest}),0);
  assert.notEqual(run(format,{historical_cert:digest,OFFICIAL_200_APK_SHA256:""}),0);
  assert.notEqual(run(format,{historical_cert:"g".repeat(64),OFFICIAL_200_APK_SHA256:digest}),0);
  assert.equal(run(comparison,{[pin]:digest,historical_cert:digest}),0);
  assert.notEqual(run(comparison,{[pin]:"b".repeat(64),historical_cert:digest}),0);
  assert.equal(run(keycheck,{key_cert:digest,expected:digest}),0);
  assert.notEqual(run(keycheck,{key_cert:"b".repeat(64),expected:digest}),0);
 });
}
