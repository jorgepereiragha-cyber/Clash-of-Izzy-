// Conservação de tropas por tier real T1–T19 (issue #746).
// O formato canônico é "tipo:tier" em todos os mapas de tropas; chaves
// planas legadas valem T1 e T20 é rejeitado em todas as frentes. Os testes
// de D1 usam SQLite em memória, sem tocar em produção.
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  troopStackKey, parseTroopStackKey, parseTroopUnits, troopUnitsTotal,
  troopUnitsToRows, troopUnitsFromRows, readPersistedTroopUnits,
  troopKeyTypeExpr, troopKeyTierExpr,
} from "../troop-tiers.js";
import {
  canonicalTroopFormation, simulateBattle, simulateCastlePvp, applyTierLosses,
} from "../game-adapter.js";
import { simulateAngelDeathAttack } from "../angel-death-event.js";
import { calculateHuntDamage, HUNT_UNIT_DAMAGE } from "../monster-hunt-policy.js";
import { validateThroneArmy, assaultThrone } from "../throne-war.js";
import { hospitalAdmission } from "../hospital-policy.js";
import { handleRally } from "../rally.js";
import {
  canonicalExpeditionUnits, dispatchResourceExpedition,
  recallEmptyResourceExpedition, settleEmptyResourceExpedition,
} from "../resource-expeditions.js";

// Stub D1 sobre SQLite em memória (mesmo padrão de rally-capacity.test.js).
function d1(sql) {
  const db = {
    prepare(q) {
      return {
        bind(...args) {
          return {
            async first() { return sql.prepare(q).get(...args) || null; },
            async all() { return { results: sql.prepare(q).all(...args) }; },
            async run() { return { meta: { changes: Number(sql.prepare(q).run(...args).changes) } }; },
            execute() { return { meta: { changes: Number(sql.prepare(q).run(...args).changes) } }; },
          };
        },
      };
    },
    async batch(stmts) {
      sql.exec("BEGIN");
      try { const res = stmts.map((s) => s.execute()); sql.exec("COMMIT"); return res; }
      catch (e) { sql.exec("ROLLBACK"); throw e; }
    },
  };
  return db;
}

test("pilhas canônicas usam o tier real; legado plano vale T1; T20 é rejeitado", () => {
  assert.equal(troopStackKey("swordsman", 16), "swordsman:16");
  assert.equal(troopStackKey("militia", 1), "militia:1");
  assert.throws(() => troopStackKey("militia", 20), /Tier inválido/);
  assert.throws(() => troopStackKey("militia", 0), /Tier inválido/);
  assert.throws(() => troopStackKey("fake_unit", 1), /Tipo de tropa inválido/);
  assert.deepEqual(parseTroopStackKey("swordsman:16"), { unitType: "swordsman", tier: 16 });
  assert.deepEqual(parseTroopStackKey("swordsman"), { unitType: "swordsman", tier: 1 });
  assert.deepEqual(parseTroopStackKey("mage:19"), { unitType: "mage", tier: 19 });
  for (const bad of ["swordsman:20", "swordsman:0", "swordsman:01", "swordsman:1:2", "swordsman:", ":16", "fake:1", "", "swordsman:1.5"]) {
    assert.equal(parseTroopStackKey(bad), null, bad);
  }
  // Ordem determinística: por tipo e depois por tier, sem depender da ordem de entrada.
  assert.deepEqual(Object.keys(parseTroopUnits({ "knight:16": 2, militia: 5, "archer:10": 3 })),
    ["militia:1", "archer:10", "knight:16"]);
  assert.deepEqual(parseTroopUnits({ militia: 5 }), { "militia:1": 5 });
  assert.equal(parseTroopUnits({ "swordsman:20": 1 }), null);
  assert.equal(parseTroopUnits({ swordsman: 1, "swordsman:1": 1 }), null);
  assert.equal(parseTroopUnits({ militia: 0 }), null);
  assert.equal(parseTroopUnits({ militia: 10001 }), null);
  assert.equal(parseTroopUnits({}), null);
  assert.equal(parseTroopUnits(null), null);
  assert.equal(troopUnitsTotal({ "militia:1": 5, "knight:16": 2 }), 7);
  assert.equal(troopUnitsTotal({ "militia:1": -1 }), -1);
  assert.deepEqual(troopUnitsToRows({ "knight:16": 2, militia: 5 }), [
    { unit_type: "militia", tier: 1, quantity: 5 },
    { unit_type: "knight", tier: 16, quantity: 2 },
  ]);
  assert.deepEqual(troopUnitsFromRows([
    { unit_type: "knight", tier: 16, quantity: 2 },
    { unit_type: "knight", tier: 16, quantity: 3 },
    { unit_type: "militia", tier: 1, quantity: 5 },
  ]), { "militia:1": 5, "knight:16": 5 });
  assert.equal(troopUnitsFromRows([{ unit_type: "knight", tier: 20, quantity: 1 }]), null);
  // Leitura tolerante de JSON persistido: soma pilhas repetidas, descarta só as inválidas.
  assert.deepEqual(readPersistedTroopUnits({ militia: 5, "militia:1": 2, "knight:20": 9, fake: 1, "archer:16": 0 }),
    { "militia:1": 7 });
  assert.deepEqual(readPersistedTroopUnits(null), {});
  // Os fragmentos SQL separam tipo e tier de chaves planas e tieradas.
  // O ":" separador é um literal entre aspas no SQL: sem aspas o SQLite
  // o lê como início de parâmetro nomeado ("unrecognized token: ':'").
  assert.match(troopKeyTypeExpr("key"), /CASE WHEN instr\(key,':'\)>0/);
  assert.doesNotMatch(troopKeyTypeExpr("key"), /instr\(key,:\)/);
  assert.match(troopKeyTierExpr("key"), /instr\(key,':'\)\+1/);
  assert.doesNotMatch(troopKeyTierExpr("key"), /instr\(key,:\)/);
  assert.match(troopKeyTierExpr("key"), /ELSE 1 END/);
});

