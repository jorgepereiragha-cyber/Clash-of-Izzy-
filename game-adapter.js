// Adaptador de combate do Clash of Izzy.
// Converte as tropas persistidas no D1 para um simulador server-authoritative.
// Não depende de Unity nem de bibliotecas externas.
const UNIT_RULES = Object.freeze({
  militia:      { power: 2,  hp: 100, range: 1, lane: "front" },
  swordsman:    { power: 5,  hp: 150, range: 1, lane: "front" },
  spearman:     { power: 4,  hp: 130, range: 2, lane: "front" },
  archer:       { power: 5,  hp: 85,  range: 6, lane: "back" },
  crossbowman:  { power: 7,  hp: 95,  range: 7, lane: "back" },
  cavalry:      { power: 9,  hp: 180, range: 2, lane: "front" },
  knight:       { power: 14, hp: 240, range: 2, lane: "front" },
  mage:         { power: 12, hp: 90,  range: 8, lane: "back" },
  catapult:     { power: 22, hp: 260, range: 12, lane: "siege" },
  ram:          { power: 20, hp: 300, range: 2, lane: "siege" },
  trebuchet:    { power: 30, hp: 220, range: 14, lane: "siege" }
});

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const LEGACY_SIMULATION_STACK_MAX=100000;

// Experimental server-owned ruleset. Legacy battles remain unchanged.
export function combatRulesVersion(env){
  return env?.ENVIRONMENT==="beta"&&env?.COMBAT_TACTICS_ENABLED==="true"?2:1;
}
const CLASS=Object.freeze({militia:"infantry",swordsman:"infantry",spearman:"infantry",archer:"ranged",crossbowman:"ranged",mage:"ranged",cavalry:"cavalry",knight:"cavalry",catapult:"siege",ram:"siege",trebuchet:"siege"});
const COUNTER=Object.freeze({infantry:"ranged",ranged:"cavalry",cavalry:"infantry"});
// Experimental research profile, consumed only in offline tactical simulations
// until Worker authority, research gates and live balance are homologated.
export const SPECIALIZED_SCIENCE_KEYS=Object.freeze({infantry:"science_infantry",ranged:"science_archers",cavalry:"science_cavalry",siege:"science_siege"});
// Same experimental per-class progression curve for each independent attribute.
export function specializedScienceAttackPercent(levels,unitType){
  if(!Object.hasOwn(CLASS,unitType)||!levels||typeof levels!=="object"||Array.isArray(levels))return 0;
  const key=SPECIALIZED_SCIENCE_KEYS[CLASS[unitType]];
  const level=Object.hasOwn(levels,key)?levels[key]:0;
  return Number.isSafeInteger(level)&&level>=0&&level<=10?level*0.3:0;
}
export function tacticalMultiplier(attacker,defender){
  const a=Object.hasOwn(CLASS,attacker)?CLASS[attacker]:null;
  const d=Object.hasOwn(CLASS,defender)?CLASS[defender]:null;
  return a&&d&&COUNTER[a]===d?1.15:1;
}
export function tacticalActiveUnits(quantity){
  if(!Number.isSafeInteger(quantity)||quantity<1||quantity>200000)return 0;
  return quantity<=40?quantity:Math.floor(Math.sqrt(40*quantity));
}
// Data contract for multi-tier formations. Advanced tiers are accepted only by
// explicit offline consumers; existing tactical callers retain their T10 limit.
export const TROOP_TIER_CONTRACT_MAX=19;
export function canonicalTroopFormation(rows,{maxTier=10}={}){
  if(!Number.isSafeInteger(maxTier)||maxTier<1||maxTier>TROOP_TIER_CONTRACT_MAX)throw Error("Limite de nível inválido.");
  if(!Array.isArray(rows))throw Error("Formação inválida.");
  const stacks=new Map();let total=0;
  for(const row of rows){
    if(!Object.hasOwn(UNIT_RULES,row?.unit_type)||!Number.isSafeInteger(row.quantity)||row.quantity<1||!Number.isSafeInteger(row.tier)||row.tier<1||row.tier>maxTier)throw Error("Formação inválida.");
    total+=row.quantity;if(total>200000)throw Error("Capacidade tática excedida.");
    const key=row.unit_type+":"+row.tier;
    const current=stacks.get(key)||{unit_type:row.unit_type,tier:row.tier,quantity:0};
    current.quantity+=row.quantity;stacks.set(key,current);
  }
  const laneOrder={front:0,back:1,siege:2};
  return [...stacks.values()].sort((a,b)=>laneOrder[UNIT_RULES[a.unit_type].lane]-laneOrder[UNIT_RULES[b.unit_type].lane]||a.unit_type.localeCompare(b.unit_type,"en")||a.tier-b.tier);
}

