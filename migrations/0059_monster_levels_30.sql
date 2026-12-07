-- Migração 0059 — monstros até o nível 30: formas Anciãs + teto diário + materiais.
-- Base: migration 0048 (6 spawns por região, níveis 1/3/5/8/12/18).
-- Adiciona 1 forma Anciã por tipo (níveis 20/22/24/26/28/30), nas 3 regiões.
-- Coordenadas dentro dos limites do mapa (|x| <= 50, |z| <= 45).
-- Tabelas novas: monster_hunt_daily (teto de 3 abates Anciãos/dia) e
-- kingdom_monster_materials (Essência de Monstro + fragmentos genéricos de herói).

CREATE TABLE IF NOT EXISTS monster_hunt_daily (
  kingdom_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  elder_kills INTEGER NOT NULL DEFAULT 0 CHECK (elder_kills >= 0),
  PRIMARY KEY (kingdom_id, day)
);

CREATE TABLE IF NOT EXISTS kingdom_monster_materials (
  kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE,
  essence INTEGER NOT NULL DEFAULT 0 CHECK (essence >= 0),
  hero_fragments INTEGER NOT NULL DEFAULT 0 CHECK (hero_fragments >= 0)
);

-- Região 1 — formas Anciãs
INSERT OR IGNORE INTO world_monsters(map_region,spawn_key,monster_key,name,level,x,z,max_hp,hp) VALUES(1,'wolf_elder_north','ash_wolf','Lobo Ancião das Cinzas',20,-30,-20,30000,30000);
INSERT OR IGNORE INTO world_monsters(map_region,spawn_key,monster_key,name,level,x,z,max_hp,hp) VALUES(1,'boar_elder_east','iron_boar','Javali Ancião de Ferro',22,30,18,49000,49000);
INSERT OR IGNORE INTO world_monsters(map_region,spawn_key,monster_key,name,level,x,z,max_hp,hp) VALUES(1,'bear_elder_west','frost_bear','Urso Ancião da Geada',24,-8,-38,81000,81000);
INSERT OR IGNORE INTO world_monsters(map_region,spawn_key,monster_key,name,level,x,z,max_hp,hp) VALUES(1,'wyrm_elder_south','marsh_wyrm','Serpe Anciã do Pântano',26,40,-22,134000,134000);
INSERT OR IGNORE INTO world_monsters(map_region,spawn_key,monster_key,name,level,x,z,max_hp,hp) VALUES(1,'golem_elder_north','stone_golem','Guardião Ancião de Pedra',28,-38,28,221000,221000);
INSERT OR IGNORE INTO world_monsters(map_region,spawn_key,monster_key,name,level,x,z,max_hp,hp) VALUES(1,'drake_elder_east','ember_drake','Draco Ancião das Brasas',30,12,40,360000,360000);
-- Região 2 — formas Anciãs
INSERT OR IGNORE INTO world_monsters(map_region,spawn_key,monster_key,name,level,x,z,max_hp,hp) VALUES(2,'wolf_elder_north','ash_wolf','Lobo Ancião das Cinzas',20,-30,-20,30000,30000);
INSERT OR IGNORE INTO world_monsters(map_region,spawn_key,monster_key,name,level,x,z,max_hp,hp) VALUES(2,'boar_elder_east','iron_boar','Javali Ancião de Ferro',22,30,18,49000,49000);
INSERT OR IGNORE INTO world_monsters(map_region,spawn_key,monster_key,name,level,x,z,max_hp,hp) VALUES(2,'bear_elder_west','frost_bear','Urso Ancião da Geada',24,-8,-38,81000,81000);
INSERT OR IGNORE INTO world_monsters(map_region,spawn_key,monster_key,name,level,x,z,max_hp,hp) VALUES(2,'wyrm_elder_south','marsh_wyrm','Serpe Anciã do Pântano',26,40,-22,134000,134000);
INSERT OR IGNORE INTO world_monsters(map_region,spawn_key,monster_key,name,level,x,z,max_hp,hp) VALUES(2,'golem_elder_north','stone_golem','Guardião Ancião de Pedra',28,-38,28,221000,221000);
INSERT OR IGNORE INTO world_monsters(map_region,spawn_key,monster_key,name,level,x,z,max_hp,hp) VALUES(2,'drake_elder_east','ember_drake','Draco Ancião das Brasas',30,12,40,360000,360000);
-- Região 3 — formas Anciãs
INSERT OR IGNORE INTO world_monsters(map_region,spawn_key,monster_key,name,level,x,z,max_hp,hp) VALUES(3,'wolf_elder_north','ash_wolf','Lobo Ancião das Cinzas',20,-30,-20,30000,30000);
INSERT OR IGNORE INTO world_monsters(map_region,spawn_key,monster_key,name,level,x,z,max_hp,hp) VALUES(3,'boar_elder_east','iron_boar','Javali Ancião de Ferro',22,30,18,49000,49000);
INSERT OR IGNORE INTO world_monsters(map_region,spawn_key,monster_key,name,level,x,z,max_hp,hp) VALUES(3,'bear_elder_west','frost_bear','Urso Ancião da Geada',24,-8,-38,81000,81000);
INSERT OR IGNORE INTO world_monsters(map_region,spawn_key,monster_key,name,level,x,z,max_hp,hp) VALUES(3,'wyrm_elder_south','marsh_wyrm','Serpe Anciã do Pântano',26,40,-22,134000,134000);
INSERT OR IGNORE INTO world_monsters(map_region,spawn_key,monster_key,name,level,x,z,max_hp,hp) VALUES(3,'golem_elder_north','stone_golem','Guardião Ancião de Pedra',28,-38,28,221000,221000);
INSERT OR IGNORE INTO world_monsters(map_region,spawn_key,monster_key,name,level,x,z,max_hp,hp) VALUES(3,'drake_elder_east','ember_drake','Draco Ancião das Brasas',30,12,40,360000,360000);
