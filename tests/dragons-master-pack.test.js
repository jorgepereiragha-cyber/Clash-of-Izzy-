import test from "node:test";
import assert from "node:assert/strict";
import {DRAGON_CATALOG,DRAGON_BY_KEY,MASTER_DRAGON_KEYS,getDragonCombatBonuses,getDragonCollectionView,getDragonElementalSkill,DRAGON_ELEMENTAL_SKILLS,dragonUpgradeCost,getDragonUpgradePreview} from "../dragon-catalog.js";
import {MASTER_PACK_NAME,MASTER_PACK_GEMS,MASTER_PACK_BONUSES,masterGrantStatements} from "../master-pack.js";
import {readFile} from "node:fs/promises";
test("9 dragões distintos: três de cada cor, somente dourados Master",()=>{
 assert.equal(DRAGON_CATALOG.length,9);
 assert.equal(new Set(DRAGON_CATALOG.map(d=>d.key)).size,9);
 assert.equal(new Set(DRAGON_CATALOG.map(d=>d.name)).size,9);
 for(const [rarity,n] of [["blue",3],["purple",3],["gold",3]]){
  assert.equal(DRAGON_CATALOG.filter(d=>d.rarity===rarity).length,n);
 }
 assert.equal(MASTER_DRAGON_KEYS.length,3);
 assert.ok(DRAGON_CATALOG.filter(d=>d.rarity==="gold").every(d=>d.master));
 assert.ok(DRAGON_CATALOG.filter(d=>d.rarity!=="gold").every(d=>!d.master));
});
test("bônus dos dragões dourados superam roxos e azuis sem ultrapassar 5,5%",()=>{
 const maxPurple=Math.max(...DRAGON_CATALOG.filter(d=>d.rarity==="purple").flatMap(d=>[d.attack,d.defense]));
 for(const dragon of DRAGON_CATALOG){
  const early=getDragonCombatBonuses({dragon_key:dragon.key,level:1,bond:1});
  const late=getDragonCombatBonuses({dragon_key:dragon.key,level:100,bond:100});
  for(const key of ["attackPercent","defensePercent"]){
   assert.ok(early[key]>0&&late[key]>=early[key]);
   assert.ok(late[key]<=5.5);
   if(dragon.rarity==="gold")assert.ok(early[key]>maxPurple);
  }
  assert.equal(DRAGON_BY_KEY[dragon.key].name,dragon.name);
 }
 assert.deepEqual(getDragonCombatBonuses({dragon_key:"made-up"}),{attackPercent:0,defensePercent:0});
});
test("coleção marca um único dragão equipado e preserva o inicial",()=>{
 const collection=getDragonCollectionView(["ember_wyrm","storm_rune"],"storm_rune");
 assert.equal(collection.filter(x=>x.owned).length,2);
 assert.equal(collection.filter(x=>x.equipped).length,1);
 assert.ok(collection.find(x=>x.key==="ember_wyrm").owned);
});
test("Master só é concedido com compra aprovada e ledger único",async()=>{
 const migration=await readFile(new URL("../migrations/0030_dragons_master_mailbox.sql",import.meta.url),"utf8");
 assert.match(migration,/UNIQUE REFERENCES kingdoms/);
 assert.match(migration,/PRIMARY KEY\(kingdom_id,dragon_key\)/);
 assert.match(migration,/UNIQUE\(kingdom_id,source_key\)/);
 assert.match(migration,/Pacote Master de Eldoria/);
 assert.equal(MASTER_PACK_GEMS,10000);
 assert.equal(MASTER_PACK_NAME,"Pacote Master de Eldoria");
 assert.deepEqual(MASTER_PACK_BONUSES.dragons,MASTER_DRAGON_KEYS);
 const sql=[];
 const db={prepare(statement){sql.push(statement);return {bind(){return {sql:statement}}}}};
 assert.equal(masterGrantStatements(db,123).length,6);
 assert.ok(sql.some(s=>s.includes("status='approved'")));
 assert.ok(sql.some(s=>s.includes("AND changes()=1")));
 assert.equal(sql.filter(s=>s.includes("INSERT OR IGNORE INTO kingdom_dragons")).length,3);
});