// Live combat keeps its existing T10 ceiling until the entire lifecycle is ready.
function canonicalArmy(rows){return canonicalTroopFormation(rows||[]);}
function makeStack(row, side, index, rulesVersion=1, maxTier=10) {
  const rule = UNIT_RULES[row.unit_type] || UNIT_RULES.militia;
  const quantity = clamp(Math.floor(Number(row.quantity) || 0), 0, rulesVersion===2?200000:LEGACY_SIMULATION_STACK_MAX);
  // Never reinterpret an advanced troop as T10: settlement must retain its real tier.
  // T11–T19 remain unavailable in live combat until all persistence consumers are ready.
  if (Number(row.tier) > maxTier) throw new Error("Nível de tropa ainda não homologado para combate.");
  const tier = clamp(Math.floor(Number(row.tier) || 1), 1, maxTier);
  const hpPerUnit = rule.hp * tier;
  return {
    key: row.unit_type,
    side,
    index,
    quantity,
    initialQuantity: quantity,
    tier,
    hpPerUnit,
    hp: quantity * hpPerUnit,
    power: rule.power * tier,
    range: rule.range,
    position: side === "attacker" ? 1 : 1,
    lane: rule.lane
  };
}

function alive(stack) { return stack.hp > 0 && stack.quantity > 0; }

function applyDamage(target, damage) {
  const before = target.hp;
  const mitigation = clamp(Number(target.defenseBonusPercent) || 0, 0, 30) / 100;
  const effectiveDamage = damage > 0 ? Math.max(1, Math.floor(damage * (1 - mitigation))) : 0;
  target.hp = Math.max(0, target.hp - effectiveDamage);
  target.quantity = Math.ceil(target.hp / target.hpPerUnit);
  return before - target.hp;
}

function selectTarget(stacks, attacker) {
  return stacks
    .filter(s => alive(s) && s.position <= attacker.position + attacker.range - 1)
    .sort((a, b) => a.position - b.position || a.index - b.index)[0] || null;
}

function criticalRoll(seed, round, index, side) {
  let value = (Number(seed) >>> 0) ^ Math.imul(round, 0x9e3779b1) ^ Math.imul(index + 1, 0x85ebca6b);
  if (side === "defender") value ^= 0xc2b2ae35;
  value ^= value >>> 16;
  value = Math.imul(value, 0x7feb352d);
  value ^= value >>> 15;
  value = Math.imul(value, 0x846ca68b);
  value ^= value >>> 16;
  return (value >>> 0) / 4294967296;
}

function attackPhase(acting, opposing, round, log, bonus = 0, critical = {}, metrics = { criticalHits: 0 }, rulesVersion=1) {
  for (const unit of acting) {
    if (!alive(unit)) continue;
    const target = selectTarget(opposing, unit);
    if (!target) {
      unit.position = Math.min(20, unit.position + 1);
      continue;
    }
    const activeUnits = rulesVersion===2?tacticalActiveUnits(unit.quantity):Math.min(unit.quantity, 40);
    const criticalHit = Number(critical.chance) > 0 && criticalRoll(critical.seed, round, unit.index, unit.side) < Number(critical.chance) / 100;
    const baseDamage = (activeUnits * unit.power * 1.65 + bonus) * (rulesVersion===2?tacticalMultiplier(unit.key,target.key):1);
    const damage = Math.max(1, Math.floor(baseDamage * (criticalHit ? critical.multiplier : 1)));
    const dealt = applyDamage(target, damage);
    if (criticalHit) metrics.criticalHits++;
    if (log.length < 80) log.push({
      round, side: unit.side, unit: unit.key, target: target.key,
      damage: dealt, critical: criticalHit, targetRemaining: target.quantity
    });
  }
}

