import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {readFile} from "node:fs/promises";
import {DRAGON_COSMETIC_PREVIEWS,resolveDragonPreviewId} from "../scripts/dragon-cosmetic-preview.js";
import {DRAGON_PALETTES,projectDragonVisual,makeDragonFigure,makeImportedDragonFigure,disposeImportedDragonFigure,applyDragonCosmeticPreview} from "../scripts/kingdom-dragon-visual.js";
test("seven cosmetic previews are unique and scoped to the equipped dragon",()=>{
 assert.equal(DRAGON_COSMETIC_PREVIEWS.length,7);
 assert.equal(new Set(DRAGON_COSMETIC_PREVIEWS.map(s=>s.id)).size,7);
 assert.equal(resolveDragonPreviewId({dragonKey:"ember_wyrm",id:"shadow"},"ember_wyrm"),"shadow");
 assert.equal(resolveDragonPreviewId({dragonKey:"ember_wyrm",id:"shadow"},"mist_talon"),null);
 assert.equal(resolveDragonPreviewId({dragonKey:"ember_wyrm",id:"constructor"},"ember_wyrm"),null);
});
test("procedural preview restores original colors and never replaces geometry",()=>{
 const visual=projectDragonVisual({dragon_key:"ember_wyrm",level:1}),figure=makeDragonFigure(THREE,visual,"high");
 const geo=figure.root.children[0].geometry;
 for(const skin of DRAGON_COSMETIC_PREVIEWS){
  applyDragonCosmeticPreview(THREE,figure,visual,skin.id);
  assert.deepEqual(figure.cosmeticMaterials.map(m=>m.color.getHex()),skin.colors);
  assert.equal(figure.aura.material.color.getHex(),skin.colors[2]);
  assert.equal(figure.root.children[0].geometry,geo);
 }
 applyDragonCosmeticPreview(THREE,figure,visual,null);
 assert.deepEqual(figure.cosmeticMaterials.map(m=>m.color.getHex()),DRAGON_PALETTES[visual.key]);
 const resources=new Set();figure.root.traverse(n=>{if(n.geometry)resources.add(n.geometry);if(n.material)resources.add(n.material);});for(const r of resources)r.dispose();
});
test("imported preview does not mutate shared materials or accumulate tint",()=>{
 const visual=projectDragonVisual({dragon_key:"ember_wyrm",level:1}),template=new THREE.Group();
 const mat=new THREE.MeshStandardMaterial({color:0xabcdef}),geo=new THREE.BoxGeometry();
 template.add(new THREE.Mesh(geo,mat));
 const figure=makeImportedDragonFigure(THREE,r=>r.clone(true),{template,animations:[new THREE.AnimationClip("flight",1,[])],animation:"flight"},visual,"high");
 const original=figure.materials[0].color.clone();
 for(const skin of DRAGON_COSMETIC_PREVIEWS)applyDragonCosmeticPreview(THREE,figure,visual,skin.id);
 applyDragonCosmeticPreview(THREE,figure,visual,null);
 assert.ok(figure.materials[0].color.equals(original));assert.equal(mat.color.getHex(),0xabcdef);
 disposeImportedDragonFigure(figure);geo.dispose();mat.dispose();
});
test("preview controls are connected locally without requests or storage",async()=>{
 const [html,ui,renderer]=await Promise.all(["kingdom.html","scripts/dragon-cosmetic-preview-ui.js","scripts/kingdom-3d.js"].map(p=>readFile(new URL("../"+p,import.meta.url),"utf8")));
 assert.match(html,/id="dragonCosmeticSelect"/);assert.match(html,/dragon-cosmetic-preview-ui\.js/);
 assert.doesNotMatch(ui,/fetch\(|localStorage|sessionStorage|runKingdomPanelAction/);
 assert.match(renderer,/addEventListener\("coi:dragon-cosmetic-preview",dragonPreviewHandler\)/);
 assert.equal(renderer.split('removeEventListener("coi:dragon-cosmetic-preview", dragonPreviewHandler)').length-1,2);
});
