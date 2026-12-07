import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFile } from "node:fs/promises";
import { handleRally } from "../rally.js";

// #561: a coleta instantânea do caminho antigo não pode mais creditar quando a
// admissão legada está bloqueada e o despacho de expedições está ativo. O
// recurso passa a ser creditado só no retorno da expedição.
function fixture(env) {
  const sql = new DatabaseSync(":memory:");
  sql.exec(`
  CREATE TABLE players(id INTEGER PRIMARY KEY,player_id TEXT);
  CREATE TABLE kingdoms(id INTEGER PRIMARY KEY,player_id INTEGER,kingdom_name TEXT,castle_level INTEGER,food INTEGER,wood INTEGER,stone INTEGER,iron INTEGER,updated_at INTEGER);
  CREATE TABLE kingdom_buildings(kingdom_id INTEGER,building_type TEXT,level INTEGER);
  CREATE TABLE research(kingdom_id INTEGER,research_key TEXT,level INTEGER);
  CREATE TABLE hero_inventory(kingdom_id INTEGER,hero_key TEXT,level INTEGER,stars INTEGER,rarity TEXT);
  CREATE TABLE heroes(kingdom_id INTEGER,hero_key TEXT,hero_name TEXT);
  CREATE TABLE alliance_members(kingdom_id INTEGER,alliance_id INTEGER);
  CREATE TABLE army_units(kingdom_id INTEGER,unit_type TEXT,tier INTEGER,quantity INTEGER,PRIMARY KEY(kingdom_id,unit_type,tier));
  CREATE TABLE rallies(id TEXT PRIMARY KEY,leader_kingdom_id INTEGER,alliance_id INTEGER,target_id TEXT,status TEXT,total_power INTEGER,departure_time INTEGER,arrival_time INTEGER,rally_duration INTEGER,created_at INTEGER);
  CREATE TABLE rally_reinforcements(id INTEGER PRIMARY KEY,rally_id TEXT,kingdom_id INTEGER,troop_data TEXT,power INTEGER,UNIQUE(rally_id,kingdom_id));
  CREATE TABLE resource_nodes(id TEXT PRIMARY KEY,node_type TEXT,level INTEGER,occupied_by INTEGER,occupation_start INTEGER,garrison_json TEXT,current_resources INTEGER,max_resources INTEGER,regen_rate INTEGER,last_regen INTEGER,reserved_by_rally TEXT);
  CREATE TABLE resource_ledger(kingdom_id INTEGER,resource TEXT,amount INTEGER,reason TEXT);
  INSERT INTO players VALUES(1,'leader');
  INSERT INTO kingdoms VALUES(10,1,'Leader',10,0,0,0,1000,unixepoch());
  INSERT INTO resource_nodes VALUES('node_001','mine',1,10,unixepoch(),'{"owners":{"10":{"militia":10}}}',1000,10000,0,unixepoch(),NULL);
  `);
 const db={prepare(q){return {bind(...args){return {async first(){return sql.prepare(q).get(...args)||null},async all(){return {results:sql.prepare(q).all(...args)}},execute(){return {meta:{changes:Number(sql.prepare(q).run(...args).changes)}}}}}}},async batch(stmts){sql.exec("BEGIN");try{const res=stmts.map(s=>s.execute());sql.exec("COMMIT");return res}catch(e){sql.exec("ROLLBACK");throw e}}};
  const action = (player, route, body) => handleRally({ method: "POST" }, { DB: db, ...env }, player, route, body);
  return { sql, action };
}

const productionDispatchOn = {
  ENVIRONMENT: "production",
  GAME_4X_SYSTEMS_ENABLED: "true",
  PRODUCTION_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED: "true",
  PRODUCTION_GATHERING_5M_ENABLED: "true",
  PRODUCTION_CANONICAL_WORLD_ENABLED: "true",
  PRODUCTION_WORLD_COORDINATES_VERIFIED: "true",
  PRODUCTION_EXPEDITION_OVERFLOW_ACCESS_ENABLED: "true",
  PRODUCTION_EXPEDITION_OVERFLOW_SETTLEMENT_ENABLED: "true",
  PRODUCTION_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED: "true",
};

test("coleta instantânea é recusada com 410 quando o despacho de expedições está ativo", async () => {
  const { sql, action } = fixture(productionDispatchOn);
  try {
    const response = await action("leader", "collect", { node_id: "node_001" });
    assert.equal(response.status, 410);
    assert.equal((await response.json()).code, "LEGACY_GATHER_CLOSED");
    // Nada foi creditado nem consumido: o nó e o reino estão intactos.
    assert.equal(sql.prepare("SELECT iron FROM kingdoms WHERE id=10").get().iron, 1000);
    assert.equal(sql.prepare("SELECT current_resources FROM resource_nodes WHERE id='node_001'").get().current_resources, 1000);
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM resource_ledger").get().n, 0);
  } finally { sql.close(); }
});

test("coleta instantânea continua quando o despacho de expedições está desligado", async () => {
  const { sql, action } = fixture({ ...productionDispatchOn, PRODUCTION_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED: "false" });
  try {
    const response = await action("leader", "collect", { node_id: "node_001" });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).collected, 500);
    assert.equal(sql.prepare("SELECT iron FROM kingdoms WHERE id=10").get().iron, 1500);
    assert.equal(sql.prepare("SELECT current_resources FROM resource_nodes WHERE id='node_001'").get().current_resources, 500);
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM resource_ledger").get().n, 1);
  } finally { sql.close(); }
});

test("retorno com coleta do beta não é afetado pelo bloqueio da admissão legada", async () => {
  const { sql, action } = fixture({ ENVIRONMENT: "beta", BETA_GATHERING_5M_ENABLED: "true" });
  // O 5M acelerado exige o nó com ao menos 80% do estoque.
  sql.exec("UPDATE resource_nodes SET current_resources=10000 WHERE id='node_001'");
  try {
    const response = await action("leader", "collect-return", { node_id: "node_001" });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.collected, 5000000);
    assert.equal(body.resource_type, "iron");
    assert.equal(sql.prepare("SELECT iron FROM kingdoms WHERE id=10").get().iron, 5001000);
    assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=10 AND unit_type='militia' AND tier=1").get().quantity, 10);
    const repeat = await action("leader", "collect-return", { node_id: "node_001" });
    assert.equal(repeat.status, 403);
    assert.equal(sql.prepare("SELECT iron FROM kingdoms WHERE id=10").get().iron, 5001000);
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM resource_ledger").get().n, 1);
    assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=10 AND unit_type='militia' AND tier=1").get().quantity, 10);
  } finally { sql.close(); }
});

test("mundo expõe legacy_gather_closed para o cliente esconder o botão de coleta instantânea", async () => {
  const rally = await readFile(new URL("../rally.js", import.meta.url), "utf8");
  assert.ok(rally.includes("legacy_gather_closed:legacyGatherAdmissionBlocked(env)&&expeditionDispatchEnabled(env)"));
});
