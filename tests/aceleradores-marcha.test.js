import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { VIP_MARCH_ACCELERATORS, vipShopView } from "../vip-shop-catalog.js";
import { VIP_MARCH_ACCELERATOR_ART } from "../scripts/vip-showcase.js";
import { ITEM_PRESENTATION, classifyItem } from "../scripts/rewards-backpack.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const bytes = (path) => readFile(new URL("../" + path, import.meta.url));

test("aceleradores de marcha: 4 artes leves e únicas", async () => {
  assert.equal(VIP_MARCH_ACCELERATORS.length, 4);
  const hashes = new Set();
  for (const item of VIP_MARCH_ACCELERATORS) {
    const art = VIP_MARCH_ACCELERATOR_ART[item.id];
    assert.ok(art, "arte ligada: " + item.id);
    const path = art.replace(/^\//, "");
    const info = await stat(new URL("../" + path, import.meta.url));
    assert.ok(info.size > 5000 && info.size < 120000, "WebP leve: " + path + " " + info.size);
    hashes.add(createHash("sha256").update(await bytes(path)).digest("hex"));
  }
  assert.equal(hashes.size, 4, "zero arte duplicada");
});

test("aceleradores de marcha: evolução em 4 níveis dentro do teto +0,80%, proposta sem cobrança", () => {
  const view = vipShopView();
  assert.equal(view.counts.marchAccelerators, 4);
  assert.equal(view.purchaseAvailable, false);
  assert.deepEqual(VIP_MARCH_ACCELERATORS.map((i) => i.bonuses.marchSpeedPercent), [0.2, 0.4, 0.6, 0.8]);
  for (const item of VIP_MARCH_ACCELERATORS) {
    assert.equal(item.source, "proposta");
    assert.ok(item.bonuses.marchSpeedPercent <= 0.8, "teto real de marcha: " + item.id);
    assert.ok(item.gemPrice > 0, "preço em Diamantes como proposta: " + item.id);
    assert.match(item.unlocks, /sem uso nem cobrança até os gates/);
  }
});

test("aceleradores de marcha: mochila Acelerar, vitrine e cache ligados fora do shell essencial", async () => {
  for (const item of VIP_MARCH_ACCELERATORS) {
    assert.equal(ITEM_PRESENTATION[item.id].art, VIP_MARCH_ACCELERATOR_ART[item.id]);
    const classified = classifyItem(item.id);
    assert.equal(classified.category, "acelerar");
    assert.equal(classified.art, VIP_MARCH_ACCELERATOR_ART[item.id]);
  }
  const showcase = await read("scripts/vip-showcase.js");
  assert.match(showcase, /Aceleradores de Marcha/);
  assert.match(showcase, /sem poder aplicado e sem botão de compra até os gates/);
  const sw = await read("sw.js");
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 182, "cache acima do vigente: v" + version);
  for (const item of VIP_MARCH_ACCELERATORS) assert.ok(sw.includes(VIP_MARCH_ACCELERATOR_ART[item.id]), "precache opcional: " + item.id);
  assert.doesNotMatch(sw, /required = \[[^\]]*izzy-acelerador-marcha/, "fora do shell essencial");
});
