import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { HERO_TEMPLATES } from "../hero-catalog.js";
import { MONSTER_BOSS_ART, monsterPresentation } from "../scripts/monster-dragon-visual.js";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");

// Pacote completo do Jorge: 8 retratos pintados de verdade (sem marca/texto),
// skins VIP idênticas às já aplicadas (não duplicadas) e vídeo do guerreiro.
const NEW_PORTRAITS = {
  capitao_espada: "/assets/art/heroes/izzy-rovan-brasaferro.webp",
  cavaleiro_dragao: "/assets/art/heroes/izzy-veyron-escamaforte.webp",
  eldoria_blue_17: "/assets/art/heroes/izzy-corvin-lumealto.webp",
  eldoria_purple_29: "/assets/art/heroes/izzy-aelira-valnox.webp",
  eldoria_purple_33: "/assets/art/heroes/izzy-miren-aureliar.webp",
  eldoria_purple_34: "/assets/art/heroes/izzy-keldra-pratoceu.webp",
};

test("6 heróis sem retrato ganham arte pintada com identidade certa", async () => {
  for (const [key, path] of Object.entries(NEW_PORTRAITS)) {
    assert.equal(HERO_TEMPLATES[key].portrait_webp, path, key);
    const bytes = await readFile(new URL(".." + path, import.meta.url));
    assert.equal(bytes.toString("ascii", 0, 4), "RIFF", key);
    assert.ok(bytes.length < 200_000, key + " leve: " + bytes.length);
  }
  const ui = await read("equipment-system.js");
  for (const [key, path] of Object.entries(NEW_PORTRAITS)) {
    assert.ok(ui.includes(key + ':"' + path.split("/").pop().replace(".webp", "") + '"'), key);
  }
});

test("feras pintadas viram retrato de Ancião/Chefe, comum usa arte da faixa rotulada", async () => {
  for (const path of Object.values(MONSTER_BOSS_ART)) {
    const bytes = await readFile(new URL(".." + path, import.meta.url));
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP", path);
  }
  const apex = monsterPresentation({ level: 36, hp: 50, max_hp: 100, x: 1, z: 2, catalog: { stage: "anciao" } });
  assert.equal(apex.art, MONSTER_BOSS_ART.apex);
  assert.equal(apex.artNote, "Retrato pintado do chefe");
  const elder = monsterPresentation({ level: 22, hp: 50, max_hp: 100, x: 1, z: 2, catalog: { stage: "anciao" } });
  assert.equal(elder.art, MONSTER_BOSS_ART.elder);
  // Comum ganhou retrato pintado por faixa de nível (pacote do Jorge),
  // rotulado pela faixa — nunca como retrato próprio do tipo.
  const common = monsterPresentation({ level: 3, hp: 50, max_hp: 100, x: 1, z: 2, catalog: {} });
  assert.equal(common.art, "/assets/art/monsters/izzy-monstro-goblin-saqueador.webp");
  assert.equal(common.artNote, "Retrato pintado da faixa Nv. 1–5 · Goblin Saqueador");
  // Fora de qualquer faixa, segue honesto: sem arte inventada.
  const semFaixa = monsterPresentation({ level: 0, hp: 50, max_hp: 100, x: 1, z: 2, catalog: {} });
  assert.equal(semFaixa.art, null);
  assert.equal(semFaixa.artNote, "Retrato em produção");
  const preview = await read("scripts/world-monster-preview.js");
  assert.match(preview, /monster-boss-art/);
});

test("vídeo do Rovan leve, fora do precache, poster é o retrato pintado", async () => {
  const info = await stat(new URL("../assets/art/heroes/izzy-rovan-brasaferro-animado.mp4", import.meta.url));
  assert.ok(info.size < 500_000, "vídeo leve: " + info.size);
  assert.equal(HERO_TEMPLATES.capitao_espada.portrait_video, "/assets/art/heroes/izzy-rovan-brasaferro-animado.mp4");
  const ui = await read("equipment-system.js");
  assert.match(ui, /hero-animated-art/);
  assert.match(ui, /video\.poster=webp/);
  const sw = await read("sw.js");
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 146, "cache v" + version);
  assert.ok(!sw.includes("izzy-rovan-brasaferro-animado.mp4"), "vídeo sob demanda, sem pesar instalação");
  for (const path of [...Object.values(NEW_PORTRAITS), ...Object.values(MONSTER_BOSS_ART)]) {
    assert.ok(sw.includes('"' + path + '"'), "fora do precache: " + path);
  }
});
