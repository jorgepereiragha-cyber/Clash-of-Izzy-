-- 0071 - Preparacao da loja: estorno/chargeback idempotente e trava de idade.
-- Nao ativa venda alguma: COMMERCIAL_SALES_ENABLED, MP_PAYMENTS_ENABLED e
-- NUBANK_PIX_ENABLED continuam false ate o fluxo protegido de publicacao.
-- payment_method preserva valores legados ('manual','bank_transfer') apenas
-- para historico; o codigo nao cria mais pedidos nesses canais.
PRAGMA defer_foreign_keys = ON;
CREATE TABLE purchase_requests_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  product_kind TEXT NOT NULL CHECK (product_kind IN ('vip_package','skin')),
  product_id INTEGER NOT NULL CHECK (product_id > 0),
  product_name TEXT NOT NULL,
  price_brl REAL NOT NULL CHECK (price_brl > 0),
  currency TEXT NOT NULL DEFAULT 'BRL' CHECK (currency = 'BRL'),
  gems_amount INTEGER NOT NULL DEFAULT 0 CHECK (gems_amount >= 0),
  payment_method TEXT NOT NULL DEFAULT 'mercadopago_link'
    CHECK (payment_method IN ('mercadopago_link','pix','bank_transfer','manual')),
  payment_reference TEXT CHECK (payment_reference IS NULL OR length(payment_reference) <= 120),
  request_key TEXT NOT NULL CHECK (length(request_key) BETWEEN 12 AND 64),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','approved','rejected','refunded','charged_back','cancelled')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TEXT,
  reviewed_by TEXT,
  mp_external_reference TEXT,
  mp_idempotency_key TEXT,
  mp_order_id TEXT,
  mp_checkout_url TEXT,
  mp_payment_status TEXT,
  mp_checkout_lock TEXT,
  mp_checkout_lock_expires_at INTEGER,
  price_snapshot TEXT,
  age_confirmed_at TEXT,
  terms_version TEXT,
  refunded_at TEXT,
  refund_reason TEXT,
  UNIQUE (player_id, request_key)
);
INSERT INTO purchase_requests_new
  (id,player_id,kingdom_id,product_kind,product_id,product_name,price_brl,currency,
   gems_amount,payment_method,payment_reference,request_key,status,created_at,
   reviewed_at,reviewed_by,mp_external_reference,mp_idempotency_key,mp_order_id,
   mp_checkout_url,mp_payment_status,mp_checkout_lock,mp_checkout_lock_expires_at,
   price_snapshot)
SELECT id,player_id,kingdom_id,product_kind,product_id,product_name,price_brl,currency,
   gems_amount,payment_method,payment_reference,request_key,status,created_at,
   reviewed_at,reviewed_by,mp_external_reference,mp_idempotency_key,mp_order_id,
   mp_checkout_url,mp_payment_status,mp_checkout_lock,mp_checkout_lock_expires_at,
   price_snapshot
FROM purchase_requests;
-- Transferir o maior ID historico antes do DROP, na mesma transacao.
-- A tabela nova pode estar vazia; nao depender de MAX(id) dos sobreviventes.
INSERT INTO sqlite_sequence(name,seq)
SELECT 'purchase_requests_new', seq FROM sqlite_sequence
WHERE name='purchase_requests'
  AND NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name='purchase_requests_new');
