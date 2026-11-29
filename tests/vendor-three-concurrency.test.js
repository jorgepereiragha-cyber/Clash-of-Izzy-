import test from "node:test";
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {mkdtemp,mkdir,copyFile,symlink,readFile,stat,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";
const exec=promisify(execFile);
const root=fileURLToPath(new URL("../",import.meta.url));

test("concurrent Three.js generation preserves published files and repairs only changed bytes",{timeout:30000},async()=>{
 const fixture=await mkdtemp(path.join(tmpdir(),"coi-vendor-race-"));
 try{
  await mkdir(path.join(fixture,"scripts"));
  await mkdir(path.join(fixture,"node_modules"));
  await copyFile(path.join(root,"scripts/vendor-three.mjs"),path.join(fixture,"scripts/vendor-three.mjs"));
  await symlink(path.join(root,"node_modules/three"),path.join(fixture,"node_modules/three"),"junction");
  const generate=()=>exec(process.execPath,[path.join(fixture,"scripts/vendor-three.mjs")]);
  await generate();
  const license=path.join(fixture,"vendor/three/LICENSE");
  const original=await readFile(license);
  const originalStat=await stat(license);
  const manifestPath=path.join(fixture,"vendor/three/asset-manifest.json");
  const manifest=await readFile(manifestPath);
  const jobs=Promise.all(Array.from({length:4},()=>generate()));
  for(let i=0;i<30;i++){
   assert.deepEqual(await readFile(license),original);
   assert.deepEqual(await readFile(manifestPath),manifest);
   await new Promise(resolve=>setTimeout(resolve,5));
  }
  await jobs;
  assert.equal((await stat(license)).mtimeMs,originalStat.mtimeMs);
  for(const url of JSON.parse(manifest).assets)assert.ok((await stat(path.join(fixture,url.slice(1)))).size>0);
  await rm(license);
  await Promise.all([generate(),generate()]);
  assert.deepEqual(await readFile(license),original);
 }finally{await rm(fixture,{recursive:true,force:true});}
});
