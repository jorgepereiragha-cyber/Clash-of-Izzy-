import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {createWorldMonsterLayer} from "../scripts/world-monster-models.js";

test("monster position changes reuse GPU batches, update transforms and sample terrain once per creature",()=>{
 const parent=new THREE.Group();let heights=0;
 const layer=createWorldMonsterLayer(THREE,parent,(x,z)=>{heights++;return x*.1;});
 const row={id:1,x:0,z:0,hp:100,monster_key:"ash_wolf"};
 assert.equal(layer.update([row]),true);
 const group=parent.children[0],initial=[...group.children],before=new THREE.Matrix4();
 assert.ok(initial.length>0);initial[0].getMatrixAt(0,before);
 const sphere=initial[0].boundingSphere.clone();
 assert.equal(initial[0].boundingBox,null);
 initial[0].computeBoundingBox();
 const box=initial[0].boundingBox.clone();
 let disposed=0;for(const mesh of initial)mesh.addEventListener("dispose",()=>disposed++);
 assert.equal(heights,1);
 assert.equal(layer.update([{...row,hp:50}]),false);
 assert.equal(heights,1);
 assert.equal(layer.update([{...row,x:10}]),true);
 assert.equal(heights,2);
 assert.deepEqual(group.children,initial);
 assert.equal(disposed,0);
 const after=new THREE.Matrix4();initial[0].getMatrixAt(0,after);
 assert.equal(after.elements[12]-before.elements[12],10);
 assert.equal(initial[0].boundingSphere.center.x-sphere.center.x,10);
 assert.ok(Math.abs(initial[0].boundingBox.min.x-box.min.x-10)<1e-6);
 assert.ok(Math.abs(initial[0].boundingBox.max.x-box.max.x-10)<1e-6);
 for(const mesh of initial.slice(1))assert.equal(mesh.boundingBox,null);
 assert.equal(layer.update([]),true);
 assert.equal(group.children.length,0);assert.equal(disposed,initial.length);
 layer.dispose();assert.equal(parent.children.length,0);
 assert.equal(layer.update([row]),false);
});

test("monster count changes replace incompatible buffers and preserve shared resources",()=>{
 const parent=new THREE.Group(),layer=createWorldMonsterLayer(THREE,parent,()=>0);
 const row={id:1,x:0,z:0,hp:100,monster_key:"ash_wolf"};
 layer.update([row]);const group=parent.children[0],initial=[...group.children];
 let disposed=0;for(const mesh of initial)mesh.addEventListener("dispose",()=>disposed++);
 layer.update([row,{...row,id:2,x:5}]);
 assert.equal(disposed,initial.length);
 for(const mesh of group.children){
   const previous=initial.find(m=>m.geometry===mesh.geometry);
   assert.ok(previous);assert.equal(mesh.count,previous.count*2);assert.equal(mesh.material,previous.material);
 }
 layer.dispose();
});