UPDATE sqlite_sequence
SET seq=MAX(seq, COALESCE((SELECT seq FROM sqlite_sequence WHERE name='purchase_requests'),0))
WHERE name='purchase_requests_new';
CREATE TABLE _migration_0071_mercadopago_orders AS SELECT source."order_id", source."request_id", source."external_reference", source."amount_cents", source."currency", source."status", source."status_detail", source."payment_ids_json", source."created_at", source."fulfilled_at" FROM mercadopago_orders AS source;
DROP TABLE mercadopago_orders;
CREATE TABLE _migration_0071_master_bonus_claims AS SELECT source."request_id", source."kingdom_id", source."granted_at" FROM master_bonus_claims AS source;
DROP TABLE master_bonus_claims;
-- O Preview gratuito nunca executou a 0042. Materialize somente a tabela
-- canonica vazia quando ela nao existir, sem aplicar a migracao comercial
-- inteira ou alterar seu historico. Se existir, copie seus registros antes
-- de recriar o vinculo com a nova purchase_requests.
CREATE TABLE IF NOT EXISTS level_pack_claims (
  request_id INTEGER PRIMARY KEY REFERENCES purchase_requests(id) ON DELETE RESTRICT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE RESTRICT,
  pack_level INTEGER NOT NULL CHECK(pack_level IN (10,20,30,40,50,60,70,80)),
  granted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (kingdom_id,pack_level)
);
CREATE TABLE _migration_0071_level_pack_claims AS SELECT source."request_id", source."kingdom_id", source."pack_level", source."granted_at" FROM level_pack_claims AS source;
DROP TABLE level_pack_claims;
DROP TABLE purchase_requests;
ALTER TABLE purchase_requests_new RENAME TO purchase_requests;
CREATE TABLE mercadopago_orders (
  order_id TEXT PRIMARY KEY,
  request_id INTEGER NOT NULL UNIQUE REFERENCES purchase_requests(id) ON DELETE RESTRICT,
  external_reference TEXT NOT NULL UNIQUE,
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  currency TEXT NOT NULL CHECK (currency = 'BRL'),
  status TEXT NOT NULL,
  status_detail TEXT,
  payment_ids_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fulfilled_at TEXT
);
INSERT INTO mercadopago_orders ("order_id", "request_id", "external_reference", "amount_cents", "currency", "status", "status_detail", "payment_ids_json", "created_at", "fulfilled_at") SELECT "order_id", "request_id", "external_reference", "amount_cents", "currency", "status", "status_detail", "payment_ids_json", "created_at", "fulfilled_at" FROM _migration_0071_mercadopago_orders;
CREATE INDEX idx_mercadopago_orders_request
  ON mercadopago_orders(request_id, created_at DESC);
