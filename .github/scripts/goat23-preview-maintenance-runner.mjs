import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { snapshotGameTables } from "./goat23-maintenance-evidence.mjs";
import { writeFile,readFile,rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const run=process.env.GITHUB_RUN_ID,attempt=process.env.GITHUB_RUN_ATTEMPT;
// Per-attempt service: never overwrite a previous QA Worker or the shared smoke service.
const WORKER = "goat23-p811-preview-"+run+"-"+attempt;
const ORIGIN = "https://"+WORKER+".jorgepereiragha.workers.dev";
const BRANCHES = new Set(["refs/heads/goat23/deploy-maintenance-guard","refs/heads/main"]);
const CFG = "wrangler.beta.local-smoke.maintenance-proof.jsonc";
const STATE = process.env.RUNNER_TEMP+"/goat23-preview-proof-state.json";
const WORKER_PATH="/workers/scripts/"+WORKER;
const SCHEDULE="* * * * *";
const BLOCKED_DATABASES=new Set(["7e63af59-d9ff-4159-a9cf-b02e35b92605","858f895c-0ed0-4f86-b72d-6aa011bd106c","6674c0ac-3636-4e57-bff8-23cf60ab9637","a5eaa13e-a50e-41bb-ac12-a581026ccc2f"]);
const account=(process.env.CLOUDFLARE_ACCOUNT_ID??"").trim();
const token=(process.env.CLOUDFLARE_API_TOKEN??"").trim().replace(/^bearer\s+/i,"").replace(/^(['"])(.*)\1$/,"$2");
const sha=process.env.GITHUB_SHA;
const dbName="goat23-preview-p811-"+run+"-"+attempt;

function assertScope(){
 assert.equal(process.env.GITHUB_REPOSITORY,"jorgepereiragha-cyber/Clash-of-Izzy-");
 assert.ok(BRANCHES.has(process.env.GITHUB_REF));
 assert.equal(process.env.GITHUB_EVENT_NAME,"workflow_dispatch");
 assert.equal(process.env.CONFIRM_DISPOSABLE,"true");
 assert.match(sha??"",/^[a-f0-9]{40}$/);assert.equal(sha,process.env.APPROVED_CANDIDATE_SHA);
 assert.match(run??"",/^[0-9]+$/);assert.match(attempt??"",/^[0-9]+$/);
 assert.match(WORKER,/^goat23-p811-preview-[0-9]+-[0-9]+$/);assert.ok(WORKER.length<=63);
 assert.match(account,/^[a-f0-9]{32}$/i);assert.match(token,/^[^\s]+$/);
 console.log("::add-mask::"+token);
}
async function api(path,method="GET",body,allowMissing=false){
 const response=await fetch("https://api.cloudflare.com/client/v4/accounts/"+account+path,{method,redirect:"error",
  headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},signal:AbortSignal.timeout(25000),
  body:body===undefined?undefined:JSON.stringify(body)});
 if(allowMissing&&response.status===404)return null;
 const json=await response.json();
 if(!response.ok||json.success!==true)throw Error("Cloudflare QA "+method+" "+response.status+" ("+(json.errors??[]).map(e=>e.code).join(",")+")");
 return json.result;
}
function assertDatabase(id){
 assert.match(id,/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i);
 assert.ok(!BLOCKED_DATABASES.has(id.toLowerCase()),"Database is not disposable");
}
async function query(id,sql,params=[]){
 assertDatabase(id);
 const [result]=await api("/d1/database/"+id+"/query","POST",{sql,params});
 assert.equal(result?.success,true);return result.results;
}
function cli(...args){
 // Wrangler can emit large migration tables. Do not buffer or log its output.
 // The command remains synchronous and failures still stop the proof.
 try {
  execFileSync(process.execPath,["node_modules/wrangler/bin/wrangler.js",...args],
  {env:{...process.env,CLOUDFLARE_API_TOKEN:token,CLOUDFLARE_ACCOUNT_ID:account,WRANGLER_SEND_METRICS:"false",CI:"true"},
  timeout:180000,stdio:"ignore"});
 } catch(error) {
  const phase=args.includes("migrations")?"migrations":"deploy";
  const reason=error.code??error.signal??error.status??"unknown";
  throw Error("Wrangler "+phase+" failed ("+reason+")");
 }
}
async function cleanup({verifyOnly=false}={}){
 let proof;
 try{proof=JSON.parse(await readFile(STATE,"utf8"));}catch(e){if(e.code==="ENOENT"&&!verifyOnly)return;throw e;}
 assert.equal(proof.sha,sha); assert.equal(proof.dbName,dbName);assertDatabase(proof.id);
 assert.equal(proof.worker,WORKER);
 const db=await api("/d1/database/"+proof.id);
 assert.equal(db.uuid??db.id,proof.id);assert.equal(db.name,dbName);
 if(verifyOnly)assert.equal(proof.cleaned,true,"First cleanup receipt missing");
 if(proof.deployed){
  if(!verifyOnly){
  const outcomes=await Promise.allSettled([
   api(WORKER_PATH+"/schedules","PUT",[],true),
   api(WORKER_PATH+"/subdomain","POST",{enabled:false,previews_enabled:false},true)
  ]);
  for(const o of outcomes)if(o.status==="rejected")throw Error("QA cleanup incomplete: "+o.reason.message);
  }
  // The control plane can return the old state briefly after both writes succeed.
  // Require observed shutdown, not just an accepted update or a successful retry.
  await until(async()=>{
   const schedules=await api(WORKER_PATH+"/schedules","GET",undefined,true);
   const subdomain=await api(WORKER_PATH+"/subdomain","GET",undefined,true);
   const cronOff=schedules===null||Array.isArray(schedules.schedules)&&schedules.schedules.length===0;
   const routeOff=subdomain===null||subdomain.enabled===false&&subdomain.previews_enabled===false;
   return cronOff&&routeOff;
  },45000,"QA cron or route shutdown not confirmed within 45s");
  console.log("PREVIEW_CLEANUP: cron stopped and test URL disabled");
 }
 await rm(CFG,{force:true});
 if(!verifyOnly){proof.cleaned=true;await writeFile(STATE,JSON.stringify(proof),{mode:0o600});}
 // Retain the disabled QA service and synthetic DB for explicit audit/disposal.
 // The independent second step must re-read Cloudflare, not trust a missing state file.
 console.log(JSON.stringify({event:verifyOnly?"PREVIEW_CLEANUP_REVERIFIED":"PREVIEW_CLEANUP_RECEIPT",sha,worker:WORKER,dbName,databaseId:proof.id,retention:"disabled-for-audit",deployed:proof.deployed}));
}
async function until(fn,ms,message){
 const end=Date.now()+ms;
 do{const result=await fn();if(result)return result;await delay(5000);}while(Date.now()<end);
 throw Error(message);
}
async function main(){
 const deployments=await api(WORKER_PATH+"/deployments","GET",undefined,true);
 assert.ok(deployments===null||Array.isArray(deployments.deployments)&&deployments.deployments.length===0,"Reserved QA Worker is no longer empty; stop without overwriting");
 const existing=await api("/d1/database?name="+encodeURIComponent(dbName));
 assert.ok(Array.isArray(existing)&&existing.length===0,"Expected fresh dedicated QA database");
 const db=await api("/d1/database","POST",{name:dbName});
 assert.equal(db.name,dbName);assertDatabase(db.uuid);
 const id=db.uuid,state={id,dbName,sha,worker:WORKER,deployed:false,cleaned:false};
 await writeFile(STATE,JSON.stringify(state),{mode:0o600});
 const key=randomBytes(32).toString("hex"),session=randomBytes(32).toString("hex");
 console.log("::add-mask::"+key);console.log("::add-mask::"+session);
 const cfg={name:WORKER,main:".github/scripts/goat23-preview-maintenance-entry.mjs",
 compatibility_date:"2026-11-12",compatibility_flags:["nodejs_compat"],
 workers_dev:true,preview_urls:false,
 triggers:{crons:[SCHEDULE]},
 d1_databases:[{binding:"DB",database_id:id,database_name:dbName,migrations_dir:"migrations"}],
 durable_objects:{bindings:[{name:"ELDORIA_ROOM",class_name:"EldoriaRoom"}]},
 migrations:[{tag:"preview-proof-v1",new_sqlite_classes:["EldoriaRoom"]}],
 vars:{ENVIRONMENT:"preview",ELDORIA_RELEASE_SHA:sha,SESSION_SECRET:session,QA_KEY:key,
 QA_STOP_AT:new Date(Date.now()+28*60*1000).toISOString(),
 COMMERCIAL_SALES_ENABLED:"false",MP_PAYMENTS_ENABLED:"false",NUBANK_PIX_ENABLED:"false",PAYMENTS_LIVE_ENABLED:"false"}};
 await writeFile(CFG,JSON.stringify(cfg),{mode:0o600});
 cli("--config",CFG,"d1","migrations","apply",dbName,"--remote");
 await query(id,"CREATE TABLE qa_maintenance_control(id INTEGER PRIMARY KEY CHECK(id=1), frozen INTEGER NOT NULL CHECK(frozen IN(0,1)))");
 await query(id,"CREATE TABLE qa_maintenance_ticks(tick INTEGER PRIMARY KEY, frozen INTEGER NOT NULL CHECK(frozen IN(0,1)))");
 await query(id,"CREATE TABLE qa_maintenance_alarms(id INTEGER PRIMARY KEY, observed_at INTEGER NOT NULL, frozen INTEGER NOT NULL CHECK(frozen IN(0,1)))");
 await query(id,"INSERT INTO qa_maintenance_control VALUES(1,0)");
 state.deployed=true;await writeFile(STATE,JSON.stringify(state),{mode:0o600});
 cli("--config",CFG,"deploy");
 console.log("PREVIEW_DEPLOYED_ON_RESERVED_WORKER");
 const get=async(path,{method="GET",bearer,body,authenticated=true}={})=>{
  const headers=authenticated?{"x-goat-preview-key":key}:{};
  if(bearer)headers.Authorization="Bearer "+bearer;
  if(body!==undefined)headers["Content-Type"]="application/json";
  const r=await fetch(ORIGIN+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),
   redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000)});
  return {status:r.status,data:await r.json().catch(()=>null)};
 };
 const health=async paused=>{
  const x=await get("/api/health");
  assert.equal(x.status,200);assert.equal(x.data?.releaseSha,sha);assert.equal(x.data?.maintenance,paused);
  assert.equal(x.data?.status,"ready");assert.deepEqual(x.data?.missingTables,[]);
  for(const k of ["salesDisabled","mercadoPagoDisabled","nubankPixDisabled"])assert.equal(x.data?.commercialReadiness?.[k],true);
 };
 const ticket=async bearer=>{
   const r=await get("/api/realtime/eldoria/ticket",{method:"POST",bearer});assert.equal(r.status,201);
   assert.match(r.data?.ticket??"",/^[a-f0-9-]{72}$/i);return r.data.ticket;
 };
 const openSocket=async bearer=>{
   const ws=new WebSocket(ORIGIN.replace("https:","wss:")+"/api/realtime/eldoria",
     ["coi-eldoria","coi-ticket."+await ticket(bearer),"qa."+key]);
   await event(ws,"open",()=>true);return ws;
 };
 function event(ws,type,predicate){
   return new Promise((resolve,reject)=>{
     const timer=setTimeout(()=>{ws.removeEventListener(type,handler);reject(Error("QA realtime timeout: "+type));},12000);
     const handler=e=>{if(!predicate(e))return;clearTimeout(timer);ws.removeEventListener(type,handler);resolve(e);};
     ws.addEventListener(type,handler);
   });
 }
 const ping=async ws=>{
   assert.equal(ws.readyState,WebSocket.OPEN);
   const received=event(ws,"message",e=>{try{return JSON.parse(e.data).type==="pong"}catch{return false}});
   ws.send('{"type":"ping"}');await received;
 };
 const ticks=async(frozen,after)=>await query(id,"SELECT tick FROM qa_maintenance_ticks WHERE frozen=? AND tick>? ORDER BY tick",[frozen,after]);
 const latest=()=>query(id,"SELECT COALESCE(MAX(tick),0) AS t FROM qa_maintenance_ticks").then(r=>r[0].t);
 await until(async()=>{try{await health(false);return true}catch{return false}},90000,"Preview health not ready");
 assert.equal((await get("/api/health",{authenticated:false})).status,404);
 // Confirm the minute schedule actually invokes the Worker before creating fixtures.
 await until(async()=> (await ticks(0,0)).length>0,16*60*1000,"Cloudflare Cron never appeared");
 const start=await get("/api/game/start",{method:"POST",body:{}});assert.equal(start.status,201);
 const bearer=start.data?.token,kingdom=Number(start.data?.state?.kingdom?.id);
 assert.ok(bearer&&Number.isSafeInteger(kingdom)&&kingdom>0);
 const action={type:"upgrade",building:"castle"};
 const construction=await get("/api/game/action",{method:"POST",bearer,body:action});assert.equal(construction.status,200);
 const stateBefore=construction.data?.state;
 const militiaCount=state=>Number(state?.troops?.find(u=>u.unit_type==="militia"&&Number(u.tier)===1)?.quantity||0);
 const initialMilitia=militiaCount(stateBefore);assert.ok(initialMilitia>=3);
 const target=stateBefore.territories.find(t=>!t.owner_kingdom_id&&t.territory_kind!=="castle"&&t.territory_kind!=="throne"&&!String(t.territory_key).startsWith("royal_throne_"));assert.ok(target);
 const scout=await get("/api/game/action",{method:"POST",bearer,body:{type:"march",marchType:"scout",targetId:target.id,units:{militia:3}}});
 assert.equal(scout.status,200);assert.equal(militiaCount(scout.data.state),initialMilitia-3);
 const marchId=Number(scout.data.state.marches.find(m=>m.status==="marching"&&m.march_type==="scout"&&Number(m.target_territory_id)===Number(target.id))?.id);
 assert.ok(Number.isSafeInteger(marchId)&&marchId>0);
 const ws=await openSocket(bearer);
 try{
  await ping(ws);
  await ticket(bearer); // An unused ticket whose alarm must not delete it during the pause.
  await query(id,"UPDATE qa_maintenance_control SET frozen=1 WHERE id=1");
  await health(true);
  for(const [path,options] of [
    ["/api/game/state",{bearer}],["/api/game/action",{method:"POST",bearer,body:action}],
    ["/api/realtime/eldoria/ticket",{method:"POST",bearer}],["/api/store/payment-methods",{}]
  ]){
    const r=await get(path,options);assert.equal(r.status,503);assert.equal(r.data?.code,"GAME_MAINTENANCE");
  }
  const where="kingdom_id=? AND queue_type='construction' AND target_key='castle'";
  await query(id,"UPDATE kingdom_queues SET started_at=datetime('now','-2 minutes'), completes_at=datetime('now','-1 minute') WHERE "+where+" AND status='running'",[kingdom]);
  const snap=()=>query(id,"SELECT castle_level,food,wood,stone,iron,gold,(SELECT COUNT(*) FROM kingdom_queues WHERE "+where+" AND status='running') AS running,(SELECT COUNT(*) FROM resource_ledger WHERE kingdom_id=?) AS ledger FROM kingdoms WHERE id=?",[kingdom,kingdom,kingdom]).then(rows=>rows[0]);
  await query(id,"UPDATE marches SET arrives_at=datetime('now','-1 minute') WHERE id=? AND kingdom_id=? AND status='marching'",[marchId,kingdom]);
  const marchSnapshot=async()=>({march:(await query(id,"SELECT * FROM marches WHERE id=? AND kingdom_id=?",[marchId,kingdom]))[0],militia:Number((await query(id,"SELECT COALESCE(SUM(quantity),0) AS n FROM army_units WHERE kingdom_id=? AND unit_type='militia' AND tier=1",[kingdom]))[0].n)});
  const before=await snap();assert.equal(before.castle_level,1);assert.equal(before.running,1);
  const marchBefore=await marchSnapshot();assert.equal(marchBefore.march.status,"marching");assert.equal(marchBefore.militia,initialMilitia-3);
  const roomSnapshot=async()=>{
    const r=await get("/__preview-ticket-count");assert.equal(r.status,200);assert.match(r.data?.digest??"",/^[a-f0-9]{64}$/);return r.data;
  };
  const savedTickets=await roomSnapshot();assert.ok(savedTickets.tickets>0);
  const databaseBefore=await snapshotGameTables((sql)=>query(id,sql));
  const marker=await latest();
  await until(async()=>(await ticks(1,marker)).length>=2,200000,"Fewer than two real paused cron ticks");
  assert.deepEqual(await snap(),before,"Game data changed during pause");
  assert.deepEqual(await marchSnapshot(),marchBefore,"Scout or troops changed during pause");
  const databaseAfter=await snapshotGameTables((sql)=>query(id,sql));
  assert.deepEqual(databaseAfter,databaseBefore,"Persisted game table contents changed during pause");
  const savedAfter=await roomSnapshot();assert.deepEqual(savedAfter,savedTickets,"Realtime ticket contents changed during pause");
  const alarms=await query(id,"SELECT COUNT(*) AS n FROM qa_maintenance_alarms WHERE frozen=1");
  assert.ok(Number(alarms[0].n)>0,"No actual paused Durable Object alarm observed");
  console.log("PREVIEW_EVIDENCE: "+databaseBefore.length+" persisted tables compared; paused alarm observed; ticket contents unchanged");
  await ping(ws);
  console.log("PREVIEW_PAUSE: two real cron ticks; game ledger and open realtime session preserved");
  const reopenMarker=await latest();
  await query(id,"UPDATE qa_maintenance_control SET frozen=0 WHERE id=1");
  await health(false);
  await until(async()=>(await ticks(0,reopenMarker)).length>=1,135000,"Reopened cron did not execute");
  const reopened=await snap();assert.equal(reopened.castle_level,2);assert.equal(reopened.running,0);
  const marchReopened=await marchSnapshot();assert.notEqual(marchReopened.march?.status,"marching");assert.equal(marchReopened.militia,initialMilitia);
  await until(async()=>(await ticks(0,reopenMarker)).length>=2,135000,"Second reopened cron did not execute");
  const repeated=await snap();assert.equal(repeated.castle_level,2);assert.equal(repeated.running,0);
  assert.equal(repeated.ledger,reopened.ledger,"Second tick changed construction ledger");
  assert.deepEqual(await marchSnapshot(),marchReopened,"Second resumed tick changed scout or duplicated troops");
  assert.equal((await get("/api/game/action",{method:"POST",bearer,body:action})).status,200);
  const reconnected=await openSocket(bearer);
  try{await ping(reconnected);}finally{reconnected.close();}
  console.log("PREVIEW_RESUME: castle and scout completed once; second tick unchanged; new write accepted; realtime reconnect succeeded");
 }finally{ws.close();}
}
assertScope();
try{
 if(process.argv[2]==="--cleanup"){
  const proof=JSON.parse(await readFile(STATE,"utf8"));
  if(proof.cleaned!==true)await cleanup();
  await cleanup({verifyOnly:true});
 }else await main();
}
catch(e){console.error("PREVIEW_PROOF_FAILED: "+(e?.name==="AssertionError"?"assertion failed: "+(e.message??"").slice(0,280):String(e.message??e).split("\n")[0]).replaceAll(token,"[masked]"));process.exitCode=1;}
finally{if(process.argv[2]!=="--cleanup"){try{await cleanup()}catch(e){console.error("PREVIEW_CLEANUP_FAILED: "+String(e.message??e).split("\n")[0]);process.exitCode=1;}}}
