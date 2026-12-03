import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import worker from "../worker.js";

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
  for(const route of ["/api/store/purchase-request","/api/store/checkout","/api/store/pix-instructions"]){
    assert.ok(guard.includes('"'+route+'"'),route);
  }
  assert.ok(guard.includes('mercadoPago:false,nubankPix:false'));
  assert.ok(guard.includes('COMMERCIAL_SALES_DISABLED'));
  assert.ok(guard.includes('env.MP_PAYMENTS_ENABLED!=="true"'));
  assert.ok(!guard.includes("/api/webhook/mp"));
});

test("legacy contribution checkout is retired even when sales and Mercado Pago are enabled", async () => {
  const request=new Request("https://eldoria.invalid/api/support/checkout",{method:"POST"});
  const response=await worker.fetch(request,{
    COMMERCIAL_SALES_ENABLED:"true",MP_PAYMENTS_ENABLED:"true",
    MP_ACCESS_TOKEN:"sandbox",MP_WEBHOOK_SECRET:"sandbox"
  });
  assert.equal(response.status,410);
  const data=await response.json();
  assert.equal(data.code,"LEGACY_PACKAGE_DISABLED");
  assert.equal(data.checkoutUrl,undefined);
});
