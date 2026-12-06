import { test, expect } from "@playwright/test";
import { buildSkinSetGallery } from "../../skin-sets.js";
import { HERO_TEMPLATES, heroView } from "../../hero-catalog.js";

const TOKEN = "playwright-hero-fixture-token";

function makeHeroState() {
  const pantheonGallery = buildSkinSetGallery([]);
  const item = {
    id: "iron_sword",
    name: "Lâmina de Ferro",
    slot: "weapon",
    level: 1,
    maxLevel: 10,
    rarity: "comum",
    stats: { attack: 10, defense: 0, health: 0, resourceBonus: 0, critical: 0, march: 0 },
    nextLevelStats: { attack: 12, defense: 0, health: 0, resourceBonus: 0, critical: 0, march: 0 },
    upgradeCost: 120,
    isLocked: false,
    equippedHeroId: 101,
  };
  const hero = {
    id: 101,
    hero_key: "kael_sunwarden",
    hero_name: "Kael",
    level: 1,
    experience: 0,
    rarity: "rare",
  };
  const heroCard = {
    hero_key: "kael_sunwarden",
    name: "Kael",
    title: "Guardião do Sol",
    rarity: "blue",
    rarity_label: "Azul · Raro",
    level: 1,
    max_level: 50,
    stars: 1,
    max_stars: 6,
    fragments: 0,
    fragments_to_next: 10,
    stats: { hp: 1400, attack: 250, defense: 180, speed: 64 },
    combat_bonuses: { attackPercent: 0.99, defensePercent: 0.77, healthPercent: 0.45, criticalChancePercent: 0.07 },
    skill: "Lâmina Solar",
    skill_description: "Golpe de luz que fortalece a linha de frente",
    skill_power: 2.1,
    portrait_symbol: "kael",
    portrait_alt: "Kael — Guardião do Sol",
  };
  return {
    player: { player_id: "hero-e2e-player", name: "QA", nickname: "QA", gems: 1000 },
    kingdom: { id: 101, kingdom_name: "Eldoria QA", gold: 5000, iron: 1500, castle_level: 3 },
    equipment: [item],
    heroes: [hero],
    heroInventory: [heroCard],
    heroSummonOdds: [
      { rarity: "white", chancePercent: 55, heroCount: 18, perHeroPercent: 3.0556 },
      { rarity: "blue", chancePercent: 30, heroCount: 18, perHeroPercent: 1.6667 },
      { rarity: "purple", chancePercent: 13, heroCount: 18, perHeroPercent: 0.7222 },
      { rarity: "gold", chancePercent: 2, heroCount: 11, perHeroPercent: 0.1818 },
    ],
    heroEquipment: [],
    equipmentCatalog: [],
    equipmentResearch: [],
    equipmentProgression: [],
    cosmetics: { skins: {}, owned: [], collections: [], claimed: [], shards: 0, skinSets: pantheonGallery.sets, skinSetBonuses: pantheonGallery.bonuses },
    castleSkins: [],
    inventoryItems: [],
    buildings: [{ building_type: "academy", level: 1 }],
    pets: [],
    petGold: 0,
    petBonuses: {},
    shop: {},
  };
}

