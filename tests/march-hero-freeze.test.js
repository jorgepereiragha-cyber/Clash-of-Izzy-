import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readdir, readFile } from "node:fs/promises";
import { getHeroCombatBonuses } from "../hero-catalog.js";
import { canonicalHistory } from "../scripts/check-d1-preview-readonly.mjs";
import {
  bestAvailableHero,
  heroForMarchSettlement,
  heroFromMarchSnapshot,
  heroGearFromSnapshot,
  heroOccupancyForKingdom,
  heroSnapshotForDispatch,
} from "../hero-occupancy.js";

// Congelar herói no despacho da marcha (PASSO 5, P0).
// O fake D1 segue o padrão de tests/hero-occupancy.test.js: node:sqlite em
// memória + prepare/bind/first/all/execute/run + batch transacional. A tabela
// marches inclui hero_snapshot_json, como no D1 após a migração 0070.
// Heróis reais do catálogo (anu=gold, gilgamesh=purple) para o bônus de
// combate ser diferente de zero e sensível ao nível.
function fixture() {
  const sql = new DatabaseSync(":memory:");
  sql.exec(`
  CREATE TABLE players(id INTEGER PRIMARY KEY,player_id TEXT);
  CREATE TABLE kingdoms(id INTEGER PRIMARY KEY,player_id INTEGER,kingdom_name TEXT,castle_level INTEGER,map_x REAL,map_z REAL);
  CREATE TABLE hero_inventory(kingdom_id INTEGER,hero_key TEXT,rarity TEXT,level INTEGER,experience INTEGER,stars INTEGER,skill_level INTEGER,fragments INTEGER,PRIMARY KEY(kingdom_id,hero_key));
  CREATE TABLE heroes(id INTEGER PRIMARY KEY,kingdom_id INTEGER,hero_key TEXT,hero_name TEXT,level INTEGER,experience INTEGER,rarity TEXT,assigned_to TEXT,UNIQUE(kingdom_id,hero_key));
  CREATE TABLE marches(id INTEGER PRIMARY KEY,kingdom_id INTEGER,target_territory_id INTEGER,march_type TEXT,units_json TEXT,hero_key TEXT,hero_snapshot_json TEXT,status TEXT,started_at TEXT,arrives_at TEXT,resolved_at TEXT);
  CREATE UNIQUE INDEX idx_marches_hero_occupancy ON marches(kingdom_id,hero_key) WHERE status='marching' AND hero_key IS NOT NULL;
  CREATE UNIQUE INDEX idx_heroes_cargo_slot_unique ON heroes(kingdom_id,assigned_to) WHERE assigned_to IN ('industry:mill','defense:tower');
  CREATE TABLE monster_hunt_marches(march_id INTEGER PRIMARY KEY,dispatch_key TEXT,monster_id INTEGER,generation INTEGER);
  CREATE TABLE rallies(id TEXT PRIMARY KEY,leader_kingdom_id INTEGER,alliance_id INTEGER,target_type TEXT,target_id TEXT,status TEXT,total_power INTEGER,departure_time INTEGER,arrival_time INTEGER,rally_duration INTEGER,created_at INTEGER);
  CREATE TABLE rally_reinforcements(id INTEGER PRIMARY KEY,rally_id TEXT,kingdom_id INTEGER,troop_data TEXT,hero_id INTEGER,power INTEGER,joined_at INTEGER,UNIQUE(rally_id,kingdom_id));
  CREATE TABLE army_units(kingdom_id INTEGER,unit_type TEXT,tier INTEGER,quantity INTEGER,PRIMARY KEY(kingdom_id,unit_type,tier));
  INSERT INTO players VALUES(1,'leader');
  INSERT INTO kingdoms VALUES(10,1,'Leader',10,0,0);
  INSERT INTO army_units VALUES(10,'militia',1,100);
  INSERT INTO hero_inventory VALUES(10,'anu','gold',10,0,1,1,0),(10,'gilgamesh','purple',20,0,1,1,0);
  INSERT INTO heroes(id,kingdom_id,hero_key,hero_name,level,rarity,assigned_to) VALUES(11,10,'anu','Anu',10,'legendary',NULL),(12,10,'gilgamesh','Gilgamesh',20,'legendary',NULL);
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
  return { sql, db };
}

test("migração 0070 aplica sobre o esquema 0002 e cria hero_snapshot_json", async () => {
  const names = await readdir(new URL("../migrations/", import.meta.url));
  assert.ok(names.includes("0070_march_hero_snapshot.sql"), "migração 0070 ausente");
  assert.ok(!names.includes("0069_march_hero_snapshot.sql"),
    "0070 não pode reutilizar o número 0069, ocupado pela PR #858");
  const migration = await readFile(new URL("../migrations/0070_march_hero_snapshot.sql", import.meta.url), "utf8");
  assert.match(migration, /ALTER TABLE marches ADD COLUMN hero_snapshot_json TEXT/);
  // Esquema 0002 (sem hero_key) + migração 0070, como no D1.
  const sql = new DatabaseSync(":memory:");
  try {
    sql.exec(`
      CREATE TABLE marches(id INTEGER PRIMARY KEY,kingdom_id INTEGER,target_territory_id INTEGER,march_type TEXT,units_json TEXT,status TEXT,started_at TEXT,arrives_at TEXT,resolved_at TEXT);
    `);
    sql.exec(migration);
    const columns = sql.prepare("PRAGMA table_info(marches)").all().map(row => row.name);
    assert.ok(columns.includes("hero_snapshot_json"), "marches.hero_snapshot_json não criado");
  } finally { sql.close(); }
});

test("snapshot do despacho congela nível/estrelas/raridade; inválido é rejeitado", () => {
  const noHero = JSON.stringify({ hero_key: null });
  assert.equal(heroSnapshotForDispatch(null), noHero);
  assert.equal(heroSnapshotForDispatch({}), noHero);
  assert.equal(heroSnapshotForDispatch({ hero_key: "Hero_Maiusculo", level: 10, stars: 1, rarity: "gold" }), noHero);
  const snapshot = heroSnapshotForDispatch({ id: 11, hero_key: "anu", level: 10, stars: 1, rarity: "gold" });
  assert.equal(snapshot, JSON.stringify({ hero_key: "anu", level: 10, stars: 1, rarity: "gold", id: 11 }));
  assert.deepEqual(heroFromMarchSnapshot(snapshot, "anu"),
    { hero_key: "anu", level: 10, stars: 1, rarity: "gold", name: "anu", id: 11 });
  // Sem id na linha, o snapshot nasce sem id.
  assert.equal(heroSnapshotForDispatch({ hero_key: "anu", level: 10, stars: 1, rarity: "gold" }),
    JSON.stringify({ hero_key: "anu", level: 10, stars: 1, rarity: "gold" }));
  assert.equal(heroFromMarchSnapshot(null, "anu"), null);
  assert.equal(heroFromMarchSnapshot("", "anu"), null);
  assert.equal(heroFromMarchSnapshot("{json inválido", "anu"), null);
  assert.equal(heroFromMarchSnapshot(JSON.stringify({ hero_key: "anu", level: 0, stars: 1, rarity: "gold" }), "anu"), null);
  assert.equal(heroFromMarchSnapshot(JSON.stringify({ hero_key: "anu", level: 10, stars: 0, rarity: "gold" }), "anu"), null);
  assert.equal(heroFromMarchSnapshot(JSON.stringify({ hero_key: "gilgamesh", level: 20, stars: 1, rarity: "purple" }), "anu"), null,
    "snapshot de outro herói não vale para esta marcha");
  assert.equal(heroFromMarchSnapshot(JSON.stringify(["anu"]), "anu"), null);
});

test("level-up no meio da marcha não muda o herói da liquidação; sem snapshot, vale o nível atual", async () => {
  const { sql, db } = fixture();
  try {
    // Despacho com anu nível 10: o snapshot congela o nível 10.
    const dispatched = await bestAvailableHero(db, 10);
    assert.equal(dispatched.hero_key, "anu");
    assert.equal(dispatched.level, 10);
    const snapshot = heroSnapshotForDispatch(dispatched);
    // Level-up no meio da marcha: anu vai para o nível 20 (e o bônus muda).
    sql.prepare("UPDATE hero_inventory SET level=20 WHERE kingdom_id=10 AND hero_key='anu'").run();
    sql.prepare("UPDATE heroes SET level=20 WHERE kingdom_id=10 AND hero_key='anu'").run();
    assert.equal((await bestAvailableHero(db, 10)).level, 20);
    assert.notDeepEqual(
      getHeroCombatBonuses({ hero_key: "anu", level: 10, stars: 1, rarity: "gold" }),
      getHeroCombatBonuses({ hero_key: "anu", level: 20, stars: 1, rarity: "gold" }),
      "o bônus do nível 20 precisa diferir do nível 10, senão o teste não prova o congelamento");
    // Com snapshot, a liquidação usa o herói congelado (nível 10).
    const frozen = await heroForMarchSettlement(db, 10, "anu", snapshot);
    assert.equal(frozen.hero_key, "anu");
    assert.equal(frozen.level, 10);
    assert.deepEqual(getHeroCombatBonuses(frozen),
      getHeroCombatBonuses({ hero_key: "anu", level: 10, stars: 1, rarity: "gold" }));
    // Sem snapshot (marcha legada), a liquidação lê o herói atual (nível 20).
    const legacy = await heroForMarchSettlement(db, 10, "anu", null);
    assert.equal(legacy.hero_key, "anu");
    assert.equal(legacy.level, 20);
    // O snapshot não relê o banco: mesmo sem a linha do herói, ele vale.
    sql.prepare("DELETE FROM hero_inventory WHERE kingdom_id=10 AND hero_key='anu'").run();
    sql.prepare("DELETE FROM heroes WHERE kingdom_id=10 AND hero_key='anu'").run();
    const frozenOrphan = await heroForMarchSettlement(db, 10, "anu", snapshot);
    assert.equal(frozenOrphan.hero_key, "anu");
    assert.equal(frozenOrphan.level, 10);
  } finally { sql.close(); }
});

test("snapshot congela equipamentos do despacho; troca depois não muda o bônus", () => {
  const hero = {id: 11, hero_key: "anu", level: 10, stars: 1, rarity: "gold"};
  const equipment = [{item_key: "mjolnir_fragment", level: 5, is_locked: 0, enhancement: 2}];
  const research = [{research_key: "gear_forging", level: 4}];
  const snapshot = heroSnapshotForDispatch(hero, equipment, research);
  assert.deepEqual(JSON.parse(snapshot).equipment, equipment);
  assert.deepEqual(JSON.parse(snapshot).gear_research, research);
  assert.deepEqual(heroGearFromSnapshot(snapshot), {equipment, gearResearch: research});
  // Ausência de linhas é congelada como conjunto vazio, não leitura viva.
  assert.equal(heroSnapshotForDispatch(hero),
    JSON.stringify({hero_key: "anu", level: 10, stars: 1, rarity: "gold", id: 11}));
  assert.deepEqual(heroGearFromSnapshot(heroSnapshotForDispatch(hero)), {equipment: [], gearResearch: []});
  assert.equal(heroGearFromSnapshot(null), null);
  assert.deepEqual(heroGearFromSnapshot("{json inválido"), {equipment: [], gearResearch: []});
  assert.deepEqual(heroGearFromSnapshot(JSON.stringify({hero_key: null})), {equipment: [], gearResearch: []});
  // Linhas inválidas não entram no snapshot.
  const dirty = heroSnapshotForDispatch(hero,
    [{item_key: "", level: 5, is_locked: 0, enhancement: 2}, {item_key: "mjolnir_fragment", level: 0, is_locked: 1, enhancement: 99}],
    [{research_key: "military", level: 3}]);
  assert.deepEqual(JSON.parse(dirty).equipment,
    [{item_key: "mjolnir_fragment", level: 1, is_locked: 1, enhancement: 10}]);
  assert.equal(JSON.parse(dirty).gear_research, undefined);
});

test("equipamento vazio e pesquisa do reino permanecem congelados até a próxima marcha", () => {
  const hero = {id: 11, hero_key: "anu", level: 10, stars: 1, rarity: "gold"};
  const research = [{research_key: "gear_forging", level: 2}];
  const snapshot = heroSnapshotForDispatch(hero, [], research);
  const noHero = heroSnapshotForDispatch(null, [], research);
  const blank = heroSnapshotForDispatch(hero, [], []);
  const newGear = [{item_key: "mjolnir_fragment", level: 5, is_locked: 0, enhancement: 2}];
  const newResearch = [{research_key: "gear_forging", level: 5}];
  // Mesma decisão usada pelo Worker: apenas null permite consulta atual.
  const settlement = json => heroGearFromSnapshot(json) ?? {equipment: newGear, gearResearch: newResearch};
  assert.deepEqual(settlement(snapshot), {equipment: [], gearResearch: research});
  assert.deepEqual(settlement(noHero), {equipment: [], gearResearch: research});
  assert.deepEqual(settlement(blank), {equipment: [], gearResearch: []});
  assert.deepEqual(settlement(null), {equipment: newGear, gearResearch: newResearch});
  assert.deepEqual(settlement(heroSnapshotForDispatch(hero, newGear, newResearch)), {equipment: newGear, gearResearch: newResearch});
  assert.deepEqual(settlement(JSON.stringify({hero_key: null, equipment: newGear})), {equipment: [], gearResearch: []});
});

test("marcha nova despachada sem herói não ganha bônus quando um herói fica livre", async () => {
  const { sql, db } = fixture();
  try {
    sql.exec("UPDATE heroes SET assigned_to='defense:tower' WHERE hero_key='anu'; UPDATE heroes SET assigned_to='industry:mill' WHERE hero_key='gilgamesh'");
    const dispatched = await bestAvailableHero(db, 10);
    assert.equal(dispatched, null);
    const snapshot = heroSnapshotForDispatch(dispatched);
    sql.prepare("INSERT INTO marches(kingdom_id, march_type, hero_key, hero_snapshot_json) VALUES(10, 'attack', NULL, ?)").run(snapshot);
    sql.exec("UPDATE heroes SET assigned_to=NULL WHERE hero_key='anu'");
    assert.equal((await bestAvailableHero(db, 10)).hero_key, "anu");
    const march = sql.prepare("SELECT hero_key, hero_snapshot_json FROM marches").get();
    assert.equal(await heroForMarchSettlement(db, 10, march.hero_key, march.hero_snapshot_json), null);
    assert.equal(await heroForMarchSettlement(db, 10, null, "{inválido"), null);
    assert.equal((await heroForMarchSettlement(db, 10, null, null)).hero_key, "anu");
  } finally { sql.close(); }
});

test("herói livre após o retorno da marcha com snapshot", async () => {
  const { sql, db } = fixture();
  try {
    const dispatched = await bestAvailableHero(db, 10);
    const snapshot = heroSnapshotForDispatch(dispatched);
    sql.prepare("INSERT INTO marches(kingdom_id,march_type,units_json,hero_key,hero_snapshot_json,status,started_at,arrives_at) VALUES(10,'attack','{}','anu',?,'marching','2026-12-09T00:00:00.000Z','2026-12-09T01:00:00.000Z')").run(snapshot);
    // Marcha em voo: anu ocupado; o melhor livre passa a ser gilgamesh.
    assert.equal((await bestAvailableHero(db, 10)).hero_key, "gilgamesh");
    assert.deepEqual(await heroOccupancyForKingdom(db, 10),
      { anu: { occupiedBy: "march", occupiedRef: "1" } });
    // Retorno (resolução): anu volta a ser o melhor livre, com o nível atual.
    sql.prepare("UPDATE marches SET status='completed',resolved_at='2026-12-09T01:00:00.000Z' WHERE id=1").run();
    assert.equal((await bestAvailableHero(db, 10)).hero_key, "anu");
    assert.deepEqual(await heroOccupancyForKingdom(db, 10), {});
  } finally { sql.close(); }
});

test("worker.js: despacho grava o snapshot e a liquidação o usa", async () => {
  const worker = await readFile(new URL("../worker.js", import.meta.url), "utf8");
  assert.ok(worker.includes("heroSnapshotForDispatch} from \"./hero-occupancy.js\""),
    "worker.js deve importar heroSnapshotForDispatch");
  assert.ok(worker.includes("heroGearFromSnapshot,heroFreeGuardSql"),
    "worker.js deve importar heroGearFromSnapshot");
  assert.ok(worker.includes("const heroSnapshotJson=heroSnapshotForDispatch(activeHero,equippedRows.results||[],gearResearchRows.results||[],dragonSnapshotForDispatch(equippedDragon));"),
    "despacho deve congelar o snapshot do herói ativo com os equipamentos e o dragão acompanhante");
  assert.ok(worker.includes("INSERT INTO marches(kingdom_id,target_territory_id,march_type,units_json,hero_key,hero_snapshot_json,status,started_at,arrives_at) SELECT ?,?,?,?,?,?,?,?,? WHERE changes()=?"),
    "INSERT da marcha deve gravar hero_snapshot_json");
  const start = worker.indexOf("async function processMarches");
  const end = worker.indexOf("const CASTLE_MATERIALS", start);
  assert.ok(start >= 0 && end > start);
  const processMarches = worker.slice(start, end);
  assert.ok(processMarches.includes("m.hero_snapshot_json"),
    "processMarches deve ler o snapshot da marcha");
  assert.ok(processMarches.includes("heroForMarchSettlement(env.DB,kingdomId,m.hero_key,m.hero_snapshot_json)"),
    "liquidação deve passar o snapshot para heroForMarchSettlement");
  assert.ok(processMarches.includes("heroGearFromSnapshot(m.hero_snapshot_json)"),
    "liquidação deve usar os equipamentos congelados no snapshot quando existirem");
});

test("SQL real do Worker insere o snapshot somente quando o débito foi aplicado", async () => {
  const worker = await readFile(new URL("../worker.js", import.meta.url), "utf8");
  const statement = worker.match(/const createMarch=env\.DB\.prepare\("(INSERT INTO marches\([^"\n]+hero_snapshot_json[^"\n]+)"\)/)?.[1];
  assert.ok(statement, "SQL de despacho ausente");
  const { sql } = fixture();
  try {
    const snapshot = heroSnapshotForDispatch({ id: 11, hero_key: "anu", level: 10, stars: 1, rarity: "gold" });
    const insert = sql.prepare(statement);
    const bindings = [10, 20, "attack", "{}", "anu", snapshot, "marching", "2026-12-09T00:00:00Z", "2026-12-09T01:00:00Z", 1];
    sql.prepare("UPDATE army_units SET quantity=quantity-1 WHERE kingdom_id=10 AND unit_type='militia' AND tier=1").run();
    assert.equal(Number(insert.run(...bindings).changes), 1);
    assert.equal(sql.prepare("SELECT hero_snapshot_json FROM marches").get().hero_snapshot_json, snapshot);
    sql.prepare("UPDATE army_units SET quantity=quantity-1 WHERE kingdom_id=-1").run();
    assert.equal(Number(insert.run(...bindings).changes), 0, "sem débito, sem marcha");
    assert.equal(Number(sql.prepare("SELECT COUNT(*) AS n FROM marches").get().n), 1);
  } finally { sql.close(); }
});

test("perfil do Preview: 0070 → 0071 loja → 0072 chat → 0073 presentes", async () => {
  const migrationFiles = await readdir(new URL("../migrations/", import.meta.url));
  const expected = canonicalHistory(migrationFiles);
  assert.ok(expected.includes("0070_march_hero_snapshot.sql"), "0070 fora do perfil canônico do Preview");
  assert.equal(expected.at(-4), "0070_march_hero_snapshot.sql");
  assert.equal(expected.at(-3), "0071_store_reversals_age_gate.sql");
  assert.equal(expected.at(-2), "0072_alliance_chat_reports.sql");
  assert.equal(expected.at(-1), "0073_mail_gifts_activation_codes.sql");
  assert.equal(expected.length, migrationFiles.filter(n => /^\d{4}_.+\.sql$/.test(n)).length - 5);
});
