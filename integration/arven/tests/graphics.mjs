import assert from 'node:assert/strict'
import {resolution,settings,cameraScale,Meter} from '../public/graphics.mjs'
import {heroes} from '../public/heroes.mjs'
import {Run,create,blocked} from '../public/engine.mjs'
import {Group} from '../public/vendor/three.module.js'
import {body} from '../public/models.mjs'
import {pose} from '../public/actors.mjs'
import {encounter} from '../public/rift.mjs'
const hero=heroes[6],run=new Run(create(hero.id))
run.move(128,120,true)
for(let k=0;k<100;k++){
 run.step(.033)
 assert(!blocked(run.zone,run.x,run.z))
}
assert(Math.hypot(run.x-128,run.z-120)<.15)
assert.equal(settings(null).quality,0)
for(const [w,h] of [[360,800],[844,390],[320,568],[1363,936],[3840,2160]]){
 for(const q of [0,1,2]){
  const density=resolution(w,h,3,q),u=cameraScale(w,h,q)
  assert(density>0&&density<=2.5)
  assert(w*h*density**2<=4200001)
  assert(w/2/u+8<32&&h*.51/u*Math.SQRT2+8<32)
 }
}
const metric=new Meter()
for(let t=1;t<6000;t+=60)metric.sample(t,true)
assert.equal(metric.factor,.64)
for(let t=6001;t<21000;t+=16)metric.sample(t,true)
assert.equal(metric.factor,1)
for(const zone of [0,4,5])for(const h of heroes.slice(0,10)){
 const raid=encounter(h,{zone,hp:1999,max:2000})
 assert(raid.enemies[0].boss);assert.equal(raid.enemies.length,1)
 assert.equal(raid.enemies[0].hp,1999);assert.equal(raid.p.zone,zone)
 assert(!blocked(raid.zone,raid.x,raid.z))
 for(const a of [raid,...raid.enemies]){
  const rig=body(new Group(),raid,a===raid?null:a)
  pose(rig,a,raid);rig.g.updateMatrixWorld(true)
  rig.g.traverse(mesh=>assert(mesh.matrixWorld.elements.every(Number.isFinite)))
 }
}
assert(run.travel(6,0))
run.shift(0,-20);assert(run.z>=95)
for(const e of run.enemies){
 const b=body(new Group(),run,e)
 pose(b,e,run);b.g.updateMatrixWorld(true)
 const matrices=b.g.children.map(m=>m.matrixWorld.toArray())
 for(let i=0;i<100;i++){
  run.time+=.04;e.hit=.12;e.swing=.31;e.walk=1;e.face=i
  pose(b,e,run);b.g.updateMatrixWorld(true)
  assert.deepEqual(b.g.children.map(m=>m.matrixWorld.toArray()),matrices)
 }
}
console.log('Gráficos • câmeras, resolução adaptativa, navegação, 3 dragões, 200 poses de muralha imóveis')
