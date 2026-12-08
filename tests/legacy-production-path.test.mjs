import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {assertLegacyProductionPath,checkLegacyProductionPath} from "../scripts/check-legacy-production-path.mjs";
const flags=["advanced4x","canonicalWorld","specialCity","expeditionAccounting","expeditionDispatch","expeditionOverflow","monsterHunts","worldInvalidation"];
const healthy=()=>({ok:true,status:"ready",checks:{database:true,schema:true,session:true},missingTables:[],gameplayReadiness:Object.fromEntries(flags.map(k=>[k,false])),commercialReadiness:{salesDisabled:true,mercadoPagoDisabled:true,nubankPixDisabled:true}});
test("legacy route only permits confirmed healthy inactive gameplay and disabled commerce",()=>{
 assert.deepEqual(assertLegacyProductionPath(healthy(),200),{legacyInfrastructureOnly:true});
 for(const flag of flags)for(const v of [true,undefined,"false"])assert.throws(()=>assertLegacyProductionPath({...healthy(),gameplayReadiness:{...healthy().gameplayReadiness,[flag]:v}},200),/gameplay/);
 for(const maintenance of [true,null,"false"])assert.throws(()=>assertLegacyProductionPath({...healthy(),maintenance},200),/maintenance/);
 assert.doesNotThrow(()=>assertLegacyProductionPath({...healthy(),maintenance:false},200));
 assert.throws(()=>assertLegacyProductionPath(healthy(),503),/infrastructure/);
 assert.throws(()=>assertLegacyProductionPath({...healthy(),commercialReadiness:{}},200),/commercial/);
});
test("legacy gate uses read-only uncached production health and rejects bad responses",async()=>{
 await checkLegacyProductionPath(async(url,opts)=>{assert.match(url,/^https:\/\/clash-of-izzy\.jorgepereiragha\.workers\.dev\/api\/health$/);assert.equal(opts.method,"GET");assert.equal(opts.redirect,"error");assert.equal(opts.cache,"no-store");return Response.json(healthy());});
 await assert.rejects(checkLegacyProductionPath(async()=>new Response("invalid",{status:200})));
});
test("both legacy workflows gate immediately before production writes",async()=>{
 for(const name of ["deploy-cloudflare","deploy-worker-only"]){
  const w=await readFile(new URL("../.github/workflows/"+name+".yml",import.meta.url),"utf8");
  const command="node scripts/check-legacy-production-path.mjs";
  assert.ok(w.indexOf(command)>=0);
  for(const line of w.split("\n").map((s,i,a)=>({s,i,a})).filter(x=>/npx wrangler --config wrangler.jsonc (?:deploy --var|d1 migrations apply .*--remote)/.test(x.s))){
   assert.equal(line.a[line.i-1].trim(),command);
  }
  assert.match(w,/group: clash-of-izzy-cloudflare-production/);
 }
});
