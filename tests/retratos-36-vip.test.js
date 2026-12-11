import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { HERO_TEMPLATES } from "../hero-catalog.js";
import { VIP_HERO_ART } from "../scripts/vip-showcase.js";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");

// 36 retratos pintados do Jorge: artes mais fortes nos dourados/VIP,
// nenhum invocável sem retrato, sem arte reutilizada entre heróis.
const VIP_FIRST = {
  eldoria_gold_40: "/assets/art/heroes/izzy-iskaria-alvorada.webp",
  eldoria_gold_42: "/assets/art/heroes/izzy-maeritha-fenixmar.webp",
  eldoria_gold_46: "/assets/art/heroes/izzy-orarya-tronoalto.webp",
  amun_ra_solar: "/assets/art/heroes/izzy-amon-ra.webp",
  eldoria_purple_28: "/assets/art/heroes/izzy-eldrin-setearcos.webp",
  eldoria_purple_36: "/assets/art/heroes/izzy-thalia-neromanto.webp",
};

test("inventário final: 65/65 invocáveis e 77/77 com retrato pintado único", async () => {
  const all = Object.entries(HERO_TEMPLATES);
  const summonable = all.filter(([, h]) => h.status !== "design");
  assert.equal(summonable.filter(([, h]) => h.art || h.portrait_webp).length, 65);
  const paths = all.map(([, h]) => h.art || h.portrait_webp);
  assert.equal(new Set(paths).size, 77, "nenhuma arte reutilizada");
  for (const path of paths) {
    const bytes = await readFile(new URL(".." + path, import.meta.url));
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP", path);
    assert.ok(bytes.length < 230_000, path + " leve: " + bytes.length);
  }
});

test("artes mais fortes nos dourados/VIP da vitrine somente leitura", async () => {
  for (const [key, path] of Object.entries(VIP_FIRST)) {
    assert.equal(HERO_TEMPLATES[key].portrait_webp, path, key);
    assert.equal(VIP_HERO_ART[key], path, key + " na vitrine VIP");
  }
  const showcase = await read("scripts/vip-showcase.js");
  assert.doesNotMatch(showcase, /comprar|checkout/i);
});

test("mapa estrito da tela e precache opcional com cache v147+", async () => {
  const ui = await read("equipment-system.js");
  const sw = await read("sw.js");
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 147, "cache v" + version);
  for (const [key, hero] of Object.entries(HERO_TEMPLATES)) {
    if (hero.status === "design" || !hero.portrait_webp) continue;
    const file = hero.portrait_webp.split("/").pop().replace(".webp", "");
    assert.ok(ui.includes(key + ':"' + file + '"') || file === key, key);
    assert.ok(sw.includes('"' + hero.portrait_webp + '"'), "precache opcional: " + key);
  }
});
