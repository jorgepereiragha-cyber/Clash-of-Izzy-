import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

test("commercial activation defaults closed in production and preview", async () => {
  const config=JSON.parse(await readFile(new URL("../wrangler.jsonc",import.meta.url),"utf8"));
  for(const vars of [config.vars,config.previews.vars]){
    assert.equal(vars.COMMERCIAL_SALES_ENABLED,"false");
    assert.equal(vars.MP_PAYMENTS_ENABLED,"false");
  }
});

test("new financial routes are gated before checkout dispatch and old webhooks remain independent", async () => {
  const worker=await readFile(new URL("../worker.js",import.meta.url),"utf8");
  const start=worker.indexOf('if(env.COMMERCIAL_SALES_ENABLED!=="true"){');
  const end=worker.indexOf("const mpRouteResponse=await handleMercadoPagoRoute",start);
  assert.ok(start>=0&&end>start);
  const guard=worker.slice(start,end);
  for(const route of ["/api/store/purchase-request","/api/store/checkout","/api/store/pix-instructions","/api/support/checkout"]){
    assert.ok(guard.includes('"'+route+'"'),route);
  }
  assert.ok(guard.includes('mercadoPago:false,nubankPix:false'));
  assert.ok(guard.includes('COMMERCIAL_SALES_DISABLED'));
  assert.ok(guard.includes('env.MP_PAYMENTS_ENABLED!=="true"'));
  assert.ok(!guard.includes("/api/webhook/mp"));
});

test("full production deploy blocks unapproved VIP migration 0061 before remote writes", async () => {
  const workflow=await readFile(new URL("../.github/workflows/deploy-cloudflare.yml",import.meta.url),"utf8");
  const start=workflow.indexOf("Bloquear migrations comerciais pendentes no deploy completo");
  const end=workflow.indexOf("Capture D1 pre-deployment restore point",start);
  assert.ok(start>=0&&end>start,"commercial gate must precede the remote deployment phase");
  const gate=workflow.slice(start,end);
  const list=gate.match(/commercial=\{([\s\S]*?)\}/);
  assert.ok(list,"explicit protected migration set required");
  const protectedNames=new Set([...list[1].matchAll(/"([^"]+\.sql)"/g)].map(m=>m[1]));
  for(const migration of ["0040_support_packages.sql","0042_level_packs_p1_p8.sql","0043_fix_vip_catalog.sql","0044_reconcile_level_packs.sql","0061_vip_promotion_50.sql"]){
    assert.ok(protectedNames.has(migration),migration);
  }
  assert.match(gate,/pending=commercial-applied\s+if pending:[\s\S]*?raise SystemExit\(1\)/);
});
