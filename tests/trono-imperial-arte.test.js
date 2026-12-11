import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { VIP_THRONE_ITEMS, vipShopView } from "../vip-shop-catalog.js";
import { VIP_THRONE_ART } from "../scripts/vip-showcase.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const bytes = (path) => readFile(new URL("../" + path, import.meta.url));

test("trono imperial: 4 artes pintadas leves e únicas, recorte sem texto", async () => {
  assert.equal(VIP_THRONE_ITEMS.length, 4);
  const hashes = new Set();
  for (const item of VIP_THRONE_ITEMS) {
    const art = VIP_THRONE_ART[item.id];
    assert.ok(art, "arte ligada: " + item.id);
    const path = art.replace(/^\//, "");
    const info = await stat(new URL("../" + path, import.meta.url));
    assert.ok(info.size > 5000 && info.size < 120000, "WebP leve: " + path + " " + info.size);
    hashes.add(createHash("sha256").update(await bytes(path)).digest("hex"));
  }
  assert.equal(hashes.size, 4, "zero arte duplicada");
});

test("trono imperial: % nos tetos reais, proposta sem uso nem cobrança", () => {
  const view = vipShopView();
  assert.equal(view.counts.throneItems, 4);
  assert.equal(view.throneItems, VIP_THRONE_ITEMS);
  assert.equal(view.purchaseAvailable, false);
  for (const item of VIP_THRONE_ITEMS) {
    assert.equal(item.source, "proposta");
    assert.equal(item.category, "Trono");
    assert.ok(item.gemPrice > 0, "preço proposta em Diamantes: " + item.id);
    assert.ok(item.bonuses.attackPercent <= 2.5, "ATQ no teto: " + item.id);
    assert.ok(item.bonuses.defensePercent <= 2.5, "DEF no teto: " + item.id);
    assert.ok(item.bonuses.healthPercent <= 2, "Vida no teto: " + item.id);
    assert.ok(item.bonuses.criticalChancePercent <= 0.75, "Crítico no teto: " + item.id);
    assert.match(item.unlocks, /sem uso nem cobrança até os gates/);
  }
});

test("trono imperial: painel do Lorde, vitrine e cache ligados", async () => {
  const kingdom = await read("kingdom.html");
  assert.match(kingdom, /Trono Imperial · Clash of Izzy Oficial/);
  for (const item of VIP_THRONE_ITEMS) {
    assert.ok(kingdom.includes(VIP_THRONE_ART[item.id]), "arte no painel do Lorde: " + item.id);
  }
  assert.match(kingdom, /sem uso, sem poder aplicado e sem cobrança até os gates/);
  const showcase = await read("scripts/vip-showcase.js");
  assert.match(showcase, /"Trono Imperial"/);
  assert.match(showcase, /sem uso, sem poder aplicado e sem cobrança até os gates/);
  const sw = await read("sw.js");
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 173, "cache renumerado: v" + version);
  for (const item of VIP_THRONE_ITEMS) {
    assert.ok(sw.includes(VIP_THRONE_ART[item.id]), "precache opcional: " + item.id);
  }
  const required = sw.match(/const required = \[(.*?)\];/s)[1];
  assert.ok(!required.includes("izzy-trono-"), "fora do shell essencial");
});
