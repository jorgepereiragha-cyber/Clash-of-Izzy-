import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { VIP_CHRISTMAS_ITEMS, vipShopView } from "../vip-shop-catalog.js";
import { VIP_CHRISTMAS_ART } from "../scripts/vip-showcase.js";
import { CHRISTMAS_FLAG, CHRISTMAS_WINDOW, christmasActivationState } from "../scripts/christmas-activation.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const bytes = (path) => readFile(new URL("../" + path, import.meta.url));

test("natal: 4 artes pintadas leves e únicas, recorte sem rótulo", async () => {
  assert.equal(VIP_CHRISTMAS_ITEMS.length, 4);
  const hashes = new Set();
  for (const item of VIP_CHRISTMAS_ITEMS) {
    const art = VIP_CHRISTMAS_ART[item.id];
    assert.ok(art, "arte ligada: " + item.id);
    const path = art.replace(/^\//, "");
    const info = await stat(new URL("../" + path, import.meta.url));
    assert.ok(info.size > 5000 && info.size < 120000, "WebP leve: " + path + " " + info.size);
    hashes.add(createHash("sha256").update(await bytes(path)).digest("hex"));
  }
  assert.equal(hashes.size, 4, "zero arte duplicada");
});

test("natal: bônus nos tetos reais, recompensa fixa sem ilimitado, sem cobrança", () => {
  const view = vipShopView();
  assert.equal(view.counts.christmasItems, 4);
  assert.equal(view.christmasItems, VIP_CHRISTMAS_ITEMS);
  assert.equal(view.purchaseAvailable, false);
  for (const item of VIP_CHRISTMAS_ITEMS) {
    assert.equal(item.source, "proposta");
    assert.equal(item.category, "Natal");
    assert.ok(item.bonuses.attackPercent <= 2, "ATQ no teto: " + item.id);
    assert.ok(item.bonuses.defensePercent <= 2, "DEF no teto: " + item.id);
    assert.ok(item.bonuses.healthPercent <= 1.6, "Vida no teto: " + item.id);
    assert.ok(item.bonuses.marchSpeedPercent <= 0.8, "Marcha no teto: " + item.id);
    assert.match(item.effectLabel, /fixa.*sem ilimitado/);
    assert.match(item.unlocks, /desligado/);
    assert.match(item.unlocks, /sem uso nem cobrança até os gates/);
  }
});

test("natal: janela fixa e flag desligada, automático só na janela com flag", () => {
  assert.equal(CHRISTMAS_FLAG, "CHRISTMAS_EVENT_ENABLED");
  assert.equal(CHRISTMAS_WINDOW.startsAt, "2026-12-18T00:00:00-03:00");
  assert.equal(CHRISTMAS_WINDOW.endsAt, "2027-01-01T23:59:59-03:00");
  const antes = new Date("2026-12-11T12:00:00-03:00");
  const naJanela = new Date("2026-12-25T12:00:00-03:00");
  const depois = new Date("2027-01-05T12:00:00-03:00");
  // Flag desligada (padrão): nunca ativa, nem na janela.
  assert.equal(christmasActivationState({}, naJanela).active, false);
  assert.equal(christmasActivationState({ CHRISTMAS_EVENT_ENABLED: "false" }, naJanela).active, false);
  // Flag ligada fora da janela: não ativa.
  assert.equal(christmasActivationState({ CHRISTMAS_EVENT_ENABLED: "true" }, antes).active, false);
  assert.equal(christmasActivationState({ CHRISTMAS_EVENT_ENABLED: "true" }, depois).active, false);
  assert.equal(christmasActivationState({ CHRISTMAS_EVENT_ENABLED: "true" }, depois).inRedemption, true);
  // Flag ligada na janela (fluxo protegido): ativa automaticamente.
  const ativo = christmasActivationState({ CHRISTMAS_EVENT_ENABLED: "true" }, naJanela);
  assert.equal(ativo.active, true);
  assert.equal(ativo.inWindow, true);
});

test("natal: painel de eventos, vitrine e cache fora do shell essencial", async () => {
  const [events, showcase, sw] = await Promise.all([
    read("events.html"), read("scripts/vip-showcase.js"), read("sw.js"),
  ]);
  assert.match(events, /Natal de Eldoria · preparado e desligado/);
  assert.match(events, /18 de dezembro de 2026 a 1º de janeiro de 2027/);
  assert.match(events, /izzy-natal-arvore-eldoria\.webp/);
  assert.match(events, /izzy-natal-castelo-nevado\.webp/);
  assert.match(showcase, /vip-christmas-items/);
  assert.match(showcase, /evento desligado/);
  assert.match(sw, /clash-of-izzy-shell-v(17[8-9]|1[8-9][0-9]|[2-9][0-9][0-9])/);
  assert.match(sw, /izzy-natal-rena-guerra\.webp/);
  assert.match(sw, /christmas-activation\.js/);
});
