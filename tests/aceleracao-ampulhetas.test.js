import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { VIP_SPEEDUPS, vipShopView } from "../vip-shop-catalog.js";
import { VIP_SPEEDUP_ART } from "../scripts/vip-showcase.js";
import { ITEM_PRESENTATION, classifyItem, backpackItems } from "../scripts/rewards-backpack.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const bytes = (path) => readFile(new URL("../" + path, import.meta.url));

test("ampulhetas: 4 artes leves e únicas, selo próprio em português", async () => {
  assert.equal(VIP_SPEEDUPS.length, 4);
  const hashes = new Set();
  for (const item of VIP_SPEEDUPS) {
    const art = VIP_SPEEDUP_ART[item.id];
    assert.ok(art, "arte ligada: " + item.id);
    const path = art.replace(/^\//, "");
    const info = await stat(new URL("../" + path, import.meta.url));
    assert.ok(info.size > 5000 && info.size < 120000, "WebP leve: " + path + " " + info.size);
    hashes.add(createHash("sha256").update(await bytes(path)).digest("hex"));
  }
  assert.equal(hashes.size, 4, "zero arte duplicada");
});

test("ampulhetas: 8h/24h reais do servidor, 12h/3 dias proposta sem cobrança", () => {
  const view = vipShopView();
  assert.equal(view.counts.speedups, 4);
  assert.equal(view.purchaseAvailable, false);
  const byId = Object.fromEntries(VIP_SPEEDUPS.map((item) => [item.id, item]));
  assert.equal(byId.acc_8h.source, "real");
  assert.equal(byId.acc_8h.seconds, 28800);
  assert.equal(byId.acc_8h.gemPrice, 200);
  assert.equal(byId.acc_1d.source, "real");
  assert.equal(byId.acc_1d.seconds, 86400);
  assert.equal(byId.acc_1d.gemPrice, 400);
  assert.equal(byId.acc_12h.source, "proposta");
  assert.equal(byId.acc_12h.seconds, 43200);
  assert.equal(byId.acc_3d.source, "proposta");
  assert.equal(byId.acc_3d.seconds, 259200);
  for (const item of VIP_SPEEDUPS) {
    assert.match(item.name, /Ampulheta de Aceleração/);
    assert.ok(item.gemPrice > 0, "preço em Diamantes como proposta: " + item.id);
  }
});

test("ampulhetas: mochila mostra arte na categoria Acelerar e vitrine/cache ligados", async () => {
  for (const item of VIP_SPEEDUPS) {
    assert.equal(ITEM_PRESENTATION[item.id].art, VIP_SPEEDUP_ART[item.id]);
    const classified = classifyItem(item.id);
    assert.equal(classified.category, "acelerar");
    assert.equal(classified.art, VIP_SPEEDUP_ART[item.id]);
  }
  const items = backpackItems({ shop: { inventory: [{ item_id: "acc_8h", quantity: 2 }], items: {} } });
  assert.equal(items.length, 1);
  assert.equal(items[0].art, "/assets/art/items/izzy-aceleracao-8h.webp");

  const showcase = await read("scripts/vip-showcase.js");
  assert.match(showcase, /Ampulhetas de Aceleração/);
  assert.match(showcase, /sem uso nem cobrança até os gates/);
  const backpack = await read("scripts/rewards-backpack.js");
  assert.match(backpack, /coi-item-art/);
  const sw = await read("sw.js");
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 168, "cache acima do vigente: v" + version);
  for (const item of VIP_SPEEDUPS) assert.ok(sw.includes(VIP_SPEEDUP_ART[item.id]), "precache opcional: " + item.id);
  assert.doesNotMatch(sw, /required = \[[^\]]*izzy-aceleracao/, "fora do shell essencial");
});
