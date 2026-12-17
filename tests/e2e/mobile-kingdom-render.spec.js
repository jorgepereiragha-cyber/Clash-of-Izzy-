import { test, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const SESSION_TOKEN = "playwright-mobile-fixture-session";

function makeKingdomState() {
  const now = Date.now();
  return {
    player: {
      player_id: "e2e-player-001",
      name: "ComandanteTeste",
      nickname: "ComandanteTeste",
      gems: 150,
    },
    kingdom: {
      id: 77,
      kingdom_name: "Reino de Eldoria",
      castle_level: 3,
      food: 12500,
      wood: 8400,
      stone: 5000,
      iron: 2100,
      gold: 3000,
      power: 1450,
      prestige: 12,
    },
    buildings: [
      { building_type: "castle", level: 3 },
      { building_type: "barracks", level: 2 },
      { building_type: "farm", level: 2 },
      { building_type: "quarry", level: 1 },
      { building_type: "lumber_mill", level: 2 },
      { building_type: "iron_mine", level: 1 },
      { building_type: "market", level: 1 },
      { building_type: "academy", level: 1 },
      { building_type: "wall", level: 1 },
    ],
    queues: [
      {
        id: 501,
        queue_type: "construction",
        target_key: "quarry",
        from_level: 1,
        to_level: 2,
        status: "running",
        started_at: new Date(now - 30_000).toISOString(),
        completes_at: new Date(now + 120_000).toISOString(),
      },
    ],
    troops: [{ unit_type: "militia", tier: 1, quantity: 15 }],
    armyCount: 15,
    troopCapacity: 1000,
    // Match the authoritative Worker training catalog; absence must fail closed.
    trainingOptions: {
      militia: {building:"barracks",cost:{food:12,wood:2,iron:0}},
      swordsman: {building:"barracks",cost:{food:22,wood:4,iron:3}},
      spearman: {building:"barracks",cost:{food:18,wood:5,iron:2}},
      archer: {building:"archery_range",cost:{food:20,wood:7,iron:1}},
      crossbowman: {building:"archery_range",cost:{food:28,wood:9,iron:5}},
      cavalry: {building:"stable",cost:{food:35,wood:8,iron:8}},
      knight: {building:"stable",cost:{food:50,wood:10,iron:15}},
      mage: {building:"academy",cost:{food:42,wood:18,iron:10}},
      catapult: {building:"siege_workshop",cost:{food:70,wood:45,iron:20}},
      ram: {building:"siege_workshop",cost:{food:60,wood:55,iron:18}},
      trebuchet: {building:"siege_workshop",cost:{food:90,wood:75,iron:30}},
    },
    research: [],
    marches: [],
    territories: [],
    recentEvents: [],
    alliance: null,
    dragon: null,
    pets: [],
    petGold: 0,
    battleReports: [],
  };
}

async function installApiFixtures(page, overrides = {}) {
  const actions = [];
  const stateRequests = [];
  const state = { ...makeKingdomState(), ...overrides };

  await page.addInitScript(token => {
    window.localStorage.setItem("coi_game_token", token); window.sessionStorage.setItem("coi_hero_entrada_vista","1");
  }, SESSION_TOKEN);

  await page.route("**/api/game/state", async route => {
    stateRequests.push({
      method: route.request().method(),
      authorization: route.request().headers().authorization || "",
    });
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ state }),
    });
  });

  await page.route("**/api/game/analytics", async route => {
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ success: true }),
    });
  });

  await page.route("**/api/game/action", async route => {
    actions.push(route.request().postDataJSON());
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true }),
    });
  });

  return { actions, stateRequests };
}

