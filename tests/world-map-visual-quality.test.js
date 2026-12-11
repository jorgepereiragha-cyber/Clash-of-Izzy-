import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const read = rel => readFile(join(ROOT, rel), "utf8");

test("mapa: fundo leve oficial por padrão, arte grande só em tela larga", async () => {
  const css = await read("styles/goat23-visual-padrao-cok.css");
  assert.match(css, /\.goat23-world-bg\{background-image:url\("\/assets\/art\/maps\/izzy-mapa-mundo-pintado\.webp"\)/);
  assert.match(css, /@media\(min-width:1200px\)\{\.goat23-world-bg\{background-image:url\("\/assets\/art\/maps\/izzy-mapa-mundo-pintado-grande\.webp"\)\}\}/);
  const base = css.split("@media(min-width:1200px)")[0];
  assert.ok(!base.includes("pintado-grande"), "mobile não baixa a arte grande");
});

test("mapa: CSS visual precacheado e cache renumerado", async () => {
  const sw = await read("sw.js");
  assert.ok(sw.includes('"/styles/goat23-visual-padrao-cok.css"'), "CSS do mapa no precache");
  assert.ok(sw.includes('"/assets/brand/izzy-worldmap.webp"'), "fundo leve no precache");
  assert.ok(sw.includes('"/assets/art/maps/izzy-mapa-mundo-pintado.webp"'), "mapa pintado leve no precache");
  assert.match(sw, /clash-of-izzy-shell-v195/);
  assert.ok(Number(sw.match(/clash-of-izzy-shell-v(\d+)/)?.[1]) >= 189, "cache v189 ou acima");
});

test("mapa: pinos com toque de 44px e rótulo legível no mobile", async () => {
  const world = await read("world.html");
  assert.match(world, /\.territory-pin\{min-width:44px;min-height:44px;font-size:17px\}/);
  assert.match(world, /\.territory-pin small\{font-size:10px\}/);
  assert.match(world, /\.tactical-march\{[^}]*width:24px;height:24px[^}]*font-size:12px/);
  assert.ok(world.includes("<title>Clash of Izzy Oficial</title>"), "título somente oficial");
});
