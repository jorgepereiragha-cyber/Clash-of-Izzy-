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
      kingdom:{id:77,kingdom_name:"Izzy QA",food:2000,wood:1500,stone:1300,iron:1000,gold:500,map_x:0,map_z:0},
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
  const home = page.locator(".map-center");
  const summary = page.locator("#mapHomeSummary");
  const forest = page.getByRole("button", {name:/Bosque de Teste/});
  await expect(home).toBeVisible();
  await expect(home.locator("small")).toBeHidden();
  await expect(summary).toBeVisible();
  await expect(summary).toHaveText("Seu castelo: Izzy QA · Nv. 1");
  await expect(forest.locator("small")).toBeVisible();
  await mkdir("test-results/visual-preview", {recursive:true});
  await page.locator("#worldMap").screenshot({path:"test-results/visual-preview/mapa-360px-2d.png"});
  await page.setViewportSize({width:900,height:740});
  await expect(home.locator("small")).toBeVisible();
  await expect(summary).toBeHidden();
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
  await expect(castle.locator(".territory-castle-art use")).toHaveAttribute("href","/assets/art/buildings/icons.svg#castle-stage-3");
  await castle.click();
  await expect(castle).toHaveAttribute("aria-pressed", "true");
  await expect(castle.locator("small")).toBeVisible();
  await expect(forest.locator("small")).toBeHidden();
});

test("lightweight map presents the current home castle level without losing its equipped skin", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("coi_graphics_preference","2d");
    localStorage.setItem("coi_game_token","home-castle-level-fixture");
  });
  let castleLevel=9, equippedSkin=0;
  await page.route("**/api/game/state",route=>route.fulfill({json:{state:{
    kingdom:{id:1,kingdom_name:"Eldoria",castle_level:castleLevel,equipped_skin_id:equippedSkin},
    player:{name:"QA"},troops:[],marches:[],queues:[],
    territories:[{id:5,name:"Bosque Local",x:3,z:5,terrain:"forest",resource_type:"wood"}]
  }}}));
  await page.goto("/world.html");
  const home=page.locator(".map-center");
  async function assertHome(level,symbol){
    await expect(page.getByRole("img",{name:"Eldoria, castelo nível "+level,exact:true})).toBeVisible();
    await expect(home.locator(".home-castle-level")).toHaveText("Nv. "+level);
    await expect(home.locator("use")).toHaveAttribute("href","/assets/art/buildings/icons.svg#"+symbol);
  }
  await assertHome(9,"castle");
  await page.getByRole("button",{name:/Bosque Local/}).evaluate(node=>{node.dataset.qaExisting="yes";});
  for (const [level,skin,symbol] of [[10,0,"castle-stage-2"],[20,0,"castle-stage-3"],[30,0,"castle-stage-4"],[29,7,"castle-7"],[30,7,"castle-7"]]) {
    castleLevel=level;equippedSkin=skin;
    await page.evaluate(()=>window.dispatchEvent(new Event("coi:refresh-world")));
    await assertHome(level,symbol);
  }
  await expect(page.locator(".map-center")).toHaveCount(1);
  await expect(page.getByRole("button",{name:/Bosque Local/})).toHaveAttribute("data-qa-existing","yes");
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
  const sectorPanel = page.locator("#mapSector");
  const sectorSummary = sectorPanel.locator("summary");
  await expect(sectorPanel).toBeVisible();
  await expect(sectorPanel).toHaveJSProperty("open", true);
  await expect(page.getByLabel("X", { exact: true })).toBeVisible();
  await sectorSummary.click();
  await expect(sectorPanel).toHaveJSProperty("open", false);
  await expect(page.getByLabel("X", { exact: true })).toBeHidden();
  await sectorSummary.click();
  await expect(sectorPanel).toHaveJSProperty("open", true);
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
  const miniMap=page.locator("#mapMiniMap");
  await expect(miniMap).toBeVisible();
  const box=await miniMap.boundingBox();
  expect(box).not.toBeNull();
  await miniMap.click({position:{x:box.width/2,y:box.height/2}});
  await expect(castle).toBeVisible();
  await expect(page.getByRole("button", {name:/Fortaleza do Norte/})).toHaveCount(0);
  await expect(page.getByLabel("X", {exact:true})).toHaveValue("10");
  await expect(page.getByLabel("Z", {exact:true})).toHaveValue("2300");
  await expect(page.locator("#attack")).toBeDisabled();
  await page.getByRole("button", { name: "Voltar ao castelo" }).click();
  await expect(page.locator(".map-center")).toBeVisible();
  await expect(page.getByRole("button", { name: /Bosque Local/ })).toBeVisible();
  await expect(page.getByLabel("X", { exact: true })).toHaveValue("-50");
  await expect(page.getByLabel("Z", { exact: true })).toHaveValue("-45");
  await expect(page.locator("#territoryDetails")).not.toContainText("Fortaleza do Norte");
  await expect(page.locator("#attack")).toBeDisabled();
});

