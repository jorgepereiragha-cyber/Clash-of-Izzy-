import * as T from './vendor/three.module.js'
import {shapes} from './models.mjs'
import {glow} from './surfaces.mjs'

// Rig transforms stay independent. The renderer draws one group of instances per primitive.
export function actorLayer(stage){
 const material=new T.MeshPhongMaterial({color:0xffffff,flatShading:true,shininess:26,specular:0x252333})
 const parts=new Map()
 for(const geo of shapes.slice(0,4)){
  const batch=new T.InstancedMesh(geo,material,128)
  batch.count=0;batch.frustumCulled=false;batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
  stage.add(batch);parts.set(geo,batch)
 }
 const tex=document.createElement('canvas');tex.width=tex.height=64
 glow(tex.getContext('2d'),32,32,32,'3,8,15',.97)
 const shadow=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:new T.CanvasTexture(tex),transparent:true,depthWrite:false}),16)
 shadow.frustumCulled=false;stage.add(shadow)
 const stamp=new T.Object3D();stamp.rotation.x=-Math.PI/2
 return bodies=>{
  shadow.count=0
  for(const b of parts.values())b.count=0
  for(const [a,b] of bodies){
   const scale=b.g.scale.x
   stamp.position.set(a.x+.16,.012,a.z-.09)
   stamp.scale.set(a.wall?10:3.45*scale,a.wall?3.9:2.48*scale,1)
   stamp.updateMatrix();shadow.setMatrixAt(shadow.count++,stamp.matrix)
   b.g.updateMatrixWorld(true)
   b.g.traverse(o=>{
    if(!o.isMesh)return
    let piece=parts.get(o.geometry)
    if(piece.count===piece.instanceMatrix.count){
     const old=piece
     piece=new T.InstancedMesh(o.geometry,material,old.count*2)
     piece.count=old.count;piece.frustumCulled=false
     piece.instanceMatrix.setUsage(T.DynamicDrawUsage);piece.instanceMatrix.array.set(old.instanceMatrix.array)
     piece.setColorAt(0,o.material.color);piece.instanceColor.array.set(old.instanceColor.array)
     stage.remove(old);old.dispose();stage.add(piece);parts.set(o.geometry,piece)
    }
    piece.setMatrixAt(piece.count,o.matrixWorld);piece.setColorAt(piece.count++,o.material.color)
   })
  }
  shadow.instanceMatrix.needsUpdate=true
  for(const b of parts.values())if(b.count){
   b.instanceMatrix.needsUpdate=true;b.instanceColor.needsUpdate=true
  }
 }
}
export function pose(b,a,r){
 const hero=a===r,time=r.time
 b.g.position.set(a.x,0,a.z);b.g.rotation.y=a.wall?0:a.face
 if(a.wall)return
 const stride=Math.sin(time*12)*a.walk
 const attack=hero?Math.max(0,1-(r.s.rate-r.cd.attack)/Math.min(.29,r.s.rate)):a.swing/.34
 const swing=Math.sin(Math.PI*attack)
 b.g.scale.setScalar(a.boss?1.62:a.elite?1.18:hero?1.23:.98)
 b.torso.position.y=.82+Math.abs(stride)*.087+Math.sin(time*3)*.032
 b.torso.rotation.x=a.hit>0?-.24:swing*.31
 b.torso.rotation.y=swing*.36
 b.feet.forEach((f,j)=>{f.rotation.x=(j%2?-.62:.62)*stride})
 b.arms.forEach((f,j)=>{f.rotation.x=(j?.45:-.45)*stride-(j?.24+swing*1.23:0)})
 b.wings.forEach((v,j)=>{v.rotation.y=(j?-1:1)*(.39+.31*Math.sin(time*4))})
}
