import { test, expect } from "@playwright/test";

const SESSION_TOKEN = "playwright-events-fixture-session";

test("hub de oito eventos funciona em viewport Android estreito e identifica prêmios previstos", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.addInitScript(token => {
    window.localStorage.setItem("coi_game_token", token);
  }, SESSION_TOKEN);

  await page.route("**/api/game/state", route => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ state: { troops: [], inventoryItems: [] } })
  }));
  await page.route("**/api/game/event", route => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      event: { status: "active", boss_hp_remaining: 9000000000, boss_hp_total: 12000000000 },
      participant: { score: 0, attacks: 0, troops_lost: 0, rank: null },
      leaderboard: []
    })
  }));
  await page.route("**/api/config/valhalla", route => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ active: false, dailyRunesReward: 100 })
  }));

  await page.goto("/events.html");
  await expect(page.locator("#worldEventGrid .world-event-card")).toHaveCount(8);
  const plannedGroup = page.locator("#worldEventGrid details.world-event-planned-group");
  const winterCard = plannedGroup.locator('[data-event-key="festa_luzes_inverno"]');
  await expect(plannedGroup.locator("summary")).toContainText("Em breve");
  await expect(plannedGroup).toHaveJSProperty("open", false);
  await expect(winterCard).toBeHidden();
  await plannedGroup.locator("summary").click();
  await expect(plannedGroup).toHaveJSProperty("open", true);
  await expect(winterCard).toBeVisible();
  await expect(plannedGroup.locator('[data-event-key="shiva"]')).toBeVisible();
  await expect(page.locator('[data-event-key="angel_of_death"] .world-event-status')).toHaveText("Em andamento");
  await expect(page.locator('[data-event-key="valhalla"] .world-event-status')).toHaveText("Desativado no servidor");
  await expect(page.locator('[data-event-key="shiva"]')).toContainText("Prévia de prêmios");
  await expect(page.locator('[data-event-key="khali"]')).toContainText("Prévia de prêmios");
  await expect(page.locator('[data-event-key="shiva"] .world-event-action')).toContainText("Integração em preparação");
  await expect(page.locator("#attack")).toBeDisabled();

  const imageResults = await page.locator(".world-event-art").evaluateAll(async images => {
    const results = [];
    for (const image of images) {
      image.loading = "eager";
      try { await image.decode(); } catch { /* checked below */ }
      results.push({ complete: image.complete, naturalWidth: image.naturalWidth });
    }
    return results;
  });
  const layout = await page.evaluate(() => ({
    width: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    cardCount: document.querySelectorAll(".world-event-card").length
  }));
  const missingImages = imageResults.filter(image => !image.complete || image.naturalWidth === 0).length;
  expect(layout.documentWidth).toBeLessThanOrEqual(layout.width + 1);
  expect(layout.cardCount).toBe(8);
  expect(missingImages).toBe(0);
});

