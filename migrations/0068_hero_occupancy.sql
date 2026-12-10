-- Trava de ocupação de heróis (P0 duplicação de USO). Aditiva: nenhum dado
-- existente muda; marches.hero_key nasce NULL e heroes.assigned_to não muda.
-- APLICAR ANTES de qualquer deploy do código que lê marches.hero_key
-- (hero-occupancy.js): sem esta migração, marchCapacityForKingdom falha com
-- "no such column: marches.hero_key". Esta migração ainda NÃO está no perfil
-- autorizado do Preview (64) nem no de produção (55) — a inclusão no perfil
-- é da frente de reconciliação D1 (#830), não desta PR.
-- 1. A marcha (e a caçada, que é uma marcha) registra o herói que usa.
--    O índice único parcial impede o mesmo herói em duas marchas 'marching'
--    do mesmo reino; marchas resolvidas/canceladas liberam o herói sozinhas.
ALTER TABLE marches ADD COLUMN hero_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_marches_hero_occupancy
  ON marches(kingdom_id, hero_key) WHERE status='marching' AND hero_key IS NOT NULL;
-- 2. Cargo 4X: um posto por reino. O UPDATE de assign4xHero já guardava o
--    posto com NOT EXISTS; o índice torna a exclusividade uma garantia do
--    banco. O rally não ganha índice sobre hero_id: as linhas de
--    rally_reinforcements permanecem após o encerramento e um índice único
--    bloquearia o reuso do herói para sempre; a trava do rally é a guarda
--    NOT EXISTS sobre rallies ativos (gathering/marching) no débito de tropa.
CREATE UNIQUE INDEX IF NOT EXISTS idx_heroes_cargo_slot_unique
  ON heroes(kingdom_id, assigned_to) WHERE assigned_to IN ('industry:mill','defense:tower');
