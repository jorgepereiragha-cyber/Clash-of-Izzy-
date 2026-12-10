import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import {
  SKIN_CATALOG,
  SKIN_BY_ID,
  SKIN_CATALOG_COUNTS,
  PAID_CASTLE_SKIN_NAMES,
  SKIN_BONUS_CAPS,
  FOUNDER_SEAL_TITLE,
  FOUNDER_SKIN_NAME,
  FOUNDER_NEVER_SELLABLE,
  normalizeSkinName,
  skinById,
  skinByName,
  isSkinSellable,
  validateSkinCatalog,
  founderGrantState,
  pioneerSealForGrant,
  founderExpiresAt,
  founderExpirationDecision,
  nextFounderSerial,
  founderOfferAvailable,
  skinCombatBonuses,
  FOUNDER_SKIN_ITEM_ID,
  FOUNDER_LIMIT,
  FOUNDER_DURATION_DAYS,
} from "../skin-catalog.js";
import { SKIN_SET_CATALOG } from "../skin-sets.js";
import { VIP_SKIN_SETS, VIP_CASTLE_SKINS } from "../vip-shop-catalog.js";
import { DRAGON_CATALOG } from "../dragon-catalog.js";
import { handleFounderSkin } from "../new-player-package.js";

// hero-catalog.js / hero-expansion.js NÃO são importados aqui: o
// hero-expansion.js está com erro de sintaxe pré-existente no worktree
// (edição concorrente de outro agente, fora do escopo desta tarefa —
// não editado aqui). Os nomes/títulos de heróis são extraídos do texto,
// como outros testes do repo fazem com o worker.js.
function heroNamesFromText() {
  const names = new Set();
  for (const file of ["hero-catalog.js", "hero-expansion.js"]) {
    const text = readFileSync(new URL(file, root), "utf8");
    for (const m of text.matchAll(/(?:name|title)\s*:\s*"([^"]+)"/g)) names.add(m[1]);
  }
  return names;
}

const root = new URL("../", import.meta.url);
const workerText = readFileSync(new URL("worker.js", root), "utf8");
const blockText = readFileSync(new URL("integration/skin-worker-block.txt", root), "utf8");
const migration0060 = readFileSync(new URL("migrations/0060_new_player_founder.sql", root), "utf8");

// --- contagens do catálogo -------------------------------------------------

test("catálogo: 73 skins, sem ids repetidos e sem nomes repetidos", () => {
  assert.equal(SKIN_CATALOG.length, 73);
  assert.equal(SKIN_CATALOG_COUNTS.total, 73);
  assert.deepEqual(SKIN_CATALOG_COUNTS.porKind, {
    padrao: 26,
    sazonal: 6,
    fusao: 6,
    panteao: 20,
    castelo_pago: 6,
    castelo_vip: 5,
    fundadora: 1,
    selo: 1,
    valhalla: 1,
    titulo: 1,
  });
  const ids = new Set(SKIN_CATALOG.map((s) => s.id));
  assert.equal(ids.size, SKIN_CATALOG.length, "id repetido no catálogo");
  const names = new Set(SKIN_CATALOG.map((s) => normalizeSkinName(s.name)));
  assert.equal(names.size, SKIN_CATALOG.length, "nome repetido no catálogo");
  assert.equal(Object.keys(SKIN_BY_ID).length, SKIN_CATALOG.length);
  assert.equal(skinById("eg_ra_crown")?.name, "Diadema do Meio-Dia");
  assert.equal(skinByName("aurora dos fundadores")?.id, FOUNDER_SKIN_ITEM_ID);
  assert.equal(skinById("inexistente"), null);
});

test("catálogo: validateSkinCatalog() sem nenhuma violação", () => {
  assert.deepEqual(validateSkinCatalog(), []);
  // A validação é determinística: rodar duas vezes dá o mesmo resultado.
  assert.deepEqual(validateSkinCatalog(), validateSkinCatalog());
});

test("catálogo: nenhum nome de skin repete nome ou título de herói nem nome de dragão", () => {
  const forbidden = new Set([...heroNamesFromText()].map((n) => normalizeSkinName(n)));
  for (const dragon of DRAGON_CATALOG) forbidden.add(normalizeSkinName(dragon.name));
  const collisions = SKIN_CATALOG.filter((s) => forbidden.has(normalizeSkinName(s.name)));
  assert.deepEqual(collisions.map((s) => s.name), [], "nome de skin colide com herói/dragão");
});

