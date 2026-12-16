-- Migração 0062 — Tiers de tropa T11–T19 (Clash of Izzy).
--
-- Colisão C-001/C-014: o CHECK de tier trava em 10 na tabela viva
-- `army_units` (definida pela migração 0016; as reconstruções de 0002 e
-- 0004 foram substituídas por ela). Sem esta migração, nenhuma tropa T11+
-- pode ser persistida; com ela, o banco aceita — mas o combate continua
-- recusando até o patch 02 (game-adapter.js) ser aplicado APÓS a
-- homologação tier a tier na prévia (issue #746). Não aplicar em produção
-- sem esse teste.
--
-- SQLite não permite ALTER CHECK: recriar a tabela é o caminho
-- (CREATE nova -> INSERT SELECT -> DROP -> RENAME -> recriar índice),
-- mesmo padrão das migrações 0004 e 0016. O esquema reproduzido é o da
-- 0016, byte a byte, exceto o teto do CHECK (10 -> 19).
-- Não toca em 0039 (tier TEXT de ordens de apoio — outro domínio).
--
-- Ordem de aplicação: depois de 0061. 0055–0057 seguem reservadas ao 4X.
PRAGMA foreign_keys = OFF;

CREATE TABLE army_units_v3 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  unit_type TEXT NOT NULL CHECK (unit_type IN ('militia','swordsman','spearman','archer','cavalry','knight','crossbowman','mage','catapult','ram','trebuchet')),
  tier INTEGER NOT NULL DEFAULT 1 CHECK (tier BETWEEN 1 AND 19),
  quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  wounded INTEGER NOT NULL DEFAULT 0 CHECK (wounded >= 0),
  UNIQUE (kingdom_id, unit_type, tier)
);

INSERT INTO army_units_v3(id,kingdom_id,unit_type,tier,quantity,wounded)
SELECT id,kingdom_id,unit_type,tier,quantity,wounded FROM army_units;

-- Preserve the previous AUTOINCREMENT high-water mark, even after deletion.
INSERT INTO sqlite_sequence(name,seq)
SELECT 'army_units_v3',seq FROM sqlite_sequence
WHERE name='army_units' AND NOT EXISTS
  (SELECT 1 FROM sqlite_sequence WHERE name='army_units_v3');
UPDATE sqlite_sequence
SET seq=MAX(seq,COALESCE((SELECT seq FROM sqlite_sequence WHERE name='army_units'),0))
WHERE name='army_units_v3';
DROP TABLE army_units;
ALTER TABLE army_units_v3 RENAME TO army_units;
CREATE INDEX idx_units_kingdom ON army_units(kingdom_id);

PRAGMA foreign_keys = ON;