export function simulateBattle({ army, castleLevel = 1, defenderLevel = castleLevel, heroLevel = 1, dragonLevel = 1, researchLevel = 0, defenseBonusPercent = 0, equipmentAttackBonusPercent = 0, equipmentHealthBonusPercent = 0, skinAttackBonusPercent = 0, skinDefenseBonusPercent = 0, skinSetAttackBonusPercent = 0, skinSetDefenseBonusPercent = 0, skinSetHealthBonusPercent = 0, skinSetCriticalChancePercent = 0, heroAttackBonusPercent = 0, heroDefenseBonusPercent = 0, dragonAttackBonusPercent = 0, dragonDefenseBonusPercent = 0, castleVipAttackBonusPercent = 0, castleVipDefenseBonusPercent = 0, imperialAttackBonusPercent = 0, imperialDefenseBonusPercent = 0, imperialHealthBonusPercent = 0, heroHealthBonusPercent = 0, heroCriticalChancePercent = 0, infantryAttackBonusPercent = 0, criticalChancePercent = 0, criticalDamageMultiplier = 1.5, criticalSeed = 1, castlePowerBonusPercent, roll = 1, dailyAttackBonusPercent=0, rulesVersion=1, experimentalScienceLevels=null, experimentalDefenseScienceLevels=null, experimentalHealthScienceLevels=null }) {
  const attackers = (rulesVersion===2?canonicalArmy(army):(army || []).filter(row => Number(row.quantity) > 0))
    .map((row, index) => makeStack(row, "attacker", index, rulesVersion));
  const defenseBonus = clamp((Number(defenseBonusPercent) || 0) + clamp(Number(skinDefenseBonusPercent) || 0, 0, 2.5) + clamp(Number(skinSetDefenseBonusPercent) || 0, 0, 2.5) + clamp(Number(heroDefenseBonusPercent) || 0, 0, 20) + clamp(Number(dragonDefenseBonusPercent) || 0, 0, 5.5) + clamp(Number(castleVipDefenseBonusPercent) || 0, 0, 7) + clamp(Number(imperialDefenseBonusPercent) || 0, 0, 6), 0, 30);
  const attackGearBonus = clamp((Number(equipmentAttackBonusPercent) || 0) + clamp(Number(skinAttackBonusPercent) || 0, 0, 2.5) + clamp(Number(skinSetAttackBonusPercent) || 0, 0, 2.5) + clamp(Number(heroAttackBonusPercent) || 0, 0, 20) + clamp(Number(dragonAttackBonusPercent) || 0, 0, 5.5) + clamp(Number(castleVipAttackBonusPercent) || 0, 0, 3.5) + clamp(Number(imperialAttackBonusPercent) || 0, 0, 6), 0, 30) / 100;
  const infantryAttackBonus = clamp(Number(infantryAttackBonusPercent) || 0, 0, 30) / 100;
  const healthGearBonus = clamp((Number(equipmentHealthBonusPercent) || 0) + clamp(Number(skinSetHealthBonusPercent) || 0, 0, 2) + clamp(Number(heroHealthBonusPercent) || 0, 0, 3) + clamp(Number(imperialHealthBonusPercent) || 0, 0, 6), 0, 30) / 100;
  const castlePowerBonus = clamp(Number(castlePowerBonusPercent ?? castleLevel) || 0, 0, 30) / 100;
  for (const stack of attackers) {
    const scienceDefense=rulesVersion===2?specializedScienceAttackPercent(experimentalDefenseScienceLevels,stack.key):0;
    const scienceHealth=rulesVersion===2?specializedScienceAttackPercent(experimentalHealthScienceLevels,stack.key)/100:0;
    stack.defenseBonusPercent = Math.min(30,defenseBonus+scienceDefense);
    const isInfantry = ["militia", "swordsman", "spearman"].includes(stack.key);
    const scienceBonus=rulesVersion===2?specializedScienceAttackPercent(experimentalScienceLevels,stack.key)/100:0;
    // Keep global gear/imperial/science attack within the existing 30% cap.
    // The existing pet infantry modifier remains unchanged.
    const effectiveAttackBonus=Math.min(0.30,attackGearBonus+scienceBonus+clamp(Number(dailyAttackBonusPercent)||0,0,5)/100);
    stack.power = stack.power * (1 + castlePowerBonus) * (1 + effectiveAttackBonus) * (isInfantry ? (1 + infantryAttackBonus) : 1);
    const effectiveHealthBonus=Math.min(.30,healthGearBonus+scienceHealth);
    stack.hpPerUnit = Math.floor(stack.hpPerUnit * (1 + castlePowerBonus) * (1 + effectiveHealthBonus));
    stack.hp = stack.quantity * stack.hpPerUnit;
  }
  if (!attackers.length) throw new Error("Exército vazio.");

  const level = clamp(Math.floor(Number(defenderLevel) || 1), 1, 30);
  const defenders = [
    makeStack({ unit_type: "militia", tier: Math.max(1, Math.ceil(level / 8)), quantity: 18 + level * 7 }, "defender", 0),
    makeStack({ unit_type: "archer", tier: Math.max(1, Math.ceil(level / 10)), quantity: 5 + level * 3 }, "defender", 1),
    ...(level >= 10 ? [makeStack({ unit_type: "knight", tier: Math.max(1, Math.ceil(level / 12)), quantity: Math.floor(level / 2) }, "defender", 2)] : [])
  ];

  const heroBonus = clamp(Number(heroLevel) || 1, 1, 100) * 1.5;
  const dragonBonus = clamp(Number(dragonLevel) || 1, 1, 100) * 2;
  const techBonus = clamp(Number(researchLevel) || 0, 0, 30) * 2.5;
  const multiplier = clamp(Number(roll) || 1, 0.85, 1.15);
  const log = [];
  const metrics = { criticalHits: 0 };
  const critical = {
    chance: clamp((Number(criticalChancePercent) || 0) + clamp(Number(heroCriticalChancePercent) || 0, 0, 2) + clamp(Number(skinSetCriticalChancePercent) || 0, 0, 0.75), 0, 100),
    multiplier: clamp(Number(criticalDamageMultiplier) || 1.5, 1.25, 2.5),
    seed: Number(criticalSeed) >>> 0
  };
  let rounds = 0;

  for (let round = 1; round <= 30; round++) {
    rounds = round;
    attackPhase(attackers, defenders, round, log, heroBonus + dragonBonus + techBonus, critical, metrics, rulesVersion);
    attackPhase(defenders, attackers, round, log, 0, {}, metrics, rulesVersion);
    if (!attackers.some(alive) || !defenders.some(alive)) break;
  }

  // Aplica uma pequena variação de campanha ao relatório, sem alterar HP persistido.
  const attackerPower = Math.max(1, Math.floor(attackers.reduce((sum, u) => sum + u.initialQuantity * u.power, 0) + heroBonus * 8 + dragonBonus * 8 + techBonus * 8));
  const defenderPower = Math.max(1, Math.floor(defenders.reduce((sum, u) => sum + (u.initialQuantity * u.power), 0)));
  const attackersAlive = attackers.some(alive);
  const defendersAlive = defenders.some(alive);
  const won = attackersAlive && (!defendersAlive || (rounds >= 30 && attackerPower * multiplier >= defenderPower * 1.35));

  const losses = {};
  // Preserve the legacy aggregate while retaining exact effective troop tier
  // for future multi-tier persistence. Do not change combat formulas or limits.
  const tierResults = new Map();
  for (const unit of attackers) {
    const lost = clamp(unit.initialQuantity - unit.quantity, 0, unit.initialQuantity);
    losses[unit.key] = (losses[unit.key] || 0) + lost;
    const key = unit.key + ":" + unit.tier;
    const row = tierResults.get(key) || {unit_type:unit.key,tier:unit.tier,initialQuantity:0,losses:0,survivors:0};
    row.initialQuantity += unit.initialQuantity;
    row.losses += lost;
    row.survivors += unit.quantity;
    tierResults.set(key,row);
  }
  const troopResults = [...tierResults.values()];
  return {
    troopResults,
    won, rounds, attackerPower: Math.floor(attackerPower * multiplier), defenderPower,
    ...(rulesVersion===2?{rulesVersion:2,defenderLosses:Object.fromEntries(defenders.map(u=>[u.key,u.initialQuantity-u.quantity]))}:{}),
    losses, log, criticalHits: metrics.criticalHits, survivors: attackers.reduce((sum, unit) => sum + unit.quantity, 0)
  };
}

