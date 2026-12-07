import test from "node:test";
import assert from "node:assert/strict";
import { layoutTacticalMarkers } from "../world-map-viewport.js";

const pin = (x,y,extra = {}) => ({x,y,left:22,right:22,top:22,bottom:22,...extra});

test("isolated markers retain their canonical projection", () => {
  assert.deepEqual(layoutTacticalMarkers([pin(60,60),pin(220,220)],300,300),
    [{dx:0,dy:0},{dx:0,dy:0}]);
});

test("colliding mobile hit targets separate near their anchor without moving the home castle", () => {
  const input = [pin(130,140,{fixed:true}),pin(165,140)];
  const original = structuredClone(input);
  const result = layoutTacticalMarkers(input,308,290);
  assert.deepEqual(result[0],{dx:0,dy:0});
  const {dx,dy} = result[1];
  assert.ok(Math.abs(35+dx)>=50 || Math.abs(dy)>=50);
  assert.ok(Math.hypot(dx,dy)<=60);
  assert.deepEqual(input,original);
  assert.deepEqual(result,layoutTacticalMarkers(input,308,290));
});

test("labels count as obstacles and edge relocation stays inside the sector", () => {
  const label = pin(44,52,{left:32,right:32,bottom:50,fixed:true});
  const edge = pin(26,104);
  const [,moved] = layoutTacticalMarkers([label,edge],310,290);
  const x = edge.x + moved.dx, y = edge.y + moved.dy;
  assert.ok(x>=25 && x<=285 && y>=25 && y<=265);
  assert.ok(y-edge.top>=label.y+label.bottom+6 || x-edge.left>=label.x+label.right+6);
});

test("a cluster too dense for bounded relocation never drops a target", () => {
  const input = Array.from({length:10},()=>pin(30,30));
  const result = layoutTacticalMarkers(input,60,60);
  assert.equal(result.length,input.length);
  assert.ok(result.every(({dx,dy})=>dx===0 && dy===0));
});