for(const blocked of [false,true])test("legacy collection visibility: "+blocked,async({page})=>{
 await page.addInitScript(()=>{
  localStorage.setItem("coi_graphics_preference","2d");
  localStorage.setItem("coi_game_token","legacy-gather-fixture");
 });
 await page.route("**/api/game/state",route=>route.fulfill({json:{state:{
  ...(blocked?{legacyWorldGatherEnabled:false,resourceExpeditionDispatchEnabled:true}:{}),
  kingdom:{id:1,kingdom_name:"Eldoria"},player:{name:"QA"},troops:[],marches:[],queues:[],
  territories:[{id:1,name:"Bosque QA",x:1,z:1,terrain:"forest",resource_type:"wood",resource_rate:90}]
 }}}));
 await page.goto("/world.html");
 await expect(page.locator("#territoryDetails")).toContainText("Bosque QA");
 if(blocked){
  await expect(page.locator("#gather")).toBeHidden();
  await expect(page.locator("#gather")).toBeDisabled();
  await expect(page.locator("#territoryDetails")).not.toContainText("Coleta por marcha");
  await expect(page.locator("#marchHint")).toContainText("Enviar coleta");
 }else{
  await expect(page.locator("#gather")).toBeVisible();
  await expect(page.locator("#territoryDetails")).toContainText("Coleta por marcha");
 }
});

test("mobile bestiary paints live species art and keeps full hunt state when filters change", async ({ page }) => {
  await page.setViewportSize({width:360,height:760});
  await page.addInitScript(()=>{
    localStorage.setItem("coi_game_token","goat23-hunt-art-fixture");
    localStorage.setItem("coi_graphics_preference","2d");
  });
  await page.route("**/api/game/state",route=>route.fulfill({json:{state:{
    kingdom:{id:1,kingdom_name:"GOAT QA",map_x:0,map_z:0},player:{name:"QA"},
    territories:[],marches:[],troops:[],queues:[]
  }}}));
  await page.route("**/api/game/world-monsters",route=>route.fulfill({json:{
    enabled:true,combatEnabled:true,
    progress:{energy:10,maxEnergy:20,unlockedLevel:1,energyCosts:{1:2,3:6},recoverySeconds:60},
    monsters:[
      {id:1,monster_key:"ash_wolf",name:"Lobo das Cinzas",level:1,x:-12,z:24,hp:120,max_hp:240},
      {id:2,monster_key:"iron_boar",name:"Javali de Ferro",level:3,x:22,z:-8,hp:720,max_hp:720}
    ]
  }}));
  await page.goto("/world.html");
  const wolf=page.locator("#worldMonsterList article").filter({hasText:"Lobo das Cinzas"});
  const wolfPin=page.locator(".world-monster-pin[data-monster-id='1']");
  await expect(wolf).toContainText("120 / 240 PV");
  await expect(wolf).toContainText("Custo previsto: 2 energia");
  await expect(wolfPin).toHaveAttribute("data-readiness","ready");
  await expect(wolfPin.locator("img.monster-portrait")).toHaveAttribute("src","/assets/art/monsters/izzy-lobo-cinzas-retrato.webp");
  await expect(wolf.locator("img.monster-boss-art")).toHaveAttribute("src","/assets/art/monsters/izzy-lobo-cinzas-retrato.webp");
  await expect.poll(()=>wolf.locator("img.monster-boss-art").evaluate(img=>img.naturalWidth)).toBeGreaterThan(30);
  await page.locator("#worldMonsterReadiness").selectOption("ready");
  await expect(page.locator("#worldMonsterList article").filter({hasText:"Javali de Ferro"})).toBeHidden();
  await expect(wolf).toBeVisible();
  await wolf.screenshot({path:"test-results/visual-preview/goat23-lobo-360.png"});
});

