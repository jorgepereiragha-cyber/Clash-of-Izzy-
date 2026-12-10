import { test, expect } from "@playwright/test";
import { buildSkinSetGallery } from "../../skin-sets.js";
import { heroView } from "../../hero-catalog.js";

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
  const inspect = page.getByRole("button", { name: "Ver ficha do herói" });
  await inspect.click();
  const detail = page.getByRole("dialog", { name: "Ficha: Kael" });
  await expect(detail).toBeVisible();
  await expect(detail).toContainText("Guardião do Sol");
  await expect(detail).toContainText("Lâmina Solar");
  await expect(detail.locator(".hero-roster-portrait")).toHaveCount(1);
  await expect(detail.locator("button")).toHaveCount(1);
  expect(actions).toHaveLength(0);
  await page.keyboard.press("Escape");
  await expect(detail).toHaveCount(0);
  await expect(inspect).toBeFocused();
  await inspect.click();
  await detail.getByRole("button", { name: "Fechar ficha" }).click();
  await expect(detail).toHaveCount(0);
  expect(actions).toHaveLength(0);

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
  expect(actions).toEqual([{ type: "hero_summon", quantity: 1, requestId: expect.any(String) }]);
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

test("legendary forge previews follow the selected owned equipment without showing art on common pieces", async ({ page }) => {
  const state=makeHeroState();
  const legendary={...state.equipment[0],id:"mjolnir_fragment",name:"Mjölnir",rarity:"lendario"};
  state.equipment.push(legendary);
  state.equipmentProgression=[{label:"Arma",stages:[{...legendary,owned:true}]}];
  await page.setViewportSize({width:360,height:760});
  await page.addInitScript(token=>localStorage.setItem("coi_game_token",token),TOKEN);
  await page.route("**/api/game/state",route=>route.fulfill({json:{state}}));
  await page.goto("/equipment-ui.html");
  const path="/assets/art/eldoria/legendary-forge.svg#mjolnir_fragment";
  await expect(page.locator("#item-legendary-art")).toBeHidden();
  await expect(page.locator(".equipment-tier-card use")).toHaveAttribute("href",path);
  await page.locator("#equipment-select").selectOption(legendary.id);
  await expect(page.locator("#item-name")).toContainText("Mjölnir");
  const preview=page.locator("#item-legendary-art");
  await expect(preview.locator("use")).toHaveAttribute("href",path);
  await expect.poll(()=>preview.locator("svg").evaluate(svg=>svg.getBBox().width)).toBeGreaterThan(40);
  await preview.screenshot({path:"test-results/visual-preview/goat23-mjolnir-360.png"});
  await page.locator("#equipment-select").selectOption("iron_sword");
  await expect(preview).toBeHidden();
});

test("gallery loads the supplied WebP and returns to SVG when one image fails", async ({ page }) => {
  const state=makeHeroState();
  state.heroInventory=[
    ...state.heroInventory,
    heroView({hero_key:"rei_artur"}),
    heroView({hero_key:"merlin_arquimago"}),
  ];
  await page.addInitScript(token=>localStorage.setItem("coi_game_token",token),TOKEN);
  await page.route("**/api/game/state", route=>route.fulfill({json:{state}}));
  await page.route("**/assets/art/heroes/izzy-meridran-astrolume.webp", route=>route.abort());
  await page.goto("/equipment-ui.html");
  const cards=page.locator(".hero-roster-card");
  await expect(cards).toHaveCount(3);
  const king=cards.nth(1).locator("img.hero-roster-portrait");
  await king.scrollIntoViewIfNeeded();
  await expect(king).toHaveAttribute("src","/assets/art/heroes/izzy-arthelion-aurendal.webp");
  await expect.poll(()=>king.evaluate(img=>img.complete&&img.naturalWidth>0)).toBe(true);
  await cards.nth(2).scrollIntoViewIfNeeded();
  await expect(cards.nth(2).locator("use")).toHaveAttribute("href","/assets/art/heroes/portraits.svg#mage");
  await expect(cards.nth(0).locator("use")).toHaveAttribute("href","/assets/art/heroes/portraits.svg#kael");
});


