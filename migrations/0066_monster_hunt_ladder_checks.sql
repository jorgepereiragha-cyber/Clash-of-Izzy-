-- 0066: corrige as CHECKs da caça a monstros para a escada completa
-- (1, 3, 5, 8, 12, 18, 20, 22, 24, 26, 28, 30).
--
-- A migração 0059 estendeu os monstros até o nível 30, mas as CHECKs
-- criadas em 0049 (monster_hunt_progress.cleared_level) e 0050
-- (monster_hunt_marches.level) só aceitam (0/1, 3, 5, 8, 12, 18).
-- Consequência: nenhuma caçada Anciã acima do nível 18 pode ser
-- despachada nem assentada no D1 — o Ápice (nv 30) é inalcançável e o
-- teto de 3 Anciãos/dia nunca é exercido. Reproduzido em SQLite
-- :memory: com 0048+0049+0050+0059 aplicadas.
--
-- SQLite não permite ALTER de CHECK: as duas tabelas são reconstruídas
-- com os dados preservados (mesmo padrão das migrações 0004/0016).
-- Nenhum outro valor muda: energia, recompensas, dano e tetos seguem
-- os das migrações originais. Testar primeiro no D1 descartável da
-- prévia; homologar com duas contas (despachar e vencer um Ancião
-- nv 20, conferir crédito único e o teto de 3/dia).
ALTER TABLE monster_hunt_progress RENAME TO monster_hunt_progress_old;
CREATE TABLE monster_hunt_progress (
 kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE,
 energy INTEGER NOT NULL DEFAULT 120 CHECK(energy BETWEEN 0 AND 120),
 updated_at INTEGER NOT NULL CHECK(updated_at>0),
 cleared_level INTEGER NOT NULL DEFAULT 0 CHECK(cleared_level IN (0,1,3,5,8,12,18,20,22,24,26,28,30)),
 revision INTEGER NOT NULL DEFAULT 0 CHECK(revision>=0)
);
INSERT INTO monster_hunt_progress(kingdom_id,energy,updated_at,cleared_level,revision)
 SELECT kingdom_id,energy,updated_at,cleared_level,revision FROM monster_hunt_progress_old;
DROP TABLE monster_hunt_progress_old;
ALTER TABLE monster_hunt_marches RENAME TO monster_hunt_marches_old;
CREATE TABLE monster_hunt_marches (
  march_id INTEGER PRIMARY KEY REFERENCES marches(id) ON DELETE CASCADE,
  dispatch_key TEXT NOT NULL UNIQUE,
  monster_id INTEGER NOT NULL REFERENCES world_monsters(id),
  generation INTEGER NOT NULL CHECK (generation > 0),
  level INTEGER NOT NULL CHECK (level IN (1, 3, 5, 8, 12, 18, 20, 22, 24, 26, 28, 30)),
  damage INTEGER NOT NULL CHECK (damage > 0),
  energy_cost INTEGER NOT NULL CHECK (energy_cost > 0),
  outcome TEXT CHECK (outcome IN ('victory', 'wounded', 'unavailable')),
  damage_dealt INTEGER NOT NULL DEFAULT 0 CHECK (damage_dealt >= 0 AND damage_dealt <= damage)
);
INSERT INTO monster_hunt_marches(march_id,dispatch_key,monster_id,generation,level,damage,energy_cost,outcome,damage_dealt)
 SELECT march_id,dispatch_key,monster_id,generation,level,damage,energy_cost,outcome,damage_dealt FROM monster_hunt_marches_old;
DROP TABLE monster_hunt_marches_old;
