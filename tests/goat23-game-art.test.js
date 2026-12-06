import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

const read = (name) => readFileSync(new URL("../" + name, import.meta.url));
const source = (name) => read(name).toString("utf8");
const art = source("styles/goat23-game-art.css");

test("game surfaces use the board and portal's same four optimized artworks", () => {
  for (const name of ["city", "worldmap", "hero", "king"]) {
    const path = "assets/brand/goat23-" + name + ".webp";
    const bytes = read(path);
    assert.deepEqual(bytes, read("public-portal/" + path));
    assert.equal(bytes.toString("ascii",8,12), "WEBP");
    assert.ok(bytes.length < 160_000);
    assert.ok(art.includes("/" + path));
  }
});

test("city, tactical map, roster and skins retain their real interaction hooks", () => {
  for (const [file, targets] of [
    ["kingdom.html", ["goat23-scene--city", "goat23-castle-skin-card", 'id="city"', 'id="castleSkins"']],
    ["world.html", ["goat23-scene--world", 'id="worldMap"', 'id="mapMiniMap"', 'id="throneAssault"']],
    ["equipment-ui.html", ["goat23-scene--heroes", "goat23-scene--skins", 'id="hero-roster-grid"', 'id="norse-skin-list"']],
  ]) {
    const html = source(file);
    assert.ok(html.includes('/styles/goat23-game-art.css'));
    for (const target of targets) assert.ok(html.includes(target), target + " in " + file);
  }
  assert.match(source("world-map.js"), /territory\.territory_kind === "throne" \? "territory-title goat23-scene goat23-scene--throne"/);
});

test("the ten castle previews retain distinct approved geometries under existing catalog IDs", () => {
  const shipped = source("assets/art/skins/castle-previews.svg");
  const original = source("docs/goat23-jarvas/goat23-skins-unicas/arte/castelos-unicos.svg");
  const symbols = (svg, prefix) => new Map([...svg.matchAll(new RegExp('<symbol id="' + prefix + '-(\\d+)"[^>]*>([\\s\\S]*?)</symbol>',"g"))].map(([,id,body])=>[id,body]));
  const shippedArt = symbols(shipped,"castle");
  assert.deepEqual(shippedArt, symbols(original,"goat23-skin"));
  assert.deepEqual([...shippedArt.keys()].map(Number),[1,2,3,4,5,6,7,8,9,12]);
  const geometry = [...shippedArt.values()].map(x=>x.replace(/<title>.*?<\/title>/g,"").replace(/(?:fill|stroke|opacity)="[^"]*"/g,"").replace(/\s/g,""));
  assert.equal(new Set(geometry).size,10);
});

test("city terrain uses a static color attribute without moving plots",()=>{
 const renderer=source("scripts/kingdom-3d.js");
 const ground=renderer.slice(renderer.indexOf("function buildGround()"),renderer.indexOf("function updateCityStreets()"));
 assert.match(ground,/new THREE.PlaneGeometry\(96, 96, 48, 48\)/);
 assert.match(ground,/groundGeometry\.setAttribute\("color"/);
 assert.match(ground,/groundMaterial\.vertexColors = true/);
 assert.match(ground,/ground\.position\.y = -\.08/);
 assert.doesNotMatch(ground,/groundPositions\.set/);
});
test("equipment silhouettes decorate real item rows without replacing their names or actions",()=>{
 const equipment=source("equipment-system.js");
 assert.match(equipment,/createGearArt\(stage,path\.slot\)/);
 assert.match(equipment,/createGearArt\(item\)/);
 assert.match(equipment,/svg\.setAttribute\("aria-hidden","true"\)/);
 assert.match(equipment,/type:"equipment_craft",itemId:stage\.id/);
 assert.match(equipment,/type:"equipment_craft",itemId:item\.id/);
 assert.match(art,/\.goat23-gear-art/);
 assert.match(art,/\.coi-dragon-art-card > \.coi-entity-art/);
});
