import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import {DAILY_PACKAGES,DAILY_PACKAGE_COOLDOWN_HOURS,isDailyPackage,legacyPublicOfferBlocked} from "../daily-package-offers.js";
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
  assert.match(worker,/const dailyPurchase=kind==="vip_package"&&isDailyPackage\(item\.name\)/);
  assert.match(worker,/SELECT \?,\?,\?,\?,\?,\?,'BRL',\?,\?,\?,\? WHERE NOT EXISTS/);
  assert.match(worker,/status='approved' AND COALESCE\(reviewed_at,created_at\)>=datetime\('now','-24 hours'\)/);
  assert.match(worker,/DAILY_PACKAGE_LIMIT/);
  assert.match(worker,/dailyLimitHours:DAILY_PACKAGE_COOLDOWN_HOURS/);
  assert.match(arena,/limite: 1 compra a cada 24 horas/);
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

test("Production rejects retired paid packages but preserves skins and isolated compatibility",async()=>{
  const env={ENVIRONMENT:"production"};
  for(const item of DAILY_PACKAGES)assert.equal(legacyPublicOfferBlocked(env,"vip_package",item.name),false);
  for(const name of ["VIP Bronze","Pacote Master de Eldoria","Pacote de integração","Assinatura mensal"])assert.equal(legacyPublicOfferBlocked(env,"vip_package",name),true);
  assert.equal(legacyPublicOfferBlocked(env,"skin","Skin existente"),false);
  assert.equal(legacyPublicOfferBlocked({ENVIRONMENT:"beta"},"vip_package","VIP Bronze"),false);
  const worker=await read("worker.js"),mp=await read("mercadopago-orders.js");
  assert.match(worker,/\.filter\(item=>!legacyPublicOfferBlocked\(env,"vip_package",item\.name\)/);
  assert.match(worker,/if\(legacyPublicOfferBlocked\(env,kind,item\.name\)\)/);
  assert.match(mp,/if\(legacyPublicOfferBlocked\(env,order\.product_kind,order\.product_name\)\)/);
});
