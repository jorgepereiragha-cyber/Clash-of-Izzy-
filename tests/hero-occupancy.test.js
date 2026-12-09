import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readdir, readFile } from "node:fs/promises";
import { handleRally } from "../rally.js";
import { marchCapacityForKingdom } from "../march-capacity.js";
import { huntCombatForKingdom } from "../monster-hunt-state.js";
import { getHeroCombatBonuses } from "../hero-catalog.js";
import { assign4xHero, unassign4xHero } from "../hero-assignments-4x.js";
import {
  bestAvailableHero,
  heroOccupancyForKingdom,
  heroForMarchSettlement,
  heroFreeGuardSql,
  heroFreeGuardBindings,
  isValidHeroKey,
} from "../hero-occupancy.js";

// Trava de ocupação de heróis (P0 duplicação de USO).
// O fake D1 segue o padrão de tests/rally-capacity.test.js: node:sqlite em
// memória + prepare/bind/first/all/execute/run + batch transacional. As
// tabelas incluem marches.hero_key e os índices parciais da migração 0068,
// como no D1 após a migração.
function fixture() {
  const sql = new DatabaseSync(":memory:");
  sql.exec(`
  CREATE TABLE players(id INTEGER PRIMARY KEY,player_id TEXT);
  CREATE TABLE kingdoms(id INTEGER PRIMARY KEY,player_id INTEGER,kingdom_name TEXT,castle_level INTEGER,map_x REAL,map_z REAL);
  CREATE TABLE kingdom_buildings(kingdom_id INTEGER,building_type TEXT,level INTEGER);
  CREATE TABLE research(kingdom_id INTEGER,research_key TEXT,level INTEGER);
  CREATE TABLE hero_inventory(kingdom_id INTEGER,hero_key TEXT,rarity TEXT,level INTEGER,experience INTEGER,stars INTEGER,skill_level INTEGER,fragments INTEGER,PRIMARY KEY(kingdom_id,hero_key));
  CREATE TABLE heroes(id INTEGER PRIMARY KEY,kingdom_id INTEGER,hero_key TEXT,hero_name TEXT,level INTEGER,experience INTEGER,rarity TEXT,assigned_to TEXT,UNIQUE(kingdom_id,hero_key));
  CREATE TABLE marches(id INTEGER PRIMARY KEY,kingdom_id INTEGER,target_territory_id INTEGER,march_type TEXT,units_json TEXT,hero_key TEXT,status TEXT,started_at TEXT,arrives_at TEXT,resolved_at TEXT);
  CREATE UNIQUE INDEX idx_marches_hero_occupancy ON marches(kingdom_id,hero_key) WHERE status='marching' AND hero_key IS NOT NULL;
  CREATE UNIQUE INDEX idx_heroes_cargo_slot_unique ON heroes(kingdom_id,assigned_to) WHERE assigned_to IN ('industry:mill','defense:tower');
  CREATE TABLE monster_hunt_marches(march_id INTEGER PRIMARY KEY,dispatch_key TEXT,monster_id INTEGER,generation INTEGER);
  CREATE TABLE rallies(id TEXT PRIMARY KEY,leader_kingdom_id INTEGER,alliance_id INTEGER,target_type TEXT,target_id TEXT,status TEXT,total_power INTEGER,departure_time INTEGER,arrival_time INTEGER,rally_duration INTEGER,created_at INTEGER);
  CREATE TABLE rally_reinforcements(id INTEGER PRIMARY KEY,rally_id TEXT,kingdom_id INTEGER,troop_data TEXT,hero_id INTEGER,power INTEGER,joined_at INTEGER,UNIQUE(rally_id,kingdom_id));
  CREATE TABLE resource_nodes(id TEXT PRIMARY KEY,node_type TEXT,map_x INTEGER,map_y INTEGER,level INTEGER,current_resources INTEGER,max_resources INTEGER,regen_rate INTEGER,occupied_by INTEGER,occupation_start INTEGER,garrison_json TEXT,reserved_by_rally TEXT,last_regen INTEGER,created_at INTEGER);
  CREATE TABLE alliance_members(kingdom_id INTEGER,alliance_id INTEGER);
  CREATE TABLE army_units(kingdom_id INTEGER,unit_type TEXT,tier INTEGER,quantity INTEGER,PRIMARY KEY(kingdom_id,unit_type,tier));
  CREATE TABLE kingdom_pets(kingdom_id INTEGER,pet_id TEXT,level INTEGER,is_active INTEGER);
  CREATE TABLE pet_catalog(id TEXT PRIMARY KEY,active INTEGER,base_skill_json TEXT);
  CREATE TABLE intermediate_resources(kingdom_id INTEGER);
  CREATE TABLE city_defenses(kingdom_id INTEGER,defense_type TEXT);
  CREATE TABLE dragons(kingdom_id INTEGER,dragon_key TEXT,level INTEGER,bond INTEGER);
  CREATE TABLE hero_summon_history(id INTEGER PRIMARY KEY,kingdom_id INTEGER,hero_key TEXT,rarity TEXT,result_type TEXT);
  INSERT INTO players VALUES(1,'leader'),(2,'ally');
  INSERT INTO kingdoms VALUES(10,1,'Leader',10,0,0),(20,2,'Ally',1,0,0);
  INSERT INTO kingdom_buildings VALUES(10,'embassy',1),(10,'academy',0),(10,'farm',1);
  INSERT INTO intermediate_resources VALUES(10);
  INSERT INTO alliance_members VALUES(10,1),(20,1);
  INSERT INTO army_units VALUES(10,'militia',1,100),(20,'militia',1,100);
  INSERT INTO resource_nodes(id,node_type,map_x,map_y,level,current_resources,max_resources,regen_rate,occupied_by,reserved_by_rally,last_regen) VALUES('node_001','mine',10,10,1,5000,5000,200,NULL,NULL,unixepoch()),('node_002','forest',20,20,1,8000,8000,300,NULL,NULL,unixepoch());
  INSERT INTO hero_inventory VALUES(10,'hero_gold','gold',10,0,1,1,0),(10,'hero_purple','purple',20,0,1,1,0),(10,'hero_blue','blue',5,0,1,1,0);
  INSERT INTO heroes(id,kingdom_id,hero_key,hero_name,level,rarity,assigned_to) VALUES(1,10,'hero_gold','Ouro',10,'legendary',NULL),(2,10,'hero_purple','Roxo',20,'legendary',NULL),(3,10,'hero_blue','Azul',5,'rare',NULL);
  `);
  const db = {
    prepare(q) {
      return {
        bind(...args) {
          return {
            async first() { return sql.prepare(q).get(...args) || null; },
            async all() { return { results: sql.prepare(q).all(...args) }; },
            execute() { return { meta: { changes: Number(sql.prepare(q).run(...args).changes) } }; },
            run() { return { meta: { changes: Number(sql.prepare(q).run(...args).changes) } }; },
          };
        },
      };
    },
    async batch(stmts) {
      sql.exec("BEGIN");
      try { const res = stmts.map(s => s.execute()); sql.exec("COMMIT"); return res; }
      catch (e) { sql.exec("ROLLBACK"); throw e; }
    },
  };
  const env = { DB: db };
  const rally = (player, path, body) => handleRally({ method: "POST" }, env, player, path, body);
  return { sql, db, env, rally };
}

