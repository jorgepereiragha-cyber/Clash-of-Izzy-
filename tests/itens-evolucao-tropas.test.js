import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { VIP_TROOP_EVOLUTION_ITEMS, vipShopView } from "../vip-shop-catalog.js";
import { VIP_TROOP_EVOLUTION_ART } from "../scripts/vip-showcase.js";
import { TROOP_EVOLUTION_ITEMS } from "../scripts/troop-evolution.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const bytes = (path) => readFile(new URL("../" + path, import.meta.url));

test("evolução de tropas: 4 artes pintadas leves e únicas, recorte sem texto", async () => {
  assert.equal(VIP_TROOP_EVOLUTION_ITEMS.length, 4);
  const hashes = new Set();
  for (const item of VIP_TROOP_EVOLUTION_ITEMS) {
    const art = VIP_TROOP_EVOLUTION_ART[item.id];
    assert.ok(art, "arte ligada: " + item.id);
    const path = art.replace(/^\//, "");
    const info = await stat(new URL("../" + path, import.meta.url));
    assert.ok(info.size > 5000 && info.size < 120000, "WebP leve: " + path + " " + info.size);
    hashes.add(createHash("sha256").update(await bytes(path)).digest("hex"));
  }
  assert.equal(hashes.size, 4, "zero arte duplicada");
});

test("evolução de tropas: proposta rotulada, preço em Diamantes, sem uso nem cobrança", () => {
  const view = vipShopView();
  assert.equal(view.counts.troopEvolutionItems, 4);
  assert.equal(view.troopEvolutionItems, VIP_TROOP_EVOLUTION_ITEMS);
  assert.equal(view.purchaseAvailable, false);
  for (const item of VIP_TROOP_EVOLUTION_ITEMS) {
    assert.equal(item.source, "proposta");
    assert.equal(item.category, "Evolução de tropas");
    assert.ok(item.gemPrice > 0, "preço proposta em Diamantes: " + item.id);
    assert.match(item.unlocks, /sem uso nem cobrança até os gates/);
    assert.equal(item.bonuses, undefined, "sem poder aplicado: " + item.id);
  }
});

test("evolução de tropas: painel e vitrine mostram a mesma arte; cache fora do essencial", async () => {
  assert.equal(TROOP_EVOLUTION_ITEMS.length, 4);
  for (const item of TROOP_EVOLUTION_ITEMS) {
    assert.equal(item.src, VIP_TROOP_EVOLUTION_ART[item.id]);
    assert.match(item.note, /sem uso até os gates/);
  }
  const panel = await read("scripts/troop-evolution.js");
  assert.match(panel, /Itens de evolução de tropas/);
  assert.match(panel, /evolutionItemsGallery\(\)/);
  const showcase = await read("scripts/vip-showcase.js");
  assert.match(showcase, /Itens de Evolução de Tropas/);
  assert.match(showcase, /sem uso, sem poder aplicado e sem cobrança até os gates/);
  const sw = await read("sw.js");
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 170, "cache renumerado: v" + version);
  for (const item of VIP_TROOP_EVOLUTION_ITEMS) {
    assert.ok(sw.includes(VIP_TROOP_EVOLUTION_ART[item.id]), "precache opcional: " + item.id);
  }
  const required = sw.match(/const required = \[(.*?)\];/s)[1];
  assert.ok(!required.includes("izzy-item-"), "fora do shell essencial");
});
