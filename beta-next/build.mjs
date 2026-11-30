import {cp,mkdir,rm} from "node:fs/promises";
await rm(new URL("./dist/",import.meta.url),{recursive:true,force:true});
await mkdir(new URL("./dist/art/",import.meta.url),{recursive:true});
await cp(new URL("./web/",import.meta.url),new URL("./dist/",import.meta.url),{recursive:true});
for(const [source,target] of [["../assets/brand/eldoria-keep.webp","keep.webp"],["../assets/brand/hero-emblem.svg","emblem.svg"],["../assets/art/heroes/portraits.svg","portraits.svg"]])await cp(new URL(source,import.meta.url),new URL("./dist/art/"+target,import.meta.url));