test("migração 0068 aplica sobre o esquema 0002 e cria hero_key + índices parciais", async () => {
  const names = await readdir(new URL("../migrations/", import.meta.url));
  assert.ok(names.includes("0068_hero_occupancy.sql"), "migração 0068 ausente");
  assert.ok(!names.includes("0023_hero_occupancy.sql") && !names.includes("0056_hero_occupancy.sql") && !names.includes("0063_hero_occupancy.sql"),
    "não reutilizar números de migração inexistentes (0023/0056/0063)");
  const migration = await readFile(new URL("../migrations/0068_hero_occupancy.sql", import.meta.url), "utf8");
  assert.match(migration, /idx_marches_hero_occupancy/);
  assert.match(migration, /idx_heroes_cargo_slot_unique/);
  // Esquema 0002 (sem hero_key) + migração 0068, como no D1.
  const sql = new DatabaseSync(":memory:");
  try {
    sql.exec(`
      CREATE TABLE marches(id INTEGER PRIMARY KEY,kingdom_id INTEGER,target_territory_id INTEGER,march_type TEXT,units_json TEXT,status TEXT,started_at TEXT,arrives_at TEXT,resolved_at TEXT);
      CREATE TABLE heroes(id INTEGER PRIMARY KEY,kingdom_id INTEGER,hero_key TEXT,hero_name TEXT,level INTEGER,experience INTEGER,rarity TEXT,assigned_to TEXT,UNIQUE(kingdom_id,hero_key));
    `);
    sql.exec(migration);
    const columns = sql.prepare("PRAGMA table_info(marches)").all().map(row => row.name);
    assert.ok(columns.includes("hero_key"), "marches.hero_key não criado");
    const indexes = sql.prepare("PRAGMA index_list(marches)").all().map(row => row.name);
    assert.ok(indexes.includes("idx_marches_hero_occupancy"));
    const heroIndexes = sql.prepare("PRAGMA index_list(heroes)").all().map(row => row.name);
    assert.ok(heroIndexes.includes("idx_heroes_cargo_slot_unique"));
  } finally { sql.close(); }
});

