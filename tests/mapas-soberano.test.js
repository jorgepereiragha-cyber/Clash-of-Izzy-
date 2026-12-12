import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const read = rel => readFile(join(ROOT, rel), "utf8");

const LIGHT = [
  "assets/art/maps/izzy-mapa-mundo-pintado.webp",
  "assets/art/maps/izzy-mapa-reino-soberano.webp",
  "assets/art/maps/izzy-mapa-estrategico-soberano.webp",
];
const GRANDE = [
  "assets/art/maps/izzy-mapa-mundo-pintado-grande.webp",
  "assets/art/maps/izzy-mapa-reino-soberano-grande.webp",
];

test("mapas soberanos: artes leves existem e são WebP", async () => {
  for (const rel of [...LIGHT, ...GRANDE]) {
    const bytes = await readFile(join(ROOT, rel));
    assert.equal(bytes.toString("ascii", 0, 4), "RIFF", rel);
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP", rel);
    const { size } = await stat(join(ROOT, rel));
    assert.ok(size < 160_000, rel + " leve no celular: " + size);
  }
});

test("mapas soberanos: fundo jogável leve no mobile, grande só em tela larga", async () => {
  const css = await read("styles/goat23-visual-padrao-cok.css");
  assert.match(css, /\.goat23-world-bg\{background-image:url\("\/assets\/art\/maps\/izzy-mapa-mundo-pintado\.webp"\)/);
  assert.match(css, /@media\(min-width:1200px\)\{\.goat23-world-bg\{background-image:url\("\/assets\/art\/maps\/izzy-mapa-mundo-pintado-grande\.webp"\)\}\}/);
  const base = css.split("@media(min-width:1200px)")[0];
  assert.ok(!base.includes("pintado-grande"), "mobile não baixa a arte grande");
});

test("mapas soberanos: reino no cabeçalho da cidade e estratégico no painel tático", async () => {
  const art = await read("styles/goat23-game-art.css");
  assert.match(art, /\.goat23-scene--reino \{ --goat-scene: url\("\/assets\/art\/maps\/izzy-mapa-reino-soberano\.webp"\)/);
  assert.match(art, /\.goat23-scene--world \{ --goat-scene: url\("\/assets\/art\/maps\/izzy-mapa-mundo-pintado\.webp"\)/);
  assert.match(art, /\.map-tactical-hud \{[^}]*izzy-mapa-estrategico-soberano\.webp/);
  const kingdom = await read("kingdom.html");
  assert.ok(kingdom.includes("goat23-scene--reino"), "reino ligado no reino");
  const world = await read("world.html");
  assert.ok(world.includes("Clash of Izzy Oficial · Mapa estratégico"), "nome oficial no mapa");
  assert.ok(world.includes('id="worldMap" class="world-map goat23-world-bg"'), "fundo no mapa jogável");
  assert.ok(world.includes('id="mapMiniMap"'), "minimapa intacto");
});

test("mapas soberanos: precache opcional dos leves, grandes fora e cache renumerado", async () => {
  const sw = await read("sw.js");
  for (const rel of LIGHT) assert.ok(sw.includes('"/' + rel + '"'), rel + " no precache opcional");
  for (const rel of GRANDE.filter((r) => !r.includes("pintado-grande"))) assert.ok(!sw.includes('"/' + rel + '"'), rel + " fora do precache"); assert.ok(sw.includes('"/assets/art/maps/izzy-mapa-mundo-pintado-grande.webp"'), "pintado-grande no precache opcional"); assert.ok(!sw.includes("izzy-mapa-mundo-soberano.webp"), "soberano fantasma fora do precache");
  const required = sw.match(/const required = \[([^\]]+)\]/)[1];
  assert.ok(!required.includes("pintado") && !required.includes("soberano"), "mapa nunca bloqueia a instalação do shell");
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 179, "cache v179 ou acima: " + version);
});
