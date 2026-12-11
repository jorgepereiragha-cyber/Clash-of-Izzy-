import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { webcrypto } from "node:crypto";
import { handleMercadoPagoRoute, providerReversalKind } from "../mercadopago-orders.js";

globalThis.crypto ??= webcrypto;
const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");

// Shim minimo do D1 sobre SQLite real: batch atomico como no D1.
function d1Shim(sqlite) {
  const wrap = (sql, binds = []) => ({
    bind: (...args) => wrap(sql, args),
    async first() { return sqlite.prepare(sql).get(...binds) ?? null; },
    async all() { return { results: sqlite.prepare(sql).all(...binds) }; },
    async run() {
      const info = sqlite.prepare(sql).run(...binds);
      return { meta: { changes: Number(info.changes) } };
    },
    _sql: sql, _binds: binds
  });
  return {
    prepare: sql => wrap(sql),
    async batch(statements) {
      sqlite.exec("BEGIN");
      try {
        const results = statements.map(statement => {
          const info = sqlite.prepare(statement._sql).run(...statement._binds);
          return { meta: { changes: Number(info.changes) } };
        });
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    }
  };
}

async function sign(secret, orderId, requestId, timestamp) {
  const manifest = `id:${orderId.toLowerCase()};request-id:${requestId};ts:${timestamp};`;
  const key = await webcrypto.subtle.importKey("raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = await webcrypto.subtle.sign("HMAC", key, new TextEncoder().encode(manifest));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}

const ctx = {
  json(payload, status = 200) {
    return new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json" } });
  }
};

async function seedDatabase() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`
    CREATE TABLE players (id INTEGER PRIMARY KEY, player_id TEXT UNIQUE, name TEXT, gems INTEGER NOT NULL DEFAULT 0 CHECK (gems >= 0));
    CREATE TABLE kingdoms (id INTEGER PRIMARY KEY, player_id INTEGER UNIQUE, kingdom_name TEXT,
      food INTEGER NOT NULL DEFAULT 0 CHECK (food >= 0), wood INTEGER NOT NULL DEFAULT 0 CHECK (wood >= 0),
      stone INTEGER NOT NULL DEFAULT 0 CHECK (stone >= 0), iron INTEGER NOT NULL DEFAULT 0 CHECK (iron >= 0),
      gold INTEGER NOT NULL DEFAULT 0 CHECK (gold >= 0), equipped_skin_id INTEGER, updated_at TEXT);
    CREATE TABLE skins (id INTEGER PRIMARY KEY, name TEXT, price_brl REAL);
    CREATE TABLE player_skins (player_id INTEGER, skin_id INTEGER, PRIMARY KEY (player_id, skin_id));
    CREATE TABLE vip_packages (id INTEGER PRIMARY KEY, name TEXT, price_brl REAL, gems INTEGER);
    CREATE TABLE kingdom_dragons (kingdom_id INTEGER, dragon_key TEXT, source TEXT, PRIMARY KEY (kingdom_id, dragon_key));
    CREATE TABLE kingdom_mailbox (id INTEGER PRIMARY KEY, kingdom_id INTEGER, source_key TEXT, title TEXT, body TEXT, reward_key TEXT DEFAULT '', UNIQUE (kingdom_id, source_key));
    CREATE TABLE master_bonus_claims (request_id INTEGER UNIQUE, kingdom_id INTEGER UNIQUE, granted_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE level_pack_claims (request_id INTEGER PRIMARY KEY, kingdom_id INTEGER, pack_level INTEGER, granted_at TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE (kingdom_id, pack_level));
    CREATE TABLE purchase_requests (
      id INTEGER PRIMARY KEY, player_id INTEGER, kingdom_id INTEGER, product_kind TEXT, product_id INTEGER,
      product_name TEXT, price_brl REAL, currency TEXT DEFAULT 'BRL', gems_amount INTEGER DEFAULT 0,
      payment_method TEXT, payment_reference TEXT, request_key TEXT, status TEXT DEFAULT 'pending',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP, reviewed_at TEXT, reviewed_by TEXT,
      mp_external_reference TEXT, mp_idempotency_key TEXT, mp_order_id TEXT, mp_checkout_url TEXT,
      mp_payment_status TEXT, mp_checkout_lock TEXT, mp_checkout_lock_expires_at INTEGER, price_snapshot TEXT);
    CREATE TABLE mercadopago_orders (order_id TEXT PRIMARY KEY, request_id INTEGER UNIQUE,
      external_reference TEXT UNIQUE, amount_cents INTEGER, currency TEXT, status TEXT,
      status_detail TEXT, payment_ids_json TEXT DEFAULT '[]', created_at TEXT DEFAULT CURRENT_TIMESTAMP, fulfilled_at TEXT);
    CREATE TABLE support_orders (
      id INTEGER PRIMARY KEY, player_id INTEGER, tier TEXT, amount_cents INTEGER, request_key TEXT,
      external_reference TEXT UNIQUE, idempotency_key TEXT UNIQUE, mp_order_id TEXT UNIQUE,
      mp_checkout_url TEXT, mp_payment_status TEXT, lock_token TEXT, lock_expires_at INTEGER,
      status TEXT DEFAULT 'pending', created_at TEXT DEFAULT CURRENT_TIMESTAMP, confirmed_at TEXT,
      UNIQUE (player_id, request_key));
    INSERT INTO players VALUES (1, 'player-1', 'Jogador', 400);
    INSERT INTO kingdoms VALUES (1, 1, 'Reino', 60000, 60000, 50000, 30000, 20000, 7, CURRENT_TIMESTAMP);
    INSERT INTO skins VALUES (7, 'Skin Teste', 50);
    INSERT INTO player_skins VALUES (1, 7);
  `);
  // Aplica a migracao real 0071 sobre o esquema anterior.
  sqlite.exec(await read("migrations/0071_store_reversals_age_gate.sql"));
  return sqlite;
}

async function webhook(env, orderId) {
  const secret = env.MP_WEBHOOK_SECRET;
  const requestId = "req-" + Math.random().toString(36).slice(2);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = await sign(secret, orderId, requestId, timestamp);
  const request = new Request(`https://game.example/api/webhook/mp?type=order&data.id=${orderId}`, {
    method: "POST",
    headers: { "x-signature": `ts=${timestamp},v1=${signature}`, "x-request-id": requestId }
  });
  return handleMercadoPagoRoute(request, env, ctx);
}

test("providerReversalKind classifica refund, chargeback e cancelamento", () => {
  assert.equal(providerReversalKind({ status: "refunded" }, 1000), "refunded");
  assert.equal(providerReversalKind({ status: "charged_back" }, 1000), "charged_back");
  assert.equal(providerReversalKind({ status: "cancelled" }, 1000), "cancelled");
  assert.equal(providerReversalKind({ status: "processed", total_refunded_amount: "10.00" }, 1000), "refunded");
  assert.equal(providerReversalKind({ status: "processed", total_refunded_amount: "5.00" }, 1000), null);
  assert.equal(providerReversalKind({ status: "processed" }, 1000), null);
});

test("estorno revoga gemas e skin uma unica vez, mesmo com webhook repetido", async () => {
  const sqlite = await seedDatabase();
  sqlite.exec(`
    INSERT INTO purchase_requests(id,player_id,kingdom_id,product_kind,product_id,product_name,price_brl,gems_amount,payment_method,request_key,status,mp_external_reference,mp_order_id,age_confirmed_at,terms_version)
    VALUES (10,1,1,'vip_package',3,'Pacote VIP',50,1000,'mercadopago_link','key-0000000001','approved','ext-10','ORDER-10',CURRENT_TIMESTAMP,'2026-12-10');
    INSERT INTO purchase_requests(id,player_id,kingdom_id,product_kind,product_id,product_name,price_brl,gems_amount,payment_method,request_key,status,mp_external_reference,mp_order_id,age_confirmed_at,terms_version)
    VALUES (11,1,1,'skin',7,'Skin Teste',50,0,'mercadopago_link','key-0000000002','approved','ext-11','ORDER-11',CURRENT_TIMESTAMP,'2026-12-10');
    INSERT INTO mercadopago_orders(order_id,request_id,external_reference,amount_cents,currency,status,fulfilled_at)
    VALUES ('ORDER-10',10,'ext-10',5000,'BRL','processed',CURRENT_TIMESTAMP),
           ('ORDER-11',11,'ext-11',5000,'BRL','processed',CURRENT_TIMESTAMP);
  `);
  const orders = {
    "ORDER-10": { external_reference: "ext-10", status: "refunded", status_detail: "refunded", total_amount: "50.00", currency: "BRL", transactions: { payments: [{ id: "p1", status: "refunded", amount: "50.00" }] } },
    "ORDER-11": { external_reference: "ext-11", status: "charged_back", status_detail: "chargeback", total_amount: "50.00", currency: "BRL", transactions: { payments: [{ id: "p2", status: "charged_back", amount: "50.00" }] } }
  };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    const id = decodeURIComponent(String(url).split("/").pop());
    return new Response(JSON.stringify(orders[id]), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const env = { DB: d1Shim(sqlite), MP_ACCESS_TOKEN: "test-token", MP_WEBHOOK_SECRET: "test-secret" };
    // Jogador tinha 400 gemas e o pacote deu 1000 ja gastos em parte:
    // debita so o saldo (400) e registra shortfall de 600.
    const first = await webhook(env, "ORDER-10");
    assert.equal(first.status, 200);
    assert.equal((await first.json()).kind, "refunded");
    assert.equal(sqlite.prepare("SELECT gems FROM players WHERE id=1").get().gems, 0);
    assert.equal(sqlite.prepare("SELECT status FROM purchase_requests WHERE id=10").get().status, "refunded");
    const reversal = sqlite.prepare("SELECT * FROM payment_reversals WHERE provider_order_id='ORDER-10'").get();
    assert.equal(reversal.gems_debited, 400);
    assert.equal(reversal.gems_shortfall, 600);
    assert.ok(reversal.revoked_at);

    // Webhook repetido nao debita de novo nem duplica a reversao.
    sqlite.exec("UPDATE players SET gems=500 WHERE id=1");
    const repeat = await webhook(env, "ORDER-10");
    assert.equal(repeat.status, 200);
    assert.equal(sqlite.prepare("SELECT gems FROM players WHERE id=1").get().gems, 500);
    assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM payment_reversals").get().n, 1);

    // Chargeback de skin remove a skin e desequipa.
    const skin = await webhook(env, "ORDER-11");
    assert.equal((await skin.json()).kind, "charged_back");
    assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM player_skins WHERE player_id=1").get().n, 0);
    assert.equal(sqlite.prepare("SELECT equipped_skin_id FROM kingdoms WHERE id=1").get().equipped_skin_id, null);
    assert.equal(sqlite.prepare("SELECT status FROM purchase_requests WHERE id=11").get().status, "charged_back");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("canais manuais e link legado fora do caminho de venda", async () => {
  const [worker, arena, smoke, orders] = await Promise.all([
    read("worker.js"), read("arena.html"), read("scripts/production-smoke.js"), read("mercadopago-orders.js")
  ]);
  assert.ok(!worker.includes("manual_whatsapp"));
  assert.ok(worker.includes('["mercadopago_link","pix"].includes(requestedPaymentMethod)'));
  assert.ok(!arena.includes("wa.me/") && !arena.includes('id="whatsapp"'));
  assert.ok(!smoke.includes("pagamentosskin"));
  assert.ok(!orders.includes("link Mercado Pago atual continua disponível"));
});

test("trava de idade e termos registrada no pedido e exigida no checkout", async () => {
  const [worker, orders, support, arena, apoie, migration] = await Promise.all([
    read("worker.js"), read("mercadopago-orders.js"), read("support-orders.js"),
    read("arena.html"), read("apoie.html"), read("migrations/0071_store_reversals_age_gate.sql")
  ]);
  assert.ok(worker.includes("body.ageConfirmed!==true||body.termsAccepted!==true"));
  assert.ok(worker.includes("age_confirmed_at,terms_version"));
  assert.ok(worker.includes("CURRENT_TIMESTAMP,'2026-12-10'"));
  assert.ok(orders.includes("AGE_CONFIRMATION_REQUIRED"));
  assert.ok(support.includes("AGE_CONFIRMATION_REQUIRED"));
  assert.ok(arena.includes('id="ageTermsConfirm"') && arena.includes("ageConfirmed:true,termsAccepted:true"));
  assert.ok(apoie.includes('id="ageTermsConfirm"') && apoie.includes("ageConfirmed:true,termsAccepted:true"));
  assert.ok(migration.includes("age_confirmed_at") && migration.includes("payment_reversals"));
  assert.ok(migration.includes("'refunded','charged_back','cancelled'"));
});

test("paginas de termos, reembolso e privacidade acessiveis da loja e do portal", async () => {
  for (const page of ["termos.html", "reembolso.html", "privacidade.html"]) {
    const [root, portal] = await Promise.all([read(page), read("public-portal/" + page)]);
    assert.equal(root, portal, page + " espelhada no portal");
    assert.ok(root.includes("Clash of Izzy Oficial"), page);
    assert.ok(root.includes("18 anos") || page !== "termos.html", page);
  }
  // Termos acessíveis pela loja (arena/apoie) e pelo portal (apoie espelhada);
  // o site oficial (index) é só WhatsApp + download do APK, por regra do Jorge.
  const [arena, apoie, portalApoie, index] = await Promise.all([
    read("arena.html"), read("apoie.html"), read("public-portal/apoie.html"), read("index.html"),
  ]);
  for (const html of [arena, apoie, portalApoie]) {
    assert.ok(html.includes("/termos.html") && html.includes("/reembolso.html") && html.includes("/privacidade.html"));
  }
  assert.equal((index.match(/<a\s/g) || []).length, 2, "site oficial: só WhatsApp e download");
  assert.ok(index.includes("wa.me/") && index.includes('id="download-apk"'));
  const reembolso = await read("reembolso.html");
  assert.ok(reembolso.includes("7 dias"));
  assert.ok(reembolso.includes("Código de Defesa do Consumidor"));
});

test("flags de venda continuam desligadas", async () => {
  const wrangler = await read("wrangler.jsonc");
  for (const flag of ["COMMERCIAL_SALES_ENABLED", "MP_PAYMENTS_ENABLED", "NUBANK_PIX_ENABLED"]) {
    assert.match(wrangler, new RegExp('"' + flag + '"\\s*:\\s*"false"'), flag + " desligada");
  }
});
