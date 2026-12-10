import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  FACTION_CITY_STYLES,
  CASTLE_SKIN_PREVIEWS,
  FACTION_BONUS_CAPS,
  FACTION_CHANGE_PRICE_DIAMONDS,
  bonusLines,
  formatPercent,
  factionById,
  stepFaction,
  validateFactionStyles,
} from "../scripts/city-faction-styles.js";
import { SKIN_CATALOG, SKIN_BONUS_CAPS } from "../skin-catalog.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("5 facções próprias de Eldoria, perfis distintos dentro dos tetos reais", () => {
  assert.equal(FACTION_CITY_STYLES.length, 5);
  assert.deepEqual(validateFactionStyles(), []);
  // Tetos de ATQ/DEF/Vida são os reais do catálogo canônico de skins.
  assert.equal(FACTION_BONUS_CAPS.attackPercent, SKIN_BONUS_CAPS.attackPercent);
  assert.equal(FACTION_BONUS_CAPS.defensePercent, SKIN_BONUS_CAPS.defensePercent);
  assert.equal(FACTION_BONUS_CAPS.healthPercent, SKIN_BONUS_CAPS.healthPercent);
  const names = FACTION_CITY_STYLES.map((style) => style.name).join(" ");
  for (const alien of ["Dragonborn", "Viking", "Yamato", "Huaxia", "Crescente", "BosMod", "Clash of Kings"]) {
    assert.ok(!names.includes(alien), alien);
  }
  assert.equal(FACTION_CITY_STYLES.filter((style) => style.priceDiamonds === 0).length, 1);
  assert.equal(FACTION_CHANGE_PRICE_DIAMONDS, 1000);
  for (const style of FACTION_CITY_STYLES) {
    assert.ok(style.priceDiamonds <= 4000, style.id);
    assert.match(style.priceLabel, /Diamantes|gratuita/);
  }
});

test("arte oficial existente e brasão próprio para cada facção", async () => {
  const brasoes = await read("assets/art/factions/brasoes.svg");
  for (const style of FACTION_CITY_STYLES) {
    assert.ok(brasoes.includes(`<symbol id="${style.crest}"`), style.crest);
    const bytes = await readFile(new URL(".." + style.art, import.meta.url));
    assert.equal(bytes.toString("ascii", 0, 4), "RIFF", style.art);
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP", style.art);
  }
});

test("bônus completos e claros: 5 linhas com % formatado em pt-BR", () => {
  assert.equal(formatPercent(1.6), "+1,60%");
  assert.equal(formatPercent(0), "+0,00%");
  for (const style of FACTION_CITY_STYLES) {
    const lines = bonusLines(style.bonuses);
    assert.equal(lines.length, 5);
    assert.deepEqual(lines.map((line) => line.label), [
      "Ataque de todas as tropas",
      "Defesa de todas as tropas",
      "Vida de todas as tropas",
      "Dano no ataque",
      "Velocidade de marcha",
    ]);
    for (const line of lines) assert.match(line.text, /\+[\d,]+%$/);
  }
});

test("navegação do pergaminho gira e id forjado cai na primeira facção", () => {
  assert.equal(stepFaction("leao_dourado", 1).id, "vento_norte");
  assert.equal(stepFaction("leao_dourado", -1).id, "guardioes_portoes");
  assert.equal(stepFaction("guardioes_portoes", 1).id, "leao_dourado");
  assert.equal(factionById("__proto__"), null);
  assert.equal(factionById("https://example.com"), null);
  assert.equal(stepFaction("forjado", 0).id, "leao_dourado");
});

test("prévia de skins espelha o catálogo canônico sem divergir", () => {
  assert.equal(CASTLE_SKIN_PREVIEWS.length, 15);
  for (const preview of CASTLE_SKIN_PREVIEWS) {
    const canonical = SKIN_CATALOG.find((skin) => skin.id === preview.id);
    assert.ok(canonical, preview.id);
    assert.equal(preview.name, canonical.name, preview.id);
    assert.equal(preview.rarity, canonical.rarity, preview.id);
    assert.equal(preview.bonuses.attackPercent, canonical.efeito.attackPercent, preview.id);
    assert.equal(preview.bonuses.defensePercent, canonical.efeito.defensePercent, preview.id);
    // Vida/Dano/Marcha não existem nessas skins: zero honesto, nunca inventado.
    assert.equal(preview.bonuses.healthPercent, 0, preview.id);
    assert.equal(preview.bonuses.damagePercent, 0, preview.id);
    assert.equal(preview.bonuses.marchPercent, 0, preview.id);
    if (preview.kind === "paga") {
      assert.ok(preview.priceLabel.includes("R$ " + canonical.obtencao.precoBrl), preview.id);
      assert.match(preview.priceLabel, /proposta/);
    } else {
      assert.ok(preview.priceLabel.includes(canonical.obtencao.precoDiamantes.toLocaleString("pt-BR")), preview.id);
      assert.match(preview.priceLabel, /Diamantes · proposta VIP/);
      assert.match(preview.visual, /Somente visual/);
    }
  }
});

test("pergaminho ligado no reino, sem emoji, sem cobrança e cache v129+", async () => {
  const [kingdom, ui, css, sw] = await Promise.all([
    read("kingdom.html"),
    read("scripts/castle-style-preview.js"),
    read("styles/castle-styles.css"),
    read("sw.js"),
  ]);
  assert.ok(kingdom.includes('id="castleStyleAtelier"'));
  assert.ok(kingdom.includes("/styles/castle-styles.css"));
  assert.ok(kingdom.includes("/scripts/castle-style-preview.js"));
  assert.ok(kingdom.includes("Aparência do castelo · Clash of Izzy Oficial"));
  assert.ok(!kingdom.includes("👑 Aparência"));
  assert.match(ui, /Estilo da cidade · Facções de Eldoria/);
  assert.match(ui, /Selecione o estilo da cidade principal do Clash of Izzy Oficial/);
  assert.match(ui, /sem cobrança/);
  assert.match(ui, /Arte pintada própria · Clash of Izzy Oficial/);
  assert.doesNotMatch(ui, /fetch\(|XMLHttpRequest|\/game\/action|checkout|pix/i);
  assert.doesNotMatch(ui + css, /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
  assert.match(css, /coi-parchment/);
  assert.match(css, /coi-crest\.is-active/);
  assert.match(css, /rarity-lendária/);
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)?.[1] || 0);
  assert.ok(version >= 129, "cache v" + version);
  for (const asset of ["/styles/castle-styles.css", "/scripts/city-faction-styles.js", "/scripts/castle-style-preview.js", "/assets/art/factions/brasoes.svg"]) {
    assert.ok(sw.includes('"' + asset + '"'), asset);
  }
});
