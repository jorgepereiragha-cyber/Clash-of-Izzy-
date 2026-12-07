-- 0061_vip_promotion_50.sql — Promoção Loja VIP 50% OFF (15 dias)
-- Base: D1 do jogo. A promoção vive em tabela; o preço é resolvido no servidor.
-- O desconto NUNCA é confiado ao cliente: o purchase-request guarda price_snapshot.

CREATE TABLE IF NOT EXISTS vip_promotions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  discount_pct INTEGER NOT NULL CHECK (discount_pct > 0 AND discount_pct < 100),
  starts_at TEXT NOT NULL, -- ISO 8601 UTC
  ends_at TEXT NOT NULL,   -- ISO 8601 UTC, inclusivo
  status TEXT NOT NULL DEFAULT 'proposta' CHECK (status IN ('proposta', 'ativa', 'encerrada', 'cancelada')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (ends_at > starts_at)
);

-- Uma só promoção ativa por vez: janelas não podem se sobrepor.
-- O Worker verifica na ativação; o UNIQUE não cobre intervalos, então a
-- checagem de sobreposição é feita em código antes do INSERT (ver INTEGRATION.md).

INSERT OR IGNORE INTO vip_promotions (id, name, discount_pct, starts_at, ends_at, status)
VALUES (
  'vip_launch_50_2026',
  'Grande Abertura — 15 dias, 50% OFF na Loja VIP',
  50,
  '2026-12-18T03:00:00Z',
  '2027-01-02T02:59:59Z',
  'proposta'
);

CREATE TABLE IF NOT EXISTS vip_promo_items (
  promo_id TEXT NOT NULL REFERENCES vip_promotions(id),
  item_key TEXT NOT NULL,
  category TEXT NOT NULL, -- heroi | dragao | skin | castelo | equipamento | pacote_brl
  currency TEXT NOT NULL CHECK (currency IN ('gems', 'ouro', 'brl')),
  base_price REAL NOT NULL CHECK (base_price > 0),
  promo_price REAL NOT NULL CHECK (promo_price > 0 AND promo_price < base_price),
  promo_cap INTEGER, -- teto por jogador durante a promoção; NULL = sem teto extra
  PRIMARY KEY (promo_id, item_key)
);

-- Compras na promoção por jogador (teto anti-fazenda, ex.: pacotes de fragmentos).
CREATE TABLE IF NOT EXISTS vip_promo_purchases (
  promo_id TEXT NOT NULL,
  player_id TEXT NOT NULL,
  item_key TEXT NOT NULL,
  qty INTEGER NOT NULL DEFAULT 0 CHECK (qty >= 0),
  PRIMARY KEY (promo_id, player_id, item_key)
);

-- O purchase-request já existe no Worker; a promoção só exige que ele guarde
-- o price_snapshot: { item, basePrice, promoPrice, promoId, currency, requestKey }.
-- Não criar tabela nova de pedidos aqui — o pedido continua no fluxo existente.