test("calendário diário aparece apenas quando o servidor o fornece e anuncia o bônus ativo",async({page})=>{
 await page.setViewportSize({width:360,height:780});
 await page.addInitScript(token=>localStorage.setItem("coi_game_token",token),SESSION_TOKEN);
 await page.route("**/api/game/state",route=>route.fulfill({json:{state:{troops:[],inventoryItems:[]}}}));
 await page.route("**/api/config/valhalla",route=>route.fulfill({json:{active:false}}));
 const event={name:"Ascensão Militar",instanceKey:"ascensao_militar:2026-12-28",objective:"training_completed",startsAt:"2026-12-28T00:00:00Z",endsAt:"2026-12-29T00:00:00Z",attackBonusPercent:3};
 let enabled=true, progress="pending";
 await page.route("**/api/game/event",route=>route.fulfill({json:{event:null,participant:null,leaderboard:[],...(enabled?{dailyCalendar:{current:event,upcoming:[],progress:{instanceKey:event.instanceKey,status:progress},rewardsEnabled:false,combatBonusesEnabled:true}}:{})}}));
 await page.goto("/events.html");
 const calendar=page.locator("#dailyEventCalendar");
 await expect(calendar).toBeVisible();
 await expect(calendar).toContainText("Ascensão Militar");
 await expect(calendar).toContainText("+3%");
 await expect(calendar).toContainText("Concluir treinamentos de tropas");
 await expect(calendar).toContainText("21h em Brasília");
 await calendar.locator("h2").evaluate(el=>el.dataset.stable="yes");
 await page.locator("#refresh").click();
 await expect(calendar.locator("h2")).toHaveAttribute("data-stable","yes");
 await expect(calendar).toContainText("vale bônus de ataque em PvE");
 await expect(calendar).toContainText("Objetivo em andamento.");
 progress="completed";
 await page.locator("#refresh").click();
 await expect(calendar).toContainText("Objetivo concluído no servidor.");
 await expect(page.locator("#worldEventGrid .world-event-card")).toHaveCount(8);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 enabled=false;
 await page.locator("#refresh").click();
 await expect(calendar).toBeHidden();
});


test("calendário não apresenta progresso antigo como atual após falha e recupera o novo ciclo do servidor",async({page})=>{
 await page.setViewportSize({width:360,height:780});
 await page.addInitScript(token=>localStorage.setItem("coi_game_token",token),SESSION_TOKEN);
 await page.route("**/api/game/state",route=>route.fulfill({json:{state:{troops:[],inventoryItems:[]}}}));
 await page.route("**/api/config/valhalla",route=>route.fulfill({json:{active:false}}));
 const monday={name:"Ascensão Militar",instanceKey:"ascensao_militar:2026-12-28",objective:"training_completed",startsAt:"2026-12-28T00:00:00Z",endsAt:"2026-12-29T00:00:00Z",attackBonusPercent:3};
 const tuesday={name:"Caçada Imperial",instanceKey:"cacada_imperial:2026-12-29",objective:"monster_defeated",startsAt:"2026-12-29T00:00:00Z",endsAt:"2026-12-30T00:00:00Z",attackBonusPercent:5};
 let current=monday, offline=false, progress="completed";
 await page.route("**/api/game/event",route=>offline?route.fulfill({status:503,json:{error:"Servidor indisponível"}}):route.fulfill({json:{event:null,participant:null,leaderboard:[],dailyCalendar:{current,upcoming:[],progress:{instanceKey:current.instanceKey,status:progress},rewardsEnabled:false,combatBonusesEnabled:true}}}));
 await page.goto("/events.html");
 const calendar=page.locator("#dailyEventCalendar");
 await expect(calendar).toContainText("Objetivo concluído no servidor.");
 offline=true;
 await page.locator("#refresh").click();
 await expect(calendar.getByRole("status")).toContainText("Calendário desatualizado");
 await expect(calendar).toContainText("Último evento confirmado");
 await expect(calendar).not.toContainText("Objetivo concluído no servidor.");
 current=tuesday;progress="pending";offline=false;
 await page.locator("#refresh").click();
 await expect(calendar).toContainText("Caçada Imperial");
 await expect(calendar).toContainText("Evento atual");
 await expect(calendar).toContainText("Objetivo em andamento.");
 await expect(calendar.getByRole("status")).toHaveCount(0);
 await expect(calendar).not.toContainText("Ascensão Militar");
});

