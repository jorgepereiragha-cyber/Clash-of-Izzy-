import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  TROOP_ART_BRANCHES, TROOP_ART_PATHS, TROOP_ART_STAGES,
  troopArtFor, troopArtForUnit, troopArtStageForTier,
  SPECIALIZED_FORMATIONS, SPECIALIZED_FORMATION_PATHS,
  specializedFormationForUnit,
  MAGE_ART_ELEMENTS, MAGE_ART_PATHS, MAGE_FORMATIONS, mageArtFor,
} from "../scripts/troop-art.js";
import { marchFormationSummary } from "../scripts/march-presentation.js";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const bytes = (path) => readFileSync(new URL("../" + path, import.meta.url));

test("folha: 28 formações leves e únicas, 4 ramos × 7 faixas", () => {
  assert.equal(TROOP_ART_PATHS.length, 28);
  assert.equal(new Set(TROOP_ART_PATHS).size, 28);
  const hashes = new Set();
  for (const path of TROOP_ART_PATHS) {
    const file = path.slice(1);
    const size = statSync(new URL("../" + file, import.meta.url)).size;
    assert.ok(size > 3000 && size < 40000, file + " leve: " + size);
    assert.equal(bytes(file).subarray(0, 4).toString(), "RIFF", file);
    hashes.add(createHash("sha256").update(bytes(file)).digest("hex"));
  }
  assert.equal(hashes.size, 28, "nenhuma arte duplicada");
});

test("mapeamento: faixas cobrem T1–T19 sem buraco; mago com arte própria", () => {
  const covered = TROOP_ART_STAGES.flatMap((stage) =>
    Array.from({ length: stage.toTier - stage.fromTier + 1 },
      (_, i) => stage.fromTier + i));
  assert.deepEqual(covered, Array.from({ length: 19 }, (_, i) => i + 1));
  assert.equal(troopArtStageForTier(1).stage, 1);
  assert.equal(troopArtStageForTier(19).stage, 7);
  assert.equal(troopArtStageForTier(20), null);
  assert.equal(troopArtStageForTier(0), null);
  for (const branch of TROOP_ART_BRANCHES) {
    assert.match(troopArtFor(branch, 19).src, new RegExp(branch + "-faixa7"));
    assert.match(troopArtFor(branch, 19).caption, /faixa T18–T19/);
  }
  assert.equal(troopArtForUnit("militia", 1).branch, "infantaria");
  assert.equal(troopArtForUnit("knight", 16).src,
    "/assets/art/troops/izzy-tropa-cavalaria-faixa6.webp");
  assert.equal(troopArtForUnit("crossbowman", 8).branch, "arquearia");
  assert.equal(troopArtForUnit("trebuchet", 12).branch, "cerco");
  assert.equal(troopArtForUnit("mage", 9).src,
    "/assets/art/troops/izzy-mago-fogo-faixa3.webp");
  assert.equal(troopArtForUnit("inventada", 1), null);
});

test("ligação: evolução, recrutamento e marcha usam a arte; cache fora do essencial", () => {
  const evolution = read("scripts/troop-evolution.js");
  assert.match(evolution, /troopArtForUnit\(view\.unitType, view\.fromTier\)/);
  assert.match(evolution, /coiTroopPaintedPreview/);
  assert.match(evolution, /treino direto produz T1/);
  const summary = marchFormationSummary(JSON.stringify({
    "knight:16": 50, "mage:9": 10, militia: 100,
  }));
  const cavalry = summary.categories.find((c) => c.key === "cavalaria");
  assert.equal(cavalry.art, "/assets/art/troops/izzy-tropa-cavalaria-faixa6.webp");
  assert.equal(summary.categories.find((c) => c.key === "magos").art,
    "/assets/art/troops/izzy-mago-fogo-faixa3.webp");
  assert.match(read("world-map.js"), /march-category-chip/);
  const sw = read("sw.js");
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 162, "cache v" + version);
  for (const path of TROOP_ART_PATHS) assert.ok(sw.includes(path), path);
  const required = sw.match(/const required = \[(.*?)\];/s)[1];
  assert.ok(!required.includes("troops"), "arte fora do shell essencial");
});