test("combate conserva T1/T10/T16/T19 por pilha e rejeita T20 nas duas regras", () => {
  for (const rulesVersion of [1, 2]) {
    for (const tier of [1, 10, 16, 19]) {
      const result = simulateBattle({ army: [{ unit_type: "militia", tier, quantity: 20 }], rulesVersion });
      assert.equal(result.troopResults.length, 1, `T${tier} v${rulesVersion}`);
      assert.equal(result.troopResults[0].tier, tier);
      assert.equal(result.troopResults[0].losses + result.troopResults[0].survivors, 20);
      assert.equal(result.troopResults[0].initialQuantity, 20);
    }
    for (const tier of [0, 20, "19", 1.5, null]) {
      assert.throws(() => simulateBattle({ army: [{ unit_type: "militia", tier, quantity: 2 }], rulesVersion }),
        /Nível de tropa inválido|Formação inválida/);
    }
  }
  // O poder cresce com o tier: o mesmo exército em T16 bate mais que em T1.
  const power = (tier) => simulateBattle({ army: [{ unit_type: "militia", tier, quantity: 10 }], rulesVersion: 1 }).attackerPower;
  assert.ok(power(19) > power(16) && power(16) > power(10) && power(10) > power(1));
  // Formação canônica usa 19 como teto padrão e ainda aceita teto explícito menor.
  assert.equal(canonicalTroopFormation([{ unit_type: "militia", tier: 19, quantity: 1 }]).length, 1);
  assert.throws(() => canonicalTroopFormation([{ unit_type: "militia", tier: 19, quantity: 1 }], { maxTier: 10 }));
  // PvP de castelo conserva cada pilha: baixas de T16 não tocam T1.
  const pvp = simulateCastlePvp({
    attackerArmy: [{ unit_type: "militia", tier: 1, quantity: 10 }, { unit_type: "militia", tier: 16, quantity: 10 }],
    defenderArmy: [{ unit_type: "militia", tier: 1, quantity: 5 }],
  });
  for (const row of [...pvp.attacker, ...pvp.defender]) {
    assert.equal(row.losses + row.survivors, row.initialQuantity);
  }
  assert.equal(pvp.attacker.find((r) => r.tier === 16).unit_type, "militia");
  assert.throws(() => simulateCastlePvp({
    attackerArmy: [{ unit_type: "militia", tier: 20, quantity: 1 }],
    defenderArmy: [{ unit_type: "militia", tier: 1, quantity: 1 }],
  }));
  // applyTierLosses: cada pilha perde só as suas tropas.
  assert.deepEqual(applyTierLosses(
    [{ unit_type: "militia", tier: 1, quantity: 10 }, { unit_type: "militia", tier: 16, quantity: 10 }],
    [{ unit_type: "militia", tier: 16, losses: 4, survivors: 6 }]),
    { "militia:1": 10, "militia:16": 6 });
  assert.deepEqual(applyTierLosses(
    [{ unit_type: "knight", tier: 19, quantity: 5 }],
    [{ unit_type: "knight", tier: 19, losses: 5, survivors: 0 }]),
    { "knight:19": 0 });
});

