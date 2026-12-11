import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  KINGDOM_EVENTS_ALLIANCE_RULE,
  KINGDOM_EVENTS_PARTICIPATION_RULES,
  KINGDOM_EVENTS_RULES_NOTE,
} from "../scripts/kingdom-events-rules.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("eventos do reino: estar em aliança como regra proposta", () => {
  assert.match(KINGDOM_EVENTS_ALLIANCE_RULE, /eventos do reino é preciso estar em uma aliança/);
  assert.match(KINGDOM_EVENTS_ALLIANCE_RULE, /regra proposta, aguardando homologação/);
  assert.equal(KINGDOM_EVENTS_PARTICIPATION_RULES[0], KINGDOM_EVENTS_ALLIANCE_RULE);
});

test("eventos do reino: escopo claro sem inventar mecânica", () => {
  const all = KINGDOM_EVENTS_PARTICIPATION_RULES.join(" ");
  assert.match(all, /eventos mundiais e chefes do reino/);
  assert.match(all, /Anjo da Morte/);
  assert.match(all, /entrar em uma ou fundar a sua/);
  assert.match(all, /Recompensa diária e benefícios pessoais não são eventos do reino/);
  assert.match(KINGDOM_EVENTS_RULES_NOTE, /servidor ainda não bloqueia quem participa sem aliança/);
});

test("eventos do reino: regra em eventos, Centro de Benefícios e aliança, cache renumerado", async () => {
  const events = await read("events.html");
  assert.match(events, /Centro de Benefícios/);
  assert.match(events, /eventos do reino é preciso estar em uma aliança/);
  assert.match(events, /Eventos do reino · regra de participação/);
  assert.match(events, /aguardando homologação no servidor/);
  assert.match(events, /ainda não bloqueia quem participa sem aliança/);
  const alliance = await read("alliance.html");
  assert.match(alliance, /Eventos do reino · regra de participação/);
  assert.match(alliance, /eventos do reino é preciso estar em uma aliança/);
  const sw = await read("sw.js");
  assert.match(sw, /kingdom-events-rules\.js/);
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 177, "cache renumerado: v" + version);
  const required = sw.match(/const required = \[(.*?)\];/s)[1];
  assert.doesNotMatch(required, /kingdom-events-rules/);
});