test("especializadas: 28 formações leves e únicas, sem título da folha", () => {
  assert.equal(SPECIALIZED_FORMATIONS.length, 28);
  assert.equal(new Set(SPECIALIZED_FORMATION_PATHS).size, 28);
  const hashes = new Set();
  for (const item of SPECIALIZED_FORMATIONS) {
    const file = item.src.slice(1);
    const size = statSync(new URL("../" + file, import.meta.url)).size;
    assert.ok(size > 3000 && size < 40000, file + " leve: " + size);
    hashes.add(createHash("sha256").update(bytes(file)).digest("hex"));
    assert.ok(TROOP_ART_BRANCHES.includes(item.branch), item.slug);
    assert.ok(!/sheet|specialized/i.test(item.label), item.label);
  }
  assert.equal(hashes.size, 28, "nenhuma formação duplicada");
  const all = new Set([...TROOP_ART_PATHS, ...SPECIALIZED_FORMATION_PATHS]);
  assert.equal(all.size, 56, "folhas sem duplicar arte entre si");
});

test("especializadas: tipo jogável tem formação; galeria e cache ligados", () => {
  assert.equal(specializedFormationForUnit("militia").slug, "milicia-fronteira");
  assert.equal(specializedFormationForUnit("knight").slug, "cavaleiros-prata");
  assert.equal(specializedFormationForUnit("trebuchet").slug, "trabuco-eldoria");
  assert.equal(specializedFormationForUnit("mage"), null);
  const evolution = read("scripts/troop-evolution.js");
  assert.match(evolution, /Formações especializadas de Eldoria/);
  assert.match(evolution, /specializedFormationForUnit\(select\.value\)/);
  const sw = read("sw.js");
  assert.ok(Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]) >= 163);
  for (const path of SPECIALIZED_FORMATION_PATHS) assert.ok(sw.includes(path), path);
  const required = sw.match(/const required = \[(.*?)\];/s)[1];
  assert.ok(!required.includes("formacao"), "galeria fora do shell essencial");
});

test("magos: 28 artes leves e únicas, 4 elementos × 7 faixas, sem moldura", () => {
  assert.deepEqual([...MAGE_ART_ELEMENTS], ["fogo", "gelo", "raio", "cura"]);
  assert.equal(MAGE_ART_PATHS.length, 28);
  assert.equal(new Set(MAGE_ART_PATHS).size, 28);
  const hashes = new Set();
  for (const path of MAGE_ART_PATHS) {
    const file = path.slice(1);
    const size = statSync(new URL("../" + file, import.meta.url)).size;
    assert.ok(size > 3000 && size < 40000, file + " leve: " + size);
    assert.equal(bytes(file).subarray(0, 4).toString(), "RIFF", file);
    hashes.add(createHash("sha256").update(bytes(file)).digest("hex"));
  }
  assert.equal(hashes.size, 28, "nenhum mago duplicado");
  const all = new Set([...TROOP_ART_PATHS, ...SPECIALIZED_FORMATION_PATHS, ...MAGE_ART_PATHS]);
  assert.equal(all.size, 84, "três folhas sem duplicar arte entre si");
});

test("magos: elemento e faixa certos; galeria, recrutamento e cache ligados", () => {
  assert.equal(mageArtFor("gelo", 19).src,
    "/assets/art/troops/izzy-mago-gelo-faixa7.webp");
  assert.match(mageArtFor("cura", 1).caption, /Mago de cura.*faixa T1–T3/);
  assert.equal(mageArtFor("sombra", 5), null);
  assert.equal(mageArtFor("fogo", 20), null);
  assert.equal(MAGE_FORMATIONS.length, 28);
  const evolution = read("scripts/troop-evolution.js");
  assert.match(evolution, /Magos de Eldoria/);
  assert.match(evolution, /MAGE_FORMATIONS/);
  assert.match(evolution, /troopArtForUnit\(select\.value, 1\)/);
  const sw = read("sw.js");
  assert.ok(Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]) >= 167);
  for (const path of MAGE_ART_PATHS) assert.ok(sw.includes(path), path);
  const required = sw.match(/const required = \[(.*?)\];/s)[1];
  assert.ok(!required.includes("mago"), "magos fora do shell essencial");
});
