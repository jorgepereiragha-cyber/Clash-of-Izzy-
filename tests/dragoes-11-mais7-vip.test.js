import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { DRAGON_CATALOG, DRAGON_BONUS_CAP } from "../dragon-catalog.js";
import {
  DRAGON_EXPANSION_CATALOG, DRAGON_EXPANSION_PORTRAIT_ART,
} from "../dragon-expansion-catalog.js";
import { VIP_DRAGON_PACKS, vipShopView } from "../vip-shop-catalog.js";
import { VIP_DRAGON_PACK_ART } from "../scripts/vip-showcase.js";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
const size = async path => (await stat(new URL("../" + path, import.meta.url))).size;

test("11 dragões de expansão com arte pintada própria por elemento, leve e única", async () => {
  const future = DRAGON_EXPANSION_CATALOG.filter(d => !d.canonicalKey);
  assert.equal(future.length, 11);
  assert.equal(Object.keys(DRAGON_EXPANSION_PORTRAIT_ART).length, 11);
  const canonicalArt = new Set(DRAGON_CATALOG.map(d => d.art));
  for (const dragon of future) {
    assert.equal(dragon.portrait, DRAGON_EXPANSION_PORTRAIT_ART[dragon.id], dragon.id);
    assert.equal(dragon.portraitStatus, "pintado_expansao");
    assert.ok(!canonicalArt.has(dragon.portrait), dragon.id + " não reutiliza arte de canônico");
    const bytes = await size(dragon.portrait.slice(1));
    assert.ok(bytes > 10000 && bytes < 260000, dragon.id + " leve: " + bytes);
  }
  // Mapeamento por elemento (pacote de Jorge, 10/12/2026).
  const byId = Object.fromEntries(future.map(d => [d.id, d.portrait]));
  assert.match(byId.DRG_04, /sylvanus-esmeralda/); // Natureza · floresta verde
  assert.match(byId.DRG_09, /leviathan-perola/); // Água · pérola branco
  assert.match(byId.DRG_10, /ferrum-bronze/); // Metal · steampunk bronze
  assert.match(byId.DRG_12, /chronos-dourado/); // Tempo · chinês dourado recortado
  assert.match(byId.DRG_14, /crystallis-prisma/); // Cristal · arco-íris prismático
  assert.match(byId.DRG_15, /fenriris-gelo/); // Gelo/Fera · gelo azul
  assert.match(byId.DRG_17, /nyx-sombra/); // Sombra · sombra negro
  assert.match(byId.DRG_18, /brimstone-fogo/); // Fogo/Veneno · fogo vermelho
  assert.match(byId.DRG_20, /ragnarok-cosmico/); // Caos · cósmico roxo
});

test("inventário final: 9 jogáveis + 11 expansão + 7 pacotes VIP = 27 dragões com arte, sem duplicar", async () => {
  const view = vipShopView();
  assert.equal(DRAGON_CATALOG.length, 9);
  assert.equal(view.dragonPacks.length, 7);
  assert.equal(view.counts.dragonPacks, 7);
  const allArt = [
    ...DRAGON_CATALOG.map(d => d.art),
    ...DRAGON_EXPANSION_CATALOG.filter(d => !d.canonicalKey).map(d => d.portrait),
    ...VIP_DRAGON_PACKS.map(p => VIP_DRAGON_PACK_ART[p.id]),
  ];
  assert.equal(allArt.length, 27);
  assert.equal(new Set(allArt).size, 27, "nenhuma arte duplicada entre jogáveis, expansão e VIP");
  for (const pack of VIP_DRAGON_PACKS) {
    const bytes = await size(VIP_DRAGON_PACK_ART[pack.id].slice(1));
    assert.ok(bytes > 10000 && bytes < 260000, pack.id + " leve: " + bytes);
  }
});

test("pacotes VIP: mais fortes dourados, % no teto de 5,5%, proposta sem cobrança", () => {
  const gold = VIP_DRAGON_PACKS.filter(p => p.rarity === "gold");
  assert.equal(gold.length, 3);
  assert.ok(gold.every(p => p.vipTier >= 5));
  assert.deepEqual(
    gold.map(p => p.id).sort(),
    ["dragon_pack_celestial_branco", "dragon_pack_dourado_castelo", "dragon_pack_vulcanico_lava"],
  );
  for (const pack of VIP_DRAGON_PACKS) {
    assert.equal(pack.source, "proposta");
    assert.ok(pack.attack > 0 && pack.attack <= DRAGON_BONUS_CAP, pack.id);
    assert.ok(pack.defense > 0 && pack.defense <= DRAGON_BONUS_CAP, pack.id);
    assert.ok(pack.gemPrice >= 10000, pack.id + " preço valorizado em Diamantes");
    assert.match(pack.name, /de Eldoria/);
    assert.match(pack.title, /Clash of Izzy Oficial/);
    assert.match(pack.unlocks, /aguardando homologação/);
  }
  assert.equal(vipShopView().purchaseAvailable, false);
});

test("ligação reino/vitrine/cache: arte validada, nome oficial, sem botão de compra", async () => {
  const [page, showcase, sw] = await Promise.all([
    read("kingdom.html"), read("scripts/vip-showcase.js"), read("sw.js"),
  ]);
  assert.match(page, /Arte pintada · expansão futura/);
  assert.match(page, /Arte do correspondente jogável/);
  assert.match(showcase, /Pacotes VIP de dragões/);
  assert.match(showcase, /sem poder aplicado e sem botão de compra até os gates/);
  assert.ok(Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]) >= 149);
  for (const art of [...Object.values(DRAGON_EXPANSION_PORTRAIT_ART), ...Object.values(VIP_DRAGON_PACK_ART)]) {
    assert.ok(sw.includes('"' + art + '"'), art + " no precache opcional");
  }
});
