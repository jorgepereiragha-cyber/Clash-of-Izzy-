import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { VIP_MONSTER_PRIZES, vipShopView } from "../vip-shop-catalog.js";
import { VIP_MONSTER_PRIZE_ART } from "../scripts/vip-showcase.js";
import { MONSTER_PRIZE_ART, monsterPresentation } from "../scripts/monster-dragon-visual.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const bytes = (path) => readFile(new URL("../" + path, import.meta.url));

test("prêmios de monstro: 4 artes pintadas leves e únicas, recorte sem texto", async () => {
  assert.equal(VIP_MONSTER_PRIZES.length, 4);
  const hashes = new Set();
  for (const item of VIP_MONSTER_PRIZES) {
    const art = VIP_MONSTER_PRIZE_ART[item.id];
    assert.ok(art, "arte ligada: " + item.id);
    assert.equal(MONSTER_PRIZE_ART[item.id], art, "mesma arte no mapa e na vitrine: " + item.id);
    const path = art.replace(/^\//, "");
    const info = await stat(new URL("../" + path, import.meta.url));
    assert.ok(info.size > 5000 && info.size < 120000, "WebP leve: " + path + " " + info.size);
    hashes.add(createHash("sha256").update(await bytes(path)).digest("hex"));
  }
  assert.equal(hashes.size, 4, "zero arte duplicada");
});

test("prêmios de monstro: proposta rotulada, sem saque, uso nem cobrança", () => {
  const view = vipShopView();
  assert.equal(view.counts.monsterPrizes, 4);
  assert.equal(view.monsterPrizes, VIP_MONSTER_PRIZES);
  assert.equal(view.purchaseAvailable, false);
  for (const item of VIP_MONSTER_PRIZES) {
    assert.equal(item.source, "proposta");
    assert.equal(item.category, "Prêmios de monstro");
    assert.ok(item.gemPrice > 0, "preço proposta em Diamantes: " + item.id);
    assert.match(item.unlocks, /recompensa aguardando homologação/);
    assert.match(item.unlocks, /sem uso nem cobrança até os gates/);
  }
});

test("prêmios de monstro: alvo certo no mapa e vitrine/cache ligados", async () => {
  const common = monsterPresentation({ monster_key: "iron_boar", level: 3, hp: 10, max_hp: 10, x: 1, z: 2 });
  const elder = monsterPresentation({ monster_key: "frost_bear", level: 22, hp: 10, max_hp: 10, x: 1, z: 2 });
  const drake = monsterPresentation({ monster_key: "ember_drake", level: 22, hp: 10, max_hp: 10, x: 1, z: 2 });
  const apex = monsterPresentation({ monster_key: "ember_drake", level: 32, hp: 10, max_hp: 10, x: 1, z: 2 });
  assert.equal(common.prize.id, "trofeu_cacada");
  assert.equal(elder.prize.id, "presa_chefe");
  assert.equal(drake.prize.id, "escama_dragao");
  assert.equal(apex.prize.id, "bau_cacada");
  for (const view of [common, elder, drake, apex]) {
    assert.match(view.prize.note, /recompensa aguardando homologação, sem saque ativo/);
  }
  const preview = await read("scripts/world-monster-preview.js");
  assert.match(preview, /monster-prize/);
  assert.match(preview, /view\.prize\.art/);
  const showcase = await read("scripts/vip-showcase.js");
  assert.match(showcase, /Prêmios de Monstro/);
  assert.match(showcase, /sem uso, sem saque, sem poder aplicado e sem cobrança até os gates/);
  const sw = await read("sw.js");
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 172, "cache renumerado: v" + version);
  for (const item of VIP_MONSTER_PRIZES) {
    assert.ok(sw.includes(VIP_MONSTER_PRIZE_ART[item.id]), "precache opcional: " + item.id);
  }
  const required = sw.match(/const required = \[(.*?)\];/s)[1];
  assert.ok(!required.includes("izzy-premio-monstro-"), "fora do shell essencial");
});
