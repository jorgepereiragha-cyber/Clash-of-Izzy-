import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { createHmac } from "node:crypto";
import worker from "../worker.js";
import {DAILY_PACKAGES,DAILY_PACKAGE_COOLDOWN_HOURS,isDailyPackage,matchesDailyPackage,isRetiredPackage} from "../daily-package-offers.js";
const read=async path=>readFile(new URL("../"+path,import.meta.url),"utf8");
test("Eight daily tiers preserve existing prices and offer increasing gems",()=>{
  assert.equal(DAILY_PACKAGES.length,8);
  assert.deepEqual(DAILY_PACKAGES.map(item=>item.priceBRL),[3.99,6.99,9.99,49.99,150,200,300,350]);
  assert.deepEqual(DAILY_PACKAGES.map(item=>item.gems),[35,65,100,600,1950,2700,4200,5000]);
  assert.equal(new Set(DAILY_PACKAGES.map(item=>item.name)).size,8);
  assert.equal(DAILY_PACKAGE_COOLDOWN_HOURS,24);
  for(const item of DAILY_PACKAGES)assert.equal(isDailyPackage(item.name),true);
  assert.equal(isDailyPackage("VIP Ouro"),false);
});
test("Migrations seed prices once and never grant value without a confirmed purchase",async()=>{
  const first=await read("migrations/0031_entry_package_399.sql");
  const second=await read("migrations/0032_daily_packages.sql");
  assert.match(first,/Pacote Inicial de Eldoria', 3\.99, 35/);
  assert.match(second,/Pacote Diário de Eldoria',9\.99,100/);
  assert.match(second,/Pacote Premium Diário de Eldoria',49\.99,600/);
  assert.match(second,/INSERT OR IGNORE INTO vip_packages/);
  assert.doesNotMatch(second,/UPDATE players|INSERT INTO players|INSERT INTO player_skins/i);
});
test("Daily purchase guard is atomic in D1 and checks only approved orders from rolling last 24h",async()=>{
  const worker=await read("worker.js"),arena=await read("arena.html");
  assert.match(worker,/const dailyPurchase=kind==="vip_package"/);
  assert.match(worker,/SELECT \?,\?,\?,\?,\?,\?,'BRL',\?,\?,\?,\? WHERE NOT EXISTS/);
  assert.match(worker,/status='approved' AND COALESCE\(reviewed_at,created_at\)>datetime\('now','-\$\{DAILY_PACKAGE_COOLDOWN_HOURS\} hours'\)/);
  assert.match(worker,/DAILY_PACKAGE_LIMIT/);
  assert.match(worker,/dailyLimitHours:DAILY_PACKAGE_COOLDOWN_HOURS/);
  assert.match(arena,/1 compra a cada/);
});

test("Daily purchase SQL enforces 24h, independent products and pending uniqueness on the real schema",async()=>{
  const db=new DatabaseSync(":memory:");
  try {
    db.exec("PRAGMA foreign_keys=ON; CREATE TABLE players(id INTEGER PRIMARY KEY); CREATE TABLE kingdoms(id INTEGER PRIMARY KEY); INSERT INTO players VALUES(1),(2); INSERT INTO kingdoms VALUES(10),(20);");
    db.exec(await read("migrations/0011_purchase_requests.sql"));
    const source=await read("worker.js");
    const sqlStart=source.indexOf('"INSERT INTO purchase_requests(player_id,kingdom_id,product_kind,product_id,product_name,price_brl,currency,gems_amount,payment_method,payment_reference,request_key) " +');
    assert.ok(sqlStart>=0);
    const chunk=source.slice(sqlStart,source.indexOf(").bind(",sqlStart));
    // Extract the literal production query, including the configured cooldown,
    // without evaluating JavaScript or maintaining a second SQL implementation.
    const fragments=[...chunk.matchAll(/"([^"\n]*)"|`([^`\n]*)`/g)].map(m=>m[1]??m[2]);
    assert.equal(fragments.length,4);
    const sql=fragments.join("").replace("${DAILY_PACKAGE_COOLDOWN_HOURS}",String(DAILY_PACKAGE_COOLDOWN_HOURS));
    const insert=db.prepare(sql);
    let counter=0;
    function purchase(player,product){
      const offer=DAILY_PACKAGES[product-1];
      return insert.run(player,player*10,"vip_package",product,offer.name,offer.priceBRL,offer.gems,"pix",null,"daily-regression-"+(++counter),player,product);
    }
    assert.equal(purchase(1,1).changes,1);
    assert.throws(()=>purchase(1,1),/UNIQUE constraint failed/);
    db.exec("UPDATE purchase_requests SET status='approved',reviewed_at=datetime('now','-23 hours') WHERE player_id=1 AND product_id=1");
    assert.equal(purchase(1,1).changes,0);
    assert.equal(purchase(1,2).changes,1);
    assert.equal(purchase(2,1).changes,1);
    db.exec("UPDATE purchase_requests SET reviewed_at=datetime('now','-24 hours','-1 second') WHERE player_id=1 AND product_id=1 AND status='approved'");
    assert.equal(purchase(1,1).changes,1);
    assert.throws(()=>purchase(1,1),/UNIQUE constraint failed/);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM purchase_requests WHERE player_id=1 AND product_id=1 AND status='pending'").get().n,1);
  } finally {db.close();}
});

test("Expanded catalog seed is idempotent and leaves existing prices and IDs untouched",async()=>{
  const db=new DatabaseSync(":memory:");
  try {
    db.exec("CREATE TABLE vip_packages(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL UNIQUE,price_brl REAL NOT NULL CHECK(price_brl>0),gems INTEGER NOT NULL DEFAULT 0)");
    const insert=db.prepare("INSERT INTO vip_packages(name,price_brl,gems) VALUES(?,?,?)");
    for(const item of DAILY_PACKAGES.filter(item=>[3.99,9.99,49.99].includes(item.priceBRL)))insert.run(item.name,item.priceBRL,item.gems);
    const original=db.prepare("SELECT * FROM vip_packages ORDER BY id").all();
    const sql=await read("migrations/0056_daily_package_expansion.sql");
    db.exec(sql);db.exec(sql);
    const actual=db.prepare("SELECT name,price_brl,gems FROM vip_packages ORDER BY price_brl").all().map(r=>[r.name,r.price_brl,r.gems]);
    assert.deepEqual(actual,DAILY_PACKAGES.map(item=>[item.name,item.priceBRL,item.gems]));
    assert.deepEqual(db.prepare("SELECT * FROM vip_packages WHERE id<=3 ORDER BY id").all(),original);
  } finally { db.close(); }
});

test("The daily allowlist rejects retired packages and invalid prices or grants",()=>{
  for(const offer of DAILY_PACKAGES){
    assert.equal(isRetiredPackage("vip_package",offer.name),false);
    assert.equal(matchesDailyPackage(offer.name,offer.priceBRL,offer.gems),true);
    assert.equal(matchesDailyPackage(offer.name,offer.priceBRL+0.001,offer.gems),false);
    assert.equal(matchesDailyPackage(offer.name,offer.priceBRL,offer.gems+1),false);
  }
  for(const name of ["VIP Bronze","Pacote Master de Eldoria","Apoio Escudeiro","Assinatura mensal"]){
    assert.equal(isRetiredPackage("vip_package",name),true);
    assert.equal(matchesDailyPackage(name,50,500),false);
  }
  assert.equal(isRetiredPackage("skin","Skin existente"),false);
});

test("New payment actions require an order matching the daily catalog", async()=>{
  const sessionSecret="sandbox-daily-catalog-test";
  const playerId="player-daily-catalog-test";
  const body=Buffer.from(JSON.stringify({
    sub:playerId,scope:"game",exp:Math.floor(Date.now()/1000)+60
  })).toString("base64url");
  const signature=createHmac("sha256",sessionSecret).update(body).digest("base64url");
  const entry=DAILY_PACKAGES[0];
  const scenarios=[
    {name:"Assinatura mensal",price:entry.priceBRL,gems:entry.gems,code:"LEGACY_PACKAGE_DISABLED"},
    {name:entry.name,price:entry.priceBRL+1,gems:entry.gems,code:"DAILY_PACKAGE_CATALOG_MISMATCH"},
    {name:entry.name,price:entry.priceBRL,gems:entry.gems+1,code:"DAILY_PACKAGE_CATALOG_MISMATCH"},
    {name:entry.name,price:entry.priceBRL,gems:entry.gems}
  ];
  for(const [route,method,keyed] of [
    ["pix-instructions","pix"],
    ["checkout","mercadopago_link"],
    ["purchase-request","mercadopago_link",true],
    ["purchase-request","mercadopago_link",false]
  ]){
    for(const offer of scenarios){
      const order={
        id:1,product_kind:"vip_package",product_id:1,product_name:offer.name,price_brl:offer.price,gems_amount:offer.gems,currency:"BRL",
        status:"pending",payment_method:method,mp_order_id:"sandbox-existing",
        mp_checkout_url:"https://www.mercadopago.com.br/checkout"
      };
      const env={
        ENVIRONMENT:"preview",SESSION_SECRET:sessionSecret,COMMERCIAL_SALES_ENABLED:"true",
        MP_PAYMENTS_ENABLED:"true",MP_ACCESS_TOKEN:"sandbox",MP_WEBHOOK_SECRET:"sandbox",
        NUBANK_PIX_ENABLED:"true",NUBANK_PIX_RECEIVER_VERIFIED:"true",NUBANK_PIX_KEY:"12345678909",
        DB: {
          prepare(sql) {
            return {
              bind() {
                return {
                  async first() {
                    if (sql.includes("AS version FROM players")) return {version:null};
                    if (sql.includes("INSERT INTO api_rate_limits")) return {request_count:1};
                    if (sql.includes("AND request_key=?")) return keyed?order:null;
                    if (sql.includes("FROM purchase_requests")) return order;
                    if (sql.includes("FROM players WHERE player_id")) return {id:1,player_id:playerId};
                    if (sql.includes("FROM kingdoms")) return {id:1};
                    if (sql.includes("FROM vip_packages")) return {id:1,name:entry.name,price_brl:entry.priceBRL,gems:entry.gems};
                    assert.fail("Unexpected query: "+sql);
                  }
                };
              }
            };
          }
        }
      };
      const input=route==="purchase-request"
        ? {kind:"vip_package",itemId:order.product_id,requestKey:"daily-order-test",paymentMethod:method}
        : {requestId:order.id};
      const response=await worker.fetch(new Request("https://eldoria.invalid/api/store/"+route,{
        method:"POST",headers:{Authorization:"Bearer "+body+"."+signature,"Content-Type":"application/json"},
        body:JSON.stringify(input)
      }),env);
      const data=await response.json();
      if(offer.code){
        assert.equal(response.status,409);
        assert.equal(data.code,offer.code);
        assert.equal(data.pixKey,undefined);
        assert.equal(data.checkoutUrl,undefined);
        assert.equal(data.request,undefined);
      }else{
        assert.equal(response.status,200);
        if(method==="pix")assert.equal(data.amountBRL,3.99);
        else assert.equal(data.reused,true);
      }
    }
  }
});

 test("Store clarifies optional one-time purchases and no automatic renewal", async()=>{
  const arena=await read("arena.html");
  const catalog=arena.slice(arena.indexOf("async function loadCatalog()"),arena.indexOf("async function loadPaymentMethods()"));
  assert.match(catalog,/Compras opcionais e avulsas/);
  assert.match(catalog,/Sem assinatura ou renovação automática/);
  assert.match(catalog,/jogar não gera cobrança/);
  assert.match(catalog,/por compra/);
  assert.match(catalog,/1 compra a cada/);
 });
