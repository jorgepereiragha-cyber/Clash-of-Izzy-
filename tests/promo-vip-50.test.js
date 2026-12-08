import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import PROMO from "../promocao-vip-50.json" with { type: "json" };
import {
  PROMO_ID, DISCOUNT_PCT, promoPrice, promoPriceBrl, isPromoActive,
  promoDurationDays, resolveVipPrice, promoCapFor, buildPriceSnapshot,
} from "../promo-vip-50.js";
import { LEVEL_PACKS } from "../level-packs.js";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const IN = Date.parse("2026-12-25T12:00:00Z");
const BEFORE = Date.parse("2026-12-17T12:00:00Z");
const AFTER = Date.parse("2027-01-02T03:00:00Z");

test("promoção vip 50: janela de 15 dias e metade do preço", () => {
  assert.equal(PROMO_ID, "vip_launch_50_2026");
  assert.equal(DISCOUNT_PCT, 50);
  assert.equal(PROMO.promo.id, PROMO_ID);
  assert.equal(PROMO.promo.status, "proposta");
  assert.equal(promoDurationDays(PROMO.promo), 15);
  assert.equal(isPromoActive(PROMO.promo, IN), true);
  assert.equal(isPromoActive(PROMO.promo, BEFORE), false);
  assert.equal(isPromoActive(PROMO.promo, AFTER), false);
  assert.equal(isPromoActive(PROMO.promo, Date.parse("2026-12-18T03:00:00Z")), true);
  assert.equal(isPromoActive(PROMO.promo, Date.parse("2027-01-02T02:59:59Z")), true);
  assert.equal(promoPrice(3500), 1750);
  assert.equal(promoPrice(399), 199);
  assert.equal(promoPriceBrl(399), 199.5);
  assert.equal(promoPriceBrl(9.9), 4.95);
  assert.throws(() => promoPrice(-1), /preço base inválido/);
});

test("promoção vip 50: resolve preço dentro e fora da janela; item desconhecido rejeitado", () => {
  const master = resolveVipPrice(PROMO, "master_pack", IN);
  assert.deepEqual(master, { key: "master_pack", name: "Pacote Master", currency: "brl", basePrice: 399, price: 199.5, promoActive: true, promoId: PROMO_ID, discountPct: 50 });
  const masterOut = resolveVipPrice(PROMO, "master_pack", BEFORE);
  assert.equal(masterOut.price, 399);
  assert.equal(masterOut.promoActive, false);
  assert.equal(masterOut.promoId, null);
  const tyren = resolveVipPrice(PROMO, "eldoria_gold_41", IN);
  assert.equal(tyren.currency, "gems");
  assert.equal(tyren.basePrice, 3500);
  assert.equal(tyren.price, 1750);
  assert.throws(() => resolveVipPrice(PROMO, "nao_existe", IN), /desconhecido ou fora da promoção/);
});

test("promoção vip 50: tetos por jogador (1 por item, 3 por pacote de fragmentos)", () => {
  assert.equal(promoCapFor(PROMO, "master_pack"), 1);
  assert.equal(promoCapFor(PROMO, "level_pack_p4"), 1);
  assert.equal(promoCapFor(PROMO, "vip_gear_roxo_fragmentos"), 3);
  assert.equal(promoCapFor(PROMO, "vip_gear_verde_fragmentos"), 3);
  assert.equal(promoCapFor(PROMO, "vip_gear_dourado_arma"), 1);
  assert.equal(promoCapFor(PROMO, "merlin_arquimago"), 1);
  assert.equal(promoCapFor(PROMO, "storm_rune"), 1);
  assert.equal(promoCapFor(PROMO, "nao_existe"), null);
  const snap = buildPriceSnapshot(PROMO, "master_pack", IN, "req-chave-123456");
  assert.equal(snap.chargedPrice, 199.5);
  assert.equal(snap.basePrice, 399);
  assert.equal(snap.promoId, PROMO_ID);
  assert.equal(snap.requestKey, "req-chave-123456");
  assert.throws(() => buildPriceSnapshot(PROMO, "master_pack", IN, ""), /requestKey obrigatório/);
});