DROP TABLE _migration_0071_mercadopago_orders;
CREATE TABLE master_bonus_claims(
 request_id INTEGER NOT NULL UNIQUE REFERENCES purchase_requests(id),
 kingdom_id INTEGER NOT NULL UNIQUE REFERENCES kingdoms(id) ON DELETE CASCADE,
 granted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO master_bonus_claims ("request_id", "kingdom_id", "granted_at") SELECT "request_id", "kingdom_id", "granted_at" FROM _migration_0071_master_bonus_claims;

DROP TABLE _migration_0071_master_bonus_claims;
CREATE TABLE level_pack_claims (
  request_id INTEGER PRIMARY KEY REFERENCES purchase_requests(id) ON DELETE RESTRICT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE RESTRICT,
  pack_level INTEGER NOT NULL CHECK(pack_level IN (10,20,30,40,50,60,70,80)),
  granted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (kingdom_id,pack_level)
);
INSERT INTO level_pack_claims ("request_id", "kingdom_id", "pack_level", "granted_at") SELECT "request_id", "kingdom_id", "pack_level", "granted_at" FROM _migration_0071_level_pack_claims;
CREATE INDEX idx_level_pack_claims_kingdom ON level_pack_claims(kingdom_id,pack_level);
DROP TABLE _migration_0071_level_pack_claims;
CREATE INDEX IF NOT EXISTS idx_purchase_requests_status_created
  ON purchase_requests(status, created_at);
CREATE INDEX IF NOT EXISTS idx_purchase_requests_player_created
  ON purchase_requests(player_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_purchase_requests_one_pending_product
  ON purchase_requests(player_id, product_kind, product_id) WHERE status='pending';
CREATE UNIQUE INDEX IF NOT EXISTS idx_purchase_requests_mp_external_reference
  ON purchase_requests(mp_external_reference) WHERE mp_external_reference IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_purchase_requests_mp_order_id
  ON purchase_requests(mp_order_id) WHERE mp_order_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_master_one_per_player
  ON purchase_requests(player_id,product_kind,product_name)
  WHERE product_kind='vip_package' AND product_name='Pacote Master de Eldoria'
    AND status IN ('pending','approved');

ALTER TABLE mercadopago_orders ADD COLUMN refunded_at TEXT;
ALTER TABLE mercadopago_orders ADD COLUMN refund_status TEXT;

CREATE TABLE support_orders_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  tier TEXT NOT NULL CHECK(tier IN ('escudeiro','cavaleiro','senhor')),
  amount_cents INTEGER NOT NULL CHECK(amount_cents IN (1000,5000,20000)),
  request_key TEXT NOT NULL CHECK(length(request_key) BETWEEN 12 AND 80),
  external_reference TEXT NOT NULL UNIQUE,
  idempotency_key TEXT NOT NULL UNIQUE,
  mp_order_id TEXT UNIQUE,
  mp_checkout_url TEXT,
  mp_payment_status TEXT,
  lock_token TEXT,
  lock_expires_at INTEGER,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK(status IN ('pending','approved','cancelled','refunded','charged_back')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  confirmed_at TEXT,
  age_confirmed_at TEXT,
  terms_version TEXT,
  refunded_at TEXT,
  refund_reason TEXT,
  UNIQUE(player_id, request_key)
);
INSERT INTO support_orders_new
  (id,player_id,tier,amount_cents,request_key,external_reference,idempotency_key,
   mp_order_id,mp_checkout_url,mp_payment_status,lock_token,lock_expires_at,
   status,created_at,confirmed_at)
SELECT id,player_id,tier,amount_cents,request_key,external_reference,idempotency_key,
   mp_order_id,mp_checkout_url,mp_payment_status,lock_token,lock_expires_at,
   status,created_at,confirmed_at
FROM support_orders;
-- Transferir o maior ID historico antes do DROP, na mesma transacao.
-- A tabela nova pode estar vazia; nao depender de MAX(id) dos sobreviventes.
INSERT INTO sqlite_sequence(name,seq)
SELECT 'support_orders_new', seq FROM sqlite_sequence
WHERE name='support_orders'
  AND NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name='support_orders_new');
UPDATE sqlite_sequence
SET seq=MAX(seq, COALESCE((SELECT seq FROM sqlite_sequence WHERE name='support_orders'),0))
WHERE name='support_orders_new';
DROP TABLE support_orders;
ALTER TABLE support_orders_new RENAME TO support_orders;
CREATE INDEX IF NOT EXISTS idx_support_orders_paid ON support_orders(status,confirmed_at);

-- Registro auditavel de cada reversao confirmada pelo provedor. A unicidade
-- por order do provedor e a trava de idempotencia: webhook repetido nao
-- revoga duas vezes. gems_shortfall registra gemas ja gastas que nao puderam
-- ser debitadas (saldo nunca fica negativo) para reconciliacao no admin.
CREATE TABLE IF NOT EXISTS payment_reversals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider TEXT NOT NULL DEFAULT 'mercadopago',
  provider_order_id TEXT NOT NULL,
  request_id INTEGER REFERENCES purchase_requests(id) ON DELETE RESTRICT,
  support_order_id INTEGER REFERENCES support_orders(id) ON DELETE RESTRICT,
  kind TEXT NOT NULL CHECK (kind IN ('refunded','charged_back','cancelled')),
  amount_cents INTEGER NOT NULL DEFAULT 0 CHECK (amount_cents >= 0),
  gems_debited INTEGER NOT NULL DEFAULT 0 CHECK (gems_debited >= 0),
  gems_shortfall INTEGER NOT NULL DEFAULT 0 CHECK (gems_shortfall >= 0),
  status_detail TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  revoked_at TEXT,
  UNIQUE (provider, provider_order_id)
);
CREATE INDEX IF NOT EXISTS idx_payment_reversals_request
  ON payment_reversals(request_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_reversals_support
  ON payment_reversals(support_order_id, created_at DESC);
