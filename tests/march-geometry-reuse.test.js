import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {runInNewContext} from "node:vm";
import * as THREE from "three";
import {applyMarchShadowBudget} from "../scripts/march-visual-path.js";

test("march soldiers share identical geometry but retain independent transforms and disposal",async()=>{
 const src=await readFile(new URL("../world-map-3d.js",import.meta.url),"utf8");
 const start=src.indexOf("function createSoldier("),end=src.indexOf("function createMarchFormation(",start);
 const cs=src.indexOf("function clearGroup("),ce=src.indexOf("const architectureTextures",cs);
 assert.ok(start>=0&&end>start&&cs>=0&&ce>cs);
 const material=new THREE.MeshStandardMaterial();
 const shared=Object.fromEntries(["wood","leather","spear","skin","gold"].map(k=>[k,material]));
 const makeMesh=(geometry,material,parent,x,y,z)=>{const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);parent.add(mesh);return mesh;};
 const {createSoldier,clearGroup}=runInNewContext(src.slice(start,end)+src.slice(cs,ce)+"\n({createSoldier,clearGroup})",{THREE,shared,makeMesh,quality:"balanced",applyMarchShadowBudget});
 const army=new THREE.Group(),a=new THREE.Group(),b=new THREE.Group();army.add(a,b);
 const cache=new Map();
 const first=createSoldier(a,material,0,0,0,"spearman",cache);
 const count=cache.size;
 const second=createSoldier(b,material,1,2,1,"spearman",cache);
 assert.ok(count>0);assert.equal(cache.size,count);
 const meshes=s=>{const out=[];s.traverse(n=>{if(n.isMesh)out.push(n);});return out;};
 const left=meshes(first),right=meshes(second);
 assert.equal(left.length,right.length);
 for(let i=0;i<left.length;i++){assert.notEqual(left[i],right[i]);assert.equal(left[i].geometry,right[i].geometry);}
 first.userData.marchLegs[0].rotation.x=.3;
 assert.equal(second.userData.marchLegs[0].rotation.x,0);
 let disposed=0;for(const g of cache.values())g.addEventListener("dispose",()=>disposed++);
 clearGroup(army);assert.equal(army.children.length,0);assert.equal(disposed,count);
 material.dispose();
 assert.match(src,/createMarchFormation\(march, geometryCache\)/);
});