-- Seed gerado a partir de promocao-vip-50.json (95 itens, 07/12/2026).
-- 'diamante' no JSON é a moeda `gems` do banco (o jogo chama gemas de
-- Diamantes). promo_price = floor(base/2) em gemas/ouro; BRL com 2 casas.
-- Conferir com: node scripts/validate-promo.mjs
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','master_pack','pacote_brl','brl',399.0,199.5,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','level_pack_p1','pacote_brl','brl',9.9,4.95,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','level_pack_p2','pacote_brl','brl',29.9,14.95,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','level_pack_p3','pacote_brl','brl',59.9,29.95,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','level_pack_p4','pacote_brl','brl',99.9,49.95,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','level_pack_p5','pacote_brl','brl',149.9,74.95,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','level_pack_p6','pacote_brl','brl',199.9,99.95,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','level_pack_p7','pacote_brl','brl',299.9,149.95,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','level_pack_p8','pacote_brl','brl',499.9,249.95,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','castelo_solar_aurendal','castelo','gems',4000,2000,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','castelo_obsidiana_duat','castelo','gems',6000,3000,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','castelo_trono_dourado','castelo','gems',9000,4500,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','castelo_soberano','castelo','gems',12000,6000,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','furia_runica','dragao','gems',2000,1000,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','guardiao_esmeralda','dragao','gems',2000,1000,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','asa_do_abismo','dragao','gems',2000,1000,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','eq_verde_arma','equipamento','ouro',120000,60000,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','eq_verde_capacete','equipamento','ouro',100000,50000,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','eq_verde_armadura','equipamento','ouro',120000,60000,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','eq_verde_botas','equipamento','ouro',80000,40000,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','eq_verde_acessorio','equipamento','ouro',90000,45000,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','eq_verde_fragmentos','equipamento','ouro',50000,25000,3);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','eq_azul_arma','equipamento','ouro',300000,150000,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','eq_azul_capacete','equipamento','ouro',250000,125000,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','eq_azul_armadura','equipamento','ouro',300000,150000,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','eq_azul_botas','equipamento','ouro',200000,100000,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','eq_azul_acessorio','equipamento','ouro',220000,110000,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','eq_azul_fragmentos','equipamento','ouro',120000,60000,3);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','eq_roxo_arma','equipamento','gems',900,450,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','eq_roxo_capacete','equipamento','gems',800,400,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','eq_roxo_armadura','equipamento','gems',900,450,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','eq_roxo_botas','equipamento','gems',700,350,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','eq_roxo_acessorio','equipamento','gems',750,375,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','eq_roxo_fragmentos','equipamento','gems',600,300,3);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','eq_dourado_arma','equipamento','gems',2500,1250,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','eq_dourado_capacete','equipamento','gems',2500,1250,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','eq_dourado_armadura','equipamento','gems',2500,1250,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','eq_dourado_botas','equipamento','gems',2500,1250,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','eq_dourado_acessorio','equipamento','gems',2500,1250,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','eq_dourado_fragmentos','equipamento','gems',900,450,3);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','meridran_astrolume','heroi','gems',1200,600,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','kharzun_ventobravo','heroi','gems',1200,600,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','arthelion_aurendal','heroi','gems',1200,600,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','serah_valen','heroi','gems',1200,600,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','bastet','heroi','gems',900,450,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','sekhmet','heroi','gems',1800,900,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','horus','heroi','gems',1800,900,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','amon_ra','heroi','gems',1800,900,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','isis','heroi','gems',1800,900,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','anubis','heroi','gems',1800,900,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','keldra_pratoceu','heroi','gems',1800,900,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','aelira_valnox','heroi','gems',1800,900,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','eldrin_setearcos','heroi','gems',1800,900,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','enki','heroi','gems',1800,900,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','gilgamesh','heroi','gems',1800,900,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','enlil','heroi','gems',3500,1750,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','inanna','heroi','gems',3500,1750,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','anu','heroi','gems',3500,1750,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','ares','heroi','gems',2400,1200,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','apolo','heroi','gems',2400,1200,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','atena','heroi','gems',3500,1750,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','tyren_valcar','heroi','gems',3500,1750,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','saryndra_infinitaflor','heroi','gems',3500,1750,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','vhaldrin_espadaestelar','heroi','gems',3500,1750,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','fenrion_tormenta','heroi','gems',3500,1750,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','iskaria_alvorada','heroi','gems',3500,1750,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','orarya_tronoalto','heroi','gems',3500,1750,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','zeus','heroi','gems',3500,1750,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','ra','heroi','gems',3500,1750,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','hades','heroi','gems',3500,1750,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','aurelion_auriforte','heroi','gems',3500,1750,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','caldor_lendaurora','heroi','gems',3500,1750,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','zerya_coroasolar','heroi','gems',3500,1750,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','lysandra_coronalume','heroi','gems',3500,1750,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','maeritha_fenixmar','heroi','gems',3500,1750,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','corte_solar_diadema','skin','gems',1400,700,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','corte_solar_egide','skin','gems',1600,800,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','corte_solar_lanca','skin','gems',1500,750,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','corte_solar_ankh','skin','gems',1300,650,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','corte_solar_aura','skin','gems',1800,900,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','aurora_coroa','skin','gems',1200,600,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','aurora_manto','skin','gems',1500,750,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','aurora_cetro','skin','gems',1400,700,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','aurora_disco','skin','gems',1300,650,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','aurora_aura','skin','gems',1700,850,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','ishtar_coroa','skin','gems',1450,725,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','ishtar_couraca','skin','gems',1550,775,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','ishtar_machado','skin','gems',1500,750,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','ishtar_escama','skin','gems',1350,675,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','ishtar_aura','skin','gems',1750,875,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','poseidon_diadema','skin','gems',1450,725,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','poseidon_armadura','skin','gems',1550,775,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','poseidon_tridente','skin','gems',1650,825,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','poseidon_perola','skin','gems',1300,650,NULL);
INSERT OR IGNORE INTO vip_promo_items(promo_id,item_key,category,currency,base_price,promo_price,promo_cap) VALUES('vip_launch_50_2026','poseidon_aura','skin','gems',1850,925,NULL);

-- O purchase-request guarda o price_snapshot da promoção (idempotência
-- + conciliação: congela o preço do instante da criação do pedido).
ALTER TABLE purchase_requests ADD COLUMN price_snapshot TEXT;
