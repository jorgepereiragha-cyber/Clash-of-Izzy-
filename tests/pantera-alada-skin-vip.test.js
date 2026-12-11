import test from "node:test";
import assert from "node:assert/strict";
import { readFile, access, stat } from "node:fs/promises";
import { VIP_BEAST_ART, priceLabel, sourceLabel } from "../scripts/vip-showcase.js";
import { vipShopView, VIP_SALES_LOCK, VIP_BALANCE_CAPS } from "../vip-shop-catalog.js";
import { SKIN_BONUS_CAPS } from "../skin-catalog.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("pantera alada vira skin VIP de fera na vitrine somente leitura", async () => {
  const view = vipShopView();
  assert.equal(view.purchaseAvailable, false);
  assert.equal(VIP_SALES_LOCK.enabled, false);
  assert.equal(view.beastSkins.length, 5);
  assert.equal(view.counts.beastSkins, 5);
  for (const skin of view.beastSkins) {
    assert.equal(skin.rarity, "dourado");
    assert.equal(skin.source, "proposta");
    assert.match(skin.name, /Pantera Alada|Fera do Juízo|Guardião Blindado/);
    assert.match(skin.title, /Clash of Izzy Oficial/);
    assert.match(priceLabel(skin), /Diamantes · proposta/);
    assert.match(sourceLabel(skin), /aguardando homologação/);
    const art = VIP_BEAST_ART[skin.id];
    assert.ok(art?.startsWith("/assets/art/pets/izzy-"), skin.id);
    await access(new URL(".." + art, import.meta.url));
    const info = await stat(new URL(".." + art, import.meta.url));
    assert.ok(info.size > 10000 && info.size < 250000, art + " leve: " + info.size);
  }
});

test("bônus desenhados dentro dos tetos reais de skin, sem poder aplicado", () => {
  assert.deepEqual({ ...VIP_BALANCE_CAPS, dragonBonusCap: undefined, heroCombatBandGold: undefined, forbidden: undefined },
    { ...SKIN_BONUS_CAPS, dragonBonusCap: undefined, heroCombatBandGold: undefined, forbidden: undefined });
  for (const skin of vipShopView().beastSkins) {
    for (const [key, cap] of Object.entries(SKIN_BONUS_CAPS)) {
      assert.ok(skin.bonuses[key] > 0 && skin.bonuses[key] <= cap, skin.id + " " + key);
    }
  }
});

test("ligação na Loja VIP, nome oficial, sem botão de compra e cache v145+", async () => {
  const [showcase, css, sw, market] = await Promise.all([
    read("scripts/vip-showcase.js"), read("styles/vip-showcase.css"), read("sw.js"), read("market.html"),
  ]);
  assert.match(showcase, /Skins VIP de fera/);
  assert.match(showcase, /sem poder aplicado e sem botão de compra até os gates/);
  assert.doesNotMatch(showcase, /<button|createElement\("button"\)/);
  assert.match(css, /\.vip-beast-art\{height:220px\}/);
  assert.match(css, /\.vip-rarity-gold[^{]*\{[^}]*#f5b301/);
  assert.match(market, /Loja VIP · Clash of Izzy Oficial/);
  const cache = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(cache >= 145, "cache " + cache);
  assert.ok(sw.includes("/assets/art/pets/izzy-pantera-alada-vip.webp"));
  assert.ok(sw.includes("/assets/art/pets/izzy-pantera-alada-blindada-vip.webp"));
  assert.ok(sw.includes("/assets/art/pets/izzy-fera-juizo-vip.webp"));
  assert.ok(sw.includes("/assets/art/pets/izzy-fera-juizo-sombria-vip.webp"));
  assert.ok(sw.includes("/assets/art/pets/izzy-guardiao-blindado-vip.webp"));
  assert.ok(sw.includes("/assets/art/castle/izzy-castelo-guardiao-alado-vip.webp"));
  // Arte fora do shell essencial: imagem nunca bloqueia a instalação.
  assert.doesNotMatch(sw.match(/required = \[[^\]]*\]/)[0], /pantera|fera-juizo|guardiao/);
});
