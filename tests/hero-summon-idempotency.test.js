import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readdir, readFile } from "node:fs/promises";

// Idempotência de invocação de heróis (P0 duplicação de DÉBITO/SORTEIO).
// O fake D1 segue o padrão de tests/hero-occupancy.test.js: node:sqlite em
// memória. O comportamento fim a fim (retry = um único débito e um único
// sorteio) é provado em tests/worker-runtime-integration.test.js contra o
// Worker real; aqui ficam as garantias de esquema e de fiação do handler.
const REQUEST_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_REQUEST_ID = "22222222-2222-4222-8222-222222222222";

test("migração 0069 cria hero_summon_requests com chave (kingdom_id, request_id)", async () => {
  const names = await readdir(new URL("../migrations/", import.meta.url));
  assert.ok(names.includes("0069_hero_summon_idempotency.sql"), "migração 0069 ausente");
  const migration = await readFile(new URL("../migrations/0069_hero_summon_idempotency.sql", import.meta.url), "utf8");
  assert.match(migration, /CREATE TABLE IF NOT EXISTS hero_summon_requests/);
  assert.match(migration, /PRIMARY KEY \(kingdom_id, request_id\)/);
  assert.match(migration, /quantity INTEGER NOT NULL CHECK\(quantity IN \(1,10\)\)/);
  assert.match(migration, /result_json TEXT NOT NULL/);
  const sql = new DatabaseSync(":memory:");
  try {
    sql.exec("CREATE TABLE kingdoms(id INTEGER PRIMARY KEY); INSERT INTO kingdoms VALUES(10),(20);");
    sql.exec(migration);
    const columns = sql.prepare("PRAGMA table_info(hero_summon_requests)").all().map(row => row.name);
    assert.deepEqual(columns, ["kingdom_id", "request_id", "quantity", "cost", "result_json", "created_at"]);
    // O mesmo requestId não pode registrar duas invocações do mesmo reino...
    sql.prepare("INSERT INTO hero_summon_requests(kingdom_id,request_id,quantity,cost,result_json) VALUES(10,?,1,100,'{}')").run(REQUEST_ID);
    assert.throws(
      () => sql.prepare("INSERT INTO hero_summon_requests(kingdom_id,request_id,quantity,cost,result_json) VALUES(10,?,1,100,'{}')").run(REQUEST_ID),
      /UNIQUE constraint failed/,
      "2º registro com o mesmo requestId no mesmo reino deveria violar a chave"
    );
    // ...mas pode registrar outra tentativa, e outro reino pode reusar o id.
    sql.prepare("INSERT INTO hero_summon_requests(kingdom_id,request_id,quantity,cost,result_json) VALUES(10,?,1,100,'{}')").run(OTHER_REQUEST_ID);
    sql.prepare("INSERT INTO hero_summon_requests(kingdom_id,request_id,quantity,cost,result_json) VALUES(20,?,1,100,'{}')").run(REQUEST_ID);
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM hero_summon_requests").get().n, 3);
    // quantity fora de 1/10 e custo não positivo são recusados pelo banco.
    assert.throws(
      () => sql.prepare("INSERT INTO hero_summon_requests(kingdom_id,request_id,quantity,cost,result_json) VALUES(10,'33333333-3333-4333-8333-333333333333',5,100,'{}')").run(),
      /CHECK constraint failed/
    );
    assert.throws(
      () => sql.prepare("INSERT INTO hero_summon_requests(kingdom_id,request_id,quantity,cost,result_json) VALUES(10,'44444444-4444-4444-8444-444444444444',1,0,'{}')").run(),
      /CHECK constraint failed/
    );
  } finally { sql.close(); }
});

