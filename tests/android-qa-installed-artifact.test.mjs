import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {parseInstalledBaseApk,parseQaProvenance,verifyQaInstall} from "../scripts/check-android-qa-install.mjs";

const apk=Buffer.from("504b0304756e69742d746573742d66697874757265","hex");
const digest=createHash("sha256").update(apk).digest("hex");
const base="/data/app/~~Qa+-G==/com.clashofizzy.android-ABcd==/base.apk";
const suite=[
 "source_commit="+"a".repeat(40),
 "apk_sha256="+digest,
 "cert_sha256="+"b".repeat(64),
 "version_name=2.0.1",
 "version_code=5",
 "scope=physical-qa-only; not a public release",
].join("\n")+"\n";
function adb({bytes=apk,code=5,model="Pixel 7",path=base}={}){
 const calls=[];
 const run=(args)=>{calls.push(args);switch(args.join(" ")){
 case "get-state":return "device";
 case "shell getprop ro.kernel.qemu":
 case "shell getprop ro.boot.qemu":return "0";
 case "shell getprop ro.product.model":return model;
 case "shell getprop ro.hardware":return "tensor";
 case "shell dumpsys package com.clashofizzy.android":return " versionName=2.0.1\n versionCode="+code+" minSdk=24";
 case "shell pm path com.clashofizzy.android":return "package:"+path;
 case "exec-out cat "+base:return bytes;
 default:throw new Error("Comando fora do contrato.");
 }};
 return {run,calls};
}
test("installed base APK must match the verified QA artifact byte for byte",()=>{
 const {run,calls}=adb();
 assert.deepEqual(verifyQaInstall(suite,run),{status:"installed-artifact-matches",package:"com.clashofizzy.android",
  version:"2.0.1",versionCode:5,commit:"a".repeat(40),apkSha256:digest});
 assert.equal(calls.filter(e=>e[0]==="exec-out").length,1);
 assert.throws(()=>verifyQaInstall(suite,adb({bytes:Buffer.concat([apk,Buffer.from("X")])}).run),/SHA-256/);
});
test("old versions and emulators are rejected before reading or copying anything",()=>{
 for(const [opts,error] of [[{code:4},/versão/],[{model:"sdk_gphone64"},/Emulador/]]){
  const {run,calls}=adb(opts);
  assert.throws(()=>verifyQaInstall(suite,run),error);
  assert.equal(calls.some(c=>c[0]==="exec-out"),false);
 }
});
test("split, debug, traversal and shell-special APK paths are refused",()=>{
 assert.equal(parseInstalledBaseApk("package:"+base),base);
 for(const bad of [base+"\npackage:/data/app/split.apk",base.replace("android-","android.debug-"),
   base.replace("~~Qa+-G==",".."),base.replace("~~Qa+-G==","bad;echo"),"/sdcard/base.apk"]){
  assert.throws(()=>parseInstalledBaseApk("package:"+bad),/APK base único/);
 }
});
test("provenance refuses duplicate fields, old version codes and unsigned or debug metadata",()=>{
 for(const bad of [suite+"version_code=5\n",suite.replace("version_code=5","version_code=4"),
   suite.replace("physical-qa-only","debug"),suite.replace("cert_sha256","signature")])
  assert.throws(()=>parseQaProvenance(bad),/Procedência/);
});
