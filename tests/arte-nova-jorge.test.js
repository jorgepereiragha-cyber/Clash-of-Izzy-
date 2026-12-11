import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { HERO_TEMPLATES, resolveHeroPortrait } from "../hero-catalog.js";
import { LEGENDARY_PIECES } from "../scripts/legendary-set.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

// 5 artes novas do pacote do Jorge, avaliadas uma a uma: corvo negro
// dourado, lobo negro de olhos âmbar, peitoral lendário com gema solar,
// heroína de cabelos prateados e capa azul, cavaleiro de capa vermelha.
// Todas entraram; nenhuma de reserva desta vez.

const NEW_HERO_PORTRAITS = {
  eldoria_gold_44: "/assets/art/heroes/izzy-lysandra-coronalume.webp",
  eldoria_purple_32: "/assets/art/heroes/izzy-draven-corsal.webp",
};
const PET_ART = {
  pet_raven: "/assets/art/pets/izzy-corvo-odin.webp",
  pet_wolf: "/assets/art/pets/izzy-lobo-fenrir.webp",
};

async function assertLightWebp(path, maxKb) {
  const bytes = await readFile(new URL(".." + path, import.meta.url));
  assert.equal(bytes.toString("ascii", 0, 4), "RIFF", path);
  assert.equal(bytes.toString("ascii", 8, 12), "WEBP", path);
  const { size } = await stat(new URL(".." + path, import.meta.url));
  assert.ok(size < maxKb * 1024, `${path} pesado: ${Math.round(size / 1024)} KB`);
}

test("2 retratos novos ligados ao herói certo, sem identidade trocada", async () => {
  for (const [key, path] of Object.entries(NEW_HERO_PORTRAITS)) {
    const hero = HERO_TEMPLATES[key];
    assert.ok(hero, key);
    assert.equal(resolveHeroPortrait(hero).webp, path, key);
    assert.equal(resolveHeroPortrait(hero).status, "pintado", key);
    await assertLightWebp(path, 170);
  }
  const ui = await read("equipment-system.js");
  for (const [key, path] of Object.entries(NEW_HERO_PORTRAITS)) {
    const filename = path.split("/").pop().replace(".webp", "");
    assert.ok(ui.includes(`${key}:"${filename}"`), `card sem mapa para ${key}`);
  }
});

test("Corvo de Odin e Lobo Fenrir com arte pintada full-bleed e fallback", async () => {
  const html = await read("kingdom.html");
  for (const [id, path] of Object.entries(PET_ART)) {
    assert.ok(html.includes(`${id}:"${path}"`), id);
    await assertLightWebp(path, 140);
  }
  assert.match(html, /PET_PAINTED_ART/);
  assert.match(html, /pet-painted-art/);
  assert.match(html, /object-fit:cover/);
  // Fallback vetorial/emoji escapado continua para quem não tem pintura.
  assert.ok(html.includes("Object.hasOwn(PET_PORTRAITS,p.id)"));
  assert.ok(html.includes('esc(p.icon||"🐾")'));
  assert.ok(!/https?:\/\//.test(html.slice(html.indexOf("const PET_PAINTED_ART"), html.indexOf("function renderPets(){"))));
});

test("peitoral lendário na Égide de Asgard e WebP renderiza como imagem", async () => {
  const byId = Object.fromEntries(LEGENDARY_PIECES.map((piece) => [piece.id, piece]));
  assert.equal(byId.aegis_asgard.art, "/assets/art/equipment/izzy-egide-asgard.webp");
  await assertLightWebp(byId.aegis_asgard.art, 80);
  const ui = await read("scripts/legendary-set.js");
  assert.match(ui, /piece\.art\.endsWith\("\.webp"\)/);
  assert.match(ui, /document\.createElement\("img"\)/);
  // Mjölnir continua sem arte pintada: nenhum martelo no pacote.
  assert.match(byId.mjolnir_fragment.art, /legendary-forge\.svg/);
});

test("cache v134 ou acima, artes novas no precache opcional, fora do shell essencial", async () => {
  const sw = await read("sw.js");
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 134, "cache v" + version);
  const paths = [
    ...Object.values(NEW_HERO_PORTRAITS),
    ...Object.values(PET_ART),
    "/assets/art/equipment/izzy-egide-asgard.webp",
  ];
  for (const path of paths) assert.ok(sw.includes(`"${path}"`), "fora do precache: " + path);
  const required = sw.match(/const required = \[([^\]]+)\]/)[1];
  for (const path of paths) assert.ok(!required.includes(path), "arte no shell essencial: " + path);
});
