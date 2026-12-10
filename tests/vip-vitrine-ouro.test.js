import test from "node:test";
import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";
import {
  VIP_BANNER_ART,
  VIP_HERO_ART,
  VIP_DRAGON_ART,
  VIP_CASTLE_ART,
  VIP_EQUIPMENT_ART,
  PRESTIGE_LADDER,
  heroArt,
  priceLabel,
  sourceLabel,
  thresholdLines,
} from "../scripts/vip-showcase.js";
import { vipShopView, VIP_SALES_LOCK } from "../vip-shop-catalog.js";
import { CASTLE_VIP_GEM_COSTS, getCastleVipBonuses } from "../castle-vip.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const exists = async (path) => {
  await access(new URL(".." + path, import.meta.url));
  return true;
};

test("vitrine VIP completa: heróis, equipamentos, castelos, dragões e conjuntos do catálogo", () => {
  const view = vipShopView();
  assert.equal(view.purchaseAvailable, false);
  assert.equal(VIP_SALES_LOCK.enabled, false);
  assert.equal(view.heroes.length, 35);
  assert.equal(view.equipment.length, 24);
  assert.equal(view.castleSkins.length, 5);
  assert.equal(view.dragons.length, 6);
  assert.equal(view.skinSets.length, 4);
  assert.equal(view.tiers.length, 6);
});

test("arte pintada existe e herói sem retrato cai em placa honesta", async () => {
  const view = vipShopView();
  await exists(VIP_BANNER_ART);
  for (const art of [...Object.values(VIP_HERO_ART), ...Object.values(VIP_DRAGON_ART),
    ...Object.values(VIP_CASTLE_ART), ...Object.values(VIP_EQUIPMENT_ART)]) {
    await exists(art);
  }
  const painted = view.heroes.filter((hero) => heroArt(hero));
  const missing = view.heroes.filter((hero) => !heroArt(hero));
  assert.equal(painted.length, 28);
  assert.deepEqual(missing.map((hero) => hero.key).sort(), [
    "amun_ra_solar", "eldoria_gold_40", "eldoria_gold_42", "eldoria_gold_46",
    "eldoria_purple_28", "eldoria_purple_29", "eldoria_purple_34",
  ]);
  for (const hero of painted) await exists(heroArt(hero));
  for (const dragon of view.dragons) assert.ok(VIP_DRAGON_ART[dragon.key], dragon.key);
  for (const skin of view.castleSkins) assert.ok(VIP_CASTLE_ART[skin.id], skin.id);
});

test("preço em Diamantes/Ouro como proposta e fonte rotulada, sem inventar poder", () => {
  const view = vipShopView();
  for (const hero of view.heroes) assert.match(priceLabel(hero), /Diamantes · proposta$/);
  for (const item of view.equipment) {
    assert.match(priceLabel(item), /(Diamantes|de Ouro) · proposta$/);
    if (item.slot !== "fragmentos") assert.match(item.bonus, /%/);
  }
  for (const skin of view.castleSkins) {
    assert.equal(skin.bonus, "somente visual");
    assert.match(priceLabel(skin), /Diamantes · proposta$/);
  }
  assert.equal(sourceLabel({ source: "real" }), "Catálogo real do jogo");
  assert.match(sourceLabel({ source: "proposta" }), /aguardando homologação/);
  for (const set of view.skinSets) {
    for (const line of thresholdLines(set)) assert.match(line.bonuses, /\+[\d,]+%/);
  }
});

test("Prestígio P1–P7 espelha castle-vip.js sem divergência", () => {
  assert.deepEqual(PRESTIGE_LADDER.map((step) => step.gemCost), [...CASTLE_VIP_GEM_COSTS]);
  for (const step of PRESTIGE_LADDER) {
    const bonuses = getCastleVipBonuses(step.level);
    assert.equal(step.productionPercent, bonuses.productionPercent);
    assert.equal(step.attackPercent, bonuses.attackPercent);
    assert.equal(step.defensePercent, bonuses.defensePercent);
  }
});

test("ligação na Loja VIP, nome oficial, sem emoji, sem botão de compra e cache novo", async () => {
  const [market, marketJs, showcase, css, sw] = await Promise.all([
    read("market.html"), read("market.js"), read("scripts/vip-showcase.js"),
    read("styles/vip-showcase.css"), read("sw.js"),
  ]);
  assert.match(market, /Loja VIP · Clash of Izzy Oficial/);
  assert.match(market, /renderVipShowcase/);
  assert.match(market, /styles\/vip-showcase\.css/);
  assert.doesNotMatch(market, /Vitrine — nenhuma compra disponível/);
  assert.match(showcase, /Vitrine · vendas desligadas/);
  assert.match(showcase, /sem botão de compra/);
  assert.doesNotMatch(showcase, /createElement\("button"\)|COMPRAR|Comprar agora/);
  const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  assert.doesNotMatch(showcase, emoji);
  assert.doesNotMatch(marketJs, emoji);
  assert.match(marketJs, /portrait_webp/);
  assert.match(marketJs, /market-hero-art/);
  assert.match(css, /vip-rarity-gold/);
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 136, "cache v" + version);
  assert.match(sw, /\/scripts\/vip-showcase\.js/);
  assert.match(sw, /\/styles\/vip-showcase\.css/);
});
