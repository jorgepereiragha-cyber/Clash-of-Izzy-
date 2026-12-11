import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { ICE_THRONE_CENTER, isIceThroneCenter } from "../scripts/ice-throne-center.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("trono de gelo: centro do mapa X 0 · Z 0 com arte pintada leve", async () => {
  assert.equal(ICE_THRONE_CENTER.name, "Trono de Gelo de Eldoria");
  assert.equal(ICE_THRONE_CENTER.shortName, "Trono de Gelo");
  assert.equal(ICE_THRONE_CENTER.x, 0);
  assert.equal(ICE_THRONE_CENTER.z, 0);
  assert.equal(ICE_THRONE_CENTER.coordsLabel, "X 0 · Z 0");
  assert.equal(ICE_THRONE_CENTER.art, "/assets/art/items/izzy-trono-gelo.webp");
  const info = await stat(new URL(".." + ICE_THRONE_CENTER.art, import.meta.url));
  assert.ok(info.size > 5000 && info.size < 120000, "WebP leve: " + info.size);
  assert.equal(isIceThroneCenter({ territory_kind: "throne" }), true);
  assert.equal(isIceThroneCenter({ territory_kind: "castle" }), false);
  assert.equal(isIceThroneCenter(null), false);
});

test("trono de gelo: proposta honesta, sem conquista nem poder inventados", async () => {
  assert.match(ICE_THRONE_CENTER.note, /aguardando homologação/);
  assert.match(ICE_THRONE_CENTER.note, /sem conquista nem poder novos/);
  assert.match(ICE_THRONE_CENTER.note, /Guerra do Trono segue as regras do servidor/);
  const worldMap = await read("world-map.js");
  assert.match(worldMap, /ICE_THRONE_CENTER\.shortName/);
  assert.match(worldMap, /Marco central/);
  assert.match(worldMap, /Apresentação/);
  assert.ok(!worldMap.includes("imperialThroneArt"), "silhueta antiga substituída pela arte pintada");
});

test("trono de gelo: marcador, card e cache ligados, fora do shell essencial", async () => {
  const world = await read("world.html");
  assert.match(world, /territory-throne-art--gelo/);
  const sw = await read("sw.js");
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 175, "cache renumerado: v" + version);
  assert.ok(sw.includes("/scripts/ice-throne-center.js"), "precache opcional do módulo");
  assert.ok(sw.includes("/assets/art/items/izzy-trono-gelo.webp"), "precache opcional da arte");
  const required = sw.match(/const required = \[(.*?)\];/s)[1];
  assert.ok(!required.includes("ice-throne"), "fora do shell essencial");
  assert.ok(!required.includes("izzy-trono-gelo"), "arte fora do shell essencial");
});
