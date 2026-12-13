import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

export const origin = 'https://clash-of-izzy.jorgepereiragha.workers.dev';
const hex40 = /^[0-9a-f]{40}$/;
const hex64 = /^[0-9a-f]{64}$/;
const html = [
  {path:'/', file:'index.html'},
  {path:'/index.html', file:'index.html', redirect:'/'},
  {path:'/kingdom.html', file:'kingdom.html', redirect:'/kingdom'},
  {path:'/offline.html', file:'offline.html', redirect:'/offline'},
];
const sw = {path:'/sw.js', file:'sw.js'};
const allowed = new Set(['/api/health', sw.path, ...html.flatMap(x=>[x.path,x.redirect].filter(Boolean))]);
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const asType = response => (response.headers.get('content-type') || '').split(';',1)[0].trim().toLowerCase();
const noMissing = value => Array.isArray(value) && value.length === 0;
const fail = (route, reason, status) => ({route,reason,status});
const positive = (route, status) => ({route,reason:'verified',status});
const cacheable = response => !/(?:^|,)\s*(?:private|no-store|no-cache)\b/i.test(response.headers.get('cache-control') || '') &&
  !response.headers.has('set-cookie') && response.headers.get('vary')?.trim() !== '*';
export async function verifyCanonicalPublic({expectedSha, digests, fetchImpl=fetch}) {
  if (!hex40.test(expectedSha || '') || ![...html,sw].every(({file})=>hex64.test(digests?.[file] || ''))) {
    throw new TypeError('Exact approved SHA and SHA-256 for each tracked shell file required');
  }
  const get = async path => {
    if (!allowed.has(path)) throw new TypeError('Route outside read-only allowlist');
    return fetchImpl(new URL(path, origin), {
      method:'GET', redirect:'manual', credentials:'omit', cache:'no-store',
      headers:{'Cache-Control':'no-cache'}, signal:AbortSignal.timeout(15000),
    });
  };
  const checkHealth = async () => {
    const route='/api/health';
    const r = await get(route);
    if (r.status === 404) return fail(route,'canonical-not-serving',404);
    if (r.status !== 200) return fail(route,'unexpected-status',r.status);
    if (asType(r) !== 'application/json') return fail(route,'not-json-health',r.status);
    let data; try { data=await r.json(); } catch { return fail(route,'invalid-json-health',r.status); }
    if (!hex40.test(data?.releaseSha || '') || data.releaseSha !== expectedSha) return fail(route,'release-sha-mismatch',r.status);
    if (data.maintenance !== false || data.ok !== true || data.status !== 'ready' ||
        !['database','session','schema'].every(key=>data.checks?.[key] === true) ||
        !noMissing(data.missingTables) || ('missingTriggers' in data && !noMissing(data.missingTriggers))) {
      return fail(route,'backend-not-ready',r.status);
    }
    if (!['salesDisabled','mercadoPagoDisabled','nubankPixDisabled'].every(key=>data.commercialReadiness?.[key] === true)) {
      return fail(route,'commerce-off-not-proven',r.status);
    }
    return positive(route,r.status);
  };
  const checkAsset = async ({path,file,redirect}) => {
    let r=await get(path);
    if (r.status===307 || r.status===308) {
      const location=r.headers.get('location'); let url;
      try { if(location) url=new URL(location,new URL(path,origin)); } catch {}
      if (!url || !redirect || url.href !== new URL(redirect,origin).href) return fail(path,'noncanonical-redirect',r.status);
      r=await get(redirect);
    }
    if (r.status !== 200) return fail(path,'unexpected-status',r.status);
    const type=asType(r);
    if (file==='sw.js' ? !['text/javascript','application/javascript'].includes(type) : type!=='text/html') {
      return fail(path,'unexpected-content-type',r.status);
    }
    if (path!=='/' && file!=='sw.js' && !cacheable(r)) return fail(path,'anonymous-essential-not-cacheable',r.status);
    if (sha256(Buffer.from(await r.arrayBuffer())) !== digests[file]) return fail(path,'shell-digest-mismatch',r.status);
    return positive(path,r.status);
  };
  const safely = async (route, run) => {try{return await run();}catch{return fail(route,'transport-or-body-error',null);}};
  const checks=await Promise.all([safely('/api/health',checkHealth),...[...html,sw].map(asset=>safely(asset.path,()=>checkAsset(asset)))]);
  return {expectedSha,serverAndShellVerified:checks.every(x=>x.reason==='verified'),checks};
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const [expectedSha, checkout='.'] = process.argv.slice(2);
  if (!hex40.test(expectedSha || '')) throw new TypeError('Usage: node izzy-canonical-public-check.mjs APPROVED_FULL_SHA LOCAL_GIT_CHECKOUT');
  const digests = Object.fromEntries([...new Set([...html,sw].map(x=>x.file))].map(file=>[
    file,sha256(execFileSync('git',['-C',checkout,'show',expectedSha+':'+file],{maxBuffer:16*1024*1024})),
  ]));
  const result=await verifyCanonicalPublic({expectedSha,digests});
  console.log(JSON.stringify(result,null,2)); process.exitCode=result.serverAndShellVerified?0:1;
}