test("catálogo: os nomes do panteão na vitrine VIP são o mesmo item, não um segundo item", () => {
  for (const set of VIP_SKIN_SETS) {
    for (const piece of set.pieces) {
      const entry = skinById(piece.id);
      assert.ok(entry, `peça VIP sem entrada no catálogo: ${piece.id}`);
      assert.equal(entry.name, piece.name);
      assert.equal(entry.kind, "panteao");
    }
  }
  for (const castle of VIP_CASTLE_SKINS) {
    const entry = skinById(castle.id);
    assert.ok(entry, `skin de castelo VIP sem entrada: ${castle.id}`);
    assert.equal(entry.name, castle.name);
    assert.equal(entry.efeito.attackPercent, 0, "skin de castelo VIP é somente visual");
    assert.equal(entry.efeito.defensePercent, 0, "skin de castelo VIP é somente visual");
  }
  // Os 4 conjuntos derivam de skin-sets.js: 20 peças, sem re-listagem manual.
  assert.equal(SKIN_SET_CATALOG.length, 4);
  assert.equal(SKIN_SET_CATALOG.reduce((n, s) => n + s.items.length, 0), 20);
});

test("catálogo: ids e nomes legados (padrão/sazonal/fusão) reproduzem o worker.js", () => {
  for (const skin of SKIN_CATALOG.filter((s) => ["padrao", "sazonal", "fusao"].includes(s.kind))) {
    assert.ok(workerText.includes(`"${skin.id}"`) || workerText.includes(`id:"${skin.id}"`) || workerText.includes(`${skin.id}:`),
      `id legado ausente no worker.js: ${skin.id}`);
    assert.ok(workerText.includes(`"${skin.name}"`), `nome legado ausente no worker.js: ${skin.name}`);
  }
});

// --- Aurora dos Fundadores: nunca vendável ----------------------------------

test("Aurora dos Fundadores nunca pode ser vendida", () => {
  assert.equal(FOUNDER_NEVER_SELLABLE, true);
  const founder = skinById(FOUNDER_SKIN_ITEM_ID);
  assert.ok(founder);
  assert.equal(founder.name, FOUNDER_SKIN_NAME);
  assert.equal(founder.vendavel, false);
  assert.equal(founder.nuncaVendavel, true);
  assert.equal(founder.obtencao.tipo, "fundador");
  assert.equal(founder.obtencao.precoDiamantes, null);
  assert.equal(founder.obtencao.precoBrl, null);
  assert.equal(isSkinSellable(FOUNDER_SKIN_ITEM_ID), false);
  assert.equal(isSkinSellable(founder), false);
  assert.equal(isSkinSellable("inexistente"), false);
  // O selo também nunca é vendável.
  const seal = skinByName(FOUNDER_SEAL_TITLE);
  assert.ok(seal);
  assert.equal(seal.vendavel, false);
  assert.equal(seal.nuncaVendavel, true);
  assert.equal(isSkinSellable(seal.id), false);
  // A Aurora não está na tabela paga `skins` nem no catálogo VIP: o bloco
  // de fiação trava as rotas que poderiam vendê-la.
  assert.match(blockText, /Aurora dos Fundadores nunca pode ser vendida/);
  assert.match(blockText, /FOUNDER_SKIN_ITEM_ID/);
  assert.match(blockText, /PAID_CASTLE_SKIN_NAMES/);
});