test("worker hero_summon valida requestId, consulta o registro e guarda o débito", async () => {
  const worker = await readFile(new URL("../worker.js", import.meta.url), "utf8");
  const start = worker.indexOf('type==="hero_summon"');
  const end = worker.indexOf('type==="hero_use_exp_book"', start);
  assert.ok(start >= 0 && end > start, "bloco hero_summon não encontrado");
  const summon = worker.slice(start, end);
  // Mesmo regex de UUID do ataque do Anjo da Morte (world_event_attacks).
  assert.match(summon, /body\.requestId/);
  assert.match(summon, /Identificador de invocação inválido/);
  assert.match(summon, /SELECT quantity,cost,result_json FROM hero_summon_requests WHERE kingdom_id=\? AND request_id=\?/);
  assert.match(summon, /SUMMON_REQUEST_MISMATCH/);
  assert.match(summon, /duplicate:true/);
  // O débito só executa se o requestId ainda não foi registrado; o registro
  // do resultado vai no mesmo batch, guardado pelo débito (action guard).
  assert.match(summon, /UPDATE players SET gems=gems-\? WHERE id=\? AND gems>=\? AND NOT EXISTS\(SELECT 1 FROM hero_summon_requests WHERE kingdom_id=\? AND request_id=\?\)/);
  assert.match(summon, /INSERT INTO hero_summon_requests\(kingdom_id,request_id,quantity,cost,result_json\) SELECT \?,\?,\?,\?,\? WHERE /);
  assert.match(summon, /JSON\.stringify\(summonResult\)/);
  assert.match(summon, /battleOutcome=summonResult/);
  // Nenhum débito fora do batch guardado: sem .run() solto no bloco.
  assert.ok(!summon.includes(".run()"));
});

test("cliente reusa o mesmo requestId no reenvio da mesma tentativa de invocação", async () => {
  for (const file of ["../market.js", "../equipment-system.js"]) {
    const client = await readFile(new URL(file, import.meta.url), "utf8");
    // Um requestId por tentativa, criado pelo helper — nunca um UUID novo
    // direto no clique, senão o reenvio após timeout vira outra compra.
    assert.match(client, /function summonRequestId\(quantity\)/);
    assert.match(client, /coi_hero_summon_pending/);
    assert.match(client, /sessionStorage\.getItem\(SUMMON_PENDING_KEY\)/);
    assert.match(client, /sessionStorage\.setItem\(SUMMON_PENDING_KEY/);
    assert.match(client, /function clearSummonPending\(action\)/);
    assert.match(client, /function isAmbiguousSummonError\(error\)/);
    // request() classifica o erro HTTP para distinguir falha definitiva
    // (4xx: nada aplicado) de ambígua (5xx/rede/timeout: pode ter aplicado).
    assert.match(client, /error\.status=response\.status/);
    assert.doesNotMatch(client, /type:"hero_summon"[^}]*requestId:crypto\.randomUUID\(\)/,
      "invocação com UUID novo por clique: o reenvio debitaria de novo");
  }
  const market = await readFile(new URL("../market.js", import.meta.url), "utf8");
  assert.match(market, /requestId:summonRequestId\(Number\(target\.dataset\.quantity\)\)/);
  assert.ok(!market.includes('type:"hero_summon",quantity:Number(target.dataset.quantity)}'),
    "market.js ainda tem invocação sem requestId");
  const equipment = await readFile(new URL("../equipment-system.js", import.meta.url), "utf8");
  assert.match(equipment, /requestId:summonRequestId\(1\)/);
  assert.match(equipment, /requestId:summonRequestId\(10\)/);
  assert.ok(!equipment.includes('type:"hero_summon",quantity:1}'),
    "equipment-system.js ainda tem invocação sem requestId");
  assert.ok(!equipment.includes('type:"hero_summon",quantity:10}'),
    "equipment-system.js ainda tem invocação sem requestId");
});

test("reenvio preserva invocações de 1 e 10 ao alternar telas e recarregar", async () => {
  const saved = new Map();
  const window = { sessionStorage: {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value),
  }};
  const load = async path => {
    const client = await readFile(new URL(path, import.meta.url), "utf8");
    const start = client.indexOf("const SUMMON_PENDING_KEY");
    const end = client.indexOf("function isAmbiguousSummonError", start);
    assert.ok(start >= 0 && end > start);
    return new Function("window", "crypto", client.slice(start, end) +
      "return {summonRequestId, clearSummonPending};")(window, globalThis.crypto);
  };
  const market = await load("../market.js");
  const altar = await load("../equipment-system.js");
  const first = market.summonRequestId(1);
  const ten = altar.summonRequestId(10);
  assert.notEqual(first, ten);
  const reloaded = await load("../market.js");
  assert.equal(reloaded.summonRequestId(1), first);
  reloaded.clearSummonPending({quantity: 10, requestId: ten});
  assert.equal((await load("../equipment-system.js")).summonRequestId(1), first);
  reloaded.clearSummonPending({quantity: 1, requestId: first});
  assert.notEqual(market.summonRequestId(1), first);
});
