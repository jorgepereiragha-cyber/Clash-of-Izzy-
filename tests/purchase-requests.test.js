import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");

test("purchase requests require a valid player session and a stable idempotency key", async () => {
  const worker = await read("worker.js");
  assert.ok(worker.includes('/api/store/purchase-request'));
  assert.ok(worker.includes("gameIdentity(request,env)"));
  assert.ok(worker.includes('SELECT id,kingdom_name FROM kingdoms WHERE player_id=?").bind(player.id)'));
  assert.ok(worker.includes("purchase-request-player"));
  assert.ok(worker.includes("requestKey"));
  assert.ok(worker.includes('requestKey=String(body.requestKey||"");'), "idempotency keys cannot be silently truncated");
  assert.ok(worker.includes("existing.product_kind!==kind||Number(existing.product_id)!==itemId"));
  assert.ok(worker.includes("PURCHASE_KEY_PRODUCT_MISMATCH"));
  assert.ok(worker.includes("const keyed=await env.DB.prepare"), "key lookup must precede pending-product shortcut");
  assert.ok(worker.includes("SELECT id,status,product_name,price_brl,payment_method,mp_order_id,mp_checkout_url FROM purchase_requests"));
  assert.ok(worker.includes("payment_method,payment_reference,request_key"));
  assert.ok(worker.includes('["mercadopago_link","manual_whatsapp","pix"].includes(requestedPaymentMethod)'));
  assert.ok(worker.includes('requestedPaymentMethod==="pix"?"pix":"manual"'));
});

test("Master approval queue is protected by admin session and grants packages only once", async () => {
  const worker = await read("worker.js");
  const admin = await read("admin.html");
  assert.ok(worker.includes('/api/admin/purchase-requests'));
  assert.ok(worker.includes("status='pending'"));
  assert.ok(worker.includes("status='approved'"));
  assert.ok(worker.includes("reviewed_at=CURRENT_TIMESTAMP"));
  assert.ok(worker.includes('if(pending.payment_method==="mercadopago_link"||pending.mp_order_id)'));
  assert.ok(worker.includes("alterações manuais bloqueadas."));
  assert.ok(admin.includes("const automatic=request.payment_method"));
  assert.ok(admin.includes('"Mercado Pago · "+providerStatus'));
  assert.ok(admin.includes("não liberar nem recusar manualmente"));
  assert.ok(worker.includes("r.mp_order_id,r.mp_payment_status"));
  assert.ok(worker.includes("UPDATE players SET gems=gems+?"));
  assert.ok(worker.includes("changes()=1 AND EXISTS(SELECT 1 FROM purchase_requests"));
  assert.ok(worker.includes("INSERT OR IGNORE INTO player_skins"));
  assert.ok(admin.includes("refreshPurchaseRequests"));
  assert.ok(admin.includes("✓ Liberar pacote"));
  assert.ok(worker.includes("r.payment_reference"));
  assert.ok(admin.includes("setInterval(()=>"));
  const adminScript=admin.split("<script>")[1]?.split("</script>")[0];
  assert.ok(adminScript, "admin inline script must exist");
  assert.doesNotThrow(()=>new Function(adminScript), "admin inline script must parse");
});

test("official store creates an auditable per-order Mercado Pago checkout", async () => {
  const arena = await read("arena.html");
  assert.ok(arena.includes("/store/purchase-request"));
  assert.ok(arena.includes("requestOfficialPurchase"));
  assert.ok(arena.includes("Pedido #"));
  assert.ok(arena.includes("paymentMethod"));
  assert.ok(arena.includes("mercadopago_link"));
  assert.ok(arena.includes("body:JSON.stringify({kind,itemId:item.id,requestKey:crypto.randomUUID(),paymentMethod})"));
  assert.ok(arena.includes("const requestId=Number(requestData.request?.id)"));
  assert.ok(arena.includes("body:JSON.stringify({requestId})"));
  assert.ok(arena.includes("checkoutUrl.protocol!=='https:'"));
  assert.ok(arena.includes("o item será liberado após a confirmação do webhook"));
  assert.ok(arena.includes("API_BASE+'/store/checkout'"));
  assert.ok(arena.includes("checkout.checkoutUrl"));
  assert.ok(arena.includes("API_BASE+'/store/purchase-request'"));
  assert.ok(arena.includes("https://wa.me/"), "WhatsApp remains available for support, not automatic payment");
  assert.ok(arena.includes("Number(item.gems||0).toLocaleString('pt-BR')+' diamantes após confirmação'"));
  assert.ok(arena.includes("Skin de castelo · Ataque +"));
  assert.ok(arena.includes("defense_bonus_percent"));
  assert.ok(arena.includes("grid-template-columns:minmax(0,1fr) auto"));
  assert.ok(arena.includes("Edição inicial: '+Number(data.skin_limit)+' skins de castelo disponíveis."));
  assert.doesNotMatch(arena, /paymentMethod:'manual_whatsapp'/);
  assert.ok(arena.includes('<option value="pix" disabled>'));
  assert.doesNotMatch(arena, /<option\\b[^>]*value=["'](?:bank_transfer|manual)["']/i);
  assert.ok(arena.includes('id="whatsapp"'));
});

test("purchase schema restricts products, states, payment methods and duplicate requests", async () => {
  const migration = await read("migrations/0012_mercadopago_payment_link.sql");
  assert.ok(migration.includes("CHECK (product_kind IN ('vip_package','skin'))"));
  assert.ok(migration.includes("CHECK (status IN ('pending','approved','rejected'))"));
  assert.ok(migration.includes("CHECK (payment_method IN ('mercadopago_link','pix','bank_transfer','manual'))"));
  // Legacy manual requests remain readable; new orders use the individual Mercado Pago checkout.
  assert.ok(migration.includes("UNIQUE (player_id, request_key)"));
  assert.ok(migration.includes("idx_purchase_requests_status_created"));
  assert.ok(migration.includes("idx_purchase_requests_one_pending_product"));
});


test("paid skin launch catalog exposes and accepts only the first six retained catalog entries", async () => {
  const worker = await read("worker.js");
  assert.ok(worker.includes("INITIAL_PAID_SKIN_LIMIT = 6"));
  assert.ok(worker.includes('skin_edition:"initial",skin_limit:INITIAL_PAID_SKIN_LIMIT'));
  assert.ok(worker.includes("WHERE id=? AND id IN (SELECT id FROM skins ORDER BY id LIMIT ?)"));
  assert.ok(worker.includes("WHERE name=? AND id IN (SELECT id FROM skins ORDER BY id LIMIT ?)"));
  assert.ok(worker.includes("Esta skin está bloqueada para uma atualização futura."));
});

test("loja Eldoria mantém identidade, pagamento condicionado e controles existentes", async () => {
  const arena=await read("arena.html");
  assert.match(arena,/class="eldoria-store-brand"/);
  assert.match(arena,/\/assets\/brand\/royal-king\.webp/);
  assert.doesNotMatch(arena,/Clash of Izzy/i);
  assert.match(arena,/escolha uma forma de pagamento habilitada/);
  assert.match(arena,/id="purchaseMethod"/);
  assert.match(arena,/id="pixPaymentDetails" hidden/);
});