test("Aurora: expiração de 30 dias no servidor, selo permanente depois", () => {
  assert.equal(FOUNDER_LIMIT, 300);
  assert.equal(FOUNDER_DURATION_DAYS, 30);
  assert.equal(founderExpiresAt("2026-12-01T00:00:00.000Z"), "2026-12-31T00:00:00.000Z");
  assert.equal(founderExpiresAt("2026-12-10T12:00:00.000Z"), "2027-01-09T12:00:00.000Z");
  assert.equal(founderExpiresAt("invalida"), null);

  const grant = { serial: 42, granted_at: "2026-12-01T00:00:00.000Z", expires_at: "2026-12-31T00:00:00.000Z" };
  // Dia 29: ativa, 1 dia restante.
  const active = founderGrantState(grant, "2026-12-30T00:00:00.000Z");
  assert.equal(active.hasGrant, true);
  assert.equal(active.serial, 42);
  assert.equal(active.active, true);
  assert.equal(active.daysLeft, 1);
  assert.deepEqual(active.seal, { title: FOUNDER_SEAL_TITLE, serial: 42, permanent: true, expiresAt: null });
  // Exatamente no instante de expiração: inativa (now < expires_at é o critério).
  const boundary = founderGrantState(grant, "2026-12-31T00:00:00.000Z");
  assert.equal(boundary.active, false);
  assert.equal(boundary.daysLeft, 0);
  // Depois de expirada: a skin sai, o selo FICA.
  assert.deepEqual(boundary.seal, { title: FOUNDER_SEAL_TITLE, serial: 42, permanent: true, expiresAt: null });
  assert.deepEqual(pioneerSealForGrant(grant), { title: FOUNDER_SEAL_TITLE, serial: 42, permanent: true, expiresAt: null });
  assert.equal(pioneerSealForGrant(null), null);
  assert.equal(founderGrantState(null, "2026-12-30T00:00:00.000Z").hasGrant, false);

  // Decisão de expiração: ativa não faz nada; expirada limpa o slot e
  // avisa uma vez por correio — e o selo é mantido nos dois casos.
  assert.deepEqual(founderExpirationDecision(grant, "2026-12-30T00:00:00.000Z"),
    { expired: false, sealKept: true, actions: [] });
  assert.deepEqual(founderExpirationDecision(grant, "2027-01-05T00:00:00.000Z"),
    { expired: true, sealKept: true, actions: ["limpar_slot", "correio_despedida_uma_vez"] });
  assert.deepEqual(founderExpirationDecision(null, "2027-01-05T00:00:00.000Z"),
    { expired: false, sealKept: false, actions: [] });
});

// --- contador 300 travado ----------------------------------------------------

test("contador de fundadores: serial 300 é o último; o 301º não tem oferta", () => {
  assert.equal(nextFounderSerial(0), 1);
  assert.equal(nextFounderSerial(299), 300);
  assert.equal(nextFounderSerial(300), null);
  assert.equal(nextFounderSerial(301), null);

  const base = { kingdomCreatedAt: "2026-12-08T00:00:00.000Z", nowIso: "2026-12-08T01:00:00.000Z" };
  assert.deepEqual(founderOfferAvailable({ ...base, granted: 0, existingGrant: null }),
    { available: true, reason: "disponivel", serial: 1 });
  assert.deepEqual(founderOfferAvailable({ ...base, granted: 299, existingGrant: null }),
    { available: true, reason: "disponivel", serial: 300 });
  // 301º: contador em 300, sem oferta e sem serial.
  assert.deepEqual(founderOfferAvailable({ ...base, granted: 300, existingGrant: null }),
    { available: false, reason: "limite_300", serial: null });
  // Janela de 30 dias contada da criação do reino.
  assert.equal(founderOfferAvailable({ granted: 0, existingGrant: null, kingdomCreatedAt: "2026-10-01T00:00:00.000Z", nowIso: "2026-12-08T00:00:00.000Z" }).reason, "janela_30d");
  // Reino criado antes da ativação (migração 0064) não resgata.
  assert.equal(founderOfferAvailable({ ...base, granted: 0, existingGrant: null, eligibleFrom: "2026-12-08T00:00:00.000Z", kingdomCreatedAt: "2026-12-01T00:00:00.000Z" }).reason, "antes_ativacao");
});

// --- idempotência -------------------------------------------------------------

test("idempotência: segunda concessão e segunda expiração não duplicam nada", () => {
  const grant = { serial: 7, granted_at: "2026-12-01T00:00:00.000Z", expires_at: "2026-12-31T00:00:00.000Z" };
  const base = { kingdomCreatedAt: "2026-12-01T00:00:00.000Z", nowIso: "2026-12-02T00:00:00.000Z" };
  // Quem já tem a concessão recebe 409 lógico, não um segundo serial.
  assert.deepEqual(founderOfferAvailable({ ...base, granted: 10, existingGrant: grant }),
    { available: false, reason: "ja_resgatada", serial: 7 });
  // A decisão de expiração é pura: chamar duas vezes dá o mesmo plano.
  const first = founderExpirationDecision(grant, "2027-01-05T00:00:00.000Z");
  const second = founderExpirationDecision(grant, "2027-01-05T00:00:00.000Z");
  assert.deepEqual(first, second);
  // Os bônus de combate são determinísticos.
  const pieces = SKIN_SET_CATALOG[0].items.map((i) => ({ item_id: i.id, equipped_slot: i.slot }));
  const a = skinCombatBonuses({ setPieces: pieces, founderGrant: grant, nowIso: "2026-12-02T00:00:00.000Z" });
  const b = skinCombatBonuses({ setPieces: pieces, founderGrant: grant, nowIso: "2026-12-02T00:00:00.000Z" });
  assert.deepEqual(a, b);
});