test("promoção vip 50: preços BRL do JSON são os preços reais do catálogo de pacotes", () => {
  const packs = PROMO.items.brlPacks;
  assert.equal(packs.length, 9);
  for (const pack of packs.filter((p) => p.key.startsWith("level_pack_"))) {
    const phase = pack.key.replace("level_pack_", "").toUpperCase();
    const real = LEVEL_PACKS.find((p) => p.phase === phase);
    assert.ok(real, phase);
    assert.equal(pack.baseBrl, real.priceCents / 100, pack.key);
    assert.equal(pack.promoBrl, pack.baseBrl / 2, pack.key);
  }
  const master = packs.find((p) => p.key === "master_pack");
  assert.equal(master.baseBrl, 399);
  assert.equal(master.real, true);
});

test("promoção vip 50: migração 0061 cria tabelas, semeia a promoção e os 95 itens", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE purchase_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT, player_id INTEGER NOT NULL, kingdom_id INTEGER NOT NULL,
      product_kind TEXT NOT NULL, product_id INTEGER NOT NULL, product_name TEXT NOT NULL,
      price_brl REAL NOT NULL, currency TEXT NOT NULL DEFAULT 'BRL', gems_amount INTEGER NOT NULL DEFAULT 0,
      payment_method TEXT NOT NULL DEFAULT 'manual', payment_reference TEXT, request_key TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      reviewed_at TEXT, reviewed_by TEXT, UNIQUE (player_id, request_key)
    );
  `);
  db.exec(read("migrations/0061_vip_promotion_50.sql"));
  const promo = db.prepare("SELECT * FROM vip_promotions WHERE id='vip_launch_50_2026'").get();
  assert.equal(promo.status, "proposta");
  assert.equal(promo.discount_pct, 50);
  assert.equal(promo.starts_at, "2026-12-18T03:00:00Z");
  assert.equal(promo.ends_at, "2027-01-02T02:59:59Z");
  assert.equal(db.prepare("SELECT COUNT(*) AS c FROM vip_promo_items").get().c, 95);
  const master = db.prepare("SELECT * FROM vip_promo_items WHERE item_key='master_pack'").get();
  assert.deepEqual([master.currency, master.base_price, master.promo_price], ["brl", 399, 199.5]);
  // 'diamante' no JSON vira 'gems' no banco (o jogo chama gemas de Diamantes).
  const frag = db.prepare("SELECT * FROM vip_promo_items WHERE item_key='vip_gear_roxo_fragmentos'").get();
  assert.deepEqual([frag.currency, frag.base_price, frag.promo_price, frag.promo_cap], ["gems", 600, 300, 3]);
  const ouro = db.prepare("SELECT * FROM vip_promo_items WHERE item_key='vip_gear_verde_arma'").get();
  assert.deepEqual([ouro.currency, ouro.base_price, ouro.promo_price], ["ouro", 120000, 60000]);
  const cols = db.prepare("SELECT name FROM pragma_table_info('purchase_requests') WHERE name='price_snapshot'").all();
  assert.equal(cols.length, 1);
  // Segunda aplicação do seed não duplica (INSERT OR IGNORE + PK).
  // (O ALTER TABLE da migração roda uma só vez no D1; não é reexecutado.)
  const seedOnly = read("migrations/0061_vip_promotion_50.sql").split("\n").filter((l) => l.startsWith("INSERT OR IGNORE INTO vip_promo_items")).join("\n");
  db.exec(seedOnly);
  assert.equal(db.prepare("SELECT COUNT(*) AS c FROM vip_promo_items").get().c, 95);
});

test("promoção vip 50: Worker resolve o preço no servidor e congela o snapshot", async () => {
  const worker = await read("worker.js");
  assert.ok(worker.includes('import PROMO_CONFIG from "./promocao-vip-50.json" with { type: "json" }'));
  assert.ok(worker.includes('"/api/store/promo"'));
  assert.ok(worker.includes("vip_promotions WHERE status='ativa'"));
  assert.ok(worker.includes("resolveVipPrice(PROMO_CONFIG,promoKey,nowMs)"));
  assert.ok(worker.includes("buildPriceSnapshot(PROMO_CONFIG,promoKey,nowMs,requestKey)"));
  assert.ok(worker.includes("promoCapFor(PROMO_CONFIG,promoKey)"));
  assert.ok(worker.includes("PROMO_CAP_REACHED"));
  assert.ok(worker.includes("price_snapshot"));
  assert.ok(worker.includes("chargedPriceBrl"));
  assert.ok(worker.includes("INSERT INTO vip_promo_purchases(promo_id,player_id,item_key,qty)"));
  assert.ok(worker.includes("nunca se cobra preço inventado") || worker.includes("não se aplica — nunca se cobra preço inventado"));
});
