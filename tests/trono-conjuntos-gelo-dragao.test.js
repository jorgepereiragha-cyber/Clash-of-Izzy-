import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { VIP_THRONE_ITEMS, VIP_THRONE_SET_ITEMS, vipShopView } from "../vip-shop-catalog.js";
import { VIP_THRONE_ART, VIP_THRONE_SET_ART } from "../scripts/vip-showcase.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const bytes = (path) => readFile(new URL("../" + path, import.meta.url));

test("conjuntos do trono: 8 artes pintadas leves e únicas, sem duplicar o Imperial", async () => {
  assert.equal(VIP_THRONE_SET_ITEMS.length, 8);
  assert.equal(VIP_THRONE_ITEMS.length, 4, "Imperial já aplicado, sem duplicar");
  const hashes = new Set();
  for (const art of Object.values(VIP_THRONE_ART)) {
    hashes.add(createHash("sha256").update(await bytes(art.replace(/^\//, ""))).digest("hex"));
  }
  for (const item of VIP_THRONE_SET_ITEMS) {
    const art = VIP_THRONE_SET_ART[item.id];
    assert.ok(art, "arte ligada: " + item.id);
    const path = art.replace(/^\//, "");
    const info = await stat(new URL("../" + path, import.meta.url));
    assert.ok(info.size > 5000 && info.size < 120000, "WebP leve: " + path + " " + info.size);
    hashes.add(createHash("sha256").update(await bytes(path)).digest("hex"));
  }
  assert.equal(hashes.size, 12, "zero arte duplicada entre Imperial, Gelo e Dragão");
  const categories = new Set(VIP_THRONE_SET_ITEMS.map((i) => i.category));
  assert.deepEqual([...categories].sort(), ["Trono de Gelo", "Trono do Dragão"]);
});

test("conjuntos do trono: % nos tetos reais, proposta sem uso nem cobrança", () => {
  const view = vipShopView();
  assert.equal(view.counts.throneSetItems, 8);
  assert.equal(view.throneSetItems, VIP_THRONE_SET_ITEMS);
  assert.equal(view.purchaseAvailable, false);
  for (const item of VIP_THRONE_SET_ITEMS) {
    assert.equal(item.source, "proposta");
    assert.ok(item.gemPrice > 0, "preço proposta em Diamantes: " + item.id);
    assert.ok(item.bonuses.attackPercent <= 2.5, "ATQ no teto: " + item.id);
    assert.ok(item.bonuses.defensePercent <= 2.5, "DEF no teto: " + item.id);
    assert.ok(item.bonuses.healthPercent <= 2, "Vida no teto: " + item.id);
    assert.ok(item.bonuses.criticalChancePercent <= 0.75, "Crítico no teto: " + item.id);
    assert.match(item.unlocks, /sem uso nem cobrança até os gates/);
  }
});

test("conjuntos do trono: vitrine e cache ligados, fora do shell essencial", async () => {
  const showcase = await read("scripts/vip-showcase.js");
  assert.match(showcase, /"Conjuntos do Trono VIP"/);
  assert.match(showcase, /sem uso, sem poder aplicado e sem cobrança até os gates/);
  const sw = await read("sw.js");
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 174, "cache renumerado: v" + version);
  for (const item of VIP_THRONE_SET_ITEMS) {
    assert.ok(sw.includes(VIP_THRONE_SET_ART[item.id]), "precache opcional: " + item.id);
  }
  const required = sw.match(/const required = \[(.*?)\];/s)[1];
  assert.ok(!required.includes("izzy-trono-"), "fora do shell essencial");
});