/**
 * Aplica as baixas agregadas por tipo de unidade e devolve apenas sobreviventes.
 * As perdas são distribuídas entre stacks do mesmo tipo sem subtrair duas vezes.
 */
export function applyUnitLosses(army = [], losses = {}) {
  const remainingLosses = new Map();
  const survivors = {};
  for (const [key, raw] of Object.entries(losses || {})) {
    remainingLosses.set(key, Math.max(0, Math.floor(Number(raw) || 0)));
  }
  for (const unit of Array.isArray(army) ? army : []) {
    const key = String(unit?.unit_type || "");
    if (!key) continue;
    const quantity = Math.max(0, Math.floor(Number(unit.quantity) || 0));
    const pendingLosses = remainingLosses.get(key) || 0;
    const lost = Math.min(quantity, pendingLosses);
    remainingLosses.set(key, pendingLosses - lost);
    survivors[key] = (survivors[key] || 0) + quantity - lost;
  }
  return survivors;
}

export const COMBAT_UNIT_RULES = UNIT_RULES;


export function calculateMarchDuration(baseSeconds, speedBonusPercent = 0) {
  const base = Math.max(5, Math.floor(Number(baseSeconds) || 5));
  const speed = clamp(Number(speedBonusPercent) || 0, 0, 50);
  return Math.max(5, Math.ceil(base / (1 + speed / 100)));
}


