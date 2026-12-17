// CPU depth buffer for the same upright meshes as WebGL. Sorting triangles by their
// centers lets a long roof, wall or bridge cut through everything behind it.
import {Matrix4,Vector3,Color} from './vendor/three.module.js'
const va=new Vector3(),vb=new Vector3(),vc=new Vector3(),normal=new Vector3(),base=new Color(),m4=new Matrix4(),lit=new Color()
const sun=new Vector3(-.56,.79,.42).normalize()
function project(canvas,obj,cx,cz,scale,originY,ground=false){
 const w=canvas.width,h=canvas.height,c=canvas.getContext('2d')
 const pic=ground?c.getImageData(0,0,w,h):c.createImageData(w,h)
 const depth=new Float32Array(w*h);depth.fill(-Infinity)
 const data=pic.data
 obj.updateMatrixWorld(true)
 obj.traverse(o=>{
  if(!o.isMesh)return
  const geo=o.geometry,vertex=geo.attributes.position,idx=geo.index?.array,N=idx?.length||vertex.count
  for(let k=0;k<(o.isInstancedMesh?o.count:1);k++){
   if(o.isInstancedMesh){o.getMatrixAt(k,m4);o.getColorAt(k,base)}
   else{m4.copy(o.matrixWorld);base.copy(o.material.color)}
   for(let i=0;i<N;i+=3){
    va.fromBufferAttribute(vertex,idx?idx[i]:i).applyMatrix4(m4)
    vb.fromBufferAttribute(vertex,idx?idx[i+1]:i+1).applyMatrix4(m4)
    vc.fromBufferAttribute(vertex,idx?idx[i+2]:i+2).applyMatrix4(m4)
    const x=w*.5+(va.x-cx)*scale,y=originY+(va.z-va.y-cz)*scale
    const dx=(vb.x-va.x)*scale,dy=(vb.z-vb.y-va.z+va.y)*scale
    const ex=(vc.x-va.x)*scale,ey=(vc.z-vc.y-va.z+va.y)*scale
    const det=dx*ey-dy*ex
    if(det>=-.0001)continue
    const left=Math.max(0,Math.floor(x+Math.min(0,dx,ex))),top=Math.max(0,Math.floor(y+Math.min(0,dy,ey)))
    const right=Math.min(w,Math.ceil(x+Math.max(0,dx,ex))),bottom=Math.min(h,Math.ceil(y+Math.max(0,dy,ey)))
    if(left>=right||top>=bottom)continue
    const z=va.y+va.z,db=vb.y+vb.z-z,dc=vc.y+vc.z-z
    normal.crossVectors(vb.sub(va),vc.sub(va)).normalize()
    const power=.38+Math.max(0,sun.dot(normal))*.95+.16*normal.y
    lit.copy(base).multiplyScalar(power).convertLinearToSRGB()
    const R=lit.r*255,G=lit.g*255,B=lit.b*255
    for(let py=top;py<bottom;py++)for(let px=left;px<right;px++){
     const X=px+.5-x,Y=py+.5-y
     const b=(X*ey-Y*ex)/det,a=(Y*dx-X*dy)/det
     if(a<-.00001||b<-.00001||a+b>1.00001)continue
     const n=px+py*w,d=z+b*db+a*dc
     if(d<=depth[n]||ground&&d<cz+(py+.5-originY)/scale)continue
     depth[n]=d
     const off=4*n
     data[off]=R;data[off+1]=G;data[off+2]=B;data[off+3]=255
    }
   }
  }
 })
 c.putImageData(pic,0,0)
}
export function decorate(ground,chunk,cx,cz){
 project(ground,chunk,cx,cz,ground.width/64,ground.height/2,true)
 for(const m of chunk.children)m.dispose()
}
const frames=new Map()
export function actor(ctx,b,a,r,x,y,u){
 const swinging=(a===r?r.cd.attack/r.s.rate:a.swing)>0
 const key=[b.key,!!a.elite,!!a.boss,a.hit>0,Math.round(a.face*5),a.walk?Math.floor(r.time*9)%6:0,swinging?Math.ceil((a===r?r.cd.attack:a.swing)*9):0,b.wings.length?Math.floor(r.time*7)%6:0].join('|')
 let img=frames.get(key)
 const size=a.boss||a.wall?480:320,s=a.boss||a.wall?36:49,oy=size*.7
 if(!img){
  img=document.createElement('canvas');img.width=img.height=size
  project(img,b.g,a.x,a.z,s,oy)
  if(frames.size>=56)frames.delete(frames.keys().next().value)
  frames.set(key,img)
 }
 ctx.drawImage(img,x-u*size*.5/s,y-u*oy*.707/s,u*size/s,u*size*.707/s)
}