test("Anjo da Morte usa o tier real no poder e nas baixas e rejeita T20", () => {
  const t1 = simulateAngelDeathAttack({ army: [{ unit_type: "militia", tier: 1, quantity: 10 }], castleLevel: 1, seed: 7 });
  const t16 = simulateAngelDeathAttack({ army: [{ unit_type: "militia", tier: 16, quantity: 10 }], castleLevel: 1, seed: 7 });
  assert.equal(t16.totalPower, 16 * t1.totalPower);
  assert.equal(t16.damage, 2920);
  assert.equal(t1.damage, 182);
  assert.equal(t16.totalTroops, 10);
  assert.equal(t16.troopsLost, t1.troopsLost);
  assert.ok(Object.keys(t16.losses).every((key) => key === "militia_16"));
  assert.equal(Object.values(t16.losses).reduce((a, b) => a + b, 0), t16.troopsLost);
  const t19 = simulateAngelDeathAttack({ army: [{ unit_type: "knight", tier: 19, quantity: 5 }], castleLevel: 1, seed: 7 });
  assert.ok(Object.keys(t19.losses).every((key) => key === "knight_19"));
  assert.throws(() => simulateAngelDeathAttack({ army: [{ unit_type: "militia", tier: 20, quantity: 1 }], seed: 7 }),
    /Nível de tropa inválido/);
});

test("caça a monstros: dano por pilha escala com o tier real", () => {
  assert.equal(HUNT_UNIT_DAMAGE.militia, 4);
  assert.equal(calculateHuntDamage({ militia: 10 }), 40);
  assert.equal(calculateHuntDamage({ "militia:16": 10 }), 640);
  assert.equal(calculateHuntDamage({ "militia:1": 5, "militia:16": 5 }), 20 + 320);
  assert.equal(calculateHuntDamage({ "knight:19": 1 }), HUNT_UNIT_DAMAGE.knight * 19);
  assert.equal(calculateHuntDamage({ "militia:20": 10 }), 0);
  assert.equal(calculateHuntDamage({ fake: 10 }), 0);
});

test("trono: poder é base x tier, mago vale 7, T20 é rejeitado", () => {
  assert.equal(validateThroneArmy({ "knight:16": 200 }).power, 8 * 16 * 200);
  assert.equal(validateThroneArmy({ "mage:16": 200 }).power, 7 * 16 * 200);
  assert.equal(validateThroneArmy({ militia: 200 }).power, 200);
  assert.equal(validateThroneArmy({ "militia:1": 100, "militia:16": 100 }).quantity, 200);
  assert.throws(() => validateThroneArmy({ "knight:20": 200 }));
  assert.throws(() => validateThroneArmy({ "knight:16": 199 }));
});

test("hospital admite feridos no tier real da pilha", () => {
  let sql, args;
  const db = { prepare(s) { sql = s; return { bind(...a) { args = a; return {}; } }; } };
  hospitalAdmission(db, 1, "militia", 16, 5, "EXISTS(SELECT 1 FROM marches WHERE id=? AND resolution_token=?)", [2, "test"]);
  assert.match(sql, /SUM\(wounded\)/);
  assert.deepEqual(args, [1, "militia", 16, 5, 100, 1, 1, 2, "test"]);
  hospitalAdmission(db, 1, "knight", 19, 3, "TRUE", []);
  assert.deepEqual(args, [1, "knight", 19, 3, 100, 1, 1]);
});

