import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");

test("castle upgrades não mutam materiais compartilhados nem permanecem em clones removidos", async () => {
  const [module, renderer, view] = await Promise.all([
    read("scripts/castle-visual-upgrades.js"),
    read("scripts/kingdom-3d.js"),
    read("kingdom.html")
  ]);
  assert.match(module, /WeakMap\(\)/);
  assert.match(module, /disposeCastleVisualUpgrades/);
  assert.doesNotMatch(module, /child\.material\s*=|castle\.traverse\(/);
  assert.match(renderer, /disposeCastleVisualUpgrades\(item\)/);
  assert.match(renderer, /applyCastleVisualUpgrades\(group, b\.level, latestCastleVipLevel\)/);
  assert.match(view, /castleVipLevel:window\.__coiKingdomCastleVipLevel/);
});

test("service worker mantém shell essencial e trata falha de recursos opcionais", async () => {
  const sw = await read("sw.js");
  assert.ok(Number(sw.match(/clash-of-izzy-shell-v(\d+)/)?.[1]) >= 54, "PWA cache must include kingdom session recovery");
  assert.equal(sw.includes("cache.addAll(required)"), false);
  assert.ok(sw.includes('if (!canStoreResponse(response)) throw new Error'));
  assert.ok(sw.includes('credentials: "omit"'));
  assert.match(sw, /Promise\.allSettled/);
  assert.match(sw, /canStoreResponse\(response\)/);
  assert.match(sw, /new Response\("Sem conexão/);
});

test("Prestige P1–P7 changes the city crown without duplicating meshes or leaking resources", async () => {
  const THREE = await import("three");
  const { applyCastleVisualUpgrades, disposeCastleVisualUpgrades } = await import("../scripts/castle-visual-upgrades.js");
  const castle = new THREE.Group();
  const geometry = new THREE.BoxGeometry(2, 3, 2);
  const material = new THREE.MeshBasicMaterial();
  const base = new THREE.Mesh(geometry, material);
  castle.add(base);
  const extras = () => castle.getObjectByName("coi-castle-visual-upgrades");
  const gems = () => extras()?.children.filter(mesh => mesh.name.startsWith("coi-prestige-jewel-")) || [];
  applyCastleVisualUpgrades(castle, 1, 0);
  assert.equal(extras(), undefined);
  for (let rank = 0; rank <= 7; rank++) {
    applyCastleVisualUpgrades(castle, 30, rank);
    assert.equal(gems().length, rank);
    assert.equal(castle.children.length, 2);
    assert.ok(extras().children.length <= 13);
    assert.ok(gems().every(mesh => !mesh.castShadow && !mesh.receiveShadow));
    if (rank) {
      assert.equal(new Set(gems().map(mesh => mesh.geometry)).size, 1);
      assert.equal(new Set(gems().map(mesh => mesh.material)).size, 1);
    }
  }
  const shared = gems()[0].geometry;
  let disposed = 0;
  shared.addEventListener("dispose", () => disposed++);
  applyCastleVisualUpgrades(castle, 30, 2);
  assert.equal(disposed, 1);
  assert.equal(gems().length, 2);
  applyCastleVisualUpgrades(castle, 30, 999);
  assert.equal(gems().length, 7);
  applyCastleVisualUpgrades(castle, 30, NaN);
  assert.equal(gems().length, 0);
  applyCastleVisualUpgrades(castle, 14, 3);
  assert.equal(gems().length, 3, "preserve legacy Prestige");
  disposeCastleVisualUpgrades(castle);
  assert.deepEqual(castle.children, [base]);
  geometry.dispose();
  material.dispose();
});
