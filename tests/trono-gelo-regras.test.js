import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  ICE_THRONE_CENTER,
  ICE_THRONE_MIN_ALLIANCE_MEMBERS,
  ICE_THRONE_PARTICIPATION_RULES,
} from "../scripts/ice-throne-center.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("trono de gelo: mínimo de 20 membros como regra proposta", () => {
  assert.equal(ICE_THRONE_MIN_ALLIANCE_MEMBERS, 20);
  assert.equal(ICE_THRONE_CENTER.minimumAllianceMembers, 20);
  assert.match(ICE_THRONE_CENTER.participationRule, /no mínimo 20 membros/);
  assert.match(ICE_THRONE_CENTER.participationRule, /aguardando homologação/);
  assert.match(ICE_THRONE_PARTICIPATION_RULES[0], /Somente alianças com no mínimo 20 membros/);
});

test("trono de gelo: regras existentes da Guerra do Trono sem inventar mecânica", () => {
  const all = ICE_THRONE_PARTICIPATION_RULES.join(" ");
  assert.match(all, /Castelo nível 10/);
  assert.match(all, /200 a 10\.000 tropas/);
  assert.match(all, /Escudo inicial de 35 dias/);
  assert.match(all, /preparação de 24 horas/);
  assert.match(all, /disputa de 8 horas/);
  assert.match(all, /ciclo de 7 dias/);
  assert.match(all, /150 minutos de ocupação contínua/);
});

test("trono de gelo: aliança ativa, declaração da liderança e posse até a próxima guerra", () => {
  const all = ICE_THRONE_PARTICIPATION_RULES.join(" ");
  assert.match(all, /aliança precisa estar ativa no reino/);
  assert.match(all, /liderança da aliança declara a participação antes da janela/);
  assert.match(all, /vencedora mantém o Trono de Gelo até a próxima guerra/);
  for (const rule of ICE_THRONE_PARTICIPATION_RULES.slice(5)) {
    assert.match(rule, /regra proposta, aguardando homologação/);
  }
});

test("trono de gelo: regras no card do mapa e na tela da aliança, cache renumerado", async () => {
  const worldMap = await read("world-map.js");
  assert.match(worldMap, /Regras de participação/);
  assert.match(worldMap, /minimumAllianceMembers/);
  assert.match(worldMap, /participationRules\.join/);
  const alliance = await read("alliance.html");
  assert.match(alliance, /Trono de Gelo · regras de participação/);
  assert.match(alliance, /no mínimo 20 membros/);
  assert.match(alliance, /ativa no reino/);
  assert.match(alliance, /liderança da aliança declara a participação antes da janela/);
  assert.match(alliance, /mantém o Trono de Gelo até a próxima guerra/);
  assert.match(alliance, /ainda não são impostos na disputa/);
  const sw = await read("sw.js");
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 176, "cache renumerado: v" + version);
});
