import {route} from './path.mjs'
import {occupied} from './foundations.mjs'
import {heroes} from './heroes.mjs'
export const roles=[
 {name:'Guardião',icon:'shield',weapon:'Espada',color:'#ffd271',range:2.5,delay:.66,hp:165,atk:14,def:5,skill:'Golpe em área e barreira por 4 s.'},
 {name:'Patrulheiro',icon:'bow',weapon:'Arco',color:'#71ecc2',range:7.4,delay:.48,hp:122,atk:12,def:2,skill:'Uma saraivada atinge até quatro alvos.'},
 {name:'Draconiano',icon:'fire',weapon:'Lança',color:'#ff935b',range:3.1,delay:.59,hp:145,atk:16,def:3,skill:'Rajada de fogo que queima por 3 s.'},
 {name:'Arcanista',icon:'orb',weapon:'Cajado',color:'#bc96ff',range:6.7,delay:.72,hp:116,atk:19,def:2,skill:'Explosão arcana que paralisa por 2 s.'},
 {name:'Oráculo',icon:'wing',weapon:'Cetro',color:'#86dfff',range:6.1,delay:.62,hp:131,atk:14,def:3,skill:'Causa dano e restaura 30% da vida.'}
]
import {maps as zones} from './maps.mjs'
export {zones}
export const blocked=(m,x,y)=>x<1||y<1||x>=m.size.width-1||y>=m.size.height-1||occupied(m,x,y)||m.collision.some(([l,t,r,b])=>x>=l&&x<r&&y>=t&&y<b)
export const safe=(m,x,y)=>!!m.safe_zone&&x>=m.safe_zone.x1&&x<m.safe_zone.x2&&y>=m.safe_zone.y1&&y<m.safe_zone.y2
export const here=(r,p)=>Math.hypot(r.x-p.x,r.z-p.y)
export function best(p){
 let j=5
 while(j&&p.level<zones[j].min)j--
 const m=zones[j]
 let k=m.spots.length-1
 while(k&&p.level<m.spots[k].level)k--
 return [j,k]
}
export const attributes=['Força','Agilidade','Vitalidade','Energia']
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
export const need=l=>Math.floor(90+6*l)
export const tier=['Comum','Raro','Épico','Lendário']
export const cost=l=>[25*(l+1),1+Math.floor(l/3)]
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export function create(id) {
 return {id,level:1,xp:0,floor:1,spot:-1,bank:0,mount:false,magic:false,clears:0,talent:[0,0,0,0],coins:25,shards:0,potions:4,zone:0,unlocked:0,cycle:0,kills:0,total:0,
  gear:[1,1,0],forge:[0,0,0],bag:[],serial:0,seed:73,hp:0,mp:0,won:false,down:false,resets:0,master:0}
}
export function valid(p,id){
 const int=(v,max=1e9)=>Number.isSafeInteger(v)&&v>=0&&v<=max
 const vec=(a,n,max)=>Array.isArray(a)&&a.length===n&&a.every(v=>int(v,max))
 return !!p&&p.id===id&&heroes.some(h=>h.id===id)&&int(p.level,450)&&p.level>=1&&int(p.xp,need(p.level)-1)
 &&vec(p.talent,4,1347)&&p.talent.reduce((a,b)=>a+b)<=3*(p.level-1)
 &&['coins','shards','potions','cycle','total','serial','master'].every(k=>int(p[k]))&&int(p.resets,9)
 &&int(p.zone,6)&&zones[p.zone].min<=p.level&&int(p.floor,7)&&p.floor>=1&&int(p.kills,30)&&int(p.spot+1,zones[p.zone].spots.length+(p.zone===0?1:0))&&int(p.bank)&&int(p.clears)&&typeof p.mount==="boolean"&&typeof p.magic==="boolean"
 &&vec(p.gear,3,1e8)&&p.gear[0]>=1&&p.gear[1]>=1&&vec(p.forge,3,9)
 &&int(p.seed,4294967295)&&[p.hp,p.mp].every(v=>Number.isFinite(v)&&v>=0)&&typeof p.won==='boolean'&&typeof p.down==='boolean'
 &&!(p.won&&p.down)
 &&Array.isArray(p.bag)&&p.bag.length<=12&&new Set(p.bag.map(i=>i?.id)).size===p.bag.length&&p.bag.every(i=>i&&int(i.id,p.serial)&&int(i.slot,1)&&int(i.power,1e8)&&i.power>0&&int(i.rarity,3)&&int(i.zone,6))
}
export function stats(p,h){
 const r=roles[h.role], [s,a,v,e]=p.talent.map((n,i)=>n+h.trait[i])
 const [w,arm,wing]=p.gear.map((n,i)=>n+p.forge[i]*(i===1?1:2))
 const lvl=p.level-1,bonus=p.resets*25+p.master*350
 return {hp:r.hp+v*7+lvl*10+bonus*3,mp:72+e*5+lvl*2,atk:Math.round(r.atk+s*1.3+w*1.8+wing+lvl*2+bonus),
  def:r.def+Math.floor(a/3)+arm+Math.floor(wing/2+lvl*.45+bonus*.25),
  crit:Math.min(.62,.04+.009*a),rate:Math.max(.24,r.delay/(1+a*.003)),speed:(p.mount?13:8)+Math.min(a*.04,2),
  power:2.4+Math.sqrt(e)*.19+(p.magic?.35:0),points:3*lvl-p.talent.reduce((a,b)=>a+b,0)}
}
function roll(p){p.seed=(Math.imul(p.seed,1664525)+1013904223)>>>0;return p.seed/4294967296}
export class Run{
 constructor(p,emit=()=>{}){
  this.p=p; this.h=heroes.find(h=>h.id===p.id);this.r=roles[this.h.role];this.emit=emit
  this.resetScene()
 }
 get zone(){return zones[this.p.zone]}
 get site(){return this.p.zone===0&&this.p.spot===this.zone.spots.length?{x:128,y:69,name:'Duelista',type:1,level:this.p.level,count:1,radius:4,respawn_sec:8,duel:true}:this.zone.spots[this.p.spot]}
 get goal(){return this.site?.duel?1:(this.site?.count||0)+(this.p.zone===6?0:2)}
 get bossName(){return this.site?.duel?'Duelista de Valen':this.p.zone===6?['Capitão da muralha','Comandante da guarda','Regente de Ferro'][this.p.spot]:this.p.zone===3?this.zone.boss+' • '+this.p.floor+'º':this.zone.boss}
 get inTown(){return safe(this.zone,this.x,this.z)}
 refresh(){this.s=stats(this.p,this.h)}
 resetScene(full=false){
  const p=this.p;this.refresh()
  const a=this.site||this.zone.spawn
  this.x=a.x;this.z=a.y+(this.site?Math.min(7,this.site.radius+2):0);this.face=this.site?Math.PI:0
  this.auto=false;this.walk=0;this.target=null;this.dest=null;this.queue=false
  this.cd={attack:0,skill:0,dash:0,pot:0,shield:0,inv:0};this.time=0;this.enemies=[];this.events=[];this.spawnId=0;this.pending=[];this.portalLock=0
  if(full||(!p.hp&&!p.down)){p.hp=this.s.hp;p.mp=this.s.mp}
  p.hp=Math.min(this.s.hp,p.hp);p.mp=Math.min(this.s.mp,p.mp)
  if(this.site&&!p.won)this.fill()
 }
 travel(z,k=-1){
  const m=zones[z],p=this.p
  if(p.down||!m||p.level<m.min||!Number.isInteger(k)||k< -1||k>=m.spots.length+(z===0?1:0))return false
  if(z===6&&k>Math.min(p.clears,2))return false
  if(z!==p.zone||k!==p.spot||p.won)p.kills=0
  p.zone=z;p.spot=k;p.won=false;this.resetScene(!z&&k<0);this.save();return true
 }
 teleport(gate){
  if(!this.zone.portals.includes(gate)||!Number.isFinite(gate.to_pos.x)||!Number.isFinite(gate.to_pos.y)||this.p.level<gate.min_level||here(this,gate.from)>gate.from.radius)return false
  const idx=zones.findIndex(m=>m.map_id===gate.to_map)
  if(!this.travel(idx))return false
  this.x=gate.to_pos.x;this.z=gate.to_pos.y;this.note(this.zone.name);return true
 }
 fill(){
  const a=this.site
  if(!a)return
  if(this.p.kills>=this.goal||a.duel){if(!this.enemies.length)this.spawn(true);return}
  while(this.enemies.length+this.pending.length<a.count)this.spawn(false)
 }
 spawn(boss){
  const {zone:z,floor,level}=this.p,a=this.site,i=this.spawnId++
  const type=boss?3:a.type,elite=!boss&&a.elite&&i%a.count===0
  const theta=(i%a.count)*Math.PI*2/a.count+1.2,r=boss?0:a.radius*(.55+.4*((i*7)%5)/4)
  let x=a.x+r*Math.sin(theta),y=a.y+r*Math.cos(theta)
  if(blocked(this.zone,x,y)){x=a.x;y=a.y}
  const l=z===6||a.duel?level:a.level+(z===3?(floor-1)*11:0)
  const wall=a.monster_id==='wall'&&!boss
  if(wall){x=a.x+(this.enemies.some(t=>t.x<a.x)?3.85:-3.85);y=a.y}
  const hp=Math.round((boss?(a.duel?12:18):elite?7:3.6)*(22+l*2.8))
  this.enemies.push({id:i,x,z:y,hp,max:hp,boss,type,elite,wall,name:boss?this.bossName:a.name+(elite?' elite':''),
   hit:0,cd:1.1,stun:0,burn:0,wind:null,swing:0,walk:0,aggro:false,face:0,
   dmg:wall?0:Math.ceil((boss?23:elite?15:10)+l*(boss?1.25:.76)),reach:boss?2.7:[1.55,1.8,5][type],speed:wall?0:boss?2.35:[2.8,1.9,1.7][type]})
 }
 obstructed(x,z){
  return blocked(this.zone,x,z)||this.enemies.some(a=>a.wall&&a.hp>0&&Math.abs(a.x-x)<3.88&&Math.abs(a.z-z)<1.03)
 }
 shift(dx,dz){
  const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.3))
  for(let i=0;i<n;i++){
   if(!this.obstructed(this.x+dx/n,this.z))this.x+=dx/n
   if(!this.obstructed(this.x,this.z+dz/n))this.z+=dz/n
  }
 }
 checkPlace(){
  const m=this.zone,p=this.p
  if(this.site&&here(this,this.site)>18){p.spot=-1;p.kills=0;this.enemies=[];this.pending=[];this.target=null;this.auto=false;this.save()}
  if(!this.site){
   const i=m.spots.findIndex(a=>here(this,a)<=a.radius+4)
   if(i>=0&&(p.zone!==6||i<=p.clears)){p.spot=i;this.fill();this.note(this.site.name+' • Nv. '+this.site.level);this.save()}
  }
  const g=m.portals.find(g=>here(this,g.from)<=g.from.radius)
  if(g&&this.time>this.portalLock){
   this.portalLock=this.time+3
   if(!this.teleport(g))this.note('Portal • Nível '+g.min_level+' necessário')
  }
 }
 fx(type,obj,data={}){this.events.push({type,x:obj.x,z:obj.z,t:this.time,...data})}
 note(msg){this.emit('note',msg)}
 save(){this.emit('save')}
 spend(i){
  if(!Number.isInteger(i)||i<0||i>3||!this.s.points)return false
  this.p.talent[i]++;this.refresh();if(i===2)this.p.hp+=7;if(i===3)this.p.mp+=5;this.save();return true
 }
 upgrade(i){
  const p=this.p,l=p.forge[i]
  if(![0,1,2].includes(i)||!p.gear[i]||l>=9)return false
  const [gold,shards]=cost(l)
  if(p.coins<gold||p.shards<shards)return false
  p.coins-=gold;p.shards-=shards;p.forge[i]++;this.refresh();this.save();return true
 }
 buy(){if(this.p.coins<18||this.p.potions>=99)return false;this.p.coins-=18;this.p.potions++;this.save();return true}
 item(id,sell=false){
  const p=this.p,i=p.bag.findIndex(b=>b.id===id)
  if(i<0)return false
  const b=p.bag[i]
  if(!sell&&b.power<=p.gear[b.slot])return false
  if(sell)p.coins+=8+b.power*2
  else {p.gear[b.slot]=b.power;this.refresh()}
  p.bag.splice(i,1);this.save();return true
 }
 loot(boss){
  const p=this.p,rarity=boss?Math.min(3,1+Math.min(2,p.zone)):roll(p)>.92?2:roll(p)>.64?1:0
  const slot=boss?(p.gear[0]<=p.gear[1]?0:1):Math.floor(p.kills/2+1)%2
  const item={id:++p.serial,slot,rarity,zone:p.zone,power:2+Math.floor(p.level/5)+rarity*3}
  p.bag.push(item)
  if(p.bag.length>12){
   const weakest=p.bag.reduce((a,b)=>a.power-p.gear[a.slot]<=b.power-p.gear[b.slot]?a:b)
   p.coins+=8+weakest.power*2;p.bag.splice(p.bag.indexOf(weakest),1)
   this.note('Bolsa cheia. Peça de menor ganho vendida.')
  }
  this.fx('text',this,{text:slot?'Armadura +'+item.power:this.r.weapon+' +'+item.power,color:'#8bceff',raise:1.7})
 }
 reward(e){
  const p=this.p,z=p.zone
  const a=this.site,l=z===6||a.duel?p.level:a.level+(z===3?11*(p.floor-1):0)
  const xp=Math.round(need(p.level)*clamp((l+20)/(p.level+20),.15,1.7)*(e.boss?3.4:e.elite?2:1.16))
  p.total++;p.coins+=e.boss?65+20*z:9+z*5
  if(e.boss){
   p.won=true;p.shards+=3
   if(z===3&&p.floor===7)p.gear[2]=Math.max(p.gear[2],10)
   if(z===4||z===5)p.gear[2]=Math.max(p.gear[2],z===4?18:26)
   if(z===6)p.clears=Math.max(p.clears,p.spot+1)
   this.auto=false
  }else{
   p.kills=Math.min(this.goal,p.kills+1);if(p.kills%3===0||z===1&&p.kills%2===0)p.shards++
   if(p.kills%4===0&&p.potions<99)p.potions++
   if(p.kills<this.goal)this.pending.push(this.time+a.respawn_sec)
  }
  if(e.boss||p.kills%2===0)this.loot(e.boss)
  this.fx('text',e,{text:'+'+xp+' XP',color:'#ffdc70',raise:.65})
  this.fx('burst',e,{color:'#ffb652'})
  p.xp+=xp
  while(p.level<450&&p.xp>=need(p.level)){
   p.xp-=need(p.level);p.level++;this.refresh();p.hp=this.s.hp;p.mp=this.s.mp
   this.note('Nível '+p.level+'   •   +3 pontos de atributo');this.emit('level')
  }
  if(p.level===450)p.xp=0
  this.refresh()
 }
 advance(){
  const p=this.p
  if(!p.won)return false
  if(p.zone===3&&p.floor<7){p.floor++;return this.travel(3,0)}
  if(p.zone===6&&p.spot<2)return this.travel(6,p.spot+1)
  if(p.zone===6||this.site?.duel)return this.travel(0)
  return this.travel(...best(p))
 }
 revive(){
  if(!this.p.down)return false
  this.p.down=false;this.resetScene(true);this.save();return true
 }
 prestige(){
  const p=this.p
  if(p.level!==450||p.down||p.won)return false
  p.resets++;if(p.resets===10){p.master++;p.resets=0}
  p.talent=[0,0,0,0];p.level=1;p.xp=0;p.floor=1;p.spot=-1;p.clears=0;p.zone=p.kills=p.cycle=p.unlocked=0;this.resetScene(true);this.save();return true
 }
 move(x,z,tap=false){
  this.auto=false;this.target=null;this.queue=false;this.steps=tap?route(this,x,z):[];this.dest=this.steps.shift()||{x,z}
 }
 lock(e){this.dest=null;this.target=e}
 closest(){return this.enemies.reduce((a,b)=>!a||dist(b,this)<dist(a,this)?b:a,null)}
 action(key,axis){
  if(this.p.down||this.p.won)return false
  if(key==='auto'){this.auto=!this.auto;this.dest=null;this.target=null;this.queue=false;return true}
  if(key==='attack'){this.lock(this.target||this.closest());return true}
  if(this.cd[key]>0)return false
  if(key==='pot'){
   if(!this.p.potions||this.p.hp>=this.s.hp)return false
   this.p.potions--;this.heal(.5);this.cd.pot=5;this.save();return true
  }
  if(key==='skill'){
   if(this.p.mp<20)return false
   this.lock(this.target||this.closest());this.queue=true;return true
  }
  if(key==='dash'){
   const angle=axis&&Math.hypot(axis.x,axis.z)>.05?Math.atan2(axis.x,axis.z):this.face+Math.PI
   const from={x:this.x,z:this.z};this.shift(Math.sin(angle)*4.4,Math.cos(angle)*4.4)
   this.fx('dash',from,{tx:this.x,tz:this.z,color:this.r.color})
   this.cd.dash=3;this.cd.inv=.55;this.dest=null;this.target=null;this.queue=false;return true
  }
  return false
 }
 heal(f){
  let old=this.p.hp;this.p.hp=Math.min(this.s.hp,this.p.hp+this.s.hp*f)
  this.fx('text',this,{text:'+'+Math.ceil(this.p.hp-old),color:'#79ffbd'});this.fx('burst',this,{color:'#79ffbd'})
 }
 hit(e,amount,crit=false){
  e.hp-=amount;e.hit=.13;e.aggro=true
  this.fx('text',e,{text:Math.ceil(amount)+(crit?'!':''),color:crit?'#ffe68a':'#fffbeb'})
 }
 cast(e){
  const k=this.h.role
  this.queue=false;this.p.mp-=20;this.cd.skill=4.8;this.cd.attack=this.s.rate*.64
  const targets=this.enemies.filter(t=>t===e||(k===1?dist(this,t)<10:dist(t,e)<(k===3?5.5:4.5))).sort((a,b)=>dist(e,a)-dist(e,b)).slice(0,k===1?4:8)
  if(k===0)this.cd.shield=4
  if(k===4)this.heal(.30)
  for(const t of targets){
   this.hit(t,Math.round(this.s.atk*this.s.power*[.94,1,.84,1.05,.86][k]),true)
   if(k===3){t.stun=t.boss?.7:2;t.wind=null}
   if(k===2)t.burn=3
   this.fx('ray',this,{tx:t.x,tz:t.z,color:this.r.color,spell:true})
  }
  this.fx('sigil',e,{color:this.r.color,role:k});this.emit('skill')
 }
 strike(e){
  const crit=roll(this.p)<this.s.crit;this.cd.attack=this.s.rate
  this.hit(e,Math.round(this.s.atk*(crit?1.75:1)),crit)
  this.fx('ray',this,{tx:e.x,tz:e.z,color:this.r.color,melee:this.r.range<4});this.emit('strike')
 }
 hurt(e,mult){
  if(this.cd.inv>0||this.inTown||e.wall)return
  const damage=Math.max(2,Math.round((e.dmg*mult-this.s.def)*(this.cd.shield>0?.28:1)))
  this.p.hp=Math.max(0,this.p.hp-damage);this.fx('text',this,{text:'−'+damage,color:'#ff786a'})
  if(!this.p.hp){this.p.down=true;this.auto=false;this.save();this.emit('down')}
 }
 step(dt,axis={x:0,z:0}){
  const p=this.p
  if(p.won||p.down)return
  this.time+=dt;this.events=this.events.filter(f=>this.time-f.t<1.15)
  for(const k in this.cd)this.cd[k]=Math.max(0,this.cd[k]-dt)
  p.mp=Math.min(this.s.mp,p.mp+dt*4)
  this.checkPlace()
  if(this.inTown){this.target=null;this.auto=false;this.queue=false}
  if(this.inTown)p.hp=Math.min(this.s.hp,p.hp+dt*this.s.hp*.22)
  while(this.pending.length&&this.pending[0]<=this.time){this.pending.shift();if(this.site&&p.kills<this.goal)this.spawn(false)}
  if(this.auto){
   if(!this.target)this.lock(this.closest())
   if(p.hp<this.s.hp*.37)this.action('pot')
  }
  this.walk=0
  const e=this.target, input=Math.hypot(axis.x,axis.z)
  if(input>.05){
   this.auto=false;this.target=null;this.queue=false;this.dest=null
   this.walk=Math.min(1,input)
   this.face=Math.atan2(axis.x,axis.z)
   const scale=dt*this.s.speed/Math.max(1,input)
   this.shift(axis.x*scale,axis.z*scale)
  }else if(this.dest){
   if(dist(this,this.dest)<.12)this.dest=this.steps?.shift()||null
   else this.toward(this.dest,dt)
  }else if(e&&!this.inTown){
   const d=dist(this,e)
   this.face=Math.atan2(e.x-this.x,e.z-this.z)
   if(d>this.r.range+(e.boss?.8:0))this.toward(e,dt)
   else if((this.queue||this.auto)&&!this.cd.skill&&p.mp>=20)this.cast(e)
   else if(!this.cd.attack)this.strike(e)
  }
  for(const t of this.enemies){
   t.walk=0;t.hit=Math.max(0,t.hit-dt);t.swing=Math.max(0,t.swing-dt)
   if(t.burn>0){t.hp-=this.s.atk*.47*dt;t.burn-=dt}
   if(t.hp<=0||this.inTown||t.wall)continue
   if(t.stun>0){t.stun-=dt;continue}
   t.cd-=dt
   const d=dist(this,t)
   if(t.wind){
    if(this.time>=t.wind.end){
     this.fx('burst',t.wind,{color:'#ff4f3b',big:true})
     if(dist(t.wind,this)<t.wind.radius)this.hurt(t,1.85)
     t.wind=null;t.cd=1.35
    }
   }else if(t.aggro||d<(t.boss?7:5.4)||this.time>10){
    t.aggro=true;t.face=Math.atan2(this.x-t.x,this.z-t.z)
    if(d>t.reach){
     const nx=t.x+Math.sin(t.face)*dt*t.speed, nz=t.z+Math.cos(t.face)*dt*t.speed
     if(!blocked(this.zone,nx,nz)&&!safe(this.zone,nx,nz)){t.walk=1;t.x=nx;t.z=nz}
    }else if(t.cd<=0){
     t.swing=.34;t.cd=t.boss?1.28:1.65
     if(t.boss&&((t.hits=(t.hits||0)+1)%2===0)){
      t.wind={x:this.x,z:this.z,end:this.time+1.25,radius:3.25}
     }else{
      this.fx('ray',t,{tx:this.x,tz:this.z,color:'#ff6342',melee:t.type!==2})
      this.hurt(t,1)
     }
    }
   }
   if(p.down)return
   for(const other of this.enemies)if(other!==t&&!other.wall&&dist(t,other)<1.48){
    const a=Math.atan2(t.x-other.x,t.z-other.z),nx=t.x+Math.sin(a)*dt*1.6,nz=t.z+Math.cos(a)*dt*1.6
    if(!blocked(this.zone,nx,nz)&&!safe(this.zone,nx,nz)){t.x=nx;t.z=nz}
   }
  }
  const dead=this.enemies.filter(t=>t.hp<=0)
  if(dead.length){
   this.enemies=this.enemies.filter(t=>t.hp>0)
   for(const t of dead){
    if(!t.boss&&p.kills>=this.goal)break
    if(t===this.target){this.target=null;this.queue=false}
    this.reward(t)
   }
   if(p.kills>=this.goal&&!p.won){this.pending=[];this.enemies=[];this.target=null;this.fill()}
   else if(!p.won)this.fill()
   this.save()
   if(p.won)this.emit('won')
   else if(this.enemies[0]?.boss)this.note(this.bossName+' despertou!')
  }
 }
 toward(goal,dt){
  this.face=Math.atan2(goal.x-this.x,goal.z-this.z)
  const x=this.x,z=this.z
  const d=Math.min(dt*this.s.speed,dist(goal,this))
  this.shift(Math.sin(this.face)*d,Math.cos(this.face)*d)
  this.walk=Math.hypot(this.x-x,this.z-z)>.0001?1:0
  if(!this.walk&&goal===this.dest)this.dest=null
 }
}
