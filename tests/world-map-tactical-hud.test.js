import test from "node:test";
import assert from "node:assert/strict";
import { WORLD_MAP_ZOOM_LEVELS, clampMapViewport, anchoredMapZoom, mapViewportTransform, nextMapZoom, tacticalWorldPoint, tacticalWorldCoordinate } from "../world-map-viewport.js";

test("five explicit map scales preserve the legacy limit",()=>{
  assert.deepEqual(WORLD_MAP_ZOOM_LEVELS,[1,1.5,2,3,5]);
  assert.equal(clampMapViewport({zoom:5}).zoom,3);
  assert.equal(clampMapViewport({zoom:6,maxZoom:5}).zoom,5);
  assert.equal(nextMapZoom(3,2,5),5);
  assert.match(mapViewportTransform({zoom:5,maxZoom:5}),/scale\(5\)$/);
});
test("5x anchored zoom remains inside the loaded viewport",()=>{
  const v=anchoredMapZoom({viewport:{zoom:3},zoom:5,from:{x:30,y:-20},width:360,height:420,maxZoom:5});
  assert.equal(v.zoom,5);
  assert.ok(Math.abs(v.panX)<=720 && Math.abs(v.panY)<=840);
  assert.ok(Math.abs(v.panX+20)<1e-9);
});
test("tactical coordinate inverse preserves north and negative coordinates",()=>{
  const b={minX:-60,maxX:40,minZ:-30,maxZ:70};
  for(const p of [{x:-60,z:70},{x:40,z:-30},{x:-15,z:21}]){
    const pos=tacticalWorldPoint(p.x,p.z,b);
    assert.deepEqual(tacticalWorldCoordinate(pos.left,pos.top,b),p);
  }
  assert.equal(tacticalWorldCoordinate(-1,50,b),null);
  assert.equal(tacticalWorldCoordinate(50,50,null),null);
});
