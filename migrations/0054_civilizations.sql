-- Migração 0054 — Civilizações (Clash of Izzy).
--
-- RECUPERADA do esquema do D1 de produção em 08/12/2026. O arquivo original
-- nunca foi commitado no repositório: a migração foi aplicada diretamente no
-- D1 de produção em 2026-12-06 13:44:03 UTC e registrada no d1_migrations
-- como `0054_civilizations.sql`. O conteúdo abaixo reproduz exatamente as
-- tabelas vivas, verificado por diff de sqlite_master entre a produção e um
-- banco local construído com as migrações 0001–0053 do repositório.
--
-- NÃO confundir com o desenho antigo de civilizações (commit e4b3c55e,
-- `0054_civilization_selection.sql`, com 'aurendal'/'valeforte'/'celestia'):
-- esse desenho nunca foi aplicado; a versão viva usa as civilizações
-- 'egipcios'/'sumerios'/'anunnakis' com herói inicial (panteões dos
-- heróis-deuses). O código do Worker ainda não consulta estas tabelas.
CREATE TABLE kingdom_civilization (
  kingdom_id INTEGER PRIMARY KEY NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  civilization TEXT NOT NULL CHECK (civilization IN ('egipcios','sumerios','anunnakis')),
  chosen_at INTEGER NOT NULL,
  starter_hero_key TEXT NOT NULL
);
CREATE TABLE civilization_progress (
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  hero_key TEXT NOT NULL,
  level INTEGER NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 100),
  PRIMARY KEY (kingdom_id, hero_key)
);
CREATE INDEX idx_civilization_progress_kingdom ON civilization_progress(kingdom_id, hero_key);
