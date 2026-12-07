import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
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
assert.equal(env.GITHUB_REF,'refs/heads/goat23/preview-p10-public-asset-reuse');
assert.equal(env.GITHUB_EVENT_NAME,'push');
assert.match(env.GITHUB_RUN_ID??'',/^\d+$/);
assert.match(env.GITHUB_RUN_ATTEMPT??'',/^\d+$/);
const account=(env.CLOUDFLARE_ACCOUNT_ID??'').trim();
const token=(env.CLOUDFLARE_API_TOKEN??'').trim().replace(/^bearer\s+/i,'').replace(/^(['"])(.*)\1$/,'$2');
if(!/^[a-f\d]{32}$/i.test(account)||!/^[^\s]+$/.test(token))throw Error('Missing Cloudflare credentials');
console.log('::add-mask::'+token);
const name='goat23-p10-public-'+env.GITHUB_RUN_ID+'-'+env.GITHUB_RUN_ATTEMPT;
assert.match(name,/^goat23-p10-public-\d+-\d+$/);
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
const expected={"assets/art/buildings/icons.svg":"c8aecd590b038dc5e685cac98940d8980206cc3d44c4ad9db6e4dc700c6c6844","scripts/kingdom-3d.js":"474046d6d0769c18eb272e702a374d52b04a90d6b7a71fc50e299a69c132c5f0","manifest.json":"d063fdfd53142b0e210e1ea1dc8e62e0e5a44ff0139c316a03a6644a42b3b22b","assets/art/heroes/portraits.svg":"f2e7ba13b587ee3923ca7d5c59a570addb077a0ae5b7aab412161da0b38ffb04","world-map.js":null};
const production='https://clash-of-izzy.jorgepereiragha.workers.dev';
const expectedRelease='5111b3439be34b7bdd2de7451f9250d3a3e0d38d';
async function snapshotPublic(){
 const get=async path=>{
  const url=production+path+'?p10='+env.GITHUB_RUN_ID+'-'+Date.now();
  const r=await fetch(url,{method:'GET',redirect:'error',headers:{'Cache-Control':'no-cache'},signal:AbortSignal.timeout(16000)});
  assert.ok(r.ok,'Public asset or health unavailable: '+path+' HTTP '+r.status);
  return r;
 };
 assert.equal((await (await get('/api/health')).json()).releaseSha,expectedRelease,'Live release changed; re-audit before rehearsal');
 return Object.fromEntries(await Promise.all(Object.entries(expected).map(async ([path,sha])=>{
   const r=await get('/'+path);
   assert.ok(!(r.headers.get('Content-Type')??'').includes('text/html'),'Unexpected HTML: '+path);
   const bytes=Buffer.from(await r.arrayBuffer());assert.ok(bytes.length>0&&bytes.length<2_000_000);
   if(sha)assert.equal(sum(bytes),sha,'Public bytes changed since baseline: '+path);
   return [path,bytes];
 })));
}
const source=(label,challenge)=>'const allowed='+JSON.stringify(Object.keys(expected))+';export default {async fetch(r,env){const u=new URL(r.url);if(r.headers.get("X-QA-Proof")!=='
  +JSON.stringify(challenge)+')return new Response("Not Found",{status:404});'
  +'if(u.pathname==="/__p9_asset"){const p=u.searchParams.get("file");if(!allowed.includes(p))return new Response("Not Found",{status:404});return env.ASSETS.fetch(new Request(new URL("/"+p,u.origin)));}'
  +'if(u.pathname!=="/__p9_probe")return new Response("Not Found",{status:404});return Response.json({label:'
  +JSON.stringify(label)+',settings:Object.fromEntries('+JSON.stringify(Object.keys(vars))+'.map(x=>[x,env[x]??null]))},{headers:{"cache-control":"no-store"}})}};';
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
  const bound=await req(origin+'/__p9_asset?file='+encodeURIComponent(filename));
  assert.equal(bound.status,200,'ASSETS binding did not serve '+filename);
  assert.equal(sum(Buffer.from(await bound.arrayBuffer())),actual,'ASSETS binding bytes diverged');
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
 const fixtures=await snapshotPublic();
 for(const [filename,bytes] of Object.entries(fixtures)){
  const dest=join(dir,'public',filename);
  await mkdir(dirname(dest),{recursive:true});
  await writeFile(dest,bytes);
 }
 const proof=randomBytes(24).toString('hex');
 const date='2026-06-01';
 await writeFile(state,JSON.stringify({name}),{mode:0o600});
 await writeFile(join(dir,'worker.mjs'),source('A',proof));
 await writeFile(join(dir,'wrangler.json'),JSON.stringify({name,main:'worker.mjs',compatibility_date:date,workers_dev:true,preview_urls:false,assets:{directory:'./public',binding:'ASSETS'},vars}));
 try{
  execFileSync(process.execPath,[join(env.RUNNER_TEMP,'p10-tools','node_modules','wrangler','bin','wrangler.js'),'deploy','--config',join(dir,'wrangler.json')],{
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
  bindings:[{name:'ASSETS',type:'assets'},...Object.keys(vars).map(name=>({name,type:'inherit'}))]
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
 const rollbackStarted=performance.now();
 await api('/deployments','POST',{strategy:'percentage',versions:[{version_id:a,percentage:100}]});
 await poll(async()=>await live()===a&&await record(proof,'A',fixtures)===assetsA,'QA rollback did not restore the prior version and verified bytes');
 const rollbackMilliseconds=Math.ceil(performance.now()-rollbackStarted);
 assert.ok(rollbackMilliseconds<300000,'QA rollback exceeded five minutes');
 assert.equal(await latest(),b,'Rollback should restore traffic, not replace the uploaded candidate');
 console.log(JSON.stringify({event:'P10_ISOLATED_ROLLBACK',rollbackMilliseconds,restoredServingVersion:true,restoredSampleBytes:true,productionRollback:false}));
 const after=await snapshotPublic();
 assert.deepEqual(Object.fromEntries(Object.entries(after).map(([k,v])=>[k,sum(v)])),Object.fromEntries(Object.entries(fixtures).map(([k,v])=>[k,sum(v)])),'Public files changed during rehearsal');
 console.log(JSON.stringify({event:'P10_ISOLATED_PUBLIC_SAMPLE',assets:Object.keys(fixtures).length,gameplayFlags:12,paymentFlags:3,assetsBinding:true,assetsSha256:assetsB,productionParity:false}));
}
if(process.argv.includes('--cleanup')) await cleanup();
else try{await run();}finally{await cleanup();}
