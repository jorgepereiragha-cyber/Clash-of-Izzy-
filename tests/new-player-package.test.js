import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import {
  FOUNDER_LIMIT, FOUNDER_DURATION_DAYS, FOUNDER_BONUSES, SKIN_BONUS_CEILINGS,
  WELCOME_STAGES, STARTER_HEROES, isFounderSkinActive, founderSkinDaysLeft,
  founderSkinExpiresAt, founderBonusesWithinCeilings, sweepExpiredFounderSkinStatements,
  handleWelcomePackage, handleFounderSkin,
} from "../new-player-package.js";

const root = new URL("../", import.meta.url);
const pkg = JSON.parse(readFileSync(new URL("docs/new-player-package.design.json", root), "utf8"));
const migration0060 = readFileSync(new URL("migrations/0060_new_player_founder.sql", root), "utf8");

// D1 mínimo sobre SQLite em memória: prepare/bind/run/first/all + batch.
// O SQLite tem changes() e ON CONFLICT como o D1, então o padrão
// INSERT OR IGNORE + changes()=1 do módulo se comporta igual.
function makeDb() {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE players(id INTEGER PRIMARY KEY, player_id TEXT UNIQUE, name TEXT, gems INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE kingdoms(id INTEGER PRIMARY KEY, player_id INTEGER, created_at TEXT, food INTEGER NOT NULL DEFAULT 0, wood INTEGER NOT NULL DEFAULT 0, stone INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE player_nicknames(player_id INTEGER, nickname TEXT);
    CREATE TABLE kingdom_queues(kingdom_id INTEGER, queue_type TEXT, target_key TEXT, status TEXT);
    CREATE TABLE daily_reward_claims(player_id INTEGER, cycle_day INTEGER, claim_date TEXT, PRIMARY KEY(player_id, claim_date));
    CREATE TABLE heroes(id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL, hero_key TEXT NOT NULL, hero_name TEXT NOT NULL, level INTEGER NOT NULL DEFAULT 1, experience INTEGER NOT NULL DEFAULT 0, rarity TEXT NOT NULL DEFAULT 'common', UNIQUE(kingdom_id, hero_key));
    CREATE TABLE hero_inventory(kingdom_id INTEGER NOT NULL, hero_key TEXT NOT NULL, rarity TEXT NOT NULL, level INTEGER NOT NULL DEFAULT 1, experience INTEGER NOT NULL DEFAULT 0, stars INTEGER NOT NULL DEFAULT 1, skill_level INTEGER NOT NULL DEFAULT 1, fragments INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(kingdom_id, hero_key));
    CREATE TABLE inventory_items(id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL, item_key TEXT NOT NULL, quantity INTEGER NOT NULL DEFAULT 0, UNIQUE(kingdom_id, item_key));
    CREATE TABLE kingdom_cosmetics(kingdom_id INTEGER NOT NULL, item_id TEXT NOT NULL, kind TEXT NOT NULL, acquired_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, equipped_slot TEXT CHECK (equipped_slot IS NULL OR equipped_slot IN ('head','body','weapon','relic','aura')), PRIMARY KEY(kingdom_id, item_id));
    CREATE TABLE kingdom_mailbox(id INTEGER PRIMARY KEY AUTOINCREMENT, kingdom_id INTEGER NOT NULL, source_key TEXT, title TEXT, body TEXT, reward_key TEXT);
  `);
  db.exec(migration0060);
  const env = {
    DB: {
      prepare(sql) {
        const stmt = db.prepare(sql);
        const bound = (...params) => ({
          async run() { const r = stmt.run(...params); return { meta: { changes: r.changes } }; },
          async first() { return stmt.get(...params) ?? null; },
          async all() { return { results: stmt.all(...params) }; },
        });
        // O D1 permite .first()/.run() direto no prepare() sem bind().
        return { bind: (...params) => bound(...params), ...bound() };
      },
      async batch(statements) { return Promise.all(statements.map((s) => s.run())); },
    },
  };
  return { db, env };
}
const json = (body, status = 200) => ({ body, status });
function seedPlayer(db, playerId, n = 1) {
  const now = new Date().toISOString();
  db.prepare("INSERT INTO players(id, player_id, name, gems) VALUES(?, ?, ?, 0)").run(n, playerId, "Comandante " + n);
  db.prepare("INSERT INTO kingdoms(id, player_id, created_at, food, wood, stone) VALUES(?, ?, ?, 0, 0, 0)").run(n, n, now);
  return { playerRowId: n, kingdomId: n };
}
function fakeRequest(method, body) {
  return { method, json: async () => body || {} };
}

test("novo jogador: skin de fundador expira em 30 dias a partir da entrega", () => {
  assert.equal(FOUNDER_LIMIT, 300);
  assert.equal(FOUNDER_DURATION_DAYS, 30);
  assert.equal(founderSkinExpiresAt("2026-12-07T00:00:00.000Z"), "2027-01-06T00:00:00.000Z");
  assert.equal(founderSkinExpiresAt("invalida"), null);
  const grant = { granted_at: "2026-12-07T00:00:00.000Z", expires_at: "2027-01-06T00:00:00.000Z" };
  assert.equal(isFounderSkinActive(grant, "2026-12-20T00:00:00.000Z"), true);
  assert.equal(isFounderSkinActive(grant, "2027-01-06T00:00:00.000Z"), false);
  assert.equal(isFounderSkinActive(grant, "2027-01-07T00:00:00.000Z"), false);
  assert.equal(isFounderSkinActive(null, "2026-12-20T00:00:00.000Z"), false);
  assert.equal(founderSkinDaysLeft(grant, "2026-12-07T12:00:00.000Z"), 30);
  assert.equal(founderSkinDaysLeft(grant, "2027-01-05T12:00:00.000Z"), 1);
  assert.equal(founderSkinDaysLeft(grant, "2027-01-06T00:00:00.000Z"), 0);
});

test("novo jogador: bônus do fundador cabe nos tetos reais", () => {
  assert.deepEqual(FOUNDER_BONUSES, { attackPercent: 0.5, defensePercent: 0.5, healthPercent: 0.5, criticalChancePercent: 0 });
  assert.equal(founderBonusesWithinCeilings(FOUNDER_BONUSES, { attackPercent: 1.5, defensePercent: 1, healthPercent: 1, criticalChancePercent: 0.5 }), true);
  assert.equal(founderBonusesWithinCeilings(FOUNDER_BONUSES, { attackPercent: 2.5, defensePercent: 2.5, healthPercent: 2, criticalChancePercent: 0.75 }), false);
  assert.deepEqual(SKIN_BONUS_CEILINGS, { attackPercent: 2.5, defensePercent: 2.5, healthPercent: 2, criticalChancePercent: 0.75 });
});

test("novo jogador: catálogo JSON tem 3 etapas e semana 1 de 1.400 gemas", () => {
  assert.equal(pkg.id, "new_player_package_izzy");
  assert.equal(pkg.sellable, false);
  assert.equal(pkg.priceBrl, null);
  assert.equal(WELCOME_STAGES.length, 3);
  assert.deepEqual(WELCOME_STAGES.map((s) => s.stage), [1, 2, 3]);
  assert.equal(pkg.welcomePackage.totals.gems, 100);
  assert.equal(pkg.welcomePackage.weekOneFreeGems.total, 1400);
  assert.equal(pkg.founderSkin.limit, 300);
  assert.equal(pkg.founderSkin.durationDays, 30);
  assert.deepEqual(Object.keys(STARTER_HEROES).sort(), ["arqueiro_comum", "cavaleiro_iniciante", "curandeiro_aldeia", "soldado_basico"]);
});

test("novo jogador: migração 0060 cria tabelas, semeia o contador e trava o serial 301", () => {
  const { db } = makeDb();
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('welcome_package_claims','founder_skin_grants','founder_counter') ORDER BY name").all().map((r) => r.name);
  assert.deepEqual(tables, ["founder_counter", "founder_skin_grants", "welcome_package_claims"]);
  assert.equal(db.prepare("SELECT granted FROM founder_counter WHERE id=1").get().granted, 0);
  for (let serial = 1; serial <= 300; serial++) {
    db.prepare("INSERT INTO players(id, player_id, name) VALUES(?, ?, ?)").run(serial, "player-" + serial, "P" + serial);
    db.prepare("INSERT INTO kingdoms(id, player_id, created_at) VALUES(?, ?, ?)").run(serial, serial, "2026-12-07T00:00:00.000Z");
    db.prepare("INSERT INTO founder_skin_grants(player_id, kingdom_id, serial, granted_at, expires_at) VALUES(?, ?, ?, ?, ?)").run(serial, serial, serial, "2026-12-07T00:00:00.000Z", "2027-01-06T00:00:00.000Z");
  }
  db.prepare("INSERT INTO players(id, player_id, name) VALUES(301, 'player-301', 'P301')").run();
  db.prepare("INSERT INTO kingdoms(id, player_id, created_at) VALUES(301, 301, '2026-12-07T00:00:00.000Z')").run();
  assert.throws(() => db.prepare("INSERT INTO founder_skin_grants(player_id, kingdom_id, serial, granted_at, expires_at) VALUES(301, 301, 301, '2026-12-07T00:00:00.000Z', '2027-01-06T00:00:00.000Z')").run(), /CHECK constraint failed/);
  // Segunda entrega da mesma etapa não duplica (PRIMARY KEY player_id+stage).
  db.prepare("INSERT INTO welcome_package_claims(player_id, kingdom_id, stage) VALUES(1, 1, 2)").run();
  const dup = db.prepare("INSERT OR IGNORE INTO welcome_package_claims(player_id, kingdom_id, stage) VALUES(1, 1, 2)").run();
  assert.equal(dup.changes, 0);
});

test("novo jogador: etapa 2 credita 100 gemas uma vez; segunda tentativa é 409", async () => {
  const { db, env } = makeDb();
  seedPlayer(db, "player-um");
  db.prepare("INSERT INTO player_nicknames(player_id, nickname) VALUES(1, 'Izzy')").run();
  db.prepare("INSERT INTO kingdom_queues(kingdom_id, queue_type, target_key, status) VALUES(1, 'construction', 'farm', 'done')").run();
  db.prepare("INSERT INTO kingdom_queues(kingdom_id, queue_type, target_key, status) VALUES(1, 'training', 'militia', 'done')").run();
  const first = await handleWelcomePackage(fakeRequest("POST", { stage: 2 }), env, "player-um", json);
  assert.equal(first.status, 201);
  assert.equal(first.body.success, true);
  assert.equal(db.prepare("SELECT gems FROM players WHERE id=1").get().gems, 100);
  assert.equal(db.prepare("SELECT quantity FROM inventory_items WHERE kingdom_id=1 AND item_key='acc_5min'").get().quantity, 2);
  assert.equal(db.prepare("SELECT quantity FROM inventory_items WHERE kingdom_id=1 AND item_key='train_1h'").get().quantity, 1);
  const second = await handleWelcomePackage(fakeRequest("POST", { stage: 2 }), env, "player-um", json);
  assert.equal(second.status, 409);
  assert.equal(db.prepare("SELECT gems FROM players WHERE id=1").get().gems, 100);
});

test("novo jogador: etapa 1 cria o herói inicial e credita recursos; etapa 3 dá 5 fragmentos", async () => {
  const { db, env } = makeDb();
  seedPlayer(db, "player-dois");
  const s1 = await handleWelcomePackage(fakeRequest("POST", { stage: 1, heroKey: "arqueiro_comum" }), env, "player-dois", json);
  assert.equal(s1.status, 201);
  assert.equal(db.prepare("SELECT hero_name FROM heroes WHERE kingdom_id=1 AND hero_key='arqueiro_comum'").get().hero_name, "Lyria Falcobruma");
  const k = db.prepare("SELECT food, wood, stone FROM kingdoms WHERE id=1").get();
  assert.deepEqual([k.food, k.wood, k.stone], [3000, 3000, 1500]);
  const badHero = await handleWelcomePackage(fakeRequest("POST", { stage: 1, heroKey: "zeus" }), env, "player-dois", json);
  assert.equal(badHero.status, 409);
  db.prepare("INSERT INTO daily_reward_claims(player_id, cycle_day, claim_date) VALUES(1, 2, '2026-12-08')").run();
  const s3 = await handleWelcomePackage(fakeRequest("POST", { stage: 3 }), env, "player-dois", json);
  assert.equal(s3.status, 201);
  assert.equal(db.prepare("SELECT fragments FROM hero_inventory WHERE kingdom_id=1 AND hero_key='arqueiro_comum'").get().fragments, 5);
  const s3again = await handleWelcomePackage(fakeRequest("POST", { stage: 3 }), env, "player-dois", json);
  assert.equal(s3again.status, 409);
});

test("novo jogador: fundador nº 1 e nº 300 entram; 301º é recusado e segunda tentativa é 409", async () => {
  const { db, env } = makeDb();
  seedPlayer(db, "fundador-1", 1);
  const first = await handleFounderSkin(fakeRequest("POST", {}), env, "fundador-1", json);
  assert.equal(first.status, 201);
  assert.equal(first.body.serial, 1);
  assert.equal(first.body.expiresAt, founderSkinExpiresAt(first.body.grantedAt));
  assert.equal(db.prepare("SELECT granted FROM founder_counter WHERE id=1").get().granted, 1);
  assert.equal(db.prepare("SELECT kind, equipped_slot FROM kingdom_cosmetics WHERE kingdom_id=1 AND item_id='founder_aurora_castle'").get().kind, "founder");
  const again = await handleFounderSkin(fakeRequest("POST", {}), env, "fundador-1", json);
  assert.equal(again.status, 409);
  for (let n = 2; n <= 300; n++) {
    seedPlayer(db, "fundador-" + n, n);
    const res = await handleFounderSkin(fakeRequest("POST", {}), env, "fundador-" + n, json);
    assert.equal(res.status, 201, "fundador-" + n);
    assert.equal(res.body.serial, n);
  }
  assert.equal(db.prepare("SELECT granted FROM founder_counter WHERE id=1").get().granted, 300);
  seedPlayer(db, "fundador-301", 301);
  const denied = await handleFounderSkin(fakeRequest("POST", {}), env, "fundador-301", json);
  assert.equal(denied.status, 409);
  assert.equal(db.prepare("SELECT COUNT(*) AS c FROM founder_skin_grants").get().c, 300);
});

test("novo jogador: varredura expira a skin e avisa por correio, sem apagar o selo", async () => {
  const { db, env } = makeDb();
  seedPlayer(db, "fundador-expirado", 1);
  db.prepare("INSERT INTO founder_skin_grants(player_id, kingdom_id, serial, granted_at, expires_at) VALUES(1, 1, 7, '2026-11-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z')").run();
  db.prepare("INSERT INTO kingdom_cosmetics(kingdom_id, item_id, kind, equipped_slot) VALUES(1, 'founder_aurora_castle', 'founder', NULL)").run();
  const stmts = sweepExpiredFounderSkinStatements(env.DB, 1, "2026-12-07T00:00:00.000Z");
  const result = await env.DB.batch(stmts);
  assert.equal(db.prepare("SELECT COUNT(*) AS c FROM kingdom_mailbox WHERE kingdom_id=1 AND source_key='founder-skin-expired'").get().c, 1);
  // Segunda varredura não duplica o correio.
  await env.DB.batch(sweepExpiredFounderSkinStatements(env.DB, 1, "2026-12-07T00:00:00.000Z"));
  assert.equal(db.prepare("SELECT COUNT(*) AS c FROM kingdom_mailbox WHERE kingdom_id=1 AND source_key='founder-skin-expired'").get().c, 1);
  assert.equal(result.length, 2);
});
