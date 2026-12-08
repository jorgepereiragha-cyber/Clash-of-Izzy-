import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalWorldEnabled} from "../shared-world-coordinates.js";
const read=p=>readFile(new URL("../"+p,import.meta.url),"utf8");

test("canonical world requires explicit preview opt-in and preserves production default-off",()=>{
 assert.equal(canonicalWorldEnabled({ENVIRONMENT:"beta"}),true);
 assert.equal(canonicalWorldEnabled({ENVIRONMENT:"preview",PREVIEW_CANONICAL_WORLD_ENABLED:"true"}),true);
 for(const env of [undefined,{}, {ENVIRONMENT:"preview"}, {ENVIRONMENT:"preview",PREVIEW_CANONICAL_WORLD_ENABLED:true}, {ENVIRONMENT:"preview",PREVIEW_CANONICAL_WORLD_ENABLED:"false"}, {ENVIRONMENT:"production",PREVIEW_CANONICAL_WORLD_ENABLED:"true"}]){
  assert.equal(canonicalWorldEnabled(env),false);
 }
});

test("canonical gate covers new castle allocation, coordinates, sectors and rally origins",async()=>{
 const [worker,rally,config]=await Promise.all([read("worker.js"),read("rally.js"),read("wrangler.jsonc")]);
 assert.match(worker,/env\.DB\.prepare\(canonicalWorldEnabled\(env\)\?\s*\/\/ Scan a bounded window/);
 assert.match(worker,/worldCoordinateSpace:canonicalWorldEnabled\(env\)\?"absolute-v1":"legacy"/);
 assert.match(worker,/canonicalWorldEnabled\(env\)\?0:\(Number\(kingdom\.map_x\)\|\|0\),canonicalWorldEnabled\(env\)\?0:\(Number\(kingdom\.map_z\)\|\|0\)/);
 assert.match(worker,/if\(url\.pathname==="\/api\/game\/world-sector"&&request\.method==="GET"&&canonicalWorldEnabled\(env\)\)/);
 assert.match(worker,/if\(canonicalWorldEnabled\(env\)\)requiredTables\.push\("world_monsters"\)/);
 assert.match(rally,/if\(canonicalWorldEnabled\(env\)\)\{\s*const home=/);
 const cfg=JSON.parse(config);
 assert.equal(cfg.previews.vars.PREVIEW_CANONICAL_WORLD_ENABLED,"false");
 assert.equal(cfg.vars.PREVIEW_CANONICAL_WORLD_ENABLED,undefined);
 // DV-11 (08/12/2026): the file records live production, where 4X is on.
 assert.equal(cfg.vars.GAME_4X_SYSTEMS_ENABLED,"true");
});
