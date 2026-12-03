import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { HERO_IDENTITIES } from "../hero-identities.js";

test("47 expansion heroes have distinct static aura hues while keeping rarity frames", async () => {
  const css = await readFile(new URL("../styles/heroes.css", import.meta.url), "utf8");
  const expected = Object.values(HERO_IDENTITIES).map(hero => hero.aura).filter(aura => aura.startsWith("aura-eldoria-"));
  const rules = [...css.matchAll(/data-hero-aura="(aura-eldoria-\d{2})"\]\{--hero-aura-hue:(\d+)\}/g)];
  assert.equal(expected.length, 47);
  assert.equal(rules.length, expected.length);
  assert.deepEqual(rules.map(match => match[1]).sort(), [...expected].sort());
  assert.equal(new Set(rules.map(match => match[2])).size, expected.length);
  assert.ok(rules.every(match => Number(match[2]) >= 0 && Number(match[2]) < 360));
  assert.ok(css.includes("var(--hero-rarity-color,#b58b4c),0 0 12px hsl(var(--hero-aura-hue,42),72%,65%)"));
});

test("aura update invalidates the cached mobile stylesheet", async () => {
  const sw = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const version = Number(sw.match(/const CACHE_NAME="clash-of-izzy-shell-v(\d+)"/)?.[1] || 0);
  assert.ok(version > 72, "use a shell version newer than existing parallel UI candidates");
  assert.ok(sw.includes('"/styles/heroes.css"'));
});
