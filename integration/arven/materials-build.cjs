// The tiles repeat at the edges. Run with sharp available to bake the three reliefs.
const sharp=require('sharp')
const dim=512, size=dim*dim
const index=(x,y)=>(x+dim)%dim+dim*((y+dim)%dim)
const sat=(n,m=1)=>Math.max(0,Math.min(n,m))
const mix=(a,b,t)=>a+(b-a)*t
const smooth=x=>x*x*(3-2*x)
let state=892
const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
function field(n){
 const grid=Float32Array.from({length:n*n},rand)
 const at=(x,y)=>grid[(x+n)%n+n*((y+n)%n)]
 return (x,y)=>{
  const u=x*n/dim,v=y*n/dim,X=Math.floor(u),Y=Math.floor(v)
  return mix(mix(at(X,Y),at(X+1,Y),smooth(u-X)),mix(at(X,Y+1),at(X+1,Y+1),smooth(u-X)),smooth(v-Y))
 }
}
const [a,b,c,d,e,f,g]=[3,7,14,28,56,112,224].map(field)
function paving(x,y){
 const row=Math.floor(y/32),dx=x+((row+16)%2)*32
 const i=Math.floor(dx/64),u=dx-i*64,v=y-32*row
 const h=Math.min(u,64-u),t=Math.min(v,32-v)
 const edge=Math.min(h,t,(h+t-3)*.75)+2*(g(x,y)-.5)+1.4*(f(x,y)-.5)
 return [edge,b(i*64,row*32)]
}
function stones(x,y){
 let min=100,second=100,value
 const u=x/16,v=y/16
 for(let i=Math.floor(u)-1;i<=Math.floor(u)+1;i++)
 for(let j=Math.floor(v)-1;j<=Math.floor(v)+1;j++){
  const dx=i+.1+.8*d(i*16,j*16)-u,dy=j+.1+.8*f(i*16,j*16)-v
  const dist=dx*dx+dy*dy
  if(dist<min){second=min;min=dist;value=c(i*16,j*16)}
  else if(dist<second)second=dist
 }
 return [(Math.sqrt(second)-Math.sqrt(min))*10+.9*(g(x,y)-.5),value]
}
async function bake(kind){
 const relief=new Float32Array(size),hue=new Float32Array(size),moss=new Float32Array(size)
 const data=Buffer.alloc(size*3)
 for(let y=0;y<dim;y++)for(let x=0;x<dim;x++){
  const i=index(x,y),large=a(x,y)*.46+b(x,y)*.32+c(x,y)*.22
  const small=d(x,y)*.39+e(x,y)*.31+f(x,y)*.19+g(x,y)*.11
  const fine=rand()-.5,noise=large*.54+small*.46
  if(kind==='bosque'){
   hue[i]=.49+(noise-.5)*1.45+fine*.13
   relief[i]=(small-.5)*3+g(x,y)*.55+fine*.28
   moss[i]=smooth(sat((b(x,y)*.52+small*.48-.39)*3))
  }else{
   const [distance,value]=kind==='laje'?paving(x,y):stones(x,y)
   const tile=smooth(sat((distance-.1)/3.3))
   const seam=smooth(sat((distance-.15)/1.4))
   relief[i]=tile*1.22+small*1.35+g(x,y)*.23+fine*.12
   hue[i]=.36+value*.29+(noise-.5)*.7+fine*.085-(1-seam)*.26
   moss[i]=smooth(sat((b(x,y)*.52+small*.48-.55)*5))*(1-.79*tile)
  }
 }
 for(let y=0;y<dim;y++)for(let x=0;x<dim;x++){
  const i=index(x,y),n=hue[i],t=moss[i]
  const light=(relief[index(x+1,y+1)]-relief[index(x-1,y-1)])*32
  const rgb=kind==='bosque'?[n*114+t*9,n*125+t*42,42+n*47-t*18]:
            kind==='laje'?[n*157+8-t*34,n*171+17-t*15,n*179+25-t*67]:
            [n*220+22-t*54,n*178+24-t*19,n*146+12-t*18]
  rgb.forEach((v,j)=>data[i*3+j]=sat(v+light,255))
 }
 await sharp(data,{raw:{width:dim,height:dim,channels:3}}).webp({quality:92}).toFile('public/art/'+kind+'.webp')
}
;(async()=>{for(const name of ['laje','bosque','estrada'])await bake(name)})()
