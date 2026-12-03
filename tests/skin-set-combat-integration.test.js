import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { simulateBattle } from "../game-adapter.js";
import { SKIN_SET_CATALOG, getSkinSetBonuses } from "../skin-sets.js";

test("bônus de conjunto aumenta poder de ataque no simulador server-authoritative", () => {
  const set = SKIN_SET_CATALOG.find(item => item.id === "egyptian_solar_court");
  const equipped = set.items.map(item => ({ item_id: item.id, equipped_slot: item.slot }));
  const bonuses = getSkinSetBonuses(equipped);
  const base = {
    army: [{ unit_type: "swordsman", quantity: 100, tier: 1 }],
    castleLevel: 1,
    defenderLevel: 1,
    heroLevel: 1,
    dragonLevel: 1,
    researchLevel: 0,
    castlePowerBonusPercent: 0,
    criticalSeed: 123456,
    roll: 1
  };
  const withoutSet = simulateBattle(base);
  const withSet = simulateBattle({
    ...base,
    skinSetAttackBonusPercent: bonuses.attackPercent,
    skinSetDefenseBonusPercent: bonuses.defensePercent,
    skinSetHealthBonusPercent: bonuses.healthPercent,
    skinSetCriticalChancePercent: bonuses.criticalChancePercent
  });
  assert.ok(withSet.attackerPower > withoutSet.attackerPower);
});

test("Worker valida equipamento por propriedade e aplica bônus dos conjuntos no combate", async () => {
  const worker = await readFile(new URL("../worker.js", import.meta.url), "utf8");
  assert.ok(worker.includes('type==="skin_set_equip"'));
  assert.ok(worker.includes("Você precisa adquirir esta peça antes de equipá-la."));
  assert.ok(worker.includes("SELECT item_id,kind,acquired_at,equipped_slot FROM kingdom_cosmetics"));
  assert.ok(worker.includes("skinSetAttackBonusPercent:cosmeticState.skinSetBonuses.attackPercent"));
  assert.ok(worker.includes("skinSetDefenseBonusPercent:cosmeticState.skinSetBonuses.defensePercent"));
  assert.ok(worker.includes("skin_sets:cosmeticState.skinSetBonuses"));
});

test("batalha PvE direta aplica bônus das coleções cosméticas equipadas e registra o replay", async () => {
  const worker = await readFile(new URL("../worker.js", import.meta.url), "utf8");
  const start = worker.indexOf('}else if(type==="battle"){');
  const end = worker.indexOf('}else if(type==="rename"){', start);
  assert.ok(start >= 0 && end > start, "rota da batalha PvE não encontrada");
  const battleRoute = worker.slice(start, end);
  assert.ok(battleRoute.includes("getCosmeticState(env,k.id)"));
  assert.ok(battleRoute.includes("skinSetAttackBonusPercent:cosmeticState.skinSetBonuses.attackPercent"));
  assert.ok(battleRoute.includes("skinSetDefenseBonusPercent:cosmeticState.skinSetBonuses.defensePercent"));
  assert.ok(battleRoute.includes("skinSetHealthBonusPercent:cosmeticState.skinSetBonuses.healthPercent"));
  assert.ok(battleRoute.includes("skinSetCriticalChancePercent:cosmeticState.skinSetBonuses.criticalChancePercent"));
  assert.ok(battleRoute.includes("skin_sets:cosmeticState.skinSetBonuses"));
});

test("migração de loadout é aditiva e não apaga itens existentes", async () => {
  const migration = await readFile(new URL("../migrations/0029_skin_set_gallery.sql", import.meta.url), "utf8");
  assert.ok(migration.includes("ADD COLUMN equipped_slot TEXT"));
  assert.ok(migration.includes("idx_kingdom_cosmetics_equipped_slot"));
  assert.doesNotMatch(migration, /DROP TABLE|DELETE FROM kingdom_cosmetics/i);
});