test("Worker valida propriedade dos dragões e bloqueia resgate duplicado de mensagens",async()=>{
 const worker=await readFile(new URL("../worker.js",import.meta.url),"utf8");
 const game=await readFile(new URL("../game-adapter.js",import.meta.url),"utf8");
 const page=await readFile(new URL("../kingdom.html",import.meta.url),"utf8");
 for(const type of ["dragon_unlock","dragon_equip","mail_read","mail_claim"])assert.ok(worker.includes('type==="'+type+'"'));
 assert.match(worker,/if\(dragon\.master\)return json\(/);
 assert.match(worker,/EXISTS\(SELECT 1 FROM kingdom_dragons WHERE kingdom_id=\? AND dragon_key=\?\)/);
 assert.match(worker,/reward_key='welcome_v1' AND claimed_at IS NULL/);
 for(const table of ["kingdom_dragons","kingdom_mailbox","master_bonus_claims"])assert.ok(worker.includes('"'+table+'"'),"health schema missing "+table);
 assert.match(worker,/UPDATE kingdoms SET food=food\+1000,wood=wood\+500 WHERE id=\? AND changes\(\)=1/);
 assert.match(worker,/dragonAttackBonusPercent:getDragonCombatBonuses\(dragon\)/);
 assert.match(worker,/dragonDefenseBonusPercent:getDragonCombatBonuses\(dragon\)/);
 assert.match(game,/heroAttackBonusPercent\) \|\| 0, 0, 20/);
 assert.match(game,/dragonAttackBonusPercent\) \|\| 0, 0, 5\.5/);
 for(const id of ["dragonCollection","kingdomMailbox","kingdomBackpack"])assert.ok(page.includes('id="'+id+'"'));
});

test("beta dragon progression binds key and level, and rejects replay",async()=>{
 const worker=await readFile(new URL("../worker.js",import.meta.url),"utf8");
 const page=await readFile(new URL("../kingdom.html",import.meta.url),"utf8");
 const start=worker.indexOf('type==="dragon_upgrade"');
 const end=worker.indexOf('type==="hero_summon"',start);
 assert.ok(start>=0&&end>start);
 const action=worker.slice(start,end);
 assert.match(action,/body\.expectedLevel!==level\|\|body\.dragonKey!==dragonKey/);
 assert.match(action,/level=\? AND dragon_key=\? AND changes\(\)=1/);
 assert.match(action,/INSERT INTO kingdom_events.*WHERE changes\(\)=1/);
 assert.match(page,/type:"dragon_upgrade",dragonKey:dragon\.key,expectedLevel:level/);
});

test("individual dragon progress is not transferred to another creature",()=>{
 const collection=getDragonCollectionView(["ember_wyrm","mist_talon"],"mist_talon",3,5,[
  {dragon_key:"ember_wyrm",level:50,bond:70},{dragon_key:"mist_talon",level:3,bond:5}
 ]);
 assert.equal(collection.find(x=>x.key==="ember_wyrm").level,50);
 assert.equal(collection.find(x=>x.key==="mist_talon").level,3);
 assert.equal(collection.find(x=>x.key==="sun_ascendant").level,1);
 assert.deepEqual(getDragonCombatBonuses({dragon_key:"ember_wyrm",level:50,bond:70}),
  {attackPercent:collection[0].attackPercent,defensePercent:collection[0].defensePercent});
 assert.equal(collection.filter(x=>x.equipped).length,1);
});

test("nine elemental passives unlock by both individual level and bond, without increasing cap",()=>{
 assert.equal(Object.keys(DRAGON_ELEMENTAL_SKILLS).length,9);
 for(const dragon of DRAGON_CATALOG){
  const get=(level,bond)=>getDragonElementalSkill({dragon_key:dragon.key,level,bond});
  assert.equal(get(19,100).rank,0);
  assert.equal(get(100,19).rank,0);
  assert.equal(get(20,20).rank,1);
  assert.equal(get(50,50).rank,2);
  assert.equal(get(80,80).rank,3);
  assert.equal(get(100,100).nextMilestone,null);
  assert.ok(get(100,100).attackPercent+get(100,100).defensePercent<=0.300000001);
  const total=getDragonCombatBonuses({dragon_key:dragon.key,level:100,bond:100});
  assert.ok(total.attackPercent<=5.5&&total.defensePercent<=5.5);
 }
 for(const key of ["constructor","__proto__","missing"]){
  assert.equal(getDragonElementalSkill({dragon_key:key}),null);
  assert.deepEqual(getDragonCombatBonuses({dragon_key:key}),{attackPercent:0,defensePercent:0});
 }
 const base=0.65+0.25*19/99+0.1*19/99;
 const skill=getDragonElementalSkill({dragon_key:"ember_wyrm",level:20,bond:20});
 assert.equal(getDragonCombatBonuses({dragon_key:"ember_wyrm",level:20,bond:20}).attackPercent,Number((1.1*base+skill.attackPercent).toFixed(2)));
 const view=getDragonCollectionView(["ember_wyrm","mist_talon"],"mist_talon",50,50,[{dragon_key:"ember_wyrm",level:1,bond:1}]);
 assert.equal(view.find(x=>x.key==="ember_wyrm").elementalSkill.rank,0);
 assert.equal(view.find(x=>x.key==="mist_talon").elementalSkill.rank,2);
});