test("atualização de tropas limita a seleção e remove unidades indisponíveis",async({page})=>{
 await page.setViewportSize({width:360,height:780});
 await page.addInitScript(token=>localStorage.setItem("coi_game_token",token),SESSION_TOKEN);
 let troops=[{unit_type:"militia",tier:1,quantity:10}];
 await page.route("**/api/game/state",route=>route.fulfill({json:{state:{player:{player_id:"selection-fixture"},troops,inventoryItems:[]}}}));
 await page.route("**/api/game/event",route=>route.fulfill({json:{event:{id:1,status:"active",boss_hp_remaining:900,boss_hp_total:1000,starts_at:"2026-12-25T21:00:00Z",ends_at:"2026-12-28T03:00:00Z"},participant:null,leaderboard:[]}}));
 await page.route("**/api/config/valhalla",route=>route.fulfill({json:{active:false}}));
 await page.goto("/events.html");
 const field=page.getByRole("spinbutton",{name:"Quantidade de Milícia nível 1"});
 await field.fill("8");
 await expect(page.locator("#attack")).toBeEnabled();
 troops=[{unit_type:"militia",tier:1,quantity:3}];
 await page.locator("#refresh").click();
 await expect(field).toHaveValue("3");
 await expect(page.locator("#attack")).toBeEnabled();
 troops=[];
 await page.locator("#refresh").click();
 await expect(field).toHaveCount(0);
 await expect(page.locator("#attack")).toBeDisabled();
 troops=[{unit_type:"militia",tier:1,quantity:10}];
 await page.locator("#refresh").click();
 await expect(field).toHaveValue("0");
 await expect(page.locator("#attack")).toBeDisabled();
});


test("tentativa pendente pertence à conta original, inclusive após troca de sessão",async({page})=>{
 await page.addInitScript(()=>{if(!localStorage.getItem("coi_game_token"))localStorage.setItem("coi_game_token","session-A");});
 const attacks=[];
 await page.route("**/api/game/state",route=>{
  const owner=route.request().headers().authorization==="Bearer session-B"?"player-B":"player-A";
  return route.fulfill({json:{state:{player:{player_id:owner},troops:[{unit_type:"militia",tier:1,quantity:10}],inventoryItems:[]}}});
 });
 await page.route("**/api/game/event",route=>route.fulfill({json:{event:{id:7,status:"active",boss_hp_remaining:900,boss_hp_total:1000,starts_at:"2026-12-25T21:00:00Z",ends_at:"2026-12-28T03:00:00Z"},participant:null,leaderboard:[]}}));
 await page.route("**/api/config/valhalla",route=>route.fulfill({json:{active:false}}));
 await page.route("**/api/game/event/attack",route=>{
  attacks.push({auth:route.request().headers().authorization,body:route.request().postDataJSON()});
  if(attacks.length===1)return route.abort();
  return route.fulfill({json:{damage:5,troopsLost:0,losses:{}}});
 });
 page.on("dialog",dialog=>dialog.accept());
 await page.goto("/events.html");
 await page.getByRole("spinbutton",{name:"Quantidade de Milícia nível 1"}).fill("4");
 await page.locator("#attack").click();
 await expect.poll(()=>attacks.length).toBe(1);
 await expect(page.locator("#attack")).toBeEnabled();
 await page.evaluate(()=>localStorage.setItem("coi_game_token","session-B"));
 await page.reload();
 await expect(page.locator("#message")).toContainText("Não será reenviada");
 await expect(page.locator("#attack")).toBeDisabled();
 await page.locator("#attack").evaluate(button=>button.dispatchEvent(new Event("click")));
 expect(attacks).toHaveLength(1);
 await page.evaluate(()=>localStorage.setItem("coi_game_token","rotated-session-A"));
 await page.reload();
 await expect(page.locator("#attack")).toHaveText(/REENVIAR ATAQUE PENDENTE/);
 await expect(page.locator("#attack")).toBeEnabled();
 await page.locator("#attack").click();
 await expect.poll(()=>attacks.length).toBe(2);
 expect(attacks[1].auth).toBe("Bearer rotated-session-A");
 expect(attacks[1].body).toEqual(attacks[0].body);
 await expect(page.locator("#message")).toContainText("Dano: 5");
});

