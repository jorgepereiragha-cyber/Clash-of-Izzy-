import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { CITY_BUILDINGS_MANIFEST, CITY_BUILDING_SHEETS, cityBuildingsView } from "../city-buildings-catalog.js";
import { CITY_FOOTPRINTS } from "../city-layout-rules.js";
import { SPECIAL_CITY_CATALOG } from "../city-special-buildings.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("manifesto: 20 edifícios na ordem das 4 folhas, sem duplicar sistema", () => {
  const view = cityBuildingsView();
  assert.equal(view.counts.total, 20);
  assert.deepEqual(view.sheets.map((s) => s.buildings.length), [4, 4, 6, 6]);
  assert.deepEqual(CITY_BUILDING_SHEETS.map((s) => s.id),
    ["sheet_01_quarteis", "sheet_02_principais", "sheet_03_internos", "sheet_04_recursos_muralha"]);
  const ids = CITY_BUILDINGS_MANIFEST.map((i) => i.id);
  assert.equal(new Set(ids).size, 20);
  const systems = CITY_BUILDINGS_MANIFEST.filter((i) => i.system).map((i) => i.system);
  assert.equal(new Set(systems).size, systems.length, "nenhum sistema duplicado");
  for (const item of CITY_BUILDINGS_MANIFEST) {
    assert.match(item.name, /de Eldoria$/, item.id);
    assert.ok(item.art === "em produção" || item.art.startsWith("/assets/art/buildings/izzy-edificio-"), item.id);
    if (item.status === "ativo") {
      assert.ok(item.system in CITY_FOOTPRINTS || item.system in SPECIAL_CITY_CATALOG, item.id + " -> " + item.system);
    } else {
      assert.equal(item.system, null, item.id);
      assert.match(item.role, /sem (bônus aplicado|recompensa prometida|produção inventada)/, item.id);
    }
  }
  assert.equal(view.counts.active, 15);
  assert.equal(view.counts.proposal, 5);
});

test("quartéis de treino por tipo de tropa ligados às unidades reais", () => {
  const training = CITY_BUILDINGS_MANIFEST.filter((i) => i.trainingBranch);
  assert.deepEqual(training.map((i) => i.trainingBranch),
    ["infantaria", "cavalaria", "arqueiros", "cerco", "magos"]);
  assert.deepEqual(training.map((i) => i.system),
    ["barracks", "stable", "archery_range", "siege_workshop", "academy"]);
  for (const item of training) assert.ok(item.units.length >= 1, item.id);
});

test("ligação cidade/cache: painel na ordem, arte em produção, sem cobrança", async () => {
  const [html, panel, sw] = await Promise.all([
    read("kingdom.html"), read("scripts/city-buildings-panel.js"), read("sw.js"),
  ]);
  assert.ok(html.includes("/styles/city-buildings.css"));
  assert.ok(html.includes("/scripts/city-buildings-panel.js"));
  assert.match(panel, /Arte em produção/);
  assert.match(panel, /Proposta — aguardando servidor, sem bônus aplicado/);
  assert.doesNotMatch(panel, /comprar|checkout|pix/i);
  for (const path of ["/city-buildings-catalog.js", "/scripts/city-buildings-panel.js", "/styles/city-buildings.css"]) {
    assert.ok(sw.includes('"' + path + '"'), "precache opcional " + path);
  }
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)?.[1]);
  assert.ok(version >= 159, "cache v159 ou acima: " + version);
  assert.deepEqual(cityBuildingsView().artPending,
    ["hospital", "wishing_well_tavern", "farm", "sawmill", "iron_mine", "mithril_mine"]);
});
