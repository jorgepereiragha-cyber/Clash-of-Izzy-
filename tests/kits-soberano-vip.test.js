import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { SKIN_BONUS_CAPS } from "../skin-catalog.js";
import { VIP_SOVEREIGN_KITS, vipShopView } from "../vip-shop-catalog.js";
import { VIP_SOVEREIGN_KIT_ART } from "../scripts/vip-showcase.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const size = async (path) => (await stat(new URL("../" + path, import.meta.url))).size;

test("4 kits Soberano com arte pintada própria, leve e única", async () => {
  assert.equal(VIP_SOVEREIGN_KITS.length, 4);
  assert.deepEqual(
    VIP_SOVEREIGN_KITS.map((k) => k.id),
    ["sovereign_kit_diamante", "sovereign_kit_ouro", "sovereign_kit_roxo", "sovereign_kit_prata"],
  );
  const art = VIP_SOVEREIGN_KITS.map((k) => VIP_SOVEREIGN_KIT_ART[k.id]);
  assert.equal(new Set(art).size, 4, "nenhuma arte duplicada");
  for (const path of art) {
    assert.match(path, /^\/assets\/art\/equipment\/izzy-kit-soberano-.+-vip\.webp$/);
    const bytes = await size(path.slice(1));
    assert.ok(bytes > 10000 && bytes < 260000, path + " leve: " + bytes);
  }
});

test("kits VIP: % dentro dos tetos reais, proposta sem cobrança", () => {
  const view = vipShopView();
  assert.equal(view.sovereignKits.length, 4);
  assert.equal(view.counts.sovereignKits, 4);
  assert.equal(view.purchaseAvailable, false);
  for (const kit of VIP_SOVEREIGN_KITS) {
    assert.equal(kit.source, "proposta", kit.id);
    assert.ok(kit.pieces.length >= 4, kit.id + " conjunto completo");
    assert.ok(kit.gemPrice >= 16000, kit.id + " preço valorizado em Diamantes");
    assert.match(kit.name, /de Eldoria/);
    assert.match(kit.title, /Clash of Izzy Oficial/);
    assert.match(kit.unlocks, /aguardando homologação/);
    for (const [key, cap] of Object.entries(SKIN_BONUS_CAPS)) {
      assert.ok(kit.bonuses[key] > 0 && kit.bonuses[key] <= cap, kit.id + " " + key + " no teto " + cap);
    }
  }
  const strongest = VIP_SOVEREIGN_KITS[0];
  assert.equal(strongest.id, "sovereign_kit_diamante");
  assert.equal(strongest.vipTier, 6);
  assert.equal(strongest.bonuses.attackPercent, SKIN_BONUS_CAPS.attackPercent);
});

test("ligação vitrine/cache: seção Kits Soberano, nome oficial, sem botão de compra", async () => {
  const [showcase, css, sw] = await Promise.all([
    read("scripts/vip-showcase.js"), read("styles/vip-showcase.css"), read("sw.js"),
  ]);
  assert.match(showcase, /Kits Soberano VIP/);
  assert.match(showcase, /VIP_SOVEREIGN_KIT_ART\[kit\.id\]/);
  assert.match(showcase, /sem poder aplicado e sem botão de compra até os gates/);
  assert.match(css, /\.vip-kit-art\{height:280px\}/);
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)?.[1]);
  assert.ok(version >= 150, "cache v150 ou acima: " + version);
  for (const kit of VIP_SOVEREIGN_KITS) {
    assert.ok(sw.includes('"' + VIP_SOVEREIGN_KIT_ART[kit.id] + '"'), kit.id + " no precache opcional");
  }
  const required = sw.match(/const required = \[(.*?)\];/)?.[1] || "";
  assert.doesNotMatch(required, /kit-soberano/, "arte fora do shell essencial");
});
