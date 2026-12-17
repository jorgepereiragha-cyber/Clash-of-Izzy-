import {decorate,actor} from './software.mjs'
import * as T from './vendor/three.module.js'
import {body,scenery} from './models.mjs'
import {actorLayer,pose} from './actors.mjs'
import {paint,points,poiColors,dot,path} from './terrain.mjs'
import {prepareGround,bakeShadows,glow} from './surfaces.mjs'
import {Meter,cameraScale,resolution} from './graphics.mjs'
import {beacons} from './foundations.mjs'
const pi=Math.PI,cos=Math.cos,sin=Math.sin,tau=2*pi
const groundReady=prepareGround()
export async function makeScene(base,labels,options,notify){
 await groundReady
 const c=labels.getContext('2d'),stage=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.1,140)
 const meter=new Meter(),rigs=new T.Group(),bodies=new Map()
 let renderer,back,ctx,px,py,w,h,u,dpr,chunk,land,prev='',cx,cz,instances,view='',poi=[],lost=false
 let canvas=document.createElement('canvas');base.replaceChildren(canvas)
 try{if(canvas.getContext('webgl2',{antialias:true}))renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false})}catch{}
 function fallback(){
  const next=document.createElement('canvas');base.replaceChildren(next);canvas=next
  ctx=canvas.getContext('2d',{alpha:false});back=document.createElement('canvas')
  renderer=null;prev=view='';meter.reset()
 }
 if(!renderer)fallback()
 else{
  instances=actorLayer(stage)
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true})
 }
 const sun=new T.DirectionalLight('#ffe6ba',2.72),rim=new T.DirectionalLight('#9cdafa',1.65)
 sun.position.set(-11,16,9);rim.position.set(6,8,-13)
 stage.add(sun,rim,new T.HemisphereLight('#d5e1ff','#623f4c',1.48))
 function point(x,z,y=0){return [w/2+(x-px)*u,h*.51+((z-py)*Math.SQRT1_2-y*Math.SQRT1_2)*u]}
 function world(x,y){return {x:(x-w/2)/u+px,z:(y-h*.51)/(Math.SQRT1_2*u)+py}}
 function caption(s,x,y,color='#fff2c4',bg=false){
  c.font='bold '+(w<550?12:14)+'px Arial';c.textBaseline='middle';c.textAlign='center'
  if(bg){
   let ww=c.measureText(s).width+21;c.fillStyle='#071320ec';c.strokeStyle='#d8ad6970';c.lineWidth=1
   c.beginPath();c.moveTo(x-ww/2-4,y);c.lineTo(x-ww/2,y-12);c.lineTo(x+ww/2,y-12);c.lineTo(x+ww/2+4,y);c.lineTo(x+ww/2,y+12);c.lineTo(x-ww/2,y+12);c.closePath();c.fill();c.stroke()
  }
  c.strokeStyle='#081018';c.lineWidth=3;c.strokeText(s,x,y);c.fillStyle=color;c.fillText(s,x,y)
 }
 function ellipse(x,y,rx,ry,col,fill){
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,pi*2)
  if(fill){c.fillStyle=fill;c.fill()}c.strokeStyle=col;c.lineWidth=2;c.stroke()
 }
 function resize(raid){
  const density=devicePixelRatio||1,v=[innerWidth,innerHeight,density,options.zoom,options.quality,meter.factor,raid].join('/')
  if(v===view)return
  w=innerWidth;h=innerHeight;view=v
  dpr=resolution(w,h,density,options.quality,meter.factor)
  const ui=resolution(w,h,density,options.quality)
  if(labels.width!==Math.floor(w*ui)||labels.height!==Math.floor(h*ui)){
   labels.width=w*ui;labels.height=h*ui
  }
  c.setTransform(ui,0,0,ui,0,0)
  if(renderer){renderer.setSize(Math.floor(w*dpr),Math.floor(h*dpr),false)}
  else{canvas.width=w*dpr;canvas.height=h*dpr;ctx.setTransform(dpr,0,0,dpr,0,0)}
  u=cameraScale(w,h,raid?1:options.zoom)
  cam.left=-w/2/u;cam.right=-cam.left;cam.top=h*.51/u;cam.bottom=-h*.49/u;cam.updateProjectionMatrix()
 }
 function terrain(r){
  if(cx==null||Math.abs(px-cx)>8)cx=Math.round(px/12)*12
  if(cz==null||Math.abs(py-cz)>8)cz=Math.round(py/12)*12
  const dim=[2048,1536,1024][options.quality]
  const key=[r.p.zone,cx,cz,dim].join('.')
  if(prev===key)return
  if(chunk){stage.remove(chunk);for(const m of chunk.children)m.dispose();chunk=null}
  if(land){stage.remove(land);land.material.map.dispose();land.material.dispose();land.geometry.dispose();land=null}
  const surface=renderer?document.createElement('canvas'):back
  surface.width=surface.height=dim
  const painter=surface.getContext('2d',{willReadFrequently:!renderer})
  paint(painter,r.p.zone,cx-32,cz-32,64,dim)
  const environment=scenery(r,cx,cz)
  bakeShadows(painter,environment,cx,cz,dim)
  if(renderer){
   const map=new T.CanvasTexture(surface);map.colorSpace=T.SRGBColorSpace;map.anisotropy=options.quality===0?4:2
   land=new T.Mesh(new T.PlaneGeometry(64,64),new T.MeshBasicMaterial({map}))
   land.rotation.x=-pi/2;land.position.set(cx,0,cz);chunk=environment;stage.add(chunk,land)
  }else decorate(back,environment,cx,cz)
  poi=points(r.zone)
  prev=key
 }
 function render(r,now){
  if(lost){lost=false;renderer.dispose();fallback();notify('Gráficos 3D interrompidos. Projeção 2D ativada.')}
  meter.sample(now,options.quality===1)
  resize(r.raid)
  const time=r.time
  px=r.x;py=r.z-(r.raid?2.55:r.site?.monster_id==='wall'?1.5:0);terrain(r)
  c.clearRect(0,0,w,h)
  const all=[r,...r.enemies.filter(a=>a.hp>0)]
  cam.position.set(px,40,py+40);cam.lookAt(px,0,py)
  for(const [key,b] of bodies)if(!all.includes(key)){rigs.remove(b.g);bodies.delete(key)}
  for(const a of all){
   let b=bodies.get(a)
   const key=a===r?[r.h.id,...r.p.gear,...r.p.forge].join('.'):[r.p.zone,r.site?.monster_id,a.type,a.boss,a.elite,a.wall,!!r.site?.duel].join('.')
   if(!b||b.key!==key){
    if(b)rigs.remove(b.g)
    b=body(rigs,r,a===r?null:a);b.key=key;bodies.set(a,b)
   }
   pose(b,a,r)
  }
  if(renderer){instances(bodies);renderer.render(stage,cam)}
  else{
   const k=u*Math.SQRT1_2
   ctx.drawImage(back,w/2+(cx-px-32)*u,h*.51+(cz-py-32)*k,64*u,64*k)
   for(const a of all.sort((a,b)=>a.z-b.z)){
    const [x,y]=point(a.x,a.z)
    if(x< -5*u||y< -5*u||x>w+5*u||y>h+6*u)continue
    ctx.save();ctx.translate(x,y);ctx.scale(a.wall?3.4:1,.62)
    glow(ctx,0,0,(a.boss?2:1.5)*u,'4,8,19',.95);ctx.restore()
    actor(ctx,bodies.get(a),a,r,x,y,u)
   }
  }
  for(const p of poi){
   let [x,y]=point(p.x,p.y)
   if(x< -60||x>w+60||y< -60||y>h+150||!p.cat)continue
   if(p.cat===2){ellipse(x,y-1.3*u,1.1*u,1.47*u,'#ceadff','#9c79ff66')
    for(let i=0;i<14;i++)dot(c,x+cos(time+i*.45)*u,y-1.3*u+sin(time+i*.45)*1.47*u,2,'#f6d5ff')}
   caption(p.name,x,y-u*(p.cat===2?3.15:2.1),poiColors[p.cat],true)
  }
  if(!r.p.zone){
   const [x,y]=point(128,126)
   if(options.quality!==2){
    c.save();c.globalCompositeOperation='lighter'
    glow(c,x,y-u*1.7,u*1.25,'21,162,215',.46)
    for(const [a,b] of beacons){
     const [i,j]=point(a,b,3.28)
     glow(c,i,j,u*(1.57+.1*sin(4*time+a+b)),'247,130,28',.61)
     glow(c,i,j,u*.46,'255,218,107',.86)
    }
    c.restore()
   }
   for(let k=0;k<16;k++){let t=(time*1.3+k*.123)%1;dot(c,x+sin(k*2.4)*u*t*1.6,y-u*(1.4+2*t-3*t*t)+cos(k*2.4)*t*u*.78,2,'#8efaff')}
  }
  if(options.quality!==2&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   c.save();c.globalCompositeOperation='lighter'
   const shades=['#ffdf80','#ffe59c','#ff9561','#d3acff','#66ffd3','#c5fcff','#ffd5ad']
   for(let j=0;j<(options.quality===0?48:22);j++){
    const f=(time*.145+j*.121)%1
    c.globalAlpha=.74*sin(f*pi)
    dot(c,((j*.6723)%1)*w+sin(j+time*.63)*25,((j*.2974)%1)*h-f*73,1+j%3*.53,shades[r.p.zone])
   }
   c.restore()
  }
  const [x,y]=point(r.x,r.z)
  c.save()
  c.strokeStyle=r.cd.shield?'#ffffa0':r.r.color;c.shadowColor=c.strokeStyle;c.shadowBlur=7;c.lineWidth=2
  c.beginPath();c.ellipse(x,y,u,.56*u,0,-.49,pi+.49);c.stroke()
  for(const a of [-1,1])dot(c,x+a*.93*u,y-.19*u,2.6,c.strokeStyle)
  c.restore()
  if(r.cd.shield)ellipse(x,y-u,1.32*u,1.53*u,'#ffd373','#ffbb4422')
  if(r.dest){const [a,b]=point(r.dest.x,r.dest.z);ellipse(a,b,.43*u,.24*u,'#fff2b5')}
  for(const a of r.enemies){
   let [x,y]=point(a.x,a.z)
   if(!a.hp||r.raid)continue
   if(a===r.target)ellipse(x,y,u,.55*u,'#ff904f')
   if(a.wind){let [l,b]=point(a.wind.x,a.wind.z);const d=u*a.wind.radius;ellipse(l,b,d,d*.707,'#ff5947','#ff210943');c.beginPath();c.ellipse(l,b,d,d*.707,0,-pi/2,tau*(1-(a.wind.end-time)/1.25)-pi/2);c.lineWidth=5;c.strokeStyle='#ffdd98';c.stroke()
    caption('ESQUIVE',l,b+.52*d,'#fff6c9',true)}
   const bw=Math.min(a.wall?128:64,(a.wall?4:1.82)*u),by=y-(a.boss?3.7:a.wall?3.2:a.elite?2.75:2.29)*u
   c.fillStyle='#250e12';c.fillRect(x-bw/2,by,bw,6);c.fillStyle=a.elite?'#ffb033':'#eb5149';c.fillRect(x-bw/2+1,by+1,(bw-2)*a.hp/a.max,4)
   if(!a.boss&&(a===r.target||a.elite||w>620))caption(a.name,x,by-11)
  }
  for(const f of r.events){
   const dt=time-f.t,[x,y]=point(f.x,f.z,1.24)
   if(f.type==='text'){c.globalAlpha=Math.max(0,1-dt*.99);caption(f.text,x,y-(dt*1.75+.8+(f.raise||0))*u,f.color);c.globalAlpha=1}
   if(f.type==='dash'&&dt<.32){
    const [l,b]=point(f.tx,f.tz,1.24)
    c.save();c.globalAlpha=1-dt/.32;c.lineCap='round'
    for(let j=-2;j<=2;j++)path(c,[[x,y+j*u*.23],[l,b+j*u*.13]],f.color,2)
    c.restore()
   }
   if(f.type==='sigil'&&dt<.78){
    const t=dt/.78,d=u*(.7+(1-(1-t)**3)*2.47)
    c.save();c.translate(x,y+.72*u);c.scale(1,.707);c.globalCompositeOperation='lighter';c.globalAlpha=(1-t)**.8
    c.shadowColor=f.color;c.shadowBlur=options.quality===2?0:6
    ellipse(0,0,d,d,f.color,f.color+'1a');ellipse(0,0,d*.9,d*.9,f.color)
    c.rotate(dt*1.8)
    const n=[8,4,6,5,12][f.role]
    for(let j=0;j<n;j++){
     c.rotate(tau/n)
     path(c,[[-d*.08,-d*.79],[0,-d*1.09],[d*.08,-d*.79],[0,-d*.52],[-d*.08,-d*.79]],f.color,1.6)
    }
    c.restore()
   }
   if(f.type==='ray'&&dt<.24){
    let [a,b]=point(f.tx,f.tz,1)
    const d=dt/.24
    if(f.melee){
     c.save();c.translate((x+a)/2,(y+b)/2);c.rotate(Math.atan2(b-y,a-x))
     c.globalAlpha=1-d;c.strokeStyle=f.color;c.shadowColor=f.color;c.shadowBlur=7;c.lineWidth=5
     c.beginPath();c.arc(0,0,u,-1.6+2*d,.42+1.26*d);c.stroke();c.restore()
     continue
    }
    c.shadowColor=f.color;c.shadowBlur=10;path(c,[[x+(a-x)*Math.max(0,d-.55),y+(b-y)*Math.max(0,d-.55)],[x+(a-x)*d,y+(b-y)*d]],f.color,4);dot(c,x+(a-x)*d,y+(b-y)*d,4,'white');c.shadowBlur=0
   }
   if(f.type==='burst'&&dt<.6){
    const d=dt*u*(f.big?6:2);c.globalAlpha=1-dt/.6
    for(let j=0;j<(options.quality===2?9:21);j++)dot(c,x+cos(j*1.2)*d,y+sin(j*1.2)*d*.7-d/4,3,f.color)
    ellipse(x,y,d,d*.7,f.color);c.globalAlpha=1
   }
  }
 }
 return {render,point,world,meter,get webgl(){return !!renderer}}
}