function rallyFixture() {
  const sql = new DatabaseSync(":memory:");
  sql.exec(`
 CREATE TABLE players(id INTEGER PRIMARY KEY,player_id TEXT);
 CREATE TABLE kingdoms(id INTEGER PRIMARY KEY,player_id INTEGER,kingdom_name TEXT,castle_level INTEGER);
 CREATE TABLE kingdom_buildings(kingdom_id INTEGER,building_type TEXT,level INTEGER);
 CREATE TABLE research(kingdom_id INTEGER,research_key TEXT,level INTEGER);
 CREATE TABLE hero_inventory(kingdom_id INTEGER,hero_key TEXT,level INTEGER,stars INTEGER,rarity TEXT,experience INTEGER DEFAULT 0);
 CREATE TABLE heroes(id INTEGER PRIMARY KEY,kingdom_id INTEGER,hero_key TEXT,hero_name TEXT,assigned_to TEXT);
 CREATE TABLE marches(id INTEGER PRIMARY KEY,kingdom_id INTEGER,hero_key TEXT,status TEXT);
 CREATE TABLE alliance_members(kingdom_id INTEGER,alliance_id INTEGER);
 CREATE TABLE army_units(kingdom_id INTEGER,unit_type TEXT,tier INTEGER,quantity INTEGER,PRIMARY KEY(kingdom_id,unit_type,tier));
 CREATE TABLE rallies(id TEXT PRIMARY KEY,leader_kingdom_id INTEGER,alliance_id INTEGER,target_id TEXT,status TEXT,total_power INTEGER,departure_time INTEGER,arrival_time INTEGER,rally_duration INTEGER,created_at INTEGER);
 CREATE TABLE rally_reinforcements(id INTEGER PRIMARY KEY,rally_id TEXT,kingdom_id INTEGER,troop_data TEXT,power INTEGER,hero_id INTEGER,UNIQUE(rally_id,kingdom_id));
 CREATE TABLE resource_nodes(id TEXT PRIMARY KEY,node_type TEXT,level INTEGER);
 INSERT INTO players VALUES(1,'leader'),(2,'ally'),(3,'other');
 INSERT INTO kingdoms VALUES(10,1,'Leader',10),(20,2,'Ally',1),(30,3,'Other',1);
 INSERT INTO kingdom_buildings VALUES(10,'embassy',1);
 INSERT INTO alliance_members VALUES(10,1),(20,1),(30,1);
 INSERT INTO army_units VALUES(20,'militia',1,20),(20,'swordsman',16,10),(20,'swordsman',1,50),
   (30,'militia',1,20),(30,'swordsman',1,50);
 INSERT INTO rallies VALUES('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',10,1,'node_001','gathering',39980,unixepoch()+300,unixepoch()+600,300,unixepoch());
 INSERT INTO rally_reinforcements(rally_id,kingdom_id,troop_data,power) VALUES('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',10,'{"militia":19990}',39980);
 INSERT INTO resource_nodes VALUES('node_001','mine',1);
 `);
 const db = d1(sql);
 // handleRally devolve um Response (Response.json): o corpo precisa ser
 // lido com .json() — ler joined.body direto devolve o stream, não o
 // payload, e power_added ficava undefined.
 const action = async (player, route, body) => {
   const response = await handleRally({ method: route === "active" ? "GET" : "POST" }, { DB: db }, player, route, body);
   return { status: response.status, body: await response.json() };
 };
 return { sql, action };
}

