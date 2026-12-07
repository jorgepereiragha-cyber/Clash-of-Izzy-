-- Migração 0058 — Festa das Luzes de Inverno (Natal 2026). Design, não ativado.
-- Padrão: migrations/0048_world_monsters.sql (spawns por região) e
-- migrations/0014_search_quality_angel_death.sql (tabelas world_events).
-- Aplicar só na prévia isolada, com GAME_4X_SYSTEMS_ENABLED e
-- CHRISTMAS_EVENT_ENABLED ligadas; nunca direto em produção.

-- 1. Moeda do evento: coluna de Estrelas por reino (acúmulo do evento).
ALTER TABLE kingdoms ADD COLUMN winter_stars INTEGER NOT NULL DEFAULT 0;

-- 2. Monstros natalinos: mesmos níveis da escada de caça (3, 8, 18) e mesmos
-- custos de energia (12, 20, 30). HP igual ao do monstro do mesmo nível.
INSERT OR IGNORE INTO world_monsters(map_region,spawn_key,monster_key,name,level,x,z,max_hp,hp) VALUES
(1,'rena_norte','rena_nevasca','Rena da Nevasca',3,-18,18,720,720),
(1,'rena_leste','rena_nevasca','Rena da Nevasca',3,26,-14,720,720),
(1,'rena_oeste','rena_nevasca','Rena da Nevasca',3,-30,-6,720,720),
(1,'urso_norte','urso_aurora','Urso da Aurora',8,-8,30,3200,3200),
(1,'urso_sul','urso_aurora','Urso da Aurora',8,14,-30,3200,3200),
(1,'nevasca_centro','senhor_nevasca_caca','Senhor da Nevasca',18,0,0,18000,18000),
(2,'rena_norte','rena_nevasca','Rena da Nevasca',3,-18,18,720,720),
(2,'rena_leste','rena_nevasca','Rena da Nevasca',3,26,-14,720,720),
(2,'rena_oeste','rena_nevasca','Rena da Nevasca',3,-30,-6,720,720),
(2,'urso_norte','urso_aurora','Urso da Aurora',8,-8,30,3200,3200),
(2,'urso_sul','urso_aurora','Urso da Aurora',8,14,-30,3200,3200),
(2,'nevasca_centro','senhor_nevasca_caca','Senhor da Nevasca',18,0,0,18000,18000),
(3,'rena_norte','rena_nevasca','Rena da Nevasca',3,-18,18,720,720),
(3,'rena_leste','rena_nevasca','Rena da Nevasca',3,26,-14,720,720),
(3,'rena_oeste','rena_nevasca','Rena da Nevasca',3,-30,-6,720,720),
(3,'urso_norte','urso_aurora','Urso da Aurora',8,-8,30,3200,3200),
(3,'urso_sul','urso_aurora','Urso da Aurora',8,14,-30,3200,3200),
(3,'nevasca_centro','senhor_nevasca_caca','Senhor da Nevasca',18,0,0,18000,18000);

-- 3. Chefe mundial: duas janelas de fim de semana, mesmo padrão do Anjo da Morte
-- (sex 18:00 → seg 00:00, Brasília). O HP é proposta de balanceamento.
INSERT OR IGNORE INTO world_events(event_key,starts_at,ends_at,status,boss_hp_total,boss_hp_remaining) VALUES
('senhor_da_nevasca','2026-12-18T21:00:00Z','2026-12-21T03:00:00Z','scheduled',3000000000,3000000000),
('senhor_da_nevasca','2026-12-25T21:00:00Z','2026-12-28T03:00:00Z','scheduled',3000000000,3000000000);

-- 4. Resgate de marcos: uma linha por jogador e marco, paga uma única vez.
CREATE TABLE IF NOT EXISTS christmas_milestone_claims (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  tier INTEGER NOT NULL,
  stars_at_claim INTEGER NOT NULL,
  paid_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(player_id, tier)
);
CREATE INDEX IF NOT EXISTS idx_christmas_claims_player ON christmas_milestone_claims(player_id);