test("contador 300 travado no D1 real (migração 0060 + handleFounderSkin)", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE players(id INTEGER PRIMARY KEY, player_id TEXT UNIQUE, name TEXT, gems INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE kingdoms(id INTEGER PRIMARY KEY, player_id INTEGER, created_at TEXT, food INTEGER NOT NULL DEFAULT 0, wood INTEGER NOT NULL DEFAULT 0, stone INTEGER NOT NULL DEFAULT 0);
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
        return { bind: (...params) => bound(...params), ...bound() };
      },
      async batch(statements) { return Promise.all(statements.map((s) => s.run())); },
    },
  };
  const json = (body, status = 200) => ({ body, status });
  const fakeRequest = (method, body) => ({ method, json: async () => body || {} });
  const seed = (n) => {
    const now = new Date().toISOString();
    db.prepare("INSERT INTO players(id, player_id, name, gems) VALUES(?, ?, ?, 0)").run(n, "jogador-" + n, "Comandante " + n);
    db.prepare("INSERT INTO kingdoms(id, player_id, created_at, food, wood, stone) VALUES(?, ?, ?, 0, 0, 0)").run(n, n, now);
  };
  // Contador em 299: o próximo resgate leva o serial 300 e trava o contador.
  seed(1);
  db.prepare("UPDATE founder_counter SET granted=299 WHERE id=1").run();
  const ok = await handleFounderSkin(fakeRequest("POST"), env, "jogador-1", json);
  assert.equal(ok.status, 201);
  assert.equal(ok.body.serial, 300);
  assert.equal(db.prepare("SELECT granted FROM founder_counter WHERE id=1").get().granted, 300);
  // 301º jogador: 409, sem serial novo, sem linha de concessão.
  seed(2);
  const denied = await handleFounderSkin(fakeRequest("POST"), env, "jogador-2", json);
  assert.equal(denied.status, 409);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM founder_skin_grants").get().n, 1);
  assert.equal(db.prepare("SELECT granted FROM founder_counter WHERE id=1").get().granted, 300);
  // O CHECK da migração 0060 impede o contador de passar de 300 por SQL direto.
  assert.throws(() => db.prepare("UPDATE founder_counter SET granted=301 WHERE id=1").run());
  // Segunda tentativa do mesmo jogador: 409, sem duplicar a concessão.
  const again = await handleFounderSkin(fakeRequest("POST"), env, "jogador-1", json);
  assert.equal(again.status, 409);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM founder_skin_grants").get().n, 1);
});

// --- tetos e efeitos distintos -------------------------------------------------

test("tetos: nem todos os conjuntos + fundadora + castelo pago passam do teto", () => {
  const allPieces = SKIN_SET_CATALOG.flatMap((set) => set.items.map((i) => ({ item_id: i.id, equipped_slot: i.slot })));
  const grant = { serial: 1, granted_at: "2026-12-01T00:00:00.000Z", expires_at: "2026-12-31T00:00:00.000Z" };
  const best = { attackPercent: 1.9, defensePercent: 1.95 }; // Palácio do Horizonte Dourado
  const total = skinCombatBonuses({ castleSkin: best, setPieces: allPieces, founderGrant: grant, nowIso: "2026-12-02T00:00:00.000Z" });
  assert.equal(total.attackPercent, SKIN_BONUS_CAPS.attackPercent);
  assert.equal(total.defensePercent, SKIN_BONUS_CAPS.defensePercent);
  assert.equal(total.healthPercent, SKIN_BONUS_CAPS.healthPercent);
  assert.equal(total.criticalChancePercent, SKIN_BONUS_CAPS.criticalChancePercent);
  // Fundadora expirada não soma.
  const expired = skinCombatBonuses({ setPieces: [], founderGrant: grant, nowIso: "2027-01-05T00:00:00.000Z" });
  assert.deepEqual(
    { attackPercent: expired.attackPercent, defensePercent: expired.defensePercent, healthPercent: expired.healthPercent },
    { attackPercent: 0, defensePercent: 0, healthPercent: 0 },
  );
  // Fundadora ativa soma exatamente +0,5/+0,5/+0,5.
  const founderOnly = skinCombatBonuses({ setPieces: [], founderGrant: grant, nowIso: "2026-12-02T00:00:00.000Z" });
  assert.deepEqual(
    { attackPercent: founderOnly.attackPercent, defensePercent: founderOnly.defensePercent, healthPercent: founderOnly.healthPercent },
    { attackPercent: 0.5, defensePercent: 0.5, healthPercent: 0.5 },
  );
});