test("new realm shows entry guide and skipping persists across reload", async ({ page }) => {
  const state = makeKingdomState();
  await installApiFixtures(page, {
    kingdom: { ...state.kingdom, castle_level: 1 },
    buildings: state.buildings.map(b => b.building_type === "castle" ? { ...b, level: 1 } : b),
  });
  await page.goto("/kingdom.html");
  await expect(page.locator("#status")).toContainText("Reino sincronizado");
  const guide = page.locator("#goat23Entrada");
  await expect(guide).toBeVisible();
  await guide.getByRole("button", { name: "Pular a jornada" }).click();
  await expect(guide).toBeHidden();
  await page.reload();
  await expect(page.locator("#status")).toContainText("Reino sincronizado");
  await expect(guide).toBeHidden();
});

test("existing realm does not open entry guide even without local tutorial history", async ({ page }) => {
  await installApiFixtures(page);
  await page.goto("/kingdom.html");
  await expect(page.locator("#status")).toContainText("Reino sincronizado");
  await expect(page.locator("#goat23Entrada")).toBeHidden();
});

test.describe("Mobile kingdom rendering", () => {
  test("renders resources, buildings, queues and troop controls on Pixel 5", async ({ page }) => {
    const { stateRequests } = await installApiFixtures(page);

    await page.goto("/kingdom.html");
    await expect(page.locator("#game")).toBeVisible();
    await expect(page.locator("#status")).toContainText("Reino sincronizado");

    const ambientLayer = page.locator("#city .coi-ambient-layer");
    await expect(ambientLayer).toBeAttached();
    await expect(ambientLayer).toHaveAttribute("aria-hidden", "true");
    await expect(ambientLayer).toHaveCSS("pointer-events", "none");

    // In-game overlays must never block the main actions or display capture tools.
    await expect(page.locator("#trailer-recorder-panel")).toHaveCount(0);
    await expect(page.locator("#coiCommandFallback")).toBeVisible();
    await expect(page.locator("#coiActionNotice")).toBeHidden();
    await expect(page.locator("#coiCommandFallback")).toHaveAttribute("src", "/assets/brand/royal-king.webp");
    await expect(page.locator(".coi-mobile-dock")).toBeVisible();

    // The live HUD has five resources plus the server-owned premium currency.
    await expect(page.locator("#resources .resource")).toHaveCount(6);
    await expect(page.locator("#resources .resource").filter({ hasText: "Comida" }).locator("b"))
      .toHaveText("12.500");
    await expect(page.locator("#resources .resource").filter({ hasText: "Madeira" }).locator("b"))
      .toHaveText("8.400");
    await expect(page.locator("#resources .resource").filter({ hasText: "Pedra" }).locator("b"))
      .toHaveText("5.000");
    await expect(page.locator("#resources .resource").filter({ hasText: "Ferro" }).locator("b"))
      .toHaveText("2.100");
    await expect(page.locator("#resources .resource").filter({ hasText: "Ouro" }).locator("b"))
      .toHaveText("3.000");
    await expect(page.locator("#resources .resource").filter({ hasText: "Diamantes" }).locator("b"))
      .toHaveText("150");

    const displayedResources = await page.locator("#resources .resource b").allTextContents();
    expect(displayedResources.every(value => !/NaN|undefined|null/.test(value))).toBe(true);

    await expect(page.locator("#kingdomName")).toHaveText("Reino de Eldoria");
    await expect(page.locator("#playerName")).toContainText("Castelo nível 3");

    const castle = page.locator('#city .building[data-building="castle"]');
    await expect(castle).toBeVisible();
    await expect(castle.locator("small")).toHaveText("Nível 3");
    await expect(page.locator('#buildings [data-upgrade="farm"]')).toBeVisible();
    await expect(page.locator('#buildings [data-upgrade="farm"]')).toHaveText("Evoluir");

    const construction = page.locator(".queue-card").filter({ hasText: "Construção" });
    await expect(construction).toBeVisible();
    await expect(construction.locator(".queue-remaining")).toContainText(/m/);
    await expect(construction.locator(".queue-progress span"))
      .toHaveAttribute("style", /width:\s*\d+%/);
    await expect(construction.locator('[role="progressbar"]'))
      .toHaveAttribute("aria-valuenow", /\d+/);

    await expect(page.locator("#trainingForm")).toBeVisible();
    await expect(page.locator("#trainButton")).toBeEnabled();

    const layout = await page.evaluate(() => ({
      viewportWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      cityWidth: document.getElementById("city").getBoundingClientRect().width,
      cityHeight: document.getElementById("city").getBoundingClientRect().height,
      canvasIds: [...document.querySelectorAll("#city canvas")].map(canvas => canvas.id),
    }));
    expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewportWidth + 1);
    expect(layout.cityWidth).toBeGreaterThan(300);
    expect(layout.cityHeight).toBeGreaterThan(250);
    expect(layout.canvasIds).toContain("kingdomScene");
    // Scene canvases and ambient layers must survive refresh without detaching WebGL.
    const before = await page.evaluate(() => {
      window.__e2eScene2d = document.querySelector("#kingdomScene");
      window.__e2eScene3d = document.querySelector("#kingdom3d");
      window.__e2eAmbient = document.querySelector("#city .coi-ambient-layer");
      const area = window.__e2eScene2d?.getBoundingClientRect();
      return { width: window.__e2eScene2d?.width || 0, height: window.__e2eScene2d?.height || 0,
        displayWidth: area?.width || 0, displayHeight: area?.height || 0 };
    });
    expect(before.width).toBeGreaterThan(0);
    expect(before.height).toBeGreaterThan(0);
    expect(before.displayWidth).toBeGreaterThan(0);
    expect(before.displayHeight).toBeGreaterThan(0);
    await page.locator("#refresh").click();
    await expect(page.locator("#status")).toContainText("Reino sincronizado");
    const preserved = await page.evaluate(() => ({
      canvas2d: window.__e2eScene2d === document.querySelector("#kingdomScene"),
      canvas3d: window.__e2eScene3d === document.querySelector("#kingdom3d"),
      ambient: window.__e2eAmbient === document.querySelector("#city .coi-ambient-layer")
    }));
    expect(preserved).toEqual({ canvas2d: true, canvas3d: true, ambient: true });
    expect(stateRequests.length).toBeGreaterThan(0);
    expect(stateRequests.every(request => request.authorization === "Bearer " + SESSION_TOKEN)).toBe(true);
  });

  test("keeps the kingdom usable at a narrower 360px mobile viewport", async ({ page }) => {
    await installApiFixtures(page, {
      castleVip: {level:3, maxLevel:7},
      activeCommanderHeroKey:"kael_sunwarden",
      heroInventory:[{hero_key:"kael_sunwarden",name:"Kael",level:12,portrait_symbol:"kael"}],
      activeCastleSkin:{id:7,name:"Fortaleza Glacial",attackPercent:1.5,defensePercent:2.5},
      playerProfile: {
        level:2, phase:"P2",
        experience:{current:120, required:300},
        stamina:{current:90, max:100},
        power:{sources:{buildings:1450, troops:0, research:0, heroes:0, dragons:0, prestige:0, defenses:0}, total:1450},
        equippedSlots:[],
      },
    });
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/kingdom.html");

    await expect(page.locator("#game")).toBeVisible();
    await expect(page.locator("#resources .resource")).toHaveCount(6);
    await expect(page.locator("#coiHudVip")).toHaveText("P3 / P7");
    await expect(page.locator("#coiCommandPortrait use")).toHaveAttribute("href","/assets/art/heroes/portraits.svg#kael");
    await expect(page.locator("#coiCommandPortrait")).toBeVisible();
    await expect(page.locator("#coiCommandFallback")).toBeHidden();
    await expect(page.locator("#coiCommandHero")).toHaveText("Kael · Nv. 12");
    await expect(page.locator("#coiHudCastleSkin")).toHaveText("Fortaleza Glacial · Atk. +1,5% · Def. +2,5%");
    await expect(page.locator("#city")).toBeInViewport();
    const cityPixelsAboveDock = await page.evaluate(() => {
      const dock = document.querySelector(".coi-mobile-dock").getBoundingClientRect();
      const city = document.querySelector("#city").getBoundingClientRect();
      return Math.min(dock.top, city.bottom) - Math.max(0, city.top);
    });
    expect(cityPixelsAboveDock).toBeGreaterThanOrEqual(32);
    await page.getByRole("button", {name:"Perfil do comandante"}).click();
    await expect(page.locator("#coiCommanderProfile")).toHaveAttribute("open", "");
    await expect(page.locator("#coiProfileLevel")).toHaveText("Nível 2 · P2");
    await expect(page.locator("#coiCommanderProfile summary")).toBeFocused();
    await page.getByRole("link", {name:"Correio", exact:true}).click();
    await expect(page).toHaveURL(/#coiMailboxPanel$/);
    await expect(page.locator("#coiMailboxPanel h2")).toBeInViewport();
    await expect(page.locator("#resources .resource").filter({hasText:"Diamantes"})).toBeInViewport();
    await expect(page.locator('#city .building[data-building="castle"]')).toBeVisible();
    await expect(page.locator("#trainButton")).toBeEnabled();

    const dimensions = await page.evaluate(() => ({
      width: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      cityWidth: document.getElementById("city").getBoundingClientRect().width,
    }));
    expect(dimensions.documentWidth).toBeLessThanOrEqual(dimensions.width + 1);
    expect(dimensions.cityWidth).toBeGreaterThan(300);
  });

  test("upgrade and training controls submit the expected game actions", async ({ page }) => {
    const { actions } = await installApiFixtures(page, {
      buildings: [...makeKingdomState().buildings, {building_type:"archery_range",level:1}],
    });
    await page.goto("/kingdom.html");
    await expect(page.locator("#game")).toBeVisible();

    await page.locator('#buildings [data-upgrade="farm"]').click();
    await expect.poll(() => actions.length).toBe(1);
    expect(actions[0]).toEqual({ type: "upgrade", building: "farm" });

    await page.locator("#unitType").selectOption("archer");
    await page.locator("#unitQuantity").fill("4");
    await page.locator("#trainButton").click();

    await expect.poll(() => actions.length).toBe(2);
    expect(actions[1]).toEqual({ type: "train", unit: "archer", quantity: 4 });
    await expect(page.locator("#coiActionNotice")).toContainText("Treinamento iniciado");
    await expect(page.locator("#status")).toContainText("Reino sincronizado");

  });


  test("training refuses absent facilities and unaffordable quantities", async ({ page }) => {
    const { actions } = await installApiFixtures(page);
    await page.goto("/kingdom.html");
    await expect(page.locator("#trainButton")).toBeEnabled();
    await page.locator("#unitType").selectOption("archer");
    await expect(page.locator("#trainingQuote")).toContainText("Edifício necessário");
    await expect(page.locator("#trainButton")).toBeDisabled();
    expect(actions).toHaveLength(0);
    await page.locator("#unitType").selectOption("militia");
    await page.locator("#unitQuantity").fill("101");
    await expect(page.locator("#trainButton")).toBeDisabled();
    expect(actions).toHaveLength(0);
  });

  test("training blocks missing catalog and insufficient resources", async ({ page }) => {
    const state=makeKingdomState();
    await installApiFixtures(page,{kingdom:{...state.kingdom,food:0},trainingOptions:{militia:state.trainingOptions.militia}});
    await page.goto("/kingdom.html");
    await expect(page.locator("#trainingQuote")).toContainText("Recursos insuficientes");
    await expect(page.locator("#trainButton")).toBeDisabled();
    await page.locator("#unitType").selectOption("archer");
    await expect(page.locator("#trainingQuote")).toContainText("Tropa indisponível");
    await expect(page.locator("#trainButton")).toBeDisabled();
  });

  test("selecting a city building shows details without submitting an upgrade", async ({ page }) => {
    const { actions } = await installApiFixtures(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/kingdom.html");
    await expect(page.locator("#coiCitySelection")).toBeHidden();

    const farm = page.locator('#city .building[data-building="farm"]');
    await farm.click();
    await expect(farm).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#coiCitySelection")).toBeVisible();
    await expect(page.locator("#coiCitySelectionName")).toHaveText("Fazenda");
    await expect(page.locator("#coiCitySelectionLevel")).toContainText("Nível 2");
    expect(actions).toHaveLength(0);

    await page.locator("#coiCitySelectionDetails").click();
    await expect(page.locator('#buildings [data-upgrade="farm"]')).toBeFocused();
    expect(actions).toHaveLength(0);

    await page.locator("#coiCitySelectionClose").focus();
    await page.keyboard.press("Escape");
    await expect(page.locator("#coiCitySelection")).toBeHidden();
    await expect(farm).toHaveAttribute("aria-pressed", "false");
    await expect(farm).toBeFocused();
  });

  test("high-capability Android previews all 16 buildings and retains nine safe 2D controls", async ({ page }) => {
    const types = [
      "castle", "barracks", "farm", "quarry",
      "lumber_mill", "iron_mine", "market", "academy",
      "wall", "hospital", "watchtower", "stable",
      "archery_range", "siege_workshop", "embassy", "warehouse"
    ];
    const buildings = types.map((building_type, index) => ({
      building_type, level: index === 0 ? 8 : (index % 4) + 1
    }));
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "deviceMemory", { configurable: true, value: 12 });
      Object.defineProperty(navigator, "hardwareConcurrency", { configurable: true, value: 12 });
      localStorage.setItem("coi_graphics_preference", "high");
      window.__coiObservedProjections = [];
      window.addEventListener("coi:kingdom-projection", event => {
        window.__coiObservedProjections.push(event.detail?.positions || []);
      });
    });
    await installApiFixtures(page, { buildings });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/kingdom.html");
    await expect(page.locator("#game")).toBeVisible();
    await expect(page.locator("#city .building")).toHaveCount(16);
    await expect(page.locator("#city #kingdom3d")).toBeAttached();
    await expect.poll(() => page.evaluate(() => window.__coiObservedProjections.at(-1)?.length)).toBe(16);
    const metrics = await page.evaluate(() => {
      const buttons = [...document.querySelectorAll("#city .building")];
      const stage = document.getElementById("city").getBoundingClientRect();
      return {
        tier: window.__coiKingdomQuality?.tier,
        visible: buttons.filter(button => !button.hidden).length,
        width: document.documentElement.scrollWidth,
        viewport: window.innerWidth,
        targetCenters: buttons.filter(button => !button.hidden).map(button => {
          const rect = button.getBoundingClientRect();
          return {
            name: button.dataset.building,
            centerX: Math.round(rect.x + rect.width / 2 - stage.x),
            centerY: Math.round(rect.y + rect.height / 2 - stage.y)
          };
        })
      };
    });
    expect(metrics.tier).toBe("high");
    expect(metrics.visible).toBe(16);
    expect(metrics.width).toBeLessThanOrEqual(metrics.viewport + 1);
    expect(new Set(metrics.targetCenters.map(target => target.centerX + ":" + target.centerY)).size).toBe(16);
    // Dense 3D retains full accessible names while showing short captions.
    const archers = page.locator('#city .building[data-building="archery_range"]');
    await expect(archers).toHaveAttribute("aria-label", /Campo de arqueiros, nível/);
    await expect(archers.locator("strong")).toHaveAttribute("data-compact", "Arqueiros");
    const embassy = page.locator('#city .building[data-building="embassy"]');
    await expect(embassy).toHaveAttribute("aria-label", /Embaixada, nível/);
    await expect(embassy.locator("strong")).toHaveAttribute("data-compact", "Embaix.");
    await embassy.click();
    await expect(page.locator("#coiCitySelectionName")).toHaveText("Embaixada");
    await page.locator("#coiCitySelectionClose").click();
    // Even a sixteenth building can be selected without placing a game order.
    await page.locator('#city .building[data-building="warehouse"]').click();
    await expect(page.locator("#coiCitySelectionName")).toHaveText("Armazém");
    await expect(page.locator("#coiCitySelectionLevel")).toContainText("Nível 4");
    await page.locator("#coiCitySelectionClose").click();
    await mkdir("test-results/visual-preview", { recursive: true });
    await page.locator(".coi-city-stage").screenshot({
      path: "test-results/visual-preview/cidade-16-edificios-390px.png"
    });

    // Trigger the actual canvas WebGL loss handler. Dispatching only the
    // fallback notice would leave the WebGL renderer alive, which can emit a
    // late projection and incorrectly reveal all sixteen buttons again.
    await page.evaluate(() => {
      const canvas = document.getElementById("kingdom3d");
      canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
    });
    await expect(page.locator("#city #kingdom3d")).toHaveCount(0);
    await expect(page.locator("#coiCityCameraControls")).toBeHidden();
    await expect.poll(() => page.locator("#city .building:visible").count()).toBe(9);
    await expect(page.locator('#city .building[data-building="castle"]')).toBeVisible();
  });

  test("graphics preferences persist and 2D mode keeps mobile controls usable", async ({ page }) => {
    await page.addInitScript(() => {
      if (!localStorage.getItem("coi_graphics_preference")) localStorage.setItem("coi_graphics_preference", "2d");
    });
    await installApiFixtures(page);
    await page.setViewportSize({width:360,height:740});
    await page.goto("/kingdom.html");
    await expect(page.locator("#game")).toBeVisible();
    await expect(page.locator("#coiGraphicsPreset")).toHaveValue("2d");
    await expect(page.locator("#coiGraphicsStatus")).toContainText("2D leve");
    await expect(page.locator("#city #kingdom3d")).toHaveCount(0);
    await expect(page.locator('#city .building[data-building="castle"]')).toBeVisible();
    await expect(page.locator("#coiGraphicsApply")).toBeDisabled();
    // Mobile controls use separate rows so longer quality labels remain readable.
    for (const width of [360, 390, 430]) {
      await page.setViewportSize({ width, height: 800 });
      const bounds = await page.locator(".coi-graphics-form").evaluate(form => {
        const select = form.querySelector("select").getBoundingClientRect();
        const button = form.querySelector("button").getBoundingClientRect();
        return { selectWidth: select.width, formWidth: form.clientWidth, selectBottom: select.bottom, buttonTop: button.top };
      });
      expect(bounds.selectWidth).toBeGreaterThanOrEqual(bounds.formWidth - 2);
      expect(bounds.buttonTop).toBeGreaterThanOrEqual(bounds.selectBottom);
    }
    await page.setViewportSize({ width: 360, height: 800 });
    await mkdir("test-results/visual-preview", { recursive: true });
    await page.locator(".coi-city-panel").screenshot({
      path: "test-results/visual-preview/cidade-360px-2d.png"
    });
    await page.locator("#coiGraphicsPreset").selectOption("low");
    await expect(page.locator("#coiGraphicsApply")).toBeEnabled();
    await page.locator("#coiGraphicsApply").click();
    await expect(page.locator("#coiGraphicsPreset")).toHaveValue("low");
    await expect(page.locator("#game")).toBeVisible();
    const saved = await page.evaluate(() => ({
      value:localStorage.getItem("coi_graphics_preference"),
      width:document.documentElement.scrollWidth,
      viewport:innerWidth
    }));
    expect(saved.value).toBe("low");
    expect(saved.width).toBeLessThanOrEqual(saved.viewport + 1);
    await page.setViewportSize({width: 1120, height: 850});
    await expect(page.locator(".coi-city-panel")).toBeVisible();
    const desktopBounds = await page.locator(".coi-city-panel").boundingBox();
    expect(desktopBounds.height).toBeLessThan(1200); // No full-sidebar-height blank panel.
    const row = await page.locator(".coi-city-actions").evaluate(actions => {
      const links = actions.querySelector(".coi-city-shortcuts").getBoundingClientRect();
      const orders = actions.querySelector(".coi-command-orders").getBoundingClientRect();
      return {sameRow:Math.abs(links.top-orders.top)<2, overlap:links.right>orders.left};
    });
    expect(row).toEqual({sameRow:true,overlap:false});
    await page.locator(".coi-city-panel").screenshot({
      path: "test-results/visual-preview/cidade-desktop-equilibrio.png"
    });
  });

});

