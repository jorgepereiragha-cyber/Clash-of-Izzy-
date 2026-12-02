// Server-owned calendar. The rotation needs no per-player cron or database writes.
// UTC boundaries match the existing daily reward streak. Bonuses are experimental.
const rows=[
  ["ascensao_militar","Ascensão Militar","training_completed",3],
  ["cacada_imperial","Caçada Imperial","monster_defeated",5],
  ["expedicao_real","Expedição Real","expedition_completed",3],
  ["era_tecnologia","Era da Tecnologia","research_completed",3],
  ["legiao_herois","Legião dos Heróis","hero_or_equipment_progress",5],
  ["gloria_alianca","Glória da Aliança","alliance_contribution",5],
  ["supremacia_eldoria","Supremacia de Eldoria","pve_boss_defeated",5]
];
export const DAILY_EVENTS=Object.freeze(rows.map(([key,name,objective,attackBonusPercent],index)=>
  Object.freeze({key,name,objective,attackBonusPercent,weekday:index+1})));
export const dailyEventsPreviewEnabled=env=>env?.ENVIRONMENT==="beta"&&env?.DAILY_EVENTS_PREVIEW_ENABLED==="true";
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
// Only a verified server-side PvE consumer may call this after its own gate.
// Existing additive attack cap remains 30%; no bonus for PvP, rally or throne.
export function planDailyAttackBonus({basePercent,scope,now,enabled=false}={}){
  if(typeof basePercent!=="number"||!Number.isFinite(basePercent)||basePercent<0||basePercent>30)
    throw new RangeError("Bônus base inválido.");
  const event=dailyEventAt(now);
  const extra=enabled===true&&scope==="pve"?Math.min(event.attackBonusPercent,30-basePercent):0;
  return {instanceKey:event.instanceKey,extraPercent:extra,totalPercent:basePercent+extra};
}
