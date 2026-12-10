import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { access, readFile } from "node:fs/promises";
import {
  GIFT_CODES,
  GIFT_PACKAGES,
  claimGiftMail,
  deliverVipMonthlyGift,
  giftCodesEnabled,
  giftPackageFromSourceKey,
  normalizeGiftCode,
  redeemGiftCode,
  vipMonthlyGiftEnabled,
} from "../mail-gifts.js";
import { canonicalHistory } from "../scripts/check-d1-preview-readonly.mjs";

// Presentes por correio + códigos de ativação: economia valorizada (nada de
// ouro ilimitado), flags desligadas por padrão e entrega exactly-once.
// Fake D1 no padrão de tests/march-hero-freeze.test.js (node:sqlite +
// prepare/bind/first/run + batch transacional com changes()).
function fixture() {
  const sql = new DatabaseSync(":memory:");
  sql.exec(`
  CREATE TABLE players(id INTEGER PRIMARY KEY,player_id TEXT,gems INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE kingdoms(id INTEGER PRIMARY KEY,player_id INTEGER,food INTEGER NOT NULL DEFAULT 0,wood INTEGER NOT NULL DEFAULT 0,stone INTEGER NOT NULL DEFAULT 0,iron INTEGER NOT NULL DEFAULT 0,gold INTEGER NOT NULL DEFAULT 1000,updated_at TEXT);
  CREATE TABLE inventory_items(kingdom_id INTEGER,item_key TEXT,quantity INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(kingdom_id,item_key));
  CREATE TABLE kingdom_mailbox(
   id INTEGER PRIMARY KEY AUTOINCREMENT,
   kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
   source_key TEXT NOT NULL,
   title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
   body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 1000),
   reward_key TEXT NOT NULL DEFAULT '' CHECK(reward_key IN ('','welcome_v1','hunt_loot')),
   created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
   read_at TEXT,
   claimed_at TEXT,
   UNIQUE(kingdom_id,source_key)
  );
  CREATE INDEX idx_mailbox_kingdom_created ON kingdom_mailbox(kingdom_id,created_at DESC,id DESC);
  INSERT INTO players VALUES(1,'p1',100),(2,'p2',0);
  INSERT INTO kingdoms(id,player_id) VALUES(10,1),(20,2);
  INSERT INTO kingdom_mailbox(kingdom_id,source_key,title,body,reward_key) VALUES(10,'welcome:v1','Boas-vindas','oi','welcome_v1');
  `);
  const db = {
    prepare(q) {
      return {
        bind(...args) {
          return {
            async first() { return sql.prepare(q).get(...args) || null; },
            async all() { return { results: sql.prepare(q).all(...args) }; },
            execute() { return { meta: { changes: Number(sql.prepare(q).run(...args).changes) } }; },
            async run() { return { meta: { changes: Number(sql.prepare(q).run(...args).changes) } }; },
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
  return { sql, env: { DB: db } };
}

async function applyMigration(sql) {
  const migration = await readFile(
    new URL("../migrations/0073_mail_gifts_activation_codes.sql", import.meta.url), "utf8");
  sql.exec(migration);
  return migration;
}

const balances = (sql, kingdomId = 10, playerId = 1) => ({
  kingdom: sql.prepare("SELECT food,wood,stone,iron,gold FROM kingdoms WHERE id=?").get(kingdomId),
  gems: sql.prepare("SELECT gems FROM players WHERE id=?").get(playerId).gems,
  inventory: sql.prepare("SELECT item_key,quantity FROM inventory_items WHERE kingdom_id=? ORDER BY item_key").all(kingdomId),
});

test("migração 0073 preserva cartas, aceita gift_package e cria gift_code_redemptions", async () => {
  const { sql } = fixture();
  try {
    await applyMigration(sql);
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM kingdom_mailbox").get().n, 1, "carta antiga preservada");
    sql.prepare("INSERT INTO kingdom_mailbox(kingdom_id,source_key,title,body,reward_key) VALUES(10,'gift:code_welcome:IZZY2026','t','b','gift_package')").run();
    assert.throws(
      () => sql.prepare("INSERT INTO kingdom_mailbox(kingdom_id,source_key,title,body,reward_key) VALUES(10,'gift:code_welcome:IZZY2026','t','b','gift_package')").run(),
      /UNIQUE/, "mesma carta não duplica");
    sql.prepare("INSERT INTO gift_code_redemptions(kingdom_id,code_key) VALUES(10,'IZZY2026')").run();
    assert.throws(
      () => sql.prepare("INSERT INTO gift_code_redemptions(kingdom_id,code_key) VALUES(10,'IZZY2026')").run(),
      /UNIQUE/, "um resgate por reino e código");
    const index = sql.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name='idx_mailbox_kingdom_created'").get();
    assert.ok(index, "índice do correio recriado");
  } finally { sql.close(); }
});

test("flags nascem desligadas: sem 'true' explícito nada entrega nem resgata", async () => {
  const { sql, env } = fixture();
  try {
    await applyMigration(sql);
    for (const flags of [{}, { VIP_MONTHLY_GIFT_ENABLED: "false", GIFT_CODES_ENABLED: "1" }]) {
      const off = { ...env, ...flags };
      assert.equal(vipMonthlyGiftEnabled(off), false);
      assert.equal(giftCodesEnabled(off), false);
      assert.deepEqual(await deliverVipMonthlyGift(off, 10, { vipActive: true }),
        { delivered: false, reason: "disabled" });
      const redeemed = await redeemGiftCode(off, 10, "IZZY2026");
      assert.equal(redeemed.ok, false);
      assert.equal(redeemed.status, 403);
    }
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM kingdom_mailbox WHERE reward_key='gift_package'").get().n, 0);
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM gift_code_redemptions").get().n, 0);
  } finally { sql.close(); }
});

test("economia valorizada: quantidades limitadas, sem ouro ilimitado, arte oficial existente", async () => {
  for (const pkg of Object.values(GIFT_PACKAGES)) {
    for (const entry of pkg.items) {
      assert.ok(Number.isSafeInteger(entry.quantity) && entry.quantity > 0, pkg.id + ":" + entry.key);
      if (entry.key === "gold") assert.ok(entry.quantity <= 3000, "ouro limitado em " + pkg.id);
      if (entry.key === "gems") assert.ok(entry.quantity <= 500, "gemas limitadas em " + pkg.id);
      assert.ok(entry.quantity <= 20000, "quantidade limitada em " + pkg.id + ":" + entry.key);
      await access(new URL(".." + entry.art, import.meta.url));
    }
  }
  assert.equal(normalizeGiftCode(" izzy2026 "), "IZZY2026");
  assert.equal(normalizeGiftCode("código!"), null);
  assert.equal(giftPackageFromSourceKey("gift:vip_monthly:2026-12").id, "vip_monthly");
  assert.equal(giftPackageFromSourceKey("gift:inexistente:2026-12"), null);
  assert.equal(giftPackageFromSourceKey("welcome:v1"), null);
  for (const entry of Object.values(GIFT_CODES)) {
    assert.ok(GIFT_PACKAGES[entry.packageId], "código aponta para pacote real");
  }
});

test("código de boas-vindas: resgata uma vez, carta única e coleta exactly-once", async () => {
  const { sql, env } = fixture();
  try {
    await applyMigration(sql);
    const on = { ...env, GIFT_CODES_ENABLED: "true" };
    const first = await redeemGiftCode(on, 10, "izzy2026", { now: new Date("2026-12-10T12:00:00Z") });
    assert.equal(first.ok, true);
    assert.equal(first.package.id, "code_welcome");
    const again = await redeemGiftCode(on, 10, "IZZY2026", { now: new Date("2026-12-10T12:00:00Z") });
    assert.equal(again.ok, false);
    assert.equal(again.status, 409, "segundo resgate recusado");
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM kingdom_mailbox WHERE reward_key='gift_package'").get().n, 1, "uma carta só");
    assert.equal((await redeemGiftCode(on, 10, "NAOEXISTE")).status, 404);
    assert.equal((await redeemGiftCode(on, 10, "COROA2026", { now: new Date("2027-03-01T00:00:00Z") })).status, 410, "expirado recusado");
    // Outro reino pode resgatar o mesmo código uma vez.
    assert.equal((await redeemGiftCode(on, 20, "IZZY2026", { now: new Date("2026-12-10T12:00:00Z") })).ok, true);

    const mail = sql.prepare("SELECT id FROM kingdom_mailbox WHERE kingdom_id=10 AND reward_key='gift_package'").get();
    const before = balances(sql);
    const claimed = await claimGiftMail(env, 10, 1, mail.id);
    assert.equal(claimed.ok, true);
    const after = balances(sql);
    assert.equal(after.gems, before.gems + 200);
    assert.equal(after.kingdom.gold, before.kingdom.gold + 2000);
    assert.equal(after.kingdom.food, before.kingdom.food + 5000);
    assert.equal(after.kingdom.wood, before.kingdom.wood + 5000);
    assert.equal(after.kingdom.stone, before.kingdom.stone + 2500);
    assert.equal(after.kingdom.iron, before.kingdom.iron + 1000);
    assert.deepEqual(after.inventory.map((r) => [r.item_key, r.quantity]), [["hero_fragment_common", 1]]);

    const repeat = await claimGiftMail(env, 10, 1, mail.id);
    assert.equal(repeat.ok, false);
    assert.equal(repeat.status, 409, "coleta repetida recusada");
    assert.deepEqual(balances(sql), after, "repetição não credita nada");
    // Carta de outro reino e carta sem presente não coletam.
    assert.equal((await claimGiftMail(env, 20, 2, mail.id)).status, 404);
    const welcome = sql.prepare("SELECT id FROM kingdom_mailbox WHERE reward_key='welcome_v1'").get();
    assert.equal((await claimGiftMail(env, 10, 1, welcome.id)).status, 404);
  } finally { sql.close(); }
});

test("presente mensal VIP: só flag ligada + VIP ativo, uma carta por mês, coleta única", async () => {
  const { sql, env } = fixture();
  try {
    await applyMigration(sql);
    const on = { ...env, VIP_MONTHLY_GIFT_ENABLED: "true" };
    assert.deepEqual(await deliverVipMonthlyGift(on, 10, { vipActive: false, now: new Date("2026-12-01T00:00:00Z") }),
      { delivered: false, reason: "not_vip" });
    const first = await deliverVipMonthlyGift(on, 10, { vipActive: true, now: new Date("2026-12-01T00:00:00Z") });
    assert.equal(first.delivered, true);
    assert.equal(first.period, "2026-12");
    const duplicate = await deliverVipMonthlyGift(on, 10, { vipActive: true, now: new Date("2026-12-20T00:00:00Z") });
    assert.equal(duplicate.delivered, false, "mesmo mês não duplica");
    assert.equal(duplicate.reason, "already_delivered");
    const nextMonth = await deliverVipMonthlyGift(on, 10, { vipActive: true, now: new Date("2027-01-01T00:00:00Z") });
    assert.equal(nextMonth.delivered, true, "mês seguinte entrega de novo");
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM kingdom_mailbox WHERE reward_key='gift_package'").get().n, 2);

    const mail = sql.prepare("SELECT id FROM kingdom_mailbox WHERE source_key='gift:vip_monthly:2026-12'").get();
    const before = balances(sql);
    assert.equal((await claimGiftMail(env, 10, 1, mail.id)).ok, true);
    const after = balances(sql);
    assert.equal(after.gems, before.gems + 500);
    assert.equal(after.kingdom.gold, before.kingdom.gold + 3000);
    assert.equal(after.kingdom.food, before.kingdom.food + 20000);
    assert.deepEqual(after.inventory.map((r) => [r.item_key, r.quantity]),
      [["hero_fragment_common", 5], ["imperial_seal", 1], ["power_crystal", 1]]);
    assert.equal((await claimGiftMail(env, 10, 1, mail.id)).status, 409);
    assert.deepEqual(balances(sql), after, "sem crédito duplicado");
  } finally { sql.close(); }
});

test("tela do correio: pergaminho, moldura dourada, Coletar e código atrás de flag", async () => {
  const kingdom = await readFile(new URL("../kingdom.html", import.meta.url), "utf8");
  assert.match(kingdom, /\.gift-mail\{background:linear-gradient\(160deg,#f3e2b8/);
  assert.match(kingdom, /\.gift-item-art\{[^}]*border:2px solid #d4af37/);
  assert.match(kingdom, /button\.textContent=mail\.claimed_at\?"✓ Presente coletado":"Coletar"/);
  assert.match(kingdom, /type:"mail_claim",mailId:mail\.id/);
  assert.match(kingdom, /if\(state\?\.giftCodesEnabled\)/);
  assert.match(kingdom, /type:"gift_code_redeem",code/);
  const worker = await readFile(new URL("../worker.js", import.meta.url), "utf8");
  assert.match(worker, /from "\.\/mail-gifts\.js"/);
  assert.match(worker, /type==="gift_code_redeem"/);
  assert.match(worker, /claimGiftMail\(env,k\.id,p\.id,id\)/);
  for (const ignore of [".assetsignore", ".assetsignore.beta"]) {
    const content = await readFile(new URL("../" + ignore, import.meta.url), "utf8");
    assert.ok(content.split(/\r?\n/).includes("mail-gifts.js"), ignore + " esconde o módulo do servidor");
  }
  const sw = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const cacheVersion = Number(/clash-of-izzy-shell-v(\d+)/.exec(sw)?.[1]);
  assert.ok(cacheVersion >= 125, "cache acima do v124, atual: v" + cacheVersion);
  assert.ok(sw.includes('"/assets/art/izzy-boas-vindas-pacote.webp"'), "arte do presente no precache");
});

test("perfil do Preview aceita a migração 0073 como último candidato", async () => {
  const { readdir } = await import("node:fs/promises");
  const names = await readdir(new URL("../migrations/", import.meta.url));
  assert.ok(names.includes("0073_mail_gifts_activation_codes.sql"), "migração 0073 ausente");
  const expected = canonicalHistory(names);
  assert.equal(expected.at(-1), "0073_mail_gifts_activation_codes.sql");
  const schema = await readFile(
    new URL("../.github/scripts/d1_preview_candidate_schema.py", import.meta.url), "utf8");
  assert.match(schema, /MAIL_GIFTS_MIGRATION = "0073_mail_gifts_activation_codes\.sql"/);
  assert.match(schema, /CANDIDATE_WITH_MAIL_GIFTS/);
});
