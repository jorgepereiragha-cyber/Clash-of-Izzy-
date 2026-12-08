-- Migração 0055 — Correio e saque de caça (Clash of Izzy).
--
-- RECUPERADA do esquema do D1 de produção em 08/12/2026. O arquivo original
-- nunca foi commitado no repositório: a migração foi aplicada diretamente no
-- D1 de produção em 2026-12-06 18:12:31 UTC e registrada no d1_migrations
-- como `0055_mailbox_hunt_loot.sql`. O conteúdo abaixo reproduz exatamente o
-- esquema vivo, verificado por diff de sqlite_master entre a produção e um
-- banco local construído com as migrações 0001–0053 do repositório.
--
-- 1) kingdom_mailbox passa a aceitar a recompensa 'hunt_loot'. SQLite não
--    permite ALTER CHECK. O padrão CREATE v2 -> INSERT -> DROP -> RENAME
--    (migrações 0004/0016/0062) NÃO reproduz o texto armazenado: o RENAME
--    regrava o CREATE com o nome entre aspas, mas a tabela viva tem
--    `CREATE TABLE kingdom_mailbox(` sem aspas. Por isso a recriação aqui é
--    RENAME da tabela antiga para fora do caminho -> CREATE com o nome final
--    -> INSERT SELECT -> DROP da antiga: preserva os dados E reproduz o
--    texto armazenado exato. O índice idx_mailbox_kingdom_created (criado
--    pela 0030) é recriado após a reconstrução, pois DROP TABLE o remove.
-- 2) kingdom_teleports (controle de teletransporte do reino). Atribuição por
--    eliminação: é o único outro objeto criado por 0054/0055 e não há nenhuma
--    referência a ela no código do repositório; a atribuição a esta migração
--    é provisória e deve ser confirmada se o conteúdo original aparecer.
PRAGMA foreign_keys = OFF;

ALTER TABLE kingdom_mailbox RENAME TO kingdom_mailbox_old;

CREATE TABLE kingdom_mailbox(
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
 source_key TEXT NOT NULL,
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
 body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 1000),
 reward_key TEXT NOT NULL DEFAULT '' CHECK(reward_key IN ('','welcome_v1','hunt_loot')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 read_at TEXT,
 claimed_at TEXT,
 UNIQUE(kingdom_id,source_key)
);

INSERT INTO kingdom_mailbox(id,kingdom_id,source_key,title,body,reward_key,created_at,read_at,claimed_at)
SELECT id,kingdom_id,source_key,title,body,reward_key,created_at,read_at,claimed_at FROM kingdom_mailbox_old;

DROP TABLE kingdom_mailbox_old;

CREATE INDEX idx_mailbox_kingdom_created ON kingdom_mailbox(kingdom_id,created_at DESC,id DESC);

CREATE TABLE kingdom_teleports (kingdom_id INTEGER PRIMARY KEY, last_teleport_at INTEGER NOT NULL, teleport_count INTEGER NOT NULL DEFAULT 0);

PRAGMA foreign_keys = ON;
