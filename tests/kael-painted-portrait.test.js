import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { heroView } from "../hero-catalog.js";

test("Kael usa arte própria no cartão, mantém o SVG de reserva e a ficha", async () => {
  const card = heroView({ hero_key: "kael_sunwarden", level: 1, stars: 1 });
  assert.equal(card.portrait_webp, "/assets/art/heroes/kael_sunwarden.webp");
  assert.equal(card.portrait_symbol, "kael");
  assert.equal(card.rarity_key, "blue");
  assert.equal(card.stats.hp, 1400);
  const bytes = await readFile(new URL(".." + card.portrait_webp, import.meta.url));
  assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
  assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
  assert.ok(bytes.length < 150 * 1024);
});
