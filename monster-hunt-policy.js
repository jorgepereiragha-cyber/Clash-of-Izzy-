// Original hunt progression and energy policy. Server only; no client-supplied
// power, energy or victories are trusted. Values are provisional beta tuning.
import { COMBAT_UNIT_RULES } from "./game-adapter.js";
import { parseTroopStackKey } from "./troop-tiers.js";

// Trinta milicianos iniciais conseguem derrotar o lobo com uma formação completa.
// Dano base por unidade: poder x 2 (não x 4 — com x 4 o dano saía dobrado:
// milícia valia 8 em vez de 4 e 10 milicianos T1 causavam 80 em vez de 40).
export const HUNT_UNIT_DAMAGE=Object.freeze(Object.fromEntries(Object.entries(COMBAT_UNIT_RULES)
 .map(([type,rule])=>[type,rule.power*2])));
// Add existing attack bonuses once; do not change base troop strengths or energy rules.
export function huntAttackBonusPercent(hero={},dragon={}){
 const percent=value=>Number.isFinite(value)?Math.max(0,Math.min(100,value)):0;
 return percent(hero?.attackPercent)+percent(dragon?.attackPercent);
}
// O dano usa o tier real da pilha (poder x 2 x tier): uma pilha T16 causa
// 16x o dano da mesma tropa em T1. Chaves planas legadas valem T1.
export function calculateHuntDamage(units,hero={},dragon={},extraAttackPercent=0){
 const base=Object.entries(units).reduce((sum,[key,count])=>{
  const parsed=parseTroopStackKey(key);
  if(!parsed||!Number.isSafeInteger(count)||count<1)return sum;
  return sum+HUNT_UNIT_DAMAGE[parsed.unitType]*parsed.tier*count;
 },0);
 // Bônus extra do servidor (ex.: missão do dia concluída). Nunca vem do cliente.
 const extra=Number.isFinite(extraAttackPercent)?Math.max(0,Math.min(100,extraAttackPercent)):0;
 return Math.floor(base*(1+(huntAttackBonusPercent(hero,dragon)+extra)/100));
}
export const HUNT_LEVELS=Object.freeze([1,3,5,8,12,18,20,22,24,26,28,30]);
// Teto anti-fazenda: no máximo 3 abates de formas Anciãs (nível 20+) por reino e por dia.
export const HUNT_ELDER_DAILY_CAP=3;
export const HUNT_ENERGY_MAX=120;
export const HUNT_ENERGY_RECOVERY_SECONDS=300;
export const HUNT_RULES=Object.freeze({
 1:Object.freeze({energy:10,respawnSeconds:120,rewardFood:180,rewardWood:120,rewardStone:0,rewardGems:0,rewardFragments:0,rewardEssence:0}),
 3:Object.freeze({energy:12,respawnSeconds:180,rewardFood:420,rewardWood:280,rewardStone:0,rewardGems:0,rewardFragments:0,rewardEssence:0}),
 5:Object.freeze({energy:15,respawnSeconds:240,rewardFood:750,rewardWood:500,rewardStone:0,rewardGems:0,rewardFragments:0,rewardEssence:0}),
 8:Object.freeze({energy:20,respawnSeconds:300,rewardFood:1200,rewardWood:800,rewardStone:0,rewardGems:0,rewardFragments:0,rewardEssence:0}),
 12:Object.freeze({energy:25,respawnSeconds:420,rewardFood:2100,rewardWood:1400,rewardStone:0,rewardGems:0,rewardFragments:0,rewardEssence:0}),
 18:Object.freeze({energy:30,respawnSeconds:600,rewardFood:3600,rewardWood:2400,rewardStone:0,rewardGems:0,rewardFragments:0,rewardEssence:0}),
 20:Object.freeze({energy:35,respawnSeconds:720,rewardFood:5600,rewardWood:3700,rewardStone:2000,rewardGems:25,rewardFragments:5,rewardEssence:1}),
 22:Object.freeze({energy:38,respawnSeconds:840,rewardFood:8700,rewardWood:5800,rewardStone:3500,rewardGems:40,rewardFragments:15,rewardEssence:2}),
 24:Object.freeze({energy:42,respawnSeconds:960,rewardFood:13500,rewardWood:9000,rewardStone:6000,rewardGems:60,rewardFragments:15,rewardEssence:3}),
 26:Object.freeze({energy:46,respawnSeconds:1080,rewardFood:21000,rewardWood:14000,rewardStone:10000,rewardGems:90,rewardFragments:40,rewardEssence:4}),
 28:Object.freeze({energy:50,respawnSeconds:1200,rewardFood:32500,rewardWood:21700,rewardStone:17000,rewardGems:130,rewardFragments:40,rewardEssence:5}),
 30:Object.freeze({energy:55,respawnSeconds:1440,rewardFood:50000,rewardWood:33500,rewardStone:28000,rewardGems:200,rewardFragments:65,rewardEssence:6})
});
export function huntEnergyAt(row,now){
 if(!Number.isSafeInteger(now)||now<1)return null;
 if(row==null)return {energy:HUNT_ENERGY_MAX,updatedAt:now};
 const energy=row.energy,updatedAt=row.updated_at;
 if(!Number.isSafeInteger(energy)||energy<0||energy>HUNT_ENERGY_MAX||!Number.isSafeInteger(updatedAt)||updatedAt<1||updatedAt>now)return null;
 if(energy===HUNT_ENERGY_MAX)return {energy,updatedAt:now};
 const earned=Math.floor((now-updatedAt)/HUNT_ENERGY_RECOVERY_SECONDS);
 const next=Math.min(HUNT_ENERGY_MAX,energy+earned);
 return {energy:next,updatedAt:next===HUNT_ENERGY_MAX?now:updatedAt+earned*HUNT_ENERGY_RECOVERY_SECONDS};
}
export function nextHuntLevel(clearedLevel){
 if(clearedLevel===0)return HUNT_LEVELS[0];
 const i=HUNT_LEVELS.indexOf(clearedLevel);
 return i<0?null:HUNT_LEVELS[Math.min(i+1,HUNT_LEVELS.length-1)];
}
export function evaluateMonsterHunt({monster,kingdomRegion,clearedLevel=0,energyRow=null,now}={}){
 const deny=code=>({ok:false,code});
 if(!monster||!Number.isSafeInteger(monster.id)||monster.id<1||!Number.isSafeInteger(monster.generation)||monster.generation<1)return deny("INVALID_MONSTER");
 if(!Number.isSafeInteger(kingdomRegion)||kingdomRegion<1||kingdomRegion>3||monster.map_region!==kingdomRegion)return deny("REALM_MISMATCH");
 if(!Number.isSafeInteger(monster.hp)||!Number.isSafeInteger(monster.max_hp)||monster.hp<1||monster.hp>monster.max_hp||monster.respawn_at!==0)return deny("MONSTER_UNAVAILABLE");
 if(!Number.isSafeInteger(monster.level)||!Object.hasOwn(HUNT_RULES,monster.level))return deny("INVALID_LEVEL");
 const unlocked=nextHuntLevel(clearedLevel);
 if(unlocked===null||monster.level>unlocked)return deny("HUNT_LEVEL_LOCKED");
 const state=huntEnergyAt(energyRow,now);
 if(!state)return deny("INVALID_ENERGY");
 const rules=HUNT_RULES[monster.level];
 if(state.energy<rules.energy)return deny("INSUFFICIENT_ENERGY");
 // At full capacity the recovery clock starts only when energy is consumed.
 return {ok:true,monsterId:monster.id,generation:monster.generation,level:monster.level,energyCost:rules.energy,energyAfter:state.energy-rules.energy,energyUpdatedAt:state.updatedAt,respawnSeconds:rules.respawnSeconds};
}
