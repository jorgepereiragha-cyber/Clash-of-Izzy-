import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

test("Lobo das Cinzas usa WebP local e mantém o símbolo se a imagem falhar", async () => {
 const source = await readFile(new URL("../scripts/world-monster-preview.js", import.meta.url), "utf8");
 const start = source.indexOf("const MONSTER_KEYS");
 const end = source.indexOf("function token()", start);
 assert.ok(start >= 0 && end > start);
 let replaced, fallbackSrc;
 const art = vm.runInNewContext(source.slice(start, end) + "\nmonsterArt", {
  document:{createElement: () => ({style:{},addEventListener(type, listener){this[type]=listener;},replaceWith(value){replaced=value;}})},
  createEntityArtElement: ({src}) => {fallbackSrc=src; return {classList:{add(){}}};}
 });
 const wolf=art("ash_wolf");
 assert.equal(wolf.src,"/assets/art/monsters/ash-wolf.webp");
 assert.equal(wolf.alt,"");
 assert.equal(wolf.loading,"lazy");
 wolf.error();
 assert.ok(replaced);
 assert.match(fallbackSrc, /#ash_wolf$/);
 art("iron_boar");
 assert.match(fallbackSrc, /#iron_boar$/);
 const file=await readFile(new URL(".."+wolf.src,import.meta.url));
 assert.equal(file.toString("ascii",8,12),"WEBP");
 assert.ok(file.length < 30*1024);
});
