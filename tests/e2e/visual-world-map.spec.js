import { test, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";

test("world map does not create a new realm or crash when browser token storage is blocked", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("coi_graphics_preference", "2d");
    const originalGet = Storage.prototype.getItem;
    Storage.prototype.getItem = function(key) {
      if (key === "coi_game_token") throw new DOMException("Storage blocked", "SecurityError");
      return originalGet.call(this, key);
    };
  });
  let gameRequests = 0;
  await page.route("**/api/game/start", async route => { gameRequests++; await route.abort(); });
  await page.goto("/world.html");
  await expect(page.locator("#status")).toContainText("bloqueou o armazenamento");
  await expect(page.locator("#retryWorldSession")).toBeVisible();
  await expect(page.getByRole("link", { name:"Acessar minha conta" })).toHaveAttribute("href", "/account.html");
  await expect(page).toHaveURL(/\/world(?:\.html)?$/);
  expect(gameRequests).toBe(0);
});

test("world map offers account recovery after rejected saved session", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("coi_game_token", "expired-session-fixture");
    localStorage.setItem("coi_graphics_preference", "2d");
  });
  await page.route("**/api/game/state", route => route.fulfill({
    status: 401, contentType: "application/json",
    body: JSON.stringify({ error: "Sessão do jogador inválida." })
  }));
  await page.goto("/world.html");
  await expect(page.locator("#status")).toContainText("Sessão do jogador inválida");
  await expect(page.locator("#marchNotice").getByRole("link", {name:"Acessar minha conta"}))
    .toHaveAttribute("href", "/account.html");
});

test("world map obeys local 2D graphics choice and keeps tactical pins on Android", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("coi_graphics_preference", "2d");
    localStorage.setItem("coi_game_token", "world-visual-fixture");
  });
  await page.route("**/api/game/state", route => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({state:{
      kingdom:{id:77,kingdom_name:"Eldoria QA",food:2000,wood:1500,stone:1300,iron:1000,gold:500,map_x:0,map_z:0},
      player:{name:"QA Visual",gems:0},
      troops:[],territories:[
        {id:1,name:"Bosque de Teste",x:5,y:5,terrain:"forest",owner_kingdom_id:null}
      ],marches:[],queues:[]
    }})
  }));
  await page.setViewportSize({width:360,height:740});
  await page.goto("/world.html");
  await expect(page.locator("#worldGraphicsStatus")).toContainText("2D leve");
  await expect(page.locator("#worldMap")).toHaveClass(/map-3d-fallback/);
  await expect(page.locator("#world3d")).toBeHidden();
  await expect(page.getByRole("link", {name:"Ajustes de imagem"})).toHaveAttribute("href","/kingdom.html#coiGraphicsPreset");
  expect(await page.evaluate(() => Boolean(window.__coiWorldMap3D))).toBe(false);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(361);
  await mkdir("test-results/visual-preview", {recursive:true});
  await page.locator("#worldMap").screenshot({path:"test-results/visual-preview/mapa-360px-2d.png"});
});

test("mobile world labels keep full target names available without covering adjacent markers", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem("coi_graphics_preference", "2d");
    localStorage.setItem("coi_game_token", "map-labels-fixture");
  });
  await page.route("**/api/game/state", route => route.fulfill({ json: { state: {
    kingdom: { id: 77, kingdom_name: "Eldoria" }, player: { name: "QA" },
    troops: [], marches: [], queues: [],
    territories: [
      { id: 1, name: "Bosque do Norte", x: -18, z: 24, terrain: "forest", resource_type: "wood" },
      { id: 2, name: "Cidadela do Lago", x: 19, z: 12, terrain: "plains", territory_kind: "castle", castle_level: 20 },
    ],
  } } }));
  await page.goto("/world.html");
  const castle = page.getByRole("button", { name: /Cidadela do Lago.*nível 20/ });
  const forest = page.getByRole("button", { name: /Bosque do Norte/ });
  await expect(castle.locator("small")).toBeHidden();
  await expect(castle.locator(".territory-castle-art")).toBeVisible();
  await castle.click();
  await expect(castle).toHaveAttribute("aria-pressed", "true");
  await expect(castle.locator("small")).toBeVisible();
  await expect(forest.locator("small")).toBeHidden();
});