test("índice parcial impede o mesmo herói em duas marchas ativas e libera ao resolver", async () => {
  const { sql } = fixture();
  try {
    sql.prepare("INSERT INTO marches(kingdom_id,march_type,units_json,hero_key,status,started_at,arrives_at) VALUES(10,'gather','{}','hero_gold','marching','2026-12-08T00:00:00.000Z','2026-12-08T01:00:00.000Z')").run();
    assert.throws(
      () => sql.prepare("INSERT INTO marches(kingdom_id,march_type,units_json,hero_key,status,started_at,arrives_at) VALUES(10,'attack','{}','hero_gold','marching','2026-12-08T00:00:00.000Z','2026-12-08T01:00:00.000Z')").run(),
      /UNIQUE constraint failed/,
      "2ª marcha com o mesmo herói deveria violar o índice parcial"
    );
    // Herói diferente na 2ª marcha é permitido; o mesmo herói, após a
    // resolução da 1ª, também volta a ser permitido.
    sql.prepare("INSERT INTO marches(kingdom_id,march_type,units_json,hero_key,status,started_at,arrives_at) VALUES(10,'attack','{}','hero_purple','marching','2026-12-08T00:00:00.000Z','2026-12-08T01:00:00.000Z')").run();
    sql.prepare("UPDATE marches SET status='completed' WHERE hero_key='hero_gold'").run();
    sql.prepare("INSERT INTO marches(kingdom_id,march_type,units_json,hero_key,status,started_at,arrives_at) VALUES(10,'scout','{}','hero_gold','marching','2026-12-08T00:00:00.000Z','2026-12-08T01:00:00.000Z')").run();
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM marches WHERE hero_key='hero_gold' AND status='marching'").get().n, 1);
  } finally { sql.close(); }
});

test("índice parcial de cargo impede dois heróis no mesmo posto 4X", async () => {
  const { sql } = fixture();
  try {
    sql.prepare("UPDATE heroes SET assigned_to='industry:mill' WHERE hero_key='hero_gold'").run();
    assert.throws(
      () => sql.prepare("UPDATE heroes SET assigned_to='industry:mill' WHERE hero_key='hero_purple'").run(),
      /UNIQUE constraint failed/,
      "2º herói no mesmo posto deveria violar o índice parcial"
    );
    sql.prepare("UPDATE heroes SET assigned_to='defense:tower' WHERE hero_key='hero_purple'").run();
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM heroes WHERE assigned_to='industry:mill'").get().n, 1);
  } finally { sql.close(); }
});

