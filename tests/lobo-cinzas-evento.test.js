// Lobo das Cinzas: arte pintada própria no monstro/Ancião e evento em
// preparação no Centro de Benefícios, sem poder/recompensa inventados.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { ASH_WOLF_ART, monsterPresentation } from "../scripts/monster-dragon-visual.js";
import { BENEFIT_BANNERS, WORLD_BOSSES, ashWolfCycleCountdown } from "../scripts/qualidade-final.js";
import { monsterEntry } from "../monster-catalog.js";

const read = (p) => readFile(new URL("../" + p, import.meta.url), "utf8");

test("4 artes leves existentes, identidade certa base x Ancião", async () => {
  for (const path of Object.values(ASH_WOLF_ART)) {
    const bytes = await readFile(new URL(".." + path, import.meta.url));
    assert.ok(bytes.length > 10000 && bytes.length < 200000, path + " leve");
  }
  const base = monsterPresentation({ monster_key: "ash_wolf", name: "Lobo das Cinzas", level: 1, hp: 120, max_hp: 240, x: -12, z: 24, catalog: monsterEntry("ash_wolf", 1) });
  assert.equal(base.art, ASH_WOLF_ART.base);
  assert.equal(base.hpPercentLabel, "50,0%");
  assert.equal(base.coordsLabel, "X -12 · Z 24");
  const elder = monsterPresentation({ monster_key: "ash_wolf", name: "Lobo Ancião das Cinzas", level: 20, hp: 15000, max_hp: 30000, x: -30, z: -20, catalog: monsterEntry("ash_wolf", 20) });
  assert.equal(elder.art, ASH_WOLF_ART.elder);
  assert.equal(elder.seal, "Ancião");
  assert.equal(elder.coordsLabel, "X -30 · Z -20");
  assert.match(elder.rewardNote, /aguardando homologação/);
  // Outra fera não recebe a arte do Lobo das Cinzas: recebe a própria.
  const boar = monsterPresentation({ monster_key: "iron_boar", level: 3, hp: 720, max_hp: 720, x: 22, z: -8, catalog: monsterEntry("iron_boar", 3) });
  assert.notEqual(boar.art, ASH_WOLF_ART.base);
  assert.match(boar.art, /izzy-monstro-javali-ferro\.webp/);
});

test("evento em preparação: banner, chefe, contagem proposta e recompensa rotulada", () => {
  const banner = BENEFIT_BANNERS.find((b) => b.id === "lobo-cinzas");
  assert.ok(banner);
  assert.equal(banner.art, ASH_WOLF_ART.event);
  assert.equal(banner.seal, "Em preparação");
  assert.match(banner.line, /X -30 · Z -20/);
  assert.match(banner.line, /sem saque ativo/);
  const boss = WORLD_BOSSES.find((b) => b.id === "lobo-cinzas");
  assert.ok(boss);
  assert.equal(boss.art, ASH_WOLF_ART.landscape);
  assert.equal(boss.status, "preview");
  assert.match(boss.rewards, /25 Diamantes/);
  assert.match(boss.rewards, /ainda não creditado/i);
  // Quinta 12:00 BRT: janela proposta começa sexta 18:00 (30h).
  const thu = ashWolfCycleCountdown(new Date("2026-12-10T15:00:00Z"));
  assert.equal(thu.active, false);
  assert.equal(thu.seconds, 30 * 3600);
  // Sábado: janela proposta ativa.
  assert.equal(ashWolfCycleCountdown(new Date("2026-12-12T15:00:00Z")).active, true);
});

test("ligação e cache v152+, artes no precache opcional", async () => {
  const [visual, qualidade, sw] = await Promise.all([
    read("scripts/monster-dragon-visual.js"), read("scripts/qualidade-final.js"), read("sw.js")]);
  assert.match(visual, /ASH_WOLF_ART/);
  assert.match(qualidade, /ash-wolf-cycle/);
  assert.match(qualidade, /aguardando servidor/);
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 152, "cache v152 ou acima: " + version);
  for (const path of Object.values(ASH_WOLF_ART)) assert.ok(sw.includes(path), path + " no precache");
});
