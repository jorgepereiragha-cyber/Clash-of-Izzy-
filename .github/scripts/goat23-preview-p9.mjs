import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const env=process.env;
const flags=[
 'CITY_SPECIAL_BUILDINGS_ENABLED','GAME_4X_SYSTEMS_ENABLED','PRODUCTION_CANONICAL_WORLD_ENABLED',
 'PRODUCTION_EXPEDITION_OVERFLOW_ACCESS_ENABLED','PRODUCTION_EXPEDITION_OVERFLOW_SETTLEMENT_ENABLED',
 'PRODUCTION_GATHERING_5M_ENABLED','PRODUCTION_MONSTER_HUNT_ACCOUNTING_ENABLED','PRODUCTION_MONSTER_HUNTS_ENABLED',
 'PRODUCTION_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED','PRODUCTION_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED',
 'PRODUCTION_WORLD_COORDINATES_VERIFIED','WORLD_REALTIME_INVALIDATION_ENABLED',
];
const payments=['COMMERCIAL_SALES_ENABLED','MP_PAYMENTS_ENABLED','NUBANK_PIX_ENABLED'];
const vars=Object.fromEntries([...flags.map(k=>[k,'true']),...payments.map(k=>[k,'false']),['QA_CONFIG',{kind:'synthetic'}]]);
const sum=b=>createHash('sha256').update(b).digest('hex');

