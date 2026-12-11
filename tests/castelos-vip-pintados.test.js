import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { SKIN_CATALOG, SKIN_CATALOG_COUNTS, SKIN_BONUS_CAPS } from "../skin-catalog.js";
import { CASTLE_SKIN_PREVIEWS } from "../scripts/city-faction-styles.js";
import { VIP_CASTLE_ART } from "../scripts/vip-showcase.js";
import { VIP_CASTLE_SKINS } from "../vip-shop-catalog.js";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");

// 10 castelos pintados do Jorge (alebrije, apocalipse, dourado, sombrio,
// cristal, gelo, vulcão, templo, floresta, céu) ligados às 10 skins de
// castelo que estavam em produção: 6 pagas + 4 VIP. Recorte limpo sem
// texto embutido, % nos tetos reais, proposta sem cobrança até os gates.
const EXPECTED = {
  castelo_pago_01: "/assets/art/castle/izzy-castelo-bastiao-primeira-pedra.webp",
  castelo_pago_02: "/assets/art/castle/izzy-castelo-torreao-vento-norte.webp",
  castelo_pago_03: "/assets/art/castle/izzy-castelo-cidadela-lago-espelhado.webp",
  castelo_pago_04: "/assets/art/castle/izzy-castelo-fortaleza-chama-serena.webp",
  castelo_pago_05: "/assets/art/castle/izzy-castelo-muralha-estrela-guia.webp",
  castelo_pago_06: "/assets/art/castle/izzy-castelo-palacio-horizonte-dourado.webp",
  castle_skin_solar: "/assets/art/castle/izzy-castelo-solar-aurendal.webp",
  castle_skin_obsidian: "/assets/art/castle/izzy-castelo-obsidiana-duat.webp",
  castle_skin_throne: "/assets/art/castle/izzy-castelo-trono-apocaliptico.webp",
  castle_skin_sovereign: "/assets/art/castle/izzy-castelo-soberano-alebrije.webp",
  // Segundo pacote (mitologia como inspiração, nomes próprios de Eldoria):
  castle_skin_sol_nascente: "/assets/art/castle/izzy-castelo-sol-nascente.webp",
  castle_skin_cacador_ancestral: "/assets/art/castle/izzy-castelo-cacador-ancestral.webp",
  castle_skin_julgamento_eterno: "/assets/art/castle/izzy-castelo-julgamento-eterno.webp",
  castle_skin_abismo_violeta: "/assets/art/castle/izzy-castelo-abismo-violeta.webp",
  castle_skin_tempestade_celeste: "/assets/art/castle/izzy-castelo-tempestade-celeste.webp",
};

test("15 skins de castelo com arte pintada única, leve e no disco", async () => {
  assert.equal(new Set(Object.values(EXPECTED)).size, 15, "nenhuma arte reutilizada");
  for (const [id, file] of Object.entries(EXPECTED)) {
    const skin = SKIN_CATALOG.find(s => s.id === id);
    assert.ok(skin, id);
    assert.equal(skin.arte.status, "existe", id);
    assert.equal(skin.arte.tipo, "pintada", id);
    assert.equal(skin.arte.file, file, id);
    const bytes = await readFile(new URL(".." + file, import.meta.url));
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP", file);
    assert.ok(bytes.length < 200_000, file + " leve: " + bytes.length);
  }
  // Inventário final: só 2 skins seguem em produção (nenhuma de castelo).
  assert.equal(SKIN_CATALOG_COUNTS.arteExiste, 76);
  assert.equal(SKIN_CATALOG_COUNTS.arteEmProducao, 2);
  const castles = SKIN_CATALOG.filter(s => s.slot === "castelo");
  assert.ok(castles.every(s => s.arte.status === "existe"), "todo castelo com arte");
});

test("prévia e vitrine VIP espelham a arte canônica, sem cobrança", async () => {
  assert.equal(CASTLE_SKIN_PREVIEWS.length, 15);
  for (const preview of CASTLE_SKIN_PREVIEWS) {
    assert.equal(preview.art, EXPECTED[preview.id], preview.id);
    assert.match(preview.priceLabel, /proposta/, preview.id);
  }
  for (const skin of VIP_CASTLE_SKINS) {
    const canonical = SKIN_CATALOG.find(s => s.id === skin.id);
    assert.equal(VIP_CASTLE_ART[skin.id], canonical.arte.file, skin.id);
    assert.equal(skin.bonus, "somente visual", skin.id);
    assert.ok(skin.gemPrice > 0, skin.id + " preço em Diamantes como proposta");
  }
  const showcase = await read("scripts/vip-showcase.js");
  assert.doesNotMatch(showcase, /comprar|checkout/i);
  const previewUi = await read("scripts/castle-style-preview.js");
  assert.match(previewUi, /Arte pintada própria · Clash of Izzy Oficial/);
  assert.doesNotMatch(previewUi, /arte final de cada skin está em produção/);
});

test("% dentro dos tetos reais e precache opcional com cache v148+", async () => {
  for (const id of Object.keys(EXPECTED)) {
    const skin = SKIN_CATALOG.find(s => s.id === id);
    assert.ok(skin.efeito.attackPercent <= SKIN_BONUS_CAPS.attackPercent, id);
    assert.ok(skin.efeito.defensePercent <= SKIN_BONUS_CAPS.defensePercent, id);
    assert.ok(skin.efeito.healthPercent <= SKIN_BONUS_CAPS.healthPercent, id);
    assert.ok(skin.efeito.criticalChancePercent <= SKIN_BONUS_CAPS.criticalChancePercent, id);
    if (skin.kind === "castelo_vip") {
      assert.equal(skin.efeito.attackPercent, 0, id + " VIP somente visual");
      assert.equal(skin.efeito.defensePercent, 0, id + " VIP somente visual");
    }
  }
  const sw = await read("sw.js");
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 148, "cache v148+");
  for (const file of Object.values(EXPECTED)) assert.ok(sw.includes(file), file + " no precache");
  const required = sw.match(/const required = \[([^\]]+)\]/)[1];
  assert.doesNotMatch(required, /castelo/, "arte fora do shell essencial");
});
