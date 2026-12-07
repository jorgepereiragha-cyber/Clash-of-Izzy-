import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { territoryRelation } from "../scripts/world-map-visual-state.js";

test("território sem dono é neutro", () => {
  assert.equal(territoryRelation({ owner_kingdom_id: 0 }, 77, "GOAT"), "neutral");
  assert.equal(territoryRelation({}, 77, "GOAT"), "neutral");
});

test("território do próprio reino é owned", () => {
  assert.equal(territoryRelation({ owner_kingdom_id: 77 }, 77, "GOAT"), "owned");
});

test("território de outro reino da mesma aliança é ally", () => {
  assert.equal(territoryRelation({ owner_kingdom_id: 99, alliance_tag: "GOAT" }, 77, "GOAT"), "ally");
});

test("território de outro reino de outra aliança é enemy", () => {
  assert.equal(territoryRelation({ owner_kingdom_id: 99, alliance_tag: "RIVA" }, 77, "GOAT"), "enemy");
  assert.equal(territoryRelation({ owner_kingdom_id: 99, alliance_tag: "" }, 77, "GOAT"), "enemy");
  assert.equal(territoryRelation({ owner_kingdom_id: 99 }, 77, "GOAT"), "enemy");
});

test("tag vazia nunca classifica como aliado", () => {
  assert.equal(territoryRelation({ owner_kingdom_id: 99, alliance_tag: "GOAT" }, 77, ""), "enemy");
  assert.equal(territoryRelation({ owner_kingdom_id: 99, alliance_tag: "" }, 77, ""), "enemy");
});

test("mapa 2D usa a relação para a cor do marcador e do minimapa", async () => {
  const map2d = await readFile(new URL("../world-map.js", import.meta.url), "utf8");
  assert.ok(map2d.includes('const relation = territoryRelation(territory, state?.kingdom?.id, state?.alliance?.tag);'));
  assert.ok(map2d.includes('relation === "ally" ? " ally"'));
  assert.ok(map2d.includes('const relation=territoryRelation(row,state?.kingdom?.id,state?.alliance?.tag);'));
  assert.ok(map2d.includes('allianceTag: state.alliance?.tag || "",'));
});

test("mapa 3D usa a mesma relação para a cor da base do território", async () => {
  const map3d = await readFile(new URL("../world-map-3d.js", import.meta.url), "utf8");
  assert.ok(map3d.includes('const ownership = territoryRelation(territory, worldState?.kingdomId, worldState?.allianceTag);'));
  assert.ok(map3d.includes('ownership === "ally" ? shared.ally'));
});
