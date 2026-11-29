import {execFileSync} from "node:child_process";
import {writeFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {setTimeout as delay} from "node:timers/promises";

// Physical device evidence only: never installs, authenticates, captures screens,
// resets device stats, modifies game state, uploads data or contacts production.
export function parseGfxSummary(raw) {
  const read=(pattern)=>{const m=raw.match(pattern);return m?Number(m[1]):null;};
  return {
    frames:read(/Total frames rendered:\s*(\d+)/i),
    jankyFrames:read(/Janky frames:\s*(\d+)/i),
    p50Ms:read(/50th percentile:\s*(\d+(?:\.\d+)?)ms/i),
    p95Ms:read(/95th percentile:\s*(\d+(?:\.\d+)?)ms/i),
    p99Ms:read(/99th percentile:\s*(\d+(?:\.\d+)?)ms/i)
  };
}
export function parseBatteryTemperature(raw){
  const match=raw.match(/^\s*temperature:\s*(-?\d+)\s*$/mi);
  if(!match)return null;
  const value=Number(match[1])/10;
  return Number.isFinite(value)&&value>=-40&&value<=100?value:null;
}
export function parseBatteryLevel(raw){
  const match=raw.match(/^\s*level:\s*(\d+)\s*$/mi);
  const scale=raw.match(/^\s*scale:\s*(\d+)\s*$/mi);
  if(!match||!scale)return null;
  const level=Number(match[1]),max=Number(scale[1]);
  return Number.isSafeInteger(level)&&Number.isSafeInteger(max)&&max>0&&level<=max?Math.round(100*level/max):null;
}
export function parseDeviceMemory(raw){
  const get=key=>{
    const match=raw.match(new RegExp("^"+key+":\\s*(\\d+)\\s*kB\\s*$","m"));
    const value=match?Number(match[1]):null;
    return Number.isSafeInteger(value)&&value>=0?value:null;
  };
  return {totalKb:get("MemTotal"),availableKb:get("MemAvailable")};
}
export function parsePowerSaver(raw){
  return raw.trim()==="1"?true:raw.trim()==="0"?false:null;
}
export function assertPhysical(qemu,bootQemu,model,hardware){
  if(qemu.trim()==="1"||bootQemu.trim()==="1"||/sdk_gphone|android sdk built for|emulator|goldfish|ranchu/i.test(model))
    throw new Error("Emulador recusado: use Android físico.");
  if(!model.trim())throw new Error("Modelo do dispositivo ausente.");
  if(!hardware?.trim()||/ranchu|goldfish|vbox|cuttlefish|qemu/i.test(hardware))throw new Error("Hardware físico não identificado ou emulado.");
}
export function assertSamePid(expected,actual){
  if(!/^\d+$/.test(expected)||expected!==actual)
    throw new Error("Processo Android ausente ou reiniciado durante a coleta.");
}
function adb(...args){
  return execFileSync("adb",["-d",...args],{encoding:"utf8",timeout:20000,stdio:["ignore","pipe","pipe"]}).trim();
}
function readPid(pkg){
  try{return adb("shell","pidof",pkg);}catch{return "";}
}
function getAppVersion(pkg){
  const raw=adb("shell","dumpsys","package",pkg);
  const name=raw.match(/^\s*versionName=(\S+)/m)?.[1];
  const code=raw.match(/^\s*versionCode=(\d+)/m)?.[1];
  if(!name||!code)throw new Error("Versão do pacote não identificada.");
  return {name,code};
}
function sample(pkg,pid){
  assertSamePid(pid,readPid(pkg));
  const gfx=parseGfxSummary(adb("shell","dumpsys","gfxinfo",pkg));
  const mem=adb("shell","dumpsys","meminfo",pkg);
  const pss=mem.match(/TOTAL PSS:\s*(\d+)/i)?.[1]??mem.match(/^\s*TOTAL\s+(\d+)/m)?.[1];
  let batteryTemperatureC=null,batteryLevelPercent=null,systemMemory=null,powerSaver=null;
  try{const battery=adb("shell","dumpsys","battery");batteryTemperatureC=parseBatteryTemperature(battery);batteryLevelPercent=parseBatteryLevel(battery);}catch{}
  try{systemMemory=parseDeviceMemory(adb("shell","cat","/proc/meminfo"));}catch{}
  try{powerSaver=parsePowerSaver(adb("shell","settings","get","global","low_power"));}catch{}
  assertSamePid(pid,readPid(pkg));
  return {elapsedAt:new Date().toISOString(),gfx,appPssKb:pss===undefined?null:Number(pss),batteryTemperatureC,batteryLevelPercent,systemMemory,powerSaver};
}
async function main(){
  const pkg=process.env.ANDROID_QA_PACKAGE||"com.clashofizzy.android.debug";
  if(!["com.clashofizzy.android.debug","com.clashofizzy.android"].includes(pkg))throw new Error("Pacote não autorizado.");
  const seconds=Number(process.env.ANDROID_QA_SECONDS||1800);
  if(!Number.isInteger(seconds)||seconds<60||seconds>3600)throw new Error("Duração entre 60 e 3600 segundos.");
  if(adb("get-state")!=="device")throw new Error("Conecte e autorize exatamente um aparelho Android físico via ADB.");
  const model=adb("shell","getprop","ro.product.model");
  assertPhysical(adb("shell","getprop","ro.kernel.qemu"),adb("shell","getprop","ro.boot.qemu"),model,adb("shell","getprop","ro.hardware"));
  const version=getAppVersion(pkg),pid=readPid(pkg);
  assertSamePid(pid,pid);
  const samples=[];
  const start=Date.now();
  const out={schema:3,package:pkg,version,model,android:adb("shell","getprop","ro.build.version.release"),plannedSeconds:seconds,
    status:"incomplete",samples,
    caveatBaseline:"A primeira amostra é coletada com o jogo aberto; a linha de base pré-abertura, FPS WebGL e trocas de rede exigem evidência separada. Bateria abaixo de 40% é cenário de teste, não prova de limitação de clock.",
    caveat:"gfxinfo mede a UI Android e pode omitir frames WebGL; PSS do app não inclui necessariamente renderizadores isolados. Temperatura da bateria não equivale à temperatura da GPU ou ao estado térmico do SoC. Não comprova FPS, jogabilidade, estabilidade completa, identidade do APK ou qualidade visual."};
  const output=process.env.ANDROID_QA_OUTPUT||"android-physical-evidence.json";
  try{
    for(;;){
      samples.push(sample(pkg,pid));
      if(Date.now()-start>=seconds*1000)break;
      await delay(Math.min(15000,Math.max(1,seconds*1000-(Date.now()-start))));
    }
    out.status="collection-complete";
  }finally{
    out.elapsedSeconds=Math.round((Date.now()-start)/1000);
    writeFileSync(output,JSON.stringify(out,null,2)+"\n",{mode:0o600});
  }
  console.log("Coleta física concluída; ainda requer inspeção manual e métricas WebGL: "+output);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{await main();}catch(error){console.error("Coleta recusada/interrompida:",String(error.message||error));process.exitCode=1;}
}
