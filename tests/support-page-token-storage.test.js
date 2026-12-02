import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const main=await readFile(new URL("../apoie.html",import.meta.url),"utf8");
const portal=await readFile(new URL("../public-portal/apoie.html",import.meta.url),"utf8");

test("both support pages show historical totals and direct players to the Android store",()=>{
 assert.equal(main,portal,"public portal copy should not diverge");
 assert.doesNotMatch(main,/data-support=|data-voluntary=|\/api\/store\/|\/api\/support\/checkout|localStorage|sessionStorage/);
 assert.match(main,/Consulte o catálogo diário na loja do aplicativo Android/);
 assert.match(main,/\/api\/public\/stats/);
});