test("equipment page shows hero portraits, combat passives and exact summon rates", async ({ page, request }) => {
  const actions = [];
  let state = makeHeroState();

  await page.addInitScript(token => {
    window.localStorage.setItem("coi_game_token", token);
  }, TOKEN);

  await page.route("**/api/game/state", async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ state }),
    });
  });

  await page.route("**/api/game/action", async route => {
    const action = route.request().postDataJSON();
    actions.push(action);
    state = {
      ...state,
      player: { ...state.player, gems: 900 },
      heroInventory: [
        ...state.heroInventory,
        {
          ...state.heroInventory[0],
          hero_key: "merlin_arquimago",
          name: "Merlin",
          title: "O Arquimago Supremo",
          rarity: "purple",
          rarity_label: "Roxo · Épico",
          level: 1,
          max_level: 70,
          stars: 1,
          max_stars: 7,
          stats: { hp: 2800, attack: 650, defense: 250, speed: 65 },
          combat_bonuses: { attackPercent: 0.99, defensePercent: 0.23, healthPercent: 0.23, criticalChancePercent: 0.45 },
          skill: "Meteoro Ancestral",
          skill_description: "Invoca destruição dos céus",
          skill_power: 5,
          portrait_symbol: "mage",
          portrait_alt: "Merlin — O Arquimago Supremo",
        },
      ],
    };
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        state,
        battle: {
          summons: [{ hero_key: "merlin_arquimago", name: "Merlin", rarity: "purple", result_type: "new", fragments: 0 }],
          cost: 100,
        },
      }),
    });
  });

  const spriteResponse = await request.get("/assets/art/heroes/portraits.svg");
  expect(spriteResponse.ok()).toBe(true);
  const pantheonSpriteResponse = await request.get("/assets/art/skins/pantheon-relics.svg");
  expect(pantheonSpriteResponse.ok()).toBe(true);

  await page.goto("/equipment-ui.html");
  await expect(page.locator("#pantheon-skin-set-grid .pantheon-set-card")).toHaveCount(4);
  await expect(page.locator("#pantheon-skin-set-grid")).toContainText("Corte Solar do Egito");
  await expect(page.locator("#pantheon-skin-set-grid [data-set-id='egyptian_solar_court'] .pantheon-relic-card")).toHaveCount(5);
  await expect(page.locator("#pantheon-skin-set-grid [data-item-id='eg_ra_crown'] .pantheon-relic-art use")).toHaveAttribute("href", "/assets/art/skins/pantheon-relics.svg#eg_ra_crown");
  await expect(page.locator("#pantheon-skin-set-grid [data-item-id='eg_ra_crown'] .pantheon-skin-action")).toHaveText("COMPRAR · 1.400 diamantes");
  await expect(page.locator(".hero-roster-card")).toHaveCount(1);
  await expect(page.locator(".hero-roster-name")).toHaveText("Kael");
  await expect(page.locator(".hero-roster-portrait use")).toHaveAttribute("href", /portraits\.svg#kael$/);
  await expect(page.locator(".hero-roster-combat")).toContainText("ATQ +1.0%");
  await expect(page.locator(".hero-summon-rates")).toContainText("3,06% por herói");
  await expect(page.locator(".hero-summon-rates")).toContainText("0,18% por herói");
  await expect(page.locator(".hero-summon-probability-note")).toContainText("18,29%");
  await expect(page.locator(".hero-summon-probability-note")).toContainText("1,80%");
  await expect(page.locator("#hero-summon-one")).toBeEnabled();
  await expect(page.locator("#hero-summon-ten")).toBeEnabled();

  await page.locator("#hero-summon-one").click();
  await expect(page.locator("#hero-summon-status")).toContainText("1 herói(s) novo(s)");
  await expect(page.locator("#hero-gem-balance")).toHaveText("Diamantes: 900");
  await expect(page.locator(".hero-roster-card")).toHaveCount(2);
  await expect(page.locator(".hero-summon-result")).toContainText("Merlin");
  await expect(page.locator(".hero-roster-card").nth(1).locator(".hero-roster-portrait use")).toHaveAttribute("href", "/assets/art/heroes/portraits.svg#mage");
  expect(actions).toEqual([{ type: "hero_summon", quantity: 1 }]);
});

test("summon result keeps white, blue, purple and gold labels and matching visual tiers", async ({ page }) => {
  const state = makeHeroState();
  await page.addInitScript(token => {
    window.localStorage.setItem("coi_game_token", token);
  }, TOKEN);

  await page.route("**/api/game/state", route => route.fulfill({
    status: 200, contentType: "application/json", body: JSON.stringify({ state }),
  }));
  await page.route("**/api/game/action", route => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      success: true,
      state: { ...state, player: { ...state.player, gems: 100 } },
      battle: {
        summons: [
          { hero_key: "common_fixture", name: "Comum QA", rarity: "white", result_type: "new" },
          { hero_key: "rare_fixture", name: "Raro QA", rarity: "blue", result_type: "new" },
          { hero_key: "epic_fixture", name: "Épico QA", rarity: "purple", result_type: "new" },
          { hero_key: "gold_fixture", name: "Dourado QA", rarity: "gold", result_type: "new" },
        ],
      },
    }),
  }));

  await page.goto("/equipment-ui.html");
  await expect(page.locator("#rarity-badge.comum")).toHaveCSS("background-color", "rgb(104, 121, 139)");
  await page.locator("#hero-summon-ten").click();
  for (const [tier, label] of [
    ["white", "Comum"], ["blue", "Raro"], ["purple", "Épico"], ["gold", "Lendário dourado"],
  ]) {
    await expect(page.locator(".hero-summon-result.rarity-" + tier + " span")).toHaveText(label);
  }
  await expect(page.locator(".hero-summon-result.rarity-gold")).toHaveCSS("border-top-color", "rgb(255, 215, 0)");
  await expect(page.locator("#hero-summon-status")).toContainText("4 herói(s) novo(s)");
});

