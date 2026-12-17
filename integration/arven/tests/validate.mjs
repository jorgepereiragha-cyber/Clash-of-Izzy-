import assert from 'node:assert/strict'
import fs from 'node:fs'
import {heroes} from '../public/heroes.mjs'
import {zones,create,valid,blocked,Run,safe,here} from '../public/engine.mjs'
import {body,scenery} from '../public/models.mjs'
import {Group} from '../public/vendor/three.module.js'
assert.equal(heroes.length,82)
for(let key of ['id','art','name'])assert.equal(new Set(heroes.map(h=>h[key])).size,82)
assert.equal(heroes.filter(h=>h.edition==='Conceito').length,12)
assert.equal(heroes.filter(h=>h.edition==='Valhalla').length,5)
for(const h of heroes){
 const bytes=fs.readFileSync('public/art/'+h.art)
 assert.equal(bytes.toString('ascii',8,12),'WEBP')
 const r=new Run(create(h.id))
 assert(valid(r.p,h.id))
 assert(body(new Group(),r).feet.length===2)
 assert(r.travel(0,0))
 assert(r.enemies.length===4)
 r.auto=true;for(let n=0;n<1200&&!r.p.won;n++)r.step(.05)
 assert(r.p.won,h.name)
 assert(valid(JSON.parse(JSON.stringify(r.p)),h.id))
 const stored=new Run(JSON.parse(JSON.stringify(r.p)))
 const serial=stored.p.serial
 stored.step(1)
 assert.equal(stored.p.serial,serial)
 assert(stored.advance());assert(!stored.advance())
}
console.log('82 retratos, fichas, primeiras caças, chefes e retomadas')
const sample=(level=1)=>{const p=create(heroes[6].id);p.level=level;return new Run(p)}
let gates=0,spots=0
for(const [j,m] of zones.entries()){
 assert.deepEqual(JSON.parse(fs.readFileSync('public/maps/'+m.map_id+'.json')),m)
 const nodes=[m.spawn,...m.portals.map(g=>g.from),...m.npcs,...m.spots]
 const seen=new Set(),q=[m.spawn]
 for(let i=0;i<q.length;i++){
  const {x,y}=q[i]
  for(const [a,b] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]]){
   let code=b*256+a
   if(!blocked(m,a,b)&&!seen.has(code)){seen.add(code);q.push({x:a,y:b})}
  }
 }
 for(const p of nodes)assert(seen.has(p.y*256+p.x),'Passagem '+m.map_id+' '+JSON.stringify(p))
 for(const g of m.portals){
  const r=sample(450);r.travel(j);r.x=g.from.x;r.z=g.from.y;assert(r.teleport(g));assert.equal(r.zone.map_id,g.to_map);assert(here(r,g.to_pos)<.001)
  if(g.min_level>m.min){let low=sample(g.min_level-1);low.travel(j);low.x=g.from.x;low.z=g.from.y;assert(!low.teleport(g))}
  gates++
 }
 for(const [k,t] of m.spots.entries()){
  const r=sample(m.min);r.p.clears=3;assert(r.travel(j,k));assert(!blocked(m,r.x,r.z))
  assert.equal(r.enemies.length,t.count);for(const e of r.enemies){assert(here(e,t)<=t.radius);assert(!blocked(m,e.x,e.z));assert(!safe(m,e.x,e.z))}
  r.enemies[0].hp=0;r.cd.inv=50;r.step(.01);assert.equal(r.enemies.length,t.count-1)
  for(let k=0;k<t.respawn_sec*20-1;k++)r.step(.05)
  assert.equal(r.enemies.length,t.count-1);r.step(.07);assert.equal(r.enemies.length,t.count)
  spots++
 }
 const r=sample(450);r.travel(j)
 const land=scenery(r,Math.round(r.x/12)*12,Math.round(r.z/12)*12)
 assert(land.children.length>0);for(const x of land.children){assert(x.instanceMatrix.array.every(Number.isFinite));x.dispose()}
}
console.log(zones.length,'mapas conectados,',gates,'portais,',spots,'áreas de caça e verificação de reaparecimento')
const a=sample()
let tiles=0
for(let x=0;x<256;x++)for(let y=0;y<256;y++)tiles+=Number(safe(zones[0],x,y))
assert.equal(tiles,1600)
a.hurt({dmg:500},1);assert(!a.p.down)
a.x=113;a.z=110;a.shift(0,-10);assert(a.z>=109)
a.x=128;a.shift(0,-11);assert(a.z<108)
a.hurt({dmg:999},1);assert(a.p.down);assert(a.revive());assert(!a.revive())
assert(!a.travel(1));assert(!a.upgrade(0));assert(!a.spend(1))
a.p.shards=1;assert(a.upgrade(0));assert(!a.upgrade(0));assert.equal(a.p.coins,0)
assert(!a.buy());assert(!a.item(999))
const lab=sample(450);assert(lab.prestige());assert.equal(lab.p.level,1);assert.equal(lab.p.resets,1)
assert(!lab.prestige())
console.log('Praça segura, portões, colisão, derrota, forja, saldo e renascimento')
for(const role of [0,1,2,3,4]){
 const h=heroes.find(h=>h.role===role),r=new Run(create(h.id)),p=r.p
 r.travel(0,0)
 for(let k=0;k<70;k++){
  r.auto=true;for(let n=0;n<1800&&!p.won&&!p.down;n++)r.step(.05)
  assert(p.won,JSON.stringify([h.name,p.level,p.zone,p.spot,p.down,p.kills,r.enemies.length]))
  assert(valid(p,h.id))
  while(r.s.points)r.spend(r.s.points%4)
  for(let i of [...p.bag])if(!r.item(i.id))r.item(i.id,true)
  if(p.level===450)break
  r.advance()
 }
 assert.equal(p.level,450);assert.equal(p.floor,7);assert.equal(p.gear[2],26);assert.equal(p.zone,5)
 console.log(h.name,'atingiu o nível 450 e o 7º andar')
}
const duel=sample()
assert(duel.travel(0,zones[0].spots.length))
assert(duel.site.duel)
duel.auto=true
for(let i=0;i<1200&&!duel.p.won;i++)duel.step(.05)
assert(duel.p.won)
assert(duel.advance())
assert(duel.inTown)
const siege=sample()
assert(!siege.travel(6,2));assert(siege.travel(6,0))
for(let i=0;i<3;i++){
 assert.equal(siege.p.spot,i)
 siege.auto=true
 for(let t=0;t<1400&&!siege.p.won;t++)siege.step(.05)
 assert(siege.p.won);assert.equal(siege.p.clears,i+1)
 assert(siege.advance())
}
assert(siege.inTown)
console.log('Treino de duelo e três etapas do cerco')
const forge=sample()
forge.p.kills=2;forge.loot(false)
forge.p.kills=4;forge.loot(false)
assert.deepEqual(forge.p.bag.map(i=>i.slot),[0,1])
const id=forge.p.bag[0].id
assert(forge.item(id));assert(!forge.item(id,true))
for(let i=0;i<22;i++)forge.loot(false)
assert.equal(forge.p.bag.length,12)
assert(valid(forge.p,forge.h.id))
const bad=structuredClone(forge.p);bad.talent[0]=99;assert(!valid(bad,bad.id))
console.log('Bolsa cheia, alternância de peças, venda duplicada e validação de progresso')
