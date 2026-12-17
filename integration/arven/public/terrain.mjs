import {surface} from './surfaces.mjs'
import {zones,blocked,safe} from './engine.mjs'
export const palettes=[
 ['#566c3b','#293f30','#99ad5c','#ab8750','#4bf2ed'],
 ['#cc9852','#85582e','#ffe08e','#ecd48f','#76eade'],
 ['#38424a','#19212d','#8f937e','#66594b','#ff8c38'],
 ['#4c406a','#231b38','#a99ccf','#705f82','#d89aff'],
 ['#226476','#0a354e','#4bd3db','#50859c','#5cf9db'],
 ['#51868b','#334a5e','#b1dbc5','#cdab79','#ffdf75'],
 ['#665347','#322835','#dbbf85','#a58a67','#ff7953']]
export function rng(seed){let r=seed|0;return ()=>{r=(Math.imul(1664525,r)+1013904223)>>>0;return r/4294967296}}
export function dot(c,x,y,r,color){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill()}
export function path(c,pts,color,w){c.beginPath();for(const p of pts)c.lineTo(...p);c.strokeStyle=color;c.lineWidth=w;c.stroke()}
export function points(m){return [...m.spots.map((o,i)=>({...o,i,cat:0})),...m.npcs.map((o,i)=>({...o,i,cat:1})),...m.portals.map((g,i)=>({...g.from,i,name:zones.find(v=>v.map_id===g.to_map).name,level:g.min_level,cat:2}))]}
export const poiColors=['#ffac73','#78eed8','#cab0ff']
export function paint(c,z,x0,y0,size,dim,overview=false){
 const m=zones[z],pal=palettes[z],u=dim/size,rand=rng(101+z*337+Math.floor(x0)*23+Math.floor(y0)*113)
 c.save();c.scale(u,u);c.translate(-x0,-y0)
 if(!overview){c.lineCap='round';surface(c,z,x0,y0,size);c.restore();return}
 c.fillStyle=pal[0];c.fillRect(x0,y0,size,size)
 c.globalAlpha=.22
 for(let i=0;i<480;i++){
  const x=x0+rand()*size,y=y0+rand()*size,r=(.01+.105*rand())*size
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,rand()>.6?pal[2]:pal[1]);g.addColorStop(1,'transparent');dot(c,x,y,r,g)
 }
 c.globalAlpha=1;c.lineCap='round'
 if(!z){
  const river=[[0,87],[18,80],[59,82],[93,84],[122,82],[160,82],[213,83],[256,84]]
  path(c,river,'#b39f69',13);path(c,river,'#27768a',10);path(c,river,'#2d8da2',6)
  c.fillStyle='#847755';c.fillRect(108,108,40,40)
  for(const a of [[[128,10],[128,249]],[[10,128],[245,128]],[[128,158],[111,163],[54,158],[15,160]]]){
   path(c,a,'#4d522c55',7.5);path(c,a,pal[3],6);path(c,a,'#c8ab71',4.5)
  }
  for(const d of [19,13,7]){dot(c,128,128,d,'#59594499');dot(c,128,128,d-.35,d===7?'#998a68':'#a99c74')}
  dot(c,128,126,1.7,'#64c1c5')
  c.fillStyle='#99805c';c.fillRect(124,77,8,10)
 }else{
  const track=[[m.spawn.x,m.spawn.y],...m.spots.map(v=>[v.x,v.y]),[m.portals[1]?.from.x??70,m.portals[1]?.from.y??10]]
  if(z===5)track.splice(2,1,[62,137],[96,96],[130,56])
  if(z!==2){path(c,track,pal[1]+'77',9);path(c,track,pal[3],6)}
 }
 for(const [l,t,r,b] of m.collision){
  c.fillStyle=z===0&&t===77?'#247c95':z===5?'#c2e7ef':pal[1]
  c.fillRect(l,t,r-l,b-t)
  if(overview){c.strokeStyle='#fdd89a88';c.lineWidth=.34;c.strokeRect(l,t,r-l,b-t)}
 }
 if(overview){
  for(let i=0;i<1500;i++){
   let x=x0+rand()*size,y=y0+rand()*size
   if(!z&&(Math.abs(128-x)<7||Math.abs(128-y)<6||safe(m,x,y)||Math.abs(y-82)<6)||blocked(m,x,y))continue
   const r=rand()*size*.007
   dot(c,x,y,r,pal[1]+'99');dot(c,x-.3*r,y-.3*r,.55*r,pal[2]+'66')
  }
  c.strokeStyle='#ffffff1c';c.lineWidth=size/800
  for(let i=1;i<8;i++){let j=i*size/8;path(c,[[x0,j+y0],[x0+size,j+y0]],'#ffffff20',size/800);path(c,[[x0+j,y0],[x0+j,y0+size]],'#ffffff20',size/800)}
  if(!z){
   c.fillStyle='#c0b088'
   for(let i of [108,148])for(let j of [108,148]){
    dot(c,i,j,2.75,'#514137');dot(c,i,j,2.33,'#c6ab79');dot(c,i,j,1.58,'#86392a')
   }
   for(let i of [115,141])for(let j of [116,140]){
    c.fillStyle='#ce9354';c.fillRect(i-3,j-2.5,6,5)
    c.fillStyle='#7e3726';c.fillRect(i-3,j-2.5,6,2.5)
   }
   for(let i of [124,132])for(let j of [77,87])dot(c,i,j,1.6,'#e0c489')
   for(let i of [120,135])for(let j=178;j<217;j+=9){
    path(c,[[i,j-2],[i,j+2]],'#dfd5b8',.85);path(c,[[i-1.4,j-.55],[i+1.4,j-.55]],'#dfd5b8',.85)
   }
   c.strokeStyle='#98ffe1';c.lineWidth=.7;c.strokeRect(108,108,40,40)}
 }
 c.restore()
}
export function extent(z,cat,mini=false){
 return !mini&&z===0&&cat===1?{x:80,y:60,size:96}:{x:0,y:0,size:zones[z].size.width}
}
export function chart(canvas,z,cat,chosen,run,mini=false){
 const c=canvas.getContext('2d'),m=zones[z],dim=canvas.width,area=extent(z,cat,mini),u=dim/area.size
 if(canvas.base!==z||canvas.size!==area.size){
  const b=document.createElement('canvas');b.width=b.height=dim;paint(b.getContext('2d'),z,area.x,area.y,area.size,dim,true);canvas.mapArt=b;canvas.base=z;canvas.size=area.size
 }
 c.drawImage(canvas.mapArt,0,0)
 const list=points(m)
 for(const p of list){
  if(!mini&&p.cat!==cat)continue
  const x=(p.x-area.x)*u,y=(p.y-area.y)*u,active=!mini&&chosen===p.i
  const radius=mini?4:Math.min(dim*.031,9*u)
  if(active)dot(c,x,y,radius+7,'#ffdc72')
  dot(c,x,y,radius+2,'#161c24');dot(c,x,y,radius,poiColors[p.cat])
  if(!mini){c.font='bold '+Math.floor(radius*1.22)+'px Arial';c.fillStyle='#162536';c.textAlign='center';c.textBaseline='middle';c.fillText(p.i+1,x,y)}
 }
 if(run&&run.p.zone===z){
  dot(c,(run.x-area.x)*u,(run.z-area.y)*u,mini?9:12,'#06121e');dot(c,(run.x-area.x)*u,(run.z-area.y)*u,mini?6:9,'white')
 }
 c.fillStyle='white';c.textAlign='left';c.font='bold '+Math.floor(dim*.05)+'px Georgia';c.fillText('N',dim*.025,dim*.062)
}

