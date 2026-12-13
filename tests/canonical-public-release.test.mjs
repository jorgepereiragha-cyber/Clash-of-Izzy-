import { test } from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {verifyCanonicalPublic,origin} from '../scripts/verify-canonical-public-release.mjs';

const expectedSha='a'.repeat(40);
const data = {releaseSha:expectedSha,ok:true,status:'ready',maintenance:false,checks:{database:true,session:true,schema:true},missingTables:[],commercialReadiness:{salesDisabled:true,mercadoPagoDisabled:true,nubankPixDisabled:true}};
const bodies={'index.html':'new landing','kingdom.html':'new world','offline.html':'new offline','sw.js':'new sw'};
const digests=Object.fromEntries(Object.entries(bodies).map(([k,v])=>[k,createHash('sha256').update(v).digest('hex')]));
const files={'/':'index.html','/kingdom':'kingdom.html','/offline':'offline.html','/sw.js':'sw.js'};
const aliases={'/index.html':'/','/kingdom.html':'/kingdom','/offline.html':'/offline'};
const ok=(v,t='text/html',headers={})=>new Response(v,{headers:{'content-type':t,...headers}});
const cases = [
 ['matching origin, SHA and bytes',{},true],
 ['Cloudflare placeholder',{'/api/health':()=>new Response('There is nothing here yet',{status:404})},false,'canonical-not-serving'],
 ['portal HTML masquerading as health',{'/api/health':()=>ok('portal')},false,'not-json-health'],
 ['health claims old SHA',{'/api/health':()=>Response.json({...data,releaseSha:'b'.repeat(40)})},false,'release-sha-mismatch'],
 ['backend is frozen',{'/api/health':()=>Response.json({...data,maintenance:true})},false,'backend-not-ready'],
 ['checkout gate not proven',{'/api/health':()=>Response.json({...data,commercialReadiness:{}})},false,'commerce-off-not-proven'],
 ['health new, playable shell old',{'/kingdom':()=>ok('old world')},false,'shell-digest-mismatch'],
 ['canonical root is a different portal',{'/':()=>ok('portal')},false,'shell-digest-mismatch'],
 ['required anonymous shell private',{'/kingdom':()=>ok(bodies['kingdom.html'],'text/html',{'cache-control':'no-store'})},false,'anonymous-essential-not-cacheable'],
 ['external or portal redirect',{'/kingdom.html':()=>Response.redirect(origin+'/portal',307)},false,'noncanonical-redirect'],
 ['extra redirect is not followed',{'/kingdom':()=>Response.redirect(origin+'/portal',307)},false,'unexpected-status'],
 ['missing service worker',{'/sw.js':()=>new Response(null,{status:404})},false,'unexpected-status'],
];
for(const [name,overrides,want,reason] of cases) test(name,async()=>{
 const result=await verifyCanonicalPublic({expectedSha,digests,fetchImpl:async(url,opts)=>{
  assert.equal(url.origin,origin);assert.equal(opts.method,'GET');assert.equal(opts.redirect,'manual');
  assert.equal(opts.credentials,'omit');assert(!opts.headers.Authorization&&!opts.headers.Cookie);
  const path=url.pathname;
  assert(path==='/api/health'||path in aliases||path in files);
  if(overrides[path])return overrides[path]();
  if(path==='/api/health')return Response.json(data);
  if(aliases[path])return Response.redirect(origin+aliases[path],308);
  return ok(bodies[files[path]],path==='/sw.js'?'text/javascript':'text/html');
 }});
 assert.equal(result.serverAndShellVerified,want);if(reason)assert(result.checks.some(x=>x.reason===reason));
});
test('rejects abbreviated SHA before requesting anything',async()=>{
 await assert.rejects(verifyCanonicalPublic({expectedSha:'a'.repeat(7),digests,fetchImpl:()=>assert.fail()}),TypeError);
});
