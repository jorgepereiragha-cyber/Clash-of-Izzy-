import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { VIP_TREASURE_CHESTS, EQUIPMENT_CURRENCIES, vipShopView } from "../vip-shop-catalog.js";
import { VIP_TREASURE_CHEST_ART } from "../scripts/vip-showcase.js";
import { CURRENCY_ART, ITEM_PRESENTATION, classifyItem, backpackItems, rewardParts } from "../scripts/rewards-backpack.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const bytes = (path) => readFile(new URL("../" + path, import.meta.url));

test("baús: 2 artes pintadas leves e únicas, recorte limpo sem rótulo", async () => {
  assert.equal(VIP_TREASURE_CHESTS.length, 2);
  const hashes = new Set();
  for (const item of VIP_TREASURE_CHESTS) {
    const art = VIP_TREASURE_CHEST_ART[item.id];
    assert.ok(art, "arte ligada: " + item.id);
    const path = art.replace(/^\//, "");
    const info = await stat(new URL("../" + path, import.meta.url));
    assert.ok(info.size > 5000 && info.size < 120000, "WebP leve: " + path + " " + info.size);
    hashes.add(createHash("sha256").update(await bytes(path)).digest("hex"));
  }
  assert.equal(hashes.size, 2, "zero arte duplicada");
});

test("baús: arte oficial das moedas, quantidade fixa e sem ilimitado nem cobrança", () => {
  const view = vipShopView();
  assert.equal(view.counts.treasureChests, 2);
  assert.equal(view.purchaseAvailable, false);
  const byId = Object.fromEntries(VIP_TREASURE_CHESTS.map((item) => [item.id, item]));
  assert.equal(byId.bau_diamantes.contract, "gems");
  assert.equal(byId.bau_ouro.contract, "gold");
  assert.equal(EQUIPMENT_CURRENCIES.diamante.art, VIP_TREASURE_CHEST_ART.bau_diamantes);
  assert.equal(EQUIPMENT_CURRENCIES.ouro.art, VIP_TREASURE_CHEST_ART.bau_ouro);
  assert.equal(CURRENCY_ART.gems, VIP_TREASURE_CHEST_ART.bau_diamantes);
  assert.equal(CURRENCY_ART.gold, VIP_TREASURE_CHEST_ART.bau_ouro);
  for (const item of VIP_TREASURE_CHESTS) {
    assert.equal(item.source, "proposta");
    assert.equal(item.gemPrice, undefined, "sem preço/cobrança: " + item.id);
    assert.match(item.amountLabel, /Quantidade fixa/);
    assert.match(item.unlocks, /sem .*cobrança até os gates/);
  }
  assert.match(byId.bau_ouro.unlocks, /sem ouro ilimitado/);
});

test("baús: mochila e recompensa mostram a arte; vitrine/cache ligados", async () => {
  for (const item of VIP_TREASURE_CHESTS) {
    assert.equal(ITEM_PRESENTATION[item.id].art, VIP_TREASURE_CHEST_ART[item.id]);
    assert.equal(classifyItem(item.id).art, VIP_TREASURE_CHEST_ART[item.id]);
  }
  const items = backpackItems({ shop: { inventory: [{ item_id: "bau_ouro", quantity: 1 }], items: {} } });
  assert.equal(items[0].art, "/assets/art/items/izzy-bau-ouro.webp");
  const parts = rewardParts({ gems: 500 });
  assert.equal(parts[0].art, "/assets/art/items/izzy-bau-diamantes.webp");

  const showcase = await read("scripts/vip-showcase.js");
  assert.match(showcase, /Baús de Tesouro/);
  assert.match(showcase, /sem ouro ilimitado/);
  const sw = await read("sw.js");
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 169, "cache acima do vigente: v" + version);
  for (const item of VIP_TREASURE_CHESTS) assert.ok(sw.includes(VIP_TREASURE_CHEST_ART[item.id]), "precache opcional: " + item.id);
  assert.doesNotMatch(sw, /required = \[[^\]]*izzy-bau-/, "fora do shell essencial");
});
