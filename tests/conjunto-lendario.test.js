import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  SET_CAPS,
  LEGENDARY_PIECES,
  SET_AMULET,
  APPLIED_SET_BONUS,
  REINFORCEMENT_STAGES,
  DESIGNED_MILESTONES,
  SET_TRAITS,
  percentStats,
  formatPercent,
  bonusLines,
} from "../scripts/legendary-set.js";
import { reinforcementSetBonus } from "../equipment-enhancement.js";
import { EQUIPMENT_CATALOG } from "../equipment-catalog.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("6 peças numeradas espelham o catálogo canônico, 6ª em produção sem poder", async () => {
  // Catálogo canônico vive em equipment-catalog.js (fonte única servidor +
  // vitrine); o worker importa de lá, sem cópia inline para divergir.
  const worker = await read("worker.js");
  assert.match(worker, /import \{ EQUIPMENT_CATALOG,[^}]*\} from "\.\/equipment-catalog\.js";/);
  const catalog = EQUIPMENT_CATALOG;
  assert.deepEqual(LEGENDARY_PIECES.map((piece) => piece.order), [1, 2, 3, 4, 5, 6]);
  for (const piece of LEGENDARY_PIECES.slice(0, 5)) {
    assert.equal(piece.status, "servidor", piece.id);
    assert.equal(catalog[piece.id].rarity, "lendario", piece.id);
    assert.equal(catalog[piece.id].name, piece.name, piece.id);
    assert.deepEqual({ ...piece.base }, catalog[piece.id].base, piece.id);
  }
  const shield = LEGENDARY_PIECES[5];
  assert.equal(shield.status, "producao");
  assert.deepEqual({ ...shield.base }, {});
  assert.ok(!catalog[shield.id], "escudo ainda não existe no servidor");
  assert.equal(SET_AMULET.id, "valkyrie_charm");
});

test("bônus % com a régua do servidor e dentro dos tetos reais", () => {
  assert.deepEqual(percentStats(LEGENDARY_PIECES[3].base), { attack: 3.2, defense: 0.5, critical: 0.8 });
  assert.equal(formatPercent(3.2), "+3,20%");
  assert.deepEqual(bonusLines(APPLIED_SET_BONUS).map((line) => line.text), ["+1,00%", "+1,00%", "+0,50%"]);
  const designedTotals = {};
  for (const { bonus } of DESIGNED_MILESTONES) {
    for (const [key, value] of Object.entries(bonus)) {
      designedTotals[key] = (designedTotals[key] || 0) + value;
      assert.ok(value <= SET_CAPS[key], key);
    }
  }
  for (const [key, value] of Object.entries(designedTotals)) assert.ok(value <= SET_CAPS[key], key);
  assert.deepEqual(DESIGNED_MILESTONES.map((milestone) => milestone.pieces), [2, 4, 6]);
});

test("bônus aplicado e estágios de reforço são os reais do servidor", async () => {
  const worker = await read("worker.js");
  assert.match(worker, /legendarySetBonus=legendarySetActive\?\{attackPercent:1,defensePercent:1,healthPercent:0\.5\}/);
  assert.deepEqual({ ...APPLIED_SET_BONUS }, { attack: 1, defense: 1, health: 0.5 });
  // Cada estágio da vitrine é o incremento real de reinforcementSetBonus.
  let previous = { attack: 0, defense: 0, health: 0 };
  for (const { stage, bonus } of REINFORCEMENT_STAGES) {
    const real = reinforcementSetBonus([stage, stage, stage, stage, stage]);
    assert.equal(real.stage, stage);
    const totals = { attack: real.attackPercent, defense: real.defensePercent, health: real.healthPercent };
    for (const key of ["attack", "defense", "health"]) {
      assert.equal((bonus[key] || 0), totals[key] - previous[key], "estágio " + stage + " " + key);
    }
    previous = totals;
  }
  assert.deepEqual(previous, { attack: 10, defense: 11, health: 8 });
});

test("arte própria existente, traços rotulados e nenhum nome alheio", async () => {
  const [forge, icons, script] = await Promise.all([
    read("assets/art/eldoria/legendary-forge.svg"),
    read("assets/art/items/icons.svg"),
    read("scripts/legendary-set.js"),
  ]);
  for (const piece of LEGENDARY_PIECES.slice(0, 5)) {
    assert.match(forge, new RegExp('id="' + piece.id + '"'), piece.id);
  }
  assert.match(icons, /id="shield"/);
  assert.equal(SET_TRAITS.length, 3);
  assert.deepEqual(SET_TRAITS.map((trait) => trait.status), ["servidor", "servidor", "producao"]);
  for (const alien of ["BosMod", "Clash of Kings", "Revival", "Lord's Ascendance", "Warden's Bulwark"]) {
    assert.ok(!script.includes(alien), alien);
  }
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(script), "sem emoji");
});

test("vitrine ligada na forja com nome oficial, sem cobrança e cache v131+", async () => {
  const [ui, sw, script, css] = await Promise.all([
    read("equipment-ui.html"), read("sw.js"), read("scripts/legendary-set.js"), read("styles/legendary-set.css"),
  ]);
  assert.match(ui, /<title>Clash of Izzy Oficial<\/title>/);
  assert.match(ui, /id="legendary-set"/);
  assert.match(ui, /\/scripts\/legendary-set\.js/);
  assert.match(ui, /\/styles\/legendary-set\.css/);
  assert.match(script, /Conjunto Lendário de Eldoria/);
  assert.match(script, /Clash of Izzy Oficial/);
  assert.match(script, /Em produção · sem poder aplicado/);
  assert.match(script, /Marcos desenhados, aguardando o servidor/);
  assert.ok(!/comprar|checkout|pix|vip/i.test(script), "sem cobrança/VIP");
  assert.match(css, /\.legendary-piece/);
  const cache = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)?.[1]);
  assert.ok(cache >= 131, "cache v" + cache);
  for (const asset of ["/styles/legendary-set.css", "/scripts/legendary-set.js"]) {
    assert.ok(sw.includes('"' + asset + '"'), asset);
  }
});
