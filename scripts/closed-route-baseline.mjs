const API="https://api.cloudflare.com/client/v4", SCRIPT="clash-of-izzy";
const SHA_RE=/^[a-f0-9]{40}$/, UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_RE=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const OPS=["promotion","first_install","resume"];
export const GAMEPLAY_KEYS=Object.freeze(["GAME_4X_SYSTEMS_ENABLED","CITY_SPECIAL_BUILDINGS_ENABLED","PRODUCTION_CANONICAL_WORLD_ENABLED","PRODUCTION_WORLD_COORDINATES_VERIFIED","PRODUCTION_MONSTER_HUNT_ACCOUNTING_ENABLED","PRODUCTION_MONSTER_HUNTS_ENABLED","PRODUCTION_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED","PRODUCTION_GATHERING_5M_ENABLED","PRODUCTION_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED","PRODUCTION_EXPEDITION_OVERFLOW_ACCESS_ENABLED","PRODUCTION_EXPEDITION_OVERFLOW_SETTLEMENT_ENABLED","WORLD_REALTIME_INVALIDATION_ENABLED"]);
export const COMMERCIAL_KEYS=Object.freeze(["COMMERCIAL_SALES_ENABLED","MP_PAYMENTS_ENABLED","LEVEL_PACKS_ENABLED","LEVEL_PACKS_PUBLIC_ENABLED","LEVEL_PACKS_PROPOSED_PRICES_APPROVED","NUBANK_PIX_ENABLED","NUBANK_PIX_RECEIVER_VERIFIED"]);
const MONTHS={JAN:1,FEB:2,MAR:3,APR:4,MAY:5,JUN:6,JUL:7,AUG:8,SEP:9,OCT:10,NOV:11,DEC:12};
const DOWS={SUN:1,MON:2,TUE:3,WED:4,THU:5,FRI:6,SAT:7};
const leap=y=>(y%4===0&&y%100!==0)||y%400===0;
const dim=(y,m)=>[31,leap(y)?29:28,31,30,31,30,31,31,30,31,30,31][m-1];
export function validDate(s){
 if(typeof s!=="string")return false;
 const m=s.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|[+-]\d{2}:\d{2})$/);
 if(!m)return false;
 const y=+m[1],mo=+m[2],d=+m[3],h=+m[4],mi=+m[5],sec=+m[6],off=m[7];
 if(mo<1||mo>12||d<1||d>dim(y,mo)||h>23||mi>59||sec>59)return false;
 if(off!=="Z"){const oh=+off.slice(1,3),om=+off.slice(4,6);if(oh>14||om>59||(oh===14&&om!==0))return false;}
 return !Number.isNaN(Date.parse(s));
}
function cronPart(part,min,max,names,field){
 if(field==="dom"){if(part==="L"||part==="LW")return true;if(/^\d{1,2}W$/.test(part)){const d=+part.slice(0,-1);return d>=1&&d<=31;}if(/^L-\d{1,2}$/.test(part)){const d=+part.slice(2);return d>=0&&d<=30;}}
 if(field==="dow"){if(part==="L"||/^[1-7]L$/.test(part))return true;if(/^[A-Z]{3}L$/.test(part))return Object.hasOwn(DOWS,part.slice(0,3));if(/^[1-7]#[1-5]$/.test(part))return true;if(/^[A-Z]{3}#[1-5]$/.test(part))return Object.hasOwn(DOWS,part.slice(0,3));}
 let base=part;
 if(part.includes("/")){const seg=part.split("/");if(seg.length!==2||!/^\d+$/.test(seg[1]))return false;base=seg[0];if(+seg[1]<1)return false;}
 if(base==="*")return true;
 const conv=v=>/^\d+$/.test(v)?+v:(names&&v.toUpperCase() in names?names[v.toUpperCase()]:NaN);
 if(base.includes("-")){const seg=base.split("-");if(seg.length!==2||/^\d+$/.test(seg[0])!==/^\d+$/.test(seg[1]))return false;const a=conv(seg[0]),b=conv(seg[1]);return !Number.isNaN(a)&&!Number.isNaN(b)&&a>=min&&a<=max&&b>=min&&b<=max&&a<=b;}
 const a=conv(base);return !Number.isNaN(a)&&a>=min&&a<=max;
}
export function validCron(expr){
 if(typeof expr!=="string")return false;
 const f=expr.trim().split(/\s+/);if(f.length!==5)return false;
 const specs=[["min",0,59,null],["hour",0,23,null],["dom",1,31,null],["month",1,12,MONTHS],["dow",1,7,DOWS]];
 for(let i=0;i<5;i++){for(const p of f[i].split(",")){if(!p||!cronPart(p.toUpperCase(),specs[i][1],specs[i][2],specs[i][3],specs[i][0]))return false;}}
 return true;
}
async function getJson(f,url,token){const r=await f(url,{method:"GET",redirect:"error",headers:{Authorization:"Bearer "+token,Accept:"application/json"},signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error("HTTP "+r.status);const b=await r.json();if(b?.success!==true)throw Error("API nao confirmou sucesso");return b.result;}
async function getList(f,url,token,{requireInfo=false,dedupe="id",verifyAccount=null}={}){
 let page=1,all=[],seen=new Set(),firstInfo=null;
 for(;;){
  const sep=url.includes("?")?"&":"?";
  const r=await f(url+sep+"page="+page+"&per_page=50",{method:"GET",redirect:"error",headers:{Authorization:"Bearer "+token,Accept:"application/json"},signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error("HTTP "+r.status);const b=await r.json();if(b?.success!==true)throw Error("API nao confirmou sucesso");
  if(!Array.isArray(b.result))throw Error("inventario malformado");
  for(const it of b.result){
   if(it===null||typeof it!=="object"||Array.isArray(it))throw Error("elemento malformado");
   if(verifyAccount&&it.account?.id!==verifyAccount)throw Error("zona de outra conta");
   const k=it[dedupe];if(typeof k!=="string"||!k.trim())throw Error("registro sem identificador");if(seen.has(k))throw Error("registro duplicado na paginacao");seen.add(k);
  }
  all=all.concat(b.result);const info=b.result_info;
  if(info!==undefined){
   if(!info||typeof info!=="object"||Array.isArray(info)||!Number.isSafeInteger(info.total_pages)||info.total_pages<0||!Number.isSafeInteger(info.total_count)||info.total_count<0||info.page!==page||!Number.isSafeInteger(info.count)||info.count<0||!Number.isSafeInteger(info.per_page)||info.per_page<1)throw Error("result_info inconsistente");
   if(info.total_pages===0&&(info.total_count!==0||b.result.length!==0||page!==1))throw Error("total_pages zero inconsistente");
   if(page>Math.max(1,info.total_pages)||b.result.length>info.per_page)throw Error("pagina fora do inventario");
   if(firstInfo){if(info.total_pages!==firstInfo.total_pages||info.total_count!==firstInfo.total_count||info.per_page!==firstInfo.per_page)throw Error("metadados alterados durante paginacao");}else firstInfo=info;
   if(typeof info.count==="number"&&b.result.length!==info.count)throw Error("contagem da pagina divergente");
   if(page>=info.total_pages)break;if(!b.result.length)throw Error("pagina intermediaria vazia");if(page>=10000)throw Error("limite de paginacao excedido");page++;
  }else{if(requireInfo||firstInfo||page!==1)throw Error("paginacao obrigatoria ausente ou interrompida");break;}
 }
 if(firstInfo&&all.length!==firstInfo.total_count)throw Error("total_count divergente do obtido");
 return all;
}
const PRODUCTION_D1="7e63af59-d9ff-4159-a9cf-b02e35b92605";
function getCriticalBindingIds(bindings) {
  const db=bindings.filter(x=>x?.name==="DB" || x?.type==="d1");
  if(db.length!==1 || db[0].name!=="DB" || db[0].type!=="d1" ||
    [db[0].database_id,db[0].id].filter(x=>x!==undefined).length===0 ||
    [db[0].database_id,db[0].id].some(x=>x!==undefined && x!==PRODUCTION_D1))
    throw Error("binding D1 de producao divergente");
  const room=bindings.filter(x=>x?.name==="ELDORIA_ROOM" || x?.type==="durable_object_namespace");
  if(room.length!==1 || room[0].name!=="ELDORIA_ROOM" ||
    room[0].type!=="durable_object_namespace" || room[0].class_name!=="EldoriaRoom" ||
    typeof room[0].namespace_id!=="string" || !/^[a-f0-9]{32}$/.test(room[0].namespace_id) ||
    (room[0].script_name!==undefined && room[0].script_name!==SCRIPT) ||
    (room[0].environment!==undefined && room[0].environment!=="production") ||
    room[0].dispatch_namespace!==undefined) throw Error("namespace realtime de producao divergente");
  return {d1Id:PRODUCTION_D1,roomId:room[0].namespace_id};
}

export async function verifyClosedRouteBaseline({fetchImpl=fetch,accountId,token,expectedPreviousSha,requireCriticalBindings=false,previousIdentity=null}={}){
  if(typeof expectedPreviousSha!=="string"||!SHA_RE.test(expectedPreviousSha))throw Error("SHA anterior aprovado invalido.");
  if(typeof accountId!=="string"||!/^[a-f0-9]{32}$/.test(accountId))throw Error("CLOUDFLARE_ACCOUNT_ID invalido.");
  if(typeof token!=="string"||!token||/\s/.test(token))throw Error("CLOUDFLARE_API_TOKEN ausente/invalido.");
  const checks=[];const run=async(n,fn,req=true)=>{try{checks.push({name:n,required:req,ok:true,detail:await fn()||"OK"});return true}catch(e){checks.push({name:n,required:req,ok:false,detail:String(e?.message||e).slice(0,135)});return false}};
  const base=`${API}/accounts/${accountId}/workers/scripts/${SCRIPT}`;
  let activeVersionId=null,maintenance=null,releaseSha=null,cron=null,exposureClosed=false,criticalBindings=null;
  let deployment=null;
  async function readDeployment() {
    const rows=(await getJson(fetchImpl,base+"/deployments",token))?.deployments;
    if(!Array.isArray(rows)||!rows.length)throw Error("historico indisponivel");
    if(rows.some(r=>!validDate(r?.created_on)))throw Error("data de deployment invalida");
    const withTs=rows.map(r=>({r,ts:Date.parse(r.created_on)})).sort((a,b)=>a.ts-b.ts);
    const {r:latest,ts}=withTs[withTs.length-1];
    if(withTs.filter(x=>x.ts===ts).length!==1)throw Error("deployment ambiguo (mesmo timestamp)");
    const v=latest.versions;if(!Array.isArray(v)||v.length!==1||v[0]?.percentage!==100)throw Error("versao unica a 100% nao comprovada");
    if(typeof v[0].version_id!=="string"||!UUID_RE.test(v[0].version_id))throw Error("UUID da versao invalido");
    if(requireCriticalBindings && (typeof latest.id!=="string"||!UUID_RE.test(latest.id)))throw Error("UUID do deployment invalido");
    return {versionId:v[0].version_id, id:latest.id, ts};
  }
  const depOk=await run("Deployment ativo unico a 100%",async()=>{
    deployment=await readDeployment();
    activeVersionId=deployment.versionId;
    return "UUID "+activeVersionId;});
  if(depOk)await run("Bindings (SHA/4X/comercio/manutencao)",async()=>{
    const bindings=(await getJson(fetchImpl,base+"/versions/"+activeVersionId,token))?.resources?.bindings;
    if(!Array.isArray(bindings))throw Error("bindings indisponiveis");
    const m=new Map();for(const b of bindings)if(b?.type==="plain_text"&&typeof b.name==="string"){if(m.has(b.name))throw Error("binding duplicado: "+b.name);m.set(b.name,b.text);}
    releaseSha=m.get("ELDORIA_RELEASE_SHA");if(releaseSha!==expectedPreviousSha)throw Error("SHA da versao != aprovado");
    for(const k of GAMEPLAY_KEYS)if(m.get(k)!=="true")throw Error("flag 4X nao true: "+k);
    if(m.get("CIVILIZATION_ENABLED")!=="true")throw Error("civilizacoes divergente");
    for(const k of COMMERCIAL_KEYS)if(m.get(k)!=="false")throw Error("comercio nao false: "+k);
    maintenance=m.get("PRODUCTION_MAINTENANCE_MODE");if(maintenance!=="true"&&maintenance!=="false")throw Error("manutencao nao observavel");
    if(requireCriticalBindings) {
      const watched=new Set(["ELDORIA_RELEASE_SHA","CIVILIZATION_ENABLED","PRODUCTION_MAINTENANCE_MODE",...GAMEPLAY_KEYS,...COMMERCIAL_KEYS]);
      if(bindings.some(b=>watched.has(b?.name)&&b.type!=="plain_text"))throw Error("tipo divergente em binding obrigatorio");
      criticalBindings=getCriticalBindingIds(bindings);
    }
    return "SHA + 12 flags + comercio false + manutencao="+maintenance;});
  await run("Exposicao fechada (workers.dev + previews + dominios + rotas)",async()=>{
    const sub=await getJson(fetchImpl,base+"/subdomain",token);
    if(sub?.enabled!==false)throw Error("workers.dev nao desativado");
    if(sub?.previews_enabled!==false)throw Error("previews nao desativados ou nao informados");
    const domains=await getList(fetchImpl,`${API}/accounts/${accountId}/workers/domains`,token,{requireInfo:true,dedupe:"id"});
    for(const d of domains)if(typeof d.hostname!=="string"||!d.hostname||typeof d.service!=="string"||!d.service)throw Error("dominio sem identificacao");
    if(domains.some(d=>d.service===SCRIPT))throw Error("custom domain anexado");
    const zones=await getList(fetchImpl,`${API}/zones?account.id=${accountId}`,token,{requireInfo:true,dedupe:"id",verifyAccount:accountId});
    if(zones.length===0)throw Error("Lista de zonas vazia sem prova explicita de cobertura de conta");
    for(const z of zones){if(typeof z.id!=="string"||!/^[a-f0-9]{32}$/i.test(z.id))throw Error("zona sem id valido");const routes=await getList(fetchImpl,`${API}/zones/${z.id}/workers/routes`,token,{requireInfo:false,dedupe:"id"});if(routes.length)throw Error("ha rotas na zona "+z.id);}
    exposureClosed=true;return "sem superficie publica (inventario completo)";});
  await run("Cron inventariado",async()=>{
    const s=await getJson(fetchImpl,base+"/schedules",token);
    if(!Array.isArray(s?.schedules))throw Error("cron malformado/nao informado");
    for(const x of s.schedules){if(!x||typeof x.cron!=="string")throw Error("entrada de cron ausente ou nao string");if(!validCron(x.cron))throw Error("expressao cron invalida: "+x.cron);}
    cron=s.schedules.map(x=>x.cron);return JSON.stringify(cron);});
  if(requireCriticalBindings && depOk && previousIdentity)await run("Bindings verificados na versao anterior",async()=>{
    const {versionId,sha,roomId}=previousIdentity;
    if(typeof versionId!=="string" || !UUID_RE.test(versionId) ||
      typeof sha!=="string" || !SHA_RE.test(sha) ||
      typeof roomId!=="string" || !/^[a-f0-9]{32}$/.test(roomId))
      throw Error("identidade anterior invalida");
    const metadata=await getJson(fetchImpl,base+"/versions/"+versionId,token);
    const bindings=metadata?.resources?.bindings;
    if(!Array.isArray(bindings))throw Error("bindings anteriores indisponiveis");
    const release=bindings.filter(b=>b?.name==="ELDORIA_RELEASE_SHA");
    if(release.length!==1 || release[0].type!=="plain_text" || release[0].text!==sha)
      throw Error("SHA anterior divergente");
    if(getCriticalBindingIds(bindings).roomId!==roomId)throw Error("namespace anterior divergente");
  });
  if(requireCriticalBindings && depOk)await run("Deployment permaneceu estavel durante a leitura",async()=>{
    const after=await readDeployment();
    if(after.id!==deployment.id || after.versionId!==deployment.versionId || after.ts!==deployment.ts)
      throw Error("deployment mudou durante a coleta");
  });
  return{proven:checks.every(c=>c.ok||!c.required),checks,activeVersionId,releaseSha,maintenance,cron,exposureClosed, ...(requireCriticalBindings ? {criticalBindings} : {})};
}
export function buildFrozenDeployVars({operation,targetSha,baseVars}){
  if(typeof targetSha!=="string"||!SHA_RE.test(targetSha))throw Error("target SHA invalido.");
  if(!OPS.includes(operation))throw Error("operacao desconhecida.");
  const v={...baseVars};for(const k of GAMEPLAY_KEYS){if(v[k]!=="true")throw Error("flag 4X divergente: "+k);v[k]="true";}
  if(v.CIVILIZATION_ENABLED!=="true")throw Error("civilizacoes divergente");
  for(const k of COMMERCIAL_KEYS){if(v[k]!=="false")throw Error("comercio nao false: "+k);v[k]="false";}
  v.PRODUCTION_MAINTENANCE_MODE=operation==="resume"?"false":"true";v.ELDORIA_RELEASE_SHA=targetSha;return v;
}
export function frozenRouteConfig(op){if(!OPS.includes(op))throw Error("operacao desconhecida.");return op==="resume"?{workers_dev:true,preview_urls:false}:{workers_dev:false,preview_urls:false};}
export function assertPrivateResumePrecondition({accessEvidence,approvedSha,targetSha,maintenanceAfter}){
  if(accessEvidence?.hostnameProtected!==true||accessEvidence?.anonymousDenied!==true||accessEvidence?.authenticatedAccess!==true||accessEvidence?.websocketHomologated!==true)throw Error("Access: autenticacao, negacao anonima e WebSocket nao comprovados.");
  if(typeof approvedSha!=="string"||!SHA_RE.test(approvedSha)||typeof targetSha!=="string"||!SHA_RE.test(targetSha)||approvedSha!==targetSha)throw Error("retomada exige o mesmo SHA aprovado valido.");
  if(maintenanceAfter!==false)throw Error("retomada exige manutencao desativada.");return true;
}
export function assertQuiescentEvidence({confirmQuiescent,proof}){
  if(confirmQuiescent!==true)throw Error("confirm_quiescent nao autorizado.");
  if(typeof proof?.writerIsolationRunId!=="string"||!/^[1-9][0-9]*$/.test(proof.writerIsolationRunId))throw Error("run de isolamento invalido.");
  if(proof?.buildsSuspended!==true)throw Error("Builds nao comprovadamente suspenso.");
  if(typeof proof?.queueSnapshotHash!=="string"||!/^[a-f0-9]{64}$/.test(proof.queueSnapshotHash))throw Error("hash do snapshot da fila invalido.");return true;
}
export function assertNoConcurrentDeployment({beforeUuid,afterUuid}){
  if(typeof beforeUuid!=="string"||typeof afterUuid!=="string"||!UUID_RE.test(beforeUuid)||!UUID_RE.test(afterUuid)||beforeUuid!==afterUuid)throw Error("deployment mudou entre auditoria e instalacao.");return true;
}


// This attests only the observed closed installation. It does not open a route,
// prove absence of external writers, or replace the separate runtime health gate.
export async function verifyClosedFrozenInstallation({
  fetchImpl=fetch, accountId, token, expectedTargetSha, expectedVersionId,
  previousVersionId, expectedPreviousSha, expectedRoomId,
}={}) {
  if(typeof expectedVersionId!=="string" || !UUID_RE.test(expectedVersionId) ||
    typeof previousVersionId!=="string" || !UUID_RE.test(previousVersionId) ||
    previousVersionId.toLowerCase()===expectedVersionId.toLowerCase() ||
    typeof expectedPreviousSha!=="string" || !SHA_RE.test(expectedPreviousSha) ||
    expectedTargetSha===expectedPreviousSha ||
    typeof expectedRoomId!=="string" || !/^[a-f0-9]{32}$/.test(expectedRoomId))
    throw Error("versoes e namespace anteriores nao comprovados");
  const observed=await verifyClosedRouteBaseline({fetchImpl,accountId,token,
    expectedPreviousSha:expectedTargetSha,requireCriticalBindings:true,
    previousIdentity:{versionId:previousVersionId,sha:expectedPreviousSha,roomId:expectedRoomId}});
  if(!observed.proven || !observed.exposureClosed || observed.maintenance!=="true" ||
    !Array.isArray(observed.cron) || observed.cron.length!==0 ||
    observed.activeVersionId.toLowerCase()!==expectedVersionId.toLowerCase() ||
    observed.criticalBindings.roomId!==expectedRoomId)
    throw Error("instalacao fechada congelada nao comprovada");
  return {proven:true, activeVersionId:observed.activeVersionId, releaseSha:observed.releaseSha,
    criticalBindings:observed.criticalBindings};
}
