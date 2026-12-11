import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { VIP_KINGDOM_ITEMS, vipShopView } from "../vip-shop-catalog.js";
import { VIP_KINGDOM_ITEM_ART } from "../scripts/vip-showcase.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const bytes = (path) => readFile(new URL("../" + path, import.meta.url));

test("15 itens do reino (Marcha genérico substituído pelos 4 aceleradores) com arte pintada leve e única, nenhum fora", async () => {
  const view = vipShopView();
  assert.equal(view.counts.kingdomItems, 15);
  assert.equal(view.kingdomItems.length, 15);
  const paths = VIP_KINGDOM_ITEMS.map((item) => VIP_KINGDOM_ITEM_ART[item.id]);
  assert.ok(paths.every(Boolean), "todo item tem arte ligada");
  assert.equal(new Set(paths).size, 15, "nenhuma arte duplicada");
  const hashes = new Set();
  for (const path of paths) {
    const data = await bytes(path.replace(/^\//, ""));
    assert.ok(data.length > 5000 && data.length < 120000, path + " leve: " + data.length);
    assert.equal(data.subarray(0, 4).toString("ascii"), "RIFF", path);
    assert.equal(data.subarray(8, 12).toString("ascii"), "WEBP", path);
    hashes.add(createHash("sha256").update(data).digest("hex"));
  }
  assert.equal(hashes.size, 15, "hashes únicos");
  for (const id of ["item_recursos", "item_escudo", "item_teleporte", "item_reconhecimento", "item_ataque", "item_defesa", "item_expansao", "item_vip", "item_chave_bau", "item_construtor", "item_exp_heroi", "item_moedas_ouro", "item_acel_pesquisa", "item_acel_treino", "item_acel_cura"]) {
    assert.ok(VIP_KINGDOM_ITEMS.some((item) => item.id === id), id);
  }
  assert.equal(view.counts.marchAccelerators, 4, "marcha nos 4 aceleradores, sem duplicar");
});

test("% normalizados aos tetos reais, economia valorizada, sem cobrança", () => {
  const view = vipShopView();
  assert.equal(view.purchaseAvailable, false);
  for (const item of VIP_KINGDOM_ITEMS) {
    assert.equal(item.source, "proposta", item.id);
    assert.ok(item.gemPrice > 0, item.id + " preço em Diamantes como proposta");
    assert.ok(item.bonuses.attackPercent <= 2.5, item.id + " ATQ no teto");
    assert.ok(item.bonuses.defensePercent <= 2.5, item.id + " DEF no teto");
    assert.ok(item.bonuses.healthPercent <= 2, item.id + " Vida no teto");
    assert.ok(item.bonuses.criticalChancePercent <= 0.75, item.id + " Crítico no teto");
    assert.ok(item.bonuses.marchSpeedPercent <= 0.8, item.id + " Marcha no teto");
    assert.match(item.unlocks, /sem uso nem poder aplicado/);
  }
  const ataque = VIP_KINGDOM_ITEMS.find((item) => item.id === "item_ataque");
  const defesa = VIP_KINGDOM_ITEMS.find((item) => item.id === "item_defesa");
  // Ataque/Defesa: bônus temporário de item, fora do teto permanente.
  assert.equal(ataque.bonuses.attackPercent, 0, "sem bônus permanente de ataque");
  assert.equal(defesa.bonuses.defensePercent, 0, "sem bônus permanente de defesa");
  assert.deepEqual({ ...ataque.temporaryBonus }, { kind: "temporario", attackPercent: 25, durationHours: 1, stackable: false });
  assert.deepEqual({ ...defesa.temporaryBonus }, { kind: "temporario", defensePercent: 30, durationHours: 1, stackable: false });
  assert.match(ataque.effect, /ATQ \+25% TEMPORÁRIO por 1 hora, não acumulável/);
  assert.match(defesa.effect, /DEF \+30% TEMPORÁRIO por 1 hora, não acumulável/);
  const ouro = VIP_KINGDOM_ITEMS.find((item) => item.id === "item_moedas_ouro");
  assert.match(ouro.effect, /sem ouro ilimitado/);
});

test("vitrine ligada, cache acima do vigente e fora do shell essencial", async () => {
  const showcase = await read("scripts/vip-showcase.js");
  assert.match(showcase, /Itens do Reino VIP/);
  assert.match(showcase, /VIP_KINGDOM_ITEM_ART\[item\.id\]/);
  assert.match(showcase, /sem uso, sem poder aplicado e sem botão de compra até os gates/);
  assert.match(showcase, /TEMPORÁRIO por/);
  assert.match(showcase, /não acumulável/);
  const sw = await read("sw.js");
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 183, "cache v" + version);
  for (const path of Object.values(VIP_KINGDOM_ITEM_ART)) {
    assert.ok(sw.includes('"' + path + '"'), path + " no precache opcional");
  }
  const required = sw.match(/const required = \[(.*?)\];/s)[1];
  assert.ok(!required.includes("izzy-item-"), "fora do shell essencial");
});