test("bestAvailableHero exclui herói em marcha, em rally e em cargo, e libera ao resolver", async () => {
  const { sql, db } = fixture();
  try {
    assert.equal((await bestAvailableHero(db, 10)).hero_key, "hero_gold");
    sql.prepare("INSERT INTO marches(kingdom_id,march_type,units_json,hero_key,status,started_at,arrives_at) VALUES(10,'gather','{}','hero_gold','marching','2026-12-08T00:00:00.000Z','2026-12-08T01:00:00.000Z')").run();
    assert.equal((await bestAvailableHero(db, 10)).hero_key, "hero_purple");
    sql.prepare("UPDATE heroes SET assigned_to='industry:mill' WHERE hero_key='hero_purple'").run();
    assert.equal((await bestAvailableHero(db, 10)).hero_key, "hero_blue");
    const now = Math.floor(Date.now() / 1000);
    sql.prepare("INSERT INTO rallies(id,leader_kingdom_id,alliance_id,target_id,status,total_power,departure_time,arrival_time,rally_duration,created_at) VALUES('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',10,1,'node_001','gathering',0,?,?,300,?)").run(now + 300, now + 600, now);
    sql.prepare("INSERT INTO rally_reinforcements(rally_id,kingdom_id,troop_data,hero_id,power) VALUES('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',10,'{\"militia\":10}',3,20)").run();
    assert.equal(await bestAvailableHero(db, 10), null);
    // Resolver a marcha libera o herói de ouro; encerrar o rally libera o azul.
    sql.prepare("UPDATE marches SET status='completed' WHERE hero_key='hero_gold'").run();
    assert.equal((await bestAvailableHero(db, 10)).hero_key, "hero_gold");
    sql.prepare("UPDATE rallies SET status='completed' WHERE id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'").run();
    assert.equal((await bestAvailableHero(db, 10)).hero_key, "hero_gold");
    const occupied = await heroOccupancyForKingdom(db, 10);
    assert.deepEqual(occupied, { hero_purple: { occupiedBy: "cargo", occupiedRef: "industry:mill" } });
  } finally { sql.close(); }
});

test("heroOccupancyForKingdom distingue marcha, caçada, rally e cargo", async () => {
  const { sql, db } = fixture();
  try {
    const now = Math.floor(Date.now() / 1000);
    sql.prepare("INSERT INTO marches(id,kingdom_id,march_type,units_json,hero_key,status,started_at,arrives_at) VALUES(1,10,'attack','{}','hero_gold','marching','2026-12-08T00:00:00.000Z','2026-12-08T01:00:00.000Z')").run();
    sql.prepare("INSERT INTO monster_hunt_marches VALUES(1,'10:request-1',7,1)").run();
    sql.prepare("INSERT INTO rallies(id,leader_kingdom_id,alliance_id,target_id,status,total_power,departure_time,arrival_time,rally_duration,created_at) VALUES('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',10,1,'node_001','gathering',0,?,?,300,?)").run(now + 300, now + 600, now);
    sql.prepare("INSERT INTO rally_reinforcements(rally_id,kingdom_id,troop_data,hero_id,power) VALUES('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',10,'{\"militia\":10}',2,20)").run();
    sql.prepare("UPDATE heroes SET assigned_to='defense:tower' WHERE hero_key='hero_blue'").run();
    const occupied = await heroOccupancyForKingdom(db, 10);
    assert.equal(occupied.hero_gold.occupiedBy, "hunt");
    assert.equal(occupied.hero_purple.occupiedBy, "rally");
    assert.equal(occupied.hero_blue.occupiedBy, "cargo");
  } finally { sql.close(); }
});

test("marcha sem o herói ocupado: capacidade perde o bônus dele e o recupera ao resolver", async () => {
  const { sql, db } = fixture();
  try {
    const withHero = await marchCapacityForKingdom(db, 10);
    assert.equal(withHero.heroName, "Ouro");
    assert.equal(withHero.heroBonusPercent, 16.5);
    sql.prepare("INSERT INTO marches(kingdom_id,march_type,units_json,hero_key,status,started_at,arrives_at) VALUES(10,'gather','{}','hero_gold','marching','2026-12-08T00:00:00.000Z','2026-12-08T01:00:00.000Z')").run();
    const withoutHero = await marchCapacityForKingdom(db, 10);
    assert.equal(withoutHero.heroName, "Roxo");
    assert.equal(withoutHero.heroBonusPercent, 12);
    sql.prepare("UPDATE marches SET status='completed' WHERE hero_key='hero_gold'").run();
    const freed = await marchCapacityForKingdom(db, 10);
    assert.equal(freed.heroName, "Ouro");
  } finally { sql.close(); }
});

