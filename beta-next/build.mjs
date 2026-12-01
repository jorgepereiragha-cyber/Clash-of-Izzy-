import {cp,mkdir,rm,readFile,writeFile,rename} from "node:fs/promises";
import {createHash} from "node:crypto";
await rm(new URL("./dist/",import.meta.url),{recursive:true,force:true});
await mkdir(new URL("./dist/art/",import.meta.url),{recursive:true});
await cp(new URL("./web/",import.meta.url),new URL("./dist/",import.meta.url),{recursive:true});
for(const [source,target] of [["../assets/brand/eldoria-keep.webp","keep.webp"],["../assets/brand/hero-emblem.svg","emblem.svg"],["../assets/art/heroes/portraits.svg","portraits.svg"]])await cp(new URL(source,import.meta.url),new URL("./dist/art/"+target,import.meta.url));

const dist=new URL("./dist/",import.meta.url);
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
let html=await readFile(new URL("index.html",dist),"utf8");
const assets={};
for(const name of ["app.js","style.css"]){
 const bytes=await readFile(new URL(name,dist));const digest=sha(bytes);
 const dot=name.lastIndexOf(".");const versioned=name.slice(0,dot)+"."+digest.slice(0,20)+name.slice(dot);
 if(!html.includes('"/'+name+'"'))throw Error("Missing HTML reference "+name);
 html=html.replace('"/'+name+'"','"/'+versioned+'"');
 await rename(new URL(name,dist),new URL(versioned,dist));assets[name]={path:versioned,sha256:digest};
}
await writeFile(new URL("index.html",dist),html);
await writeFile(new URL("./release-assets.json",import.meta.url),JSON.stringify(assets,null,2)+"\n");