test("2D city paints local atlas art and troop preview follows selection",async({page})=>{
 await page.addInitScript(()=>localStorage.setItem("coi_graphics_preference","2d"));
 await installApiFixtures(page);
 await page.goto("/kingdom.html");
 await expect(page.locator("#status")).toContainText("Reino sincronizado");
 await expect(page.locator("#city .building.canvas-art-ready")).toHaveCount(9);
 await expect(page.locator("#city canvas#kingdom3d")).toHaveCount(0);
 await expect(page.locator("#resources .coi-entity-art")).toHaveCount(6);
 await page.locator("#unitType").selectOption("archer");
 await expect(page.locator("#coiTroopArtPreview use")).toHaveAttribute("href","/assets/art/eldoria/hud.svg#troop-archer");
 await expect(page.locator('#city [data-building="castle"]')).toBeVisible();
 await mkdir("test-results/beta-visual",{recursive:true});
 await page.locator("#city").screenshot({path:"test-results/beta-visual/eldoria-canvas-atlas.png",animations:"disabled"});
});

 test("2D city paints local atlas art for saved dragon nest and summon altar",async({page})=>{
 const {CITY_FOOTPRINTS}=await import("../../city-layout-rules.js");
 await page.addInitScript(()=>localStorage.setItem("coi_graphics_preference","2d"));
 await installApiFixtures(page,{
   cityLayout:{min:-25,max:25,footprints:CITY_FOOTPRINTS},
   specialCityCatalog:{dragon_nest:{name:"Ninho de Dragões",width:3,height:3},summon_altar:{name:"Altar de Convocação",width:3,height:3}},
   specialCityBuildings:[{building_type:"dragon_nest",grid_x:8,grid_z:8,width:3,height:3},{building_type:"summon_altar",grid_x:14,grid_z:8,width:3,height:3}],
   buildings:makeKingdomState().buildings.map((b,i)=>({...b,position_x:-20+i*5,position_z:-18}))
 });
 await page.goto("/kingdom.html");
 await expect(page.locator("#status")).toContainText("Reino sincronizado");
 await page.locator("#coiCityLayout summary").click();
 await expect(page.locator("#coiCityGrid")).toHaveAttribute("data-special-art-count","2");
 await page.locator("#coiCityBuilding").selectOption("dragon_nest");
 await expect(page.locator("#coiCityX")).toHaveValue("8");
 await mkdir("test-results/beta-visual",{recursive:true});
 await page.locator("#coiCityGrid").screenshot({path:"test-results/beta-visual/special-landmarks-layout.png"});
 });

