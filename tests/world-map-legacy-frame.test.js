import test from "node:test";
import assert from "node:assert/strict";
import { worldHomePosition, worldTerritoryPoint, worldAbsolutePoint, worldVisualKeys } from "../scripts/world-map-visual-state.js";

// #547 v3: no mapa legado o servidor envia castelos vizinhos relativos ao
// castelo e todo o resto absoluto. Um só quadro por modo — o relativo, com
// origem no castelo — senão castelos e marchas deslocam.

const legacy = (over = {}) => ({ worldCoordinateSpace: "legacy", homeX: -50, homeZ: 45, ...over });
const absolute = (over = {}) => ({ worldCoordinateSpace: "absolute-v1", homeX: -50, homeZ: 45, ...over });

test("legado: o castelo é a origem do quadro relativo", () => {
  assert.deepEqual(worldHomePosition(legacy()), { x: 0, z: 0 });
  assert.deepEqual(worldHomePosition(legacy({ homeX: undefined, homeZ: undefined })), { x: 0, z: 0 });
  assert.equal(worldHomePosition(legacy({ homeX: 0, homeZ: 0, territories: [{ territory_kind: "throne", x: 0, z: 0, world_x: 0, world_z: 0 }] })), null);
});

test("legado: castelo vizinho já relativo passa direto; recurso e trono convertem", () => {
  const s = legacy();
  assert.deepEqual(worldTerritoryPoint(s, { territory_kind: "castle", x: 5, z: -10, world_x: -45, world_z: 35 }), { x: 5, z: -10 });
  assert.deepEqual(worldTerritoryPoint(s, { territory_kind: "resource", x: -30, z: 20, world_x: -30, world_z: 20, resource_type: "wood" }), { x: 20, z: -25 });
  assert.deepEqual(worldTerritoryPoint(s, { territory_kind: "throne", x: 0, z: 0, world_x: 0, world_z: 0 }), { x: 50, z: -45 });
});

test("legado: sem coordenada do reino a linha passa como está, nunca some", () => {
  const s = { worldCoordinateSpace: "legacy", territories: [] };
  assert.deepEqual(worldTerritoryPoint(s, { territory_kind: "resource", x: -30, z: 20 }), { x: -30, z: 20 });
  assert.equal(worldTerritoryPoint(s, { territory_kind: "resource", x: null, z: 20 }), null);
});

test("legado: alvo absoluto de monstro converte para o quadro relativo", () => {
  assert.deepEqual(worldAbsolutePoint(legacy(), -30, 20), { x: 20, z: -25 });
  assert.equal(worldAbsolutePoint(legacy(), NaN, 20), null);
});

test("absoluto: tudo passa direto, sem conversão", () => {
  const s = absolute();
  assert.deepEqual(worldHomePosition(s), { x: -50, z: 45 });
  assert.deepEqual(worldTerritoryPoint(s, { territory_kind: "resource", x: -30, z: 20, world_x: -30, world_z: 20 }), { x: -30, z: 20 });
  assert.deepEqual(worldAbsolutePoint(s, -30, 20), { x: -30, z: 20 });
});

test("os dois mapas normalizam no mesmo quadro", async () => {
  const { readFile } = await import("node:fs/promises");
  const map2d = await readFile(new URL("../world-map.js", import.meta.url), "utf8");
  const map3d = await readFile(new URL("../world-map-3d.js", import.meta.url), "utf8");
  assert.ok(map2d.includes("worldTerritoryPoint(visualState,territory)"));
  assert.ok(map2d.includes("worldTerritoryPoint(state,row)"));
  assert.ok(map2d.includes("worldAbsolutePoint(visualState,march.monster_x,march.monster_z)"));
  assert.ok(map3d.includes("worldTerritoryPoint(worldState,territory)"));
  assert.ok(map3d.includes("worldTerritoryPoint(worldState, rowTarget)"));
  assert.ok(map3d.includes("worldAbsolutePoint(worldState, march.monsterTarget.x, march.monsterTarget.z)"));
});

test("uma mudança de reino invalida a posição do trono, as estradas e as marchas legadas", () => {
  const territories = [{id:1,territory_kind:"throne",x:0,z:0,world_x:0,world_z:0}];
  const a=worldVisualKeys(legacy({territories})),b=worldVisualKeys(legacy({territories,homeX:-30}));
  for(const key of ["features","routes","marches"])assert.notEqual(a[key],b[key]);
  assert.equal(worldHomePosition(legacy({territories,homeX:0,homeZ:0})),null);
  assert.ok(worldVisualKeys(legacy({territories,homeX:0,homeZ:0})), "o trono continua visível sem castelo sobreposto");
  assert.equal(worldAbsolutePoint(legacy(), null, 0),null);
});
