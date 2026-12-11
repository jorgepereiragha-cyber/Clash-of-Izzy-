import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { SKIN_BONUS_CAPS } from "../skin-catalog.js";
import { VIP_ABYSS_COLLECTION, VIP_EPIC_EQUIPMENT, vipShopView } from "../vip-shop-catalog.js";
import { VIP_ABYSS_COLLECTION_ART, VIP_EPIC_EQUIPMENT_ART } from "../scripts/vip-showcase.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const size = async (path) => (await stat(new URL("../" + path, import.meta.url))).size;

test("12 artes da Coleção Abismo Violeta: novas, leves e sem duplicar épicos", async () => {
  assert.equal(VIP_ABYSS_COLLECTION.length, 12);
  const art = VIP_ABYSS_COLLECTION.map((item) => VIP_ABYSS_COLLECTION_ART[item.id]);
  assert.equal(new Set(art).size, 12, "nenhuma arte duplicada na coleção");
  const epicArt = new Set(Object.values(VIP_EPIC_EQUIPMENT_ART));
  for (const path of art) {
    assert.match(path, /^\/assets\/art\/equipment\/izzy-abismo-violeta-.+-vip\.webp$/);
    assert.ok(!epicArt.has(path), path + " não duplica equipamento épico já aplicado");
    const bytes = await size(path.slice(1));
    assert.ok(bytes > 10000 && bytes < 260000, path + " leve: " + bytes);
  }
  const categories = Object.groupBy(VIP_ABYSS_COLLECTION, (item) => item.category);
  assert.equal(categories["Equipamento"].length, 5);
  assert.equal(categories["Skin de personagem"].length, 3);
  assert.equal(categories["Skin de monstro"].length, 3);
  assert.equal(categories["Conjunto completo"].length, 1);
  assert.equal(VIP_EPIC_EQUIPMENT.length, 8, "épicos anteriores preservados");
});

test("coleção VIP: % nos tetos reais, Diamantes como proposta, sem cobrança", () => {
  const view = vipShopView();
  assert.equal(view.abyssCollection.length, 12);
  assert.equal(view.counts.abyssCollection, 12);
  assert.equal(view.purchaseAvailable, false);
  for (const item of VIP_ABYSS_COLLECTION) {
    assert.equal(item.source, "proposta", item.id);
    assert.ok(item.gemPrice >= 16000, item.id + " preço valorizado em Diamantes");
    assert.match(item.title, /Clash of Izzy Oficial/);
    assert.match(item.unlocks, /aguardando homologação/);
    assert.doesNotMatch(item.name + item.title, /Voidbind|Voidreaver|Voidworn|Ashbound|Ashen Veil|Infernal Ascension|Dread Aegis|Grimward/i);
    for (const [key, cap] of Object.entries(SKIN_BONUS_CAPS)) {
      assert.ok(item.bonuses[key] >= 0 && item.bonuses[key] <= cap, item.id + " " + key + " no teto " + cap);
    }
  }
  const wolf = VIP_ABYSS_COLLECTION.find((item) => item.id === "abyss_lobo_cinzas");
  assert.match(wolf.unlocks, /sem substituir o monstro e o evento já aplicados/);
});

test("ligação Loja VIP/cache: seção própria, nome oficial, fora do shell essencial", async () => {
  const [showcase, css, sw] = await Promise.all([
    read("scripts/vip-showcase.js"), read("styles/vip-showcase.css"), read("sw.js"),
  ]);
  assert.match(showcase, /Coleção Abismo Violeta VIP/);
  assert.match(showcase, /VIP_ABYSS_COLLECTION_ART\[item\.id\]/);
  assert.match(showcase, /sem poder aplicado e sem botão de compra até os gates/);
  assert.match(css, /\.vip-abyss-art\{height:260px\}/);
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)?.[1]);
  assert.ok(version >= 154, "cache v154 ou acima: " + version);
  for (const item of VIP_ABYSS_COLLECTION) {
    assert.ok(sw.includes('"' + VIP_ABYSS_COLLECTION_ART[item.id] + '"'), item.id + " no precache opcional");
  }
  const required = sw.match(/const required = \[(.*?)\];/)?.[1] || "";
  assert.doesNotMatch(required, /abismo-violeta/, "arte fora do shell essencial");
});
