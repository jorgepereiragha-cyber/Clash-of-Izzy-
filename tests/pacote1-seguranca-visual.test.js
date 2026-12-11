// Pacote 1 — segurança/honestidade + visual com arte pronta.
// Trava: allowlist de skins pagas, gate de Natal por flag, cópia honesta,
// arte dos conjuntos/fundadora, retrato na loja de fragmentos, precache
// dos sprites e castelo sem regressão com legenda do castlePanel.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { PAID_CASTLE_SKIN_NAMES } from "../skin-catalog.js";
import { buildSkinSetGallery, SKIN_SET_CATALOG } from "../skin-sets.js";
import { christmasMonstersVisibleAt } from "../world-monsters.js";
import { castlePanel } from "../castle-catalog.js";
import { castleStageFor } from "../scripts/castle-stage-art.js";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const read = rel => readFile(join(ROOT, rel), "utf8");

test("skins pagas: vitrine, compra e busca filtram pela allowlist de nomes", async () => {
  const worker = await read("worker.js");
  assert.equal(PAID_CASTLE_SKIN_NAMES.length, 6);
  assert.ok(!worker.includes("FROM skins ORDER BY id LIMIT"),
    "seed genérico de 200 skins nunca vaza por ordem de id");
  const uses = worker.split("name IN (${PAID_SKIN_NAME_PLACEHOLDERS})").length - 1;
  assert.ok(uses >= 7, "catálogo, compra, busca (3+fallback) e admin usam a allowlist: " + uses);
  assert.ok(worker.includes(".bind(...PAID_CASTLE_SKIN_NAMES)"), "catálogo liga os nomes oficiais");
  assert.ok(worker.includes(".bind(itemId,...PAID_CASTLE_SKIN_NAMES)"), "compra liga os nomes oficiais");
  // Fallback LIKE da busca: allowlist antes do LIKE, binds na mesma ordem
  // (nomes oficiais, padrão, limite) — sem isso o seed genérico vaza na busca.
  assert.ok(worker.includes(
    "SELECT name FROM skins WHERE name IN (${PAID_SKIN_NAME_PLACEHOLDERS}) AND name LIKE ? ESCAPE '!' COLLATE NOCASE ORDER BY id LIMIT ?"
  ), "fallback LIKE filtrado pela allowlist de nomes oficiais");
  assert.ok(worker.includes(".bind(...PAID_CASTLE_SKIN_NAMES,pattern,categoryLimit)"),
    "fallback LIKE liga nomes oficiais antes do padrão");
});

test("Natal: monstros só com flag do evento ligada, nunca só pela data", async () => {
  const inWindow = Date.parse("2026-12-25T12:00:00-03:00");
  assert.equal(christmasMonstersVisibleAt(inWindow), false, "sem env, desligado");
  assert.equal(christmasMonstersVisibleAt(inWindow, { CHRISTMAS_EVENT_ENABLED: "false" }), false);
  assert.equal(christmasMonstersVisibleAt(inWindow, { CHRISTMAS_EVENT_ENABLED: "true" }), true);
  assert.equal(christmasMonstersVisibleAt(Date.parse("2026-12-10T12:00:00-03:00"),
    { CHRISTMAS_EVENT_ENABLED: "true" }), false, "fora da janela, mesmo com flag");
  const [preview, hunt] = await Promise.all([read("world-monsters.js"), read("monster-hunt-marches.js")]);
  assert.ok(preview.includes("christmasMonstersVisibleAt(Date.now(),env)"), "listagem passa o env");
  assert.ok(hunt.includes("christmasMonstersVisibleAt(Date.now(),env)"), "caçada passa o env");
});

test("cópia honesta e nome oficial padronizado", async () => {
  const [arena, admin, apoie, portalApoie] = await Promise.all([
    read("arena.html"), read("admin.html"), read("apoie.html"), read("public-portal/apoie.html")
  ]);
  assert.ok(!arena.includes("conclua a compra pelo checkout seguro do Mercado Pago"),
    "arena não promete checkout com vendas desligadas");
  assert.ok(arena.includes("Nenhum pagamento é cobrado nesta tela."));
  assert.ok(admin.includes("<title>Clash of Izzy Oficial · Administração</title>"));
  for (const page of [apoie, portalApoie]) {
    assert.ok(page.includes('og:title" content="Apoie o Clash of Izzy Oficial'));
  }
});