test("city lens, synchronized production, construction and training use the authenticated realm", async ({page}) => {
  await page.addInitScript(() => localStorage.setItem("coi_graphics_preference","2d"));
  await page.setViewportSize({width:360,height:780});
  const {actions,stateRequests}=await installApiFixtures(page,{
    serverTimeMs:Date.parse("2026-01-01T12:00:01Z"),
    queues:[{queue_type:"construction",target_key:"quarry",status:"running",
      started_at:"2026-01-01 12:00:00",completes_at:"2026-01-01 12:02:00"}],
    buildingUpgradeOptions:{farm:{nextLevel:3,requiredCastleLevel:2,cost:{wood:100},materials:{}},
      castle:{nextLevel:4,cost:{wood:99000},materials:{}}},
    troopCapacity:85
  });
  await page.goto("/kingdom.html");
  await expect(page.locator("#sceneTimer")).toContainText("Obra · 1m");
  await expect(page.locator("#sceneReady")).toContainText("15");
  await expect(page.locator("#sceneGoal")).toContainText("Nv. 3");
  await page.locator("[data-lens=in]").click();
  await expect(page.locator("[data-lens=reset]")).toHaveText("125%");
  await page.locator('#city [data-building="castle"]').click();
  await expect(page.locator("#sceneUpgrade")).toBeHidden();
  await expect(page.locator("#sceneUpgradeInfo")).toContainText("FALTAM RECURSOS");
  await page.locator("#coiCitySelectionClose").click();
  await page.locator("[data-lens=reset]").click();
  await expect(page.locator("[data-lens=reset]")).toHaveText("100%");
  await page.locator("[data-scene-sound]").click();
  await expect(page.locator("[data-scene-sound]")).toHaveAttribute("aria-pressed","true");
  await page.locator("#collectAll").evaluate(button=>{button.click();button.click()});
  await expect.poll(()=>stateRequests.length).toBe(2);
  await expect(page.locator("#collectAll")).toBeEnabled();
  expect(stateRequests[1]).toEqual({method:"GET",authorization:"Bearer "+SESSION_TOKEN});
  await page.locator('[data-train-count="50"]').click();
  await expect(page.locator("#unitQuantity")).toHaveValue("50");
  await expect(page.locator('[data-train-count="100"]')).toBeDisabled();
  expect(actions).toHaveLength(0);
  await page.locator('#city [data-building="farm"]').click();
  await expect(page.locator("#sceneUpgradeInfo")).toContainText("Madeira");
  await page.locator("#sceneUpgrade").evaluate(button=>{button.click();button.click()});
  await expect.poll(()=>actions).toEqual([{type:"upgrade",building:"farm"}]);
});