test("caçada usa o herói livre: bônus do melhor herói ocupado não se repete", async () => {
  const { sql, db } = fixture();
  try {
    // Heróis reais do catálogo (anu=gold, gilgamesh=purple) para o bônus
    // de combate ser diferente de zero dos dois lados da comparação.
    sql.exec("DELETE FROM hero_inventory WHERE kingdom_id=10; DELETE FROM heroes WHERE kingdom_id=10;");
    sql.prepare("INSERT INTO hero_inventory VALUES(10,'anu','gold',10,0,1,1,0),(10,'gilgamesh','purple',20,0,1,1,0)").run();
    sql.prepare("INSERT INTO heroes(id,kingdom_id,hero_key,hero_name,level,rarity,assigned_to) VALUES(11,10,'anu','Anu',10,'legendary',NULL),(12,10,'gilgamesh','Gilgamesh',20,'legendary',NULL)").run();
    const first = await huntCombatForKingdom(db, 10);
    assert.equal(first.heroKey, "anu");
    assert.deepEqual(first.hero, getHeroCombatBonuses({ hero_key: "anu", level: 10, stars: 1, rarity: "gold" }));
    assert.ok(first.hero.attackPercent > 0, "bônus do herói de ouro deveria ser positivo");
    sql.prepare("INSERT INTO marches(kingdom_id,march_type,units_json,hero_key,status,started_at,arrives_at) VALUES(10,'gather','{}','anu','marching','2026-12-08T00:00:00.000Z','2026-12-08T01:00:00.000Z')").run();
    const second = await huntCombatForKingdom(db, 10);
    assert.equal(second.heroKey, "gilgamesh");
    assert.deepEqual(second.hero, getHeroCombatBonuses({ hero_key: "gilgamesh", level: 20, stars: 1, rarity: "purple" }));
  } finally { sql.close(); }
});

test("guarda de débito bloqueia o herói ocupado sem debitar tropas", async () => {
  const { sql, db } = fixture();
  try {
    const debit = (heroKey) => db.prepare(
      "UPDATE army_units SET quantity=quantity-1 WHERE kingdom_id=? AND unit_type='militia' AND " + heroFreeGuardSql()
    ).bind(10, ...heroFreeGuardBindings(10, heroKey)).run();
    assert.equal((await debit("hero_gold")).meta.changes, 1);
    assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=10 AND unit_type='militia'").get().quantity, 99);
    sql.prepare("INSERT INTO marches(kingdom_id,march_type,units_json,hero_key,status,started_at,arrives_at) VALUES(10,'gather','{}','hero_gold','marching','2026-12-08T00:00:00.000Z','2026-12-08T01:00:00.000Z')").run();
    assert.equal((await debit("hero_gold")).meta.changes, 0);
    assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=10 AND unit_type='militia'").get().quantity, 99);
    assert.equal((await debit("hero_purple")).meta.changes, 1);
  } finally { sql.close(); }
});

test("liquidação da marcha usa o herói do despacho, não o melhor atual", async () => {
  const { sql, db } = fixture();
  try {
    const dispatched = await heroForMarchSettlement(db, 10, "hero_blue");
    assert.equal(dispatched.hero_key, "hero_blue");
    const legacy = await heroForMarchSettlement(db, 10, null);
    assert.equal(legacy.hero_key, "hero_gold");
  } finally { sql.close(); }
});

test("rally: mesmo herói em dois rallies é recusado e tropa não é debitada", async () => {
  const { sql, rally } = fixture();
  try {
    const created = await rally("leader", "create", { target_id: "node_001", troops: { militia: 10 }, hero_key: "hero_gold" });
    assert.equal(created.status, 201);
    assert.equal(sql.prepare("SELECT hero_id FROM rally_reinforcements WHERE kingdom_id=10").get().hero_id, 1);
    assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=10 AND unit_type='militia'").get().quantity, 90);
    const second = await rally("leader", "create", { target_id: "node_002", troops: { militia: 10 }, hero_key: "hero_gold" });
    assert.equal(second.status, 409);
    assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=10 AND unit_type='militia'").get().quantity, 90);
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM rallies").get().n, 1);
    // Outro herói livre pode criar o segundo rally; sem herói, também pode.
    const otherHero = await rally("leader", "create", { target_id: "node_002", troops: { militia: 10 }, hero_key: "hero_purple" });
    assert.equal(otherHero.status, 201);
  } finally { sql.close(); }
});

test("rally: herói em cargo não entra em rally; sem herói o comportamento é o de antes", async () => {
  const { sql, rally } = fixture();
  try {
    sql.prepare("UPDATE heroes SET assigned_to='industry:mill' WHERE hero_key='hero_gold'").run();
    const blocked = await rally("leader", "create", { target_id: "node_001", troops: { militia: 10 }, hero_key: "hero_gold" });
    assert.equal(blocked.status, 409);
    const noHero = await rally("leader", "create", { target_id: "node_001", troops: { militia: 10 } });
    assert.equal(noHero.status, 201);
    assert.equal(sql.prepare("SELECT hero_id FROM rally_reinforcements WHERE kingdom_id=10").get().hero_id, null);
    const unknown = await rally("leader", "join", { rally_id: sql.prepare("SELECT id FROM rallies").get().id, troops: { militia: 10 }, hero_key: "hero_inexistente" });
    assert.equal(unknown.status, 404);
  } finally { sql.close(); }
});

