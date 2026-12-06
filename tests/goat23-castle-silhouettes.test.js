import {test} from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {castleSkinPalettes,castleVisualProfile,castleRoofGeometry} from "../scripts/castle-skin-visuals.js";

test("all ten approved castle skins have bounded and distinct procedural profiles",()=>{
  const profiles=Object.keys(castleSkinPalettes).map(castleVisualProfile);
  assert.equal(new Set(profiles.map(x=>JSON.stringify(x))).size,10);
  for(const p of profiles){
    assert.ok(p.keep>=.88&&p.keep<=1.12&&p.tower>=.91&&p.tower<=1.2);
    assert.ok(p.rise>=.40&&p.rise<=1.34);
    assert.ok(Object.isFrozen(p));
  }
  for(const input of [0,10,999,null,"__proto__"])assert.deepEqual(castleVisualProfile(input),castleVisualProfile(0));
});

test("each roof seats on the same plane and stays within its given dimensions",()=>{
  for(const id of [0,...Object.keys(castleSkinPalettes)])for(const compact of [true,false]){
    const roof=castleRoofGeometry(THREE,castleVisualProfile(id),1.78,1.42,compact);
    roof.computeBoundingBox();
    const {min,max}=roof.boundingBox;
    assert.ok(Math.abs(min.y+.71)<1e-5&&Math.abs(max.y-.71)<1e-5);
    assert.ok(roof.attributes.position.count<110);
    roof.dispose();
  }
});
