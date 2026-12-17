// One definition for placement, collisions and shadow footprints.
const valen=[],throne=[]
for(const x of [108,148])for(const z of [108,148])valen.push([x,z,4])
for(const a of [124,132]){
 for(const b of [108,148])valen.push([a,b,3.1],[b,a,3.1])
 for(const b of [77,87])valen.push([a,b,2.8])
}
for(const x of [61,79])for(const z of [40,94])throne.push([x,z,5.1])
export const towers={valen_citadel:valen,throne_citadel:throne}
export const beacons=[[122,122],[122,134],[134,122],[134,134]]
export const stairs={x:56,z:47,radius:3.85}
const bases={
 valen_citadel:[[128,126,1.97],...beacons.map(([x,z])=>[x,z,.69]),...valen.map(([x,z])=>[x,z,1.36])],
 throne_citadel:throne.map(([x,z])=>[x,z,1.36]),
 forgotten_tower:[[stairs.x,stairs.z,stairs.radius]]
}
export function occupied(map,x,z){
 if(map.map_id==='throne_citadel'&&Math.abs(x-70)<4&&Math.abs(z-14)<4)return true
 if(map.map_id==='valen_citadel'&&Math.abs(z-82)<5&&Math.abs(Math.abs(x-128)-4)<.35)return true
 const circles=bases[map.map_id]
 if(circles)for(const [a,b,r] of circles)if((x-a)**2+(z-b)**2<r*r)return true
 return false
}