// Pure PvP simulation foundation. Caller must load both formations from D1;
// no client-provided defender state and no persistence in this function.
// Keep the existing PvE rules unchanged until PvP resolution is transactional.
export function simulateCastlePvp(options={}){
 return simulateCastlePvpWithTierLimit(options,10);
}

// Offline-only balance tool. The public/live simulator retains its T10 ceiling;
// no Worker route or client-supplied switch can use this experimental path.
export function simulateAdvancedTierPreview(options={}){
 return simulateCastlePvpWithTierLimit(options,TROOP_TIER_CONTRACT_MAX);
}

function simulateCastlePvpWithTierLimit({ attackerArmy, defenderArmy, attackerBonuses={}, defenderBonuses={}, experimentalAttackerScience=null, experimentalDefenderScience=null },maxTier){

 if(!Array.isArray(attackerArmy)||!Array.isArray(defenderArmy))throw new Error("Guarnições obrigatórias.");
 const a=canonicalTroopFormation(attackerArmy,{maxTier}),d=canonicalTroopFormation(defenderArmy,{maxTier});
 if(!a.length)throw new Error("Exército atacante vazio.");
 const build=(rows,side,bonuses,science)=>rows.map((row,index)=>{
  const stack=makeStack(row,side,index,2,maxTier);
  const percent=(key,attribute)=>clamp((Number(bonuses?.[key])||0),0,30)/100+specializedScienceAttackPercent(science?.[attribute],stack.key)/100;
  const capped=(key,attribute)=>Math.min(.30,percent(key,attribute));
  stack.power*=1+capped("attackPercent","attack");
  stack.hpPerUnit=Math.floor(stack.hpPerUnit*(1+capped("healthPercent","health")));
  stack.hp=stack.quantity*stack.hpPerUnit;
  stack.defenseBonusPercent=capped("defensePercent","defense")*100;
  return stack;
 });
 const attackers=build(a,"attacker",attackerBonuses,experimentalAttackerScience),defenders=build(d,"defender",defenderBonuses,experimentalDefenderScience);
 const log=[],metrics={criticalHits:0};
 let rounds=0;
 // Alternate initiative so attackers do not receive first strike every round.
 while(rounds<30&&attackers.some(alive)&&defenders.some(alive)){
  rounds++;
  const [first,second]=rounds%2?[attackers,defenders]:[defenders,attackers];
  attackPhase(first,second,rounds,log,0,{},metrics,2);
  attackPhase(second,first,rounds,log,0,{},metrics,2);
 }
 const summarize=stacks=>stacks.map(stack=>({
  unit_type:stack.key,tier:stack.tier,initialQuantity:stack.initialQuantity,
  survivors:stack.quantity,losses:stack.initialQuantity-stack.quantity
 }));
 const attackerAlive=attackers.some(alive),defenderAlive=defenders.some(alive);
 return {
  winner:attackerAlive&&!defenderAlive?"attacker":defenderAlive?"defender":"draw",
  rounds,attacker:summarize(attackers),defender:summarize(defenders),log
 };
}

