import test from "node:test";
import assert from "node:assert/strict";
import {DRAGON_CATALOG} from "../dragon-catalog.js";
import {DRAGON_PALETTES,projectDragonVisual,makeDragonFigure,makeImportedDragonFigure,poseDragon,disposeImportedDragonFigure} from "../scripts/kingdom-dragon-visual.js";
test("nine canonical equipped dragons have visual palettes; invalid keys fail closed",()=>{
 assert.deepEqual(Object.keys(DRAGON_PALETTES).sort(),DRAGON_CATALOG.map(d=>d.key).sort());
 assert.equal(projectDragonVisual(null),null);
 assert.equal(projectDragonVisual({dragon_key:"constructor"}),null);
 for(const d of DRAGON_CATALOG){
  const a=projectDragonVisual({dragon_key:d.key,level:1}),b=projectDragonVisual({dragon_key:d.key,level:1000});
  assert.equal(b.level,100);assert.equal(a.key,d.key);assert.ok(b.scale>a.scale);
  assert.equal(projectDragonVisual({dragon_key:d.key,level:Infinity}).level,1);
 }
});
test("wings are mirrored and reduced motion gives a fixed pose",()=>{
 const figure={wings:[{wing:{rotation:{}},sign:-1},{wing:{rotation:{}},sign:1}]};
 poseDragon(figure,1,true);
 assert.equal(figure.wings[0].wing.rotation.z,-figure.wings[1].wing.rotation.z);
 poseDragon(figure,500,false);
 assert.equal(figure.wings[1].wing.rotation.z,.18);
});

test("imported dragon uses the flight mixer and honors reduced motion",()=>{
 const times=[]; const figure={imported:true,mixer:{setTime(t){times.push(t);}}};
 poseDragon(figure,2.5,true);poseDragon(figure,100,false);
 assert.deepEqual(times,[2.5,0]);
});

test("disposing imported dragon releases clone resources but leaves shared geometry and textures alone",()=>{
 const calls=[]; const root={};
 const figure={root,mixer:{stopAllAction(){calls.push("stop");},uncacheRoot(r){assert.equal(r,root);calls.push("uncache");}},skeletons:[{dispose(){calls.push("skeleton");}}],materials:[{dispose(){calls.push("material");},map:{dispose(){assert.fail("shared texture disposed");}}}]};
 disposeImportedDragonFigure(figure);assert.deepEqual(calls,["stop","uncache","skeleton","material"]);
});

test("all equipped dragons receive distinct proportions without changing the shared template", () => {
 const template = { geometry: {} };
 class Color { lerp() { return this; } }
 class AnimationMixer { clipAction() { return { play() {} }; } }
 const scales = new Set();
 for (const {key} of DRAGON_CATALOG) {
  const root = {
   scale: { set(...values) { scales.add(values.join(",")); } },
   rotation: {}, userData: {}, traverse() {}
  };
  const figure = makeImportedDragonFigure(
   { Color, AnimationMixer },
   source => { assert.equal(source, template); return root; },
   { template, animations: [{name:"flight"}], animation:"flight" },
   projectDragonVisual({dragon_key:key, level:1})
  );
  assert.equal(figure.root.userData.coIDragonKey, key);
 }
 assert.equal(scales.size, DRAGON_CATALOG.length);
 assert.deepEqual(template, {geometry:{}});
});


test("procedural dragon tail follows a bounded wave and reduced motion restores rest pose",()=>{
 const tail=Array.from({length:4},()=>({rotation:{}}));
 const figure={wings:[],tail};
 poseDragon(figure,1,true);
 assert.equal(new Set(tail.map(j=>j.rotation.y)).size,4);
 assert.ok(tail.every(j=>Math.abs(j.rotation.y)<=.12&&Math.abs(j.rotation.x)<=.035));
 poseDragon(figure,Infinity,true);
 assert.ok(tail.every(j=>Number.isFinite(j.rotation.y)&&Number.isFinite(j.rotation.x)));
 poseDragon(figure,4,false);
 assert.ok(tail.every(j=>j.rotation.y===0&&j.rotation.x===0));
});
test("procedural dragons share body geometry within each figure and retain all four tail segments",async()=>{
 const THREE=await import("three");
 const visual=projectDragonVisual({dragon_key:"imperial_drake",level:100});
 const low=makeDragonFigure(THREE,visual,"low"),high=makeDragonFigure(THREE,visual,"high");
 for(const [figure,detail] of [[low,0],[high,1]]){
  const bodies=[];figure.root.traverse(n=>{if(n.isMesh&&n.geometry.type==="IcosahedronGeometry")bodies.push(n);});
  assert.equal(bodies.length,12);
  assert.equal(new Set(bodies.map(n=>n.geometry)).size,1);
  assert.equal(bodies[0].geometry.parameters.detail,detail);
  assert.equal(figure.tail.length,4);
  assert.equal(figure.tail[3].parent,figure.tail[2]);
  const resources=new Set();figure.root.traverse(n=>{if(n.isMesh){resources.add(n.geometry);resources.add(n.material);}});for(const r of resources)r.dispose();
 }
});


test("elemental aura is high-tier only, bounded and follows reduced-motion pose",async()=>{
 const THREE=await import("three");
 for(const {key} of DRAGON_CATALOG){
  const visual=projectDragonVisual({dragon_key:key,level:1});
  const low=makeDragonFigure(THREE,visual,"low"),balanced=makeDragonFigure(THREE,visual,"balanced"),high=makeDragonFigure(THREE,visual,"high");
  assert.equal(low.aura,null);assert.equal(balanced.aura,null);
  assert.equal(high.aura.geometry.attributes.position.count,24);
  assert.equal(high.aura.material.color.getHex(),DRAGON_PALETTES[key][2]);
  assert.equal(high.aura.material.depthWrite,false);
  const geometry=high.aura.geometry;
  poseDragon(high,2,true);assert.notEqual(high.aura.rotation.y,0);
  assert.equal(high.aura.geometry,geometry);
  poseDragon(high,2,false);assert.equal(high.aura.rotation.y,0);
  for(const figure of [low,balanced,high]){
   const resources=new Set();figure.root.traverse(n=>{if(n.geometry)resources.add(n.geometry);if(n.material)resources.add(n.material);});for(const r of resources)r.dispose();
  }
 }
});
test("imported dragon aura is instance-owned and disposed without touching template resources",async()=>{
 const THREE=await import("three");
 const template=new THREE.Group(),visual=projectDragonVisual({dragon_key:"sun_ascendant",level:1});
 const figure=makeImportedDragonFigure(THREE,root=>root.clone(true),{template,animations:[new THREE.AnimationClip("flight",1,[])],animation:"flight"},visual,"high");
 const aura=figure.aura;let disposed=0;
 aura.geometry.addEventListener("dispose",()=>disposed++);aura.material.addEventListener("dispose",()=>disposed++);
 assert.equal(template.children.length,0);assert.equal(aura.parent,figure.root);
 disposeImportedDragonFigure(figure);
 assert.equal(disposed,2);assert.equal(aura.parent,null);assert.equal(figure.aura,null);
});
