// Pure input functions shared by the browser and the regression tests.
export function stickVector(x,z,radius,deadZone=.16){
 if (![x,z,radius].every(Number.isFinite)||radius<=0) return {x:0,z:0,knobX:0,knobZ:0}
 const length=Math.hypot(x,z)
 if(length<=radius*deadZone) return {x:0,z:0,knobX:0,knobZ:0}
 const power=Math.min(1,(length/radius-deadZone)/(1-deadZone)), knob=Math.min(length,radius)/length
 return {x:x/length*power,z:z/length*power,knobX:x*knob,knobZ:z*knob}
}
export function nextTarget(enemies,current,player,reach=14){
 const range=e=>Math.hypot(e.x-player.x,e.z-player.z)
 const nearby=enemies.filter(e=>e.hp>0&&range(e)<=reach).sort((a,b)=>range(a)-range(b)||a.id-b.id)
 if(!nearby.length)return null
 return nearby[(nearby.indexOf(current)+1)%nearby.length]
}
