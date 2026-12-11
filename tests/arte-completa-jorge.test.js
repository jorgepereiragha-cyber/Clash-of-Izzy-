import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { HERO_TEMPLATES, resolveHeroPortrait } from "../hero-catalog.js";
import { FACTION_CITY_STYLES } from "../scripts/city-faction-styles.js";
import { LEGENDARY_PIECES } from "../scripts/legendary-set.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

// 8 artes novas do pacote completo do Jorge, avaliadas uma a uma:
// 6 retratos de herói (cavaleiro do leão, lanceira de capuz, senhor da
// guerra oriental, viking do norte, rainha egípcia e cavaleiro sombrio),
// 1 folha de equipamentos dourados (recorte das grevas; espada não vira
// martelo e os demais itens duplicam peças que já têm arte) e 1 cidade
// muralhada azul. Sem arte de corvo/lobo: mascotes seguem como estavam.

const NEW_HERO_PORTRAITS = {
  eldoria_gold_43: "/assets/art/heroes/izzy-caldor-lendaurora.webp",
  eldoria_purple_31: "/assets/art/heroes/izzy-sylena-dragonave.webp",
  eldoria_purple_35: "/assets/art/heroes/izzy-eryon-coracaoruna.webp",
  eldoria_blue_15: "/assets/art/heroes/izzy-ivar-ferronevoa.webp",
  sekhmet_crimson_lioness: "/assets/art/heroes/izzy-sekhmet.webp",
  eldoria_purple_30: "/assets/art/heroes/izzy-vardek-solferro.webp",
};

async function assertLightWebp(path, maxKb) {
  const bytes = await readFile(new URL(".." + path, import.meta.url));
  assert.equal(bytes.toString("ascii", 0, 4), "RIFF", path);
  assert.equal(bytes.toString("ascii", 8, 12), "WEBP", path);
  const { size } = await stat(new URL(".." + path, import.meta.url));
  assert.ok(size < maxKb * 1024, `${path} pesado: ${Math.round(size / 1024)} KB`);
}

test("6 retratos novos ligados ao herói certo, sem identidade trocada", async () => {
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

test("cidade azul nos Guardiões dos Portões e grevas douradas no conjunto", async () => {
  const guardians = FACTION_CITY_STYLES.find((style) => style.id === "guardioes_portoes");
  assert.equal(guardians.art, "/assets/art/castle/izzy-cidade-guardioes-portoes.webp");
  await assertLightWebp(guardians.art, 200);
  const byId = Object.fromEntries(LEGENDARY_PIECES.map((piece) => [piece.id, piece]));
  assert.equal(byId.asgardian_greaves.art, "/assets/art/equipment/izzy-grevas-valquiria.webp");
  await assertLightWebp(byId.asgardian_greaves.art, 40);
  // Mjölnir continua sem arte pintada: a folha traz espada, não martelo.
  assert.match(byId.mjolnir_fragment.art, /legendary-forge\.svg/);
});

test("cache v133 ou acima, artes novas no precache opcional, fora do shell essencial", async () => {
  const sw = await read("sw.js");
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 133, "cache v" + version);
  const paths = [
    ...Object.values(NEW_HERO_PORTRAITS),
    "/assets/art/castle/izzy-cidade-guardioes-portoes.webp",
    "/assets/art/equipment/izzy-grevas-valquiria.webp",
  ];
  for (const path of paths) assert.ok(sw.includes(`"${path}"`), "fora do precache: " + path);
  const required = sw.match(/const required = \[([^\]]+)\]/)[1];
  for (const path of paths) assert.ok(!required.includes(path), "arte no shell essencial: " + path);
});