if(process.argv.includes('--self-test')){
 assert.equal(Object.keys(vars).length,16);
 assert.equal(flags.length,12);
 assert.equal(new Set(flags).size,12);
 console.log('QA fixtures: 12 gameplay flags, 3 payment switches, 1 synthetic binding');
 process.exit(0);
}
assert.equal(env.GITHUB_REPOSITORY,'jorgepereiragha-cyber/Clash-of-Izzy-');
assert.equal(env.GITHUB_REF,'refs/heads/goat23/preview-p9-asset-reuse');
assert.equal(env.GITHUB_EVENT_NAME,'workflow_dispatch');
assert.match(env.GITHUB_RUN_ID??'',/^\d+$/);
assert.match(env.GITHUB_RUN_ATTEMPT??'',/^\d+$/);
const account=(env.CLOUDFLARE_ACCOUNT_ID??'').trim();
const token=(env.CLOUDFLARE_API_TOKEN??'').trim().replace(/^bearer\s+/i,'').replace(/^(['"])(.*)\1$/,'$2');
assert.match(account,/^[a-f\d]{32}$/i);
assert.match(token,/^[^\s]+$/);
console.log('::add-mask::'+token);
const name='goat23-p9-synthetic-'+env.GITHUB_RUN_ID+'-'+env.GITHUB_RUN_ATTEMPT;
assert.match(name,/^goat23-p9-synthetic-\d+-\d+$/);
assert.ok(name.length<=63);
const dir=join(env.RUNNER_TEMP,name), state=join(dir,'ownership.json');
const path='/workers/scripts/'+name;
const origin='https://'+name+'.jorgepereiragha.workers.dev';
async function api(suffix,method='GET',body,allow404=false){
 const form=body instanceof FormData;
 const rsp=await fetch('https://api.cloudflare.com/client/v4/accounts/'+account+path+suffix,{
  method,redirect:'error',signal:AbortSignal.timeout(25000),
  headers:{Authorization:'Bearer '+token,...(body!==undefined&&!form?{'Content-Type':'application/json'}:{})},
  body:body===undefined?undefined:form?body:JSON.stringify(body)
 });
 if(allow404&&rsp.status===404)return null;
 const data=await rsp.json();
 if(!rsp.ok||!data.success)throw Error('QA API '+method+' '+suffix+' HTTP '+rsp.status+' codes '+(data.errors??[]).map(x=>x.code).join(','));
 return data.result;
}
async function poll(fn,why){
 const end=Date.now()+85000;
 while(Date.now()<end){ if(await fn()) return; await sleep(3500); }
 throw Error(why);
}
const source=(label,challenge)=>'export default {async fetch(r,env){const u=new URL(r.url);const k='+JSON.stringify(challenge)+';if(u.pathname!=="/__p9_probe"||r.headers.get("X-QA-Proof")!==k)return new Response("Not Found",{status:404});return Response.json({label:'+JSON.stringify(label)+',settings:Object.fromEntries('+JSON.stringify(Object.keys(vars))+'.map(x=>[x,env[x]??null]))},{headers:{"cache-control":"no-store"}})}};';
async function record(challenge,label,fixtures){
 const req=(url)=>fetch(url,{headers:{'X-QA-Proof':challenge,'Cache-Control':'no-cache'},signal:AbortSignal.timeout(10000),redirect:'error'});
 let p;
 try{p=await req(origin+'/__p9_probe');}catch{return null;}
 if(!p.ok)return null;
 const runtime=await p.json();
 if(runtime.label!==label)return null;
 assert.deepEqual(runtime.settings,vars,'QA bindings or flags diverged');
 const files=[];
 for(const [filename,bytes] of Object.entries(fixtures)){
  const rsp=await req(origin+'/'+filename+'?qa='+Date.now());
  assert.equal(rsp.status,200,'QA asset missing: '+filename);
  const actual=sum(Buffer.from(await rsp.arrayBuffer()));
  assert.equal(actual,sum(bytes),'QA asset changed: '+filename);
  files.push([filename,actual]);
 }
 return sum(JSON.stringify(files));
}
async function cleanup(){
 let proof;
 try{proof=JSON.parse(await readFile(state,'utf8'));}catch(e){if(e.code==='ENOENT')return;throw e;}
 assert.equal(proof.name,name);
 const deployments=await api('/deployments','GET',undefined,true);
 if(deployments!==null){
  await api('/subdomain','POST',{enabled:false,previews_enabled:false},true);
  await api('','DELETE',undefined,true);
 }
 await poll(async()=>await api('/deployments','GET',undefined,true)===null,'QA deletion not confirmed');
 console.log('P9_QA_CLEANUP: disposable Worker removed');
}
async function run(){
 assert.equal(await api('/deployments','GET',undefined,true),null,'QA name already exists; refusing overwrite');
 await mkdir(join(dir,'public','scripts'),{recursive:true});
 const fixtures={'scripts/kingdom-3d.js':'/* synthetic P9 renderer */ export const sample=1;\n','status.txt':'P9 synthetic fixture\n'};
 for(const [filename,bytes] of Object.entries(fixtures))await writeFile(join(dir,'public',filename),bytes);
 const proof=randomBytes(24).toString('hex');
 const date='2026-06-01';
 await writeFile(state,JSON.stringify({name}),{mode:0o600});
 await writeFile(join(dir,'worker.mjs'),source('A',proof));
 await writeFile(join(dir,'wrangler.json'),JSON.stringify({name,main:'worker.mjs',compatibility_date:date,workers_dev:true,preview_urls:false,assets:{directory:'./public'},vars}));
 try{
  execFileSync(process.execPath,[join(env.RUNNER_TEMP,'p9-tools','node_modules','wrangler','bin','wrangler.js'),'deploy','--config',join(dir,'wrangler.json')],{
   cwd:dir,env:{...env,CLOUDFLARE_API_TOKEN:token,CLOUDFLARE_ACCOUNT_ID:account,WRANGLER_SEND_METRICS:'false'},stdio:'pipe',timeout:150000
  });
 }catch(e){throw Error('Creating synthetic Worker A failed, exit '+e.status+' '+(e.code??''));}
 let assetsA;
 await poll(async()=>Boolean(assetsA=await record(proof,'A',fixtures)),'QA Worker A did not respond');
 const live=async()=>{const d=(await api('/deployments')).deployments?.[0]?.versions;assert.equal(d?.length,1);assert.equal(d[0].percentage,100);return d[0].version_id;};
 const latest=async()=> (await api('/versions')).items?.[0]?.id;
 const a=await live();
 assert.match(a??'',/^[a-f\d-]{36}$/);
 assert.equal(await latest(),a,'Latest uploaded is not the sole served version');
 const form=new FormData();
 form.append('metadata',new Blob([JSON.stringify({
  main_module:'worker.mjs',compatibility_date:date,keep_assets:true,
  bindings:Object.keys(vars).map(name=>({name,type:'inherit'}))
 })],{type:'application/json'}));
 form.append('worker.mjs',new Blob([source('B',proof)],{type:'application/javascript+module'}),'worker.mjs');
 const b=(await api('/versions?bindings_inherit=strict','POST',form)).id;
 assert.match(b??'',/^[a-f\d-]{36}$/);assert.notEqual(a,b);
 await poll(async()=>await latest()===b,'Uploaded QA version B not confirmed');
 assert.equal(await live(),a,'Upload changed QA traffic');
 assert.equal(await record(proof,'A',fixtures),assetsA,'Upload changed served bytes');
 console.log('P9_QA_NO_TRAFFIC_CHANGE: upload left Worker A active');
 await api('/deployments','POST',{strategy:'percentage',versions:[{version_id:b,percentage:100}]});
 let assetsB;
 await poll(async()=>Boolean(assetsB=await record(proof,'B',fixtures)),'QA Worker B did not respond');
 assert.equal(await live(),b);assert.equal(assetsB,assetsA);
 console.log(JSON.stringify({event:'P9_SYNTHETIC_PARITY',assets:2,gameplayFlags:12,paymentFlags:3,syntheticBindings:1,assetsSha256:assetsB,productionParity:false}));
}
if(process.argv.includes('--cleanup')) await cleanup();
else try{await run();}finally{await cleanup();}
