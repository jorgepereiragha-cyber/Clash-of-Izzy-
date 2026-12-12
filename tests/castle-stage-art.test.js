import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { CASTLE_ART, CASTLE_VISUAL_STAGES } from "../castle-catalog.js";
import { castleStageFor } from "../scripts/castle-stage-art.js";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const read = rel => readFile(join(ROOT, rel), "utf8");

test("estágio do castelo: maior estágio entre nível e Prestígio, sem regressão", () => {
  assert.equal(castleStageFor(1, 0).stage, "Pedra simples");
  assert.equal(castleStageFor(10, 0).stage, "Pedra trabalhada");
  assert.equal(castleStageFor(20, 0).stage, "Torres douradas");
  assert.equal(castleStageFor(30, 0).stage, "Dourado máximo");
  assert.equal(castleStageFor(30, 1).art, CASTLE_ART.stageMax, "virar P1 não regride o castelo 30");
  assert.equal(castleStageFor(30, 4).art, CASTLE_ART.stageMax);
  assert.equal(castleStageFor(30, 5).art, CASTLE_ART.stageMax);
  assert.equal(castleStageFor(1, 5).art, CASTLE_ART.stageP5, "Prestígio maior que o nível manda");
  assert.equal(castleStageFor(30, 7).art, CASTLE_ART.stageMax);
  for (const stage of CASTLE_VISUAL_STAGES) {
    assert.ok(existsSync(join(ROOT, stage.art)), "arte do estágio existe: " + stage.art);
  }
});

test("tela do reino liga a arte de estágio com fallback e nome oficial", async () => {
  const [kingdom, script, sw] = await Promise.all([
    read("kingdom.html"), read("scripts/castle-stage-art.js"), read("sw.js")
  ]);
  assert.ok(kingdom.includes('id="castleStageArt"'), "painel do castelo tem o contêiner da arte");
  assert.ok(kingdom.includes('src="/scripts/castle-stage-art.js"'), "tela carrega o módulo da arte");
  assert.ok(script.includes('from "../castle-catalog.js"'), "módulo importa o catálogo oficial");
  assert.ok(script.includes("visualStageForPrestige") && script.includes("visualStageForCastleLevel"));
  assert.ok(script.includes("coi:kingdom-render"), "troca automática a cada render do reino");
  assert.ok(script.includes("CASTLE_ART.stageMax"), "fallback para a arte máxima oficial");
  assert.ok(script.includes("figure.hidden = true"), "sem arte, a cidade 3D continua");
  assert.ok(script.includes("Clash of Izzy Oficial"), "alt somente com o nome oficial");
  assert.ok(!/GOAT ?23/i.test(script), "sem marca antiga no módulo");
  for (const art of [CASTLE_ART.stageP1, CASTLE_ART.stageP3, CASTLE_ART.stageP5, CASTLE_ART.stageMax]) {
    assert.ok(sw.includes('"' + art + '"'), "arte no cache do shell: " + art);
  }
  assert.ok(sw.includes('"/scripts/castle-stage-art.js"') && sw.includes('"/castle-catalog.js"'));
  assert.ok(Number(sw.match(/clash-of-izzy-shell-v(\d+)/)?.[1]) > 120, "cache renumerado acima de v120");
  assert.ok(Number(sw.match(/clash-of-izzy-shell-v(\d+)/)?.[1]) > 116, "cache renumerado acima de v116");
});
