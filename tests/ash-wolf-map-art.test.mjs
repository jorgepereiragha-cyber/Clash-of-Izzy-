import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";
import { monsterPresentation } from "../scripts/monster-dragon-visual.js";

test("pino do mapa usa retrato pintado nas 6 famílias e SVG só se a imagem falhar", async () => {
 const source = await readFile(new URL("../scripts/world-monster-preview.js", import.meta.url), "utf8");
 const start = source.indexOf("const MONSTER_KEYS");
 const end = source.indexOf("function token()", start);
 assert.ok(start >= 0 && end > start);
 let replaced, fallbackSrc;
 const art = vm.runInNewContext(source.slice(start, end) + "\nmonsterArt", {
  document:{createElement: () => ({style:{},addEventListener(type, listener){this[type]=listener;},replaceWith(value){replaced=value;}})},
  createEntityArtElement: ({src}) => {fallbackSrc=src; return {classList:{add(){}}};},
  monsterPresentation,
 });
 const cases = [
  [{monster_key:"ash_wolf",level:1},"/assets/art/monsters/izzy-lobo-cinzas-retrato.webp"],
  [{monster_key:"ash_wolf",level:20},"/assets/art/monsters/izzy-lobo-cinzas-anciao.webp"],
  [{monster_key:"iron_boar",level:3},"/assets/art/monsters/izzy-monstro-javali-ferro.webp"],
  [{monster_key:"iron_boar",level:22},"/assets/art/monsters/izzy-monstro-javali-ferro-anciao.webp"],
  [{monster_key:"frost_bear",level:5},"/assets/art/monsters/izzy-monstro-urso-geada.webp"],
  [{monster_key:"frost_bear",level:24},"/assets/art/monsters/izzy-monstro-urso-geada-anciao.webp"],
  [{monster_key:"marsh_wyrm",level:8},"/assets/art/monsters/izzy-monstro-serpe-pantano.webp"],
  [{monster_key:"marsh_wyrm",level:26},"/assets/art/monsters/izzy-monstro-serpe-pantano-ancia.webp"],
  [{monster_key:"stone_golem",level:12},"/assets/art/monsters/izzy-monstro-guardiao-pedra.webp"],
  [{monster_key:"stone_golem",level:28},"/assets/art/monsters/izzy-monstro-guardiao-pedra-anciao.webp"],
  [{monster_key:"ember_drake",level:18},"/assets/art/monsters/izzy-monstro-draco-brasas.webp"],
  [{monster_key:"ember_drake",level:30},"/assets/art/monsters/izzy-monstro-draco-brasas-anciao.webp"],
 ];
 for (const [monster, expected] of cases) {
  const pin = art(monster);
  assert.equal(pin.src, expected, monster.monster_key + " nv " + monster.level);
  assert.equal(pin.alt, "");
  assert.equal(pin.loading, "lazy");
  const file = await readFile(new URL(".." + pin.src, import.meta.url));
  assert.equal(file.toString("ascii",8,12), "WEBP", pin.src);
 }
 const wolf = art({monster_key:"ash_wolf",level:1});
 wolf.error();
 assert.ok(replaced);
 assert.match(fallbackSrc, /#ash_wolf$/);
 const boar = art({monster_key:"iron_boar",level:3});
 boar.error();
 assert.match(fallbackSrc, /#iron_boar$/);
});
