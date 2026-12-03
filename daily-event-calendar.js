// Server-owned calendar. The rotation needs no per-player cron or database writes.
// UTC boundaries match the existing daily reward streak. Bonuses are experimental.
const rows=[
  ["ascensao_militar","Ascensão Militar","training_completed",3],
  ["cacada_imperial","Caçada Imperial","monster_defeated",5],
  ["expedicao_real","Expedição Real","expedition_completed",3],
  ["era_tecnologia","Era da Tecnologia","research_completed",3],
  ["legiao_herois","Legião dos Heróis","hero_or_equipment_progress",5],
  ["gloria_alianca","Glória da Aliança","alliance_contribution",5],
  ["supremacia_eldoria","Supremacia de Izzy","pve_boss_defeated",5]
];
export const DAILY_EVENTS=Object.freeze(rows.map(([key,name,objective,attackBonusPercent],index)=>
  Object.freeze({key,name,objective,attackBonusPercent,weekday:index+1})));
export const dailyEventsPreviewEnabled=env=>env?.ENVIRONMENT==="beta"&&env?.INVITE_ONLY==="true"&&env?.DAILY_EVENTS_PREVIEW_ENABLED==="true";
// Explicit opt-in: cannot activate on production or an unrestricted beta.
export const dailyPveBonusEnabled=env=>dailyEventsPreviewEnabled(env)&&env?.DAILY_PVE_ATTACK_BONUS_ENABLED==="true";
const DAY=86400000;
export function dailyEventAt(now=new Date()){
  const date=new Date(now);
  if(!Number.isFinite(date.getTime()))throw new TypeError("Data de evento inválida.");
  date.setUTCHours(0,0,0,0);
  const start=date.toISOString(),end=new Date(date.getTime()+DAY).toISOString();
  const event=DAILY_EVENTS[(date.getUTCDay()+6)%7];
  return {...event,instanceKey:event.key+":"+start.slice(0,10),startsAt:start,endsAt:end,timezone:"UTC"};
}
export function dailyEventCalendar(now=new Date()){
  const current=dailyEventAt(now);
  return {current,upcoming:Array.from({length:6},(_,i)=>dailyEventAt(Date.parse(current.startsAt)+(i+1)*DAY)),
    rewardsEnabled:false,combatBonusesEnabled:false};
}
// Reuse settled queue history; a GET must not complete a queue or credit benefits.
const objectivesByQueue = Object.freeze({training_completed:"training",research_completed:"research"});
export async function dailyEventPreview(env,playerId,now=new Date()){
  if(!dailyEventsPreviewEnabled(env))return null;
  const calendar={...dailyEventCalendar(now),combatBonusesEnabled:dailyPveBonusEnabled(env)};
  const nowIso=new Date(now).toISOString();
  const queueType=objectivesByQueue[calendar.current.objective];
  const expedition=calendar.current.objective==="expedition_completed";
  const monster=calendar.current.objective==="monster_defeated";
  const boss=calendar.current.objective==="pve_boss_defeated";
  const hero=calendar.current.objective==="hero_or_equipment_progress";
  const alliance=calendar.current.objective==="alliance_contribution";
  if(!queueType&&!expedition&&!monster&&!boss&&!hero&&!alliance)return calendar;
  // Both journals use SQLite CURRENT_TIMESTAMP (UTC, second precision).
  const asSqliteUtc=value=>new Date(value).toISOString().slice(0,19).replace("T"," ");
  const journalWindow=()=>[asSqliteUtc(calendar.current.startsAt),asSqliteUtc(calendar.current.endsAt),asSqliteUtc(now)];
  try{
    // A loaded return counts only after its atomic settlement. The persisted
    // phase timestamp is the effective return time in Unix seconds, not ISO text.
    const row=expedition?await env.DB.prepare(`SELECT 1 AS completed FROM players p
      JOIN kingdoms k ON k.player_id=p.id
      JOIN resource_expeditions e ON e.kingdom_id=k.id
      WHERE p.player_id=? AND e.phase='completed' AND e.cargo_amount>0
        AND e.cargo_resource IS NOT NULL AND e.phase_started_at>=? AND e.phase_started_at<? AND e.phase_started_at<=?
      LIMIT 1`).bind(playerId,Date.parse(calendar.current.startsAt)/1000,Date.parse(calendar.current.endsAt)/1000,Math.floor(Date.parse(nowIso)/1000)).first():
      monster?await env.DB.prepare(`SELECT 1 AS completed FROM players p
      JOIN kingdoms k ON k.player_id=p.id
      JOIN marches m ON m.kingdom_id=k.id
      JOIN monster_hunt_marches h ON h.march_id=m.id
      WHERE p.player_id=? AND m.status='completed' AND m.resolution_token IS NOT NULL
        AND h.outcome='victory' AND h.damage_dealt>0
        AND m.resolved_at>=? AND m.resolved_at<? AND m.resolved_at<=?
      LIMIT 1`).bind(playerId,calendar.current.startsAt,calendar.current.endsAt,nowIso).first():
      // The Sunday card counts contributors to this weekend's boss, even
      // if it was defeated before the Sunday server rollover.
      boss?await env.DB.prepare(`SELECT 1 AS completed FROM players p
      JOIN kingdoms k ON k.player_id=p.id
      JOIN world_event_participants ep ON ep.kingdom_id=k.id
      JOIN world_events e ON e.id=ep.event_id
      WHERE p.player_id=? AND e.event_key='angel_of_death'
        AND e.starts_at<? AND e.ends_at>? AND e.boss_hp_remaining=0
        AND e.boss_defeated_at>=e.starts_at AND e.boss_defeated_at<e.ends_at
        AND e.boss_defeated_at<? AND e.boss_defeated_at<=?
        AND ep.attacks>0 AND ep.damage>0
      LIMIT 1`).bind(playerId,calendar.current.endsAt,calendar.current.startsAt,calendar.current.endsAt,new Date(now).toISOString()).first():
      // These journals are inserted after the successful mutation in the
      // existing gameplay batch. Inventory snapshots and membership are not proof.
      hero?await env.DB.prepare(`SELECT 1 AS completed FROM players p
      JOIN kingdoms k ON k.player_id=p.id
      JOIN kingdom_events ke ON ke.kingdom_id=k.id
      WHERE p.player_id=? AND ke.event_type IN ('hero_trained','hero_star_evolved','hero_exp_book_used','equipment_upgraded','equipment_enhanced')
        AND ke.created_at>=? AND ke.created_at<? AND ke.created_at<=?
      LIMIT 1`).bind(playerId,...journalWindow()).first():
      alliance?await env.DB.prepare(`SELECT 1 AS completed FROM players p
      JOIN kingdoms k ON k.player_id=p.id
      JOIN resource_ledger l ON l.kingdom_id=k.id
      WHERE p.player_id=? AND l.reason='doação para aliança' AND l.amount<=-100
        AND l.created_at>=? AND l.created_at<? AND l.created_at<=?
      LIMIT 1`).bind(playerId,...journalWindow()).first():
      await env.DB.prepare(`SELECT 1 AS completed FROM players p
      JOIN kingdoms k ON k.player_id=p.id
      JOIN kingdom_queues q ON q.kingdom_id=k.id
      WHERE p.player_id=? AND q.queue_type=? AND q.status='completed'
        AND q.completion_token IS NOT NULL AND q.completed_at>=? AND q.completed_at<? AND q.completed_at<=?
      LIMIT 1`).bind(playerId,queueType,calendar.current.startsAt,calendar.current.endsAt,nowIso).first();
    return {...calendar,progress:{instanceKey:calendar.current.instanceKey,status:row?"completed":"pending"}};
  }catch{
    // The existing weekend event must remain usable if the preview query fails.
    return {...calendar,progress:{instanceKey:calendar.current.instanceKey,status:"unavailable"}};
  }
}
// Only a verified server-side PvE consumer may call this after its own gate.
// Existing additive attack cap remains 30%; no bonus for PvP, rally or throne.
export function planDailyAttackBonus({basePercent,scope,now,enabled=false}={}){
  if(typeof basePercent!=="number"||!Number.isFinite(basePercent)||basePercent<0||basePercent>30)
    throw new RangeError("Bônus base inválido.");
  const event=dailyEventAt(now);
  const extra=enabled===true&&scope==="pve"?Math.min(event.attackBonusPercent,30-basePercent):0;
  return {instanceKey:event.instanceKey,extraPercent:extra,totalPercent:basePercent+extra};
}

// Server-only territory PvE experiment; never read a bonus or date from a client.
// The actual effective bonus is bounded per troop stack after science and gear.
export function territoryDailyAttackBonus(env, resolvedAt) {
  return planDailyAttackBonus({basePercent:0,scope:"pve",now:resolvedAt,enabled:dailyPveBonusEnabled(env)});
}

// Preserve existing bonuses above the daily additive ceiling. Do not lower legacy
// combat stats or apply a second cap to unrelated combat systems.
export function dailyPveAttackPercent(env,basePercent,now){
  if(!dailyPveBonusEnabled(env)||!Number.isFinite(basePercent)||basePercent<0||basePercent>=30)return basePercent;
  return planDailyAttackBonus({basePercent,scope:"pve",now,enabled:true}).totalPercent;
}
