import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { EXPANSION_HERO_TEMPLATES } from "../hero-expansion.js";

test("os 47 retratos do Jarvas usam os símbolos que o elenco existente já referencia", async () => {
  const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
  const ref = "docs/goat23-jarvas/goat23-skins-unicas/";
  const [atlas, source, specText] = await Promise.all([
    read("assets/art/heroes/portraits.svg"),
    read(ref + "arte/herois-unicos.svg"),
    read(ref + "specs/herois-unicos.json"),
  ]);
  const symbols = svg => new Map([...svg.matchAll(/<symbol id="([^"]+)"[^>]*>([\s\S]*?)<\/symbol>/g)]
    .map(([, id, body]) => [id, body]));
  const before = symbols(source);
  const after = symbols(atlas);
  const { heroes } = JSON.parse(specText);
  assert.equal(heroes.length, 47);
  assert.equal(new Set(heroes.map(hero => hero.key)).size, 47);
  for (const hero of heroes) {
    const symbol = EXPANSION_HERO_TEMPLATES[hero.key]?.portrait;
    assert.ok(symbol, hero.key);
    assert.ok(before.has(hero.portraitSymbol), hero.portraitSymbol);
    // Preserve the immutable Jarvas source; only this approved visible title changes.
    const original = before.get(hero.portraitSymbol);
    const originalWithNewBrand = original.replace("<title>GOAT 23 — ", "<title>Clash of Izzy — ");
    const expected = hero.key === "eldoria_gold_37"
      ? originalWithNewBrand.replace("(Coroa de Eldoria)</title>", "(Coroa Real)</title>")
      : originalWithNewBrand;
    if (hero.key === "eldoria_gold_37") {
      assert.notEqual(expected, originalWithNewBrand, "the explicit title migration must match the original");
    }
    assert.equal(after.get(symbol),
      '<svg width="320" height="480" viewBox="0 0 200 240" preserveAspectRatio="xMidYMid slice">' +
      expected + '</svg>', hero.key);
  }
});
