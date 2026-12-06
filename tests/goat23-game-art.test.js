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
