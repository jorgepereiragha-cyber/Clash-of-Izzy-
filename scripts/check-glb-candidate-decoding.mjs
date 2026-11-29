import {readFile,writeFile} from "node:fs/promises";
import assert from "node:assert/strict";
import {Box3,Vector3,AnimationMixer} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {MeshoptDecoder} from "three/addons/libs/meshopt_decoder.module.js";

// Only self-contained texture-free candidates; no browser or network needed.
if(typeof globalThis.ProgressEvent==="undefined")globalThis.ProgressEvent=class extends Event{
 constructor(type,init={}){super(type);Object.assign(this,init);}
};
await MeshoptDecoder.ready;
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const names=["siege_workshop","stable","swordsman","lumber_mill","farm"];
const load=async p=>{const b=await readFile(p);return loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),"");};
const bounds=g=>{
 g.scene.updateMatrixWorld(true);
 g.scene.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.update();});
 const b=new Box3().setFromObject(g.scene,true);
 assert.ok(!b.isEmpty());
 const size=b.getSize(new Vector3()),center=b.getCenter(new Vector3());
 assert.ok([...size.toArray(),...center.toArray()].every(Number.isFinite));
 return {size,center};
};
function compareBounds(a,b,label){
 const aa=bounds(a),bb=bounds(b);
 const scale=Math.max(aa.size.length(),1e-6);
 const sizeError=aa.size.distanceTo(bb.size)/scale;
 const centerError=aa.center.distanceTo(bb.center)/scale;
 assert.ok(sizeError<=.015&&centerError<=.015,label+" bounding deviation "+sizeError+" / "+centerError);
 return {sizeError,centerError};
}
const results=[];
for(const name of names){
 const a=await load("assets/3d/quaternius/"+name+".glb");
 const b=await load("glb-candidates/"+name+".glb");
 const rest=compareBounds(a,b,name);
 assert.deepEqual(a.animations.map(x=>x.name).sort(),b.animations.map(x=>x.name).sort());
 const poses=[];
 for(const clip of a.animations){
  const other=b.animations.find(x=>x.name===clip.name);
  assert.ok(Math.abs(other.duration-clip.duration)<=.02,name+" animation duration");
  const am=new AnimationMixer(a.scene),bm=new AnimationMixer(b.scene);
  const ac=am.clipAction(clip),bc=bm.clipAction(other);
  ac.play();bc.play();
  for(const fraction of [0,.25,.5,.75,.99]){
   am.setTime(clip.duration*fraction);bm.setTime(other.duration*fraction);
   poses.push({clip:clip.name,fraction,...compareBounds(a,b,name+"/"+clip.name+"/"+fraction)});
  }
  am.stopAllAction();bm.stopAllAction();am.uncacheRoot(a.scene);bm.uncacheRoot(b.scene);
 }
 results.push({name,rest,animationCount:a.animations.length,poses});
}
await writeFile("glb-candidates/decoded-report.json",JSON.stringify({decoder:"Three.js MeshoptDecoder",toleranceRelative:.015,results,physicalVisualApproval:false},null,2)+"\n");
console.log("Decoded bounds and sampled animation poses verified:",results.map(x=>x.name).join(", "));
