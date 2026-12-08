-- 0060 - Pacote de Boas-Vindas de Izzy + skin premium Aurora dos Fundadores (300 primeiros).
-- Depende de 0001 (players, kingdoms), 0002 (heroes), 0009 (hero_inventory,
-- kingdom_cosmetics, kingdom_mailbox) e do padrão idempotente do onboarding
-- (onboarding_bonus_claims) e do master-pack (master_bonus_claims).
--
-- Regra travada (Jorge, 07/12/2026 19:13): a skin premium vale 30 dias a
-- partir da ENTREGA, com expiração no servidor. Quando acaba, a skin sai;
-- o selo de pioneiro (título + número de série 1–300) fica para sempre.
-- Sem renovação automática, sem cobrança, sem venda posterior.
-- A skin NUNCA entra na tabela paga `skins` e nunca é vendida.

CREATE TABLE IF NOT EXISTS welcome_package_claims (
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  stage INTEGER NOT NULL CHECK (stage IN (1, 2, 3)),
  claimed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (player_id, stage)
);
CREATE INDEX IF NOT EXISTS idx_welcome_claims_kingdom ON welcome_package_claims(kingdom_id, stage);

CREATE TABLE IF NOT EXISTS founder_skin_grants (
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  serial INTEGER NOT NULL UNIQUE CHECK (serial BETWEEN 1 AND 300),
  granted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT NOT NULL,
  PRIMARY KEY (player_id)
);
CREATE INDEX IF NOT EXISTS idx_founder_grants_serial ON founder_skin_grants(serial);
CREATE INDEX IF NOT EXISTS idx_founder_grants_expiry ON founder_skin_grants(expires_at);

-- Contador atômico dos 300. Uma linha só; a concessão incrementa com
-- guarda (granted < 300) no mesmo batch da reserva do serial.
CREATE TABLE IF NOT EXISTS founder_counter (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  granted INTEGER NOT NULL DEFAULT 0 CHECK (granted BETWEEN 0 AND 300)
);
INSERT OR IGNORE INTO founder_counter(id, granted) VALUES (1, 0);
