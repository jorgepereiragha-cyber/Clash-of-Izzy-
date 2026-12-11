import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { heroView } from "../hero-catalog.js";

test("Kael usa arte própria no cartão, mantém o SVG de reserva e a ficha", async () => {
  const card = heroView({ hero_key: "kael_sunwarden", level: 1, stars: 1 });
  // Retrato pintado do pacote completo (65/65), mesmo caminho travado em
  // hero-catalog-evolution.test.js; kael_sunwarden.webp é a arte anterior.
  assert.equal(card.portrait_webp, "/assets/art/heroes/izzy-kael.webp");
  assert.equal(card.portrait_symbol, "kael");
  assert.equal(card.rarity_key, "blue");
  assert.equal(card.stats.hp, 1400);
  const bytes = await readFile(new URL(".." + card.portrait_webp, import.meta.url));
  assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
  assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
  // Teto dos retratos pintados do pacote (pacote-completo-retratos): 200 KB.
  assert.ok(bytes.length < 200_000, "retrato leve: " + bytes.length);
});
