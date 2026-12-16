-- Migração 0073 — Presentes por correio + códigos de ativação (Clash of Izzy).
--
-- 1) kingdom_mailbox passa a aceitar a recompensa 'gift_package' (pacote de
--    itens do catálogo do servidor em mail-gifts.js, coletado uma única vez
--    pelo botão Coletar). SQLite não permite ALTER CHECK; reconstrução no
--    mesmo padrão da 0055 (RENAME da antiga -> CREATE com o nome final ->
--    INSERT SELECT -> DROP da antiga), preservando dados e o índice
--    idx_mailbox_kingdom_created. Funciona sobre os dois esquemas vivos:
--    produção/beta (com 'hunt_loot', via 0055) e Preview (sem 0055).
--    A UNIQUE(kingdom_id,source_key) é mantida: é ela que impede carta
--    duplicada do mesmo presente mensal/código.
-- 2) gift_code_redemptions: um resgate por reino e código, travado pela
--    chave primária composta no mesmo batch que cria a carta no correio.
--    Nenhum ouro/recurso é creditado aqui; o crédito só acontece na coleta
--    exactly-once guardada por claimed_at IS NULL + changes()=1.
-- Flags VIP_MONTHLY_GIFT_ENABLED e GIFT_CODES_ENABLED nascem desligadas no
-- código; esta migração não ativa Pix, VIP nem comércio.
PRAGMA foreign_keys = OFF;

ALTER TABLE kingdom_mailbox RENAME TO kingdom_mailbox_old;

CREATE TABLE kingdom_mailbox(
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
 source_key TEXT NOT NULL,
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
 body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 1000),
 reward_key TEXT NOT NULL DEFAULT '' CHECK(reward_key IN ('','welcome_v1','hunt_loot','gift_package')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 read_at TEXT,
 claimed_at TEXT,
 UNIQUE(kingdom_id,source_key)
);

INSERT INTO kingdom_mailbox(id,kingdom_id,source_key,title,body,reward_key,created_at,read_at,claimed_at)
SELECT id,kingdom_id,source_key,title,body,reward_key,created_at,read_at,claimed_at FROM kingdom_mailbox_old;

-- Preserve the previous AUTOINCREMENT high-water mark, even after deletion.
INSERT INTO sqlite_sequence(name,seq)
SELECT 'kingdom_mailbox',seq FROM sqlite_sequence
WHERE name='kingdom_mailbox_old' AND NOT EXISTS
  (SELECT 1 FROM sqlite_sequence WHERE name='kingdom_mailbox');
UPDATE sqlite_sequence
SET seq=MAX(seq,COALESCE((SELECT seq FROM sqlite_sequence WHERE name='kingdom_mailbox_old'),0))
WHERE name='kingdom_mailbox';
DROP TABLE kingdom_mailbox_old;

CREATE INDEX idx_mailbox_kingdom_created ON kingdom_mailbox(kingdom_id,created_at DESC,id DESC);

CREATE TABLE gift_code_redemptions(
 kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
 code_key TEXT NOT NULL CHECK(length(code_key) BETWEEN 4 AND 24),
 redeemed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(kingdom_id,code_key)
);

PRAGMA foreign_keys = ON;
