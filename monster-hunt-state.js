import {HUNT_ENERGY_MAX,HUNT_ENERGY_RECOVERY_SECONDS,HUNT_RULES,HUNT_UNIT_DAMAGE,huntEnergyAt,nextHuntLevel,huntAttackBonusPercent} from "./monster-hunt-policy.js";
import {getHeroCombatBonuses} from "./hero-catalog.js";
import {bestAvailableHero} from "./hero-occupancy.js";
import {getDragonCombatBonuses} from "./dragon-catalog.js";
export async function huntCombatForKingdom(db,kingdomId){
 // Caçada usa o melhor herói LIVRE (hero-occupancy.js): o mesmo herói não
 // dá bônus de combate a duas caçadas/marchas ao mesmo tempo. heroKey é o
 // herói cujo bônus foi fotografado no despacho.
 const [hero,dragon]=await Promise.all([
  bestAvailableHero(db,kingdomId),
  db.prepare("SELECT dragon_key,level,bond FROM dragons WHERE kingdom_id=?").bind(kingdomId).first()
 ]);
 return {hero:getHeroCombatBonuses(hero||{}),dragon:getDragonCombatBonuses(dragon||{}),heroKey:hero?.hero_key||null,heroRow:hero||null,dragonRow:dragon||null};
}
// A reino sem histórico começa com energia cheia; o primeiro despacho persiste o gasto.
export async function huntProgressView(db,kingdomId,now=Math.floor(Date.now()/1000)){
 if(!Number.isSafeInteger(kingdomId)||kingdomId<1)return null;
 const row=await db.prepare("SELECT energy,updated_at,cleared_level,revision FROM monster_hunt_progress WHERE kingdom_id=?").bind(kingdomId).first();
 const state=huntEnergyAt(row,now),clearedLevel=row?.cleared_level??0;
 const unlockedLevel=nextHuntLevel(clearedLevel);
 if(!state||unlockedLevel===null)return null;
 const combat=await huntCombatForKingdom(db,kingdomId);
 // Dano por pilha no formato canônico "tipo:tier" (poder x 4 x tier), para
 // a prévia do mapa multiplicar pelo tier real da formação enviada.
 const unitDamageByStack=Object.fromEntries(Object.entries(HUNT_UNIT_DAMAGE).flatMap(([type,damage])=>Array.from({length:19},(_,index)=>[type+":"+(index+1),damage*(index+1)])));
 return {attackBonusPercent:huntAttackBonusPercent(combat.hero,combat.dragon),energy:state.energy,maxEnergy:HUNT_ENERGY_MAX,recoverySeconds:HUNT_ENERGY_RECOVERY_SECONDS,nextEnergyAt:state.energy===HUNT_ENERGY_MAX?null:state.updatedAt+HUNT_ENERGY_RECOVERY_SECONDS,clearedLevel,unlockedLevel,energyCosts:Object.fromEntries(Object.entries(HUNT_RULES).map(([level,rules])=>[level,rules.energy])),unitDamage:unitDamageByStack};
}
