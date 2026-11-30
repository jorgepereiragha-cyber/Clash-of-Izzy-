import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {readFile} from "node:fs/promises";
import {applyCastleVisualUpgrades,disposeCastleVisualUpgrades} from "../scripts/castle-visual-upgrades.js";
import {castleSkinPalettes} from "../scripts/castle-skin-visuals.js";
const makeCastle=()=>{const root=new THREE.Group();root.add(new THREE.Mesh(new THREE.BoxGeometry(2,3,2),new THREE.MeshStandardMaterial()));return root;};
const extras=root=>root.getObjectByName("coi-castle-visual-upgrades");
const release=root=>{disposeCastleVisualUpgrades(root);root.children[0].geometry.dispose();root.children[0].material.dispose();};
test("castle ornaments inherit each equipped skin without modifying the castle material",()=>{
 for(const [id,palette] of Object.entries(castleSkinPalettes)){
  const root=makeCastle(),base=root.children[0].material;
  applyCastleVisualUpgrades(root,30,0,id,"balanced");
  assert.equal(extras(root).children.length,6);
  assert.equal(extras(root).children[0].material.color.getHexString(),palette.accent.slice(1));
  assert.equal(extras(root).children[1].material.color.getHexString(),palette.banner.slice(1));
  assert.equal(root.children[0].material,base);
  release(root);
 }
});
test("quality tiers vary ornament geometry without adding meshes, shadows or lights",()=>{
 const counts=[];
 for(const tier of ["low","balanced","high"]){
  const root=makeCastle();applyCastleVisualUpgrades(root,30,0,0,tier);
  const children=extras(root).children;
  assert.equal(children.length,6);
  assert.ok(children.every(n=>n.isMesh&&!n.castShadow&&!n.receiveShadow));
  counts.push(children.at(-1).geometry.index.count);
  release(root);
 }
 assert.ok(counts[0]<counts[1]&&counts[1]<counts[2]);
});
test("existing level and VIP gates remain unchanged and ornament cleanup is idempotent",()=>{
 const root=makeCastle();applyCastleVisualUpgrades(root,19,7,2,"high");assert.equal(extras(root),undefined);
 applyCastleVisualUpgrades(root,19,8,2,"high");assert.equal(extras(root).children.length,1);
 const ornament=extras(root).children[0];let released=0;ornament.material.addEventListener("dispose",()=>released++);
 disposeCastleVisualUpgrades(root);disposeCastleVisualUpgrades(root);assert.equal(released,1);assert.equal(extras(root),undefined);
 release(root);
});
test("city renderer passes the existing equipped skin and graphics tier",async()=>{
 const src=await readFile(new URL("../scripts/kingdom-3d.js",import.meta.url),"utf8");
 assert.ok(src.includes("applyCastleVisualUpgrades(group, b.level, latestCastleVipLevel, latestCastleSkinId, qualityProfile?.tier);"));
});
