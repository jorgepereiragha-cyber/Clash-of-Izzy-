import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

const read = (name) => readFileSync(new URL("../" + name, import.meta.url));
const source = (name) => read(name).toString("utf8");
const art = source("styles/goat23-game-art.css");

test("game surfaces keep four optimized artworks outside the standalone portal", () => {
  for (const name of ["city", "hero", "king"]) {
    const path = "assets/brand/izzy-" + name + ".webp";
    const bytes = read(path);
    assert.throws(() => read("public-portal/" + path), { code: "ENOENT" });
    assert.equal(bytes.toString("ascii",0,4), "RIFF");
    assert.equal(bytes.toString("ascii",8,12), "WEBP");
    assert.ok(bytes.length < 160_000);
    assert.ok(art.includes("/" + path));
  }
  // O cenário do mundo usa o mapa-múndi pintado e os mapas soberanos (recortes limpos).
  for (const name of ["izzy-mapa-mundo-pintado", "izzy-mapa-reino-soberano", "izzy-mapa-estrategico-soberano"]) {
    const path = "assets/art/maps/" + name + ".webp";
    const bytes = read(path);
    assert.equal(bytes.toString("ascii",0,4), "RIFF");
    assert.ok(bytes.length < 160_000, path + " leve");
    assert.ok(art.includes("/" + path), path + " ligado no CSS");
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

test("playable heroes, dragons, troops and castle stages resolve distinct existing artwork", () => {
  const manifest=JSON.parse(source("assets/3d/manifest.json"));
  const atlases=new Map();
  function resolve(spec) {
    if (spec?.src) {
      assert.match(spec.src, /^art\/heroes\/izzy-[a-z0-9-]+\.webp$/);
      const bytes=read("assets/"+spec.src);
      assert.equal(bytes.toString("ascii",0,4),"RIFF");
      assert.equal(bytes.toString("ascii",8,12),"WEBP");
      return "webp:"+bytes.toString("base64");
    }
    assert.ok(spec?.atlas && spec?.symbol, "entity must have a concrete atlas symbol");
    if(!atlases.has(spec.atlas)){
      const rows=[...source("assets/"+spec.atlas).matchAll(/<symbol\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/symbol>/g)];
      assert.equal(new Set(rows.map(row=>row[1])).size,rows.length,"duplicate atlas symbol IDs");
      atlases.set(spec.atlas,new Map(rows.map(row=>[row[1],row[2].trim()])));
    }
    const body=atlases.get(spec.atlas).get(spec.symbol);
    assert.ok(body, spec.atlas+"#"+spec.symbol+" is absent or empty");
    return body;
  }
  for(const [category,minimum] of [["heroes",70],["dragons",9],["troops",11]]){
    const entities=Object.values(manifest.entityArt[category]);
    assert.ok(entities.length>=minimum,category+" catalog lost entries");
    const bodies=entities.map(entry=>resolve(entry.canvas2d));
    assert.equal(new Set(bodies).size,bodies.length,category+" contains duplicated art bodies");
  }
  const castle=manifest.entityArt.buildings.castle;
  const stages=[castle.canvas2d,...[10,20,30].map(level=>castle.tiers[level]?.canvas2d)];
  assert.equal(new Set(stages.map(resolve)).size,4,"castle needs distinct art at the four stage boundaries");
});
