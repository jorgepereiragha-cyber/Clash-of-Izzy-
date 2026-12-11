import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { SKIN_BONUS_CAPS } from "../skin-catalog.js";
import { VIP_CASTLE_SKINS, VIP_CELESTIAL_PALADIN, VIP_WING_COLLECTION, vipShopView } from "../vip-shop-catalog.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("Paladino Celestial: 7 castelos P1–P7 SVIP e 7 asas, sem duplicar castelos VIP", () => {
  assert.equal(VIP_CELESTIAL_PALADIN.length, 14);
  assert.equal(VIP_CELESTIAL_PALADIN.filter((i) => i.category === "Castelo Celestial").length, 7);
  assert.equal(VIP_CELESTIAL_PALADIN.filter((i) => i.category === "Asas Celestiais").length, 7);
  const existing = new Set(VIP_CASTLE_SKINS.map((i) => i.id));
  for (const item of VIP_CELESTIAL_PALADIN) assert.ok(!existing.has(item.id), item.id);
  assert.equal(VIP_CASTLE_SKINS.length, 10, "castelos pintados anteriores preservados");
  const castles = VIP_CELESTIAL_PALADIN.filter((i) => i.category === "Castelo Celestial");
  assert.deepEqual(castles.map((i) => i.scale), [1, 1.05, 1.1, 1.15, 1.2, 1.25, 1.35]);
  for (const item of castles) assert.deepEqual(item.anchor, [0.5, 0.85]);
});

test("bônus inflados normalizados aos tetos reais, proposta sem cobrança", () => {
  const view = vipShopView();
  assert.equal(view.counts.celestialPaladin, 14);
  assert.equal(view.purchaseAvailable, false);
  for (const item of VIP_CELESTIAL_PALADIN) {
    assert.equal(item.source, "proposta", item.id);
    assert.match(item.title, /Clash of Izzy Oficial/);
    if (item.category === "Castelo Celestial") assert.match(item.unlocks, /arte pintada recortada da folha oficial, referência principal do Prestígio.*aguardando homologação/);
    else assert.match(item.unlocks, /arte pintada recortada da folha oficial.*aguardando homologação/);
    assert.doesNotMatch(item.name, /\b(?:Keep|Bastion|Sanctuary|Fortress|Archon|Citadel|Incipient|Vanguard|Guardian|Champion|Sovereign|Eternal)\b/i);
    for (const [key, cap] of Object.entries(SKIN_BONUS_CAPS)) {
      assert.ok(item.bonuses[key] >= 0 && item.bonuses[key] <= cap, item.id + " " + key);
    }
    assert.ok(item.bonuses.marchSpeedPercent <= 0.8, item.id + " marcha no teto");
  }
  const p7 = VIP_CELESTIAL_PALADIN.find((i) => i.id === "celestial_castelo_p7_svip");
  assert.equal(p7.bonuses.attackPercent, 2.34);
  assert.equal(p7.bonuses.marchSpeedPercent, 0.8);
});

test("ligação vitrine/cache: castelos com arte recortada, referência principal do Prestígio", async () => {
  const [showcase, css, sw] = await Promise.all([
    read("scripts/vip-showcase.js"), read("styles/vip-showcase.css"), read("sw.js"),
  ]);
  assert.match(showcase, /Paladino Celestial de Eldoria/);
  assert.match(showcase, /referência principal visual do Prestígio/);
  assert.match(showcase, /VIP_CELESTIAL_CASTLE_ART\[item\.id\]/);
  for (const name of ["p1", "p2", "p3", "p4", "p5", "p6", "p7-svip"]) {
    const path = "assets/art/castle/izzy-castelo-celestial-" + name + ".webp";
    assert.ok(showcase.includes("/" + path), path);
    assert.ok(sw.includes("/" + path), "precache opcional " + path);
    const info = await stat(new URL("../" + path, import.meta.url));
    assert.ok(info.size > 5000 && info.size < 60000, path + " leve: " + info.size);
  }
  assert.match(showcase, /sem poder aplicado e sem botão de compra até os gates/);
  assert.match(css, /\.vip-celestial-art\{height:220px\}/);
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)?.[1]);
  assert.ok(version >= 164, "cache v164 ou acima: " + version);
});

test("asas T1–T7 com arte recortada e restante na Coleção de Asas VIP", async () => {
  const view = vipShopView();
  assert.equal(view.counts.wingCollection, 29);
  assert.equal(view.purchaseAvailable, false);
  const wings = VIP_CELESTIAL_PALADIN.filter((i) => i.category === "Asas Celestiais");
  assert.deepEqual(wings.map((i) => i.tier), ["T1", "T2", "T3", "T4", "T5", "T6 SVIP", "T7 SVIP"]);
  const [showcase, sw] = await Promise.all([read("scripts/vip-showcase.js"), read("sw.js")]);
  assert.match(showcase, /Coleção de Asas VIP/);
  assert.match(showcase, /as mais bonitas no topo SVIP/);
  const ids = new Set();
  const hashes = new Set();
  const { createHash } = await import("node:crypto");
  for (const item of [...wings, ...VIP_WING_COLLECTION]) {
    assert.ok(!ids.has(item.id), "id único " + item.id);
    ids.add(item.id);
    assert.equal(item.source, "proposta", item.id);
    assert.match(item.title, /Clash of Izzy Oficial/);
    assert.ok(item.art?.startsWith("/assets/art/equipment/izzy-asa-"), item.id);
    assert.ok(sw.includes('"' + item.art + '"'), "precache opcional " + item.art);
    const bytes = await readFile(new URL(".." + item.art, import.meta.url));
    assert.ok(bytes.length > 3000 && bytes.length < 30000, item.art + " leve: " + bytes.length);
    const hash = createHash("sha256").update(bytes).digest("hex");
    assert.ok(!hashes.has(hash), "arte única " + item.art);
    hashes.add(hash);
    for (const [key, cap] of Object.entries(SKIN_BONUS_CAPS)) {
      assert.ok(item.bonuses[key] >= 0 && item.bonuses[key] <= cap, item.id + " " + key);
    }
    assert.ok(item.bonuses.marchSpeedPercent <= 0.8, item.id + " marcha no teto");
  }
  assert.equal(ids.size, 36, "36 células da folha, nenhuma fora");
  const t7 = wings.at(-1);
  assert.equal(t7.art, "/assets/art/equipment/izzy-asa-celestial-t7-svip.webp");
  assert.equal(t7.bonuses.marchSpeedPercent, 0.8);
  assert.equal(VIP_WING_COLLECTION.filter((i) => i.category === "Estandarte VIP").length, 2);
});
