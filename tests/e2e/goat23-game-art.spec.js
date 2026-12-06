import {test,expect} from "@playwright/test";
const assets = {city:"goat23-city.webp",world:"goat23-worldmap.webp",heroes:"goat23-hero.webp",throne:"goat23-king.webp"};
async function hasArt(page, locator, id) {
  await expect(locator).toBeVisible();
  await expect(locator).toHaveCSS("background-image",new RegExp(assets[id]));
  expect(await page.evaluate(name=>new Promise(resolve=>{const img=new Image();img.onload=()=>resolve(img.naturalWidth>0);img.onerror=()=>resolve(false);img.src='/assets/brand/'+name;}),assets[id])).toBe(true);
}
test("portal art loads in the real mobile UI and throne card only appears for the throne",async({page})=>{
  await page.setViewportSize({width:360,height:760});
  await page.addInitScript(()=>{ localStorage.setItem("coi_game_token","goat23-art-test");localStorage.setItem("coi_graphics_preference","2d"); });
  await page.route("**/api/game/state",route=>route.fulfill({json:{state:{kingdom:{id:77,kingdom_name:"GOAT QA",food:2000,wood:1500,stone:1300,iron:1000,gold:500},player:{name:"QA",gems:0},troops:[],territories:[{id:10,name:"Bosque do Norte",x:-18,z:24,terrain:"forest",resource_type:"wood"},{id:11,name:"Trono Imperial",x:40,z:28,terrain:"plains",territory_kind:"throne"},{id:12,name:"Castelo do Norte",x:15,z:-22,terrain:"plains",territory_kind:"castle",castle_skin_id:2}],marches:[],queues:[]}}}));
  await page.route("**/api/game/throne/status**",route=>route.fulfill({json:{realmId:1,phase:"shield",shielded:true}}));
  await page.goto("/world.html");
  await hasArt(page,page.locator(".goat23-scene--world"),"world");
  const ground=page.locator("#mapContent canvas[data-tactical-ground]");
  await expect(ground).toHaveCount(1);
  await expect(ground).toBeVisible();
  expect(await ground.evaluate(c=>{
    const ctx=c.getContext("2d");
    const pixels=ctx.getImageData(0,0,c.width,c.height).data;
    const colors=new Set();
    for(let i=0;i<pixels.length;i+=64)colors.add(pixels[i]+","+pixels[i+1]+","+pixels[i+2]);
    return colors.size;
  })).toBeGreaterThan(40);
  const home=page.locator("#worldMap .map-center");
  const rival=page.getByRole("button",{name:/Castelo do Norte/});
  await expect(home).toBeVisible();
  await expect.poll(async()=>{
    const a=await home.boundingBox(),b=await rival.boundingBox();
    if(!a||!b)return Infinity;
    return Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))
      *Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y));
  }).toBeLessThanOrEqual(1);
  await page.locator("#worldMap").screenshot({path:"test-results/visual-preview/goat23-mapa-terreno-360.png"});
  const minimap=page.getByRole("button",{name:/Minimapa do setor carregado/});
  await minimap.click({position:{x:30,y:25}});
  await expect(page.locator("#mapScale")).toHaveText("200%");
  await page.locator("#mapZoomPreset").selectOption("1");
  await minimap.press("Enter");
  await expect(page.locator("#mapScale")).toHaveText("200%");
  await page.locator("#mapZoomPreset").selectOption("1");

  await expect(page.locator(".goat23-scene--throne")).toHaveCount(0);
  await page.locator(".territory-pin.throne").click();
  await hasArt(page,page.locator(".goat23-scene--throne"),"throne");
  await expect(page.locator("#throneAssault")).toBeDisabled();
  await page.locator(".goat23-scene--throne").screenshot({path:"test-results/visual-preview/goat23-trono-360.png"});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(361);
  await page.getByRole("button",{name:/Castelo do Norte/}).click();
  await expect(page.locator(".goat23-target-castle-art use")).toHaveAttribute("href","/assets/art/skins/castle-previews.svg#castle-2");
  expect(await page.locator(".goat23-target-castle-art use").evaluate(e=>e.getBBox().width)).toBeGreaterThan(0);
  await page.goto("/equipment-ui.html");
  await hasArt(page,page.locator(".goat23-scene--heroes"),"heroes");
  await hasArt(page,page.locator(".goat23-scene--skins"),"city");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(361);
  await page.locator(".goat23-scene--heroes").screenshot({path:"test-results/visual-preview/goat23-herois-360.png"});
});