test("legacy map aligns castle, throne, resources and marches without double translation", async ({page}) => {
  await page.addInitScript(()=>{
    localStorage.setItem("coi_graphics_preference","2d");
    localStorage.setItem("coi_game_token","legacy-coordinate-fixture");
  });
  const now=Date.now();
  await page.route("**/api/game/state", route=>route.fulfill({json:{state:{
    worldCoordinateSpace:"legacy",kingdom:{id:1,kingdom_name:"GOAT QA",map_x:20,map_z:-10},player:{name:"QA"},
    troops:[],queues:[],
    territories:[
      {id:1,name:"Trono",territory_kind:"throne",x:0,z:0,world_x:0,world_z:0},
      {id:2,name:"Vizinho",territory_kind:"castle",x:9,z:4,world_x:29,world_z:-6,castle_level:20},
      {id:3,name:"Madeira",territory_kind:"resource",x:30,z:0,world_x:30,world_z:0,resource_type:"wood"},
    ],
    marches:[
      {id:11,march_type:"gather",status:"marching",target_territory_id:3,started_at:new Date(now-1000).toISOString(),arrives_at:new Date(now+30000).toISOString()},
    ]
  }}}));
  await page.goto("/world.html");
  await expect(page.locator(".map-center")).toHaveCSS("left", /.+/);
  const readPositions=()=>page.evaluate(()=>Object.fromEntries(
    [...document.querySelectorAll(".map-center,[data-territory-id]")].filter(e=>e.style.left).map(e=>[e.dataset.territoryId||"home",e.style.left])
  ));
  await expect.poll(readPositions).toMatchObject({home:"50%","1":"32%","2":"58.1%","3":"59%"});
  const throne = page.locator('[data-territory-id="1"]');
  await expect(throne).toHaveAccessibleName(/Trono de Gelo de Eldoria/);
  const throneArt = throne.locator("img.territory-throne-art--gelo");
  await expect(throneArt).toBeVisible();
  await expect(throneArt).toHaveAttribute("aria-hidden", "true");
  await expect(throneArt).toHaveAttribute("src", "/assets/art/items/izzy-trono-gelo.webp");
  const reference = page.locator("#worldOfficialArt");
  await reference.locator("summary").click();
  const mapReference = reference.locator("img");
  await mapReference.scrollIntoViewIfNeeded();
  await expect(mapReference).toHaveAttribute("src", "/assets/art/maps/izzy-mapa-mundial-oficial.webp");
  await expect.poll(() => mapReference.evaluate(img => img.naturalWidth)).toBe(1536);
  await reference.locator("summary").click();
  await expect.poll(readPositions).toMatchObject({home:"50%","1":"32%","2":"58.1%","3":"59%"});
  await throne.scrollIntoViewIfNeeded();
  await expect.poll(() => throneArt.evaluate(img => img.getBoundingClientRect().width)).toBeGreaterThan(40);
  await expect(throne.locator("small")).toHaveText("Trono de Gelo");
  await throne.screenshot({path:"test-results/visual-preview/izzy-trono-mapa-2d.png"});
  await throne.click();
  await expect(throne).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#territoryDetails img.territory-throne-art--gelo")).toBeVisible();
  const imperial = page.locator("#territoryDetails img.imperial-throne-image");
  await imperial.scrollIntoViewIfNeeded();
  await expect(imperial).toHaveAttribute("src", "/assets/art/castle/izzy-trono-imperial.webp");
  await expect.poll(() => imperial.evaluate(img => img.naturalWidth)).toBe(1024);
  await expect(page.locator("#territoryDetails")).toContainText("Trono de Gelo de Eldoria · X 0 · Z 0");
  await expect(page.locator("#territoryDetails")).toContainText("aguardando homologação");
  await expect(page.locator("#throneAssault")).toBeDisabled();
  // WebGL draws the sanctuary itself. Verify the CSS branch no longer overlays
  // a second illustration while the interactive nameplate remains visible.
  await page.locator("#worldMap").evaluate(map => {
    map.classList.add("map-3d-ready");
    map.classList.remove("map-3d-fallback");
  });
  await expect(throneArt).toBeHidden();
  await expect(throne.locator("small")).toBeVisible();

  await expect(page.locator(".tactical-march")).toHaveAttribute("data-x","10");
  await expect(page.locator(".tactical-march")).toHaveAttribute("data-z","10");
});

test("formation preserves manual tier choices, capacity and one dispatch per confirmation",async({page})=>{
  const actions=[];
  await page.addInitScript(()=>{
    localStorage.setItem("coi_game_token","formation-test");
    localStorage.setItem("coi_graphics_preference","2d");
  });
  const state={
    kingdom:{id:1,kingdom_name:"Izzy",map_x:0,map_z:0},player:{name:"QA"},marches:[],queues:[],
    territories:[{id:1,name:"Bosque QA",x:1,z:1,terrain:"forest",resource_type:"wood",resource_rate:90}],
    marchCapacity:{maximum:48},marchSlots:{available:1,active:0,max:1},
    troops:[{unit_type:"militia",tier:1,quantity:37},{unit_type:"archer",tier:19,quantity:16},
      {unit_type:"archer",tier:20,quantity:10},{unit_type:"invalid",tier:1,quantity:50}]
  };
  await page.route("**/api/game/state",route=>route.fulfill({json:{state}}));
  await page.route("**/api/game/action",async route=>{
    actions.push(route.request().postDataJSON());
    await route.fulfill({json:{state:{...state,marchSlots:{available:0,active:1,max:1}}}});
  });
  await page.goto("/world.html");
  const slider=page.locator("#troopSlider");
  await expect(slider).toHaveAttribute("max","48");
  await expect(page.locator("#troops input")).toHaveCount(2);
  await page.locator("#march-unit-archer-19").fill("14");
  await slider.fill("24");
  await expect(page.locator("#march-unit-archer-19")).toHaveValue("14");
  await expect(page.locator("#march-unit-militia-1")).toHaveValue("10");
  await slider.fill("48");
  await expect(page.locator("#troopSliderCount")).toHaveText("48 / 48");
  expect(actions).toHaveLength(0);
  await expect(page.locator("#gather")).toBeEnabled();
  await page.locator("#gather").evaluate(button=>{button.click();button.click()});
  await expect.poll(()=>actions).toEqual([{type:"march",targetId:1,marchType:"gather",units:{"militia:1":34,"archer:19":14}}]);
  await expect(slider).toHaveValue("0");
  await slider.fill("10");
  await expect(page.locator("#gather")).toBeDisabled();
});