test("ataque sem resposta libera interface e mantém a mesma tentativa para reenvio explícito",async({page})=>{
 await page.clock.install();
 await page.addInitScript(token=>{
  localStorage.setItem("coi_game_token",token);
  const originalFetch=window.fetch.bind(window);
  window.__timeoutAttackBodies=[];
  window.fetch=(url,options)=>{
   if(typeof url==="string"&&url.endsWith("/api/game/event/attack")){
    window.__timeoutAttackBodies.push(JSON.parse(options.body));
    if(window.__timeoutAttackBodies.length===1)return new Promise((_,reject)=>{
     options.signal.addEventListener("abort",()=>reject(new DOMException("Aborted","AbortError")),{once:true});
    });
   }
   return originalFetch(url,options);
  };
 },SESSION_TOKEN);
 await page.route("**/api/game/state",route=>route.fulfill({json:{state:{player:{player_id:"timeout-fixture"},troops:[{unit_type:"militia",tier:1,quantity:10}],inventoryItems:[]}}}));
 await page.route("**/api/game/event",route=>route.fulfill({json:{event:{id:7,status:"active",boss_hp_remaining:900,boss_hp_total:1000,starts_at:"2026-12-25T21:00:00Z",ends_at:"2026-12-28T03:00:00Z"},participant:null,leaderboard:[]}}));
 await page.route("**/api/config/valhalla",route=>route.fulfill({json:{active:false}}));
 const retries=[];
 await page.route("**/api/game/event/attack",route=>{
  retries.push(route.request().postDataJSON());
  return route.fulfill({json:{damage:5,troopsLost:0,losses:{}}});
 });
 page.on("dialog",dialog=>dialog.accept());
 await page.goto("/events.html");
 await page.getByRole("spinbutton",{name:"Quantidade de Milícia nível 1"}).fill("4");
 await page.locator("#attack").click();
 await expect.poll(()=>page.evaluate(()=>window.__timeoutAttackBodies.length)).toBe(1);
 await expect(page.locator("#attack")).toBeDisabled();
 await page.clock.fastForward(15001);
 await expect(page.locator("#message")).toContainText("Tempo limite de resposta do servidor");
 await expect(page.locator("#attack")).toBeEnabled();
 await expect(page.locator("#attack")).toHaveText(/REENVIAR ATAQUE PENDENTE/);
 expect(retries).toHaveLength(0);
 const first=await page.evaluate(()=>window.__timeoutAttackBodies[0]);
 await page.locator("#attack").click();
 await expect.poll(()=>retries.length).toBe(1);
 expect(retries[0]).toEqual(first);
 await expect(page.locator("#message")).toContainText("Dano: 5");
});

test("falha no catálogo opcional não impede atualização do placar após ataque confirmado",async({page})=>{
 await page.addInitScript(token=>localStorage.setItem("coi_game_token",token),SESSION_TOKEN);
 let score=0;
 await page.route("**/api/game/state",route=>route.fulfill({json:{state:{player:{player_id:"score-fixture"},troops:[{unit_type:"militia",tier:1,quantity:10}],inventoryItems:[]}}}));
 await page.route("**/api/game/event",route=>route.fulfill({json:{event:{id:7,status:"active",boss_hp_remaining:900,boss_hp_total:1000,starts_at:"2026-12-25T21:00:00Z",ends_at:"2026-12-28T03:00:00Z"},participant:{score,attacks:score?1:0,troops_lost:0},leaderboard:[]}}));
 await page.route("**/api/config/valhalla",route=>route.fulfill({status:503,json:{error:"Catálogo indisponível"}}));
 await page.route("**/api/game/event/attack",route=>{
  score=5;
  return route.fulfill({json:{damage:5,troopsLost:0,losses:{}}});
 });
 page.on("dialog",dialog=>dialog.accept());
 await page.goto("/events.html");
 await page.getByRole("spinbutton",{name:"Quantidade de Milícia nível 1"}).fill("4");
 await page.locator("#attack").click();
 await expect(page.locator("#myScore")).toHaveText("5");
 await expect(page.locator("#message")).toContainText("Dano: 5");
 await expect(page.locator("#attack")).toBeDisabled();
});