test("preview de evolução usa a mesma economia e fórmulas de combate para os nove dragões",()=>{
 for(const d of DRAGON_CATALOG){
  for(const level of [1,19,49,79,99]){
   const row={dragon_key:d.key,level,bond:Math.min(100,level+1)};
   const next=getDragonUpgradePreview(row);
   assert.deepEqual(next.cost,{food:250*level,wood:150*level,stone:100*level,iron:25*level});
   assert.equal(next.level,level+1);assert.equal(next.bond,Math.min(100,row.bond+2));
   const expected={dragon_key:d.key,level:next.level,bond:next.bond};
   assert.deepEqual({attackPercent:next.attackPercent,defensePercent:next.defensePercent},getDragonCombatBonuses(expected));
   assert.deepEqual(next.elementalSkill,getDragonElementalSkill(expected));
   assert.ok(next.attackPercent<=5.5&&next.defensePercent<=5.5);
  }
  assert.equal(getDragonUpgradePreview({dragon_key:d.key,level:100,bond:100}),null);
 }
 for(const invalid of [0,100,1.5,Infinity,NaN,"2"])assert.equal(dragonUpgradeCost(invalid),null);
 const view=getDragonCollectionView(["ember_wyrm","mist_talon"],"mist_talon",19.9,Infinity,[{dragon_key:"ember_wyrm",level:50,bond:50}]);
 assert.equal(view.find(d=>d.key==="ember_wyrm").nextUpgrade,null);
 const active=view.find(d=>d.equipped);assert.equal(active.level,19);assert.equal(active.bond,1);assert.equal(active.nextUpgrade.level,20);
 assert.equal(view.filter(d=>d.nextUpgrade).length,1);
});
test("a interface consome o custo autoritativo e o Worker reutiliza a mesma regra",async()=>{
 const [worker,page]=await Promise.all(["../worker.js","../kingdom.html"].map(p=>readFile(new URL(p,import.meta.url),"utf8")));
 assert.match(worker,/const cost=dragonUpgradeCost\(level\)/);
 assert.match(page,/const next=dragon\.nextUpgrade/);
 assert.doesNotMatch(page,/const costs=\{food:250\*level/);
});

test("Guardião Esmeralda usa quatro artes por afinidade canônica",async()=>{
 const read=p=>readFile(new URL("../"+p,import.meta.url),"utf8");
 const [m,h,atlas]=await Promise.all([read("assets/3d/manifest.json"),read("kingdom.html"),read("assets/art/eldoria/hud.svg")]);
 const {resolveEntity2DAsset}=await import("../scripts/kingdom-2d-art-atlas.js");
 const manifest=JSON.parse(m),key="jade_guardian",seen=new Set();
 assert.match(h,/card\.dataset\.entityArtTier=String\(rank\+1\)/);
 for(const [level,bond,want] of [[19,100,0],[20,20,1],[50,49,1],[50,50,2],[80,79,2],[80,80,3]]){
  const {elementalSkill:{rank}}=getDragonCollectionView([key],key,level,bond).find(d=>d.key===key);
  assert.equal(rank,want);
  const {src}=resolveEntity2DAsset(manifest,"dragons",key,{tier:rank+1});
  const symbol=src.split("#")[1];
  const markup=atlas.match(new RegExp('<symbol id="'+symbol+'"[^>]*>([\\s\\S]*?)</symbol>'));
  assert.ok(markup,symbol);
  seen.add(markup[1].match(/d="[^"]+"/g)?.join("|")??markup[1]);
 }
 assert.equal(seen.size,4);
});
