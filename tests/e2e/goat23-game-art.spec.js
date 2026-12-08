import {test,expect} from "@playwright/test";
const assets = {city:"goat23-city.webp",world:"goat23-worldmap.webp",heroes:"goat23-hero.webp",throne:"goat23-king.webp"};
async function hasArt(page, locator, id) {
  await expect(locator).toBeVisible();
  await expect(locator).toHaveCSS("background-image",new RegExp(assets[id]));
  expect(await page.evaluate(name=>new Promise(resolve=>{const img=new Image();img.onload=()=>resolve(img.naturalWidth>0);img.onerror=()=>resolve(false);img.src='/assets/brand/'+name;}),assets[id])).toBe(true);
}
// Keep the same loaded-state assertions at all supported mobile widths.
for (const [width,height] of [[360,760],[390,844],[430,932]]) {
test(`portal art loads in the real mobile UI and throne card only appears for the throne (${width}px)`,async({page})=>{
  await page.setViewportSize({width,height});
  await page.addInitScript(()=>{ localStorage.setItem("coi_game_token","goat23-art-test");localStorage.setItem("coi_graphics_preference","2d"); });
  // Synthetic QA state: exercises the actual renderers, not live player data.
  const kael={hero_key:"kael_sunwarden",name:"Kael",title:"Guardião do Sol",rarity:"blue",rarity_label:"Azul · Raro",level:1,max_level:50,stars:1,max_stars:6,fragments:0,fragments_to_next:10,stats:{hp:1400,attack:250,defense:180,speed:64},combat_bonuses:{attackPercent:0.99,defensePercent:0.77,healthPercent:0.45,criticalChancePercent:0.07},skill:"Lâmina Solar",skill_description:"Golpe de luz que fortalece a linha de frente",skill_power:2.1,portrait_symbol:"kael",portrait_alt:"Kael — Guardião do Sol"};
  const merlin={...kael,hero_key:"merlin_arquimago",name:"Merlin",title:"O Arquimago Supremo",rarity:"purple",rarity_label:"Roxo · Épico",max_level:70,max_stars:7,stats:{hp:2800,attack:650,defense:250,speed:65},combat_bonuses:{attackPercent:0.99,defensePercent:0.23,healthPercent:0.23,criticalChancePercent:0.45},skill:"Meteoro Ancestral",skill_description:"Invoca destruição dos céus",skill_power:5,portrait_symbol:"mage",portrait_webp:"/assets/art/heroes/merlin_arquimago.webp",portrait_alt:"Merlin — O Arquimago Supremo"};
  await page.route("**/api/game/state",route=>route.fulfill({json:{state:{
    kingdom:{id:77,kingdom_name:"GOAT QA",food:20000,wood:15000,stone:1300,iron:1000,gold:15000,castle_level:20,map_x:0,map_z:0},
    player:{name:"QA",gems:1000},alliance:{tag:"QA"},troops:[],territories:[
      {id:10,name:"Bosque do Norte",x:-18,z:24,terrain:"forest",resource_type:"wood"},
      {id:11,name:"Trono Imperial",x:40,z:28,terrain:"plains",territory_kind:"throne"},
      {id:12,name:"Cidadela do Lago",x:19,z:12,terrain:"plains",territory_kind:"castle",castle_level:20,owner_kingdom_id:78,alliance_tag:"QA"},
      {id:13,name:"Fortaleza Rival",x:-25,z:-14,terrain:"plains",territory_kind:"castle",castle_level:30,owner_kingdom_id:79,alliance_tag:"RIVAL"}
    ],marches:[{id:1,march_type:"attack",status:"marching",started_at:new Date(Date.now()-60000).toISOString(),arrives_at:new Date(Date.now()+600000).toISOString(),target_territory_id:13,units_json:"{}"}],queues:[],heroInventory:[kael,merlin],equipment:[],heroes:[],heroEquipment:[],
    shop:{cycle:100,serverTime:Date.now(),refreshAt:Date.now()+3600000,items:{},exchangeOffers:[],inventory:[],
      offers:[{id:"food_large",name:"Celeiro Real",price:7000,currency:"gold",stock:2,originalPrice:10000,discount:30}]},
    heroShop:{offers:[{id:"hero_frag_kael_sunwarden",heroKey:"kael_sunwarden",name:"Kael · Guardião do Sol",rarity:"purple",stars:2,fragments:12,quantity:5,costs:{gold:14500,food:18000},stock:1,description:"Fragmentos para evoluir este herói"}]}
  }}}));
  await page.route("**/api/game/world-monsters",route=>route.fulfill({json:{
    enabled:true,combatEnabled:true,progress:{energy:10,maxEnergy:20,unlockedLevel:1,energyCosts:{1:2,3:6},recoverySeconds:60},
    monsters:[{id:1,monster_key:"ash_wolf",name:"Lobo das Cinzas",level:1,x:-12,z:24,hp:120,max_hp:240},
      {id:2,monster_key:"iron_boar",name:"Javali de Ferro",level:3,x:22,z:-8,hp:720,max_hp:720}]
  }}));
  await page.route("**/api/game/throne/status**",route=>route.fulfill({json:{realmId:1,phase:"shield",shielded:true}}));
  await page.goto("/world.html");
  await hasArt(page,page.locator(".goat23-scene--world"),"world");
  await expect(page.locator(".goat23-scene--throne")).toHaveCount(0);
  await expect(page.locator(".map-center")).toBeVisible();
  await expect(page.getByRole("button",{name:/Bosque do Norte/})).toBeVisible();
  const rival=page.getByRole("button",{name:/Fortaleza Rival/});
  const citadel=page.getByRole("button",{name:/Cidadela do Lago/});
  await expect(citadel.locator(".territory-castle-art use")).toHaveAttribute("href","/assets/art/buildings/icons.svg#castle-stage-3");
  await expect(rival.locator(".territory-castle-art use")).toHaveAttribute("href","/assets/art/buildings/icons.svg#castle-stage-4");
  // Low-memory 2D devices show the same authoritative levels as the 3D map.
  await expect(citadel).toHaveClass(/\bally\b/);
  await expect(citadel).toHaveAttribute("aria-label",/Reino aliado/);
  await expect(rival).toHaveClass(/\benemy\b/);
  await expect(rival.locator(".territory-castle-fire")).toBeVisible();
  await expect(rival).toHaveAttribute("aria-label",/ataque a caminho/);
  await expect(citadel.locator(".territory-castle-fire")).toHaveCount(0);
  for (const [castle,level,roman] of [[citadel,"20","XX"],[rival,"30","XXX"]]) {
    const badge=castle.locator(".territory-castle-level");
    await expect(badge).toBeVisible();
    await expect(badge).toHaveText(roman);
    await expect(castle).toHaveAttribute("aria-label",new RegExp("nível "+level+"(?:, ataque a caminho)?$"));
    expect(await badge.evaluate(node=>getComputedStyle(node).pointerEvents)).toBe("none");
    await castle.click({trial:true});
  }
  await expect(page.locator(".world-monster-pin[data-monster-id='1'] use")).toHaveAttribute("href","/assets/art/eldoria/monsters.svg#ash_wolf");
  await expect(page.locator(".world-monster-pin[data-monster-id='2']")).toBeVisible();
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
  await page.locator("#worldMap").screenshot({path:`test-results/visual-preview/goat23-mapa-povoado-fixture-${width}.png`,animations:"disabled"});
  for (const pin of [
    page.getByRole("button",{name:/Bosque do Norte/}),
    page.locator(".world-monster-pin[data-monster-id='1']"),
    page.locator(".world-monster-pin[data-monster-id='2']"),
  ]) await pin.click({trial:true});
  // Tap the badge itself: the castle must still receive the input and select.
  for (const castle of [citadel,rival]) {
    const badge=castle.locator(".territory-castle-level");
    const markerBox=await castle.boundingBox(), badgeBox=await badge.boundingBox();
    expect(markerBox).not.toBeNull();
    expect(badgeBox).not.toBeNull();
    expect(badgeBox.x).toBeGreaterThanOrEqual(markerBox.x);
    expect(badgeBox.y).toBeGreaterThanOrEqual(markerBox.y);
    expect(badgeBox.x+badgeBox.width).toBeLessThanOrEqual(markerBox.x+markerBox.width+0.5);
    expect(badgeBox.y+badgeBox.height).toBeLessThanOrEqual(markerBox.y+markerBox.height+0.5);
    await page.touchscreen.tap(badgeBox.x+badgeBox.width/2,badgeBox.y+badgeBox.height/2);
    await expect(castle).toHaveAttribute("aria-pressed","true");
  }
  await page.locator(".territory-pin.throne").click();
  await hasArt(page,page.locator(".goat23-scene--throne"),"throne");
  await expect(page.locator("#throneAssault")).toBeDisabled();
  await page.locator(".goat23-scene--throne").screenshot({path:`test-results/visual-preview/goat23-trono-${width}.png`});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
  await page.goto("/equipment-ui.html");
  await hasArt(page,page.locator(".goat23-scene--heroes"),"heroes");
  await hasArt(page,page.locator(".goat23-scene--skins"),"city");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
  const roster=page.locator("#hero-roster-grid");
  await expect(roster.locator(".hero-roster-card")).toHaveCount(2);
  await expect(roster.locator(".hero-roster-name")).toHaveText(["Kael","Merlin"]);
  await expect(roster.locator(".hero-roster-portrait use").first()).toHaveAttribute("href",/portraits\.svg#kael$/);
  const merlinArt=roster.locator("img.hero-roster-portrait");
  await expect(merlinArt).toHaveAttribute("src","/assets/art/heroes/merlin_arquimago.webp");
  await merlinArt.scrollIntoViewIfNeeded();
  await expect.poll(()=>merlinArt.evaluate(img=>img.complete&&img.naturalWidth>0)).toBe(true);
  await roster.screenshot({path:`test-results/visual-preview/goat23-herois-carregados-fixture-${width}.png`,animations:"disabled"});
  await page.goto("/market.html");
  await expect(page.locator("#market-status")).toContainText("Mercado sincronizado");
  await expect(page.locator("#merchant-specials article").filter({hasText:"Celeiro Real"})).toContainText("7.000 ouro");
  await expect(page.locator("#merchant-specials article").filter({hasText:"Celeiro Real"}).locator(".market-resource-icon use")).toHaveAttribute("href","/assets/art/eldoria/hud.svg#resource-food");
  await expect(page.locator("#hero-offers .market-portrait use")).toHaveAttribute("href","/assets/art/heroes/portraits.svg#kael");
  await expect(page.getByText("Kael · Guardião do Sol")).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
  await page.locator("#merchant-specials").screenshot({path:`test-results/visual-preview/goat23-mercador-carregado-fixture-${width}.png`,animations:"disabled"});
  await page.locator("#hero-offers").screenshot({path:`test-results/visual-preview/goat23-loja-herois-fixture-${width}.png`,animations:"disabled"});
});
}