test("slots adulterados não alteram o resultado de combate nem geram bônus duplicados", () => {
  const set = SKIN_SET_CATALOG.find(item => item.id === "egyptian_solar_court");
  assert.ok(set);
  const base = {
    army: [{ unit_type: "swordsman", quantity: 100, tier: 1 }],
    castleLevel: 1, defenderLevel: 1, heroLevel: 1, dragonLevel: 1,
    researchLevel: 0, castlePowerBonusPercent: 0, criticalSeed: 123456, roll: 1
  };
  const simulate = (rows) => {
    const bonus = getSkinSetBonuses(rows);
    return simulateBattle({
      ...base,
      skinSetAttackBonusPercent: bonus.attackPercent,
      skinSetDefenseBonusPercent: bonus.defensePercent,
      skinSetHealthBonusPercent: bonus.healthPercent,
      skinSetCriticalChancePercent: bonus.criticalChancePercent
    });
  };
  const invalid = set.items.map(item => ({
    item_id: item.id, equipped_slot: item.slot === "head" ? "body" : "head"
  }));
  invalid.push({item_id: "constructor", equipped_slot: "aura"});
  assert.deepEqual(simulate(invalid), simulate([]));
  const valid = set.items.map(item => ({ item_id: item.id, equipped_slot: item.slot }));
  const legit = simulate(valid);
  assert.ok(legit.attackerPower > simulate([]).attackerPower);
  assert.deepEqual(simulate([...valid, ...valid, ...invalid]), legit);
  for (const row of legit.troopResults) {
    assert.equal(row.initialQuantity, row.losses + row.survivors);
  }
});


test("equipamento de skin rejeita chaves herdadas e não limpa slot se a propriedade desaparecer antes do lote", async t => {
  const {DatabaseSync}=await import("node:sqlite");
  const {PANTHEON_SKIN_ITEMS}=await import("../skin-sets.js");
  const worker=await readFile(new URL("../worker.js",import.meta.url),"utf8");
  const marker='}else if(type==="skin_set_equip"){';
  const start=worker.indexOf(marker);
  const end=worker.indexOf('}else if(type==="skin_set_unequip"){',start);
  assert.ok(start>=0&&end>start);
  const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
  const equip=new AsyncFunction("body","env","k","PANTHEON_SKIN_ITEMS","json",worker.slice(start+marker.length,end));
  const db=new DatabaseSync(":memory:");
  t.after(()=>db.close());
  db.exec("CREATE TABLE kingdom_cosmetics(kingdom_id INTEGER,item_id TEXT,equipped_slot TEXT,PRIMARY KEY(kingdom_id,item_id)); CREATE UNIQUE INDEX unique_slot ON kingdom_cosmetics(kingdom_id,equipped_slot) WHERE equipped_slot IS NOT NULL; CREATE TABLE kingdom_events(kingdom_id INTEGER,event_type TEXT,payload_json TEXT);");
  const first=SKIN_SET_CATALOG[0].items[0], second=SKIN_SET_CATALOG[1].items[0];
  const insert=db.prepare("INSERT INTO kingdom_cosmetics VALUES(?,?,?)");
  insert.run(1,first.id,first.slot);insert.run(1,second.id,null);insert.run(2,second.id,second.slot);
  let reads=0,removeBeforeBatch=false;
  const env={DB:{prepare(sql){return {bind(...args){return {first:async()=>{reads++;return db.prepare(sql).get(...args)},execute:()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}}},async batch(statements){
    if(removeBeforeBatch)db.prepare("DELETE FROM kingdom_cosmetics WHERE kingdom_id=1 AND item_id=?").run(second.id);
    db.exec("BEGIN");
    try{const results=statements.map(s=>s.execute());db.exec("COMMIT");return results;}catch(error){db.exec("ROLLBACK");throw error;}
  }}};
  const run=id=>equip({itemId:id},env,{id:1},PANTHEON_SKIN_ITEMS,(body,status)=>({body,status}));
  for(const id of ["constructor","__proto__","toString","unknown"])assert.equal((await run(id)).status,400);
  assert.equal(reads,0);
  removeBeforeBatch=true;
  assert.equal((await run(second.id)).status,409);
  assert.equal(db.prepare("SELECT equipped_slot FROM kingdom_cosmetics WHERE kingdom_id=1 AND item_id=?").get(first.id).equipped_slot,first.slot);
  assert.equal((await run(second.id)).status,404);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM kingdom_events").get().n,0);
  removeBeforeBatch=false;
  insert.run(1,second.id,null);
  assert.equal(await run(second.id),undefined);
  assert.equal(db.prepare("SELECT equipped_slot FROM kingdom_cosmetics WHERE kingdom_id=1 AND item_id=?").get(first.id).equipped_slot,null);
  assert.equal(db.prepare("SELECT equipped_slot FROM kingdom_cosmetics WHERE kingdom_id=1 AND item_id=?").get(second.id).equipped_slot,second.slot);
  assert.equal(db.prepare("SELECT equipped_slot FROM kingdom_cosmetics WHERE kingdom_id=2 AND item_id=?").get(second.id).equipped_slot,second.slot);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM kingdom_events").get().n,1);
});
