import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {castleSkinPalettes,castleSkinSilhouette} from "../scripts/castle-skin-visuals.js";
test("each catalog castle skin has a distinct bounded shared roof silhouette",()=>{
  const profiles=Object.keys(castleSkinPalettes).map(castleSkinSilhouette);
  assert.equal(profiles.length,10);
  assert.equal(new Set(profiles.map(p=>JSON.stringify(p))).size,10);
  for(const p of profiles){
    assert.ok(p.roofSides>=3&&p.roofSides<=12);
    assert.ok(p.spireSides>=3&&p.spireSides<=12);
    assert.ok(p.roofHeight>=.5&&p.roofHeight<=1.3);
    assert.ok(p.spireHeight>=.5&&p.spireHeight<=1.3);
    assert.ok(Object.isFrozen(p));
  }
  assert.deepEqual(castleSkinSilhouette(999),castleSkinSilhouette(0));
});
test("both playable 3D renderers consume the shared profile",()=>{
  for(const path of ["scripts/kingdom-3d.js","world-map-3d.js"]){
    const src=readFileSync(new URL("../"+path,import.meta.url),"utf8");
    assert.match(src,/castleSkinSilhouette\(skinId\)/);
    assert.match(src,/silhouette\.roofSides/);
    assert.match(src,/silhouette\.spireHeight/);
  }
});
