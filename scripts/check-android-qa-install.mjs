import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readFileSync,statSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {assertPhysical} from "./android-physical-evidence.mjs";

const packageId="com.clashofizzy.android";
const sha256=/^[0-9a-f]{64}$/;
const semver=/^(?:[2-9]|[1-9][0-9]+)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)$/;
const maxBytes=64*1024*1024;
const required=["source_commit","apk_sha256","cert_sha256","version_name","version_code","scope"];

export function parseQaProvenance(raw){
  if(typeof raw!=="string"||Buffer.byteLength(raw)>4096)throw new Error("Procedência do APK inválida.");
  const fields=Object.create(null);
  for(const line of raw.trim().split(/\r?\n/)){
    const separator=line.indexOf("=");
    const key=line.slice(0,separator),value=line.slice(separator+1);
    if(separator<1||!required.includes(key)||Object.hasOwn(fields,key))throw new Error("Procedência do APK inválida.");
    fields[key]=value;
  }
  if(!required.every(key=>Object.hasOwn(fields,key))||!(/^[0-9a-f]{40}$/.test(fields.source_commit))||
    !sha256.test(fields.apk_sha256)||!sha256.test(fields.cert_sha256)||!semver.test(fields.version_name)||
    !/^[1-9][0-9]{0,8}$/.test(fields.version_code)||Number(fields.version_code)<5||
    fields.scope!=="physical-qa-only; not a public release")throw new Error("Procedência do APK não corresponde ao candidato oficial de QA.");
  return fields;
}

export function parseInstalledBaseApk(raw){
  const lines=raw.trim().split(/\r?\n/);
  // A direct-distribution candidate is one APK, not an App Bundle or a split install.
  // Restrict all path characters because adb invokes the device shell.
  const match=lines.length===1?lines[0].match(/^package:(\/data\/app\/(?:[A-Za-z0-9_+.~=\-]+\/)*com\.clashofizzy\.android-[A-Za-z0-9_+.~=\-]+\/base\.apk)$/):null;
  if(!match||match[1].split("/").some(part=>part===".."||part==="."))throw new Error("APK base único do pacote oficial não identificado.");
  return match[1];
}

export function verifyQaInstall(raw,run){
  const source=parseQaProvenance(raw);
  const text=(...args)=>run(args,{encoding:"utf8",maxBuffer:1024*1024}).trim();
  const prop=key=>text("shell","getprop",key);
  if(text("get-state")!=="device")throw new Error("Conecte e autorize um aparelho Android via USB.");
  assertPhysical(prop("ro.kernel.qemu"),prop("ro.boot.qemu"),prop("ro.product.model"),prop("ro.hardware"));
  const info=text("shell","dumpsys","package",packageId);
  const version=info.match(/^\s*versionName=(\S+)\s*$/m)?.[1];
  const code=info.match(/^\s*versionCode=(\d+)(?:\s|$)/m)?.[1];
  if(version!==source.version_name||code!==source.version_code)throw new Error("A versão no aparelho difere do candidato de QA.");
  const path=parseInstalledBaseApk(text("shell","pm","path",packageId));
  const bytes=run(["exec-out","cat",path],{maxBuffer:maxBytes});
  if(!Buffer.isBuffer(bytes)||bytes.length<4||bytes.length>maxBytes||bytes.readUInt32LE(0)!==0x04034b50)
    throw new Error("Não foi possível ler os bytes do APK instalado.");
  const observed=createHash("sha256").update(bytes).digest("hex");
  if(observed!==source.apk_sha256)throw new Error("O SHA-256 do APK instalado não corresponde ao artefato de QA.");
  return {status:"installed-artifact-matches",package:packageId,version,versionCode:Number(code),commit:source.source_commit,apkSha256:observed};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const file=process.argv[2];
    if(!file||process.argv.length!==3||!statSync(file).isFile()||statSync(file).size>4096)
      throw new Error("Uso: node scripts/check-android-qa-install.mjs caminho/do/arquivo.apk.provenance.txt");
    const result=verifyQaInstall(readFileSync(file,"utf8"),(args,opts)=>execFileSync("adb",["-d",...args],{
      ...opts,timeout:20000,stdio:["ignore","pipe","pipe"]
    }));
    console.log(JSON.stringify(result,null,2));
  }catch(error){
    console.error("Verificação recusada:",String(error.message||error));
    process.exitCode=1;
  }
}
