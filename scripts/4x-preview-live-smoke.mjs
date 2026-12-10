// Exercita o Worker real contra D1 Preview, nunca o banco de producao.
// Somente utilizado no workflow de homologacao com Wrangler dev --remote.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {randomUUID} from "node:crypto";
import {assertBothPreviewExpeditions} from "./preview-expedition-evidence.mjs";
const config=JSON.parse(await readFile(process.env.STAGING_CONFIG_PATH||"wrangler.4x-smoke.generated.jsonc","utf8"));
const PREVIEW_ID="6674c0ac-3636-4e57-bff8-23cf60ab9637";
const PROD_ID="7e63af59-d9ff-4159-a9cf-b02e35b92605";
assert.equal(config.d1_databases?.length,1,"Exactly one isolated D1 binding is required");
assert.equal(config.d1_databases?.[0]?.binding,"DB");
assert.equal(config.d1_databases?.[0]?.database_id,PREVIEW_ID);
assert.notEqual(config.d1_databases?.[0]?.database_id,PROD_ID);
assert.equal(config.vars?.ENVIRONMENT,"preview");
assert.equal(config.workers_dev,false);
assert.deepEqual(config.triggers?.crons,[]);
for(const flag of ["COMMERCIAL_SALES_ENABLED","MP_PAYMENTS_ENABLED","NUBANK_PIX_ENABLED","PAYMENTS_LIVE_ENABLED"]){
  assert.equal(config.vars?.[flag],"false",flag+" must remain disabled");
}
assert.equal(config.vars?.GAME_4X_SYSTEMS_ENABLED,"true");
assert.equal(config.name,"clash-of-izzy-4x-api-smoke");
const account=process.env.CLOUDFLARE_ACCOUNT_ID;
const cloudToken=process.env.CLOUDFLARE_API_TOKEN;
assert.match(account||"",/^[0-9a-fA-F]{32}$/);
assert.ok(cloudToken?.length>10);
const cloudUrl=`https://api.cloudflare.com/client/v4/accounts/${account}/d1/database/${PREVIEW_ID}/query`;
async function db(sql,params=[]){
  assert.ok(/^\s*(SELECT|UPDATE|DELETE)\b/i.test(sql),"D1 smoke statement denied");
  const response=await fetch(cloudUrl,{method:"POST",headers:{
    Authorization:"Bearer "+cloudToken,"Content-Type":"application/json"
  },body:JSON.stringify({sql,params}),signal:AbortSignal.timeout(30000)});
  const value=await response.json();
  assert.equal(value.success,true,"Cloudflare Preview D1 rejected synthetic test SQL");
  return value.result?.[0]?.results||[];
}
const gameUrl=process.env.GAME_SMOKE_BASE||"http://127.0.0.1:8787";
assert.match(gameUrl,/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}$/,"Only the loopback Preview tunnel may receive test traffic");
let playerId=null,kingdomId=null,gameToken=null;
const expeditionFixtures=[];
let peer=null;
const actions=[];
async function game(path,method="GET",body=null,token=gameToken){
  const headers={"accept":"application/json"};
  if(method==="POST")headers["content-type"]="application/json";
  if(token)headers.authorization="Bearer "+token;
  const response=await fetch(gameUrl+path,{method,headers,redirect:"error",
    body:body===null?undefined:JSON.stringify(body),signal:AbortSignal.timeout(55000)});
  let data;try{data=await response.json()}catch{data={error:"invalid json"}}
  return {status:response.status,data};
}
const report=(name,ok)=>{actions.push(name);assert.ok(ok,name);console.log("PASS_4X_SMOKE="+name);};
try{
  const before=await db("SELECT COUNT(*) AS n FROM players");
  assert.equal(Number(before[0]?.n),0,"Preview is not isolated: players already exist");
  const created=await game("/api/game/start","POST",{});
  assert.equal(created.status,201,"Preview game/start failed: "+JSON.stringify(created.data?.error));
  gameToken=created.data?.token;playerId=created.data?.state?.player?.player_id;
  assert.match(playerId||"",/^izzy_[a-f0-9]{32}$/);
  assert.ok(typeof gameToken==="string"&&gameToken.length>20);
  report("synthetic-game-start",true);
  const owned=await db("SELECT id FROM kingdoms WHERE player_id=(SELECT id FROM players WHERE player_id=?)",[playerId]);
  assert.equal(owned.length,1);
  kingdomId=Number(owned[0].id);
  assert.ok(Number.isSafeInteger(kingdomId)&&kingdomId>0);
  let state=created.data.state;
  report("4x-state-enabled",state?.advanced4xEnabled===true&&state.playerProgression?.phase==="P1"&&state.castleVip);
  const catalog=state.defenseCatalog;
  assert.equal(catalog.tower.width,2);
  const initialDefense=await game("/api/game/action","POST",{type:"city_defense_place",defense:"tower",gridX:20,gridZ:20});
  report("server-denies-tower-before-castle-5",initialDefense.status===409);
  await db("UPDATE kingdoms SET castle_level=7 WHERE id=?",[kingdomId]);
  await db("UPDATE kingdom_buildings SET level=7 WHERE kingdom_id=? AND building_type='castle'",[kingdomId]);
  state=(await game("/api/game/state")).data.state;
  const beforeWood=Number(state.kingdom.wood);
  const beforeStone=Number(state.kingdom.stone);
  const beforeTowerPower=Number(state.kingdom.defense_power);
  const placed=await game("/api/game/action","POST",{type:"city_defense_place",defense:"tower",gridX:20,gridZ:20});
  assert.equal(placed.status,200,JSON.stringify(placed.data?.error));
  report("tower-in-preview-d1",placed.data.state?.cityDefenses?.some(d=>d.defense_type==="tower"&&d.grid_x===20&&d.grid_z===20));
  state=placed.data.state;
  report("placed-tower-recalculates-defense-immediately",Number(state.kingdom.defense_power)>beforeTowerPower);
  report("server-debits-tower-cost-once",beforeWood-Number(state.kingdom.wood)===catalog.tower.wood&&
    beforeStone-Number(state.kingdom.stone)===catalog.tower.stone);
  const duplicate=await game("/api/game/action","POST",{type:"city_defense_place",defense:"trap",gridX:20,gridZ:20});
  report("overlapping-defense-rejected",duplicate.status===409);
  const afterOverlap=(await game("/api/game/state")).data.state;
  report("overlap-does-not-debit",Number(afterOverlap.kingdom.wood)===Number(state.kingdom.wood)&&
    Number(afterOverlap.kingdom.stone)===Number(state.kingdom.stone));
  const starterHero=state.heroInventory?.find(h=>h.hero_key==="kael_sunwarden");
  report("starter-hero-owned",starterHero?.type==="infantaria");
  const wronglySpecialized=await game("/api/game/action","POST",{
    type:"assign_hero_to_building",building:"mill",heroKey:"kael_sunwarden"
  });
  report("wrong-hero-specialty-rejected",wronglySpecialized.status===400);
  const beforeAssignmentPower=Number(afterOverlap.kingdom.defense_power);
  const heroAssigned=await game("/api/game/action","POST",{
    type:"assign_hero_to_defense",defense:"tower",heroKey:"kael_sunwarden"
  });
  assert.equal(heroAssigned.status,200,JSON.stringify(heroAssigned.data?.error));
  report("owned-hero-assigned-to-tower",heroAssigned.data.state?.heroes?.some(h=>
    h.hero_key==="kael_sunwarden"&&h.assigned_to==="defense:tower"));
  report("assigned-hero-raises-only-tower-defense",Number(heroAssigned.data.state?.kingdom?.defense_power)>beforeAssignmentPower);
  const repeated=await game("/api/game/action","POST",{
    type:"assign_hero_to_defense",defense:"tower",heroKey:"kael_sunwarden"
  });
  report("repeat-hero-assignment-not-stacked",repeated.status===200&&
    Number(repeated.data.state?.kingdom?.defense_power)===Number(heroAssigned.data.state?.kingdom?.defense_power));
  const unassigned=await game("/api/game/action","POST",{
    type:"unassign_hero_4x",heroKey:"kael_sunwarden"
  });
  report("hero-unassign-restores-defense",unassigned.status===200&&
    Number(unassigned.data.state?.kingdom?.defense_power)===beforeAssignmentPower);
  await db("UPDATE heroes SET level=10 WHERE kingdom_id=? AND hero_key='kael_sunwarden'",[kingdomId]);
  await db("UPDATE hero_inventory SET level=10 WHERE kingdom_id=? AND hero_key='kael_sunwarden'",[kingdomId]);
  const stagedHero=await game("/api/game/action","POST",{
    type:"assign_hero_to_defense",defense:"tower",heroKey:"kael_sunwarden"
  });
  report("hero-level-10-visible-in-4x-state",stagedHero.status===200&&
    stagedHero.data.state?.heroes?.some(h=>h.hero_key==="kael_sunwarden"&&Number(h.level)>=10));
  const mill=await game("/api/game/action","POST",{type:"industry_upgrade",industry:"mill"});
  assert.equal(mill.status,200,JSON.stringify(mill.data?.error));
  report("mill-level-2",Number(mill.data.state?.intermediateResources?.mill_level)===2);
  const preFood=Number(mill.data.state?.kingdom.food);
  await db("UPDATE kingdoms SET last_production_at=datetime('now','-1 hour') WHERE id=?",[kingdomId]);
  const produced=await game("/api/game/state");
  assert.equal(produced.status,200,JSON.stringify(produced.data?.error));
  const food=Number(produced.data.state?.kingdom.food);
  report("wheat-to-flour-to-food",food-preFood>=11&&food-preFood<=13);
  const again=await game("/api/game/state");
  report("second-tick-no-duplicated-food",Number(again.data.state?.kingdom.food)-food<=1);
  const queued=await game("/api/game/action","POST",{type:"upgrade",building:"farm"});
  assert.equal(queued.status,200,JSON.stringify(queued.data?.error));
  const rows=await db("SELECT id FROM kingdom_queues WHERE kingdom_id=? AND queue_type='construction' AND target_key='farm' AND status='running'",[kingdomId]);
  assert.equal(rows.length,1);
  await db("UPDATE kingdom_queues SET started_at=datetime('now','-120 minutes'),completes_at=datetime('now','-60 minutes') WHERE id=?",[rows[0].id]);
  const completed=await game("/api/game/state");
  assert.equal(completed.status,200,JSON.stringify(completed.data?.error));
  const xp=Number(completed.data.state?.playerProgression?.xp||0);
  report("legitimate-completion-grants-xp",xp>=200);
  const replay=await game("/api/game/state");
  report("xp-idempotent-after-repeat",Number(replay.data.state?.playerProgression?.xp||0)===xp);
  const vip=replay.data.state.castleVip;
  report("legacy-vip-preserved",vip&&Number(vip.level||0)===0);
  if(process.env.RUN_4X_BROWSER_SMOKE==="true"){
    const {chromium}=await import("@playwright/test");
    const {mkdir}=await import("node:fs/promises");
    const browser=await chromium.launch({headless:true});
    try{
      const context=await browser.newContext({viewport:{width:390,height:844},
        deviceScaleFactor:2,isMobile:true,hasTouch:true});
      await context.addInitScript(token=>{
        localStorage.setItem("coi_game_token",token);
        sessionStorage.setItem("coi_game_token",token);
      },gameToken);
      const page=await context.newPage();
      const jsErrors=[];
      page.on("pageerror",error=>jsErrors.push(String(error.message||error)));
      await page.goto(gameUrl+"/kingdom.html",{waitUntil:"domcontentloaded",timeout:60000});
      const panel=page.locator("#coiFourXPanel");
      await panel.waitFor({state:"visible",timeout:60000});
      const fourX=await page.evaluate(()=>window.__coiCityLayoutState?.()?.advanced4xEnabled);
      report("mobile-preview-4x-panel-visible",fourX===true);
      const stock=await page.locator("#coiIndustryStock").textContent();
      report("mobile-preview-industry-stock",stock?.includes("Trigo:")&&stock?.includes("Farinha:"));
      const progression=await page.locator("#coiProgressionStatus").textContent();
      report("mobile-preview-progression",progression?.includes("P1")&&progression?.includes("XP"));
      report("mobile-preview-defense-catalog",(await page.locator("#coiDefenseType option").count())===3);
      await page.locator("#coiHeroRole").selectOption("defense:tower");
      const summary=await page.locator("#coiHeroSummary").textContent();
      report("mobile-preview-assigned-hero",summary?.includes("Kael")&&await page.locator("#coiHeroUnassign").isEnabled());
      await page.locator("#coiDefenseType").selectOption("tower");
      await page.locator("#coiDefenseX").fill("20");
      await page.locator("#coiDefenseZ").fill("20");
      report("mobile-preview-overlap-rejected",await page.locator("#coiDefensePlace").isDisabled());
      await page.locator("#coiDefenseX").fill("22");
      await page.locator("#coiDefenseZ").fill("22");
      report("mobile-preview-free-plot-enabled",await page.locator("#coiDefensePlace").isEnabled());
      await mkdir("test-results/4x-mobile-preview",{recursive:true});
      await panel.screenshot({path:"test-results/4x-mobile-preview/controls.png",timeout:30000});
      await page.screenshot({path:"test-results/4x-mobile-preview/viewport.png",timeout:30000});
      report("mobile-preview-no-fatal-javascript",jsErrors.length===0);
      console.log("PREVIEW_4X_MOBILE_UI=success; screenshots from synthetic Preview account");
    }finally{await browser.close();}
  }
  // Real HTTP/D1 Preview expedition proof. Advance only the synthetic expedition clock.
  const ep="/api/game/resource-expeditions/";
  const second=await game("/api/game/start","POST",{},null);
  const secondId=second.data?.state?.player?.player_id;
  if(/^izzy_[a-f0-9]{32}$/.test(secondId||"")&&secondId!==playerId){
    peer={playerId:secondId,kingdomId:null,token:second.data?.token};
  }
  assert.equal(second.status,201,"Second synthetic player was not created");
  assert.notStrictEqual(playerId, secondId, 'synthetic accounts A and B must have distinct player_ids');
  assert.ok(peer&&typeof peer.token==="string"&&peer.token!==gameToken,"Synthetic sessions must differ");
  const peerOwned=await db("SELECT id FROM kingdoms WHERE player_id=(SELECT id FROM players WHERE player_id=?)",[peer.playerId]);
  assert.equal(peerOwned.length,1);
  peer.kingdomId=Number(peerOwned[0].id);
  assert.ok(Number.isSafeInteger(peer.kingdomId)&&peer.kingdomId>0&&peer.kingdomId!==kingdomId);
  const peerGame=(path,method="GET",body=null)=>game(path,method,body,peer.token);
  async function collectFiveMillion({game,peerGame,kingdomId,label}){
    const check=(name,ok)=>report(label+"-"+name,ok);
    const beforeMarch=(await game("/api/game/state")).data.state;
    const militia=state=>Number(state.troops.find(t=>t.unit_type==="militia"&&t.tier===1)?.quantity||0);
    assert.ok(militia(beforeMarch)>0);
    assert.equal(beforeMarch.resourceExpeditionDispatchEnabled,true);
    assert.equal(beforeMarch.resourceExpeditionOverflowEnabled,true);
    const map=await game("/api/game/rally/world");
    assert.equal(map.status,200);
    const node=map.data.nodes.find(n=>!n.occupied_by&&!n.reserved_by_rally&&n.collection_amount===5000000&&!expeditionFixtures.some(f=>f.snapshot.id===n.id));
    assert.match(node?.id||"",/^node_\d{3}$/);
    const peerMap=await peerGame("/api/game/rally/world");
    const peerNode=peerMap.data.nodes?.find(n=>n.id===node.id);
    check("two-realms-see-one-node",peerMap.status===200&&peerNode?.resource_type===node.resource_type&&
      Number.isSafeInteger(node.map_x)&&Number.isSafeInteger(node.map_y)&&
      peerNode.map_x===node.map_x&&peerNode.map_y===node.map_y);
// [observability only, no behavior change]
    // Emitir SOMENTE depois que a asserção C1 acima já passou.
    // Uma linha por conta: label e kingdom são os da conta corrente da invocação.
    (() => {
        const safe = (v) => (v === undefined ? "undefined" : v === null ? "null" : v);
        console.log(
              `EVIDENCE_4X=C1=${safe(label)}` +
          ` player_id=${safe(label === 'account-A' ? playerId : peer.playerId)}` +
              ` kingdom=${safe(kingdomId)}` +
              ` node_id=${safe(node?.id)}` +
              ` resource_type=${safe(node?.resource_type)}` +
              ` map_x=${safe(node?.map_x)}` +
              ` map_y=${safe(node?.map_y)}`
            );
    })();
    const snapshot=(await db("SELECT id,current_resources,last_regen,occupied_by,reserved_by_rally FROM resource_nodes WHERE id=?",[node.id]))[0];
    assert.equal(snapshot.occupied_by,null);assert.equal(snapshot.reserved_by_rally,null);
    const requestId=randomUUID(),id=kingdomId+":"+requestId;
    expeditionFixtures.push({snapshot,id});
    const resource=node.resource_type;
    assert.ok(["food","wood","stone","iron"].includes(resource),"Unexpected resource type");
    const storage=async()=> (await db("SELECT "+resource+" AS balance, "+resource+"_capacity AS capacity FROM kingdoms WHERE id=?",[kingdomId]))[0];
    // Seed only the current synthetic account in the isolated database.
    await db("UPDATE kingdoms SET "+resource+"="+resource+"_capacity WHERE id=?",[kingdomId]);
    const full=await storage();
    assert.equal(Number(full.balance),Number(full.capacity),"Synthetic warehouse must start full");
    const payload={nodeId:node.id,requestId,units:{militia:1}};
    const dispatch=await game(ep+"dispatch","POST",payload);
    assert.equal(dispatch.status,201);assert.equal(dispatch.data.id,id);
    const peerList=await peerGame(ep+"list");
    check("two-realms-expedition-privacy",peerList.status===200&&
      Array.isArray(peerList.data.expeditions)&&!peerList.data.expeditions.some(entry=>entry.id===id));
    const repeatedDispatch=await game(ep+"dispatch","POST",payload);
    check("remote-expedition-dispatch-idempotent",repeatedDispatch.status===200&&repeatedDispatch.data.replayed===true);
    const outbound=(await game("/api/game/state")).data.state;
    check("remote-expedition-reserves-troop-once",militia(outbound)===militia(beforeMarch)-1&&outbound.resourceExpeditions.some(e=>e.id===id&&e.phase==="outbound"));
    const early=await game(ep+"harvest","POST",{id});
    check("remote-expedition-rejects-early-harvest",early.status===409);
    await db("UPDATE resource_expeditions SET phase_started_at=unixepoch()-120,phase_due_at=unixepoch()-1 WHERE id=? AND kingdom_id=? AND phase='outbound'",[id,kingdomId]);
    const gathering=await game(ep+"list");
    assert.equal(gathering.status,200);assert.ok(gathering.data.expeditions.some(e=>e.id===id&&e.phase==="gathering"));
    const harvest=await game(ep+"harvest","POST",{id});
    assert.equal(harvest.status,200);assert.equal(harvest.data.amount,5000000);
    const replayHarvest=await game(ep+"harvest","POST",{id});
    check("remote-expedition-harvest-5m-idempotent",replayHarvest.status===200&&replayHarvest.data.replayed===true&&replayHarvest.data.amount===5000000);
    await db("UPDATE resource_expeditions SET phase_started_at=unixepoch()-120,phase_due_at=unixepoch()-1 WHERE id=? AND kingdom_id=? AND phase='returning'",[id,kingdomId]);
    const returns=await Promise.all(Array.from({length:4},()=>game(ep+"list")));
    assert.ok(returns.every(r=>r.status===200));
    const shipment=await db("SELECT phase,cargo_amount FROM resource_expeditions WHERE id=? AND kingdom_id=?",[id,kingdomId]);
    assert.deepEqual(shipment,[{phase:"completed",cargo_amount:5000000}]);
    const overflow=await db("SELECT COUNT(*) AS n,COALESCE(SUM(remaining),0) AS total FROM resource_expedition_overflow WHERE kingdom_id=? AND expedition_id=?",[kingdomId,id]);
    const afterMarch=(await game("/api/game/state")).data.state;
    check("remote-expedition-return-exactly-once",Number(overflow[0].n)===1&&Number(overflow[0].total)===5000000&&militia(afterMarch)===militia(beforeMarch));
    const ledger=await db("SELECT COUNT(*) AS n FROM resource_ledger WHERE kingdom_id=? AND reason=?",[kingdomId,"expedition:"+id]);
    check("remote-expedition-no-duplicate-ordinary-credit",Number(ledger[0].n)===0);
    const ownerOverflow=await game(ep+"overflow-list");
    const peerOverflow=await peerGame(ep+"overflow-list");
    check("two-realms-overflow-privacy",ownerOverflow.status===200&&peerOverflow.status===200&&
      ownerOverflow.data.entries?.some(entry=>entry.id===id&&entry.amount===5000000&&entry.remaining===5000000)&&
      Array.isArray(peerOverflow.data.entries)&&!peerOverflow.data.entries.some(entry=>entry.id===id));
    assert.equal(harvest.data.resource,resource);
    // Only synthetic balances in the Preview fixture are seeded; credit is via normal HTTP.
    await db("UPDATE kingdoms SET "+resource+"="+resource+"_capacity-1000 WHERE id=?",[kingdomId]);
    const available=await storage();
    assert.equal(Number(available.capacity)-Number(available.balance),1000);
    const claimId=randomUUID(), claim={id,requestId:claimId,amount:500};
    const claimResults=await Promise.all([game(ep+"overflow-claim","POST",claim),game(ep+"overflow-claim","POST",claim)]);
    const afterClaim=await storage();
    const afterOverflow=await game(ep+"overflow-list");
    const remaining=afterOverflow.data.entries?.find(e=>e.id===id)?.remaining;
    const receipt=(await db("SELECT COUNT(*) AS n,COALESCE(SUM(amount),0) AS total FROM resource_ledger WHERE kingdom_id=? AND reason=?",[kingdomId,"expedition-overflow:"+id+":"+claimId]))[0];
    check("5m-reconciled-after-claim",claimResults.every(r=>r.status===200)&&
      claimResults.filter(r=>r.data.replayed===true).length===1&&
      claimResults.filter(r=>r.data.replayed===false).length===1&&
      Number(receipt.n)===1&&Number(receipt.total)===500&&
      Number(afterClaim.balance)-Number(available.balance)===500&&
      afterOverflow.status===200&&remaining===4999500&&Number(receipt.total)+remaining===5000000&&
      militia((await game("/api/game/state")).data.state)===militia(beforeMarch));
    // [observability only, no behavior change]
    // Emitir SOMENTE depois que a asserção acima já passou.
    // Nunca lançar; falha de observabilidade não pode virar falha de check.
    (() => {
      const safe = (v) => (v === undefined ? "undefined" : v === null ? "null" : v);
      console.log(
        `EVIDENCE_4X=C4=${safe(label)}` +
        ` receipt_total=${safe(receipt.total)}` +
        ` remaining=${safe(remaining)}` +
        ` balance_delta=${safe(Number(afterClaim.balance)-Number(available.balance))}`
      );
    })();
    return {kingdomId,expeditionId:id,nodeId:node.id,credited:Number(receipt.total),remaining};
  }
  const firstProof=await collectFiveMillion({game,peerGame,kingdomId,label:"account-A"});
  const secondProof=await collectFiveMillion({game:peerGame,peerGame:game,kingdomId:peer.kingdomId,label:"account-B"});
  assertBothPreviewExpeditions([firstProof,secondProof]);
  report("two-independent-accounts-reconciled-5m-each",true);
  // Prova remota da trava de ocupação de heróis (migração 0068, PR #848).
  // Usa as mesmas duas contas sintéticas da prova de 5M, no mesmo D1 Preview
  // isolado. A marcha escolhe o herói sozinha (melhor herói LIVRE); o rally
  // recebe hero_key no corpo. Nada aqui toca produção, pagamentos ou loja.
  async function proveHeroOccupancy(){
    const HERO="kael_sunwarden";
    const check=(name,ok)=>report("hero-occupancy-"+name,ok);
    const militiaQty=async kid=>{
      const rows=await db("SELECT quantity FROM army_units WHERE kingdom_id=? AND unit_type='militia' AND tier=1",[kid]);
      return Number(rows[0]?.quantity??-1);
    };
    const marchingRows=async kid=>db("SELECT id,hero_key,status FROM marches WHERE kingdom_id=? AND status='marching' ORDER BY id",[kid]);
    const heroAssignedTo=async kid=>{
      const rows=await db("SELECT assigned_to FROM heroes WHERE kingdom_id=? AND hero_key=?",[kid,HERO]);
      return rows[0]?.assigned_to??null;
    };
    const settleMarch=async(useGame,kid,id)=>{
      await db("UPDATE marches SET arrives_at='2000-01-01T00:00:00.000Z' WHERE id=? AND kingdom_id=? AND status='marching'",[id,kid]);
      const settled=await useGame("/api/game/state");
      assert.equal(settled.status,200,JSON.stringify(settled.data?.error));
      const rows=await db("SELECT status FROM marches WHERE id=? AND kingdom_id=?",[id,kid]);
      return rows[0]?.status==="completed";
    };
    const marchIdsA=[];
    const marchIdsB=[];
    const rallyRows=[];
    try{
      // O herói está em cargo na torre (passo anterior deste smoke); sem liberar,
      // a guarda de cargo bloquearia a marcha 1 e a prova testaria o caso errado.
      const unassigned=await game("/api/game/action","POST",{type:"unassign_hero_4x",heroKey:HERO});
      assert.equal(unassigned.status,200,JSON.stringify(unassigned.data?.error));
      check("hero-unassigned-before-march",(await heroAssignedTo(kingdomId))==null);
      // Território neutro para as marchas de reconhecimento (mesmo critério do
      // teste de integração local).
      const fresh=(await game("/api/game/state")).data.state;
      const target=fresh.territories.find(item=>item.territory_kind==="resource"&&item.resource_type&&!item.owner_kingdom_id&&!item.alliance_id);
      assert.ok(target?.id,"no neutral territory for march proof");
      // Marcha 1: herói livre vai registrado no despacho.
      const march1=await game("/api/game/action","POST",{type:"march",targetId:target.id,marchType:"scout",units:{militia:1}});
      assert.equal(march1.status,200,JSON.stringify(march1.data?.error));
      let rows=await marchingRows(kingdomId);
      marchIdsA.push(...rows.map(row=>row.id));
      check("march-1-records-hero",rows.length===1&&rows[0].hero_key===HERO);
      // Marcha 2, simultânea: despacha, mas sem herói (kael ocupado).
      const march2=await game("/api/game/action","POST",{type:"march",targetId:target.id,marchType:"scout",units:{militia:1}});
      assert.equal(march2.status,200,JSON.stringify(march2.data?.error));
      rows=await marchingRows(kingdomId);
      marchIdsA.push(...rows.map(row=>row.id).filter(id=>!marchIdsA.includes(id)));
      check("march-2-no-hero-while-occupied",rows.length===2&&rows.some(row=>row.hero_key===HERO)&&rows.some(row=>row.hero_key===null));
      // Isolamento entre reinos: a conta B usa o próprio kael sem conflito.
      const peerFresh=(await peerGame("/api/game/state")).data.state;
      const peerTarget=peerFresh.territories.find(item=>item.territory_kind==="resource"&&item.resource_type&&!item.owner_kingdom_id&&!item.alliance_id);
      assert.ok(peerTarget?.id,"no neutral territory for peer march proof");
      const peerMarch=await peerGame("/api/game/action","POST",{type:"march",targetId:peerTarget.id,marchType:"scout",units:{militia:1}});
      assert.equal(peerMarch.status,200,JSON.stringify(peerMarch.data?.error));
      const peerRows=await marchingRows(peer.kingdomId);
      marchIdsB.push(...peerRows.map(row=>row.id));
      check("peer-march-records-own-hero",peerRows.length===1&&peerRows[0].hero_key===HERO);
      // Liberação: liquidar a marcha 1 devolve o herói; a marcha 3 volta a registrá-lo.
      const march1Id=rows.find(row=>row.hero_key===HERO).id;
      assert.equal(await settleMarch(game,kingdomId,march1Id),true,"march 1 did not settle");
      const march3=await game("/api/game/action","POST",{type:"march",targetId:target.id,marchType:"scout",units:{militia:1}});
      assert.equal(march3.status,200,JSON.stringify(march3.data?.error));
      rows=await marchingRows(kingdomId);
      marchIdsA.push(...rows.map(row=>row.id).filter(id=>!marchIdsA.includes(id)));
      check("march-3-records-hero-after-release",rows.some(row=>row.hero_key===HERO));
      // Liberação antes do rally: a marcha 3 voltou a ocupar o herói. Sem
      // liquidar as marchas 2 e 3, o rally 1 receberia 409 da guarda de
      // ocupação (marches 'marching' com esse hero_key) e o segundo rally
      // — que deve provar a rejeição sem débito — nem seria executado.
      for(const id of [...new Set(marchIdsA)]){
        assert.equal(await settleMarch(game,kingdomId,id),true,"march did not settle before rally proof: "+id);
      }
      const occupiedBeforeRally=await db("SELECT COUNT(*) AS n FROM marches WHERE kingdom_id=? AND hero_key=? AND status='marching'",[kingdomId,HERO]);
      assert.equal(Number(occupiedBeforeRally[0]?.n),0,"hero still occupied by a marching march before rally proof");
      check("hero-free-before-rally",(await heroAssignedTo(kingdomId))==null);
      // Aliança das duas contas (rally exige alliance_members).
      const alliance=await game("/api/game/action","POST",{type:"alliance_create",name:"Guardioes Prova",tag:"PROV"});
      assert.equal(alliance.status,200,JSON.stringify(alliance.data?.error));
      const joined=await peerGame("/api/game/action","POST",{type:"alliance_join",tag:"PROV"});
      assert.equal(joined.status,200,JSON.stringify(joined.data?.error));
      const allianceState=(await peerGame("/api/game/state")).data.state;
      check("alliance-two-accounts",allianceState.alliance?.tag==="PROV"&&Number(allianceState.alliance?.member_count)===2);
      // Rally 1 com o herói: 201 e hero_id registrado; débito de 1 milícia.
      const map=await game("/api/game/rally/world");
      assert.equal(map.status,200,JSON.stringify(map.data?.error));
      const freeNodes=(map.data.nodes||[]).filter(node=>!node.occupied_by&&!node.reserved_by_rally&&!expeditionFixtures.some(fixture=>fixture.snapshot.id===node.id));
      assert.ok(freeNodes.length>=2,"need two free nodes for rally proof");
      const [node1,node2]=freeNodes;
      const militiaBefore=await militiaQty(kingdomId);
      const rally1=await game("/api/game/rally/create","POST",{target_id:node1.id,troops:{"militia:1":1},hero_key:HERO});
      assert.equal(rally1.status,201,JSON.stringify(rally1.data?.error));
      const rallyId=rally1.data?.rally_id;
      assert.match(rallyId||"",/^[0-9a-f-]{36}$/i);
      rallyRows.push({rallyId,nodeId:node1.id});
      const recorded=await db("SELECT h.hero_key FROM rally_reinforcements rr JOIN heroes h ON h.id=rr.hero_id WHERE rr.rally_id=? AND rr.kingdom_id=?",[rallyId,kingdomId]);
      check("rally-1-records-hero",recorded.length===1&&recorded[0].hero_key===HERO);
      check("rally-1-debits-troops-once",(await militiaQty(kingdomId))===militiaBefore-1);
      // Rally 2 com o mesmo herói (outro nó livre): 409 de herói ocupado, sem débito.
      const rally2=await game("/api/game/rally/create","POST",{target_id:node2.id,troops:{"militia:1":1},hero_key:HERO});
      check("rally-2-same-hero-rejected-409",rally2.status===409&&String(rally2.data?.error||"").includes("Herói ocupado"));
      check("rally-2-does-not-debit",(await militiaQty(kingdomId))===militiaBefore-1);
      const rally2Rows=await db("SELECT COUNT(*) AS n FROM rallies WHERE leader_kingdom_id=? AND target_id=?",[kingdomId,node2.id]);
      check("rally-2-creates-no-rally",Number(rally2Rows[0]?.n)===0);
    }finally{
      // Limpeza da prova: marchas liquidadas pelo caminho do jogo; rally sem
      // endpoint de cancelamento é removido por DELETE direto (dados sintéticos
      // do Preview isolado) e o nó é liberado. Marcha 'marching' restante
      // travaria a próxima prova do mesmo herói.
      for(const [kid,ids,useGame] of [[kingdomId,marchIdsA,game],[peer.kingdomId,marchIdsB,peerGame]]){
        for(const id of [...new Set(ids)]){
          try{
            const current=await db("SELECT status FROM marches WHERE id=? AND kingdom_id=?",[id,kid]);
            if(current[0]?.status!=="marching")continue;
            if(!(await settleMarch(useGame,kid,id))){
              await db("DELETE FROM marches WHERE id=? AND kingdom_id=? AND status='marching'",[id,kid]);
              console.log("PREVIEW_HERO_OCCUPANCY_MARCH_FORCE_REMOVED="+id);
            }
          }catch(error){
            console.error("PREVIEW_HERO_OCCUPANCY_MARCH_CLEANUP=failed",id,String(error?.message||error));
            process.exitCode=1;
          }
        }
      }
      for(const {rallyId,nodeId} of rallyRows){
        try{
          await db("DELETE FROM rally_reinforcements WHERE rally_id=?",[rallyId]);
          await db("DELETE FROM rallies WHERE id=?",[rallyId]);
          await db("UPDATE resource_nodes SET reserved_by_rally=NULL WHERE id=? AND reserved_by_rally=?",[nodeId,rallyId]);
        }catch(error){
          console.error("PREVIEW_HERO_OCCUPANCY_RALLY_CLEANUP=failed",rallyId,String(error?.message||error));
          process.exitCode=1;
        }
      }
      // Limpeza da aliança criada pela prova: alliances.leader_kingdom_id
      // referencia kingdoms(id) sem ON DELETE, então deletar o jogador
      // líder na limpeza externa falharia por chave estrangeira enquanto
      // a aliança existir. Remover membros e aliança aqui, antes da
      // limpeza das contas.
      try{
        const allianceRows=await db("SELECT id FROM alliances WHERE leader_kingdom_id=?",[kingdomId]);
        for(const row of allianceRows){
          await db("DELETE FROM alliance_members WHERE alliance_id=?",[row.id]);
          await db("DELETE FROM alliances WHERE id=?",[row.id]);
        }
      }catch(error){
        console.error("PREVIEW_HERO_OCCUPANCY_ALLIANCE_CLEANUP=failed",String(error?.message||error));
        process.exitCode=1;
      }
      const remaining=await db("SELECT COUNT(*) AS n FROM marches WHERE kingdom_id IN (?,?) AND status='marching'",[kingdomId,peer.kingdomId]);
      check("hero-occupancy-cleanup-no-marching-left",Number(remaining[0]?.n)===0);
      const ralliesLeft=await db("SELECT COUNT(*) AS n FROM rallies WHERE leader_kingdom_id=? AND status IN ('gathering','marching')",[kingdomId]);
      check("hero-occupancy-cleanup-no-rally-left",Number(ralliesLeft[0]?.n)===0);
    }
  }
  // Prova remota do congelamento de herói no despacho (Gate B, migração 0070, PR #859).
  // SCAFFOLD — skip until 0070 in Preview. Não executa por padrão: só roda quando
  // RUN_GATE_B_HERO_FREEZE === "true" (variável de ambiente do workflow).
  //
  // Gatilho de ativação (dois eventos, nesta ordem):
  // (1) merge da #859 — FEITO (squash, main 6efae0e, 2026-12-10 01:13 -03).
  // (2) migração 0070 verificada aplicada no D1 Preview por query direta
  //     (coluna hero_snapshot_json existe em marches + 0070 no histórico de
  //     migrações do Preview). Sem a coluna, a liquidação falha com
  //     "no such column: marches.hero_snapshot_json".
  // O mecanismo de (2) é o workflow prepare-preview-d1.yml (dispatch manual,
  // target_branch=main, approved_candidate_sha=HEAD da main; aplica 0069+0070
  // em ordem). A flag NÃO liga por merge — só depois que a query confirmar
  // hero_snapshot_json no Preview. Quando (2) for confirmada, o workflow passa
  // a rodar com RUN_GATE_B_HERO_FREEZE=true — ou a guarda é removida. Até lá,
  // o log traz REMOTE_MARCH_HERO_FREEZE=skip e nenhum check B1/B2 é emitido.
  //
  // B1 (marcha COM herói): despacho com kael (o snapshot congela nível,
  // estrelas, raridade e equipamentos) → troca de equipamento no meio da marcha
  // por caminho legítimo (equipment_equip/equipment_unequip) → liquidação usa
  // o snapshot. O bônus aplicado na liquidação é lido de
  // battle_reports.replay_json (modifiers.hero e modifiers.equipment), escrito
  // por processMarches na mesma transação da liquidação.
  // Alternativa documentada se o equipamento falhar: level-up por hero_train
  // (custo em recursos; o handler não tem guarda de ocupação) ou hero_use_exp_book
  // (precisa de livro hero_exp em shop_inventory). Não implementada aqui: um
  // único +1 nível pode não mover o bônus arredondado a 2 casas, então o
  // fallback precisa validar o gap de bônus antes de virar mutação.
  // B2 (marcha SEM herói): despacho sem herói livre (snapshot {"hero_key":null})
  // → herói liberado no meio da marcha por caminho legítimo (unassign_hero_4x)
  // → liquidação sem bônus de herói.
  // As marchas são de ataque contra território neutro de nível alto (derrota
  // esperada, sem captura); se vencer, o finally devolve o território e apaga
  // o relatório da batalha sintética. A marcha fica em voo o bastante porque
  // a liquidação só acontece quando o ensaio força arrives_at no passado, como
  // em proveHeroOccupancy. Nenhum check altera o herói por escrita direta no
  // D1 — a única escrita direta é a de setup do ensaio (arrives_at) e a
  // limpeza de dados sintéticos no finally.
  async function proveMarchHeroFreeze(){
    const HERO="kael_sunwarden";
    const SWORD="iron_sword";
    const ZERO_BONUS={attackPercent:0,defensePercent:0,healthPercent:0,criticalChancePercent:0};
    const BONUS_KEYS=["attackPercent","defensePercent","healthPercent","criticalChancePercent"];
    const check=(name,ok)=>report("remote-march-hero-freeze-"+name,ok);
    const safe=v=>(v===undefined?"undefined":v===null?"null":v);
    const {getHeroCombatBonuses}=await import("../hero-catalog.js");
    const heroState=async()=>{
      const h=(await db("SELECT id,assigned_to FROM heroes WHERE kingdom_id=? AND hero_key=?",[kingdomId,HERO]))[0];
      const inv=(await db("SELECT level,stars,rarity FROM hero_inventory WHERE kingdom_id=? AND hero_key=?",[kingdomId,HERO]))[0];
      return {id:Number(h?.id||0),level:Number(inv?.level||0),stars:Number(inv?.stars||0),rarity:inv?.rarity||null,assignedTo:h?.assigned_to??null};
    };
    const gearBonus=async()=>((await game("/api/game/state")).data.state)?.equipmentBonuses||null;
    const equippedItems=async()=>{
      const rows=await db("SELECT he.item_key FROM hero_equipment he JOIN heroes h ON h.id=he.hero_id WHERE h.kingdom_id=? AND h.hero_key=?",[kingdomId,HERO]);
      return rows.map(row=>row.item_key);
    };
    const researchLevels=async()=>Object.fromEntries((await db(
      "SELECT research_key,level FROM research WHERE kingdom_id=? AND research_key IN ('military','defense')",[kingdomId]
    )).map(row=>[row.research_key,Number(row.level)]));
    const statKeys=["attack","defense","health"];
    const researchMatches=(mods,snapshot,live)=>{
      const rows=Object.fromEntries((snapshot.gear_research||[]).map(r=>[r.research_key,Number(r.level)]));
      const expected={attack:Math.min(10,rows.gear_forging||0)*0.75,defense:Math.min(10,rows.gear_ward||0)*0.75,
        health:Math.min(10,rows.gear_vitality||0)*0.5,critical:0};
      const item=mods?.equipmentOnly,gear=mods?.equipment,r=mods?.research;
      return !!(item&&gear&&r?.frozen?.equipment&&r?.live&&
        !Object.hasOwn(r.live,"equipment")&&r.live.military?.level===(live.military||0)&&
        r.live.defense?.level===(live.defense||0)&&
        BONUS_KEYS.slice(0,3).every(k=>r.live.imperialScience?.[k]===mods.imperialScience?.[k]&&Number.isFinite(mods.imperialScience?.[k]))&&
        [...statKeys,"critical"].every(k=>r.frozen.equipment[k]===expected[k]&&r.equipment?.[k]===expected[k])&&
        statKeys.every(k=>Number.isFinite(item[k])&&Number.isFinite(gear[k])&&
          Math.abs(gear[k]-Math.min(30,Number((item[k]+expected[k]).toFixed(2))))<=0.01)&&
        Number.isFinite(item.critical)&&gear.critical===Math.min(15,item.critical));
    };
    const marchRow=async id=>(await db("SELECT id,hero_key,hero_snapshot_json,status FROM marches WHERE id=? AND kingdom_id=?",[id,kingdomId]))[0];
    const settleMarch=async id=>{
      await db("UPDATE marches SET arrives_at='2000-01-01T00:00:00.000Z' WHERE id=? AND kingdom_id=? AND status='marching'",[id,kingdomId]);
      const settled=await game("/api/game/state");
      assert.equal(settled.status,200,JSON.stringify(settled.data?.error));
      return (await marchRow(id))?.status==="completed";
    };
    const pickAttackTarget=async excludeIds=>{
      const st=(await game("/api/game/state")).data.state;
      const neutral=(st.territories||[]).filter(t=>!t.owner_kingdom_id&&!t.alliance_id&&t.territory_kind!=="castle"&&t.territory_kind!=="throne"&&!String(t.territory_key||"").startsWith("royal_throne_")&&!excludeIds.includes(t.id));
      neutral.sort((a,b)=>Number(b.level||0)-Number(a.level||0));
      const target=neutral[0];
      assert.ok(target?.id,"no neutral territory for hero-freeze proof");
      return target;
    };
    const readBattleReport=async territoryId=>{
      const rows=await db("SELECT id,attacker_power,defender_power,replay_json FROM battle_reports WHERE attacker_kingdom_id=? AND territory_id=? ORDER BY id DESC LIMIT 1",[kingdomId,territoryId]);
      assert.ok(rows[0]?.replay_json,"no battle report for hero-freeze march");
      return {id:rows[0].id,attackerPower:Number(rows[0].attacker_power),defenderPower:Number(rows[0].defender_power),replay:JSON.parse(rows[0].replay_json)};
    };
    const cleanupBattle=async(territoryId,reportId)=>{
      try{
        if(territoryId)await db("UPDATE world_territories SET owner_kingdom_id=NULL WHERE id=? AND owner_kingdom_id=?",[territoryId,kingdomId]);
        if(reportId)await db("DELETE FROM battle_reports WHERE id=? AND attacker_kingdom_id=?",[reportId,kingdomId]);
      }catch(error){
        console.error("PREVIEW_HERO_FREEZE_BATTLE_CLEANUP=failed",String(error?.message||error));
        process.exitCode=1;
      }
    };
    const usedTerritories=[];
    let b1MarchId=null,b1TerritoryId=null,b1ReportId=null;
    let b2MarchId=null,b2TerritoryId=null,b2ReportId=null;
    try{
      // B1 — marcha COM herói.
      const heroBefore=await heroState();
      assert.ok(heroBefore.id>0,"starter hero row missing");
      assert.ok(heroBefore.level>0&&heroBefore.level<90,"hero level must be < 90 for the freeze proof");
      if(heroBefore.assignedTo){
        const freed=await game("/api/game/action","POST",{type:"unassign_hero_4x",heroKey:HERO});
        assert.equal(freed.status,200,JSON.stringify(freed.data?.error));
      }
      // Setup legítimo: equipar a espada inicial ANTES do despacho. Sem
      // equipamento no despacho não há contribuição de item para comparar.
      const equip=await game("/api/game/action","POST",{type:"equipment_equip",itemId:SWORD,heroId:heroBefore.id});
      assert.equal(equip.status,200,JSON.stringify(equip.data?.error));
      assert.ok((await equippedItems()).includes(SWORD),"iron_sword not equipped before dispatch");
      const preGear=await gearBonus();
      assert.ok(preGear&&Number(preGear.attackPercent)>0,"dispatch gear bonus must be observable before mutation");
      const preHeroBonus=getHeroCombatBonuses({hero_key:HERO,level:heroBefore.level,stars:heroBefore.stars,rarity:heroBefore.rarity});
      const target1=await pickAttackTarget(usedTerritories);
      usedTerritories.push(target1.id);b1TerritoryId=target1.id;
      const dispatch1=await game("/api/game/action","POST",{type:"march",targetId:target1.id,marchType:"attack",units:{militia:1}});
      assert.equal(dispatch1.status,200,JSON.stringify(dispatch1.data?.error));
      const march1=(await db("SELECT id,hero_key,hero_snapshot_json,status FROM marches WHERE kingdom_id=? AND status='marching' ORDER BY id DESC LIMIT 1",[kingdomId]))[0];
      assert.ok(march1?.id,"B1 march not created");
      b1MarchId=march1.id;
      const snapshot1=JSON.parse(march1.hero_snapshot_json||"null");
      check("snapshot-written",march1.hero_key===HERO&&march1.status==="marching"&&
        snapshot1?.hero_key===HERO&&Number(snapshot1.level)===heroBefore.level&&Number(snapshot1.stars)===heroBefore.stars&&snapshot1.rarity===heroBefore.rarity&&
        Array.isArray(snapshot1.equipment)&&snapshot1.equipment.some(e=>e.item_key===SWORD));
      // Mutação no meio da marcha, por caminho legítimo: desequipar a espada.
      // A marcha tem que continuar 'marching' na hora da mutação.
      assert.equal((await marchRow(b1MarchId))?.status,"marching","B1 march already settled before mutation");
      const unequip=await game("/api/game/action","POST",{type:"equipment_unequip",itemId:SWORD,heroId:heroBefore.id});
      assert.equal(unequip.status,200,JSON.stringify(unequip.data?.error));
      const equipmentAfterMutation=await equippedItems();
      assert.ok(!equipmentAfterMutation.includes(SWORD),"iron_sword still equipped after unequip");
      const postGear=await gearBonus();
      const heroAfterMutation=await heroState();
      check("mutation-after-dispatch",postGear&&Number(postGear.attackPercent)<Number(preGear.attackPercent)&&
        heroAfterMutation.level===heroBefore.level&&(await marchRow(b1MarchId))?.status==="marching");
      // Liquidação: o bônus aplicado tem que ser o do snapshot, não o atual.
      const live1=await researchLevels();
      assert.equal(await settleMarch(b1MarchId),true,"B1 march did not settle");
      const report1=await readBattleReport(b1TerritoryId);
      b1ReportId=report1.id;
      const settledHero=report1.replay?.modifiers?.hero||null;
      const settledGear=report1.replay?.modifiers?.equipment||null;
      const currentHeroBonus=getHeroCombatBonuses({hero_key:HERO,level:heroAfterMutation.level,stars:heroAfterMutation.stars,rarity:heroAfterMutation.rarity});
      const heroMatchesSnapshot=settledHero&&BONUS_KEYS.every(k=>Number(settledHero[k])===Number(preHeroBonus[k]));
      const heroDiffersFromCurrent=settledHero&&BONUS_KEYS.some(k=>Number(settledHero[k])!==Number(currentHeroBonus[k]));
      const gearMatchesSnapshot=settledGear&&Number(settledGear.attack)===Number(preGear.attackPercent)&&
        Number(settledGear.defense)===Number(preGear.defensePercent)&&
        Number(settledGear.health)===Number(preGear.healthPercent)&&
        Number(settledGear.critical)===Number(preGear.criticalChancePercent)&&
        settledGear.legendary_set===preGear.legendarySetActive;
      const gearDiffersFromCurrent=settledGear&&postGear&&(
        Number(settledGear.attack)!==Number(postGear.attackPercent)||
        Number(settledGear.defense)!==Number(postGear.defensePercent)||
        Number(settledGear.health)!==Number(postGear.healthPercent)||
        Number(settledGear.critical)!==Number(postGear.criticalChancePercent));
      check("bonus-from-snapshot",heroMatchesSnapshot&&gearMatchesSnapshot&&(heroDiffersFromCurrent||gearDiffersFromCurrent)&&
        report1.replay.modifiers.equipmentOnly?.attack>0&&researchMatches(report1.replay.modifiers,snapshot1,live1));
      // Artefatos B1 lado a lado (só depois que as asserções passaram).
      (()=>{
        console.log(
          `EVIDENCE_4X=B1=march_id=${safe(b1MarchId)} territory_id=${safe(b1TerritoryId)} `+
          `snapshot=${safe(JSON.stringify(snapshot1))} `+
          `hero_after_mutation_level=${safe(heroAfterMutation.level)} hero_after_mutation_equipment=${safe(JSON.stringify(equipmentAfterMutation))} `+
          `settlement_research=${safe(JSON.stringify(report1.replay.modifiers.research))} equipment_only=${safe(JSON.stringify(report1.replay.modifiers.equipmentOnly))} `+
          `settlement_hero=${safe(JSON.stringify(settledHero))} settlement_equipment=${safe(JSON.stringify(settledGear))} `+
          `settlement_attacker_power=${safe(report1.attackerPower)}`
        );
      })();
      // B2 — marcha SEM herói.
      const heroBeforeB2=await heroState();
      assert.ok(heroBeforeB2.id>0,"starter hero row missing for B2");
      const cargo=await game("/api/game/action","POST",{type:"assign_hero_to_defense",defense:"tower",heroKey:HERO});
      assert.equal(cargo.status,200,JSON.stringify(cargo.data?.error));
      assert.equal((await heroState()).assignedTo,"defense:tower","hero not in tower cargo before B2 dispatch");
      const target2=await pickAttackTarget(usedTerritories);
      usedTerritories.push(target2.id);b2TerritoryId=target2.id;
      const dispatch2=await game("/api/game/action","POST",{type:"march",targetId:target2.id,marchType:"attack",units:{militia:1}});
      assert.equal(dispatch2.status,200,JSON.stringify(dispatch2.data?.error));
      const march2=(await db("SELECT id,hero_key,hero_snapshot_json,status FROM marches WHERE kingdom_id=? AND status='marching' ORDER BY id DESC LIMIT 1",[kingdomId]))[0];
      assert.ok(march2?.id,"B2 march not created");
      b2MarchId=march2.id;
      const snapshot2=JSON.parse(march2.hero_snapshot_json||"null");
      check("no-hero-snapshot-null",march2.hero_key===null&&march2.status==="marching"&&snapshot2&&snapshot2.hero_key===null);
      // Herói liberado no meio da marcha, por caminho legítimo (unassign do cargo).
      assert.equal((await marchRow(b2MarchId))?.status,"marching","B2 march already settled before hero release");
      const released=await game("/api/game/action","POST",{type:"unassign_hero_4x",heroKey:HERO});
      assert.equal(released.status,200,JSON.stringify(released.data?.error));
      const heroMidMarch=await heroState();
      check("no-hero-assign-mid-march",heroMidMarch.assignedTo==null&&heroMidMarch.id===heroBeforeB2.id&&
        (await marchRow(b2MarchId))?.status==="marching");
      const live2=await researchLevels();
      assert.equal(await settleMarch(b2MarchId),true,"B2 march did not settle");
      const report2=await readBattleReport(b2TerritoryId);
      b2ReportId=report2.id;
      const settledHero2=report2.replay?.modifiers?.hero||null;
      const settledGear2=report2.replay?.modifiers?.equipment||null;
      const settledMarch2=await marchRow(b2MarchId);
      check("no-hero-bonus-zero",settledHero2&&BONUS_KEYS.every(k=>settledHero2[k]===0)&&
        [...statKeys,"critical"].every(k=>report2.replay.modifiers.equipmentOnly?.[k]===0)&&
        researchMatches(report2.replay.modifiers,snapshot2,live2)&&settledMarch2?.hero_key===null);
      // Artefatos B2 lado a lado (só depois que as asserções passaram).
      (()=>{
        console.log(
          `EVIDENCE_4X=B2=march_id=${safe(b2MarchId)} territory_id=${safe(b2TerritoryId)} `+
          `snapshot=${safe(JSON.stringify(snapshot2))} `+
          `hero_mid_march_level=${safe(heroMidMarch.level)} hero_mid_march_assigned_to=${safe(heroMidMarch.assignedTo)} `+
          `settlement_research=${safe(JSON.stringify(report2.replay.modifiers.research))} equipment_only=${safe(JSON.stringify(report2.replay.modifiers.equipmentOnly))} `+
          `settlement_hero=${safe(JSON.stringify(settledHero2))} settlement_equipment=${safe(JSON.stringify(settledGear2))} `+
          `settlement_attacker_power=${safe(report2.attackerPower)}`
        );
      })();
    }finally{
      // Limpeza da prova: liquidar marchas restantes (senão o herói fica
      // ocupado para a próxima prova) e desfazer efeitos colaterais da
      // batalha sintética (território capturado, relatório).
      for(const id of [b1MarchId,b2MarchId]){
        if(!id)continue;
        try{
          const row=await marchRow(id);
          if(row?.status==="marching")await settleMarch(id);
        }catch(error){
          console.error("PREVIEW_HERO_FREEZE_MARCH_CLEANUP=failed",id,String(error?.message||error));
          process.exitCode=1;
        }
      }
      await cleanupBattle(b1TerritoryId,b1ReportId);
      await cleanupBattle(b2TerritoryId,b2ReportId);
    }
  }
  await proveHeroOccupancy();
  // Gate B — ver o cabeçalho de proveMarchHeroFreeze: só executa com a flag ligada.
  if(process.env.RUN_GATE_B_HERO_FREEZE==="true"){
    await proveMarchHeroFreeze();
  }else{
    console.log("REMOTE_MARCH_HERO_FREEZE=skip; set RUN_GATE_B_HERO_FREEZE=true only after 0070 is applied in Preview D1");
  }
}finally{
  for(const {snapshot,id} of expeditionFixtures){
    try{
      const current=(await db("SELECT current_resources,last_regen,occupied_by,reserved_by_rally FROM resource_nodes WHERE id=?",[snapshot.id]))[0];
      assert.equal(current.occupied_by,null,"Preview node occupied by unrelated player; cleanup refused");
      assert.ok(current.reserved_by_rally===null||current.reserved_by_rally==="expedition:"+id,"Unrelated reservation; cleanup refused");
      await db("UPDATE resource_nodes SET current_resources=?,last_regen=?,reserved_by_rally=NULL WHERE id=? AND occupied_by IS NULL AND (reserved_by_rally IS NULL OR reserved_by_rally=?) AND current_resources=? AND last_regen=?",[snapshot.current_resources,snapshot.last_regen,snapshot.id,"expedition:"+id,current.current_resources,current.last_regen]);
      const restored=(await db("SELECT id,current_resources,last_regen,occupied_by,reserved_by_rally FROM resource_nodes WHERE id=?",[snapshot.id]))[0];
      assert.deepEqual(restored,snapshot,"Preview node snapshot restoration failed");
      console.log("PREVIEW_EXPEDITION_NODE_RESTORED=success");
    }catch(error){
      console.error("PREVIEW_EXPEDITION_NODE_RESTORED=failed",String(error?.message||error));
      process.exitCode=1;
    }
  }
  if(peer){
    try{
      const owned=await db("SELECT id FROM kingdoms WHERE player_id=(SELECT id FROM players WHERE player_id=?)",[peer.playerId]);
      assert.ok(owned.length<=1,"Unexpected synthetic peer kingdom count; cleanup refused");
      if(owned.length){
        const k=Number(owned[0].id);
        assert.ok(Number.isSafeInteger(k)&&k>0&&k!==kingdomId);
        await db("DELETE FROM world_territories WHERE territory_key=? AND owner_kingdom_id=?",
          ["kingdom_castle_"+k,k]);
      }
      await db("DELETE FROM players WHERE player_id=?",[peer.playerId]);
      const remaining=await db("SELECT COUNT(*) AS n FROM players WHERE player_id=?",[peer.playerId]);
      assert.equal(Number(remaining[0]?.n),0,"Synthetic peer cleanup failed");
      console.log("PREVIEW_SYNTHETIC_PEER_CLEANUP=success");
    }catch(error){
      console.error("PREVIEW_SYNTHETIC_PEER_CLEANUP=failed",String(error?.message||error));
      process.exitCode=1;
    }
  }
  if(playerId&&/^izzy_[a-f0-9]{32}$/.test(playerId)){
    try{
      if(kingdomId){
        await db("DELETE FROM world_territories WHERE territory_key=? AND owner_kingdom_id=?",
          ["kingdom_castle_"+kingdomId,kingdomId]);
      }
      await db("DELETE FROM players WHERE player_id=?",[playerId]);
      const remaining=await db("SELECT COUNT(*) AS n FROM players WHERE player_id=?",[playerId]);
      assert.equal(Number(remaining[0]?.n),0,"Synthetic test player cleanup failed");
      console.log("PREVIEW_SYNTHETIC_PLAYER_CLEANUP=success");
    }catch(error){
      console.error("PREVIEW_SYNTHETIC_PLAYER_CLEANUP=failed",String(error?.message||error));
      process.exitCode=1;
    }
  }
  // Verificação final da limpeza das DUAS contas sintéticas: nenhuma das
  // duas pode restar no Preview isolado, ou a próxima prova começa suja.
  const syntheticIds=[playerId,peer?.playerId].filter(id=>typeof id==="string"&&/^izzy_[a-f0-9]{32}$/.test(id));
  if(syntheticIds.length===2){
    try{
      const leftovers=await db("SELECT COUNT(*) AS n FROM players WHERE player_id IN (?,?)",syntheticIds);
      assert.equal(Number(leftovers[0]?.n),0,"Synthetic players cleanup failed");
      console.log("PREVIEW_SYNTHETIC_PLAYERS_CLEANUP=success");
    }catch(error){
      console.error("PREVIEW_SYNTHETIC_PLAYERS_CLEANUP=failed",String(error?.message||error));
      process.exitCode=1;
    }
  }
}

if(!process.exitCode)console.log("PREVIEW_HTTP_SMOKE_RESULT=success; no production queries or writes");
