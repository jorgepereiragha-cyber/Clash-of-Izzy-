import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { DAILY_REWARDS,nextRewardDay } from "../daily-rewards.js";
import { finalizeSupportOrder } from "../support-orders.js";

const read=path=>readFile(new URL("../"+path,import.meta.url),"utf8");

test("sete dias de recompensas têm valores fixos e sequência UTC determinística",()=>{
  assert.deepEqual(DAILY_REWARDS.map(reward=>reward.day),[1,2,3,4,5,6,7]);
  assert.deepEqual(DAILY_REWARDS.map(reward=>reward.gems),[50,0,100,0,150,0,500]);
  assert.equal(DAILY_REWARDS[6].heroFragments,1);
  assert.equal(nextRewardDay(undefined,0,"2026-11-22"),1);
  assert.equal(nextRewardDay("2026-11-21",1,"2026-11-22"),2);
  assert.equal(nextRewardDay("2026-11-21",7,"2026-11-22"),1);
  assert.equal(nextRewardDay("2026-11-20",3,"2026-11-22"),1);
  assert.equal(nextRewardDay("2026-11-22",3,"2026-11-22"),1);
});

test("ledger de resgates usa chave única e créditos protegidos por changes()",async()=>{
  const [daily,migration,tutorial,onboardingMigration]=await Promise.all([
    read("daily-rewards.js"),read("migrations/0037_daily_login_rewards.sql"),
    read("onboarding-bonus.js"),read("migrations/0038_onboarding_bonus.sql")
  ]);
  assert.match(migration,/PRIMARY KEY\(player_id, claim_date\)/);
  assert.match(daily,/INSERT OR IGNORE INTO daily_reward_claims/);
  assert.match(daily,/UPDATE players SET gems=gems\+CASE/);
  assert.match(daily,/AND changes\(\)=1/);
  assert.match(onboardingMigration,/player_id INTEGER PRIMARY KEY/);
  assert.match(tutorial,/INSERT OR IGNORE INTO onboarding_bonus_claims/);
  assert.match(tutorial,/UPDATE players SET gems=gems\+500 WHERE player_id=\? AND changes\(\)=1/);
  assert.match(tutorial,/queue_type='construction' AND q\.target_key='farm'/);
  assert.match(tutorial,/queue_type='training'/);
});

test("UI de reino e rotas autenticadas estão integradas",async()=>{
  const [html,ui,worker,sw]=await Promise.all([
    read("kingdom.html"),read("player-engagement.js"),read("worker.js"),read("sw.js")
  ]);
  for(const id of ["onboardingPanel","onboardingClaim","dailyRewardsPanel","dailyClaim","onboardingStatus"])
    assert.ok(html.includes('id="'+id+'"'),"missing "+id);
  assert.match(html,/src="\/player-engagement\.js"/);
  assert.match(ui,/Authorization:"Bearer "\s*\+\s*auth/);
  assert.match(ui,/\/api\/game\/analytics/);
  assert.match(worker,/\/api\/game\/onboarding/);
  assert.match(worker,/\/api\/game\/daily-reward/);
  assert.match(sw,/player-engagement\.js/);
  assert.ok(Number(sw.match(/clash-of-izzy-shell-v(\d+)/)?.[1]) >= 54, "PWA cache must include kingdom session recovery");
});

test("contribuições históricas continuam conciliáveis, sem créditos de jogo",async()=>{
  const [module,sql,mp,portal]=await Promise.all([
    read("support-orders.js"),read("migrations/0039_support_orders.sql"),
    read("mercadopago-orders.js"),read("portal.html")
  ]);
  assert.match(mp,/finalizeSupportOrder/);
  assert.doesNotMatch(module,/createSupportCheckout|UPDATE players SET gems|INSERT INTO player_skins/);
  assert.doesNotMatch(portal,/href="\/apoie\.html"/);
  assert.doesNotMatch(portal,/api\/public\/stats|supportTotalCents|id="support-goal"/);
  assert.doesNotMatch(portal,/1247|8542|clashofizzy@pix\.com/);

  const db=new DatabaseSync(":memory:");
  try{
    db.exec("CREATE TABLE players(id INTEGER PRIMARY KEY,gems INTEGER NOT NULL); INSERT INTO players VALUES(1,100);");
    db.exec(sql);
    db.exec(`INSERT INTO support_orders(player_id,tier,amount_cents,request_key,external_reference,idempotency_key,mp_order_id)
      VALUES(1,'escudeiro',1000,'historical-key','historical-reference','historical-idempotency','historical-order')`);
    const env={DB:{prepare(query){
      const statement=db.prepare(query);
      return {bind(...values){return {
        first:()=>statement.get(...values),
        run:()=>({meta:{changes:statement.run(...values).changes}})
      };}};
    }}};
    const ctx={json:payload=>payload};
    const providerOrder={
      external_reference:"historical-reference",status:"processed",currency:"BRL",total_amount:"10.00",
      total_paid_amount:"10.00",transactions:{payments:[{status:"processed",paid_amount:"10.00"}]}
    };
    const reconcile=order=>finalizeSupportOrder(env,"historical-order",order,ctx);
    assert.equal((await reconcile({...providerOrder,total_paid_amount:"9.99"})).pending,true);
    assert.equal((await reconcile(providerOrder)).reused,false);
    assert.equal((await reconcile(providerOrder)).reused,true);
    assert.equal(db.prepare("SELECT status FROM support_orders").get().status,"approved");
    assert.equal(db.prepare("SELECT gems FROM players").get().gems,100);
  }finally{
    db.close();
  }
});
