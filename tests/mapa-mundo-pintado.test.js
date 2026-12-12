import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const read = rel => readFile(join(ROOT, rel), "utf8");

const LEVE = "assets/art/maps/izzy-mapa-mundo-pintado.webp";
const GRANDE = "assets/art/maps/izzy-mapa-mundo-pintado-grande.webp";

test("mapa pintado: artes WebP leves e únicas", async () => {
  const hashes = new Set();
  for (const rel of [LEVE, GRANDE]) {
    const bytes = await readFile(join(ROOT, rel));
    assert.equal(bytes.toString("ascii", 0, 4), "RIFF", rel);
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP", rel);
    const { size } = await stat(join(ROOT, rel));
    assert.ok(size < 160_000, rel + " leve: " + size);
    hashes.add(createHash("sha256").update(bytes).digest("hex"));
  }
  assert.equal(hashes.size, 2, "leve e grande são artes distintas");
  const { size } = await stat(join(ROOT, LEVE));
  assert.ok(size < 60_000, "fundo do celular não piora: " + size);
});

test("mapa pintado: fundo do mapa-múndi leve no mobile, grande só em tela larga", async () => {
  const css = await read("styles/goat23-visual-padrao-cok.css");
  assert.match(css, /\.goat23-world-bg\{background-image:url\("\/assets\/art\/maps\/izzy-mapa-mundo-pintado\.webp"\)/);
  assert.match(css, /@media\(min-width:1200px\)\{\.goat23-world-bg\{background-image:url\("\/assets\/art\/maps\/izzy-mapa-mundo-pintado-grande\.webp"\)\}\}/);
  const base = css.split("@media(min-width:1200px)")[0];
  assert.ok(!base.includes("pintado-grande"), "mobile não baixa a arte grande");
  const art = await read("styles/goat23-game-art.css");
  assert.match(art, /\.goat23-scene--world \{ --goat-scene: url\("\/assets\/art\/maps\/izzy-mapa-mundo-pintado\.webp"\)/);
});

test("mapa pintado: precache opcional, fora do shell essencial, marcadores e Trono de Gelo intactos", async () => {
  const sw = await read("sw.js");
  assert.ok(sw.includes('"/' + LEVE + '"'), "fundo leve no precache opcional");
  assert.ok(sw.includes('"/' + GRANDE + '"'), "arte grande no precache opcional");
  const required = sw.match(/const required = \[([^\]]+)\]/)[1];
  assert.ok(!required.includes("pintado"), "mapa nunca bloqueia a instalação do shell");
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 179, "cache v179 ou acima: " + version);
  const world = await read("world.html");
  assert.ok(world.includes('id="worldMap" class="world-map goat23-world-bg"'), "fundo no mapa jogável");
  assert.ok(world.includes('id="mapMiniMap"'), "minimapa intacto");
  const throne = await read("scripts/ice-throne-center.js");
  assert.ok(throne.includes("Trono de Gelo"), "Trono de Gelo intacto no centro");
});