test("all 70 canonical hero portraits render on the mobile equipment page", async ({ page }) => {
  const state = makeHeroState();
  const seasonal = ["odin_awakened", "thor_ragnarok", "freya_vanir", "loki_chaos", "valhalla_king"];
  state.heroInventory = [
    ...Object.entries(HERO_TEMPLATES).map(([hero_key, def]) => heroView({ hero_key, rarity: def.rarity })),
    ...seasonal.map(hero_key => heroView({ hero_key, rarity: "purple", seasonal_rarity: "mythic" })),
  ];
  await page.addInitScript(token => localStorage.setItem("coi_game_token", token), TOKEN);
  await page.route("**/api/game/state", route => route.fulfill({ json: { state } }));
  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto("/equipment-ui.html");
  const portraits = page.locator(".hero-roster-portrait");
  await expect(portraits).toHaveCount(70);
  await expect.poll(() => portraits.evaluateAll(nodes => nodes.filter(node => {
    const box = node.getBBox();
    return box.width > 0 && box.height > 0;
  }).length)).toBe(70);
  const sources = await portraits.evaluateAll(nodes => nodes.map(node => node.querySelector("use").getAttribute("href")));
  expect(new Set(sources).size).toBe(70);
  for (const width of [360, 390, 430]) {
    await page.setViewportSize({ width, height: 760 });
    await expect.poll(() => page.locator("#hero-roster-grid").evaluate(grid => grid.scrollWidth - grid.clientWidth)).toBeLessThanOrEqual(1);
  }
});

test("five Egyptian commanders have their own artwork and readable cards", async ({ page }) => {
  const expected = [
    ["amun_ra_solar", "Amon-Rá", "amun-ra"], ["anubis_duat", "Anúbis", "anubis"],
    ["isis_eternal_wings", "Ísis", "isis"], ["horus_eternal_eye", "Hórus", "horus"],
    ["sekhmet_crimson_lioness", "Sekhmet", "sekhmet"],
  ];
  const state = makeHeroState();
  state.heroInventory = expected.map(([hero_key]) => heroView({ hero_key, rarity: "purple" }));
  await page.setViewportSize({ width: 360, height: 760 });
  await page.addInitScript(token => localStorage.setItem("coi_game_token", token), TOKEN);
  await page.route("**/api/game/state", route => route.fulfill({ json: { state } }));
  await page.goto("/equipment-ui.html");
  for (const [id, name, portrait] of expected) {
    const card = page.locator(".hero-roster-card").filter({ has: page.getByRole("heading", { name, exact: true }) });
    await expect(card).toHaveCount(1);
    await expect(card.locator("svg[data-entity-art-id='" + id + "'] use")).toHaveAttribute("href", "/assets/art/heroes/portraits.svg#" + portrait);
    await expect(card.locator(".hero-roster-stats")).toContainText("Ataque");
    await expect(card).toContainText(HERO_TEMPLATES[id].skill);
  }
  const grid = page.locator("#hero-roster-grid");
  await expect.poll(() => grid.locator(".hero-roster-portrait").evaluateAll(nodes =>
    nodes.filter(node => node.getBBox().width > 0 && node.getBBox().height > 0).length)).toBe(5);
  await grid.screenshot({ path: "test-results/visual-preview/goat23-panteao-egipcio-360.png" });
});

test("missing and shared portrait references do not impersonate another hero", async ({ page }) => {
  const expected = [
    ["amun_ra_solar", "Amon-Rá"], ["anubis_duat", "Anúbis"], ["isis_eternal_wings", "Ísis"],
  ];
  const state = makeHeroState();
  state.heroInventory = expected.map(([hero_key], i) => ({
    ...heroView({ hero_key, rarity: "purple" }), portrait_symbol: i === 2 ? null : "amun-ra",
  }));
  await page.addInitScript(token => localStorage.setItem("coi_game_token", token), TOKEN);
  await page.route("**/api/game/state", route => route.fulfill({ json: { state } }));
  await page.goto("/equipment-ui.html");
  for (const [id, name] of expected) {
    const card = page.locator(".hero-roster-card").filter({ has: page.getByRole("heading", { name, exact: true }) });
    await expect(card.getByRole("img", { name: "Retrato indisponível: " + name })).toBeVisible();
    await expect(card.locator(".hero-roster-portrait use")).toHaveCount(0);
    await expect(card).toContainText(HERO_TEMPLATES[id].skill);
  }
});