test("ranking and moderated chat load on demand and render untrusted text literally",async({page})=>{
  await page.addInitScript(()=>localStorage.setItem("coi_graphics_preference","2d"));
  await installApiFixtures(page);
  const reads=[],drafts=[];
  await page.route("**/api/game/players/ranking?*",route=>{
    const pageNumber=Number(new URL(route.request().url()).searchParams.get("page"));
    reads.push(pageNumber);
    return route.fulfill({json:{page:pageNumber,hasNext:pageNumber===1,entries:[{
      rank:pageNumber===1?1:21,nickname:"<b>QA</b>",power:475,castleLevel:3,isSelf:pageNumber===1
    }]}});
  });
  await page.route("**/api/game/world-chat*",route=>{
    if(route.request().method()==="POST"){
      drafts.push(route.request().postDataJSON());
      if(drafts.length===1)return route.abort();
      return route.fulfill({json:{success:true}});
    }
    reads.push("chat");
    return route.fulfill({json:{before:null,messages:[{id:5,nickname:"Teste",sent:Date.now(),mine:false,message:"<img src=x>"}]}});
  });
  await page.goto("/kingdom.html");
  await expect(page.locator("#sceneReady")).toContainText("15");
  expect(reads).toEqual([]);
  await page.locator("#openWorldChat").click();
  await expect(page.locator("#chatMessages")).toContainText("<img src=x>");
  await expect(page.locator("#chatMessages img")).toHaveCount(0);
  await page.locator("#chatText").fill("Marchamos?");
  await page.locator("#chatCompose button").click();
  await expect(page.locator("#chatCompose button")).toBeEnabled();
  await expect(page.locator("#chatText")).toHaveValue("Marchamos?");
  await page.locator("#chatCompose button").click();
  await expect(page.locator("#chatText")).toHaveValue("");
  expect(drafts[0].requestId).toBeTruthy();
  expect(drafts[0]).toEqual(drafts[1]);
  await page.locator("#powerRanking > summary").click();
  await expect(page.locator("#rankingEntries .ranking-self")).toContainText("<b>QA</b> (você)");
  await page.locator("#rankingNext").click();
  await expect(page.locator("#rankingStatus")).toContainText("Página 2");
  await expect(page.locator("#rankingNext")).toBeDisabled();
  await expect(page.locator("#rankingPrevious")).toBeEnabled();
});