test("mobile map frames remote coordinates and returns to the player's castle", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("coi_graphics_preference", "2d");
    localStorage.setItem("coi_game_token", "sector-navigation-fixture");
  });
  await page.route("**/api/game/state", route => route.fulfill({ json: { state: {
    worldCoordinateSpace: "absolute-v1",
    kingdom: { id: 1, kingdom_name: "Eldoria", map_region: 1, map_x: -50, map_z: -45 },
    player: { name: "QA" },
    troops: [], marches: [], queues: [],
    territories: [{ id: 5, name: "Bosque Local", x: 3, z: 5, terrain: "forest", resource_type: "wood" }],
  } } }));
  await page.route("**/api/game/world-sector?*", route => {
    const query = new URL(route.request().url()).searchParams;
    const first = query.get("after") === "0";
    expect([query.get("x"), query.get("z")]).toEqual(["10", "2300"]);
    return route.fulfill({ json: {
      region: 1, x: 10, z: 2300,
      bounds: { minX: -14, maxX: 34, minZ: 2280, maxZ: 2320 },
      territories: [{
        id: first ? 34 : 35, name: first ? "Cidadela Distante" : "Fortaleza do Norte",
        x: 10, z: 2300, territory_kind: "castle", terrain: "plains", castle_level: 15
      }],
      nextCursor: first ? 34 : null,
    } });
  });
  await page.goto("/world.html");
  await page.getByText("Coordenadas do mapa", { exact: true }).click();
  await page.getByLabel("X", { exact: true }).fill("10");
  await page.getByLabel("Z", { exact: true }).fill("2300");
  await page.getByRole("button", { name: "Ir para o setor" }).click();
  const castle = page.getByRole("button", { name: /Cidadela Distante/ });
  await expect(castle).toBeVisible();
  expect(await castle.evaluate(pin => [pin.style.left,pin.style.top])).toEqual(["50%","50%"]);
  await expect(page.locator(".map-center")).toHaveCount(0);
  await castle.click();
  await expect(page.locator("#territoryDetails")).toContainText("Cidadela Distante");
  await page.getByRole("button", { name: "Próximos castelos" }).click();
  await expect(page.getByRole("button", { name: /Fortaleza do Norte/ })).toBeVisible();
  await expect(castle).toHaveCount(0);
  await page.getByRole("button", { name: /Fortaleza do Norte/ }).click();
  await expect(page.locator("#territoryDetails")).toContainText("Fortaleza do Norte");
  await page.getByRole("button", { name: "Voltar ao castelo" }).click();
  await expect(page.locator(".map-center")).toBeVisible();
  await expect(page.getByRole("button", { name: /Bosque Local/ })).toBeVisible();
  await expect(page.getByLabel("X", { exact: true })).toHaveValue("-50");
  await expect(page.getByLabel("Z", { exact: true })).toHaveValue("-45");
  await expect(page.locator("#territoryDetails")).not.toContainText("Fortaleza do Norte");
  await expect(page.locator("#attack")).toBeDisabled();
});

test("beta tactical map keeps castle, resource and creature tap targets separate at 360px", async ({page})=>{
  await page.setViewportSize({width:360,height:760});
  await page.addInitScript(()=>{
    localStorage.setItem("coi_game_token","beta-map-layout-fixture");
    localStorage.setItem("coi_graphics_preference","2d");
  });
  await page.route("**/api/game/state",route=>route.fulfill({json:{state:{
    kingdom:{id:77,kingdom_name:"GOAT QA",food:20000,wood:15000,stone:1300,iron:1000,gold:15000,castle_level:20,map_x:0,map_z:0},
    player:{name:"QA",gems:1000},troops:[],territories:[
      {id:10,name:"Bosque do Norte",x:-18,z:24,terrain:"forest",resource_type:"wood"},
      {id:11,name:"Trono Imperial",x:40,z:28,terrain:"plains",territory_kind:"throne"},
      {id:12,name:"Cidadela do Lago",x:19,z:12,terrain:"plains",territory_kind:"castle",castle_level:20},
      {id:13,name:"Fortaleza Rival",x:-25,z:-14,terrain:"plains",territory_kind:"castle",castle_level:30}
    ],marches:[],queues:[],heroInventory:[],equipment:[],heroes:[],heroEquipment:[]
  }}}));
  await page.route("**/api/game/world-monsters",route=>route.fulfill({json:{
    enabled:true,combatEnabled:true,progress:{energy:10,maxEnergy:20,unlockedLevel:1,energyCosts:{1:2,3:6},recoverySeconds:60},
    monsters:[{id:1,monster_key:"ash_wolf",name:"Lobo das Cinzas",level:1,x:-12,z:24,hp:120,max_hp:240},
      {id:2,monster_key:"iron_boar",name:"Javali de Ferro",level:3,x:22,z:-8,hp:720,max_hp:720}]
  }}));
  await page.goto("/world.html");
  await expect(page.locator("#worldMap")).toHaveClass(/map-3d-fallback/);
  // Every visible pin keeps an independent tap target in the crowded mobile sector.
  const crowdedPins=page.locator("#mapContent :is(.territory-pin,.world-monster-pin):visible");
  await expect(crowdedPins).toHaveCount(6);
  await expect.poll(()=>crowdedPins.evaluateAll(pins=>pins.flatMap((pin,i)=>{
    const a=pin.getBoundingClientRect();
    return pins.slice(i+1).filter(other=>{
      const b=other.getBoundingClientRect();
      return a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top;
    }).map(other=>[pin.getAttribute("aria-label"),other.getAttribute("aria-label")]);
  }))).toEqual([]);
  expect(await crowdedPins.evaluateAll(pins=>pins.every(pin=>
    pin.style.left.endsWith("%") && pin.style.top.endsWith("%")
  ))).toBe(true);
  await mkdir("test-results/visual-preview",{recursive:true});
  await page.locator("#worldMap").screenshot({path:"test-results/visual-preview/goat23-beta-marcadores-360.png",animations:"disabled"});
  for (const pin of [
    page.getByRole("button",{name:/Bosque do Norte/}),
    page.locator(".world-monster-pin[data-monster-id='1']"),
    page.locator(".world-monster-pin[data-monster-id='2']"),
  ]) await pin.click({trial:true});
});
