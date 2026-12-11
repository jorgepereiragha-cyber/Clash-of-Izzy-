import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { VIP_ALLIANCE_ITEMS, VIP_BALANCE_CAPS, vipShopView } from "../vip-shop-catalog.js";
import { VIP_ALLIANCE_ART } from "../scripts/vip-showcase.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const bytes = (path) => readFile(new URL("../" + path, import.meta.url));

test("aliança: 4 artes pintadas leves e únicas, recorte sem texto", async () => {
  assert.equal(VIP_ALLIANCE_ITEMS.length, 4);
  const hashes = new Set();
  for (const item of VIP_ALLIANCE_ITEMS) {
    const art = VIP_ALLIANCE_ART[item.id];
    assert.ok(art, "arte ligada: " + item.id);
    const path = art.replace(/^\//, "");
    const info = await stat(new URL("../" + path, import.meta.url));
    assert.ok(info.size > 5000 && info.size < 120000, "WebP leve: " + path + " " + info.size);
    hashes.add(createHash("sha256").update(await bytes(path)).digest("hex"));
  }
  assert.equal(hashes.size, 4, "zero arte duplicada");
});

test("aliança: % nos tetos reais rotulados, proposta sem uso nem cobrança", () => {
  const view = vipShopView();
  assert.equal(view.counts.allianceItems, 4);
  assert.equal(view.allianceItems, VIP_ALLIANCE_ITEMS);
  assert.equal(view.purchaseAvailable, false);
  for (const item of VIP_ALLIANCE_ITEMS) {
    assert.equal(item.source, "proposta");
    assert.equal(item.category, "Aliança");
    assert.ok(item.gemPrice > 0, "preço proposta em Diamantes: " + item.id);
    assert.ok(item.bonuses.attackPercent <= VIP_BALANCE_CAPS.attackPercent, "ATQ no teto: " + item.id);
    assert.ok(item.bonuses.defensePercent <= VIP_BALANCE_CAPS.defensePercent, "DEF no teto: " + item.id);
    assert.ok(item.bonuses.healthPercent <= VIP_BALANCE_CAPS.healthPercent, "Vida no teto: " + item.id);
    assert.ok(item.bonuses.criticalChancePercent <= VIP_BALANCE_CAPS.criticalChancePercent, "Crítico no teto: " + item.id);
    assert.match(item.unlocks, /sem uso nem cobrança até os gates/);
  }
});

test("aliança: tela da aliança/território e vitrine mostram a mesma arte; cache fora do essencial", async () => {
  const alliance = await read("alliance.html");
  assert.match(alliance, /Forte e símbolos da aliança/);
  assert.match(alliance, /sem poder aplicado e sem cobrança até os gates/);
  for (const item of VIP_ALLIANCE_ITEMS) {
    assert.ok(alliance.includes(VIP_ALLIANCE_ART[item.id]), "arte na tela da aliança: " + item.id);
    assert.ok(alliance.includes(item.name), "nome próprio na tela: " + item.id);
  }
  const showcase = await read("scripts/vip-showcase.js");
  assert.match(showcase, /Forte e Símbolos da Aliança/);
  assert.match(showcase, /sem uso, sem poder aplicado e sem cobrança até os gates/);
  const sw = await read("sw.js");
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 171, "cache renumerado: v" + version);
  for (const item of VIP_ALLIANCE_ITEMS) {
    assert.ok(sw.includes(VIP_ALLIANCE_ART[item.id]), "precache opcional: " + item.id);
  }
  const required = sw.match(/const required = \[(.*?)\];/s)[1];
  assert.ok(!required.includes("izzy-alianca-"), "fora do shell essencial");
});
