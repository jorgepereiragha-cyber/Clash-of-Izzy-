import assert from 'node:assert/strict'
import {Matrix4,Vector3,Box3,Group} from '../public/vendor/three.module.js'
import {zones,Run,create,blocked} from '../public/engine.mjs'
import {heroes} from '../public/heroes.mjs'
import {body,scenery} from '../public/models.mjs'
import {stairs,towers,beacons} from '../public/foundations.mjs'

// Convex primitives. A contact requires overlapping projections on face normals
// and edge cross products, not just intersecting bounding boxes.
const eps=.001
const add=(axes,v)=>{
 if(v.lengthSq()<1e-10)return
 v.normalize()
 if(!axes.some(n=>Math.abs(n.dot(v))>1-1e-8))axes.push(v)
}
function solid(geo,matrix){
 const v=geo.attributes.position,idx=geo.index?.array
 const verts=Array.from({length:v.count},(_,i)=>new Vector3().fromBufferAttribute(v,i).applyMatrix4(matrix))
 const bounds=new Box3().setFromPoints(verts).expandByScalar(eps)
 const pt=i=>verts[idx?idx[i]:i]
 let axes,edges
 return {verts,bounds,init(){
  if(axes)return
  axes=this.axes=[];edges=this.edges=[]
  for(let i=0;i<(idx?.length||v.count);i+=3){
   const a=pt(i),b=pt(i+1),c=pt(i+2),u=b.clone().sub(a),w=c.clone().sub(a)
   add(axes,u.clone().cross(w));add(edges,u);add(edges,w);add(edges,b.clone().sub(c))
  }
 }}
}
function touches(a,b){
 if(!a.bounds.intersectsBox(b.bounds))return false
 a.init();b.init()
 const apart=n=>{
  let lo=Infinity,hi=-Infinity,L=Infinity,H=-Infinity
  for(const v of a.verts){const d=v.dot(n);lo=Math.min(lo,d);hi=Math.max(hi,d)}
  for(const v of b.verts){const d=v.dot(n);L=Math.min(L,d);H=Math.max(H,d)}
  return hi+eps<L||H+eps<lo
 }
 if(a.axes.some(apart)||b.axes.some(apart))return false
 const n=new Vector3()
 for(const u of a.edges)for(const v of b.edges){
  n.crossVectors(u,v)
  if(n.lengthSq()>1e-10&&apart(n.normalize()))return false
 }
 return true
}
function grounded(group,name){
 const mat=new Matrix4(),stack=[],waiting=new Set()
 group.updateMatrixWorld(true)
 group.traverse(o=>{
  if(!o.isMesh)return
  for(let i=0;i<(o.isInstancedMesh?o.count:1);i++){
   if(o.isInstancedMesh)o.getMatrixAt(i,mat)
   else mat.copy(o.matrixWorld)
   const s=solid(o.geometry,mat)
   assert(s.bounds.max.y>0,'Submerso em '+name)
   if(s.bounds.min.y<=0)stack.push(s)
   else waiting.add(s)
  }
 })
 const count=stack.length+waiting.size
 while(stack.length&&waiting.size){
  const a=stack.pop()
  for(const b of waiting)if(touches(a,b)){stack.push(b);waiting.delete(b)}
 }
 const gaps=[...waiting].slice(0,6).map(s=>s.bounds.getCenter(new Vector3()).toArray().map(v=>v.toFixed(2)))
 assert.equal(waiting.size,0,name+' sem apoio '+JSON.stringify(gaps))
 return count
}
const p=create(heroes[0].id);p.level=450
const r=new Run(p)
let tests=0,total=0
for(const [i,m] of zones.entries()){
 r.travel(i)
 const points=[m.spawn,...m.spots,...m.portals.map(o=>o.from),...m.npcs]
 for(const [l,t,x,y] of m.collision)points.push({x:(l+x)/2,y:(t+y)/2})
 const positions=new Set(points.map(({x,y})=>[Math.round(x/12)*12,Math.round(y/12)*12].join(',')))
 for(const pos of positions){
  const chunk=scenery(r,...pos.split(',').map(Number))
  total+=grounded(chunk,m.name+' '+pos)
  for(const mesh of chunk.children)mesh.dispose()
  tests++
 }
 for(const [x,z] of towers[m.map_id]||[])assert(blocked(m,x,z))
 console.log(m.name,positions.size,'cenários')
}
assert(blocked(zones[3],stairs.x,stairs.z))
for(const [x,z] of [...beacons,[128,126],[118,108]])assert(blocked(zones[0],x,z))
assert(blocked(zones[6],70,14))
r.travel(6,0)
for(const e of r.enemies){
 const b=body(new Group(),r,e)
 grounded(b.g,'Muralha')
}
console.log(tests,'cenários,',total,'instâncias estruturais e de ambiente com caminho de apoio até o chão')
