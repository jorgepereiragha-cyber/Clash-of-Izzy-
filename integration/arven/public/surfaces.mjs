// All relief and inlay uses map coordinates. Crossing a chunk never rerolls a tile.
import {zones} from './engine.mjs'
import {rng,path,dot,palettes} from './terrain.mjs'
const tau=2*Math.PI
const tiles={}
export async function prepareGround(){
 await Promise.all(['bosque','laje','estrada'].map(async name=>{
  const img=new Image()
  img.src='./art/'+name+'.webp'
  try{await img.decode();tiles[name]=img}catch{} // The painted base also works offline without a tile.
 }))
}
function pattern(c,key,width,fallback){
 const img=tiles[key]
 if(!img)return fallback
 const p=c.createPattern(img,'repeat')
 if(!p?.setTransform)return fallback
 p.setTransform(new DOMMatrix().scale(width/img.width))
 return p
}
export function glow(c,x,y,size,rgb,alpha=1){
 if(size<=0)return
 const g=c.createRadialGradient(x,y,0,x,y,size)
 g.addColorStop(0,'rgba('+rgb+','+alpha+')')
 g.addColorStop(.38,'rgba('+rgb+','+alpha*.42+')')
 g.addColorStop(1,'rgba('+rgb+',0)')
 c.fillStyle=g;c.fillRect(x-size,y-size,size*2,size*2)
}
function ring(c,r,color,w){
 c.lineWidth=w;c.strokeStyle=color;c.beginPath();c.arc(0,0,r,0,tau);c.stroke()
}
function inlay(c,x,y,scale,accent){
 c.save();c.translate(x,y);c.scale(scale,scale)
 const trim='#d5a961',dark='#16202d'
 dot(c,0,0,7.45,'#0b162959')
 ring(c,7.07,dark,.89);ring(c,7.07,'#644732',.77)
 for(const [r,w] of [[7.47,.07],[7.37,.052],[6.78,.05],[6.65,.085],[6.38,.025],[4.6,.065],[4.42,.032],[2.72,.07],[2.42,.08]])
  ring(c,r,trim,w)
 const diamond=(y,w,h,color)=>{
  const pts=[[0,y-h],[w,y],[0,y+h],[-w,y],[0,y-h]]
  path(c,pts,trim,.05);c.fillStyle=color;c.fill()
 }
 for(let j=0;j<96;j++){
  c.rotate(tau/96)
  path(c,[[0,6.8],[j%2?.27:-.27,7.35]],'#ffde96bb',.045)
  if(j%3===0)diamond(7.06,.13,.19,'#ffe8a3')
  if(j%12)continue
  const even=j%24===0
  c.beginPath();c.moveTo(0,even?6.5:5.8);c.lineTo(-.77,3.82);c.lineTo(0,2.56);c.lineTo(.77,3.82);c.closePath()
  c.fillStyle='#1a3444c9';c.fill();c.lineWidth=.065;c.strokeStyle=trim;c.stroke()
  path(c,[[0,even?6.45:5.75],[0,2.7],[-.72,3.8],[0,even?6.45:5.75]],'#a17c47',.04)
  c.fillStyle='#d6a25d80';c.fill()
  diamond(3.95,.21,.61,accent)
  for(const dir of [-1,1]){
   path(c,[[.38*dir,5.85],[.8*dir,4.86],[1.49*dir,4.86],[.92*dir,5.55],[.45*dir,5.55]],trim,.052)
  }
  diamond(7.05,.52,.73,dark);diamond(7.05,.32,.48,accent)
 }
 c.restore()
}
function square(c,stone){
 c.fillStyle=stone;c.fillRect(108,108,40,40)
 c.save();c.translate(128,128)
 for(let i=0;i<4;i++){
  c.rotate(tau/4)
  for(const d of [-1,1]){
   c.fillStyle='#252838b3';c.fillRect(d*2.8-.2,7,.4,13)
   c.fillStyle='#b5915b';c.fillRect(d*2.8-.08,7,.16,13)
   c.fillStyle='#071a3177';c.fillRect(d*2.8-.02,7,.04,13)
  }
  for(let j=0;j<6;j++){
   const x=-1.65+.66*j
   path(c,[[x-.29,8.45],[x,8.74],[x+.29,8.45]],'#dbb570',.06)
  }
 }
 for(const r of [9.55,13.3,18.3]){
  ring(c,r,'#101d2ca6',.31)
  ring(c,r+.09,'#e1b978',.065)
  ring(c,r-.09,'#b8915d',.05)
 }
 c.restore()
 inlay(c,128,128,1,'#50caca')
 glow(c,128,126,6,'12,227,255',.46)
 for(const x of [122,134])for(const y of [122,134]){
  glow(c,x,y,5,'255,151,44',.65)
  dot(c,x,y,1,'#253046');dot(c,x,y,.9,'#c99953');dot(c,x,y,.82,'#263043')
 }
 for(const x of [115,141])for(const y of [116,140]){
  c.fillStyle='#0a101a62';c.fillRect(x-3,y-3,7.8,7.5)
  glow(c,x,y+3.6,3.5,'255,146,40',.57)
 }
}
export function surface(c,z,x,y,size){
 const m=zones[z],p=palettes[z],stone=pattern(c,'laje',14,'#5b6675')
 const road=pattern(c,'estrada',14,'#997455')
 const ground=pattern(c,'bosque',13,'#475f39')
 const paved=[2,3,6].includes(z)
 c.fillStyle=paved?stone:ground;c.fillRect(x,y,size,size)
 c.save()
 if(z){
  c.globalCompositeOperation='color';c.fillStyle=p[0];c.fillRect(x,y,size,size)
  c.globalCompositeOperation='source-over'
  c.fillStyle=['','#efa74788','#0a111ba8','#21103a80','#00476366','#8ad8e640','#37232166'][z];c.fillRect(x,y,size,size)
 }
 c.restore()
 for(let i=x-8;i<=x+size+8;i+=4)for(let j=y-8;j<=y+size+8;j+=4){
  const rand=rng((i+718)*34873+(j+892)*234)
  rand();rand()
  const a=i+rand()*4,b=j+rand()*4,d=2+rand()*5
  if(rand()<.46)glow(c,a,b,d,'4,12,30',.6)
  else glow(c,a,b,d,z===4?'15,239,229':z===2?'255,98,17':'255,217,113',.22)
 }
 const track=line=>{
  path(c,line,'#1c201f55',7.45);path(c,line,'#3b392e77',6.85);path(c,line,road,6.15)
  path(c,line,'#2a232048',6.15);path(c,line,'#c5b48240',4.85)
 }
 if(!z){
  const river=[[0,87],[18,80],[59,82],[93,84],[122,82],[160,82],[213,83],[256,84]]
  path(c,river,'#b39f69',13);path(c,river,'#27768a',10);path(c,river,'#2d8da2',6)
  for(const line of [[[128,10],[128,249]],[[10,128],[245,128]],[[128,158],[111,163],[54,158],[15,160]]])track(line)
  if(x<149&&x+size>107&&y<149&&y+size>107)square(c,stone)
  c.fillStyle='#74543b';c.fillRect(124,77,8,10)
  for(let j=0;j<16;j++){c.fillStyle=j%3?'#ae8959':'#99744c';c.fillRect(124,77+j*.625,8,.57)}
 }else{
  const line=[[m.spawn.x,m.spawn.y],...m.spots.map(v=>[v.x,v.y]),[m.portals[1]?.from.x??70,m.portals[1]?.from.y??10]]
  if(z===5)line.splice(2,1,[62,137],[96,96],[130,56])
  if(!paved)track(line)
 }
 for(const s of m.spots){
  if(Math.abs(s.x-x-size/2)>size/2+11||Math.abs(s.y-y-size/2)>size/2+11)continue
  if(paved)inlay(c,s.x,s.y,.92,p[4])
  else{
   glow(c,s.x,s.y,s.radius+4,'13,28,36',.49)
   c.save();c.translate(s.x,s.y)
   ring(c,s.radius+1.5,'#f8db912e',.09)
   for(let i=0;i<24;i++){
    c.rotate(tau/24)
    path(c,[[-.27,s.radius+1.8],[0,s.radius+1.2],[.27,s.radius+1.8]],'#f7de9866',.07)
   }
   c.restore()
  }
 }
 for(const [l,t,r,b] of m.collision){
  c.fillStyle=!z&&t===77?'#1a677b':z===5?'#c2e7ef':p[1]
  c.fillRect(l,t,r-l,b-t)
 }
 if(z===5)for(const [a,b,w,h] of [[62,137,14,14],[130,56,12,16]]){
  c.fillStyle=stone;c.fillRect(a-w/2,b-h/2,w,h)
  for(const j of [-1,1]){
   c.fillStyle='#d7b160';c.fillRect(a-w/2,b+j*(h/2-1.1),w,.13)
  }
 }
 for(const n of m.npcs)glow(c,n.x,n.y,2.4,'36,204,204',.4)
 for(const {from} of m.portals)glow(c,from.x,from.y,5,'163,64,255',.72)
}
export function bakeShadows(c,chunk,cx,cz,dim){
 const res=dim/64
 c.save();c.scale(res,res);c.translate(32-cx,32-cz)
 for(const [x,z,rx,rz,dx,dz] of chunk.userData.shadows){
  if(rx>3||rz>3){
   c.fillStyle='#0713265e'
   c.fillRect(x-rx+dx,z-rz+dz,rx*2,rz*2)
   c.fillStyle='#05132373'
   c.fillRect(x-rx,z-rz,rx*2,rz*2)
  }else{
   c.beginPath();c.ellipse(x+dx*.57,z+dz*.57,rx+Math.hypot(dx,dz)*.67,rz,Math.atan2(dz,dx),0,tau)
   c.fillStyle='#04091d60';c.fill()
   glow(c,x,z,rx*1.57,'1,8,19',.84)
  }
 }
 c.restore()
}
