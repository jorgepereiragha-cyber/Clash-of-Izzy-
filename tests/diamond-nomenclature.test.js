import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(new URL("../"+path, import.meta.url), "utf8");
test("nomenclatura pública Diamantes sem renomear o contrato gems", () => {
  for (const path of ["kingdom.html","market.html","market.js","admin.html","arena.html","events.html","equipment-ui.html","equipment-system.js","master-pack.js"]) {
    const text = read(path);
    assert.match(text, /\bdiamantes\b/i, path);
    assert.doesNotMatch(text, /\bgemas\b/i, path);
  }
  assert.match(read("kingdom.html"), /"💎","Diamantes","gems",state\?\.player\?\.gems/);
  assert.match(read("admin.html"), /\/admin\/gems/);
});

test("portal informativo sem checkout legado e com loja exclusiva do Android", () => {
  for (const path of ["apoie.html","public-portal/apoie.html"]) {
    const text = read(path);
    // A página de metas não vende moeda e não precisa mencionar Diamantes.
    assert.doesNotMatch(text, /\bgemas\b/i, path);
    assert.match(text, /loja do aplicativo Android/i, path);
    assert.doesNotMatch(text, /\/api\/(?:store|support|payments?)(?:\/|\b)|\bdata-(?:support|voluntary)\s*=|\b(?:supportMethod|copyPix|pixKey)\b|<form\b/i, path);
  }
  assert.equal(read("apoie.html"), read("public-portal/apoie.html"));
});
