import * as T from './vendor/three.module.js'
import {rng,palettes} from './terrain.mjs'
import {safe,blocked} from './engine.mjs'
import {beacons,towers,stairs} from './foundations.mjs'
const pi=Math.PI,cos=Math.cos,sin=Math.sin
const gable=new T.BufferGeometry()
gable.setAttribute('position',new T.Float32BufferAttribute([-.5,0,-.5,.5,0,-.5,0,1,-.5,-.5,0,.5,.5,0,.5,0,1,.5],3))
gable.setIndex([2,1,0,3,4,5,0,1,4,4,3,0,0,3,5,5,2,0,1,2,5,5,4,1])
gable.computeVertexNormals()
export const shapes=[new T.BoxGeometry(),new T.DodecahedronGeometry(.55),new T.ConeGeometry(.57,1,8),new T.CylinderGeometry(.5,.5,1,12),gable]
const materials=new Map()
function mat(col){
 if(!materials.has(col))materials.set(col,new T.MeshLambertMaterial({color:col,flatShading:true}))
 return materials.get(col)
}
function group(parent,x=0,y=0,z=0){const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g}
function shape(i){return(g,c,x,y,z,w,h,d,rx=0,rz=0,ry=0)=>{
 const o=new T.Mesh(shapes[i],mat(c));o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.set(rx,ry,rz);g.add(o);return o
}}
const [box,orb,cone,rod,roofBlock]=shapes.map((_,i)=>shape(i))
function batch(root){
 root.updateMatrixWorld(true)
 const b=new T.Group()
 for(const geo of shapes){
  const arr=root.children.filter(o=>o.geometry===geo)
  if(!arr.length)continue
  const m=new T.InstancedMesh(geo,mat('#ffffff'),arr.length)
  arr.forEach((o,i)=>{m.setMatrixAt(i,o.matrixWorld);m.setColorAt(i,o.material.color)})
  b.add(m)
 }
 b.userData.shadows=root.userData.shadows;return b
}
const gold='#edb454',iron='#405064',white='#e4e2d7',leather='#412739'
function shade(g,x,z,rx,rz,dx=0,dz=0){g.userData.shadows.push([x,z,rx,rz,dx,dz])}
function tower(g,x,z,h=4){
 shade(g,x,z,1.6,1.6,h*.51,-h*.28)
 rod(g,'#343346',x,.23,z,2.71,.5,2.71)
 rod(g,'#827973',x,h/2,z,2.32,h,2.32)
 for(const y of [.54,h-.35,h])rod(g,y===h?gold:'#c1ad8b',x,y,z,2.58,.17,2.58)
 for(let i=0;i<8;i++){
  const a=i*pi/4
  box(g,'#cbbda3',x+sin(a)*1.12,h-.02,z+cos(a)*1.12,.54,.6,.48,0,0,a)
  box(g,'#38293a',x+sin(a)*1.15,h-1,z+cos(a)*1.15,.27,.8,.09,0,0,a)
  box(g,'#ffe28f',x+sin(a)*1.18,h-1,z+cos(a)*1.18,.15,.66,.08,0,0,a)
 }
 cone(g,'#571e32',x,h+1,z,2.92,2.12,2.92)
 cone(g,'#a9393c',x,h+1.39,z,2,1.52,2)
 rod(g,gold,x,h+2.09,z,.12,1.05,.12)
 orb(g,gold,x,h+2.62,z,.26,.3,.26)
}
function cottage(g,x,z,roof){
 shade(g,x,z,3.65,3.65,2,-1.1)
 const wood='#492c24',plaster='#ecd4a3',angle=Math.atan2(1.85,2.9)
 box(g,'#524c50',x,.22,z,6,.5,6)
 box(g,plaster,x,1.7,z,5.8,2.64,5.8)
 roofBlock(g,plaster,x,3,z,5.8,1.85,5.8)
 for(const i of [-1,1]){
  const front=z+i*2.91
  box(g,wood,x,2.94,front,5.86,.21,.16)
  box(g,wood,x,3.79,front,.2,2.1,.16)
  for(const side of [-1,1]){
   box(g,wood,x+side*2.77,1.62,front,.24,2.97,.17)
   box(g,wood,x+side*1.39,3.8,front,.14,1.18,.12,0,-side*.92)
  }
  // The roof is a continuous plane above a solid triangular gable, with a timber fascia.
  box(g,roof,x+i*1.58,3.865,z,3.89,.23,6.6,0,-i*angle)
  for(let j=1;j<=8;j++){
   const d=j*.39
   box(g,j%2?wood:'#221c2c',x+i*d,5-d*Math.tan(angle),z,.089,.071,6.62,0,-angle*i)
  }
  for(const side of [-1,1])box(g,wood,x+i*1.58,3.87,z+side*3.28,3.94,.27,.16,0,-i*angle)
  const a=x+i*1.81
  box(g,wood,a,1.66,z+2.94,1.12,1.58,.19)
  box(g,'#ffc664',a,1.66,z+3.04,.88,1.23,.1)
  box(g,wood,a,1.66,z+3.09,.095,1.3,.1)
  box(g,wood,a,1.76,z+3.09,1.03,.09,.1)
  box(g,wood,a,.98,z+3.1,1.35,.19,.42)
 }
 box(g,wood,x,1.1,z+2.97,1.4,2.2,.23)
 box(g,'#795035',x,1,z+3.09,1.16,2,.09)
 box(g,'#54301e',x,4.97,z,.26,.26,6.83)
 box(g,'#917258',x-1.78,3.59,z-1.85,.79,3.14,.72)
 box(g,'#4a3935',x-1.78,5.15,z-1.85,.96,.24,.89)
}
function plaza(g){
 for(const [x,z] of beacons){
  const i=x<128?-1:1
  shade(g,x,z,.89,.89,1.6,-.87)
  rod(g,iron,x,.2,z,1.31,.43,1.31);rod(g,gold,x,.45,z,1.07,.13,1.07)
  rod(g,'#273544',x,1.64,z,.33,2.53,.33)
  for(const y of [.68,2.55,2.92,3.61])rod(g,gold,x,y,z,y===2.92?.92:.65,.15,y===2.92?.92:.65)
  rod(g,'#ffe59e',x,3.25,z,.55,.74,.55);cone(g,iron,x,3.87,z,1.05,.65,1.05)
  orb(g,gold,x,4.21,z,.21,.31,.21)
  for(const j of [-1,1])for(const k of [-1,1])rod(g,iron,x+j*.21,3.25,z+k*.21,.062,.73,.062)
  box(g,gold,x+i*.71,2.59,z,1.83,.12,.13)
  box(g,'#832436',x+i*.91,1.83,z,1.12,1.55,.08)
  box(g,gold,x+i*.91,1.89,z+.043,.44,.44,.054,0,pi/4)
  box(g,'#3e2937',x+i*.91,1.89,z+.084,.28,.28,.05,0,pi/4)
  box(g,gold,x+i*.91,1.16,z,1.12,.08,.12)
 }
 const x=128,z=126
 shade(g,x,z,2.32,2.32,.57,-.31)
 rod(g,'#2b3845',x,.14,z,3.9,.32,3.9)
 rod(g,'#ab8661',x,.29,z,3.72,.17,3.72)
 rod(g,'#394d62',x,.43,z,3.55,.22,3.55)
 rod(g,'#e0c690',x,.56,z,3.68,.14,3.68)
 rod(g,'#159899',x,.615,z,3.41,.08,3.41)
 rod(g,'#70fdfa',x,.65,z,3.16,.065,3.16)
 rod(g,'#566076',x,1.38,z,.67,1.7,.67)
 for(const [d,y] of [[1.93,1.37],[1.15,2.04]]){
  rod(g,iron,x,y-.13,z,d*.79,.25,d*.79)
  rod(g,gold,x,y,z,d,.11,d)
  rod(g,'#42e7fa',x,y+.063,z,d*.89,.09,d*.89)
 }
 for(let k=0;k<12;k++){
  const a=k*pi/6
  box(g,'#b5b7b5',x+1.77*sin(a),.47,z+1.77*cos(a),.26,.46,.31,0,0,a)
  if(k%2===0)rod(g,'#5cd5e2',x+.76*sin(a),1,z+.76*cos(a),.088,.79,.088)
 }
 orb(g,gold,x,2.27,z,.64,.27,.64);orb(g,'#78fdfd',x,2.68,z,.53,.93,.53)
}
function bridges(g){
 // The walkable deck sits flush with the bank. Piers continue beneath it into the ravine.
 for(const [x,z,w,h] of [[62,137,14,14],[130,56,12,16]]){
  for(const sign of [-1,1]){
   const y=z+sign*(h/2+.25)
   box(g,'#526276',x,.31,y,w+.24,.68,.5)
   box(g,'#afbcac',x,.66,y,w+.36,.14,.62)
   for(let i=-w/2;i<=w/2;i+=w/4){
    box(g,'#748496',x+i,.48,y,.91,1.04,.91)
    box(g,'#c4b496',x+i,1,y,1.02,.18,1.02)
    orb(g,'#8bdedc',x+i,1.29,y,.51,.57,.51)
   }
  }
 }
}
function spiral(g){
 const {x,z}=stairs
 shade(g,x,z,4.05,4.05,1.66,-.95)
 rod(g,'#37364f',x,.12,z,7.6,.3,7.6)
 // Steps enter the central masonry core at r=1.47. Each has its own support to the footing.
 rod(g,'#4d4469',x,2.52,z,3.32,5.08,3.32)
 for(let i=0;i<26;i++){
  const a=i*2*pi/26,top=.43+i*.154,X=x+sin(a)*2.52,Z=z+cos(a)*2.52
  box(g,'#5e5776',X,top/2,Z,.83,top,2.14,0,0,a)
  box(g,i%2?'#c0b0cc':'#a198ba',X,top+.05,Z,.91,.13,2.26,0,0,a)
 }
 rod(g,gold,x,5.05,z,3.51,.24,3.51)
 cone(g,'#6b468d',x,5.88,z,3.23,1.6,3.23)
 orb(g,'#dc9cff',x,6.68,z,.46,.69,.46)
}
export function scenery(r,cx,cz){
 const m=r.zone,z=r.p.zone,p=palettes[z],g=new T.Group()
 g.userData.shadows=[]
 const near=(x,y,pad=0)=>Math.abs(x-cx)<32+pad&&Math.abs(y-cz)<32+pad
 for(let x=cx-32;x<=cx+32;x+=2)for(let y=cz-32;y<=cz+32;y+=2){
  const rand=rng((x+377)*3419+(y+391)*717);rand();rand()
  const n=rand(),a=x+rand(),b=y+rand()
  if(blocked(m,a,b)||safe(m,a,b)||(!z&&(Math.abs(a-128)<4||Math.abs(b-128)<5||Math.abs(b-82)<7))
   ||m.portals.some(t=>Math.hypot(a-t.from.x,b-t.from.y)<4)||m.spots.some(t=>Math.hypot(a-t.x,b-t.y)<t.radius+3)
   ||(z===5&&(Math.abs(a-62)<8||Math.abs(a-130)<7))||z===6&&Math.abs(a-70)<10)continue
  if(n<.2){
   if(!z||z===5||z===6){
    const k=.73+rand()*.72,shadeList=z===5?['#25466a','#387e81','#9adfd0']:rand()>.65?['#293e38','#495f33','#799237']:['#0f3030','#13503e','#38705a']
    shade(g,a,b,1.18*k,1.07*k,1.41*k,-.81*k)
    rod(g,'#503227',a,k*.7,b,.35*k,k*1.44,.35*k)
    for(let j=0;j<4;j++){
     const t=(2.42-.41*j)*k
     cone(g,shadeList[Math.min(2,j)],a,(1.25+j*.54)*k,b,t,1.76*k,t,0,0,j*.38)
    }
   }else if(z===1){
    cone(g,'#ab7447',a,.8,b,2,1.95,2)
    if(n<.065){rod(g,'#daac65',a,1.67,b,.82,3.39,.82);box(g,'#edcd91',a,3.19,b,1.27,.32,1.27)}
    shade(g,a,b,1.07,1,n<.065?1.72:.8,-.45)
   }else if(z===4){
    for(let i=-1;i<=1;i++)cone(g,n<.1?'#ed887d':'#53d7cf',a+i*.32,.52,b,.56,1.4+rand(),.6,0,-.45*i)
    shade(g,a,b,1,.68,.7,-.34)
   }else orb(g,p[1],a,.34,b,1+rand(),1.2,1.3)
  }else if(n<.4)orb(g,z===1?'#987047':'#71776a',a,.1,b,.6,.5,.48)
  else if(n>.63&&!([2,3,6].includes(z)))for(let j=0;j<3;j++)cone(g,j?p[2]:p[1],a+.13*j,.095,b+.07*j,.13,.46,.13,0,(j-1)*.74)
 }
 for(const [l,t,x2,y2] of m.collision){
  if(!z&&t===77||z===5||l>cx+34||x2<cx-34||t>cz+38||y2<cz-34)continue
  const w=x2-l,d=y2-t,x=l+w/2,y=t+d/2
  if(!z&&w===6){cottage(g,x,y,x<128?'#912c37':'#244e71');continue}
  if(z===1&&t===61){box(g,'#2997a4',x,.01,y,w,.06,d);continue}
  if(z===1&&t===52){
   for(let i=0;i<5;i++)box(g,i%2?'#d69649':'#ebbd7c',x,.44+i,y,w-i*1.6,1.13,d-i*1.38)
   shade(g,x,y,w*.56,d*.61,1.6,-.92);continue
  }
  const h=z===1||z===4?1.5:2.35
  box(g,z?p[1]:'#746f65',x,h/2-.015,y,w,h+.03,d)
  box(g,z?p[0]:'#c2af88',x,h,y,w+.18,.3,d+.18)
  shade(g,x,y,w/2+.25,d/2+.25,1.14,-.6)
  const N=Math.max(1,Math.round(Math.max(w,d)/1.65))
  for(let i=0;i<N;i++){
   const a=w>d?l+(i+.5)*w/N:x,b=w>d?y:t+(i+.5)*d/N
   if(!near(a,b,3))continue
   box(g,z?p[2]:'#ac9c83',a,h+.37,b,.83,.57,.83)
   if(z===2&&i%5===0)orb(g,'#ff8c21',a,h+.95,b,.5,1,.4)
  }
 }
 for(const [x,y,h] of towers[m.map_id]||[])if(near(x,y,8))tower(g,x,y,h)
 if(!z){
  if(near(128,82,9))for(const i of [124,132])box(g,'#ad9d85',i,.44,82,.63,.94,10)
  for(const i of [123,133])for(let j=170;j<212;j+=5)if(near(i,j,3)){box(g,'#878b79',i,.68,j,.44,1.54,.5);box(g,'#96967d',i,1,j,1.07,.35,.49)}
  if(near(128,128,12))plaza(g)
 }else if(z===6&&near(70,14,6)){
  box(g,'#4a3042',70,.25,14,8,.55,8)
  box(g,gold,70,.62,14,7.6,.29,7.6)
  box(g,'#9d2338',70,2.28,13,3,4,1);box(g,'#732239',70,1.14,14,3,1,2)
  for(const x of [68.5,71.5]){box(g,gold,x,2.42,13,.32,3.86,1.2);cone(g,gold,x,4.67,13,.58,.74,.58)}
  shade(g,70,14,4.2,4.2,1,-.48)
 }else if(z===3&&near(56,47,10))spiral(g)
 else if(z===5)bridges(g)
 for(const n of m.npcs){
  if(!near(n.x,n.y,4))continue
  const {x,y}=n
  shade(g,x,y,.94,.75,1,-.46)
  if(n.id==='vault'){
   box(g,'#7a4523',x,.57,y,1.9,1.2,1.24)
   for(const i of [-.7,0,.7])box(g,gold,x+i,.61,y,.2,1.27,1.3)
  }else{
   const cloth=({alchemist:'#944563',blacksmith:'#90462c',artisan:'#653160',stable:'#335d4f',mage_merchant:'#284677'})[n.id]||'#204875'
   rod(g,'#24182c',x,.29,y,.81,.61,.76)
   cone(g,cloth,x,.8,y,1.18,1.72,1)
   rod(g,gold,x,.92,y,.62,.13,.62);orb(g,cloth,x,1.27,y,.86,.85,.73)
   for(const j of [-1,1])orb(g,gold,x+.39*j,1.3,y,.34,.35,.48)
   orb(g,'#ffca8e',x,1.73,y,.63,.68,.65);cone(g,cloth,x,2.16,y,1,.87,1)
   rod(g,gold,x,1.84,y,.92,.08,.92)
  }
 }
 for(const {from:f} of m.portals){
  if(!near(f.x,f.y,5))continue
  shade(g,f.x,f.y,2.24,2.24,.8,-.45)
  for(const j of [-1,1]){
   const x=f.x+1.5*j
   rod(g,'#444756',x,1.57,f.y,.6,3.2,.6)
   for(const h of [.45,2.9])rod(g,gold,x,h,f.y,.88,.26,.88)
   orb(g,'#ba85f7',x,3.36,f.y,.73,1.41,.73)
  }
  rod(g,'#6b5995',f.x,.1,f.y,4,.23,4);rod(g,'#cb9dfc',f.x,.23,f.y,3.4,.07,3.4)
 }
 return batch(g)
}
// The geometry of a siege wall is independent of the creature animation rig.
function gate(g){
 for(let j=0;j<4;j++){
  const n=j%2?5:4
  for(let i=0;i<n;i++){
   const w=7.72/n
   box(g,(i+j)%2?'#83685d':'#987c68',(i-(n-1)/2)*w,j*.599+.291,0,w-.024,.617,1.68)
  }
 }
 box(g,'#473735',0,.16,0,7.75,.39,1.87)
 box(g,'#c6a578',0,2.42,0,7.74,.33,1.9)
 for(let i=-2;i<=2;i++)box(g,'#a48a73',i*1.56,2.83,0,.86,.62,1.69)
 for(const x of [-2.75,2.75]){
  box(g,iron,x,1.34,.86,.53,2.59,.21)
  for(const y of [.55,1.94])orb(g,gold,x,y,1,.25,.25,.22)
 }
 box(g,'#902c3a',0,1.53,.88,1.37,1.93,.16)
 box(g,gold,0,1.57,.98,.66,.66,.1,0,pi/4)
}
function beast(torso,id,col,feet,wings){
 const insect=id==='scarab'||id==='spider',serpent=id==='eel',bull=id==='dark_bull',cat=id==='jackal'||id==='griffin'
 const hide=({slime:'#229476',spider:'#392943',scarab:'#1b6364',dark_bull:'#412939',jackal:'#b86b2f',griffin:'#715469',eel:'#197793'})[id]||'#42726b'
 if(insect){
  orb(torso,hide,0,.02,-.36,1.3,1.1,1.49)
  orb(torso,id==='scarab'?gold:'#992745',0,.38,-.36,1.07,.51,1.1)
  for(const i of [-1,1])for(let k=0;k<4;k++){
   const leg=group(torso,i*.47,0,k*.4-.77);feet.push(leg)
   box(leg,hide,i*.38,.06,0,.94,.16,.15,0,i*.32)
   box(leg,hide,i*.98,-.32,0,.15,1.19,.14,0,i*.42)
  }
 }else if(bull||cat){
  orb(torso,hide,0,.19,-.13,1.42,1.31,2.45)
  for(const k of [-1,1])for(const i of [-1,1]){
   const foot=group(torso,i*.43,.08,k*.71);feet.push(foot)
   rod(foot,hide,0,-.35,0,.44,.79,.44);box(foot,leather,0,-.76,.04,.44,.29,.55)
  }
  if(id==='griffin')pinions(torso,wings,col,'#ded6c6')
 }else if(serpent){
  for(let j=0;j<7;j++)orb(torso,hide,sin(j)*.35,-j*.086,-.34*j,1-.103*j,.85-.08*j,.75)
 }else{
  orb(torso,hide,0,-.23,0,1.76,1.19,1.74)
  orb(torso,'#46d695',0,.11,.06,1.32,1,1.47)
  orb(torso,'#c2ffe9',.28,.5,.34,.31,.2,.22)
 }
 const z=bull||cat?1:.54,y=bull||cat?.53:serpent?.29:-.11
 orb(torso,hide,0,y,z,1.1,.9,.79)
 for(const i of [-1,1]){
  orb(torso,'#12182b',.23*i,y+.085,z+.32,.28,.3,.21)
  orb(torso,col,.22*i,y+.12,z+.4,.13,.15,.12)
  if(insect||cat)cone(torso,white,.27*i,y-.23,z+.39,.14,.4,.14,pi)
  if(bull||cat)cone(torso,bull?white:hide,.54*i,y+.47,z,.37,.98,.31,-.32,-.73*i)
  if(id==='slime')cone(torso,'#bffe8a',.5*i,.36,-.05,.25,.77,.27,-.5,-.42*i)
 }
 if(bull||cat)orb(torso,leather,0,y-.19,z+.43,.65,.47,.58)
}
function pinions(torso,wings,col,accent){
 for(const i of [-1,1]){
  const wing=group(torso,.25*i,.64,-.28);wings.push(wing)
  box(wing,accent,.75*i,.62,-.26,.18,1.88,.18,-.29,-i*.97)
  for(let j=0;j<7;j++){
   const span=1.14-j*.087
   cone(wing,j%2?col:accent,i*span,.61-.205*j,-.34,.44,2.48-j*.13,.38,-.16,-i*(.85+j*.171))
  }
 }
}
function dragon(torso,feet,wings,z){
 const [hide,scale,glint]=z===4?['#17305c','#398cbb','#9effff']:z===5?['#251844','#623085','#dd90ff']:['#511f31','#ad3731','#ffac35']
 orb(torso,hide,0,.36,-.22,1.52,1.67,2.62)
 orb(torso,scale,0,.83,.42,1.21,1.7,1.23)
 for(let i=0;i<6;i++){
  orb(torso,hide,.38*sin(.7*i),.21-.1*i,-1.18-.37*i,.92-i*.105,.86-i*.1,.93)
  cone(torso,glint,.38*sin(.7*i),.72-.12*i,-1.18-.37*i,.24,.56,.24,-.6)
 }
 orb(torso,scale,0,1.3,1,1.31,1,1.29)
 orb(torso,hide,0,1.06,1.63,.9,.64,1.05)
 for(const i of [-1,1]){
  orb(torso,glint,i*.42,1.46,1.39,.3,.23,.37)
  cone(torso,white,i*.54,1.89,.69,.37,1.46,.39,-.56,-.47*i)
  for(const k of [-1,1]){
   const foot=group(torso,i*.59,.36,k*.76);feet.push(foot)
   orb(foot,scale,0,-.3,0,.69,1.12,.73);rod(foot,hide,0,-.78,0,.43,.74,.47)
   for(const j of [-.16,.16])cone(foot,white,j,-1,.26,.19,.73,.22,1.59)
   cone(torso,white,i*.31,.89,1.62+k*.19,.14,.46,.15,pi)
  }
 }
 pinions(torso,wings,scale,glint)
}
export function body(root,r,e){
 const g=group(root),k=e?.type??-1,ero=!e,role=r.h.role
 const id=r.site?.monster_id
 const col=ero?r.r.color:e.boss?'#ff6129':e.elite?'#e6bf56':['#bbff9a','#ef8247','#c798ff'][k]
 const armor=ero?['#273551','#123f3a','#632837','#392660','#264667'][role]:k===1?'#584745':'#412846'
 const torso=group(g,0,.82,0),feet=[],arms=[],wings=[]
 if(e?.wall)gate(g)
 else if(e?.boss&&!r.site?.duel&&[0,4,5].includes(r.p.zone))dragon(torso,feet,wings,r.p.zone)
 else if(e&&(!k||!e.boss&&id==='jackal'))beast(torso,id,col,feet,wings)
 else{
  const bone=!ero&&['skeleton_warrior','lich','revenant'].includes(id)&&!e.boss
  const metal=ero?r.p.gear[1]>=40?'#c4d3f1':r.p.forge[1]>=3?'#ffda7b':'#a0aabd':bone?'#dfcba0':iron
  const trim=ero||e.boss?gold:metal
  const cloth=ero?['#84263a','#126251','#a62a2e','#613997','#17769a'][role]:e.boss?'#822433':'#4c2932'
  const blade=ero&&(r.p.forge[0]||r.p.gear[0]>8)?col:white
  for(const i of [-1,1]){
   const boot=group(g,i*.2,.82,0);feet.push(boot)
   box(boot,bone?metal:armor,0,-.28,0,bone?.17:.32,.62,.33)
   box(boot,leather,0,-.65,.08,.35,.34,.55)
   orb(boot,metal,0,-.37,.13,.36,.47,.25)
   const arm=group(torso,i*.52,.79,0);arms.push(arm)
   orb(arm,trim,0,.04,0,.68,.59,.69);orb(arm,armor,0,.13,0,.66,.51,.68)
   if(ero||e.boss)cone(arm,trim,i*.16,.36,0,.2,.55,.27,-.19,-i*.45)
   box(arm,bone?metal:armor,0,-.31,0,bone?.16:.31,.62,.36)
   rod(arm,trim,0,-.44,0,.43,.13,.43);orb(arm,metal,0,-.66,0,.35,.35,.4)
   if(i===1){
    const ranged=ero&&r.r.range>4||k===2
    if(ero&&role===1||!ero&&id==='revenant'){
     for(const a of [-1,1]){
      box(arm,trim,0,-.65+a*.57,.27,.11,1.31,.13,-.43*a)
      box(arm,blade,0,-.65+a*1.25,.12,.1,.39,.12,.29*a)
     }
     box(arm,col,0,-.65,.13,.036,2.65,.04)
    }else if(ero&&role===2){
     rod(arm,trim,0,-.52,.17,.133,3.21,.13,.98)
     cone(arm,blade,0,.53,1.77,.41,1.1,.31,.98)
     box(arm,cloth,0,.24,1.33,.55,.19,.14,.98)
    }else if(ranged){
     rod(arm,trim,0,-.14,.67,.15,3.03,.15,.73)
     orb(arm,col,0,1.06,1.74,.51,.74,.51)
     for(const a of [-1,1])cone(arm,trim,.29*a,1,1.59,.2,.9,.18,.65,-.37*a)
    }else{
     rod(arm,leather,0,-.62,.05,.14,1,.14,1.02)
     box(arm,gold,0,-.43,.38,.84,.15,.16,1.02)
     box(arm,blade,0,.03,1.12,.27,1.8,.14,1.02)
     cone(arm,blade,0,.54,1.98,.29,.45,.16,1.02)
     box(arm,col,0,.09,1.08,.067,1.79,.145,1.02)
    }
   }else if(ero&&role===0){
    box(arm,gold,-.18,-.47,.27,.28,1.47,1.13);box(arm,iron,-.22,-.47,.27,.33,1.31,.94)
    orb(arm,col,-.39,-.47,.28,.18,.54,.45)
   }
  }
  if(ero&&r.p.gear[2]||e?.boss&&!r.site?.duel)pinions(torso,wings,col,ero?['#e7eeff','#96e0ff','#c89cfe'][r.p.gear[2]>=26?2:r.p.gear[2]>=18?1:0]:'#683242')
  orb(torso,armor,0,.54,0,.99,1.35,.77)
  rod(torso,trim,0,.16,0,.94,.14,.67)
  for(const i of [-1,1]){
   box(torso,metal,.21*i,.75,.27,.47,.42,.17,0,i*.4)
   box(torso,trim,.21*i,.58,.343,.54,.076,.12,0,i*.38)
   box(torso,cloth,.25*i,.085,-.44,.58,1.51,.15,.26,.11*i)
   box(torso,trim,.45*i,.065,-.51,.041,1.49,.067,.26,.11*i)
  }
  orb(torso,col,0,.71,.42,.28,.37,.17)
  orb(torso,ero&&[1,3,4].includes(role)?cloth:metal,0,1.32,-.04,.89,1.04,.91)
  box(torso,'#0a111b',0,1.27,.34,.61,.32,.14)
  box(torso,trim,0,1.48,.34,.74,.088,.15)
  if(ero&&role===3)cone(torso,cloth,0,1.92,-.16,1.1,1.21,.91,-.32)
  else if(ero&&role===1)cone(torso,cloth,0,1.68,-.23,.88,.78,.82,-.82)
  else {
   box(torso,trim,0,1.47,.36,.09,.65,.2)
   for(const i of [-1,1])cone(torso,trim,i*.4,1.78,0,.24,.89,.28,-.38,-.52*i)
   if(ero&&role===2||e?.boss)cone(torso,col,0,1.88,-.25,.39,1.03,.41,-.81)
  }
  for(const i of [-1,1])box(torso,col,i*.15,1.29,.42,.16,.077,.09,0,i*.13)
 }
 return {g,torso,feet,arms,wings}
}