test("arte pronta: conjuntos e fundadora chegam às telas de skins", async () => {
  const gallery = buildSkinSetGallery([]);
  assert.equal(gallery.sets.length, 4);
  for (const set of gallery.sets) {
    assert.ok(set.art?.startsWith("/assets/art/skins/izzy-conjunto-"), set.id + " expõe a arte");
    assert.ok(existsSync(join(ROOT, set.art)), "arte existe no disco: " + set.art);
  }
  assert.equal(SKIN_SET_CATALOG.length, 4);
  const [arena, equipment, worker] = await Promise.all([
    read("arena.html"), read("equipment-system.js"), read("worker.js")
  ]);
  for (const screen of [arena, equipment]) {
    assert.ok(screen.includes("pantheon-set-art"), "tela renderiza a arte do conjunto");
    assert.ok(screen.includes("founderSeal") || screen.includes("cosmetics.founderSeal"),
      "tela renderiza a fundadora quando há selo");
    assert.ok(screen.includes("Aurora dos Fundadores"));
  }
  assert.ok(worker.includes('art:"/assets/art/skins/izzy-aurora-fundadores.webp"'),
    "servidor informa a arte da fundadora no selo");
  assert.ok(existsSync(join(ROOT, "assets/art/skins/izzy-aurora-fundadores.webp")));
});

test("loja de fragmentos usa portrait_webp com fallback SVG", async () => {
  const market = await read("market.js");
  assert.ok(market.includes("hero?.portrait_webp"), "lê o retrato pintado do herói");
  assert.ok(market.includes('startsWith("/assets/art/heroes/")'), "só caminho oficial");
  assert.ok(market.includes("heroPortrait(hero)"), "card passa o herói inteiro");
  assert.ok(market.includes("portrait_symbol"), "fallback SVG preservado");
});

test("sprites leves estão no shell; artes de conjunto carregam sob demanda", async () => {
  const sw = await read("sw.js");
  assert.ok(Number(sw.match(/clash-of-izzy-shell-v(\d+)/)?.[1]) >= 119);
  for (const asset of [
    "/assets/art/skins/common.svg", "/assets/art/skins/rare-epic.svg",
    "/assets/art/skins/norse.svg", "/assets/art/skins/seasonal.svg",
    "/assets/art/skins/legendary-fusion.svg",
    "/assets/art/skins/izzy-conjunto-corte-solar.webp",
    "/assets/art/skins/izzy-conjunto-aurora-anunnaki.webp",
    "/assets/art/skins/izzy-conjunto-portoes-ishtar.webp",
    "/assets/art/skins/izzy-conjunto-mare-abissal.webp"
  ]) {
    assert.equal(sw.includes('"' + asset + '"'), asset.endsWith(".svg"), "política de precache: " + asset);
    assert.ok(existsSync(join(ROOT, asset)), "existe no disco: " + asset);
  }
});

test("castelo: sem regressão P1, legenda com nome do painel, Prestígio no lugar de VIP", async () => {
  assert.equal(castleStageFor(30, 1).stage, "Dourado máximo");
  assert.equal(castleStageFor(30, 0).stage, "Dourado máximo");
  const panel = castlePanel({ kingdom: { castle_level: 30, prestige: 1 },
    buildings: [{ building_type: "castle", level: 30 }] });
  assert.equal(panel.visualStage, "Dourado máximo", "painel do servidor também não regride");
  assert.ok(panel.prestigeName, "painel traz o nome do Prestígio para a legenda");
  const [kingdom, script] = await Promise.all([read("kingdom.html"), read("scripts/castle-stage-art.js")]);
  assert.ok(script.includes("panel?.prestigeName") && script.includes("panel?.name"),
    "legenda usa o nome do castlePanel");
  assert.ok(kingdom.includes("castlePanel:window.__coiKingdomCastlePanel"),
    "reino entrega o painel ao módulo da arte");
  assert.ok(kingdom.includes('" · Exige Castelo 30 / Prestígio P"'));
  assert.ok(!kingdom.includes('/ VIP "+row.nextVip'), "sem VIP na superfície do Prestígio");
});
