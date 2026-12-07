import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
const e=process.env;
assert.equal(e.GITHUB_REPOSITORY,'jorgepereiragha-cyber/Clash-of-Izzy-');
assert.equal(e.GITHUB_REF,'refs/heads/goat23/readonly-p9-production-baseline');
assert.equal(e.GITHUB_EVENT_NAME,'push');
const account=(e.CLOUDFLARE_ACCOUNT_ID??'').trim();
const token=(e.CLOUDFLARE_API_TOKEN??'').trim().replace(/^Bearer\s+/i,'').replace(/^(['"])(.*)\1$/,'$2');
if(!/^[\da-f]{32}$/i.test(account)||!/^[^\s]+$/.test(token))throw Error('Cloudflare credentials missing or invalid');
console.log('::add-mask::'+token);
const apiBase='https://api.cloudflare.com/client/v4/accounts/'+account+'/workers/scripts/clash-of-izzy';
const origin='https://clash-of-izzy.jorgepereiragha.workers.dev';
const uuid=/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const request=(url,headers={})=>fetch(url,{method:'GET',redirect:'error',headers,signal:AbortSignal.timeout(18000)});
async function api(path){
 const r=await request(apiBase+path,{Authorization:'Bearer '+token});
 if(!r.ok)throw Error('Cloudflare GET '+path.replace(uuid,'[version]')+' HTTP '+r.status);
 const j=await r.json();if(j.success!==true)throw Error('Cloudflare GET did not confirm result');
 return j.result;
}
async function traffic(){
 const d=(await api('/deployments')).deployments?.[0];
 assert.match(d?.id??'',uuid);
 assert.equal(d.versions?.length,1,'Traffic is split; no safe baseline');
 assert.equal(d.versions[0].percentage,100);
 assert.match(d.versions[0].version_id??'',uuid);
 return {deployment:d.id,version:d.versions[0].version_id};
}
const latest=async()=>{const id=(await api('/versions?per_page=1')).items?.[0]?.id;assert.match(id??'',uuid);return id;};
const ksort=(o)=>Object.fromEntries(Object.entries(o).sort(([a],[b])=>a<b?-1:a>b?1:0));
const hash=b=>createHash('sha256').update(b).digest('hex');
const flags=[
 'CITY_SPECIAL_BUILDINGS_ENABLED','GAME_4X_SYSTEMS_ENABLED','PRODUCTION_CANONICAL_WORLD_ENABLED',
 'PRODUCTION_EXPEDITION_OVERFLOW_ACCESS_ENABLED','PRODUCTION_EXPEDITION_OVERFLOW_SETTLEMENT_ENABLED',
 'PRODUCTION_GATHERING_5M_ENABLED','PRODUCTION_MONSTER_HUNT_ACCOUNTING_ENABLED','PRODUCTION_MONSTER_HUNTS_ENABLED',
 'PRODUCTION_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED','PRODUCTION_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED',
 'PRODUCTION_WORLD_COORDINATES_VERIFIED','WORLD_REALTIME_INVALIDATION_ENABLED',
];
const payments=['COMMERCIAL_SALES_ENABLED','MP_PAYMENTS_ENABLED','NUBANK_PIX_ENABLED'];
const routes=['/scripts/kingdom-3d.js','/world-map.js','/manifest.json','/assets/art/buildings/icons.svg','/assets/art/heroes/portraits.svg'];
async function publicGet(path,attempt){
 const r=await request(origin+path+'?release_baseline='+e.GITHUB_RUN_ID+'-'+attempt,{'Cache-Control':'no-cache'});
 if(!r.ok)throw Error('Public GET '+path+' HTTP '+r.status);
 return r;
}
const before=await traffic(), latestBefore=await latest();
const [v,subdomain]=await Promise.all([api('/versions/'+before.version),api('/subdomain')]);
assert.equal(typeof subdomain?.previews_enabled,'boolean','Preview URL settings missing');
// Never disclose bindings, returned tokens, raw IDs, or undocumented field values in CI logs.
const containers=[v,v?.resources,v?.resources?.script,v?.resources?.script_runtime];
const knownAssetMetadataFields=['assets','asset_manifest','assets_manifest','asset_manifest_id','assets_manifest_id','asset_manifest_hash','assets_manifest_hash','asset_manifest_digest','assets_manifest_digest'];
const assetMetadataFields=knownAssetMetadataFields.filter(k=>containers.some(obj=>obj&&Object.hasOwn(obj,k)));
assert.equal(v.id,before.version);
const knownKeys=['config','html_handling','not_found_handling','run_worker_first','binding','manifest','manifest_id','manifest_hash','manifest_digest','files','file_count','count'];
const assetsShape=containers.flatMap((obj,container)=>{
 const a=obj?.assets;if(a===undefined||a===null)return [];
 return [{container,type:Array.isArray(a)?'array':typeof a,entries:Array.isArray(a)?a.length:null,
 knownKeys:typeof a==='object'?knownKeys.filter(k=>Object.hasOwn(a,k)):[],
 otherKeyCount:typeof a==='object'&&!Array.isArray(a)?Object.keys(a).filter(k=>!knownKeys.includes(k)).length:null,
 manifestEntries:a?.manifest&&typeof a.manifest==='object'?Object.keys(a.manifest).length:null,
 filesEntries:a?.files&&typeof a.files==='object'?Object.keys(a.files).length:null}];
});
const bindings=v.resources?.bindings;
assert.ok(Array.isArray(bindings)&&bindings.length>0,'Deployed bindings missing');
const byName=new Map(bindings.map(b=>[b.name,b]));
assert.equal(byName.size,bindings.length,'Duplicate binding names');
const value=n=>{const b=byName.get(n);return b?.type==='plain_text'?b.text:null;};
const flagSnapshot=Object.fromEntries([...flags,...payments].map(k=>[k,value(k)]));
const fields={
 assets:[], d1:['id','database_id','database_name','preview_database_id'],
 durable_object_namespace:['namespace_id','class_name','script_name','environment'],
 kv_namespace:['namespace_id'], r2_bucket:['bucket_name','jurisdiction'], service:['service','environment','entrypoint'],
 queue:['queue_name'], analytics_engine:['dataset'], ai:[], images:[], vectorize:['index_name'], hyperdrive:['id'],
};
const shape=bindings.map(({name,type})=>({name,type})).sort((a,b)=>a.name<b.name?-1:1);
const routesFields=bindings.filter(b=>Object.hasOwn(fields,b.type)).map(b=>ksort(Object.fromEntries(['name','type',...fields[b.type]].map(k=>[k,b[k]??null])))).sort((a,b)=>a.name<b.name?-1:1);
const counts={};
for(const b of shape) counts[b.type]=(counts[b.type]??0)+1;
const health1=await (await publicGet('/api/health',1)).json();
const sample={};
for(const route of routes){
 const get=async n=>{const r=await request(origin+route+'?release_baseline='+e.GITHUB_RUN_ID+'-'+n,{'Cache-Control':'no-cache'});if(r.status===404)return null;if(!r.ok)throw Error('Public asset GET '+route+' HTTP '+r.status);const type=r.headers.get('content-type')??'';assert.ok(!type.includes('text/html'),'Unexpected HTML for '+route);return hash(Buffer.from(await r.arrayBuffer()));};
 const a=await get(1),b=await get(2);assert.equal(a,b,'Public asset changed during sampling: '+route);sample[route]=a;
}
assert.ok(sample[routes[0]],'Renderer was not served');
const health2=await (await publicGet('/api/health',2)).json();
assert.equal(health1.releaseSha,health2.releaseSha);
assert.match(health2.releaseSha??'',/^[a-f0-9]{40}$/i);
assert.deepEqual(await traffic(),before,'Serving version changed during sample');
assert.equal(await latest(),latestBefore,'Latest upload changed during sample');
const runtime=v.resources?.script_runtime;
assert.equal((await api('/subdomain')).previews_enabled,subdomain.previews_enabled,'Preview setting changed during audit');
assert.equal(Object.values(sample).filter(Boolean).length,routes.length,'Public sample incomplete');
const report={
 event:'P10_PRODUCTION_ASSET_METADATA_READ_ONLY',assetMetadataFields,assetsShape,previewUrlsEnabled:subdomain.previews_enabled,releaseSha:health2.releaseSha,deploymentSha256:hash(before.deployment),activeVersionSha256:hash(before.version),
 latestIsServing:latestBefore===before.version, healthy:health2.status==='ready',
 flagsOn:flags.filter(k=>flagSnapshot[k]==='true').length,flagsMissing:flags.filter(k=>flagSnapshot[k]===null),
 paymentsOff:payments.every(k=>flagSnapshot[k]==='false'),
 flagsSha256:hash(JSON.stringify(ksort(flagSnapshot))),
 bindingTypeCounts:ksort(counts),bindingShapeSha256:hash(JSON.stringify(shape)),
 routingBindingsSha256:hash(JSON.stringify(routesFields)),runtimeSha256:runtime?hash(JSON.stringify(ksort(runtime))):null,
 sampledAssets:ksort(sample),fullAssetManifestVerified:false,comparedCandidateVersion:false,
};
console.log(JSON.stringify(report));