test("cargo 4X recusa herói em marcha e aceita herói livre; posto continua exclusivo", async () => {
  const { sql, env } = fixture();
  try {
    sql.prepare("INSERT INTO marches(kingdom_id,march_type,units_json,hero_key,status,started_at,arrives_at) VALUES(10,'gather','{}','hero_gold','marching','2026-12-08T00:00:00.000Z','2026-12-08T01:00:00.000Z')").run();
    assert.equal((await assign4xHero(env, 10, "hero_gold", "industry:mill", "suporte")).ok, false);
    const assigned = await assign4xHero(env, 10, "hero_purple", "industry:mill", "suporte");
    assert.equal(assigned.ok, true);
    assert.equal((await assign4xHero(env, 10, "hero_blue", "industry:mill", "suporte")).ok, false);
    assert.equal((await unassign4xHero(env, 10, "hero_purple")).ok, true);
    assert.equal((await assign4xHero(env, 10, "hero_blue", "industry:mill", "suporte")).ok, true);
  } finally { sql.close(); }
});

test("invocação duplicada vira fragmentos sem 2ª linha (mesmo SQL do worker hero_summon)", async () => {
  const { sql } = fixture();
  try {
    // Espelha os dois INSERTs do type hero_summon em worker.js (guarda
    // substituída por 1=1 no teste; o ON CONFLICT é o comportamento sob teste).
    const summon = (heroKey, rarity, fragments) => {
      sql.prepare("INSERT INTO hero_inventory(kingdom_id,hero_key,rarity,level,experience,stars,skill_level,fragments) SELECT ?,?,?,1,0,1,1,0 WHERE 1=1 ON CONFLICT(kingdom_id,hero_key) DO UPDATE SET fragments=hero_inventory.fragments+?").run(10, heroKey, rarity, fragments);
      sql.prepare("INSERT INTO heroes(kingdom_id,hero_key,hero_name,level,experience,rarity) SELECT ?,?,?,1,0,? WHERE 1=1 ON CONFLICT(kingdom_id,hero_key) DO UPDATE SET rarity=excluded.rarity,hero_name=CASE WHEN heroes.hero_name IS NULL OR heroes.hero_name='' THEN excluded.hero_name ELSE heroes.hero_name END").run(10, heroKey, "Herói Novo", "legendary");
      sql.prepare("INSERT INTO hero_summon_history(kingdom_id,hero_key,rarity,result_type) VALUES(?,?,?,?)").run(10, heroKey, rarity, "duplicate");
    };
    // Aquisição inicial não concede fragmentos; apenas duplicatas posteriores.
    summon("hero_novo", "gold", 40);
    assert.equal(sql.prepare("SELECT fragments FROM hero_inventory WHERE kingdom_id=10 AND hero_key='hero_novo'").get().fragments, 0);
    summon("hero_novo", "gold", 40);
    assert.equal(sql.prepare("SELECT fragments FROM hero_inventory WHERE kingdom_id=10 AND hero_key='hero_novo'").get().fragments, 40);
    summon("hero_novo", "gold", 40);
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM hero_inventory WHERE kingdom_id=10 AND hero_key='hero_novo'").get().n, 1);
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM heroes WHERE kingdom_id=10 AND hero_key='hero_novo'").get().n, 1);
    assert.equal(sql.prepare("SELECT fragments FROM hero_inventory WHERE kingdom_id=10 AND hero_key='hero_novo'").get().fragments, 80);
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM hero_summon_history WHERE hero_key='hero_novo'").get().n, 3);
  } finally { sql.close(); }
});

test("chaves de herói inválidas são recusadas", () => {
  assert.equal(isValidHeroKey("hero_gold"), true);
  assert.equal(isValidHeroKey("Hero_Gold"), false);
  assert.equal(isValidHeroKey("hero gold"), false);
  assert.equal(isValidHeroKey(""), false);
  assert.equal(isValidHeroKey(null), false);
  assert.equal(isValidHeroKey("x".repeat(101)), false);
});
