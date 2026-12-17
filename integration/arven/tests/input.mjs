import assert from 'node:assert/strict'
import {stickVector,nextTarget} from '../public/input.mjs'
import {Run,create} from '../public/engine.mjs'
import {heroes} from '../public/heroes.mjs'
assert.deepEqual(stickVector(2,0,25),{x:0,z:0,knobX:0,knobZ:0})
assert.equal(stickVector(200,0,25).x,1)
assert.equal(stickVector(200,0,25).knobX,25)
assert(stickVector(12,0,25).x<.5)
const a={id:3,x:1,z:0,hp:1},b={id:4,x:2,z:0,hp:1},dead={id:1,x:0,z:0,hp:0},far={id:2,x:99,z:0,hp:5},p={x:0,z:0}
assert.equal(nextTarget([dead,b,far,a],null,p),a)
assert.equal(nextTarget([a,b],a,p),b)
assert.equal(nextTarget([a,b],b,p),a)
assert.equal(nextTarget([dead,far],null,p),null)
function move(axis){
 const run=new Run(create(heroes[0].id)), before=run.x
 run.auto=true;run.dest={x:before-4,z:run.z};run.step(.05,{x:axis,z:0})
 assert.equal(run.dest,null)
 assert.equal(run.auto,false)
 const moved=run.x-before
 run.step(.05)
 assert.equal(run.x-before,moved)
 return moved
}
assert(move(1)>move(.4));assert(move(.4)>0)
console.log('Joystick proporcional, zona morta, parada sem deriva e seleção de alvos verificados.')
