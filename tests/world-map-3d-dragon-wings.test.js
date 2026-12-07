import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

const map3d = await readFile(new URL("../world-map-3d.js", import.meta.url), "utf8");
const visualState = await readFile(new URL("../scripts/world-map-visual-state.js", import.meta.url), "utf8");
const map2d = await readFile(new URL("../world-map.js", import.meta.url), "utf8");

test("mapa 3D importa as asas do castelo e o dragão da cidade, sem reconstruí-los", () => {
  assert.ok(map3d.includes('import { applyCastleVisualUpgrades, disposeCastleVisualUpgrades } from "./scripts/castle-visual-upgrades.js";'));
  assert.ok(map3d.includes('import { projectDragonVisual, makeDragonFigure, poseDragon } from "./scripts/kingdom-dragon-visual.js";'));
});

test("createCastle aplica os upgrades da cidade com nível e Prestígio do servidor", () => {
  assert.ok(map3d.includes("applyCastleVisualUpgrades(group, level, prestige);"));
});

test("reconstrução de territórios descarta os upgrades antes de limpar o grupo", () => {
  const rebuild = map3d.slice(map3d.indexOf("function rebuildTerritories()"), map3d.indexOf("function rebuildTerritories()") + 600);
  assert.ok(rebuild.includes("disposeCastleVisualUpgrades(child)"));
  assert.ok(rebuild.indexOf("disposeCastleVisualUpgrades(child)") < rebuild.indexOf("clearGroup(territoryRoot)"));
});

test("troca do castelo inicial descarta os upgrades antigos e sincroniza o dragão", () => {
  assert.ok(map3d.includes("disposeCastleVisualUpgrades(homeCastleGroup);"));
  assert.ok(map3d.includes("syncWorldDragon();"));
});

test("dragão é reposicionado sem recriar a malha e removido ao desequipar", () => {
  const start=map3d.indexOf("  function syncWorldDragon()");
  const end=map3d.indexOf("\n  }",start)+4;
  const position=[];let built=0,disposed=0;
  const figures={root:{rotation:{},scale:{multiplyScalar(){}},position:{set(...p){position.push(p);}}}};
  const scope={worldState:{dragon:null,home:{x:2,z:3}},worldDragon:null,
    projectDragonVisual:r=>r,worldHomePosition:s=>s.home,terrainHeight:()=>1,
    THREE:{},quality:"low",makeDragonFigure(){built++;return figures;},terrainRoot:{add(){}},
    poseDragon(){},disposeWorldDragon(){disposed++;scope.worldDragon=null;}};
  const sync=runInNewContext(map3d.slice(start,end)+"\nsyncWorldDragon",scope);
  sync();
  assert.equal(built,0);
  scope.worldState.dragon={key:"emerald",level:2};
  sync();
  scope.worldState.home={x:9,z:8};
  sync();
  assert.deepEqual(position,[[2,11.5,3],[9,11.5,8]]);
  assert.equal(built,1);
  scope.worldState.dragon=null;
  sync();
  assert.equal(disposed,1);
});

test("asas do dragão batem dentro do loop de marcha existente, sem loop próprio", () => {
  assert.ok(map3d.includes("if (worldDragon) poseDragon(worldDragon.figure, now / 1000, true);"));
});

test("troca de dragão equipado reconstrói o castelo inicial", () => {
  assert.ok(visualState.includes('state?.dragon?.dragon_key||""'));
  assert.ok(visualState.includes("number(state?.dragon?.level)"));
});

test("mapa 2D passa o dragão equipado para o estado visual do mapa 3D", () => {
  assert.ok(map2d.includes("dragon: state.dragon || null,"));
});
