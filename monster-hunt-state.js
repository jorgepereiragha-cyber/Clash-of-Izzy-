import {HUNT_ENERGY_MAX,HUNT_ENERGY_RECOVERY_SECONDS,HUNT_RULES,HUNT_UNIT_DAMAGE,huntEnergyAt,nextHuntLevel,huntAttackBonusPercent} from "./monster-hunt-policy.js";
import {dailyPveAttackPercent} from "./daily-event-calendar.js";
import {getHeroCombatBonuses} from "./hero-catalog.js";
import {getDragonCombatBonuses} from "./dragon-catalog.js";
export async function huntCombatForKingdom(db,kingdomId){
 const [hero,dragon]=await Promise.all([
  db.prepare("SELECT h.id,hi.hero_key,hi.level,hi.rarity,hi.stars FROM heroes h JOIN hero_inventory hi ON hi.kingdom_id=h.kingdom_id AND hi.hero_key=h.hero_key WHERE h.kingdom_id=? ORDER BY hi.level DESC,hi.stars DESC,hi.hero_key,h.id LIMIT 1").bind(kingdomId).first(),
  db.prepare("SELECT dragon_key,level,bond FROM dragons WHERE kingdom_id=?").bind(kingdomId).first()
 ]);
 return {hero:getHeroCombatBonuses(hero||{}),dragon:getDragonCombatBonuses(dragon||{})};
}
// A reino sem histórico começa com energia cheia; o primeiro despacho persiste o gasto.
export async function huntProgressView(db,kingdomId,now=Math.floor(Date.now()/1000),env){
 if(!Number.isSafeInteger(kingdomId)||kingdomId<1)return null;
 const row=await db.prepare("SELECT energy,updated_at,cleared_level,revision FROM monster_hunt_progress WHERE kingdom_id=?").bind(kingdomId).first();
 const state=huntEnergyAt(row,now),clearedLevel=row?.cleared_level??0;
 const unlockedLevel=nextHuntLevel(clearedLevel);
 if(!state||unlockedLevel===null)return null;
 const combat=await huntCombatForKingdom(db,kingdomId);
 return {attackBonusPercent:dailyPveAttackPercent(env,huntAttackBonusPercent(combat.hero,combat.dragon),now*1000),energy:state.energy,maxEnergy:HUNT_ENERGY_MAX,recoverySeconds:HUNT_ENERGY_RECOVERY_SECONDS,nextEnergyAt:state.energy===HUNT_ENERGY_MAX?null:state.updatedAt+HUNT_ENERGY_RECOVERY_SECONDS,clearedLevel,unlockedLevel,energyCosts:Object.fromEntries(Object.entries(HUNT_RULES).map(([level,rules])=>[level,rules.energy])),unitDamage:HUNT_UNIT_DAMAGE};
}
