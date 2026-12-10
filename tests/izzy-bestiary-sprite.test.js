import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("bestiário tático mantém as seis espécies legíveis na mesma escala", () => {
  const sprite = readFileSync(new URL("../assets/art/eldoria/monsters.svg", import.meta.url), "utf8");
  const keys = ["ash_wolf", "iron_boar", "frost_bear", "marsh_wyrm", "stone_golem", "ember_drake"];
  const symbols = [...sprite.matchAll(/<symbol id="([^"]+)" viewBox="0 0 64 64">([\s\S]*?)<\/symbol>/g)];
  assert.deepEqual(symbols.map(match => match[1]), keys);
  const ids = [...sprite.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [, key, body] of symbols) {
    assert.match(body, /url\(#izzy-marker-shade\)/, key);
    for (const [, ref] of body.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids.includes(ref), key + ": " + ref);
  }
  assert.doesNotMatch(sprite, /<script\b|(?:href|src)=["']https?:\/\//i);
  assert.ok(Buffer.byteLength(sprite) < 12_000);
});
