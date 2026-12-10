import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { summarizeCommandIdentity } from "../scripts/kingdom-command-state.js";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");

test("tela do Lorde: retrato pintado, slots laterais, poder e barras sem emoji", async () => {
  const [html, hud, css, sw] = await Promise.all([
    read("kingdom.html"), read("scripts/kingdom-command-hud.js"),
    read("styles/kingdom-4x-command.css"), read("sw.js")]);
  const section = html.match(/<details id="coiCommanderProfile"[\s\S]*?<\/details>/)[0];
  assert.match(section, /Lorde de Eldoria · Clash of Izzy Oficial/);
  assert.match(section, /id="coiLordPortrait" src="\/assets\/brand\/izzy-king\.webp"/);
  assert.match(section, /id="coiProfileGearLeft"/);
  assert.match(section, /id="coiProfileGearRight"/);
  assert.match(section, /id="coiLordPower"/);
  assert.match(section, /coi-lord-bar--xp/);
  assert.match(section, /coi-lord-bar--energy/);
  assert.doesNotMatch(section, /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u);
  assert.match(hud, /coi-lord-slot--/);
  assert.match(hud, /percentStats/);
  for (const rarity of ["comum","raro","epico","lendario"])
    assert.match(css, new RegExp("\\.coi-lord-slot--" + rarity + "\\{border-color:"));
  assert.match(css, /\.coi-lord-portrait\{[^}]*border:2px solid #e7be67/);
  assert.ok(Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1])>=127);
});

test("identidade do Lorde só aceita retrato pintado oficial do servidor", () => {
  const base = { activeCommanderHeroKey: "tyren", heroInventory: [{
    hero_key: "tyren", name: "Tyren Valcar", title: "Espada da Aurora",
    rarity_label: "Lendário", level: 30, portrait_symbol: "tyren",
    portrait_webp: "/assets/art/izzy-cartao-tyren-valcar.webp" }] };
  const { hero } = summarizeCommandIdentity(base);
  assert.equal(hero.portraitWebp, "/assets/art/izzy-cartao-tyren-valcar.webp");
  assert.equal(hero.title, "Espada da Aurora");
  const forged = structuredClone(base);
  forged.heroInventory[0].portrait_webp = "https://evil.example/x.webp";
  assert.equal(summarizeCommandIdentity(forged).hero.portraitWebp, null);
});