test("efeitos distintos: pares das pagas e tabelas de limiares dos conjuntos", () => {
  const paid = SKIN_CATALOG.filter((s) => s.kind === "castelo_pago");
  assert.equal(paid.length, 6);
  const pairs = new Set(paid.map((s) => `${s.efeito.attackPercent}/${s.efeito.defensePercent}`));
  assert.equal(pairs.size, 6, "par ATQ/DEF repetido entre as pagas");
  assert.deepEqual(PAID_CASTLE_SKIN_NAMES, paid.map((s) => s.name));
  const tables = new Set(SKIN_SET_CATALOG.map((s) => JSON.stringify(s.thresholds)));
  assert.equal(tables.size, 4, "tabela de limiares repetida entre conjuntos");
  // Cada peça do panteão carrega a tabela do seu conjunto.
  for (const skin of SKIN_CATALOG.filter((s) => s.kind === "panteao")) {
    assert.equal(skin.efeito.conjunto.limiares.length, 3);
    assert.equal(skin.efeito.conjunto.setId, skin.setId);
  }
});

// --- arte: existe de verdade ou está em produção -------------------------------

test("arte: tudo marcado como existe está no disco; em_producao são só 12", () => {
  const inProduction = SKIN_CATALOG.filter((s) => s.arte.status === "em_producao");
  assert.equal(inProduction.length, 12);
  assert.deepEqual(
    inProduction.map((s) => s.id).sort(),
    [
      "castle_skin_obsidian", "castle_skin_solar", "castle_skin_sovereign", "castle_skin_throne",
      "castelo_pago_01", "castelo_pago_02", "castelo_pago_03", "castelo_pago_04", "castelo_pago_05", "castelo_pago_06",
      "troop_skin_rune_armor", "valhalla_champion",
    ].sort(),
  );
  for (const skin of SKIN_CATALOG.filter((s) => s.arte.status === "existe")) {
    const [path, fragment] = skin.arte.file.split("#");
    const abs = new URL("." + path, root);
    assert.ok(existsSync(abs), `arte ausente no disco: ${skin.id} -> ${skin.arte.file}`);
    if (fragment) {
      const svg = readFileSync(abs, "utf8");
      assert.ok(svg.includes(`id="${fragment}"`), `ícone SVG ausente: ${skin.id} -> ${skin.arte.file}`);
    }
  }
  assert.equal(SKIN_CATALOG_COUNTS.arteExiste, 61);
  assert.equal(SKIN_CATALOG_COUNTS.arteEmProducao, 12);
});

// --- bloco de integração: só tabelas existentes, sem migração nova -------------

test("bloco de integração: pontos exatos, consultas D1 existentes, sem CREATE TABLE", () => {
  assert.doesNotMatch(blockText, /CREATE TABLE|ALTER TABLE|DROP TABLE/i, "o bloco não pode criar migração");
  assert.doesNotMatch(blockText, /chatgpt|Muse/i);
  for (const anchor of [
    "getCosmeticState",
    "getEquippedCastleSkinCombatBonuses",
    "/api/store/catalog",
    "/api/admin/skins",
    "/api/admin/unlock-skin",
    "founder_skin_grants",
    "founder_counter",
    "kingdom_cosmetics",
    "player_skins",
    "kingdoms.equipped_skin_id",
  ]) {
    assert.ok(blockText.includes(anchor), `bloco sem o ponto/consulta: ${anchor}`);
  }
  assert.match(blockText, /worker\.js:\d+/);
});

// --- higiene --------------------------------------------------------------------

test("higiene: 0 menções a IA de terceiros no catálogo", () => {
  const catalogText = readFileSync(new URL("skin-catalog.js", root), "utf8");
  assert.doesNotMatch(catalogText, /chatgpt|Muse/i);
});
