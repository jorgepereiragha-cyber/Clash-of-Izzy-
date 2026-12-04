import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
const read=path=>readFile(new URL("../"+path,import.meta.url),"utf8");

test("hero and loadout appear before the summoning store",async()=>{
 const html=await read("equipment-ui.html");
 assert.ok(html.indexOf('id="hero-armory"')<html.indexOf('id="hero-summon-title"'));
 assert.equal((html.match(/id="hero-select"/g)||[]).length,1);
 assert.equal((html.match(/id="equipment-select"/g)||[]).length,1);
 assert.match(html,/id="equipment-item-detail" tabindex="-1" hidden/);
});

test("extra slots come from authoritative catalog or loadout, and failures remain visible",async()=>{
 const source=await read("equipment-system.js");
 assert.match(source,/Number\(row\.hero_id\)===heroId/);
 assert.match(source,/catalog\.some\(item=>item\.slot===slot\)\|\|equipped\.some\(item=>item\.slot===slot\)/);
 assert.match(source,/actionFeedback=\{text:error\.message,error:true\}/);
 assert.match(source,/if\(actionFeedback\)setStatus\(actionFeedback\.text,actionFeedback\.error\)/);
 assert.match(source,/heroArt\?\.addEventListener\("error"/);
});
