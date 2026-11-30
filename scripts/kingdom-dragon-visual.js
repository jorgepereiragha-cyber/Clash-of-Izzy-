// Original procedural art for the equipped dragon, purely visual.
import {getDragonCosmeticPreview} from "./dragon-cosmetic-preview.js";
export const DRAGON_PALETTES=Object.freeze({
 ember_wyrm:[0x326a9f,0xe28a46,0xf2c36e],mist_talon:[0x608db0,0xb9d7e1,0x8cd9f6],
 frost_glimmer:[0x3e87bf,0xb3ebf5,0xd9f7ff],storm_rune:[0x6c4696,0x9d7ee2,0xe4d0ff],
 jade_guardian:[0x347c68,0x75c99c,0xd7b970],abyss_wing:[0x3d325d,0x7351a0,0xca94ff],
 sun_ascendant:[0xbd7937,0xffc367,0xffeab2],astral_aegis:[0xb49763,0x6874ba,0xf4dfaa],
 imperial_drake:[0xb38b41,0x9d483c,0xffdd80]
});

// Width, height and length of the equipped dragon in city space.
const DRAGON_PROPORTIONS = Object.freeze({
  ember_wyrm: [1.02, 1.02, 1.10],
  mist_talon: [1.15, 0.87, 0.96],
  frost_glimmer: [0.97, 1.14, 0.92],
  storm_rune: [1.12, 1.08, 0.96],
  jade_guardian: [0.93, 0.91, 1.18],
  abyss_wing: [1.19, 0.91, 1.03],
  sun_ascendant: [1.13, 1.03, 1.08],
  astral_aegis: [1.05, 1.17, 0.94],
  imperial_drake: [0.99, 1.12, 1.14]
});

function configureDragonRoot(root, visual) {
  const [width, height, length] = DRAGON_PROPORTIONS[visual.key];
  root.scale.set(visual.scale * width, visual.scale * height, visual.scale * length);
  root.rotation.y = -.40;
  root.userData.coIDragonKey = visual.key;
}

