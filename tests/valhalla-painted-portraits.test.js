import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {heroView} from "../hero-catalog.js";
import {resolveHero2DPortrait} from "../scripts/kingdom-2d-art-atlas.js";
const expected={
  "odin_awakened": "/assets/art/heroes/izzy-odin-desperto.webp",
  "thor_ragnarok": "/assets/art/heroes/izzy-thor-ragnarok.webp",
  "freya_vanir": "/assets/art/heroes/izzy-freya-vanir.webp",
  "loki_chaos": "/assets/art/heroes/izzy-loki-caos.webp",
  "valhalla_king": "/assets/art/heroes/izzy-rei-valhalla.webp"
};
const manifest=JSON.parse(readFileSync(new URL("../assets/3d/manifest.json",import.meta.url)));

test("cinco retratos distintos de Valhalla: ficha, atlas e WebP reais no mesmo caminho",()=>{
  assert.equal(new Set(Object.values(expected)).size,5);
  for(const [key,path] of Object.entries(expected)){
    const card=heroView({hero_key:key,rarity:"purple",seasonal_rarity:"mythic"});
    assert.equal(card.hero_key,key);
    assert.equal(card.portrait_webp,path);
    assert.equal(card.portrait_status,"pintado");
    assert.equal(card.portrait_symbol,manifest.entityArt.heroes[key].canvas2d.symbol);
    assert.deepEqual(resolveHero2DPortrait(manifest,key),{kind:"image",src:path});
    const bytes=readFileSync(new URL(".."+path,import.meta.url));
    assert.equal(bytes.toString("ascii",0,4),"RIFF");
    assert.equal(bytes.toString("ascii",8,12),"WEBP");
  }
});