test("renamed hero portraits are local, mapped by stable key and reject mismatched paths", async ({page}) => {
  const state=makeHeroState();
  const portraits=[
    ["arqueiro_comum","izzy-lyria-falcobruma"],
    ["rei_artur","izzy-arthelion-aurendal"],
    ["merlin_arquimago","izzy-meridran-astrolume"],
    ["genghis_khan","izzy-kharzun-ventobravo"],
  ];
  state.heroInventory=[
    ...portraits.map(([key])=>heroView({hero_key:key})),
    {...heroView({hero_key:"rei_artur"}),portrait_webp:"/assets/art/heroes/izzy-meridran-astrolume.webp"},
    {...heroView({hero_key:"merlin_arquimago"}),portrait_webp:"https://invalid.example/portrait.webp"},
  ];
  await page.addInitScript(token=>localStorage.setItem("coi_game_token",token),TOKEN);
  await page.route("**/api/game/state",route=>route.fulfill({json:{state}}));
  await page.goto("/equipment-ui.html");
  const cards=page.locator(".hero-roster-card");
  await expect(cards).toHaveCount(6);
  for(const [i,[key,filename]] of portraits.entries()){
    const image=cards.nth(i).locator("img.hero-roster-portrait");
    await image.scrollIntoViewIfNeeded();
    await expect(image).toHaveAttribute("src","/assets/art/heroes/"+filename+".webp");
    await expect.poll(()=>image.evaluate(img=>img.complete&&img.naturalWidth>0&&img.naturalHeight>0)).toBe(true);
    await image.evaluate(img=>img.decode());
  }
  await expect(cards.nth(4).locator("use")).toHaveAttribute("href","/assets/art/heroes/portraits.svg#arthur");
  await expect(cards.nth(5).locator("use")).toHaveAttribute("href","/assets/art/heroes/portraits.svg#mage");
});


test("painted pantheon portraits use only their own catalog art and keep safe fallbacks", async ({page}, testInfo) => {
  const state=makeHeroState();
  const portraits=[
    ["anubis_duat","izzy-anubis"],
    ["isis_eternal_wings","izzy-isis"],
    ["horus_eternal_eye","izzy-horus"],
    ...["anu","enlil","enki","inanna","gilgamesh","ra","bastet","zeus","atena","ares","apolo","hades"].map(key=>[key,"izzy-"+key]),
  ];
  state.heroInventory=[
    ...portraits.map(([key])=>heroView({hero_key:key})),
    {...heroView({hero_key:"anubis_duat"}),art:"/assets/art/heroes/izzy-isis.webp"},
    {...heroView({hero_key:"isis_eternal_wings"}),art:"https://invalid.example/portrait.webp"},
  ];
  await page.setViewportSize({width:390,height:844});
  // Freeze decorative aura motion for deterministic scrolling and screenshots.
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.addInitScript(token=>localStorage.setItem("coi_game_token",token),TOKEN);
  await page.route("**/api/game/state",route=>route.fulfill({json:{state}}));
  await page.goto("/equipment-ui.html");
  const cards=page.locator(".hero-roster-card");
  await expect(cards).toHaveCount(portraits.length+2);
  for(const [i,[key,filename]] of portraits.entries()){
    const image=cards.nth(i).locator("img.hero-roster-portrait");
    await image.scrollIntoViewIfNeeded();
    await expect(image).toHaveAttribute("src","/assets/art/heroes/"+filename+".webp");
    await expect.poll(()=>image.evaluate(img=>img.complete&&img.naturalWidth>0&&img.naturalHeight>0)).toBe(true);
    await image.evaluate(img=>img.decode());
    await cards.nth(i).screenshot({path:testInfo.outputPath(key+".png"),animations:"disabled"});
  }
  await expect(cards.nth(portraits.length).locator("use")).toHaveAttribute("href","/assets/art/heroes/portraits.svg#anubis");
  await expect(cards.nth(portraits.length+1).locator("use")).toHaveAttribute("href","/assets/art/heroes/portraits.svg#isis");
});
