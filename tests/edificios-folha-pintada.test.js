import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { CITY_BUILDINGS_MANIFEST, CITY_BUILDING_ART, cityBuildingsView } from "../city-buildings-catalog.js";
import { VIP_BUILDING_SKINS, vipShopView } from "../vip-shop-catalog.js";
import { VIP_BUILDING_SKIN_ART } from "../scripts/vip-showcase.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const bytes = (path) => readFile(new URL("../" + path, import.meta.url));

test("folha de 16 edifícios + 6 artes individuais: 20 no manifesto por identidade, nenhum em produção", async () => {
  const view = cityBuildingsView();
  assert.equal(view.counts.artApplied, 20);
  assert.equal(view.counts.artPending, 0);
  assert.deepEqual(view.artPending, []);
  // Identidades-chave da folha 4x4.
  assert.match(CITY_BUILDING_ART.infantry_barracks, /quartel-infantaria/);
  assert.match(CITY_BUILDING_ART.cavalry_stables, /estabulo-cavalaria/);
  assert.match(CITY_BUILDING_ART.archery_range, /campo-arquearia/);
  assert.match(CITY_BUILDING_ART.siege_workshop, /oficina-cerco/);
  assert.match(CITY_BUILDING_ART.dragon_lair, /covil-dragoes/);
  assert.match(CITY_BUILDING_ART.blacksmith, /forja/);
  assert.match(CITY_BUILDING_ART.city_wall_gate, /muralha-portao/);
  assert.match(CITY_BUILDING_ART.watchtower, /torre-vigia/);
  assert.match(CITY_BUILDING_ART.mithril_mine, /mina-mitril/);
  assert.match(CITY_BUILDING_ART.hospital, /hospital/);
  assert.match(CITY_BUILDING_ART.wishing_well_tavern, /taverna/);
  assert.match(CITY_BUILDING_ART.farm, /fazenda/);
  assert.match(CITY_BUILDING_ART.sawmill, /serraria/);
  assert.match(CITY_BUILDING_ART.iron_mine, /mina-ferro/);
  const paths = [...Object.values(CITY_BUILDING_ART), ...Object.values(VIP_BUILDING_SKIN_ART)];
  assert.equal(paths.length, 22, "16 da folha + 6 individuais entraram, nenhuma fora");
  assert.equal(new Set(paths).size, 22, "nenhuma arte duplicada");
  const hashes = new Set();
  for (const path of paths) {
    const data = await bytes(path.replace(/^\//, ""));
    assert.ok(data.length > 5000 && data.length < 120000, path + " leve: " + data.length);
    assert.equal(data.subarray(0, 4).toString("ascii"), "RIFF", path);
    assert.equal(data.subarray(8, 12).toString("ascii"), "WEBP", path);
    hashes.add(createHash("sha256").update(data).digest("hex"));
  }
  assert.equal(hashes.size, 22, "hashes únicos");
  for (const item of CITY_BUILDINGS_MANIFEST) {
    if (CITY_BUILDING_ART[item.id]) assert.equal(item.art, CITY_BUILDING_ART[item.id], item.id);
    else assert.equal(item.art, "em produção", item.id);
  }
});

test("sobras da folha na Loja VIP somente leitura, % nos tetos, sem cobrança", async () => {
  assert.equal(VIP_BUILDING_SKINS.length, 2);
  assert.deepEqual(VIP_BUILDING_SKINS.map((i) => i.id),
    ["edificio_castelo_bandeiras", "edificio_muralha_balista"]);
  for (const item of VIP_BUILDING_SKINS) {
    assert.equal(item.source, "proposta", item.id);
    assert.ok(item.gemPrice > 0, item.id + " preço em Diamantes como proposta");
    assert.ok(item.bonuses.attackPercent <= 2.5, item.id);
    assert.ok(item.bonuses.defensePercent <= 2.5, item.id);
    assert.ok(item.bonuses.healthPercent <= 2, item.id);
    assert.ok(item.bonuses.criticalChancePercent <= 0.75, item.id);
    assert.match(item.unlocks, /aguardando homologação/, item.id);
    assert.ok(VIP_BUILDING_SKIN_ART[item.id], item.id + " com arte");
  }
  const view = vipShopView();
  assert.equal(view.counts.buildingSkins, 2);
  assert.equal(view.purchaseAvailable, false);
  const showcase = await read("scripts/vip-showcase.js");
  assert.match(showcase, /Skins de edifício VIP/);
  assert.match(showcase, /sem poder aplicado e sem botão de compra até os gates/);
});

test("ligação painel/cache: arte no card, precache opcional, sem cobrança", async () => {
  const [panel, css, sw] = await Promise.all([
    read("scripts/city-buildings-panel.js"), read("styles/city-buildings.css"), read("sw.js"),
  ]);
  assert.match(panel, /item\.art === "em produção"/);
  assert.match(panel, /<img src="\$\{item\.art\}"/);
  assert.match(panel, /Arte em produção/);
  assert.doesNotMatch(panel, /comprar|checkout|pix/i);
  assert.match(css, /\.coi-city-building-art img\{[^}]*object-fit:contain/);
  const paths = [...Object.values(CITY_BUILDING_ART), ...Object.values(VIP_BUILDING_SKIN_ART)];
  for (const path of paths) assert.ok(sw.includes('"' + path + '"'), "precache opcional " + path);
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)?.[1]);
  assert.ok(version >= 166, "cache v166 ou acima: " + version);
  // Fora do shell essencial: arte entra só no push opcional comentado.
  const essential = sw.split("\n").find((line) => line.startsWith("const CORE_ASSETS="));
  for (const path of paths) assert.ok(!essential.includes(path), "fora do shell essencial " + path);
});
