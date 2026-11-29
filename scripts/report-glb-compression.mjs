import {readFile,writeFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
const names=["siege_workshop","stable","swordsman","lumber_mill","farm"];
const manifest=JSON.parse(await readFile("assets/3d/manifest.json","utf8"));
const hash=b=>createHash("sha256").update(b).digest("hex");
function parse(b) {
 assert.equal(b.toString("ascii",0,4),"glTF");
 assert.equal(b.readUInt32LE(4),2);
 assert.equal(b.readUInt32LE(8),b.length);
 return JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString().trim());
}
function signature(g) {
 return {
  triangles:(g.meshes||[]).flatMap(m=>m.primitives).reduce((n,p)=>{
   assert.equal(p.mode??4,4);
   return n+(g.accessors[p.indices??p.attributes.POSITION].count/3);
  },0),
  materials:(g.materials||[]).map(m=>m.name||"").sort(),
  skins:(g.skins||[]).map(s=>s.joints.length).sort((a,b)=>a-b),
  animations:(g.animations||[]).map(a=>({
   name:a.name||"",paths:a.channels.map(c=>c.target.path).sort()
  })).sort((a,b)=>a.name.localeCompare(b.name)),
  images:(g.images||[]).length
 };
}
const registered=Object.keys(manifest.files).filter(p=>p.endsWith(".glb"));
let current=0;
for(const src of registered){
 const b=await readFile(src.slice(1));
 assert.equal(b.length,manifest.files[src].bytes);
 assert.equal(hash(b),manifest.files[src].sha256);
 current+=b.length;
}
const models=[];
for(const name of names){
 const src="/assets/3d/quaternius/"+name+".glb";
 const original=await readFile(src.slice(1));
 const candidate=await readFile("glb-candidates/"+name+".glb");
 const a=parse(original),b=parse(candidate);
 assert.ok((b.extensionsUsed||[]).some(x=>["EXT_meshopt_compression","KHR_meshopt_compression"].includes(x)),name);
 assert.ok([...(b.buffers||[]),...(b.images||[])].every(x=>x.uri===undefined),name+" external dependency");
 const before=signature(a),after=signature(b);
 const structuralMatch=JSON.stringify(before)===JSON.stringify(after);
 models.push({name,originalBytes:original.length,candidateBytes:candidate.length,savedBytes:original.length-candidate.length,originalSha256:hash(original),candidateSha256:hash(candidate),structuralMatch,before,after});
}
const budget=4600000;
const projected=current-models.reduce((n,m)=>n+m.savedBytes,0);
const report={currentBytes:current,budgetBytes:budget,projectedReplacementBytes:projected,projectedFreeBytes:budget-projected,targetFreeBytes:690000,targetReached:projected<=3910000,models,visualApproval:false,notes:"Structural comparison only. Quantization can alter appearance; compare decoded geometry, animation playback and physical Android performance before replacing files."};
const out=JSON.stringify(report,null,2)+"\n";
await writeFile("glb-candidates/report.json",out);
console.log(out);
assert.ok(models.every(m=>m.structuralMatch&&m.savedBytes>0),"Candidate structural regression or no saving; inspect report");
