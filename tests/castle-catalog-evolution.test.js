import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {existsSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {dirname,join} from "node:path";
import {
  CASTLE_LEVELS,PRESTIGE_LEVELS,BUILDING_CATALOG,BUILDING_TYPES,
  CASTLE_ART,CASTLE_VISUAL_STAGES,
  castleLevelEntry,getCastleLevel,getPrestigeLevel,getBuilding,
  castleUpgradeCost,buildingUpgradeCost,buildingBaseCost,
  castleMaterialsForUpgrade,buildingUpgradeCheck,isDuplicateUpgrade,
  castleUpgradeDurationSeconds,marchBaseCapacity,marchSlotsFor,
  wallMaxHp,wallDefensePower,wallIntegrityPercent,wallIntegrityBand,wallState,
  hospitalCapacity,troopCapacity,rallyCapacity,warehouseCapacities,
  prestigeUpgradeCheck,castlePanel,validateCastleCatalog,
  visualStageForPrestige,visualStageForCastleLevel,unlocksForCastleLevel,
  nextCastleUnlocks
} from "../castle-catalog.js";
import {CASTLE_VIP_GEM_COSTS,getCastleVipBonuses} from "../castle-vip.js";

const ROOT=dirname(dirname(fileURLToPath(import.meta.url)));
const read=async rel=>readFile(join(ROOT,rel),"utf8");

test("catálogo válido: 30 níveis, 7 Prestígios, 16 edifícios, sem nomes repetidos",()=>{
  assert.deepEqual(validateCastleCatalog(),[]);
  assert.equal(CASTLE_LEVELS.length,30);
  assert.equal(PRESTIGE_LEVELS.length,7);
  assert.equal(BUILDING_TYPES.length,16);
  const levelNames=CASTLE_LEVELS.map(e=>e.name);
  assert.equal(new Set(levelNames).size,30);
  const prestigeNames=PRESTIGE_LEVELS.map(e=>e.name);
  assert.equal(new Set(prestigeNames).size,7);
  const buildingNames=BUILDING_TYPES.map(t=>BUILDING_CATALOG[t].name);
  assert.equal(new Set(buildingNames).size,16);
  const all=[...levelNames,...prestigeNames,...buildingNames];
  assert.equal(new Set(all).size,all.length);
  for(const entry of CASTLE_LEVELS){
    assert.equal(entry.level,CASTLE_LEVELS.indexOf(entry)+1);
    assert.ok(entry.role.length>20);
    assert.ok(entry.visualDetail.length>10);
    assert.ok(entry.unlocks.length>=3);
    assert.equal(entry.marchBase,400+entry.level*2000);
    assert.equal(entry.buildingCap,entry.level);
    assert.equal(entry.artStatus,"existe");
    assert.equal(entry.dedicatedArt,"em_producao");
  }
  for(const entry of PRESTIGE_LEVELS){
    assert.ok(entry.role.length>20);
    assert.equal(entry.unlocks.length,entry.prestige===7?2:1);
  }
});

test("nomes novos não colidem com dragões, defesas ou skins do repositório",async()=>{
  const dragons=await read("dragon-catalog.js");
  const dragonNames=[...dragons.matchAll(/"name":\s*"([^"]+)"/g)].map(m=>m[1]);
  assert.equal(dragonNames.length,9);
  for(const name of [...CASTLE_LEVELS.map(e=>e.name),...PRESTIGE_LEVELS.map(e=>e.name)]){
    assert.ok(!dragonNames.includes(name),"colisão com dragão: "+name);
  }
  const defenses=await read("city-defense-rules.js");
  for(const defenseName of ["Torre de vigia","Armadilha","Portão fortificado"]){
    assert.ok(defenses.includes('name:"'+defenseName+'"'));
    assert.ok(!CASTLE_LEVELS.some(e=>e.name===defenseName));
    assert.ok(!PRESTIGE_LEVELS.some(e=>e.name===defenseName));
  }
  // Os 6 dragões com portão de castelo aparecem nos desbloqueios certos.
  for(const dragon of ["Brasa de Arven","Garra da Névoa","Aurora Glacial","Fúria Rúnica","Guardião Esmeralda","Asa do Abismo"]){
    assert.ok(dragons.includes(dragon));
    assert.ok(CASTLE_LEVELS.some(e=>e.unlocks.some(u=>u.includes(dragon))),dragon+" sem desbloqueio");
  }
  assert.ok(unlocksForCastleLevel(1).some(u=>u.includes("Brasa de Arven")));
  assert.ok(unlocksForCastleLevel(5).some(u=>u.includes("Garra da Névoa")));
  assert.ok(unlocksForCastleLevel(12).some(u=>u.includes("Fúria Rúnica")));
});

test("custos do castelo espelham buildingUpgradeOption: base x nível + faixas de material",()=>{
  assert.equal(castleUpgradeCost(0),null);
  assert.equal(castleUpgradeCost(30),null);
  assert.equal(castleUpgradeCost(31),null);
  assert.deepEqual(castleUpgradeCost(1),{building:"castle",fromLevel:1,toLevel:2,cost:{wood:300,stone:200,food:0,iron:0},materials:{}});
  assert.deepEqual(castleUpgradeCost(5),{building:"castle",fromLevel:5,toLevel:6,cost:{wood:1500,stone:1000,food:0,iron:0},materials:{royal_blueprint:2}});
  assert.deepEqual(castleUpgradeCost(10).materials,{imperial_seal:2,royal_blueprint:1});
  assert.deepEqual(castleUpgradeCost(15).materials,{power_crystal:2,imperial_seal:1});
  assert.deepEqual(castleUpgradeCost(20).materials,{imperial_crest:1,power_crystal:2});
  assert.deepEqual(castleUpgradeCost(25).materials,{imperial_crest:2,power_crystal:2});
  assert.deepEqual(castleUpgradeCost(29),{building:"castle",fromLevel:29,toLevel:30,cost:{wood:8700,stone:5800,food:0,iron:0},materials:{imperial_crest:2,power_crystal:2}});
  assert.deepEqual(castleMaterialsForUpgrade(4),{});
  assert.deepEqual(castleMaterialsForUpgrade(9),{royal_blueprint:2});
  assert.equal(getCastleLevel(1).costToReach,null);
  assert.equal(getCastleLevel(30).costToReach.toLevel,30);
  assert.equal(getCastleLevel(0),null);
  assert.equal(getCastleLevel(31),null);
  assert.equal(getCastleLevel(12).name,"Muralha Dupla");
  assert.equal(getCastleLevel(30).name,"Cidadela de Izzy");
  assert.equal(marchBaseCapacity(1),2400);
  assert.equal(marchBaseCapacity(30),60400);
  assert.deepEqual(nextCastleUnlocks(30),[]);
  assert.ok(nextCastleUnlocks(4).some(u=>u.includes("Torre de vigia")));
});

test("custos base dos edifícios são os mesmos de worker.js BUILDINGS",async()=>{
  const worker=await read("worker.js");
  const found=new Map();
  for(const m of worker.matchAll(/(\w+):\{label:"[^"]+",wood:(\d+),stone:(\d+),food:(\d+),iron:(\d+)\}/g)){
    found.set(m[1],{wood:Number(m[2]),stone:Number(m[3]),food:Number(m[4]),iron:Number(m[5])});
  }
  assert.equal(found.size,16);
  for(const type of BUILDING_TYPES){
    assert.deepEqual(buildingBaseCost(type),found.get(type),"base divergente: "+type);
  }
  assert.equal(buildingBaseCost("inexistente"),null);
  assert.deepEqual(buildingUpgradeCost("barracks",5),{building:"barracks",fromLevel:5,toLevel:6,cost:{wood:900,stone:450,food:0,iron:0},materials:{}});
  assert.deepEqual(buildingUpgradeCost("siege_workshop",1).cost,{wood:300,stone:220,food:0,iron:20});
  assert.equal(buildingUpgradeCost("barracks",30),null);
  assert.equal(buildingUpgradeCost("inexistente",1),null);
  const workerTroop=await read("worker.js");
  assert.match(workerTroop,/TROOP_CAPACITY_PER_BARRACKS_LEVEL = 500/);
  const rally=await read("rally.js");
  assert.match(rally,/MAX_TOTAL_TROOPS=200000/);
});

test("Prestígio P1–P7: gemas, bônus e teto imperial vêm de castle-vip.js e castle-science.js",()=>{
  assert.deepEqual(PRESTIGE_LEVELS.map(e=>e.gemCost),[1000,2500,5000,10000,20000,40000,80000]);
  assert.deepEqual(PRESTIGE_LEVELS.map(e=>e.gemCost),CASTLE_VIP_GEM_COSTS);
  assert.deepEqual(PRESTIGE_LEVELS.map(e=>e.imperialScienceCap),[5,10,15,20,24,27,30]);
  for(const entry of PRESTIGE_LEVELS){
    assert.deepEqual(entry.bonuses,getCastleVipBonuses(entry.prestige));
    assert.equal(entry.bonuses.productionPercent,entry.prestige*10);
    assert.equal(entry.bonuses.attackPercent,entry.prestige*.5);
    assert.equal(entry.bonuses.defensePercent,entry.prestige);
  }
  assert.equal(getPrestigeLevel(1).name,"Ascensão de Pedra");
  assert.equal(getPrestigeLevel(7).name,"Ascensão Soberana de Izzy");
  assert.equal(getPrestigeLevel(7).gemCost,80000);
  assert.equal(getPrestigeLevel(0),null);
  assert.equal(getPrestigeLevel(8),null);
  assert.deepEqual(PRESTIGE_LEVELS.filter(e=>e.dedicatedArt==="existe").map(e=>e.prestige),[1,3,5]);
  assert.deepEqual(PRESTIGE_LEVELS.filter(e=>e.dedicatedArt==="em_producao").map(e=>e.prestige),[2,4,6,7]);
  assert.equal(visualStageForPrestige(0).stage,"Pedra simples");
  assert.equal(visualStageForPrestige(2).stage,"Pedra simples");
  assert.equal(visualStageForPrestige(4).stage,"Pedra trabalhada");
  assert.equal(visualStageForPrestige(5).stage,"Torres douradas");
  assert.equal(visualStageForPrestige(7).stage,"Dourado máximo");
  assert.equal(visualStageForCastleLevel(1).stage,"Pedra simples");
  assert.equal(visualStageForCastleLevel(10).stage,"Pedra trabalhada");
  assert.equal(visualStageForCastleLevel(20).stage,"Torres douradas");
  assert.equal(visualStageForCastleLevel(30).stage,"Dourado máximo");
  assert.equal(CASTLE_VISUAL_STAGES.length,4);
});

test("muralha com número: vida, defesa, integridade e arte de dano",()=>{
  assert.equal(wallMaxHp(1),10000);
  assert.equal(wallMaxHp(12),65000);
  assert.equal(wallMaxHp(30),155000);
  assert.equal(wallDefensePower({wallLevel:1,watchtowerLevel:0,castleLevel:1}),100);
  assert.equal(wallDefensePower({wallLevel:30,watchtowerLevel:30,castleLevel:30}),3050);
  assert.equal(wallDefensePower({wallLevel:12,watchtowerLevel:3,castleLevel:12}),50+480+150+120);
  assert.equal(wallIntegrityPercent(10000,10000),100);
  assert.equal(wallIntegrityPercent(6000,10000),60);
  assert.equal(wallIntegrityPercent(0,10000),0);
  assert.equal(wallIntegrityPercent(99999,10000),100);
  assert.equal(wallIntegrityBand(100).band,"integra");
  assert.equal(wallIntegrityBand(75).band,"integra");
  assert.equal(wallIntegrityBand(74).band,"danificada");
  assert.equal(wallIntegrityBand(50).band,"danificada");
  assert.equal(wallIntegrityBand(49).band,"em_ruinas");
  assert.equal(wallIntegrityBand(49).damagedArt,CASTLE_ART.wallDamaged);
  assert.equal(wallIntegrityBand(49).artStatus,"existe");
  assert.equal(wallIntegrityBand(10).band,"brechas");
  assert.equal(wallIntegrityBand(10).damagedArt,CASTLE_ART.wallDamaged);
  assert.equal(wallIntegrityBand(90).damagedArt,null);
  const full=wallState({wallLevel:12,watchtowerLevel:3,castleLevel:12});
  assert.equal(full.hp,65000);
  assert.equal(full.maxHp,65000);
  assert.equal(full.integrityPercent,100);
  assert.equal(full.band,"integra");
  assert.equal(full.defensePower,800);
  assert.deepEqual(full.defenseLimit,{tower:3,trap:9,gate:1});
  const hurt=wallState({wallLevel:12,watchtowerLevel:0,castleLevel:12,wallHp:26000,wallMaxHpValue:65000});
  assert.equal(hurt.integrityPercent,40);
  assert.equal(hurt.band,"em_ruinas");
  assert.equal(hurt.damagedArt,CASTLE_ART.wallDamaged);
});

test("edifícios: função própria, teto no castelo e idempotência de evolução",()=>{
  for(const type of BUILDING_TYPES){
    const def=getBuilding(type);
    assert.ok(def.name.length>0);
    assert.ok(def.role.length>20);
    assert.ok(Object.values(def.baseCost).some(v=>v>0));
  }
  assert.equal(getBuilding("inexistente"),null);
  assert.deepEqual(buildingUpgradeCheck({type:"barracks",buildingLevel:4,castleLevel:5}),{ok:true,building:"barracks",fromLevel:4,toLevel:5,cost:{wood:720,stone:360,food:0,iron:0},materials:{}});
  assert.equal(buildingUpgradeCheck({type:"barracks",buildingLevel:5,castleLevel:5}).reason,"castle_cap");
  assert.equal(buildingUpgradeCheck({type:"barracks",buildingLevel:30,castleLevel:30}).reason,"max");
  assert.equal(buildingUpgradeCheck({type:"inexistente",buildingLevel:1,castleLevel:1}).reason,"unknown");
  assert.equal(buildingUpgradeCheck({type:"wall",buildingLevel:0,castleLevel:1}).reason,"unknown");
  assert.equal(isDuplicateUpgrade({currentLevel:5,targetLevel:5}),true);
  assert.equal(isDuplicateUpgrade({currentLevel:6,targetLevel:5}),true);
  assert.equal(isDuplicateUpgrade({currentLevel:4,targetLevel:5}),false);
  assert.equal(troopCapacity(1),500);
  assert.equal(troopCapacity(12),6000);
  assert.equal(hospitalCapacity(1,0),100);
  assert.equal(hospitalCapacity(10,10),1200);
  assert.equal(rallyCapacity(1),20000);
  assert.equal(rallyCapacity(19),200000);
  assert.equal(rallyCapacity(30),200000);
  assert.deepEqual(warehouseCapacities({}),{food:71500,wood:71500,stone:43000,iron:37750,gold:28500});
  assert.equal(marchSlotsFor(1).max,1);
  assert.equal(marchSlotsFor(5).max,2);
  assert.equal(marchSlotsFor(15).max,3);
  assert.equal(marchSlotsFor(30,15).max,5);
  assert.equal(castleUpgradeDurationSeconds({fromLevel:1}),60);
  assert.equal(castleUpgradeDurationSeconds({fromLevel:10}),1067);
});

test("Prestígio: guardas idênticas às do Worker, replay não cobra duas vezes",()=>{
  const ok=prestigeUpgradeCheck({castleLevel:30,buildingCastleLevel:30,prestige:2,gems:5000,expectedPrestige:2});
  assert.deepEqual(ok,{ok:true,target:3,gemCost:5000,bonuses:{productionPercent:30,attackPercent:1.5,defensePercent:3},imperialScienceCap:15,prestigeName:"Ascensão de Prata"});
  assert.equal(prestigeUpgradeCheck({castleLevel:29,buildingCastleLevel:29,prestige:0,gems:99999,expectedPrestige:0}).reason,"castle_level");
  assert.equal(prestigeUpgradeCheck({castleLevel:30,buildingCastleLevel:29,prestige:0,gems:99999,expectedPrestige:0}).reason,"building_castle");
  assert.equal(prestigeUpgradeCheck({castleLevel:30,buildingCastleLevel:30,prestige:7,gems:99999,expectedPrestige:7}).reason,"max");
  assert.equal(prestigeUpgradeCheck({castleLevel:30,buildingCastleLevel:30,prestige:3,gems:99999,expectedPrestige:2}).reason,"duplicate");
  assert.equal(prestigeUpgradeCheck({castleLevel:30,buildingCastleLevel:30,prestige:3,gems:99999,expectedPrestige:4}).reason,"stale");
  assert.equal(prestigeUpgradeCheck({castleLevel:30,buildingCastleLevel:30,prestige:0,gems:999,expectedPrestige:0}).reason,"gems");
  assert.equal(prestigeUpgradeCheck({castleLevel:30,buildingCastleLevel:30,prestige:0,gems:1000,expectedPrestige:0}).ok,true);
  assert.equal(prestigeUpgradeCheck({castleLevel:30,buildingCastleLevel:30,prestige:0,gems:1000,expectedPrestige:null}).ok,true);
});

test("ficha do castelo: tudo com número, sem placeholder",()=>{
  const panel=castlePanel({
    kingdom:{castle_level:12,prestige:0,wall_hp:60000,wall_max_hp:65000},
    buildings:[
      {building_type:"castle",level:12},{building_type:"wall",level:12},
      {building_type:"watchtower",level:3},{building_type:"barracks",level:8},
      {building_type:"hospital",level:4},{building_type:"warehouse",level:2},
      {building_type:"farm",level:5},{building_type:"embassy",level:2}
    ],
    research:[{research_key:"military",level:5},{research_key:"military_medicine",level:2}]
  });
  assert.equal(panel.castleLevel,12);
  assert.equal(panel.name,"Muralha Dupla");
  assert.equal(panel.prestige,0);
  assert.equal(panel.prestigeName,null);
  assert.equal(panel.wall.hp,60000);
  assert.equal(panel.wall.maxHp,65000);
  assert.equal(panel.wall.integrityPercent,92);
  assert.equal(panel.wall.band,"integra");
  assert.equal(panel.defensePowerBase,800);
  assert.equal(panel.marchBase,24400);
  assert.equal(panel.marchSlots.max,3);
  assert.equal(panel.troopCapacity,4000);
  assert.equal(panel.hospitalCapacity,416);
  assert.equal(panel.warehouseCapacities.food,97500);
  assert.equal(panel.rallyCapacity,30000);
  assert.equal(panel.nextLevel.level,13);
  assert.ok(panel.nextUnlocks.length>=3);
  assert.equal(panel.nextPrestige.prestige,1);
  assert.equal(panel.nextPrestige.name,"Ascensão de Pedra");
  assert.equal(panel.imperialScienceCap,0);
  const text=JSON.stringify(panel);
  assert.ok(!text.includes("—"));
  const checkNumber=v=>{
    if(typeof v==="number")assert.ok(Number.isFinite(v));
    else if(Array.isArray(v))v.forEach(checkNumber);
    else if(v&&typeof v==="object")Object.values(v).forEach(checkNumber);
  };
  checkNumber(panel);
  const empty=castlePanel({});
  assert.equal(empty.castleLevel,1);
  assert.equal(empty.name,"Paliçada do Fundador");
  assert.equal(empty.wall.hp,10000);
  assert.equal(empty.wall.maxHp,10000);
  assert.equal(empty.troopCapacity,500);
  const maxed=castlePanel({kingdom:{castle_level:30,prestige:7},buildings:[{building_type:"castle",level:30}]});
  assert.equal(maxed.nextLevel,null);
  assert.equal(maxed.nextPrestige,null);
  assert.equal(maxed.imperialScienceCap,30);
  assert.equal(maxed.prestigeName,"Ascensão Soberana de Izzy");
  assert.deepEqual(maxed.prestigeBonuses,{productionPercent:70,attackPercent:3.5,defensePercent:7});
});

test("toda arte marcada como existente está no disco; catálogo sem menção a IA de terceiros",()=>{
  const arts=new Set();
  for(const entry of CASTLE_LEVELS)if(entry.artStatus==="existe")arts.add(entry.art);
  for(const entry of PRESTIGE_LEVELS)if(entry.artStatus==="existe")arts.add(entry.art);
  for(const stage of CASTLE_VISUAL_STAGES)if(stage.artStatus==="existe")arts.add(stage.art);
  arts.add(CASTLE_ART.wallDamaged);
  assert.ok(arts.size>=5);
  for(const art of arts){
    assert.ok(existsSync(join(ROOT,art.replace(/^\//,""))),"arte marcada como existente e ausente: "+art);
  }
  assert.equal(existsSync(join(ROOT,"assets/art/castle/izzy-castelo-p2.webp")),false);
  assert.equal(existsSync(join(ROOT,"assets/art/castle/izzy-castelo-p4.webp")),false);
});

test("módulo e bloco de integração sem menção a IA de terceiros",async()=>{
  const catalog=await read("castle-catalog.js");
  assert.doesNotMatch(catalog,/chatgpt|Muse/i);
  assert.doesNotMatch(catalog,/GOAT 23/);
  const block=await read("integration/castle-worker-block.txt");
  assert.doesNotMatch(block,/chatgpt|Muse/i);
  assert.ok(block.includes("castle-catalog.js"));
  assert.ok(block.includes("castlePanel"));
});