test("rally em D1 isolado: débito e poder por pilha, T1 intacto, rejeição sem débito", async () => {
  const { sql, action } = rallyFixture();
  try {
    const joined = await action("ally", "join", { rally_id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", troops: { "swordsman:16": 10 } });
    assert.equal(joined.status, 200);
    assert.equal(joined.body.power_added, 5 * 16 * 10);
    assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=20 AND unit_type='swordsman' AND tier=16").get().quantity, 0);
    assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=20 AND unit_type='swordsman' AND tier=1").get().quantity, 50);
    assert.equal(sql.prepare("SELECT troop_data FROM rally_reinforcements WHERE kingdom_id=20").get().troop_data, '{"swordsman:16":10}');
    assert.equal(sql.prepare("SELECT total_power FROM rallies WHERE id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'").get().total_power, 39980 + 800);
    // Sem T16 sobrando, o reforço é recusado mesmo com T1 disponível — e nada é debitado.
    const noT16 = await action("other", "join", { rally_id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", troops: { "swordsman:16": 1 } });
    assert.equal(noT16.status, 409);
    assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=30 AND unit_type='swordsman' AND tier=1").get().quantity, 50);
    assert.equal(await action("other", "join", { rally_id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", troops: { "swordsman:20": 1 } }).then((r) => r.status), 400);
    // Com a embaixada ampliada, o reforço em T1 debita só T1.
    sql.exec("UPDATE kingdom_buildings SET level=2 WHERE kingdom_id=10");
    const t1 = await action("other", "join", { rally_id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", troops: { "swordsman:1": 5 } });
    assert.equal(t1.status, 200);
    assert.equal(t1.body.power_added, 5 * 1 * 5);
    assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=30 AND unit_type='swordsman' AND tier=1").get().quantity, 45);
  } finally { sql.close(); }
});

function throneFixture() {
  const sql = new DatabaseSync(":memory:");
  const now = new Date();
  const unlockedAt = new Date(now.getTime() - 35 * 86400000 - 3600000).toISOString();
  sql.exec(`
 CREATE TABLE kingdoms(id INTEGER PRIMARY KEY,kingdom_name TEXT,castle_level INTEGER);
 CREATE TABLE kingdom_buildings(kingdom_id INTEGER,building_type TEXT,level INTEGER);
 CREATE TABLE research(kingdom_id INTEGER,research_key TEXT,level INTEGER);
 CREATE TABLE hero_inventory(kingdom_id INTEGER,hero_key TEXT,level INTEGER,stars INTEGER,rarity TEXT,experience INTEGER DEFAULT 0);
 CREATE TABLE heroes(id INTEGER PRIMARY KEY,kingdom_id INTEGER,hero_key TEXT,hero_name TEXT,assigned_to TEXT);
 CREATE TABLE marches(id INTEGER PRIMARY KEY,kingdom_id INTEGER,hero_key TEXT,status TEXT);
 CREATE TABLE rallies(id TEXT PRIMARY KEY,status TEXT);
 CREATE TABLE rally_reinforcements(kingdom_id INTEGER,hero_id INTEGER,rally_id TEXT);
 CREATE TABLE alliances(id INTEGER PRIMARY KEY,tag TEXT);
 CREATE TABLE alliance_members(kingdom_id INTEGER,alliance_id INTEGER);
 CREATE TABLE army_units(kingdom_id INTEGER,unit_type TEXT,tier INTEGER,quantity INTEGER,PRIMARY KEY(kingdom_id,unit_type,tier));
 CREATE TABLE realm_openings(realm_id INTEGER PRIMARY KEY,unlocked_at TEXT);
 CREATE TABLE realm_thrones(realm_id INTEGER PRIMARY KEY,territory_id INTEGER,revision INTEGER,
   crowned_cycle INTEGER,crowned_alliance_id INTEGER,crowned_kingdom_id INTEGER,crowned_at TEXT,
   occupation_cycle INTEGER,occupying_alliance_id INTEGER,occupying_kingdom_id INTEGER,
   occupied_since TEXT,occupying_power INTEGER);
 CREATE TABLE throne_assaults(id INTEGER PRIMARY KEY,realm_id INTEGER,cycle INTEGER,kingdom_id INTEGER,
   alliance_id INTEGER,request_id TEXT UNIQUE,units_json TEXT,casualties_json TEXT,
   attacker_power INTEGER,defender_power INTEGER,won INTEGER,created_at TEXT DEFAULT (datetime('now')));
 CREATE TABLE kingdom_events(id INTEGER PRIMARY KEY,kingdom_id INTEGER,event_type TEXT,payload_json TEXT);
 INSERT INTO kingdoms VALUES(8,'Reino do Cerco',10);
 INSERT INTO kingdom_buildings VALUES(8,'academy',10);
 INSERT INTO research VALUES(8,'military',10);
 INSERT INTO hero_inventory(kingdom_id,hero_key,level,stars,rarity) VALUES(8,'arthelion',40,4,'purple');
 INSERT INTO heroes(kingdom_id,hero_key,hero_name) VALUES(8,'arthelion','Arthelion de Aurendal');
 INSERT INTO alliances VALUES(10,'IZZ');
 INSERT INTO alliance_members VALUES(8,10);
 INSERT INTO army_units VALUES(8,'knight',16,200),(8,'knight',1,500);
 INSERT INTO realm_openings VALUES(1,'${unlockedAt}');
 INSERT INTO realm_thrones(realm_id,territory_id,revision) VALUES(1,3,0);
 `);
 return { sql, db: d1(sql), now };
}

test("trono em D1 isolado: baixas debitam só a pilha T16; replay não debita de novo", async () => {
  const { sql, db, now } = throneFixture();
  try {
    const requestId = "00000000-0000-4000-8000-000000000001";
    const result = await assaultThrone({ DB: db }, { id: 8, map_region: 1, castle_level: 10 },
      { units: { "knight:16": 200 }, requestId }, now);
    assert.equal(result.ok, true);
    assert.equal(result.combat.won, true);
    assert.equal(result.combat.losses["knight:16"], 24);
    assert.equal(result.combat.attackerPower, 8 * 16 * 200);
    assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=8 AND unit_type='knight' AND tier=16").get().quantity, 176);
    assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=8 AND unit_type='knight' AND tier=1").get().quantity, 500);
    const attempt = sql.prepare("SELECT units_json,casualties_json FROM throne_assaults WHERE request_id=?").get(requestId);
    assert.equal(attempt.units_json, '{"knight:16":200}');
    assert.equal(attempt.casualties_json, '{"knight:16":24}');
    // Replay do mesmo requestId e segundo cerco dentro de 5 minutos: ambos recusados, sem novo débito.
    const replay = await assaultThrone({ DB: db }, { id: 8, map_region: 1, castle_level: 10 },
      { units: { "knight:16": 200 }, requestId }, now);
    assert.equal(replay.ok, false);
    assert.equal(replay.status, 409);
    // O segundo cerco precisa de formação válida (>= 200 tropas, o mínimo
    // do trono): com 100 tropas a recusa seria 400 por formação inválida,
    // antes de chegar ao bloqueio de 5 minutos/ocupação que este teste cobre.
    const second = await assaultThrone({ DB: db }, { id: 8, map_region: 1, castle_level: 10 },
      { units: { "knight:16": 200 }, requestId: "00000000-0000-4000-8000-000000000002" }, now);
    assert.equal(second.ok, false);
    assert.equal(second.status, 409);
    assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=8 AND unit_type='knight' AND tier=16").get().quantity, 176);
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM throne_assaults").get().n, 1);
  } finally { sql.close(); }
});

function expeditionFixture() {
  const sql = new DatabaseSync(":memory:");
  sql.exec(`
 CREATE TABLE kingdoms(id INTEGER PRIMARY KEY,map_x INTEGER,map_z INTEGER);
 CREATE TABLE resource_nodes(id TEXT PRIMARY KEY,map_x INTEGER,map_y INTEGER,occupied_by INTEGER,reserved_by_rally TEXT);
 CREATE TABLE marches(id INTEGER PRIMARY KEY,kingdom_id INTEGER,status TEXT);
 CREATE TABLE army_units(kingdom_id INTEGER,unit_type TEXT,tier INTEGER,quantity INTEGER,PRIMARY KEY(kingdom_id,unit_type,tier));
 CREATE TABLE resource_expeditions(id TEXT PRIMARY KEY,kingdom_id INTEGER,node_id TEXT,request_id TEXT,
   units_json TEXT,origin_x INTEGER,origin_z INTEGER,target_x INTEGER,target_z INTEGER,phase TEXT,
   phase_started_at INTEGER,phase_due_at INTEGER,revision INTEGER DEFAULT 0,
   cargo_amount INTEGER DEFAULT 0,cargo_resource TEXT);
 INSERT INTO kingdoms VALUES(1,0,0);
 INSERT INTO resource_nodes VALUES('node_001',3,4,NULL,NULL);
 INSERT INTO army_units VALUES(1,'swordsman',16,10),(1,'swordsman',1,50);
 `);
 return { sql, db: d1(sql) };
}

test("expedição em D1 isolado: débito, replay, retorno e crédito único por pilha", async () => {
  const { sql, db } = expeditionFixture();
  try {
    const requestId = "11111111-1111-4111-8111-111111111111";
    const now = 1000000;
    assert.equal(canonicalExpeditionUnits({ "swordsman:20": 1 }, 200000), null);
    const dispatched = await dispatchResourceExpedition(db, { kingdomId: 1, nodeId: "node_001", requestId, units: { "swordsman:16": 10 }, capacity: 200000, maxSlots: 1, now });
    assert.equal(dispatched.ok, true);
    assert.equal(dispatched.phase, "outbound");
    assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=1 AND unit_type='swordsman' AND tier=16").get().quantity, 0);
    assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=1 AND unit_type='swordsman' AND tier=1").get().quantity, 50);
    assert.equal(sql.prepare("SELECT reserved_by_rally FROM resource_nodes WHERE id='node_001'").get().reserved_by_rally, "expedition:1:" + requestId);
    assert.equal(sql.prepare("SELECT units_json FROM resource_expeditions WHERE id=?").get("1:" + requestId).units_json, '{"swordsman:16":10}');
    // Replay do mesmo pedido devolve o resultado original sem debitar de novo.
    const replayed = await dispatchResourceExpedition(db, { kingdomId: 1, nodeId: "node_001", requestId, units: { "swordsman:16": 10 }, capacity: 200000, maxSlots: 1, now });
    assert.deepEqual(replayed, { ok: true, id: "1:" + requestId, phase: "outbound", replayed: true });
    assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=1 AND unit_type='swordsman' AND tier=16").get().quantity, 0);
    // Sem T16 sobrando, outra expedição é bloqueada e nada é debitado.
    const blocked = await dispatchResourceExpedition(db, { kingdomId: 1, nodeId: "node_001", requestId: "22222222-2222-4222-8222-222222222222", units: { "swordsman:16": 11 }, capacity: 200000, maxSlots: 1, now });
    assert.equal(blocked.ok, false);
    assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=1 AND unit_type='swordsman' AND tier=1").get().quantity, 50);
    // Recall e liquidação devolvem as 10 T16 exatamente uma vez.
    const recalled = await recallEmptyResourceExpedition(db, { kingdomId: 1, id: "1:" + requestId, now });
    assert.equal(recalled.ok, true);
    assert.equal(recalled.phase, "returning");
    assert.equal(sql.prepare("SELECT reserved_by_rally FROM resource_nodes WHERE id='node_001'").get().reserved_by_rally, null);
    const due = sql.prepare("SELECT phase_due_at FROM resource_expeditions WHERE id=?").get("1:" + requestId).phase_due_at;
    const settled = await settleEmptyResourceExpedition(db, { kingdomId: 1, id: "1:" + requestId, now: due });
    assert.equal(settled.ok, true);
    assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=1 AND unit_type='swordsman' AND tier=16").get().quantity, 10);
    assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=1 AND unit_type='swordsman' AND tier=1").get().quantity, 50);
    const settledAgain = await settleEmptyResourceExpedition(db, { kingdomId: 1, id: "1:" + requestId, now: due });
    assert.deepEqual(settledAgain, { ok: true, replayed: true });
    assert.equal(sql.prepare("SELECT quantity FROM army_units WHERE kingdom_id=1 AND unit_type='swordsman' AND tier=16").get().quantity, 10);
  } finally { sql.close(); }
});