export function projectDragonVisual(row) {
 const key=row?.dragon_key;
 if(typeof key!=="string"||!Object.hasOwn(DRAGON_PALETTES,key))return null;
 const value=Number(row.level);
 const level=Number.isFinite(value)?Math.max(1,Math.min(100,Math.floor(value))):1;
 return {key,level,scale:0.72+0.20*(level-1)/99};
}
// A single bounded particle batch, no textures, extra lights or per-frame allocation.
// Only high quality uses the effect; low/balanced retain the original silhouette.
function makeElementalAura(THREE,root,visual,tier){
 if(tier!=="high")return null;
 const count=24,positions=new Float32Array(count*3);
 for(let i=0;i<count;i++){
  const a=i*Math.PI*2/count,r=.92+.18*Math.sin(i*2.4);
  positions[i*3]=Math.cos(a)*r;
  positions[i*3+1]=-.34+.13*Math.sin(a*3);
  positions[i*3+2]=Math.sin(a)*r;
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute("position",new THREE.BufferAttribute(positions,3));
 const material=new THREE.PointsMaterial({color:DRAGON_PALETTES[visual.key][2],size:.045,
  transparent:true,opacity:.65,depthWrite:false,blending:THREE.AdditiveBlending});
 const points=new THREE.Points(geometry,material);
 points.name="coi-dragon-elemental-aura";
 root.add(points);
 return points;
}

export function makeDragonFigure(THREE, visual, tier) {
 const [bodyColor,wingColor,crestColor]=DRAGON_PALETTES[visual.key];
 const root=new THREE.Group(), wings=[], tail=[];
 const bodyMat=new THREE.MeshStandardMaterial({color:bodyColor,roughness:.72,metalness:.12,flatShading:true});
 const wingMat=new THREE.MeshStandardMaterial({color:wingColor,roughness:.79,side:THREE.DoubleSide,flatShading:true});
 const crestMat=new THREE.MeshStandardMaterial({color:crestColor,roughness:.48,metalness:.22});
 function mesh(parent,geom,mat,x,y,z,sx=1,sy=1,sz=1){
  const obj=new THREE.Mesh(geom,mat);obj.position.set(x,y,z);obj.scale.set(sx,sy,sz);
  obj.castShadow=false;obj.receiveShadow=false;parent.add(obj);return obj;
 }
 // Shared only within this figure; scene teardown deduplicates geometry disposal.
 const bodyGeometry=new THREE.IcosahedronGeometry(1,tier==="low"?0:1);
 const body=(x,y,z,sx,sy,sz,parent=root)=>mesh(parent,bodyGeometry,bodyMat,x,y,z,sx,sy,sz);
 body(0,0,0,.32,.35,.68);body(0,.19,.47,.19,.27,.38);body(0,.38,.72,.23,.19,.26);
 body(0,.29,.92,.15,.11,.17);
 // Four existing tail meshes on nested joints, preserving the rest silhouette.
 let tailParent=root;
 for(let i=0;i<4;i++){
  const joint=new THREE.Group();
  joint.position.set(0,i===0?-.10:-.045,i===0?-.48:-.20);
  tailParent.add(joint);tail.push(joint);
  body(0,0,-.12,.17-i*.027,.16-i*.023,.25,joint);
  tailParent=joint;
 }
 for(const s of [-1,1]){
  for(const z of [-.36,.24])body(s*.23,-.25,z,.10,.20,.14);
  const horn=mesh(root,new THREE.ConeGeometry(.065,.23,5),crestMat,s*.12,.58,.68);
  horn.rotation.x=-.35;
  mesh(root,new THREE.SphereGeometry(.04,6,4),crestMat,s*.19,.41,.78);
  const wing=new THREE.Group();wing.position.set(s*.22,.13,.10);root.add(wing);wings.push({wing,sign:s});
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute([
   0,0,0, s*.58,.32,.34, s*1.42,.08,.08, s*1.06,-.04,-.30, s*.69,-.03,-.20, s*.40,-.05,-.48
  ],3));
  geo.setIndex([0,1,2,0,2,3,0,3,4,0,4,5]);geo.computeVertexNormals();
  mesh(wing,geo,wingMat,0,0,0);
  const spar=mesh(wing,new THREE.BoxGeometry(1.25,.045,.055),bodyMat,s*.63,.10,.10);
  spar.rotation.z=s*.10;
 }
 for(let i=0;i<(tier==="high"?5:3);i++){
  mesh(root,new THREE.ConeGeometry(.055,.17,5),crestMat,0,.34-i*.025,.25-i*.22);
 }
 configureDragonRoot(root, visual);
 return {root,wings,tail,cosmeticMaterials:[bodyMat,wingMat,crestMat],aura:makeElementalAura(THREE,root,visual,tier)};
}
// The normalized template owns geometry and textures; each equipped clone owns
// only its tinted materials, skeletons and animation mixer.
export function makeImportedDragonFigure(THREE,cloneSkinned,asset,visual,tier) {
 const clip=asset.animations.find(a=>a.name===asset.animation);
 if(!clip)throw new Error("Dragon flight clip missing");
 const root=cloneSkinned(asset.template),materials=new Map(),skeletons=new Set(),baseColors=new Map();
 const tint=new THREE.Color(DRAGON_PALETTES[visual.key][0]).lerp(new THREE.Color(0xffffff),.35);
 root.traverse(node=>{
  if(node.isSkinnedMesh)skeletons.add(node.skeleton);
  if(!node.isMesh)return;
  const cloneMaterial=original=>{
   if(!materials.has(original)){
    const copy=original.clone();
    if(copy.color){baseColors.set(copy,copy.color.clone());copy.color.multiply(tint);}
    materials.set(original,copy);
   }
   return materials.get(original);
  };
  node.material=Array.isArray(node.material)?node.material.map(cloneMaterial):cloneMaterial(node.material);
  node.castShadow=false;node.receiveShadow=false;
 });
 configureDragonRoot(root, visual);
 const mixer=new THREE.AnimationMixer(root);
 mixer.clipAction(clip).play();
 return {root,imported:true,mixer,materials:[...materials.values()],baseColors,skeletons:[...skeletons],wings:[],aura:makeElementalAura(THREE,root,visual,tier)};
}
export function disposeImportedDragonFigure(figure){
 figure.mixer.stopAllAction();
 figure.mixer.uncacheRoot(figure.root);
 if(figure.aura){figure.aura.removeFromParent();figure.aura.geometry.dispose();figure.aura.material.dispose();figure.aura=null;}
 for(const skeleton of figure.skeletons)skeleton.dispose();
 for(const material of figure.materials)material.dispose();
}
export function poseDragon(figure,time,animated) {
 const elapsed=Number.isFinite(time)?time:0;
 if(figure.aura){
  figure.aura.rotation.y=animated?elapsed*.45:0;
  figure.aura.material.opacity=animated?.55+.10*Math.sin(elapsed*1.5):.65;
 }
 if(figure.imported){figure.mixer.setTime(animated?elapsed:0);return;}
 const phase=animated?Math.sin(elapsed*2.6):0;
 for(const {wing,sign} of figure.wings)wing.rotation.z=sign*(.18+phase*.36);
 // A traveling tail wave follows the wing beat; no additional meshes or lights.
 for(const [index,joint] of (figure.tail||[]).entries()){
  joint.rotation.y=animated?Math.sin(elapsed*2.6-index*.65)*.12:0;
  joint.rotation.x=animated?Math.cos(elapsed*2.6-index*.65)*.035:0;
 }
}

// Recolor only owned materials. Restoring the original uses the untinted clone,
// so repeated previews never accumulate color multiplication or allocate meshes.
export function applyDragonCosmeticPreview(THREE,figure,visual,id){
 const preview=getDragonCosmeticPreview(id),key=preview?.id||null;
 if(figure.cosmeticPreviewId===key)return;
 const colors=preview?.colors||DRAGON_PALETTES[visual.key];
 if(figure.imported){
  const tint=new THREE.Color(colors[0]).lerp(new THREE.Color(0xffffff),.35);
  for(const [mat,base] of figure.baseColors||[])mat.color.copy(base).multiply(tint);
 }else{
  for(const [index,mat] of (figure.cosmeticMaterials||[]).entries())mat.color.setHex(colors[index]);
 }
 figure.aura?.material.color.setHex(colors[2]);
 figure.cosmeticPreviewId=key;
}
