import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { HERO_TEMPLATES, resolveHeroPortrait } from "../hero-catalog.js";
import { FACTION_CITY_STYLES, CASTLE_SKIN_PREVIEWS } from "../scripts/city-faction-styles.js";
import { LEGENDARY_PIECES } from "../scripts/legendary-set.js";
import { EVENT_CATALOG } from "../event-catalog.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

// Artes originais enviadas pelo Jorge (pacote de 16 JPGs), avaliadas uma a
// uma: entraram 10 (4 retratos, capital, castelo alado, dragão, fera e 2
// folhas de ícones recortadas); ficaram fora 6 (5 variantes duplicadas do
// mesmo personagem/cena e 1 infográfico com texto em inglês embutido).
// Sem arte de corvo/lobo no pacote: mascotes seguem como estavam.

const NEW_HERO_PORTRAITS = {
  eldoria_gold_37: "/assets/art/heroes/izzy-aurelion-auriforte.webp",
  eldoria_gold_38: "/assets/art/heroes/izzy-zerya-coroasolar.webp",
  joana_darc: "/assets/art/heroes/izzy-serah-valen.webp",
  eldoria_blue_19: "/assets/art/heroes/izzy-beren-escamaluz.webp",
};

async function assertLightWebp(path, maxKb) {
  const bytes = await readFile(new URL(".." + path, import.meta.url));
  assert.equal(bytes.toString("ascii", 0, 4), "RIFF", path);
  assert.equal(bytes.toString("ascii", 8, 12), "WEBP", path);
  const { size } = await stat(new URL(".." + path, import.meta.url));
  assert.ok(size < maxKb * 1024, `${path} pesado: ${Math.round(size / 1024)} KB`);
}

test("4 retratos novos ligados ao herói certo, sem identidade trocada", async () => {
  for (const [key, path] of Object.entries(NEW_HERO_PORTRAITS)) {
    const hero = HERO_TEMPLATES[key];
    assert.ok(hero, key);
    assert.equal(resolveHeroPortrait(hero).webp, path, key);
    assert.equal(resolveHeroPortrait(hero).status, "pintado", key);
    await assertLightWebp(path, 160);
  }
  // O contrato estrito dos cards conhece os 4 arquivos novos.
  const ui = await read("equipment-system.js");
  for (const [key, path] of Object.entries(NEW_HERO_PORTRAITS)) {
    const filename = path.split("/").pop().replace(".webp", "");
    assert.ok(ui.includes(`${key}:"${filename}"`), `card sem mapa para ${key}`);
  }
});

test("capital do reino e castelo soberano alebrije nas telas de cidade/skins", async () => {
  const capital = FACTION_CITY_STYLES.find((style) => style.id === "leao_dourado");
  assert.equal(capital.art, "/assets/art/castle/izzy-capital-do-reino.webp");
  // A skin do Soberano trocou para o castelo alebrije pintado (mesma arte em
  // skin-catalog.js, vip-showcase.js e castelos-vip-pintados.test.js); o
  // castelo alado segue no precache (teste de cache abaixo) e leve.
  const sovereign = CASTLE_SKIN_PREVIEWS.find((skin) => skin.id === "castle_skin_sovereign");
  assert.equal(sovereign.art, "/assets/art/castle/izzy-castelo-soberano-alebrije.webp");
  await assertLightWebp(capital.art, 200);
  await assertLightWebp(sovereign.art, 200);
  await assertLightWebp("/assets/art/castle/izzy-castelo-alado-soberano.webp", 200);
});

test("ícones pintados recortados nas peças certas do conjunto lendário", async () => {
  const byId = Object.fromEntries(LEGENDARY_PIECES.map((piece) => [piece.id, piece]));
  assert.equal(byId.coroa_izzy.art, "/assets/art/equipment/izzy-coroa-real.webp");
  assert.equal(byId.aegis_asgard.art, "/assets/art/equipment/izzy-egide-asgard.webp");
  assert.equal(byId.valkyrie_charm.art, "/assets/art/equipment/izzy-talisma-valquirias.webp");
  assert.equal(byId.escudo_guardiao.art, "/assets/art/equipment/izzy-escudo-guardiao.webp");
  // Grevas ganharam arte pintada na folha do pacote completo; Mjölnir
  // segue com símbolo próprio (espada não é martelo).
  assert.equal(byId.asgardian_greaves.art, "/assets/art/equipment/izzy-grevas-valquiria.webp");
  assert.match(byId.mjolnir_fragment.art, /legendary-forge\.svg/);
  for (const id of ["coroa_izzy", "valkyrie_charm", "escudo_guardiao"]) {
    await assertLightWebp(byId[id].art, 40);
  }
  // Égide ganhou peitoral pintado completo no pacote novo (512px).
  await assertLightWebp(byId.aegis_asgard.art, 80);
});

test("fera na Caçada Selvagem e dragão das sombras no painel de dragões", async () => {
  const hunt = EVENT_CATALOG.find((event) => event.key === "wild_hunt");
  assert.equal(hunt.image, "/assets/art/events/izzy-fera-cacada-selvagem.webp");
  assert.equal(hunt.fallbackImage, "/assets/art/events/wild-hunt.svg");
  assert.match(hunt.imageAlt, /Fera leonina/);
  await assertLightWebp(hunt.image, 160);
  const kingdom = await read("kingdom.html");
  assert.ok(kingdom.includes("/assets/art/dragons/izzy-dragao-sombras-cena.webp"));
  await assertLightWebp("/assets/art/dragons/izzy-dragao-sombras-cena.webp", 160);
});

test("cache v132 ou acima, artes novas no precache opcional, fora do shell essencial", async () => {
  const sw = await read("sw.js");
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 132, "cache v" + version);
  const paths = [
    ...Object.values(NEW_HERO_PORTRAITS),
    "/assets/art/castle/izzy-capital-do-reino.webp",
    "/assets/art/castle/izzy-castelo-alado-soberano.webp",
    "/assets/art/dragons/izzy-dragao-sombras-cena.webp",
    "/assets/art/events/izzy-fera-cacada-selvagem.webp",
    "/assets/art/equipment/izzy-coroa-real.webp",
    "/assets/art/equipment/izzy-egide-asgard.webp",
    "/assets/art/equipment/izzy-talisma-valquirias.webp",
    "/assets/art/equipment/izzy-escudo-guardiao.webp",
  ];
  for (const path of paths) assert.ok(sw.includes(`"${path}"`), "fora do precache: " + path);
  const required = sw.match(/const required = \[([^\]]+)\]/)[1];
  for (const path of paths) assert.ok(!required.includes(path), "arte no shell essencial: " + path);
});
