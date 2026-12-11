import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { marchFormationSummary, marchRouteGeometry, marchRouteProgress } from "../scripts/march-presentation.js";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("formação: total real, categorias limitadas e maior tier, sem inventar tropa", () => {
  const summary = marchFormationSummary(JSON.stringify({
    militia: 1000, "swordsman:5": 500, "cavalry:10": 300, "knight:16": 50,
    "archer:8": 200, "catapult:12": 20, "mage:9": 10, inventada: 999, "ram:25": 5,
  }));
  assert.equal(summary.total, 2080);
  assert.deepEqual(summary.categories.map(c => [c.label, c.count]), [
    ["Infantaria", 1500], ["Cavalaria", 350], ["Arquearia", 200], ["Cerco", 20], ["Magos", 10],
  ]);
  assert.equal(summary.highestTier, 16);
  assert.deepEqual(marchFormationSummary(null), { total: 0, categories: [], highestTier: 0, stacks: 0 });
  assert.equal(marchFormationSummary("{quebrado").total, 0);
});

test("rota: geometria limitada ao quadro e progresso preso a 0–1", () => {
  const route = marchRouteGeometry({ left: 10, top: 50 }, { left: 90, top: 50 }, 1000, 500);
  assert.equal(route.length, 800);
  assert.equal(route.angle, 0);
  assert.equal(marchRouteGeometry({ left: 50, top: 50 }, { left: 50, top: 50 }, 1000, 500), null);
  assert.equal(marchRouteGeometry(null, { left: 1, top: 1 }, 100, 100), null);
  assert.equal(marchRouteProgress(150, 100, 200), 0.5);
  assert.equal(marchRouteProgress(999, 100, 200), 1);
  assert.equal(marchRouteProgress(0, 100, 200), 0);
  assert.equal(marchRouteProgress(NaN, 100, 200), 0);
});

test("ligação: rota dourada, cartão em português e cache, sem copiar a referência", () => {
  const worldMap = read("world-map.js"), world = read("world.html"),
    css = read("styles/march-presentation.css"), sw = read("sw.js");
  assert.match(worldMap, /marchFormationSummary\(march\.units_json\)/);
  assert.match(worldMap, /make\("span","march-route"\)/);
  assert.match(worldMap, /tropas em marcha/);
  assert.match(worldMap, /marchCompanionLabel\(march\.companion\)/);
  assert.match(worldMap, /marchCountdown\(march,now\)/);
  assert.match(world, /march-presentation\.css/);
  assert.match(world, /Clash of Izzy Oficial/);
  assert.match(css, /\.march-route/);
  assert.match(css, /izzy-mapa-estrategico-soberano\.webp/);
  assert.match(css, /\.march-route::after/);
  assert.match(worldMap, /Destino X /);
  assert.doesNotMatch(worldMap + world + css, /MARCHING TO WAR|Seize the Royal Citadel|MARCH \/ ATTACK/);
  assert.match(sw, /march-presentation\.js/);
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 161, "cache v161 ou acima: " + version);
});