// Pure server-side settlement contract. It does not authorize T19 in live combat.
// The caller must use the reserved, server-owned formation and exact battle result.
export function planTierSettlement(sent, results, {hospitalCapacity=0}={}){
 if(!Number.isSafeInteger(hospitalCapacity)||hospitalCapacity<0)throw Error("Capacidade hospitalar inválida.");
 const formation=canonicalTroopFormation(sent,{maxTier:TROOP_TIER_CONTRACT_MAX});
 if(!Array.isArray(results)||results.length!==formation.length)throw Error("Resultado de tropas incompleto.");
 const byKey=new Map(formation.map(row=>[row.unit_type+":"+row.tier,row]));
 const outcomes=new Map();
 const count=n=>Number.isSafeInteger(n)&&n>=0;
 let admitted=0;
 for(const r of results){
  if(!r||!Number.isSafeInteger(r.tier))throw Error("Resultado de tropas inválido.");
  const key=r.unit_type+":"+r.tier;
  const original=byKey.get(key);
  if(!original||outcomes.has(key)||r.initialQuantity!==original.quantity||
     !count(r.survivors)||!count(r.losses)||r.survivors>original.quantity||
     r.losses!==original.quantity-r.survivors)throw Error("Resultado de tropas inconsistente.");
  const wounded=r.wounded===undefined?0:r.wounded;
  if(!count(wounded)||wounded>r.losses)throw Error("Feridos inconsistentes.");
  admitted+=wounded;
  if(admitted>hospitalCapacity)throw Error("Capacidade hospitalar excedida.");
  outcomes.set(key,{unit_type:original.unit_type,tier:original.tier,
    sent:original.quantity,returning:r.survivors,wounded,dead:r.losses-wounded});
 }
 return formation.map(row=>outcomes.get(row.unit_type+":"+row.tier));
}


// Used only with a server-owned settlement and a fresh guarded resolution token.
export function prepareTierReturn(db,kingdomId,row,guard,guardArgs){
 const [stack]=canonicalTroopFormation([{unit_type:row.unit_type,tier:row.tier,quantity:row.returning}],{maxTier:TROOP_TIER_CONTRACT_MAX});
 return db.prepare("INSERT INTO army_units(kingdom_id,unit_type,tier,quantity) SELECT ?,?,?,? WHERE "+guard+" ON CONFLICT(kingdom_id,unit_type,tier) DO UPDATE SET quantity=quantity+excluded.quantity").bind(kingdomId,stack.unit_type,stack.tier,stack.quantity,...guardArgs);
}

// Normal PvE is a simulation, not a permanent casualty settlement. Preserve
// the full persisted army for the optimistic guard, and use exact simulated
// losses per type+tier. The legacy simulator caps each individual stack.
export function legacyPveBattleSnapshot(army,results){
 if(!Array.isArray(army)||!Array.isArray(results)||army.length!==results.length)throw Error("Resultado PvE incompleto.");
 const byKey=new Map();
 for(const r of results){
  const key=r?.unit_type+":"+r?.tier;
  if(byKey.has(key)||!Number.isSafeInteger(r?.tier)||!Number.isSafeInteger(r?.initialQuantity)||!Number.isSafeInteger(r?.survivors)||!Number.isSafeInteger(r?.losses)||r.survivors<0||r.losses<0||r.initialQuantity!==r.survivors+r.losses)throw Error("Resultado PvE inconsistente.");
  byKey.set(key,r);
 }
 const losses={},snapshot={};
 for(const unit of army){
  if(!Object.hasOwn(UNIT_RULES,unit?.unit_type)||!Number.isSafeInteger(unit.tier)||unit.tier<1||unit.tier>10||!Number.isSafeInteger(unit.quantity)||unit.quantity<1)throw Error("Exército PvE inválido.");
  const key=unit.unit_type+":"+unit.tier,r=byKey.get(key);
  if(!r||r.initialQuantity!==Math.min(unit.quantity,LEGACY_SIMULATION_STACK_MAX))throw Error("Resultado PvE inconsistente.");
  byKey.delete(key);
  losses[unit.unit_type]=(losses[unit.unit_type]||0)+r.losses;
  snapshot[unit.unit_type+"_"+unit.tier]={quantity:unit.quantity,loss:r.losses};
 }
 if(byKey.size)throw Error("Resultado PvE inconsistente.");
 return {losses,snapshot};
}
