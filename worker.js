// eldoria-nickname-availability.js
async function checkNicknameAvailability(db, playerId, rawNickname) {
  if (typeof playerId !== "string" || !playerId) {
    return { status: 401, body: { errorCode: "ELDORIA_AUTH_REQUIRED" } };
  }
  if (typeof rawNickname !== "string" || rawNickname.length > 80) {
    return { status: 400, body: { errorCode: "ELDORIA_INVALID_NICKNAME" } };
  }
  const nickname = rawNickname.normalize("NFKC").trim();
  if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(nickname)) {
    return { status: 400, body: { errorCode: "ELDORIA_INVALID_NICKNAME" } };
  }
  const key = nickname.toLocaleLowerCase("en-US");
  const row = await db.prepare(
    "SELECT EXISTS(SELECT 1 FROM players WHERE player_id=?) AS authenticated_player, EXISTS(SELECT 1 FROM player_nicknames n JOIN players p ON p.id=n.player_id WHERE n.nickname_key=? AND p.player_id<>?) AS taken"
  ).bind(playerId, key, playerId).first();
  if (!row || Number(row.authenticated_player) !== 1) {
    return { status: 401, body: { errorCode: "ELDORIA_AUTH_REQUIRED" } };
  }
  if (![0, 1].includes(Number(row.taken)) || row.taken == null) throw new Error("Invalid nickname registry response");
  return Number(row.taken) === 1 ? { status: 409, body: { nickName: nickname, available: false, errorCode: "E100001" } } : { status: 200, body: { nickName: nickname, available: true } };
}

// game-adapter.js
var UNIT_RULES = Object.freeze({
  militia: { power: 2, hp: 100, range: 1, lane: "front" },
  swordsman: { power: 5, hp: 150, range: 1, lane: "front" },
  spearman: { power: 4, hp: 130, range: 2, lane: "front" },
  archer: { power: 5, hp: 85, range: 6, lane: "back" },
  crossbowman: { power: 7, hp: 95, range: 7, lane: "back" },
  cavalry: { power: 9, hp: 180, range: 2, lane: "front" },
  knight: { power: 14, hp: 240, range: 2, lane: "front" },
  mage: { power: 12, hp: 90, range: 8, lane: "back" },
  catapult: { power: 22, hp: 260, range: 12, lane: "siege" },
  ram: { power: 20, hp: 300, range: 2, lane: "siege" },
  trebuchet: { power: 30, hp: 220, range: 14, lane: "siege" }
});
var clamp = (n, min, max) => Math.max(min, Math.min(max, n));
function combatRulesVersion(env) {
  return env?.ENVIRONMENT === "beta" && env?.COMBAT_TACTICS_ENABLED === "true" ? 2 : 1;
}
var CLASS = Object.freeze({ militia: "infantry", swordsman: "infantry", spearman: "infantry", archer: "ranged", crossbowman: "ranged", mage: "ranged", cavalry: "cavalry", knight: "cavalry", catapult: "siege", ram: "siege", trebuchet: "siege" });
var COUNTER = Object.freeze({ infantry: "ranged", ranged: "cavalry", cavalry: "infantry" });
function tacticalMultiplier(attacker, defender) {
  const a = Object.hasOwn(CLASS, attacker) ? CLASS[attacker] : null;
  const d = Object.hasOwn(CLASS, defender) ? CLASS[defender] : null;
  return a && d && COUNTER[a] === d ? 1.15 : 1;
}
function tacticalActiveUnits(quantity) {
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 2e5) return 0;
  return quantity <= 40 ? quantity : Math.floor(Math.sqrt(40 * quantity));
}
var TROOP_TIER_CONTRACT_MAX = 19;
function canonicalTroopFormation(rows2, { maxTier = 19 } = {}) {
  if (!Number.isSafeInteger(maxTier) || maxTier < 1 || maxTier > TROOP_TIER_CONTRACT_MAX) throw Error("Limite de n\xEDvel inv\xE1lido.");
  if (!Array.isArray(rows2)) throw Error("Forma\xE7\xE3o inv\xE1lida.");
  const stacks = /* @__PURE__ */ new Map();
  let total = 0;
  for (const row of rows2) {
    if (!Object.hasOwn(UNIT_RULES, row?.unit_type) || !Number.isSafeInteger(row.quantity) || row.quantity < 1 || !Number.isSafeInteger(row.tier) || row.tier < 1 || row.tier > maxTier) throw Error("Forma\xE7\xE3o inv\xE1lida.");
    total += row.quantity;
    if (total > 2e5) throw Error("Capacidade t\xE1tica excedida.");
    const key = row.unit_type + ":" + row.tier;
    const current = stacks.get(key) || { unit_type: row.unit_type, tier: row.tier, quantity: 0 };
    current.quantity += row.quantity;
    stacks.set(key, current);
  }
  const laneOrder = { front: 0, back: 1, siege: 2 };
  return [...stacks.values()].sort((a, b) => laneOrder[UNIT_RULES[a.unit_type].lane] - laneOrder[UNIT_RULES[b.unit_type].lane] || a.unit_type.localeCompare(b.unit_type, "en") || a.tier - b.tier);
}
function canonicalArmy(rows2) {
  return canonicalTroopFormation(rows2 || []);
}
function makeStack(row, side, index, rulesVersion = 1) {
  const rule = UNIT_RULES[row.unit_type] || UNIT_RULES.militia;
  const quantity = clamp(Math.floor(Number(row.quantity) || 0), 0, rulesVersion === 2 ? 2e5 : 1e5);
  if (Number(row.tier) > 19) throw new Error("N\xEDvel de tropa ainda n\xE3o homologado para combate.");
  const tier = clamp(Math.floor(Number(row.tier) || 1), 1, 19);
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
function alive(stack) {
  return stack.hp > 0 && stack.quantity > 0;
}
function applyDamage(target, damage) {
  const before = target.hp;
  const mitigation = clamp(Number(target.defenseBonusPercent) || 0, 0, 30) / 100;
  const effectiveDamage = damage > 0 ? Math.max(1, Math.floor(damage * (1 - mitigation))) : 0;
  target.hp = Math.max(0, target.hp - effectiveDamage);
  target.quantity = Math.ceil(target.hp / target.hpPerUnit);
  return before - target.hp;
}
function selectTarget(stacks, attacker) {
  return stacks.filter((s) => alive(s) && s.position <= attacker.position + attacker.range - 1).sort((a, b) => a.position - b.position || a.index - b.index)[0] || null;
}
function criticalRoll(seed, round, index, side) {
  let value = Number(seed) >>> 0 ^ Math.imul(round, 2654435761) ^ Math.imul(index + 1, 2246822507);
  if (side === "defender") value ^= 3266489909;
  value ^= value >>> 16;
  value = Math.imul(value, 2146121005);
  value ^= value >>> 15;
  value = Math.imul(value, 2221713035);
  value ^= value >>> 16;
  return (value >>> 0) / 4294967296;
}
function attackPhase(acting, opposing, round, log, bonus = 0, critical = {}, metrics = { criticalHits: 0 }, rulesVersion = 1) {
  for (const unit of acting) {
    if (!alive(unit)) continue;
    const target = selectTarget(opposing, unit);
    if (!target) {
      unit.position = Math.min(20, unit.position + 1);
      continue;
    }
    const activeUnits = rulesVersion === 2 ? tacticalActiveUnits(unit.quantity) : Math.min(unit.quantity, 40);
    const criticalHit = Number(critical.chance) > 0 && criticalRoll(critical.seed, round, unit.index, unit.side) < Number(critical.chance) / 100;
    const baseDamage = (activeUnits * unit.power * 1.65 + bonus) * (rulesVersion === 2 ? tacticalMultiplier(unit.key, target.key) : 1);
    const damage = Math.max(1, Math.floor(baseDamage * (criticalHit ? critical.multiplier : 1)));
    const dealt = applyDamage(target, damage);
    if (criticalHit) metrics.criticalHits++;
    if (log.length < 80) log.push({
      round,
      side: unit.side,
      unit: unit.key,
      target: target.key,
      damage: dealt,
      critical: criticalHit,
      targetRemaining: target.quantity
    });
  }
}
function simulateBattle({ army, castleLevel = 1, defenderLevel = castleLevel, heroLevel: heroLevel2 = 1, dragonLevel = 1, researchLevel = 0, defenseBonusPercent = 0, equipmentAttackBonusPercent = 0, equipmentHealthBonusPercent = 0, skinAttackBonusPercent = 0, skinDefenseBonusPercent = 0, skinSetAttackBonusPercent = 0, skinSetDefenseBonusPercent = 0, skinSetHealthBonusPercent = 0, skinSetCriticalChancePercent = 0, heroAttackBonusPercent = 0, heroDefenseBonusPercent = 0, dragonAttackBonusPercent = 0, dragonDefenseBonusPercent = 0, castleVipAttackBonusPercent = 0, castleVipDefenseBonusPercent = 0, imperialAttackBonusPercent = 0, imperialDefenseBonusPercent = 0, imperialHealthBonusPercent = 0, heroHealthBonusPercent = 0, heroCriticalChancePercent = 0, infantryAttackBonusPercent = 0, criticalChancePercent = 0, criticalDamageMultiplier = 1.5, criticalSeed = 1, castlePowerBonusPercent, roll = 1, rulesVersion = 1 }) {
  const attackers = (rulesVersion === 2 ? canonicalArmy(army) : (army || []).filter((row) => Number(row.quantity) > 0)).map((row, index) => makeStack(row, "attacker", index, rulesVersion));
  const defenseBonus = clamp((Number(defenseBonusPercent) || 0) + clamp(Number(skinDefenseBonusPercent) || 0, 0, (Number(skinDefenseBonusPercent) || 0) > 2.5 ? 35 : 2.5) + clamp(Number(skinSetDefenseBonusPercent) || 0, 0, 2.5) + clamp(Number(heroDefenseBonusPercent) || 0, 0, 20) + clamp(Number(dragonDefenseBonusPercent) || 0, 0, 5.5) + clamp(Number(castleVipDefenseBonusPercent) || 0, 0, 7) + clamp(Number(imperialDefenseBonusPercent) || 0, 0, 6), 0, (Number(skinDefenseBonusPercent) || 0) > 2.5 ? 30 + clamp(Number(skinDefenseBonusPercent) || 0, 0, 35) : 30);
  const attackGearBonus = clamp((Number(equipmentAttackBonusPercent) || 0) + clamp(Number(skinAttackBonusPercent) || 0, 0, (Number(skinAttackBonusPercent) || 0) > 2.5 ? 35 : 2.5) + clamp(Number(skinSetAttackBonusPercent) || 0, 0, 2.5) + clamp(Number(heroAttackBonusPercent) || 0, 0, 20) + clamp(Number(dragonAttackBonusPercent) || 0, 0, 5.5) + clamp(Number(castleVipAttackBonusPercent) || 0, 0, 3.5) + clamp(Number(imperialAttackBonusPercent) || 0, 0, 6), 0, (Number(skinAttackBonusPercent) || 0) > 2.5 ? 30 + clamp(Number(skinAttackBonusPercent) || 0, 0, 35) : 30) / 100;
  const infantryAttackBonus = clamp(Number(infantryAttackBonusPercent) || 0, 0, 30) / 100;
  const healthGearBonus = clamp((Number(equipmentHealthBonusPercent) || 0) + clamp(Number(skinSetHealthBonusPercent) || 0, 0, 2) + clamp(Number(heroHealthBonusPercent) || 0, 0, 3) + clamp(Number(imperialHealthBonusPercent) || 0, 0, 6), 0, 30) / 100;
  const castlePowerBonus = clamp(Number(castlePowerBonusPercent ?? castleLevel) || 0, 0, 30) / 100;
  for (const stack of attackers) {
    stack.defenseBonusPercent = defenseBonus;
    const isInfantry = ["militia", "swordsman", "spearman"].includes(stack.key);
    stack.power = stack.power * (1 + castlePowerBonus) * (1 + attackGearBonus) * (isInfantry ? 1 + infantryAttackBonus : 1);
    stack.hpPerUnit = Math.floor(stack.hpPerUnit * (1 + castlePowerBonus) * (1 + healthGearBonus));
    stack.hp = stack.quantity * stack.hpPerUnit;
  }
  if (!attackers.length) throw new Error("Ex\xE9rcito vazio.");
  const level3 = clamp(Math.floor(Number(defenderLevel) || 1), 1, 30);
  const defenders = [
    makeStack({ unit_type: "militia", tier: Math.max(1, Math.ceil(level3 / 8)), quantity: 18 + level3 * 7 }, "defender", 0),
    makeStack({ unit_type: "archer", tier: Math.max(1, Math.ceil(level3 / 10)), quantity: 5 + level3 * 3 }, "defender", 1),
    ...level3 >= 10 ? [makeStack({ unit_type: "knight", tier: Math.max(1, Math.ceil(level3 / 12)), quantity: Math.floor(level3 / 2) }, "defender", 2)] : []
  ];
  const heroBonus = clamp(Number(heroLevel2) || 1, 1, 100) * 1.5;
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
  const attackerPower = Math.max(1, Math.floor(attackers.reduce((sum, u) => sum + u.initialQuantity * u.power, 0) + heroBonus * 8 + dragonBonus * 8 + techBonus * 8));
  const defenderPower = Math.max(1, Math.floor(defenders.reduce((sum, u) => sum + u.initialQuantity * u.power, 0)));
  const attackersAlive = attackers.some(alive);
  const defendersAlive = defenders.some(alive);
  const won = attackersAlive && (!defendersAlive || rounds >= 30 && attackerPower * multiplier >= defenderPower * 1.35);
  const losses = {};
  const tierResults = /* @__PURE__ */ new Map();
  for (const unit of attackers) {
    const lost = clamp(unit.initialQuantity - unit.quantity, 0, unit.initialQuantity);
    losses[unit.key] = (losses[unit.key] || 0) + lost;
    const key = unit.key + ":" + unit.tier;
    const row = tierResults.get(key) || { unit_type: unit.key, tier: unit.tier, initialQuantity: 0, losses: 0, survivors: 0 };
    row.initialQuantity += unit.initialQuantity;
    row.losses += lost;
    row.survivors += unit.quantity;
    tierResults.set(key, row);
  }
  const troopResults = [...tierResults.values()];
  return {
    troopResults,
    won,
    rounds,
    attackerPower: Math.floor(attackerPower * multiplier),
    defenderPower,
    ...rulesVersion === 2 ? { rulesVersion: 2, defenderLosses: Object.fromEntries(defenders.map((u) => [u.key, u.initialQuantity - u.quantity])) } : {},
    losses,
    log,
    criticalHits: metrics.criticalHits,
    survivors: attackers.reduce((sum, unit) => sum + unit.quantity, 0)
  };
}
function coiParseUnitKey(key) {
  const m = /^([a-z_]+)(?:@(\d{1,2}))?$/.exec(String(key || ""));
  if (!m) return null;
  const tier = m[2] ? Number(m[2]) : 1;
  if (!Number.isSafeInteger(tier) || tier < 1 || tier > 19) return null;
  return { unit: m[1], tier, key: m[1] + "@" + tier };
}
function coiArmyRows(units, validUnits) {
  return Object.entries(units || {}).map(([rawKey, quantity]) => {
    const parsed = coiParseUnitKey(rawKey);
    return parsed ? { unit_type: parsed.unit, tier: parsed.tier, quantity: Math.max(0, Math.floor(Number(quantity) || 0)) } : null;
  }).filter((u) => u && (!validUnits || Object.hasOwn(validUnits, u.unit_type)) && u.quantity > 0);
}
function applyUnitLosses(army = [], losses = {}) {
  const remainingLosses = /* @__PURE__ */ new Map();
  const survivors = {};
  for (const [key, raw] of Object.entries(losses || {})) {
    remainingLosses.set(key, Math.max(0, Math.floor(Number(raw) || 0)));
  }
  for (const unit of Array.isArray(army) ? army : []) {
    const baseKey = String(unit?.unit_type || "");
    if (!baseKey) continue;
    const key = baseKey + "@" + Math.max(1, Math.min(19, Math.floor(Number(unit.tier) || 1)));
    const quantity = Math.max(0, Math.floor(Number(unit.quantity) || 0));
    const pendingLosses = (remainingLosses.get(key) || 0) + (remainingLosses.get(baseKey) || 0);
    remainingLosses.set(baseKey, 0);
    const lost = Math.min(quantity, pendingLosses);
    remainingLosses.set(key, pendingLosses - lost);
    survivors[key] = (survivors[key] || 0) + quantity - lost;
  }
  return survivors;
}
var COMBAT_UNIT_RULES = UNIT_RULES;
function calculateMarchDuration(baseSeconds, speedBonusPercent = 0) {
  const base = Math.max(5, Math.floor(Number(baseSeconds) || 5));
  const speed = clamp(Number(speedBonusPercent) || 0, 0, 50);
  return Math.max(5, Math.ceil(base / (1 + speed / 100)));
}

// monster-hunt-policy.js
var HUNT_UNIT_DAMAGE = Object.freeze(Object.fromEntries(Object.entries(COMBAT_UNIT_RULES).map(([type, rule]) => [type, rule.power * 4])));
function huntAttackBonusPercent(hero = {}, dragon = {}) {
  const percent = (value) => Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
  return percent(hero?.attackPercent) + percent(dragon?.attackPercent) + dailyEventAt().attackBonusPercent;
}
function calculateHuntDamage(units, hero = {}, dragon = {}) {
  const base = Object.entries(units).reduce((sum, [rawKey, count]) => {
    const parsed = coiParseUnitKey(rawKey);
    return parsed && HUNT_UNIT_DAMAGE[parsed.unit] ? sum + HUNT_UNIT_DAMAGE[parsed.unit] * parsed.tier * count : sum;
  }, 0);
  return Math.floor(base * (1 + huntAttackBonusPercent(hero, dragon) / 100));
}
var HUNT_LEVELS = Object.freeze([1, 3, 5, 8, 12, 18]);
var HUNT_ENERGY_MAX = 120;
var HUNT_ENERGY_RECOVERY_SECONDS = 300;
var HUNT_RULES = Object.freeze({
  1: Object.freeze({ energy: 10, respawnSeconds: 120, rewardFood: 180, rewardWood: 120 }),
  3: Object.freeze({ energy: 12, respawnSeconds: 180, rewardFood: 420, rewardWood: 280 }),
  5: Object.freeze({ energy: 15, respawnSeconds: 240, rewardFood: 750, rewardWood: 500 }),
  8: Object.freeze({ energy: 20, respawnSeconds: 300, rewardFood: 1200, rewardWood: 800 }),
  12: Object.freeze({ energy: 25, respawnSeconds: 420, rewardFood: 2100, rewardWood: 1400 }),
  18: Object.freeze({ energy: 30, respawnSeconds: 600, rewardFood: 3600, rewardWood: 2400 })
});
function huntEnergyAt(row, now) {
  if (!Number.isSafeInteger(now) || now < 1) return null;
  if (row == null) return { energy: HUNT_ENERGY_MAX, updatedAt: now };
  const energy = row.energy, updatedAt = row.updated_at;
  if (!Number.isSafeInteger(energy) || energy < 0 || energy > HUNT_ENERGY_MAX || !Number.isSafeInteger(updatedAt) || updatedAt < 1 || updatedAt > now) return null;
  if (energy === HUNT_ENERGY_MAX) return { energy, updatedAt: now };
  const earned = Math.floor((now - updatedAt) / HUNT_ENERGY_RECOVERY_SECONDS);
  const next = Math.min(HUNT_ENERGY_MAX, energy + earned);
  return { energy: next, updatedAt: next === HUNT_ENERGY_MAX ? now : updatedAt + earned * HUNT_ENERGY_RECOVERY_SECONDS };
}
function nextHuntLevel(clearedLevel) { const cleared = Number(clearedLevel) || 0; for (const level of HUNT_LEVELS) if (cleared < level) return level; return HUNT_LEVELS[HUNT_LEVELS.length - 1]; }
function evaluateMonsterHunt({ monster, kingdomRegion, clearedLevel = 0, energyRow = null, now } = {}) {
  const deny = (code) => ({ ok: false, code });
  if (!monster || !Number.isSafeInteger(monster.id) || monster.id < 1 || !Number.isSafeInteger(monster.generation) || monster.generation < 1) return deny("INVALID_MONSTER");
  if (!Number.isSafeInteger(kingdomRegion) || kingdomRegion < 1 || kingdomRegion > 3 || monster.map_region !== kingdomRegion) return deny("REALM_MISMATCH");
  if (!Number.isSafeInteger(monster.hp) || !Number.isSafeInteger(monster.max_hp) || monster.hp < 1 || monster.hp > monster.max_hp || monster.respawn_at !== 0) return deny("MONSTER_UNAVAILABLE");
  if (!Number.isSafeInteger(monster.level) || !Object.hasOwn(HUNT_RULES, monster.level)) return deny("INVALID_LEVEL");
  const unlocked = nextHuntLevel(clearedLevel);
  if (unlocked === null || monster.level > unlocked) return deny("HUNT_LEVEL_LOCKED");
  const state2 = huntEnergyAt(energyRow, now);
  if (!state2) return deny("INVALID_ENERGY");
  const rules = HUNT_RULES[monster.level];
  if (state2.energy < rules.energy) return deny("INSUFFICIENT_ENERGY");
  return { ok: true, monsterId: monster.id, generation: monster.generation, level: monster.level, energyCost: rules.energy, energyAfter: state2.energy - rules.energy, energyUpdatedAt: state2.updatedAt, respawnSeconds: rules.respawnSeconds };
}

// hero-expansion.js
var EXPANSION_DATA = Object.freeze([
  {
    "key": "eldoria_white_01",
    "faction": "Guarda de Corvos",
    "motto": "Defender primeiro",
    "aura": "aura-eldoria-01",
    "name": "Alexandre",
    "type": "infantaria",
    "rarity": "white",
    "portrait": "eldoria-white-01"
  },
  {
    "key": "eldoria_white_02",
    "faction": "Campos Rosados",
    "motto": "Avan\xE7ar com honra",
    "aura": "aura-eldoria-02",
    "name": "Joana d'Arc",
    "type": "cavalaria",
    "rarity": "white",
    "portrait": "eldoria-white-02"
  },
  {
    "key": "eldoria_white_03",
    "faction": "Mata do Ouro",
    "motto": "Cada folha \xE9 sinal",
    "aura": "aura-eldoria-03",
    "name": "Rams\xE9s II",
    "type": "arqueiro",
    "rarity": "white",
    "portrait": "eldoria-white-03"
  },
  {
    "key": "eldoria_white_04",
    "faction": "Vale do Cedro",
    "motto": "A vida persiste",
    "aura": "aura-eldoria-04",
    "name": "Saladino",
    "type": "suporte",
    "rarity": "white",
    "portrait": "eldoria-white-04"
  },
  {
    "key": "eldoria_white_05",
    "faction": "C\xEDrculo de Gelo",
    "motto": "A muralha resiste",
    "aura": "aura-eldoria-05",
    "name": "Le\xF4nidas",
    "type": "infantaria",
    "rarity": "white",
    "portrait": "eldoria-white-05"
  },
  {
    "key": "eldoria_white_06",
    "faction": "Plan\xEDcies Claras",
    "motto": "O caminho \xE9 nosso",
    "aura": "aura-eldoria-06",
    "name": "J\xFAlio C\xE9sar",
    "type": "cavalaria",
    "rarity": "white",
    "portrait": "eldoria-white-06"
  },
  {
    "key": "eldoria_white_07",
    "faction": "Torres do Poente",
    "motto": "A flecha se lembra",
    "aura": "aura-eldoria-07",
    "name": "Cle\xF3patra",
    "type": "arqueiro",
    "rarity": "white",
    "portrait": "eldoria-white-07"
  },
  {
    "key": "eldoria_white_08",
    "faction": "C\xEDrculo \xC2mbar",
    "motto": "Curar \xE9 resistir",
    "aura": "aura-eldoria-08",
    "name": "Guilherme",
    "type": "suporte",
    "rarity": "white",
    "portrait": "eldoria-white-08"
  },
  {
    "key": "eldoria_white_09",
    "faction": "Ponte da Aurora",
    "motto": "Passagem segura",
    "aura": "aura-eldoria-09",
    "name": "Attila",
    "type": "infantaria",
    "rarity": "white",
    "portrait": "eldoria-white-09"
  },
  {
    "key": "eldoria_white_10",
    "faction": "Forte do Trigo",
    "motto": "Uma vida por vez",
    "aura": "aura-eldoria-10",
    "name": "Genghis Khan",
    "type": "cavalaria",
    "rarity": "white",
    "portrait": "eldoria-white-10"
  },
  {
    "key": "eldoria_white_11",
    "faction": "Montes Vinhedos",
    "motto": "Toda casa \xE9 reino",
    "aura": "aura-eldoria-11",
    "name": "Oda Nobunaga",
    "type": "infantaria",
    "rarity": "white",
    "portrait": "eldoria-white-11"
  },
  {
    "key": "eldoria_white_12",
    "faction": "Bosque dos Corvos",
    "motto": "O sol ainda brilha",
    "aura": "aura-eldoria-12",
    "name": "Sun Tzu",
    "type": "arqueiro",
    "rarity": "white",
    "portrait": "eldoria-white-12"
  },
  {
    "key": "eldoria_white_13",
    "faction": "Campos da Colheita",
    "motto": "Nenhuma vila cai",
    "aura": "aura-eldoria-13",
    "name": "Budica",
    "type": "infantaria",
    "rarity": "white",
    "portrait": "eldoria-white-13"
  },
  {
    "key": "eldoria_white_14",
    "faction": "Fontes do Cristal",
    "motto": "A paz se protege",
    "aura": "aura-eldoria-14",
    "name": "Charlemagne",
    "type": "suporte",
    "rarity": "white",
    "portrait": "eldoria-white-14"
  },
  {
    "key": "eldoria_blue_15",
    "faction": "Muralha Boreal",
    "motto": "Ao norte n\xE3o cedemos",
    "aura": "aura-eldoria-15",
    "name": "Cid",
    "type": "infantaria",
    "rarity": "blue",
    "portrait": "eldoria-blue-15"
  },
  {
    "key": "eldoria_blue_16",
    "faction": "Torre do Vento",
    "motto": "O c\xE9u informa",
    "aura": "aura-eldoria-16",
    "name": "Ragnar",
    "type": "arqueiro",
    "rarity": "blue",
    "portrait": "eldoria-blue-16"
  },
  {
    "key": "eldoria_blue_17",
    "faction": "Far\xF3is Altos",
    "motto": "Eu vejo a passagem",
    "aura": "aura-eldoria-17",
    "name": "Livia",
    "type": "cavalaria",
    "rarity": "blue",
    "portrait": "eldoria-blue-17"
  },
  {
    "key": "eldoria_blue_18",
    "faction": "Forjas de Arven",
    "motto": "Meu a\xE7o n\xE3o falha",
    "aura": "aura-eldoria-18",
    "name": "Arthur",
    "type": "infantaria",
    "rarity": "blue",
    "portrait": "eldoria-blue-18"
  },
  {
    "key": "eldoria_blue_19",
    "faction": "Cordilheira Vhal",
    "motto": "Fogo com disciplina",
    "aura": "aura-eldoria-19",
    "name": "Lancelot",
    "type": "cavalaria",
    "rarity": "blue",
    "portrait": "eldoria-blue-19"
  },
  {
    "key": "eldoria_blue_20",
    "faction": "Costa das \xC2ncoras",
    "motto": "A mar\xE9 avisa",
    "aura": "aura-eldoria-20",
    "name": "Merlin",
    "type": "arqueiro",
    "rarity": "blue",
    "portrait": "eldoria-blue-20"
  },
  {
    "key": "eldoria_blue_21",
    "faction": "Estradas Rubras",
    "motto": "Nenhum viajante s\xF3",
    "aura": "aura-eldoria-21",
    "name": "Mushashi",
    "type": "infantaria",
    "rarity": "blue",
    "portrait": "eldoria-blue-21"
  },
  {
    "key": "eldoria_blue_22",
    "faction": "Prado Estelar",
    "motto": "Magia para todos",
    "aura": "aura-eldoria-22",
    "name": "Mughal",
    "type": "suporte",
    "rarity": "blue",
    "portrait": "eldoria-blue-22"
  },
  {
    "key": "eldoria_blue_23",
    "faction": "Jardins Cinzentos",
    "motto": "Luz ap\xF3s a cinza",
    "aura": "aura-eldoria-23",
    "name": "Cyrus",
    "type": "suporte",
    "rarity": "blue",
    "portrait": "eldoria-blue-23"
  },
  {
    "key": "eldoria_blue_24",
    "faction": "Mar da Bruma",
    "motto": "Luto pelo futuro",
    "aura": "aura-eldoria-24",
    "name": "Xerxes",
    "type": "cavalaria",
    "rarity": "blue",
    "portrait": "eldoria-blue-24"
  },
  {
    "key": "eldoria_blue_25",
    "faction": "Rio das Safiras",
    "motto": "A corrente ensina",
    "aura": "aura-eldoria-25",
    "name": "Hannibal",
    "type": "arqueiro",
    "rarity": "blue",
    "portrait": "eldoria-blue-25"
  },
  {
    "key": "eldoria_blue_26",
    "faction": "Mirante das Runas",
    "motto": "Cada marca \xE9 aviso",
    "aura": "aura-eldoria-26",
    "name": "Scipio",
    "type": "arqueiro",
    "rarity": "blue",
    "portrait": "eldoria-blue-26"
  },
  {
    "key": "eldoria_blue_27",
    "faction": "Santu\xE1rio Vesper",
    "motto": "A noite \xE9 caminho",
    "aura": "aura-eldoria-27",
    "name": "Marco Polo",
    "type": "suporte",
    "rarity": "blue",
    "portrait": "eldoria-blue-27"
  },
  {
    "key": "eldoria_purple_28",
    "faction": "Fortaleza Alada",
    "motto": "A dist\xE2ncia obedece",
    "aura": "aura-eldoria-28",
    "name": "Ibn Battuta",
    "type": "arqueiro",
    "rarity": "purple",
    "portrait": "eldoria-purple-28"
  },
  {
    "key": "eldoria_purple_29",
    "faction": "Vale Celeste",
    "motto": "Que o c\xE9u responda",
    "aura": "aura-eldoria-29",
    "name": "Zhuge Liang",
    "type": "suporte",
    "rarity": "purple",
    "portrait": "eldoria-purple-29"
  },
  {
    "key": "eldoria_purple_30",
    "faction": "Cora\xE7\xE3o da Montanha",
    "motto": "Forjamos o amanh\xE3",
    "aura": "aura-eldoria-30",
    "name": "Motoyasu",
    "type": "infantaria",
    "rarity": "purple",
    "portrait": "eldoria-purple-30"
  },
  {
    "key": "eldoria_purple_31",
    "faction": "Escarpas dos Drag\xF5es",
    "motto": "Voamos em uni\xE3o",
    "aura": "aura-eldoria-31",
    "name": "Sigurd",
    "type": "cavalaria",
    "rarity": "purple",
    "portrait": "eldoria-purple-31"
  },
  {
    "key": "eldoria_purple_32",
    "faction": "Trono do Estu\xE1rio",
    "motto": "A \xE1gua sustenta",
    "aura": "aura-eldoria-32",
    "name": "Beowulf",
    "type": "infantaria",
    "rarity": "purple",
    "portrait": "eldoria-purple-32"
  },
  {
    "key": "eldoria_purple_33",
    "faction": "Biblioteca da Aurora",
    "motto": "Conhecer \xE9 defender",
    "aura": "aura-eldoria-33",
    "name": "Roland",
    "type": "suporte",
    "rarity": "purple",
    "portrait": "eldoria-purple-33"
  },
  {
    "key": "eldoria_purple_34",
    "faction": "Patrulha Celeste",
    "motto": "Vejo antes da aurora",
    "aura": "aura-eldoria-34",
    "name": "Boadicea",
    "type": "arqueiro",
    "rarity": "purple",
    "portrait": "eldoria-purple-34"
  },
  {
    "key": "eldoria_purple_35",
    "faction": "Port\xF5es R\xFAnicos",
    "motto": "A ordem protege",
    "aura": "aura-eldoria-35",
    "name": "Zenodia",
    "type": "infantaria",
    "rarity": "purple",
    "portrait": "eldoria-purple-35"
  },
  {
    "key": "eldoria_purple_36",
    "faction": "Fonte da Montanha",
    "motto": "A mem\xF3ria cura",
    "aura": "aura-eldoria-36",
    "name": "Tomoe Gozen",
    "type": "suporte",
    "rarity": "purple",
    "portrait": "eldoria-purple-36"
  },
  {
    "key": "eldoria_gold_37",
    "faction": "Coroa de Clash of Izzy",
    "motto": "A luz nos une",
    "aura": "aura-eldoria-37",
    "name": "Harald",
    "type": "infantaria",
    "rarity": "gold",
    "portrait": "eldoria-gold-37"
  },
  {
    "key": "eldoria_gold_38",
    "faction": "Templo Radiante",
    "motto": "O sol pertence a todos",
    "aura": "aura-eldoria-38",
    "name": "Baldu\xEDno IV",
    "type": "suporte",
    "rarity": "gold",
    "portrait": "eldoria-gold-38"
  },
  {
    "key": "eldoria_gold_39",
    "faction": "Trono Astral",
    "motto": "Meu a\xE7o \xE9 promessa",
    "aura": "aura-eldoria-39",
    "name": "Richard I",
    "type": "infantaria",
    "rarity": "gold",
    "portrait": "eldoria-gold-39"
  },
  {
    "key": "eldoria_gold_40",
    "faction": "Jardim Celeste",
    "motto": "Todo horizonte chama",
    "aura": "aura-eldoria-40",
    "name": "Vlad Dracula",
    "type": "arqueiro",
    "rarity": "gold",
    "portrait": "eldoria-gold-40"
  },
  {
    "key": "eldoria_gold_41",
    "faction": "Estepes Reais",
    "motto": "A honra guia",
    "aura": "aura-eldoria-41",
    "name": "Ivan",
    "type": "cavalaria",
    "rarity": "gold",
    "portrait": "eldoria-gold-41"
  },
  {
    "key": "eldoria_gold_42",
    "faction": "Ninho das Chamas",
    "motto": "Renascer \xE9 vencer",
    "aura": "aura-eldoria-42",
    "name": "Jo\xE3o de Arco",
    "type": "suporte",
    "rarity": "gold",
    "portrait": "eldoria-gold-42"
  },
  {
    "key": "eldoria_gold_43",
    "faction": "Sal\xF5es Radiantes",
    "motto": "Vigio o infinito",
    "aura": "aura-eldoria-43",
    "name": "Alfred",
    "type": "infantaria",
    "rarity": "gold",
    "portrait": "eldoria-gold-43"
  },
  {
    "key": "eldoria_gold_44",
    "faction": "Observat\xF3rio Solar",
    "motto": "A vis\xE3o \xE9 eterna",
    "aura": "aura-eldoria-44",
    "name": "Wu Zetian",
    "type": "arqueiro",
    "rarity": "gold",
    "portrait": "eldoria-gold-44"
  },
  {
    "key": "eldoria_gold_45",
    "faction": "C\xE9u das Torres",
    "motto": "O trov\xE3o \xE9 justi\xE7a",
    "aura": "aura-eldoria-45",
    "name": "Hattori Hanzo",
    "type": "cavalaria",
    "rarity": "gold",
    "portrait": "eldoria-gold-45"
  },
  {
    "key": "eldoria_gold_46",
    "faction": "Pal\xE1cio dos Ventos",
    "motto": "Nenhuma estrela cai",
    "aura": "aura-eldoria-46",
    "name": "Montezuma",
    "type": "suporte",
    "rarity": "gold",
    "portrait": "eldoria-gold-46"
  },
  {
    "key": "eldoria_gold_47",
    "faction": "Jardins Eternos",
    "motto": "Florescemos em guerra",
    "aura": "aura-eldoria-47",
    "name": "Pachacuti",
    "type": "suporte",
    "rarity": "gold",
    "portrait": "eldoria-gold-47"
  }
]);
var HERO_METADATA = Object.freeze([
  {
    "key": "eldoria_white_01",
    "name": "Alexandre",
    "title": "Escudo de Vento",
    "rarity": "white",
    "type": "infantaria",
    "portrait": "eldoria-white-01",
    "stats": {
      "hp": 775,
      "attack": 127,
      "defense": 158,
      "speed": 37
    },
    "skill": "Dom de Guarda de Corvos",
    "skillDesc": "Comando de infantaria na defesa de Guarda de Corvos",
    "skillPower": 1.42
  },
  {
    "key": "eldoria_white_02",
    "name": "Joana d'Arc",
    "title": "Lan\xE7a da Colina",
    "rarity": "white",
    "type": "cavalaria",
    "portrait": "eldoria-white-02",
    "stats": {
      "hp": 780,
      "attack": 179,
      "defense": 121,
      "speed": 58
    },
    "skill": "Dom de Campos Rosados",
    "skillDesc": "Comando de cavalaria na defesa de Campos Rosados",
    "skillPower": 1.54
  },
  {
    "key": "eldoria_white_03",
    "name": "Rams\xE9s II",
    "title": "Vigia da Fronteira",
    "rarity": "white",
    "type": "arqueiro",
    "portrait": "eldoria-white-03",
    "stats": {
      "hp": 705,
      "attack": 221,
      "defense": 104,
      "speed": 51
    },
    "skill": "Dom de Mata do Ouro",
    "skillDesc": "Comando de arqueiro na defesa de Mata do Ouro",
    "skillPower": 1.66
  },
  {
    "key": "eldoria_white_04",
    "name": "Saladino",
    "title": "Tecel\xE3 de Curativos",
    "rarity": "white",
    "type": "suporte",
    "portrait": "eldoria-white-04",
    "stats": {
      "hp": 890,
      "attack": 133,
      "defense": 120,
      "speed": 45
    },
    "skill": "Dom de Vale do Cedro",
    "skillDesc": "Comando de suporte na defesa de Vale do Cedro",
    "skillPower": 1.78
  },
  {
    "key": "eldoria_white_05",
    "name": "Le\xF4nidas",
    "title": "Escudeiro das Rochas",
    "rarity": "white",
    "type": "infantaria",
    "portrait": "eldoria-white-05",
    "stats": {
      "hp": 710,
      "attack": 175,
      "defense": 158,
      "speed": 41
    },
    "skill": "Dom de C\xEDrculo de Gelo",
    "skillDesc": "Comando de infantaria na defesa de C\xEDrculo de Gelo",
    "skillPower": 1.9
  },
  {
    "key": "eldoria_white_06",
    "name": "J\xFAlio C\xE9sar",
    "title": "Cavaleira das Campinas",
    "rarity": "white",
    "type": "cavalaria",
    "portrait": "eldoria-white-06",
    "stats": {
      "hp": 715,
      "attack": 227,
      "defense": 121,
      "speed": 56
    },
    "skill": "Dom de Plan\xEDcies Claras",
    "skillDesc": "Comando de cavalaria na defesa de Plan\xEDcies Claras",
    "skillPower": 1.3
  },
  {
    "key": "eldoria_white_07",
    "name": "Cle\xF3patra",
    "title": "Arco do Poente",
    "rarity": "white",
    "type": "arqueiro",
    "portrait": "eldoria-white-07",
    "stats": {
      "hp": 640,
      "attack": 185,
      "defense": 104,
      "speed": 49
    },
    "skill": "Dom de Torres do Poente",
    "skillDesc": "Comando de arqueiro na defesa de Torres do Poente",
    "skillPower": 1.42
  },
  {
    "key": "eldoria_white_08",
    "name": "Guilherme",
    "title": "Guardi\xE3o do B\xE1lsamo",
    "rarity": "white",
    "type": "suporte",
    "portrait": "eldoria-white-08",
    "stats": {
      "hp": 825,
      "attack": 97,
      "defense": 120,
      "speed": 43
    },
    "skill": "Dom de C\xEDrculo \xC2mbar",
    "skillDesc": "Comando de suporte na defesa de C\xEDrculo \xC2mbar",
    "skillPower": 1.54
  },
  {
    "key": "eldoria_white_09",
    "name": "Attila",
    "title": "Defensor da Ponte",
    "rarity": "white",
    "type": "infantaria",
    "portrait": "eldoria-white-09",
    "stats": {
      "hp": 970,
      "attack": 139,
      "defense": 158,
      "speed": 39
    },
    "skill": "Dom de Ponte da Aurora",
    "skillDesc": "Comando de infantaria na defesa de Ponte da Aurora",
    "skillPower": 1.66
  },
  {
    "key": "eldoria_white_10",
    "name": "Genghis Khan",
    "title": "Lan\xE7a da Guarda",
    "rarity": "white",
    "type": "cavalaria",
    "portrait": "eldoria-white-10",
    "stats": {
      "hp": 650,
      "attack": 191,
      "defense": 121,
      "speed": 60
    },
    "skill": "Dom de Forte do Trigo",
    "skillDesc": "Comando de cavalaria na defesa de Forte do Trigo",
    "skillPower": 1.78
  },
  {
    "key": "eldoria_white_11",
    "name": "Oda Nobunaga",
    "title": "Sentinela do Vinhedo",
    "rarity": "white",
    "type": "infantaria",
    "portrait": "eldoria-white-11",
    "stats": {
      "hp": 775,
      "attack": 163,
      "defense": 194,
      "speed": 41
    },
    "skill": "Dom de Montes Vinhedos",
    "skillDesc": "Comando de infantaria na defesa de Montes Vinhedos",
    "skillPower": 1.9
  },
  {
    "key": "eldoria_white_12",
    "name": "Sun Tzu",
    "title": "Arqueira do Sol Baixo",
    "rarity": "white",
    "type": "arqueiro",
    "portrait": "eldoria-white-12",
    "stats": {
      "hp": 640,
      "attack": 245,
      "defense": 50,
      "speed": 48
    },
    "skill": "Dom de Bosque dos Corvos",
    "skillDesc": "Comando de arqueiro na defesa de Bosque dos Corvos",
    "skillPower": 1.3
  },
  {
    "key": "eldoria_white_13",
    "name": "Budica",
    "title": "Escudo da Colheita",
    "rarity": "white",
    "type": "infantaria",
    "portrait": "eldoria-white-13",
    "stats": {
      "hp": 905,
      "attack": 187,
      "defense": 158,
      "speed": 37
    },
    "skill": "Dom de Campos da Colheita",
    "skillDesc": "Comando de infantaria na defesa de Campos da Colheita",
    "skillPower": 1.42
  },
  {
    "key": "eldoria_white_14",
    "name": "Charlemagne",
    "title": "Voz das Fontes",
    "rarity": "white",
    "type": "suporte",
    "portrait": "eldoria-white-14",
    "stats": {
      "hp": 890,
      "attack": 85,
      "defense": 156,
      "speed": 43
    },
    "skill": "Dom de Fontes do Cristal",
    "skillDesc": "Comando de suporte na defesa de Fontes do Cristal",
    "skillPower": 1.54
  },
  {
    "key": "eldoria_blue_15",
    "name": "Cid",
    "title": "Capit\xE3o do Norte",
    "rarity": "blue",
    "type": "infantaria",
    "portrait": "eldoria-blue-15",
    "stats": {
      "hp": 1720,
      "attack": 267,
      "defense": 319,
      "speed": 48
    },
    "skill": "Dom de Muralha Boreal",
    "skillDesc": "Comando de infantaria na defesa de Muralha Boreal",
    "skillPower": 2.66
  },
  {
    "key": "eldoria_blue_16",
    "name": "Ragnar",
    "title": "Mestra das Brisas",
    "rarity": "blue",
    "type": "arqueiro",
    "portrait": "eldoria-blue-16",
    "stats": {
      "hp": 1585,
      "attack": 349,
      "defense": 175,
      "speed": 61
    },
    "skill": "Dom de Torre do Vento",
    "skillDesc": "Comando de arqueiro na defesa de Torre do Vento",
    "skillPower": 2.78
  },
  {
    "key": "eldoria_blue_17",
    "name": "Livia",
    "title": "Cavaleiro da Baliza",
    "rarity": "blue",
    "type": "cavalaria",
    "portrait": "eldoria-blue-17",
    "stats": {
      "hp": 1790,
      "attack": 331,
      "defense": 228,
      "speed": 70
    },
    "skill": "Dom de Far\xF3is Altos",
    "skillDesc": "Comando de cavalaria na defesa de Far\xF3is Altos",
    "skillPower": 2.9
  },
  {
    "key": "eldoria_blue_18",
    "name": "Arthur",
    "title": "Forjadora de Escudos",
    "rarity": "blue",
    "type": "infantaria",
    "portrait": "eldoria-blue-18",
    "stats": {
      "hp": 1915,
      "attack": 303,
      "defense": 301,
      "speed": 45
    },
    "skill": "Dom de Forjas de Arven",
    "skillDesc": "Comando de infantaria na defesa de Forjas de Arven",
    "skillPower": 2.3
  },
  {
    "key": "eldoria_blue_19",
    "name": "Lancelot",
    "title": "Lan\xE7a da Montanha",
    "rarity": "blue",
    "type": "cavalaria",
    "portrait": "eldoria-blue-19",
    "stats": {
      "hp": 1920,
      "attack": 355,
      "defense": 264,
      "speed": 66
    },
    "skill": "Dom de Cordilheira Vhal",
    "skillDesc": "Comando de cavalaria na defesa de Cordilheira Vhal",
    "skillPower": 2.42
  },
  {
    "key": "eldoria_blue_20",
    "name": "Merlin",
    "title": "Vigia das Ondas",
    "rarity": "blue",
    "type": "arqueiro",
    "portrait": "eldoria-blue-20",
    "stats": {
      "hp": 1520,
      "attack": 397,
      "defense": 175,
      "speed": 59
    },
    "skill": "Dom de Costa das \xC2ncoras",
    "skillDesc": "Comando de arqueiro na defesa de Costa das \xC2ncoras",
    "skillPower": 2.54
  },
  {
    "key": "eldoria_blue_21",
    "name": "Mushashi",
    "title": "Guarda da Rota",
    "rarity": "blue",
    "type": "infantaria",
    "portrait": "eldoria-blue-21",
    "stats": {
      "hp": 1785,
      "attack": 255,
      "defense": 283,
      "speed": 48
    },
    "skill": "Dom de Estradas Rubras",
    "skillDesc": "Comando de infantaria na defesa de Estradas Rubras",
    "skillPower": 2.66
  },
  {
    "key": "eldoria_blue_22",
    "name": "Mughal",
    "title": "Maga das Estepes",
    "rarity": "blue",
    "type": "suporte",
    "portrait": "eldoria-blue-22",
    "stats": {
      "hp": 1770,
      "attack": 237,
      "defense": 281,
      "speed": 54
    },
    "skill": "Dom de Prado Estelar",
    "skillDesc": "Comando de suporte na defesa de Prado Estelar",
    "skillPower": 2.78
  },
  {
    "key": "eldoria_blue_23",
    "name": "Cyrus",
    "title": "Curandeira do Vento",
    "rarity": "blue",
    "type": "suporte",
    "portrait": "eldoria-blue-23",
    "stats": {
      "hp": 1835,
      "attack": 249,
      "defense": 299,
      "speed": 55
    },
    "skill": "Dom de Jardins Cinzentos",
    "skillDesc": "Comando de suporte na defesa de Jardins Cinzentos",
    "skillPower": 2.9
  },
  {
    "key": "eldoria_blue_24",
    "name": "Xerxes",
    "title": "Saqueador Convertido",
    "rarity": "blue",
    "type": "cavalaria",
    "portrait": "eldoria-blue-24",
    "stats": {
      "hp": 1920,
      "attack": 331,
      "defense": 210,
      "speed": 65
    },
    "skill": "Dom de Mar da Bruma",
    "skillDesc": "Comando de cavalaria na defesa de Mar da Bruma",
    "skillPower": 2.3
  },
  {
    "key": "eldoria_blue_25",
    "name": "Hannibal",
    "title": "Arqueira das \xC1guas",
    "rarity": "blue",
    "type": "arqueiro",
    "portrait": "eldoria-blue-25",
    "stats": {
      "hp": 1520,
      "attack": 373,
      "defense": 193,
      "speed": 58
    },
    "skill": "Dom de Rio das Safiras",
    "skillDesc": "Comando de arqueiro na defesa de Rio das Safiras",
    "skillPower": 2.42
  },
  {
    "key": "eldoria_blue_26",
    "name": "Scipio",
    "title": "Vigia dos Glifos",
    "rarity": "blue",
    "type": "arqueiro",
    "portrait": "eldoria-blue-26",
    "stats": {
      "hp": 1585,
      "attack": 385,
      "defense": 211,
      "speed": 59
    },
    "skill": "Dom de Mirante das Runas",
    "skillDesc": "Comando de arqueiro na defesa de Mirante das Runas",
    "skillPower": 2.54
  },
  {
    "key": "eldoria_blue_27",
    "name": "Marco Polo",
    "title": "Sacerdotisa do Eclipse",
    "rarity": "blue",
    "type": "suporte",
    "portrait": "eldoria-blue-27",
    "stats": {
      "hp": 1770,
      "attack": 297,
      "defense": 299,
      "speed": 53
    },
    "skill": "Dom de Santu\xE1rio Vesper",
    "skillDesc": "Comando de suporte na defesa de Santu\xE1rio Vesper",
    "skillPower": 2.66
  },
  {
    "key": "eldoria_purple_28",
    "name": "Ibn Battuta",
    "title": "Comandante dos Sete Arcos",
    "rarity": "purple",
    "type": "arqueiro",
    "portrait": "eldoria-purple-28",
    "stats": {
      "hp": 4355,
      "attack": 785,
      "defense": 545,
      "speed": 71
    },
    "skill": "Dom de Fortaleza Alada",
    "skillDesc": "Comando de arqueiro na defesa de Fortaleza Alada",
    "skillPower": 4.98
  },
  {
    "key": "eldoria_purple_29",
    "name": "Zhuge Liang",
    "title": "Sentinela das Estrelas",
    "rarity": "purple",
    "type": "suporte",
    "portrait": "eldoria-purple-29",
    "stats": {
      "hp": 4540,
      "attack": 697,
      "defense": 633,
      "speed": 65
    },
    "skill": "Dom de Vale Celeste",
    "skillDesc": "Comando de suporte na defesa de Vale Celeste",
    "skillPower": 5.1
  },
  {
    "key": "eldoria_purple_30",
    "name": "Motoyasu",
    "title": "Senhor das Forjas",
    "rarity": "purple",
    "type": "infantaria",
    "portrait": "eldoria-purple-30",
    "stats": {
      "hp": 4360,
      "attack": 739,
      "defense": 671,
      "speed": 55
    },
    "skill": "Dom de Cora\xE7\xE3o da Montanha",
    "skillDesc": "Comando de infantaria na defesa de Cora\xE7\xE3o da Montanha",
    "skillPower": 4.5
  },
  {
    "key": "eldoria_purple_31",
    "name": "Sigurd",
    "title": "Dama das Asas",
    "rarity": "purple",
    "type": "cavalaria",
    "portrait": "eldoria-purple-31",
    "stats": {
      "hp": 4365,
      "attack": 791,
      "defense": 634,
      "speed": 76
    },
    "skill": "Dom de Escarpas dos Drag\xF5es",
    "skillDesc": "Comando de cavalaria na defesa de Escarpas dos Drag\xF5es",
    "skillPower": 4.62
  },
  {
    "key": "eldoria_purple_32",
    "name": "Beowulf",
    "title": "Guardi\xE3o das Mar\xE9s",
    "rarity": "purple",
    "type": "infantaria",
    "portrait": "eldoria-purple-32",
    "stats": {
      "hp": 4490,
      "attack": 763,
      "defense": 635,
      "speed": 57
    },
    "skill": "Dom de Trono do Estu\xE1rio",
    "skillDesc": "Comando de infantaria na defesa de Trono do Estu\xE1rio",
    "skillPower": 4.74
  },
  {
    "key": "eldoria_purple_33",
    "name": "Roland",
    "title": "Voz das Runas",
    "rarity": "purple",
    "type": "suporte",
    "portrait": "eldoria-purple-33",
    "stats": {
      "hp": 4475,
      "attack": 745,
      "defense": 633,
      "speed": 63
    },
    "skill": "Dom de Biblioteca da Aurora",
    "skillDesc": "Comando de suporte na defesa de Biblioteca da Aurora",
    "skillPower": 4.86
  },
  {
    "key": "eldoria_purple_34",
    "name": "Boadicea",
    "title": "Arqueira do Firmamento",
    "rarity": "purple",
    "type": "arqueiro",
    "portrait": "eldoria-purple-34",
    "stats": {
      "hp": 4420,
      "attack": 857,
      "defense": 581,
      "speed": 71
    },
    "skill": "Dom de Patrulha Celeste",
    "skillDesc": "Comando de arqueiro na defesa de Patrulha Celeste",
    "skillPower": 4.98
  },
  {
    "key": "eldoria_purple_35",
    "name": "Zenodia",
    "title": "Cust\xF3dio do Selo",
    "rarity": "purple",
    "type": "infantaria",
    "portrait": "eldoria-purple-35",
    "stats": {
      "hp": 4360,
      "attack": 715,
      "defense": 689,
      "speed": 60
    },
    "skill": "Dom de Port\xF5es R\xFAnicos",
    "skillDesc": "Comando de infantaria na defesa de Port\xF5es R\xFAnicos",
    "skillPower": 5.1
  },
  {
    "key": "eldoria_purple_36",
    "name": "Tomoe Gozen",
    "title": "Guardi\xE3o das Fontes",
    "rarity": "purple",
    "type": "suporte",
    "portrait": "eldoria-purple-36",
    "stats": {
      "hp": 4345,
      "attack": 697,
      "defense": 615,
      "speed": 60
    },
    "skill": "Dom de Fonte da Montanha",
    "skillDesc": "Comando de suporte na defesa de Fonte da Montanha",
    "skillPower": 4.5
  },
  {
    "key": "eldoria_gold_37",
    "name": "Harald",
    "title": "Rei da Primeira Aurora",
    "rarity": "gold",
    "type": "infantaria",
    "portrait": "eldoria-gold-37",
    "stats": {
      "hp": 7490,
      "attack": 1199,
      "defense": 1043,
      "speed": 71
    },
    "skill": "Dom de Coroa de Clash of Izzy",
    "skillDesc": "Comando de infantaria na defesa de Coroa de Clash of Izzy",
    "skillPower": 6.12
  },
  {
    "key": "eldoria_gold_38",
    "name": "Baldu\xEDno IV",
    "title": "Imperatriz da Alvorada",
    "rarity": "gold",
    "type": "suporte",
    "portrait": "eldoria-gold-38",
    "stats": {
      "hp": 7475,
      "attack": 1181,
      "defense": 1041,
      "speed": 77
    },
    "skill": "Dom de Templo Radiante",
    "skillDesc": "Comando de suporte na defesa de Templo Radiante",
    "skillPower": 6.24
  },
  {
    "key": "eldoria_gold_39",
    "name": "Richard I",
    "title": "General das Estrelas",
    "rarity": "gold",
    "type": "infantaria",
    "portrait": "eldoria-gold-39",
    "stats": {
      "hp": 7620,
      "attack": 1223,
      "defense": 1079,
      "speed": 73
    },
    "skill": "Dom de Trono Astral",
    "skillDesc": "Comando de infantaria na defesa de Trono Astral",
    "skillPower": 6.36
  },
  {
    "key": "eldoria_gold_40",
    "name": "Vlad Dracula",
    "title": "Senhora dos Mil Ventos",
    "rarity": "gold",
    "type": "arqueiro",
    "portrait": "eldoria-gold-40",
    "stats": {
      "hp": 7160,
      "attack": 1305,
      "defense": 935,
      "speed": 86
    },
    "skill": "Dom de Jardim Celeste",
    "skillDesc": "Comando de arqueiro na defesa de Jardim Celeste",
    "skillPower": 6.48
  },
  {
    "key": "eldoria_gold_41",
    "name": "Ivan",
    "title": "Cavaleiro da Coroa",
    "rarity": "gold",
    "type": "cavalaria",
    "portrait": "eldoria-gold-41",
    "stats": {
      "hp": 7365,
      "attack": 1287,
      "defense": 988,
      "speed": 95
    },
    "skill": "Dom de Estepes Reais",
    "skillDesc": "Comando de cavalaria na defesa de Estepes Reais",
    "skillPower": 6.6
  },
  {
    "key": "eldoria_gold_42",
    "name": "Jo\xE3o de Arco",
    "title": "Guardi\xE3o da F\xEAnix",
    "rarity": "gold",
    "type": "suporte",
    "portrait": "eldoria-gold-42",
    "stats": {
      "hp": 7410,
      "attack": 1145,
      "defense": 1041,
      "speed": 75
    },
    "skill": "Dom de Ninho das Chamas",
    "skillDesc": "Comando de suporte na defesa de Ninho das Chamas",
    "skillPower": 6
  },
  {
    "key": "eldoria_gold_43",
    "name": "Alfred",
    "title": "Mestre das L\xE2minas",
    "rarity": "gold",
    "type": "infantaria",
    "portrait": "eldoria-gold-43",
    "stats": {
      "hp": 7555,
      "attack": 1187,
      "defense": 1079,
      "speed": 71
    },
    "skill": "Dom de Sal\xF5es Radiantes",
    "skillDesc": "Comando de infantaria na defesa de Sal\xF5es Radiantes",
    "skillPower": 6.12
  },
  {
    "key": "eldoria_gold_44",
    "name": "Wu Zetian",
    "title": "Vigia do Sol Duplo",
    "rarity": "gold",
    "type": "arqueiro",
    "portrait": "eldoria-gold-44",
    "stats": {
      "hp": 7420,
      "attack": 1269,
      "defense": 935,
      "speed": 84
    },
    "skill": "Dom de Observat\xF3rio Solar",
    "skillDesc": "Comando de arqueiro na defesa de Observat\xF3rio Solar",
    "skillPower": 6.24
  },
  {
    "key": "eldoria_gold_45",
    "name": "Hattori Hanzo",
    "title": "Lan\xE7a da Tempestade",
    "rarity": "gold",
    "type": "cavalaria",
    "portrait": "eldoria-gold-45",
    "stats": {
      "hp": 7300,
      "attack": 1251,
      "defense": 988,
      "speed": 93
    },
    "skill": "Dom de C\xE9u das Torres",
    "skillDesc": "Comando de cavalaria na defesa de C\xE9u das Torres",
    "skillPower": 6.36
  },
  {
    "key": "eldoria_gold_46",
    "name": "Montezuma",
    "title": "Protetora do Firmamento",
    "rarity": "gold",
    "type": "suporte",
    "portrait": "eldoria-gold-46",
    "stats": {
      "hp": 7345,
      "attack": 1193,
      "defense": 1041,
      "speed": 79
    },
    "skill": "Dom de Pal\xE1cio dos Ventos",
    "skillDesc": "Comando de suporte na defesa de Pal\xE1cio dos Ventos",
    "skillPower": 6.48
  },
  {
    "key": "eldoria_gold_47",
    "name": "Pachacuti",
    "title": "Dama da Rosa Dourada",
    "rarity": "gold",
    "type": "suporte",
    "portrait": "eldoria-gold-47",
    "stats": {
      "hp": 7410,
      "attack": 1205,
      "defense": 1059,
      "speed": 80
    },
    "skill": "Dom de Jardins Eternos",
    "skillDesc": "Comando de suporte na defesa de Jardins Eternos",
    "skillPower": 6.6
  }
]);
var EXPANSION_HERO_TEMPLATES = Object.freeze(Object.fromEntries(HERO_METADATA.map(({ key, ...rest }) => [key, Object.freeze(rest)])));
var EXPANSION_HERO_IDENTITIES = Object.freeze(Object.fromEntries(EXPANSION_DATA.map((hero) => [hero.key, Object.freeze({
  faction: hero.faction,
  aura: hero.aura,
  aura_label: "Ins\xEDgnia de " + hero.name,
  lore: hero.name + " protege " + hero.faction + " e conduz os " + { infantaria: "defensores", arqueiro: "batedores", cavalaria: "cavaleiros", suporte: "aliados" }[hero.type] + " do reino de Clash of Izzy.",
  motto: hero.motto
})])));
var EXPANSION_HERO_PORTRAITS = Object.freeze(EXPANSION_DATA.map((hero) => hero.portrait));

// hero-identities.js
var HERO_IDENTITIES = Object.freeze({
  soldado_basico: Object.freeze({ faction: "Muralha de Arven", aura_label: "Brasa da Muralha", lore: "Darian cresceu entre os ferreiros de Arven e protege os port\xF5es do reino.", motto: "A coragem come\xE7a em casa.", aura: "aura-ember" }),
  arqueiro_comum: Object.freeze({ faction: "Vigias de Miraval", aura_label: "Vento das Folhas", lore: "Lyria vigia a copa das \xE1rvores e avisa os aliados antes de cada invas\xE3o.", motto: "A floresta v\xEA primeiro.", aura: "aura-leaf" }),
  cavaleiro_iniciante: Object.freeze({ faction: "Lan\xE7as do Oeste", aura_label: "Centelha da Investida", lore: "Torven e seus companheiros atravessam as plan\xEDcies para socorrer postos isolados.", motto: "Chego antes da tempestade.", aura: "aura-charge" }),
  curandeiro_aldeia: Object.freeze({ faction: "C\xEDrculo de \xC2mbar", aura_label: "Luz das Ervas", lore: "Elara re\xFAne os saberes das aldeias e trata os feridos do ex\xE9rcito.", motto: "Nenhuma vida ser\xE1 esquecida.", aura: "aura-herb" }),
  capitao_espada: Object.freeze({ faction: "Guarda de Arven", aura_label: "A\xE7o Vigilante", lore: "Rovan lidera os defensores da fortaleza e treina os novos comandantes.", motto: "A espada \xE9 o \xFAltimo recurso.", aura: "aura-steel" }),
  mestre_arco: Object.freeze({ faction: "Olhos de Miraval", aura_label: "Flecha do Horizonte", lore: "Serin coordena as torres de observa\xE7\xE3o com flechas-sinal.", motto: "Vigiar tamb\xE9m \xE9 proteger.", aura: "aura-arrow" }),
  cavaleiro_dragao: Object.freeze({ faction: "Ordem da Escama", aura_label: "Fogo das Montanhas", lore: "Veyron protege os ninhos dos drag\xF5es de Vhal, que o reconhecem como aliado.", motto: "Uma chama, um juramento.", aura: "aura-dragon" }),
  sacerdotisa_luar: Object.freeze({ faction: "Or\xE1culo das Mar\xE9s", aura_label: "N\xE9voa de Pratalua", lore: "Maelis acompanha as mar\xE9s de magia que atravessam Clash of Izzy.", motto: "Mesmo na noite, haver\xE1 caminho.", aura: "aura-moon" }),
  rei_artur: Object.freeze({ faction: "Coroa de Aurendal", aura_label: "Aurora do Juramento", lore: "Arthelion uniu as casas de Aurendal para defender as Sete L\xE2minas.", motto: "Reinar \xE9 servir.", aura: "aura-crown" }),
  merlin_arquimago: Object.freeze({ faction: "Col\xE9gio Astral", aura_label: "Runa das Constela\xE7\xF5es", lore: "Meridran interpreta as constela\xE7\xF5es para proteger a cidade arcana.", motto: "Sabedoria antes de poder.", aura: "aura-astral" }),
  joana_darc: Object.freeze({ faction: "Sentinelas de Valen", aura_label: "Escudo da Chama Viva", lore: "Serah guarda o farol de Valen, um ref\xFAgio para quem fugiu da guerra.", motto: "A esperan\xE7a \xE9 minha armadura.", aura: "aura-flame" }),
  genghis_khan: Object.freeze({ faction: "Cl\xE3s de Khal", aura_label: "Trov\xE3o da Estepe", lore: "Kharzun conhece cada passagem do mar de capim e lidera as marchas de cavalaria.", motto: "O horizonte n\xE3o \xE9 o limite.", aura: "aura-steppe" }),
  kael_sunwarden: Object.freeze({ faction: "Guardi\xF5es do Sol", aura_label: "Guarda do Sol", lore: "Kael, o primeiro sentinela da alvorada, guia os defensores do reino.", motto: "A luz encontrar\xE1 o caminho.", aura: "aura-sun" }),
  amun_ra_solar: Object.freeze({ faction: "Pante\xE3o das Areias", aura_label: "Disco Solar", lore: "Releitura da figura mitol\xF3gica eg\xEDpcia Amon-R\xE1 como comandante do sol em Clash of Izzy.", motto: "Que a luz guie o reino.", aura: "solar" }),
  anubis_duat: Object.freeze({ faction: "Pante\xE3o das Areias", aura_label: "Balan\xE7a do Duat", lore: "Releitura da figura mitol\xF3gica eg\xEDpcia An\xFAbis como guardi\xE3o dos juramentos.", motto: "Nenhum voto ser\xE1 esquecido.", aura: "duat" }),
  isis_eternal_wings: Object.freeze({ faction: "Pante\xE3o das Areias", aura_label: "Asas Eternas", lore: "Releitura da figura mitol\xF3gica eg\xEDpcia \xCDsis como protetora dos ex\xE9rcitos.", motto: "Cuidar tamb\xE9m \xE9 lutar.", aura: "wings" }),
  horus_eternal_eye: Object.freeze({ faction: "Pante\xE3o das Areias", aura_label: "Olho do Falc\xE3o", lore: "Releitura da figura mitol\xF3gica eg\xEDpcia H\xF3rus como vigia dos c\xE9us de Clash of Izzy.", motto: "A vis\xE3o antecede a vit\xF3ria.", aura: "falcon" }),
  sekhmet_crimson_lioness: Object.freeze({ faction: "Pante\xE3o das Areias", aura_label: "Leoa Carmesim", lore: "Releitura da figura mitol\xF3gica eg\xEDpcia Sekhmet como l\xEDder das for\xE7as de choque.", motto: "Uma for\xE7a para defender.", aura: "crimson" }),
  odin_awakened: Object.freeze({ faction: "Lendas de Valhalla", aura_label: "Corvos do Destino", lore: "Releitura da figura mitol\xF3gica n\xF3rdica Odin para a temporada de Valhalla.", motto: "Toda escolha deixa mem\xF3ria.", aura: "aura-ravens" }),
  thor_ragnarok: Object.freeze({ faction: "Lendas de Valhalla", aura_label: "Trov\xE3o Antigo", lore: "Releitura da figura mitol\xF3gica n\xF3rdica Thor para a temporada de Valhalla.", motto: "O c\xE9u responde aos valentes.", aura: "aura-thunder" }),
  freya_vanir: Object.freeze({ faction: "Lendas de Valhalla", aura_label: "Aurora Vanir", lore: "Releitura da figura mitol\xF3gica n\xF3rdica Freyja para a temporada de Valhalla.", motto: "A esperan\xE7a renova a for\xE7a.", aura: "aura-vanir" }),
  loki_chaos: Object.freeze({ faction: "Lendas de Valhalla", aura_label: "Sombra do Ardil", lore: "Releitura da figura mitol\xF3gica n\xF3rdica Loki para a temporada de Valhalla.", motto: "A resposta pode ser um enigma.", aura: "aura-trickster" }),
  valhalla_king: Object.freeze({ faction: "Lendas de Valhalla", aura_label: "Trono Estelar", lore: "Comandante lend\xE1rio da temporada de Valhalla; protege as mem\xF3rias dos combatentes.", motto: "Nenhuma can\xE7\xE3o \xE9 esquecida.", aura: "aura-starlight" }),
  ...EXPANSION_HERO_IDENTITIES
});

// hero-civilizations.js
var CIVILIZATION_HERO_TEMPLATES = Object.freeze({
  // Egípcios — 1 nova (as outras 5 já estão no catálogo base).
  merit_neith: { name: "Merit-Neith", title: "Rainha do Nilo", rarity: "gold", type: "suporte", portrait: "merit-neith", theme: "egypt", aura: "nile", stats: { hp: 4800, attack: 560, defense: 590, speed: 58 }, skill: "Cheia do Nilo", skillDesc: "A cheia do Nilo sustenta o reino: mant\xE9m a produ\xE7\xE3o e a coleta firmes em guerra.", skillPower: 5 },
  // Sumérios — 6 novos.
  gilgamesh: { name: "Gilgamesh", title: "Rei de Uruk", rarity: "gold", type: "infantaria", portrait: "gilgamesh", theme: "sumer", aura: "uruk", stats: { hp: 5200, attack: 760, defense: 520, speed: 60 }, skill: "Muralha de Uruk", skillDesc: "Rei que construiu a muralha de Uruk; a infantaria dele n\xE3o recua.", skillPower: 5.2 },
  enkidu: { name: "Enkidu", title: "Guardi\xE3o da Estepe", rarity: "purple", type: "cavalaria", portrait: "enkidu", theme: "sumer", aura: "steppe", stats: { hp: 4400, attack: 680, defense: 460, speed: 78 }, skill: "F\xFAria Selvagem", skillDesc: "Criado da estepe, corre com a cavalaria e derruba o inimigo na carga.", skillPower: 4.7 },
  inanna: { name: "Inanna", title: "Rainha do C\xE9u", rarity: "gold", type: "suporte", portrait: "inanna", theme: "sumer", aura: "morning-star", stats: { hp: 4700, attack: 620, defense: 540, speed: 64 }, skill: "Estrela da Manh\xE3", skillDesc: "Estrela que aparece antes do sol; inspira as tropas e levanta o moral.", skillPower: 5.1 },
  enki: { name: "Enki", title: "Senhor das \xC1guas", rarity: "purple", type: "suporte", portrait: "enki", theme: "sumer", aura: "waters", stats: { hp: 4300, attack: 540, defense: 560, speed: 58 }, skill: "Sabedoria de Eridu", skillDesc: "Deus das \xE1guas e da sabedoria; o conhecimento dele acelera a pesquisa do reino.", skillPower: 4.6 },
  utu: { name: "Utu", title: "Juiz do Sol", rarity: "blue", type: "arqueiro", portrait: "utu", theme: "sumer", aura: "judge-sun", stats: { hp: 1100, attack: 240, defense: 110, speed: 62 }, skill: "Olho do Sol", skillDesc: "Juiz que v\xEA tudo sob o sol; os arqueiros dele acertam onde a justi\xE7a manda.", skillPower: 2.3 },
  ereshkigal: { name: "Ereshkigal", title: "Rainha de Kur", rarity: "purple", type: "infantaria", portrait: "ereshkigal", theme: "sumer", aura: "kur-gate", stats: { hp: 4600, attack: 590, defense: 620, speed: 52 }, skill: "Port\xE3o de Kur", skillDesc: "Rainha do mundo inferior; fecha o port\xE3o atr\xE1s do inimigo e n\xE3o deixa sa\xEDda.", skillPower: 4.8 },
  // Anunnakis — 6 novos.
  anu: { name: "Anu", title: "Pai do C\xE9u", rarity: "gold", type: "suporte", portrait: "anu", theme: "anunnaki", aura: "celestial", stats: { hp: 4900, attack: 600, defense: 580, speed: 60 }, skill: "Trono Celeste", skillDesc: "Pai dos deuses, no alto do c\xE9u; o comando dele alcan\xE7a todo o ex\xE9rcito.", skillPower: 5.1 },
  enlil: { name: "Enlil", title: "Senhor do Vento", rarity: "purple", type: "cavalaria", portrait: "enlil", theme: "anunnaki", aura: "storm", stats: { hp: 4500, attack: 700, defense: 470, speed: 80 }, skill: "Tempestade de Enlil", skillDesc: "O vento dele empurra a cavalaria e desmonta a forma\xE7\xE3o inimiga.", skillPower: 4.8 },
  ninhursag: { name: "Ninhursag", title: "M\xE3e da Terra", rarity: "gold", type: "suporte", portrait: "ninhursag", theme: "anunnaki", aura: "mountain", stats: { hp: 5e3, attack: 580, defense: 600, speed: 56 }, skill: "Seio da Montanha", skillDesc: "M\xE3e que d\xE1 vida \xE0 terra; cura as tropas e faz o reino produzir de novo.", skillPower: 5 },
  marduk: { name: "Marduk", title: "Matador de Tiamat", rarity: "gold", type: "infantaria", portrait: "marduk", theme: "anunnaki", aura: "dragon-spear", stats: { hp: 5300, attack: 800, defense: 540, speed: 62 }, skill: "Lan\xE7a de Marduk", skillDesc: "Her\xF3i que venceu o mar primordial; a infantaria dele avan\xE7a sem medo.", skillPower: 5.3 },
  nabu: { name: "Nabu", title: "Escriba dos Deuses", rarity: "blue", type: "suporte", portrait: "nabu", theme: "anunnaki", aura: "tablet", stats: { hp: 1e3, attack: 130, defense: 120, speed: 52 }, skill: "T\xE1bua do Destino", skillDesc: "Escriba que escreve o destino; o saber dele acelera a pesquisa do reino.", skillPower: 2.1 },
  tiamat: { name: "Tiamat", title: "M\xE3e dos Drag\xF5es", rarity: "gold", type: "cerco", portrait: "tiamat", theme: "anunnaki", aura: "primordial-sea", stats: { hp: 5400, attack: 780, defense: 560, speed: 54 }, skill: "Mar Primordial", skillDesc: "M\xE3e dos drag\xF5es e do mar antigo; o cerco dela derruba muralhas.", skillPower: 5.2 }
});
var CIVILIZATION_HERO_COMBAT_PROFILES = Object.freeze({
  merit_neith: { attack: 1.4, defense: 2.2, health: 2.4, critical: 0.2 },
  gilgamesh: { attack: 2.6, defense: 1.6, health: 1.4, critical: 0.3 },
  enkidu: { attack: 2.7, defense: 1.1, health: 1, critical: 0.6 },
  inanna: { attack: 1.5, defense: 2.1, health: 2.3, critical: 0.2 },
  enki: { attack: 1.4, defense: 2.2, health: 2.4, critical: 0.2 },
  utu: { attack: 2.6, defense: 0.4, health: 0.4, critical: 0.7 },
  ereshkigal: { attack: 1.6, defense: 2.6, health: 1.6, critical: 0.1 },
  anu: { attack: 1.5, defense: 2, health: 2.2, critical: 0.2 },
  enlil: { attack: 2.8, defense: 1, health: 1, critical: 0.6 },
  ninhursag: { attack: 1.3, defense: 2.3, health: 2.5, critical: 0.1 },
  marduk: { attack: 2.8, defense: 1.5, health: 1.2, critical: 0.4 },
  nabu: { attack: 0.6, defense: 1.2, health: 1.5, critical: 0.1 },
  tiamat: { attack: 2.7, defense: 1.3, health: 1.3, critical: 0.5 }
});

// hero-catalog.js
var lookupHeroTemplate = (key) => Object.hasOwn(HERO_TEMPLATES, key) ? HERO_TEMPLATES[key] : Object.hasOwn(CIVILIZATION_HERO_TEMPLATES, key) ? CIVILIZATION_HERO_TEMPLATES[key] : null;
var HERO_TEMPLATES = Object.freeze({
  soldado_basico: { name: "Darian Ferrovale", title: "Sentinela do Primeiro Muro", rarity: "white", type: "infantaria", portrait: "guard", stats: { hp: 500, attack: 80, defense: 60, speed: 30 }, skill: "Golpe R\xE1pido", skillDesc: "Ataque b\xE1sico simples", skillPower: 1.2 },
  arqueiro_comum: { name: "Lyria Falcobruma", title: "Batedora de Folhavento", rarity: "white", type: "arqueiro", portrait: "archer", stats: { hp: 400, attack: 100, defense: 40, speed: 45 }, skill: "Flecha Simples", skillDesc: "Disparo b\xE1sico", skillPower: 1.3 },
  cavaleiro_iniciante: { name: "Torven Galopardo", title: "Escudeiro da Aurora", rarity: "white", type: "cavalaria", portrait: "knight", stats: { hp: 600, attack: 90, defense: 70, speed: 50 }, skill: "Investida", skillDesc: "Carga b\xE1sica", skillPower: 1.4 },
  curandeiro_aldeia: { name: "Elara Ervalume", title: "Curadora do Vale Azul", rarity: "white", type: "suporte", portrait: "healer", stats: { hp: 450, attack: 50, defense: 50, speed: 35 }, skill: "Cura Menor", skillDesc: "Restaura pouca vida", skillPower: 1.1 },
  capitao_espada: { name: "Rovan Brasaferro", title: "Capit\xE3o do Basti\xE3o", rarity: "blue", type: "infantaria", portrait: "commander", stats: { hp: 1200, attack: 180, defense: 140, speed: 40 }, skill: "Corte Devastador", skillDesc: "Ataque poderoso em \xE1rea", skillPower: 2 },
  mestre_arco: { name: "Serin Longavento", title: "Olho do Carvalho", rarity: "blue", type: "arqueiro", portrait: "master-archer", stats: { hp: 900, attack: 220, defense: 80, speed: 60 }, skill: "Chuva de Flechas", skillDesc: "M\xFAltiplos disparos", skillPower: 2.2 },
  cavaleiro_dragao: { name: "Veyron Escamaforte", title: "Guardi\xE3o da Brasa Alta", rarity: "blue", type: "cavalaria", portrait: "dragon-knight", stats: { hp: 1400, attack: 200, defense: 160, speed: 70 }, skill: "Sopro de Fogo", skillDesc: "Ataque flamejante", skillPower: 2.5 },
  sacerdotisa_luar: { name: "Maelis Pratalua", title: "Or\xE1culo das Mar\xE9s", rarity: "blue", type: "suporte", portrait: "moon-priestess", stats: { hp: 1e3, attack: 120, defense: 100, speed: 50 }, skill: "Cura Lunar", skillDesc: "Cura poderosa em \xE1rea", skillPower: 1.8 },
  rei_artur: { name: "Arthelion de Aurendal", title: "Soberano das Sete L\xE2minas", rarity: "purple", type: "infantaria", portrait: "arthur", stats: { hp: 3500, attack: 500, defense: 400, speed: 55 }, skill: "L\xE2mina do Juramento", skillDesc: "L\xE2mina ancestral de Aurendal causa dano massivo", skillPower: 4.5 },
  merlin_arquimago: { name: "Meridran Astrolume", title: "Arquiteto dos Arcanos", rarity: "purple", type: "suporte", portrait: "mage", stats: { hp: 2800, attack: 650, defense: 250, speed: 65 }, skill: "Meteoro Ancestral", skillDesc: "Invoca destrui\xE7\xE3o dos c\xE9us", skillPower: 5 },
  joana_darc: { name: "Serah Valen", title: "Sentinela da Chama Viva", rarity: "purple", type: "infantaria", portrait: "valkyrie", stats: { hp: 4e3, attack: 450, defense: 550, speed: 60 }, skill: "F\xE9 Divina", skillDesc: "Prote\xE7\xE3o sagrada absoluta", skillPower: 4 },
  genghis_khan: { name: "Kharzun Ventobravo", title: "Senhor das Mil Selas", rarity: "purple", type: "cavalaria", portrait: "raider", stats: { hp: 3200, attack: 600, defense: 300, speed: 85 }, skill: "Horda Mongol", skillDesc: "Convoca ex\xE9rcito de cavalaria", skillPower: 4.8 },
  kael_sunwarden: { name: "Kael", title: "Guardi\xE3o do Sol", rarity: "blue", type: "infantaria", portrait: "kael", stats: { hp: 1400, attack: 250, defense: 180, speed: 64 }, skill: "L\xE2mina Solar", skillDesc: "Golpe de luz que fortalece a linha de frente", skillPower: 2.1 },
  amun_ra_solar: { name: "Amon-R\xE1", title: "Soberano do Disco Solar", rarity: "purple", type: "infantaria", portrait: "amun-ra", theme: "egypt", aura: "solar", stats: { hp: 4100, attack: 640, defense: 430, speed: 62 }, skill: "Presen\xE7a do Meio-Dia", skillDesc: "Passivo de comandante: amplia o poder ofensivo da forma\xE7\xE3o", skillPower: 4.7 },
  anubis_duat: { name: "An\xFAbis", title: "Guardi\xE3o das Balan\xE7as do Duat", rarity: "purple", type: "infantaria", portrait: "anubis", theme: "egypt", aura: "duat", stats: { hp: 4700, attack: 430, defense: 650, speed: 50 }, skill: "Vig\xEDlia do Duat", skillDesc: "Passivo de comandante: refor\xE7a a resist\xEAncia da linha de frente", skillPower: 4.5 },
  isis_eternal_wings: { name: "\xCDsis", title: "Senhora das Asas Eternas", rarity: "purple", type: "suporte", portrait: "isis", theme: "egypt", aura: "wings", stats: { hp: 4300, attack: 520, defense: 560, speed: 60 }, skill: "Manto de \xCDsis", skillDesc: "Passivo de comandante: fortalece a prote\xE7\xE3o e a sobreviv\xEAncia do ex\xE9rcito", skillPower: 4.6 },
  horus_eternal_eye: { name: "H\xF3rus", title: "Olho da Eternidade", rarity: "purple", type: "arqueiro", portrait: "horus", theme: "egypt", aura: "falcon", stats: { hp: 3900, attack: 700, defense: 420, speed: 70 }, skill: "Olho Celeste", skillDesc: "Passivo de comandante: favorece o ataque preciso e os golpes cr\xEDticos", skillPower: 4.8 },
  sekhmet_crimson_lioness: { name: "Sekhmet", title: "A Leoa Carmesim", rarity: "purple", type: "cavalaria", portrait: "sekhmet", theme: "egypt", aura: "crimson", stats: { hp: 4500, attack: 690, defense: 450, speed: 76 }, skill: "F\xFAria da Leoa", skillDesc: "Passivo de comandante: intensifica o ataque de choque", skillPower: 4.9 },
  ...EXPANSION_HERO_TEMPLATES
});
var HERO_RARITY = Object.freeze({
  white: { label: "Branco \xB7 Comum", fragments: 5, maxLevel: 30, maxStars: 5 },
  blue: { label: "Azul \xB7 Raro", fragments: 15, maxLevel: 50, maxStars: 6 },
  purple: { label: "Roxo \xB7 \xC9pico", fragments: 40, maxLevel: 70, maxStars: 7 },
  gold: { label: "Dourado \xB7 Lend\xE1rio", fragments: 65, maxLevel: 90, maxStars: 8 }
});
var HERO_STAR_COST = Object.freeze({ 2: 10, 3: 20, 4: 40, 5: 80, 6: 150, 7: 300, 8: 600 });
var HERO_SUMMON_RARITY_ODDS = Object.freeze({ white: 55, blue: 30, purple: 13, gold: 2 });
function getHeroSummonOdds() {
  const counts = Object.fromEntries(Object.keys(HERO_SUMMON_RARITY_ODDS).map((key) => [key, 0]));
  for (const hero of Object.values(HERO_TEMPLATES)) {
    if (Object.hasOwn(counts, hero.rarity)) counts[hero.rarity]++;
  }
  return Object.entries(HERO_SUMMON_RARITY_ODDS).map(([rarity, chancePercent]) => ({
    rarity,
    chancePercent,
    heroCount: counts[rarity] || 0,
    perHeroPercent: counts[rarity] ? Number((chancePercent / counts[rarity]).toFixed(4)) : 0
  }));
}
var HERO_COMBAT_PROFILES = Object.freeze({
  soldado_basico: { attack: 0.9, defense: 0.5, health: 0.2, critical: 0 },
  arqueiro_comum: { attack: 1.2, defense: 0.2, health: 0, critical: 0.35 },
  cavaleiro_iniciante: { attack: 0.8, defense: 0.8, health: 0.7, critical: 0 },
  curandeiro_aldeia: { attack: 0.2, defense: 0.7, health: 1, critical: 0 },
  capitao_espada: { attack: 1.6, defense: 1.1, health: 0.5, critical: 0 },
  mestre_arco: { attack: 1.8, defense: 0.2, health: 0, critical: 0.7 },
  cavaleiro_dragao: { attack: 2, defense: 0.7, health: 0.7, critical: 0.15 },
  sacerdotisa_luar: { attack: 0.6, defense: 1.2, health: 1.5, critical: 0 },
  rei_artur: { attack: 2, defense: 1.8, health: 1.3, critical: 0.25 },
  merlin_arquimago: { attack: 2.2, defense: 0.5, health: 0.5, critical: 1 },
  joana_darc: { attack: 1.3, defense: 2.2, health: 1.5, critical: 0 },
  genghis_khan: { attack: 2.4, defense: 0.4, health: 0.3, critical: 0.6 },
  kael_sunwarden: { attack: 2.2, defense: 1.7, health: 1, critical: 0.15 },
  odin_awakened: { attack: 1.8, defense: 1.8, health: 1.2, critical: 0.3 },
  thor_ragnarok: { attack: 2.8, defense: 0.6, health: 0.5, critical: 0.4 },
  freya_vanir: { attack: 1.1, defense: 1.7, health: 1.6, critical: 0.3 },
  loki_chaos: { attack: 2, defense: 0.6, health: 0.3, critical: 1.2 },
  valhalla_king: { attack: 2, defense: 1.8, health: 1.5, critical: 0.4 },
  amun_ra_solar: { attack: 2.6, defense: 1.4, health: 1.1, critical: 0.4 },
  anubis_duat: { attack: 1.4, defense: 2.8, health: 2.3, critical: 0.1 },
  isis_eternal_wings: { attack: 1.4, defense: 2.2, health: 2.4, critical: 0.2 },
  horus_eternal_eye: { attack: 2.8, defense: 1, health: 0.7, critical: 0.7 },
  sekhmet_crimson_lioness: { attack: 2.8, defense: 1.2, health: 1.1, critical: 0.6 }
});
var HERO_COMBAT_BANDS = Object.freeze({
  white: { attack: [0.6, 2.5], defense: [0.6, 2.5] },
  blue: { attack: [3, 6], defense: [3, 6] },
  purple: { attack: [7, 11], defense: [7, 11] },
  gold: { attack: [13, 20], defense: [13, 20] }
});
var HERO_TALENT_ROLES = Object.freeze({
  infantaria: Object.freeze({ name: "Basti\xE3o da Linha", attack: 0, defense: 0.3, health: 0, critical: 0 }),
  arqueiro: Object.freeze({ name: "Precis\xE3o de Clash of Izzy", attack: 0.15, defense: 0, health: 0, critical: 0.15 }),
  cavalaria: Object.freeze({ name: "Vanguarda Montada", attack: 0.3, defense: 0, health: 0, critical: 0 }),
  suporte: Object.freeze({ name: "Juramento Vital", attack: 0, defense: 0.1, health: 0.2, critical: 0 }),
  // Tipo "cerco" das civilizações (Tiamat): cerco ofensivo, como a cavalaria.
  cerco: Object.freeze({ name: "Ar\xEDete do Cerco", attack: 0.3, defense: 0, health: 0, critical: 0 })
});
var SEASONAL_TALENT_ROLES = Object.freeze({ odin_awakened: "infantaria", thor_ragnarok: "infantaria", freya_vanir: "suporte", loki_chaos: "arqueiro", valhalla_king: "cavalaria" });
function getHeroTalent(hero = {}) {
  const key = String(hero?.hero_key || "");
  const template = lookupHeroTemplate(key);
  const role = template?.type || (Object.hasOwn(SEASONAL_TALENT_ROLES, key) ? SEASONAL_TALENT_ROLES[key] : null);
  if (!role || !Object.hasOwn(HERO_TALENT_ROLES, role)) return null;
  const rarity = HERO_RARITY[template?.rarity || normalizedRarity(hero.rarity)] || HERO_RARITY.white;
  const level3 = integerInRange(hero.level, 1, 1, rarity.maxLevel), stars = integerInRange(hero.stars, 1, 1, rarity.maxStars);
  const milestones = [0.25, 0.5, 0.75].map((fraction, i) => ({ level: Math.ceil(rarity.maxLevel * fraction), stars: i + 2 }));
  const rank = milestones.filter((m) => level3 >= m.level && stars >= m.stars).length;
  const def2 = HERO_TALENT_ROLES[role], scale = (key2) => Number((def2[key2] * rank / 3).toFixed(2));
  return { name: def2.name, role, rank, maxRank: 3, nextMilestone: milestones[rank] || null, attackPercent: scale("attack"), defensePercent: scale("defense"), healthPercent: scale("health"), criticalChancePercent: scale("critical") };
}
var EXPANSION_ROLE_PROFILES = Object.freeze({
  infantaria: Object.freeze({ health: 1.35, critical: 0.1, attackWeight: 0.52, defenseWeight: 0.94 }),
  arqueiro: Object.freeze({ health: 0.55, critical: 0.85, attackWeight: 0.96, defenseWeight: 0.48 }),
  cavalaria: Object.freeze({ health: 0.95, critical: 0.45, attackWeight: 0.9, defenseWeight: 0.58 }),
  suporte: Object.freeze({ health: 1.85, critical: 0.1, attackWeight: 0.45, defenseWeight: 0.85 })
});
function getHeroCombatBonuses(hero = {}) {
  const key = String(hero.hero_key || "");
  const expansionRole = Object.hasOwn(EXPANSION_HERO_TEMPLATES, key) ? EXPANSION_ROLE_PROFILES[EXPANSION_HERO_TEMPLATES[key].type] : null;
  const profile = Object.hasOwn(HERO_COMBAT_PROFILES, key) ? HERO_COMBAT_PROFILES[key] : Object.hasOwn(CIVILIZATION_HERO_COMBAT_PROFILES, key) ? CIVILIZATION_HERO_COMBAT_PROFILES[key] : expansionRole || { attack: 1, defense: 1, health: 0.8, critical: 0.2 };
  const zero = { attackPercent: 0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0 };
  if (!lookupHeroTemplate(key) && !Object.hasOwn(HERO_COMBAT_PROFILES, key) && !Object.hasOwn(CIVILIZATION_HERO_COMBAT_PROFILES, key)) return zero;
  const rarityKey = lookupHeroTemplate(key)?.rarity || normalizedRarity(hero.rarity);
  const rarity = HERO_RARITY[rarityKey] || HERO_RARITY.white;
  const level3 = integerInRange(hero.level, 1, 1, rarity.maxLevel);
  const stars = integerInRange(hero.stars, 1, 1, rarity.maxStars);
  const levelProgress = rarity.maxLevel > 1 ? (level3 - 1) / (rarity.maxLevel - 1) : 1;
  const starProgress = rarity.maxStars > 1 ? (stars - 1) / (rarity.maxStars - 1) : 1;
  const progression = levelProgress * 0.62 + starProgress * 0.38;
  const seed = [...key].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 997, 17) / 997;
  const bands = HERO_COMBAT_BANDS[rarityKey] || HERO_COMBAT_BANDS.white;
  const value = (kind, offset) => {
    const [min, max] = bands[kind];
    const legacyVariation = 0.3 + 0.7 * ((seed + offset) % 1);
    const roleWeight = kind === "attack" ? expansionRole?.attackWeight : expansionRole?.defenseWeight;
    const variation = roleWeight === void 0 ? legacyVariation : 0.35 * legacyVariation + 0.65 * roleWeight;
    return Number((min + (max - min) * variation * (0.25 + 0.75 * progression)).toFixed(2));
  };
  const talent = getHeroTalent({ ...hero, level: level3, stars }), round = (n) => Number(n.toFixed(2));
  return {
    attackPercent: round(Math.min(bands.attack[1], value("attack", 0) + (talent?.attackPercent || 0))),
    defensePercent: round(Math.min(bands.defense[1], value("defense", 0.37) + (talent?.defensePercent || 0))),
    healthPercent: round(Math.min(3, Math.max(0, profile.health) * (0.45 + 0.55 * progression) + (talent?.healthPercent || 0))),
    criticalChancePercent: round(Math.min(2, Math.max(0, profile.critical) * (0.45 + 0.55 * progression) + (talent?.criticalChancePercent || 0)))
  };
}
var SEASONAL_PORTRAITS = Object.freeze({
  odin_awakened: "odin",
  thor_ragnarok: "thor",
  freya_vanir: "freya",
  loki_chaos: "loki",
  valhalla_king: "valhalla-king"
});
var integerInRange = (value, fallback, min, max) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(min, Math.min(max, Math.floor(parsed))) : fallback;
};
function parseStats(value) {
  if (value && typeof value === "object" && !Array.isArray(value)) return value;
  if (typeof value !== "string" || !value) return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
function normalizedRarity(value) {
  if (value === "white" || value === "blue" || value === "purple" || value === "gold") return value;
  if (value === "rare") return "blue";
  if (value === "legendary" || value === "mythic" || value === "epic") return "purple";
  return "white";
}
function heroView(row = {}) {
  const heroKey = String(row.hero_key || "");
  const template = lookupHeroTemplate(heroKey);
  const identity = Object.hasOwn(HERO_IDENTITIES, heroKey) ? HERO_IDENTITIES[heroKey] : null;
  const rarityKey = template?.rarity || normalizedRarity(row.rarity);
  const rarity = HERO_RARITY[rarityKey];
  const level3 = integerInRange(row.level, 1, 1, rarity.maxLevel);
  const stars = integerInRange(row.stars, 1, 1, rarity.maxStars);
  const baseLevel = template ? 1 : integerInRange(row.seasonal_base_level, 1, 1, 100);
  const baseStats = template?.stats || parseStats(row.seasonal_stats_json) || parseStats(row.stats_json);
  const progressionMultiplier = 1 + Math.max(0, level3 - baseLevel) * 0.03 + (stars - 1) * 0.15;
  const stats = baseStats ? Object.fromEntries(Object.entries(baseStats).map(([key, value]) => {
    const numeric = Number(value);
    const scaled = numeric * progressionMultiplier;
    return [key, Number.isFinite(scaled) && scaled >= 0 ? Math.min(Number.MAX_SAFE_INTEGER, Math.floor(scaled)) : 0];
  })) : {};
  const seasonalRarity = !template && Object.hasOwn(SEASONAL_PORTRAITS, heroKey) ? row.seasonal_rarity : null;
  const rarityLabel = seasonalRarity === "mythic" ? "M\xEDtico" : seasonalRarity === "legendary" ? "Lend\xE1rio" : rarity.label;
  const name = template?.name || row.seasonal_hero_name || row.hero_name || heroKey || "Her\xF3i do Reino";
  const title = template?.title || row.seasonal_description || row.hero_description || "Campe\xE3o de Clash of Izzy";
  const portrait = template?.portrait || (Object.hasOwn(SEASONAL_PORTRAITS, heroKey) ? SEASONAL_PORTRAITS[heroKey] : "commander");
  const fragments = integerInRange(row.fragments, 0, 0, 1e8);
  return {
    ...row,
    name,
    title,
    type: template?.type || row.hero_type || "campe\xE3o",
    rarity_key: rarityKey,
    rarity_label: rarityLabel,
    max_level: rarity.maxLevel,
    max_stars: rarity.maxStars,
    level: level3,
    stars,
    fragments,
    stats,
    skill: template?.skill || "Talento de Valhalla",
    skill_description: template?.skillDesc || row.seasonal_description || "Poder ancestral do reino.",
    skill_power: Number(template?.skillPower || 1),
    fragments_to_next: template && stars < rarity.maxStars ? HERO_STAR_COST[stars + 1] || null : null,
    can_evolve: Boolean(template && stars < rarity.maxStars && HERO_STAR_COST[stars + 1]),
    portrait_symbol: portrait,
    portrait_alt: name + " \u2014 " + title,
    theme_key: template?.theme || (identity?.faction === "Pante\xE3o das Areias" ? "egypt" : "eldoria"),
    aura_key: identity?.aura || template?.aura || null,
    aura_label: identity?.aura_label || null,
    identity_faction: identity?.faction || null,
    identity_lore: identity?.lore || null,
    identity_motto: identity?.motto || null,
    talent: getHeroTalent({ ...row, hero_key: heroKey, rarity: row.rarity, level: level3, stars }),
    combat_bonuses: getHeroCombatBonuses({ ...row, hero_key: heroKey, rarity: row.rarity, level: level3, stars })
  };
}

// dragon-catalog.js
var DRAGON_CATALOG = Object.freeze([
  {
    "key": "ember_wyrm",
    "name": "Brasa de Arven",
    "rarity": "blue",
    "attack": 1.1,
    "defense": 1.5,
    "element": "Fogo",
    "description": "Drag\xE3o inicial dos guardi\xF5es de Arven",
    "food": 0,
    "wood": 0,
    "stone": 0,
    "gold": 0,
    "castle": 1
  },
  {
    "key": "mist_talon",
    "name": "Garra da N\xE9voa",
    "rarity": "blue",
    "attack": 1.5,
    "defense": 1.1,
    "element": "Ar",
    "description": "Vigiante das montanhas cobertas de n\xE9voa",
    "food": 9e3,
    "wood": 7e3,
    "stone": 5e3,
    "gold": 3e3,
    "castle": 5
  },
  {
    "key": "frost_glimmer",
    "name": "Aurora Glacial",
    "rarity": "blue",
    "attack": 1.3,
    "defense": 1.4,
    "element": "Gelo",
    "description": "Escudo vivo das fronteiras congeladas",
    "food": 1e4,
    "wood": 7e3,
    "stone": 7e3,
    "gold": 3500,
    "castle": 5
  },
  {
    "key": "storm_rune",
    "name": "F\xFAria R\xFAnica",
    "rarity": "purple",
    "attack": 2.9,
    "defense": 2.2,
    "element": "Raio",
    "description": "Protetor das ru\xEDnas do trov\xE3o",
    "food": 22e3,
    "wood": 18e3,
    "stone": 15e3,
    "gold": 8500,
    "castle": 12
  },
  {
    "key": "jade_guardian",
    "name": "Guardi\xE3o Esmeralda",
    "rarity": "purple",
    "attack": 2.2,
    "defense": 3,
    "element": "Terra",
    "description": "Cora\xE7\xE3o da selva ancestral de Clash of Izzy",
    "food": 24e3,
    "wood": 16e3,
    "stone": 18e3,
    "gold": 9e3,
    "castle": 12
  },
  {
    "key": "abyss_wing",
    "name": "Asa do Abismo",
    "rarity": "purple",
    "attack": 2.7,
    "defense": 2.7,
    "element": "Sombra",
    "description": "Guardi\xE3o dos portais escuros",
    "food": 23e3,
    "wood": 2e4,
    "stone": 16e3,
    "gold": 9e3,
    "castle": 12
  },
  {
    "key": "sun_ascendant",
    "name": "Ascendente Solar",
    "rarity": "gold",
    "attack": 5.4,
    "defense": 4.3,
    "element": "Sol",
    "description": "Lenda dourada do pacote Master",
    "master": true
  },
  {
    "key": "astral_aegis",
    "name": "\xC9gide Astral",
    "rarity": "gold",
    "attack": 4.2,
    "defense": 5.5,
    "element": "Estrelas",
    "description": "Lenda dourada do pacote Master",
    "master": true
  },
  {
    "key": "imperial_drake",
    "name": "Drag\xE3o da Coroa",
    "rarity": "gold",
    "attack": 5,
    "defense": 5,
    "element": "Ouro",
    "description": "Lenda dourada do pacote Master",
    "master": true
  }
].map((item) => Object.freeze(item)));
var DRAGON_BY_KEY = Object.freeze(Object.fromEntries(DRAGON_CATALOG.map((dragon) => [dragon.key, dragon])));
var MASTER_DRAGON_KEYS = Object.freeze(DRAGON_CATALOG.filter((x) => x.master).map((x) => x.key));
var DRAGON_BONUS_CAP = 5.5;
var DRAGON_ELEMENTAL_SKILLS = Object.freeze(Object.fromEntries(Object.entries({
  ember_wyrm: { name: "Chama Guardi\xE3", attack: 0.1, defense: 0.2 },
  mist_talon: { name: "Rajada Cortante", attack: 0.3, defense: 0 },
  frost_glimmer: { name: "Escudo Glacial", attack: 0, defense: 0.3 },
  storm_rune: { name: "Fulgor R\xFAnico", attack: 0.3, defense: 0 },
  jade_guardian: { name: "Muralha Esmeralda", attack: 0, defense: 0.3 },
  abyss_wing: { name: "V\xE9u do Abismo", attack: 0.15, defense: 0.15 },
  sun_ascendant: { name: "Coroa Solar", attack: 0.3, defense: 0 },
  astral_aegis: { name: "\xC9gide Estelar", attack: 0, defense: 0.3 },
  imperial_drake: { name: "Juramento Imperial", attack: 0.15, defense: 0.15 }
}).map(([key, value]) => [key, Object.freeze(value)])));
var DRAGON_SKILL_MILESTONES = Object.freeze([20, 50, 80]);
function validProgress(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(1, Math.min(100, Math.floor(n))) : 1;
}
function getDragonElementalSkill(row = {}) {
  const key = String(row?.dragon_key || "");
  if (!Object.hasOwn(DRAGON_ELEMENTAL_SKILLS, key)) return null;
  const skill = DRAGON_ELEMENTAL_SKILLS[key], level3 = validProgress(row.level), bond = validProgress(row.bond);
  const rank = DRAGON_SKILL_MILESTONES.filter((n) => level3 >= n && bond >= n).length;
  const round = (n) => Number(n.toFixed(2));
  return {
    name: skill.name,
    rank,
    maxRank: 3,
    nextMilestone: DRAGON_SKILL_MILESTONES[rank] ?? null,
    attackPercent: round(skill.attack * rank / 3),
    defensePercent: round(skill.defense * rank / 3)
  };
}
function getDragonCombatBonuses(row = {}) {
  const key = String(row?.dragon_key || ""), dragon = Object.hasOwn(DRAGON_BY_KEY, key) ? DRAGON_BY_KEY[key] : null;
  if (!dragon) return { attackPercent: 0, defensePercent: 0 };
  const level3 = validProgress(row.level), bond = validProgress(row.bond);
  const skill = getDragonElementalSkill({ dragon_key: key, level: level3, bond });
  const factor = dragon.rarity === "gold" ? 0.85 + 0.1 * ((level3 - 1) / 99) + 0.05 * ((bond - 1) / 99) : 0.65 + 0.25 * ((level3 - 1) / 99) + 0.1 * ((bond - 1) / 99);
  return {
    attackPercent: Math.min(DRAGON_BONUS_CAP, Number((dragon.attack * factor + (skill?.attackPercent || 0)).toFixed(2))),
    defensePercent: Math.min(DRAGON_BONUS_CAP, Number((dragon.defense * factor + (skill?.defensePercent || 0)).toFixed(2)))
  };
}
function dragonUpgradeCost(level3) {
  if (!Number.isSafeInteger(level3) || level3 < 1 || level3 >= 100) return null;
  return { food: 250 * level3, wood: 150 * level3, stone: 100 * level3, iron: 25 * level3 };
}
function getDragonUpgradePreview(row = {}) {
  const key = row?.dragon_key;
  if (!Object.hasOwn(DRAGON_BY_KEY, key)) return null;
  const level3 = validProgress(row.level), bond = validProgress(row.bond), cost = dragonUpgradeCost(level3);
  if (!cost) return null;
  const next = { dragon_key: key, level: level3 + 1, bond: Math.min(100, bond + 2) };
  return { cost, level: next.level, bond: next.bond, ...getDragonCombatBonuses(next), elementalSkill: getDragonElementalSkill(next) };
}
function getDragonCollectionView(ownedKeys = [], activeKey = "ember_wyrm", level3 = 1, bond = 1, progressRows = []) {
  const owned = new Set(ownedKeys.map(String)), progress = new Map(progressRows.map((row) => [row.dragon_key, row]));
  return DRAGON_CATALOG.map((dragon) => {
    const equipped = owned.has(dragon.key) && dragon.key === activeKey;
    const saved = owned.has(dragon.key) ? progress.get(dragon.key) : null;
    const individualLevel = validProgress(equipped ? level3 : saved?.level);
    const individualBond = validProgress(equipped ? bond : saved?.bond);
    const individual = { dragon_key: dragon.key, level: individualLevel, bond: individualBond };
    return {
      ...dragon,
      owned: owned.has(dragon.key),
      equipped,
      level: individualLevel,
      bond: individualBond,
      elementalSkill: getDragonElementalSkill(individual),
      ...getDragonCombatBonuses(individual),
      nextUpgrade: equipped ? getDragonUpgradePreview(individual) : null
    };
  });
}

// monster-hunt-state.js
async function huntCombatForKingdom(db, kingdomId) {
  const [hero, dragon] = await Promise.all([
    db.prepare("SELECT h.id,hi.hero_key,hi.level,hi.rarity,hi.stars FROM heroes h JOIN hero_inventory hi ON hi.kingdom_id=h.kingdom_id AND hi.hero_key=h.hero_key WHERE h.kingdom_id=? ORDER BY hi.level DESC,hi.stars DESC,hi.hero_key,h.id LIMIT 1").bind(kingdomId).first(),
    db.prepare("SELECT dragon_key,level,bond FROM dragons WHERE kingdom_id=?").bind(kingdomId).first()
  ]);
  return { hero: getHeroCombatBonuses(hero || {}), dragon: getDragonCombatBonuses(dragon || {}) };
}
async function huntProgressView(db, kingdomId, now = Math.floor(Date.now() / 1e3)) {
  if (!Number.isSafeInteger(kingdomId) || kingdomId < 1) return null;
  const row = await db.prepare("SELECT energy,updated_at,cleared_level,revision FROM monster_hunt_progress WHERE kingdom_id=?").bind(kingdomId).first();
  const state2 = huntEnergyAt(row, now), clearedLevel = row?.cleared_level ?? 0;
  const unlockedLevel = nextHuntLevel(clearedLevel);
  if (!state2 || unlockedLevel === null) return null;
  const combat = await huntCombatForKingdom(db, kingdomId);
  return { attackBonusPercent: huntAttackBonusPercent(combat.hero, combat.dragon), energy: state2.energy, maxEnergy: HUNT_ENERGY_MAX, recoverySeconds: HUNT_ENERGY_RECOVERY_SECONDS, nextEnergyAt: state2.energy === HUNT_ENERGY_MAX ? null : state2.updatedAt + HUNT_ENERGY_RECOVERY_SECONDS, clearedLevel, unlockedLevel, energyCosts: Object.fromEntries(Object.entries(HUNT_RULES).map(([level3, rules]) => [level3, rules.energy])), unitDamage: HUNT_UNIT_DAMAGE, chain: HUNT_LEVELS, rewards: Object.fromEntries(Object.entries(HUNT_RULES).map(([level3, rules]) => [level3, { food: rules.rewardFood, wood: rules.rewardWood, energy: rules.energy, materials: huntMaterialDrops(Number(level3)).map(([key, qty]) => ({ itemKey: key, quantity: qty })) }])) };
}

// shared-world-coordinates.js
function canonicalWorldEnabled(env) {
  return env?.ENVIRONMENT === "beta" || env?.ENVIRONMENT === "preview" && env.PREVIEW_CANONICAL_WORLD_ENABLED === "true" || env?.ENVIRONMENT === "production" && env.PRODUCTION_CANONICAL_WORLD_ENABLED === "true" && env.PRODUCTION_WORLD_COORDINATES_VERIFIED === "true";
}

// world-monsters.js
var monsterHuntAccountingEnabled = (env) => env?.ENVIRONMENT === "beta" || env?.ENVIRONMENT === "production" && env.PRODUCTION_MONSTER_HUNT_ACCOUNTING_ENABLED === "true";
var worldMonstersEnabled = (env) => env?.GAME_4X_SYSTEMS_ENABLED === "true" && (env?.ENVIRONMENT === "beta" || env?.ENVIRONMENT === "production" && monsterHuntAccountingEnabled(env) && env.PRODUCTION_MONSTER_HUNTS_ENABLED === "true" && canonicalWorldEnabled(env));
async function respawnDueMonsters(env, region, now = Math.floor(Date.now() / 1e3)) {
  if (!worldMonstersEnabled(env) || !Number.isSafeInteger(region) || region < 1 || region > 3 || !Number.isSafeInteger(now) || now < 1) return 0;
  const result = await env.DB.prepare("UPDATE world_monsters SET hp=max_hp,respawn_at=0,generation=generation+1 WHERE map_region=? AND hp=0 AND respawn_at>0 AND respawn_at<=?").bind(region, now).run();
  return Number(result.meta?.changes) || 0;
}
async function worldMonsterPreview(env, playerId) {
  if (!worldMonstersEnabled(env)) return { enabled: false, combatEnabled: false, monsters: [] };
  const kingdom = await env.DB.prepare("SELECT k.id,k.map_region FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?").bind(playerId).first();
  if (!kingdom) return null;
  const region = Number(kingdom.map_region) || 1;
  if (!Number.isSafeInteger(region) || region < 1 || region > 3) return null;
  await respawnDueMonsters(env, region);
  const [result, progress] = await Promise.all([
    env.DB.prepare("SELECT id,monster_key,name,level,x,z,max_hp,hp,respawn_at,generation FROM world_monsters WHERE map_region=? ORDER BY level,id LIMIT 50").bind(region).all(),
    huntProgressView(env.DB, kingdom.id)
  ]);
  return { enabled: true, combatEnabled: true, region, monsters: result.results || [], progress };
}

// world-map-sector.js
var CASTLES_PER_PAGE = 40;
var HALF_WIDTH = 24;
var HALF_HEIGHT = 20;
function parseWorldSector(params) {
  function integer(name, min, max, fallback) {
    const [value, duplicate] = params.getAll(name);
    if (duplicate !== void 0) return null;
    if (value === void 0) return fallback;
    if (!/^-?\d{1,16}$/.test(value)) return null;
    const number = Number(value);
    return Number.isSafeInteger(number) && number >= min && number <= max ? number : null;
  }
  const x = integer("x", -1e6, 1e6, null);
  const z = integer("z", -1e6, 1e6, null);
  const after = integer("after", 0, Number.MAX_SAFE_INTEGER, 0);
  if (x === null || z === null || after === null) return null;
  return { x, z, after };
}
async function readWorldSector(db, kingdom, { x, z, after }) {
  const bounds = { minX: x - HALF_WIDTH, maxX: x + HALF_WIDTH, minZ: z - HALF_HEIGHT, maxZ: z + HALF_HEIGHT };
  const region = kingdom.map_region;
  const range = [bounds.minX, bounds.maxX, bounds.minZ, bounds.maxZ];
  const [castles, landmarks] = await db.batch([
    db.prepare(
      "SELECT t.id,t.name,t.x,t.z,t.terrain,t.territory_kind,t.owner_kingdom_id,t.level, k.id AS kingdom_id,k.kingdom_name,k.castle_level,k.power,k.equipped_skin_id AS castle_skin_id, COALESCE(n.nickname,p.name) AS commander_name, COALESCE(a.tag,'') AS alliance_tag FROM world_territories t JOIN kingdoms k ON k.id=t.owner_kingdom_id AND k.map_region=t.map_region JOIN players p ON p.id=k.player_id LEFT JOIN player_nicknames n ON n.player_id=p.id LEFT JOIN alliance_members am ON am.kingdom_id=k.id LEFT JOIN alliances a ON a.id=am.alliance_id WHERE t.map_region=? AND t.territory_kind='castle' AND t.id>? AND k.id<>? AND t.x BETWEEN ? AND ? AND t.z BETWEEN ? AND ? ORDER BY t.id LIMIT ?"
    ).bind(region, after, kingdom.id, ...range, CASTLES_PER_PAGE + 1),
    db.prepare(
      "SELECT t.id,t.name,t.x,t.z,t.terrain,t.resource_type,t.resource_rate,t.owner_kingdom_id,t.level,t.alliance_id, t.shield_until,COALESCE(a.tag,'') AS controlling_alliance_tag, CASE WHEN t.territory_key LIKE 'royal_throne_%' THEN 'throne' ELSE t.territory_kind END AS territory_kind FROM world_territories t LEFT JOIN alliances a ON a.id=t.alliance_id WHERE t.map_region=? AND t.territory_kind='resource' AND t.x BETWEEN ? AND ? AND t.z BETWEEN ? AND ? ORDER BY t.id"
    ).bind(region, ...range)
  ]);
  const page = castles.results.slice(0, CASTLES_PER_PAGE);
  return {
    region,
    x,
    z,
    bounds,
    territories: [...landmarks.results, ...page],
    nextCursor: castles.results.length > CASTLES_PER_PAGE ? page.at(-1).id : null
  };
}

// resource-expedition-accounting.js
function expeditionAccountingEnabled(env) {
  return env?.ENVIRONMENT === "beta" && env.BETA_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED === "true" || env?.ENVIRONMENT === "preview" && env.PREVIEW_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED === "true" || env?.ENVIRONMENT === "production" && env.PRODUCTION_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED === "true";
}
var ACTIVE = "('outbound','gathering','returning')";
function column(name) {
  if (!["kingdoms.id", "army_units.kingdom_id", "?"].includes(name)) throw new RangeError("Invalid expedition accounting correlation");
  return name;
}
function expeditionSlotSuffix(env, kingdomColumn) {
  if (!expeditionAccountingEnabled(env)) return "";
  return "+(SELECT COUNT(*) FROM resource_expeditions e WHERE e.kingdom_id=" + column(kingdomColumn) + " AND e.phase IN " + ACTIVE + ")";
}
function expeditionTroopSuffix(env, kingdomColumn) {
  if (!expeditionAccountingEnabled(env)) return "";
  return "+(SELECT COALESCE(SUM(CAST(j.value AS INTEGER)),0) FROM resource_expeditions e,json_each(e.units_json) j WHERE e.kingdom_id=" + column(kingdomColumn) + " AND e.phase IN " + ACTIVE + ")";
}
function withExpeditionSlotGuard(sql, env, kingdomColumn) {
  if (!expeditionAccountingEnabled(env)) return sql;
  const predicate = "(SELECT COUNT(*) FROM marches WHERE kingdom_id=? AND status='marching')<?";
  if (sql.split(predicate).length !== 2) throw new Error("Missing or ambiguous legacy march slot guard");
  return sql.replace(predicate, "(" + predicate.slice(0, -2) + expeditionSlotSuffix(env, kingdomColumn) + ")<?");
}
function expeditionHarvestEnabled(env) {
  return env?.ENVIRONMENT === "beta" && env.BETA_GATHERING_5M_ENABLED === "true" || env?.ENVIRONMENT === "preview" && expeditionAccountingEnabled(env) && env.PREVIEW_GATHERING_5M_ENABLED === "true" || env?.ENVIRONMENT === "production" && expeditionAccountingEnabled(env) && env.PRODUCTION_GATHERING_5M_ENABLED === "true";
}
function expeditionDispatchEnabled(env) {
  if (!expeditionAccountingEnabled(env) || env.GAME_4X_SYSTEMS_ENABLED !== "true" || !expeditionHarvestEnabled(env)) return false;
  return env.ENVIRONMENT === "beta" && env.BETA_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED === "true" || env.ENVIRONMENT === "preview" && env.PREVIEW_CANONICAL_WORLD_ENABLED === "true" && env.PREVIEW_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED === "true" || env.ENVIRONMENT === "production" && canonicalWorldEnabled(env) && expeditionOverflowSettlementEnabled(env) && env.PRODUCTION_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED === "true";
}
function expeditionOverflowAccessEnabled(env) {
  if (!expeditionAccountingEnabled(env)) return false;
  return env.ENVIRONMENT === "beta" && env.BETA_EXPEDITION_OVERFLOW_ACCESS_ENABLED === "true" || env.ENVIRONMENT === "preview" && env.PREVIEW_EXPEDITION_OVERFLOW_ACCESS_ENABLED === "true" || env.ENVIRONMENT === "production" && env.PRODUCTION_EXPEDITION_OVERFLOW_ACCESS_ENABLED === "true";
}
function expeditionOverflowSettlementEnabled(env) {
  if (!expeditionOverflowAccessEnabled(env)) return false;
  return env.ENVIRONMENT === "beta" && env.BETA_EXPEDITION_OVERFLOW_SETTLEMENT_ENABLED === "true" || env.ENVIRONMENT === "preview" && env.PREVIEW_EXPEDITION_OVERFLOW_SETTLEMENT_ENABLED === "true" || env.ENVIRONMENT === "production" && env.PRODUCTION_EXPEDITION_OVERFLOW_SETTLEMENT_ENABLED === "true";
}
function legacyGatherAdmissionBlocked(env) {
  return env?.ENVIRONMENT === "production" && expeditionAccountingEnabled(env);
}

// monster-hunt-marches.js
var eligibilityErrors = {
  HUNT_LEVEL_LOCKED: "Derrote uma criatura do n\xEDvel anterior para liberar este alvo.",
  INSUFFICIENT_ENERGY: "Energia de ca\xE7a insuficiente."
};
async function dispatchMonsterHunt(env, { kingdomId, region, playerId, monsterId, generation, requestId, unitsJson, unitCount, maxSlots, damage, startedAt, arrivesAt }) {
  const db = env.DB;
  const key = `${kingdomId}:${requestId.toLowerCase()}`;
  const existing = async () => {
    const row = await db.prepare(`SELECT h.monster_id,h.generation,m.units_json FROM monster_hunt_marches h
      JOIN marches m ON m.id=h.march_id WHERE h.dispatch_key=?`).bind(key).first();
    if (!row) return null;
    return row.monster_id === monsterId && row.generation === generation && row.units_json === unitsJson ? { ok: true } : { status: 409, error: "Esta identifica\xE7\xE3o j\xE1 foi usada para outra expedi\xE7\xE3o." };
  };
  const replay = await existing();
  if (replay) return replay;
  const now = Math.floor(Date.parse(startedAt) / 1e3);
  await respawnDueMonsters(env, region, now);
  const [targets, progress] = await db.batch([
    db.prepare("SELECT * FROM world_monsters WHERE id=? AND map_region=?").bind(monsterId, region),
    db.prepare("SELECT energy,updated_at,revision,cleared_level FROM monster_hunt_progress WHERE kingdom_id=?").bind(kingdomId)
  ]);
  const target = targets.results[0];
  const prior = progress.results[0];
  if (!target) return { status: 404, error: "Criatura n\xE3o encontrada neste mundo." };
  if (target.generation !== generation) return { status: 409, error: "A criatura reapareceu. Selecione-a novamente." };
  const hunt = evaluateMonsterHunt({ monster: target, kingdomRegion: region, clearedLevel: prior?.cleared_level, energyRow: prior, now });
  if (!hunt.ok) return { status: 409, error: eligibilityErrors[hunt.code] || "Criatura indispon\xEDvel para ca\xE7a." };
  const result = await db.batch([
    db.prepare(withExpeditionSlotGuard(`UPDATE army_units SET quantity=quantity-CAST((SELECT value FROM json_each(?) WHERE key=unit_type||'@'||tier) AS INTEGER)
      WHERE kingdom_id=? AND unit_type||'@'||tier IN (SELECT key FROM json_each(?))
      AND (SELECT COUNT(*) FROM json_each(?) requested JOIN army_units available
        ON available.kingdom_id=? AND available.unit_type||'@'||available.tier=requested.key
        WHERE available.quantity>=CAST(requested.value AS INTEGER))=?
      AND (SELECT COUNT(*) FROM marches WHERE kingdom_id=? AND status='marching')<?
      AND COALESCE((SELECT revision FROM monster_hunt_progress WHERE kingdom_id=?),-1)=?
      AND EXISTS(SELECT 1 FROM world_monsters w JOIN kingdoms k ON k.id=?
        WHERE w.id=? AND w.map_region=k.map_region AND w.generation=? AND w.hp>0 AND w.respawn_at=0)
      AND NOT EXISTS(SELECT 1 FROM monster_hunt_marches WHERE dispatch_key=?)
      AND NOT EXISTS(SELECT 1 FROM monster_hunt_marches h JOIN marches m ON m.id=h.march_id
        WHERE m.kingdom_id=? AND m.status='marching' AND h.monster_id=? AND h.generation=?)`, env, "army_units.kingdom_id")).bind(
      unitsJson,
      kingdomId,
      unitsJson,
      unitsJson,
      kingdomId,
      unitCount,
      kingdomId,
      maxSlots,
      kingdomId,
      prior?.revision ?? -1,
      kingdomId,
      monsterId,
      generation,
      key,
      kingdomId,
      monsterId,
      generation
    ),
    db.prepare(`INSERT INTO marches(kingdom_id,march_type,units_json,status,started_at,arrives_at)
      SELECT ?,'attack',?,'marching',?,? WHERE changes()=?`).bind(kingdomId, unitsJson, startedAt, arrivesAt, unitCount),
    db.prepare(`INSERT INTO monster_hunt_marches(march_id,dispatch_key,monster_id,generation,level,damage,energy_cost)
      SELECT last_insert_rowid(),?,?,?,?,?,? WHERE changes()=1`).bind(key, monsterId, generation, hunt.level, damage, hunt.energyCost),
    db.prepare(`INSERT INTO monster_hunt_progress(kingdom_id,energy,updated_at,revision)
      SELECT ?,?,?,1 WHERE changes()=1 ON CONFLICT(kingdom_id) DO UPDATE SET
        energy=excluded.energy,updated_at=excluded.updated_at,revision=monster_hunt_progress.revision+1`).bind(kingdomId, hunt.energyAfter, hunt.energyUpdatedAt),
    db.prepare(`INSERT INTO action_logs(kingdom_id,player_id,action_type,details_json)
      SELECT ?,?,'march_started',json_object('marchType','hunt','monsterId',?,'generation',?) WHERE changes()=1`).bind(kingdomId, playerId, monsterId, generation)
  ]);
  if (result[2]?.meta?.changes) return { ok: true };
  return await existing() || { status: 409, error: "A ca\xE7a n\xE3o p\xF4de partir. Verifique as tropas, filas, energia e disponibilidade da criatura." };
}
function monsterHuntSettlement(db, march, { kingdomId, token, resolvedAt, guard }) {
  const { id, monster_id: monsterId, hunt_level: level3 } = march;
  const { rewardFood, rewardWood, respawnSeconds } = HUNT_RULES[level3];
  const claimed = [id, kingdomId, token];
  const outcome = "(SELECT outcome FROM monster_hunt_marches WHERE march_id=?)";
  const won = `${outcome}='victory' AND ${guard}`;
  return [
    // Classifica usando o PV da geração atual dentro da mesma transação que aplica o dano.
    db.prepare(`UPDATE monster_hunt_marches SET (outcome,damage_dealt)=(SELECT
      CASE WHEN w.id IS NULL THEN 'unavailable' WHEN w.hp<=damage THEN 'victory' ELSE 'wounded' END,
      COALESCE(MIN(w.hp,damage),0) FROM kingdoms k LEFT JOIN world_monsters w
      ON w.id=monster_id AND w.generation=monster_hunt_marches.generation AND w.map_region=k.map_region
      AND w.hp>0 AND w.respawn_at=0 WHERE k.id=?) WHERE march_id=? AND ${guard}`).bind(kingdomId, id, ...claimed),
    db.prepare(`UPDATE world_monsters SET hp=hp-(SELECT damage_dealt FROM monster_hunt_marches WHERE march_id=?),
      respawn_at=CASE WHEN ${outcome}='victory' THEN ? ELSE 0 END
      WHERE id=? AND ${outcome} IN ('victory','wounded') AND ${guard}`).bind(id, id, Math.floor(Date.parse(resolvedAt) / 1e3) + respawnSeconds, monsterId, id, ...claimed),
    db.prepare(`UPDATE monster_hunt_progress SET cleared_level=MAX(cleared_level,?),revision=revision+1
      WHERE kingdom_id=? AND ${won}`).bind(level3, kingdomId, id, ...claimed),
    db.prepare(`UPDATE monster_hunt_progress SET energy=MIN(?,energy+(SELECT energy_cost FROM monster_hunt_marches WHERE march_id=?)),
      revision=revision+1 WHERE kingdom_id=? AND ${outcome}='unavailable' AND ${guard}`).bind(HUNT_ENERGY_MAX, id, kingdomId, id, ...claimed),
    // Saque de caça: vai para a mochila como item + carta no correio; nada é
    // creditado direto em kingdoms aqui. O crédito acontece no resgate da
    // carta (mail_claim 'hunt_loot'), com os mesmos valores de HUNT_RULES.
    // O NOT EXISTS torna a entrega idempotente mesmo se a resolução rodar
    // duas vezes: depois da primeira entrega a carta existe e os itens não
    // são creditados de novo.
    // INSERT simples (sem OR IGNORE) de propósito: se a migração 0055 ainda
    // não foi aplicada, o CHECK de reward_key recusa 'hunt_loot' e o lote
    // inteiro falha — nada é meio-creditado. Aplicar a 0055 ANTES do deploy.
    db.prepare(`INSERT INTO inventory_items(kingdom_id,item_key,quantity) SELECT ?,?,? WHERE ${won} AND NOT EXISTS(SELECT 1 FROM kingdom_mailbox WHERE kingdom_id=? AND source_key=?) ON CONFLICT(kingdom_id,item_key) DO UPDATE SET quantity=quantity+excluded.quantity`)
      .bind(kingdomId, "hunt_spoils_food", rewardFood, id, ...claimed, kingdomId, "hunt:"+id),
    db.prepare(`INSERT INTO inventory_items(kingdom_id,item_key,quantity) SELECT ?,?,? WHERE ${won} AND NOT EXISTS(SELECT 1 FROM kingdom_mailbox WHERE kingdom_id=? AND source_key=?) ON CONFLICT(kingdom_id,item_key) DO UPDATE SET quantity=quantity+excluded.quantity`)
      .bind(kingdomId, "hunt_spoils_wood", rewardWood, id, ...claimed, kingdomId, "hunt:"+id),
    ...huntMaterialDrops(level3).map(([matKey, matQty]) => db.prepare(`INSERT INTO inventory_items(kingdom_id,item_key,quantity) SELECT ?,?,? WHERE ${won} AND NOT EXISTS(SELECT 1 FROM kingdom_mailbox WHERE kingdom_id=? AND source_key=?) ON CONFLICT(kingdom_id,item_key) DO UPDATE SET quantity=quantity+excluded.quantity`).bind(kingdomId, matKey, matQty, id, ...claimed, kingdomId, "hunt:"+id)),
    db.prepare(`INSERT INTO kingdom_mailbox(kingdom_id,source_key,title,body,reward_key) SELECT ?,?,?,?,'hunt_loot' WHERE ${won}`)
      .bind(kingdomId, "hunt:"+id, "Saque de caça — criatura Nv. "+level3, "Sua tropa venceu a criatura Nv. "+level3+" e trouxe "+rewardFood+" de comida e "+rewardWood+" de madeira. O saque está na mochila — resgate esta carta para creditar os recursos no reino.", id, ...claimed),
  ];
}

// Saque de caça como item de mochila: valores idênticos aos do crédito direto
// antigo (HUNT_RULES), derivados só do nível da marcha — nunca do cliente.
function huntLootForLevel(level){
  const loot=HUNT_RULES[level];
  return loot?{rewardFood:loot.rewardFood,rewardWood:loot.rewardWood}:null;
}
const HUNT_LOOT_FOOD_ITEM="hunt_spoils_food";
const HUNT_LOOT_WOOD_ITEM="hunt_spoils_wood";
const HUNT_LOOT_REWARD_KEY="hunt_loot";

// Resgate da carta de saque: marca a carta, debita os itens da mochila,
// credita os recursos no reino e registra o extrato — tudo no mesmo lote
// (uma transação D1). Cada passo só roda se o anterior afetou 1 linha
// (changes()=1). O primeiro passo ainda exige os itens na mochila: se eles
// não estiverem lá, a carta NÃO é marcada e o resgate pode ser tentado de
// novo depois — nada é creditado pela metade e nada se perde.
function monsterHuntLootClaim(db, {kingdomId, mailId, rewardFood, rewardWood}){
  return [
    db.prepare("UPDATE kingdom_mailbox SET claimed_at=CURRENT_TIMESTAMP,read_at=COALESCE(read_at,CURRENT_TIMESTAMP) WHERE id=? AND kingdom_id=? AND reward_key='hunt_loot' AND claimed_at IS NULL AND EXISTS(SELECT 1 FROM inventory_items WHERE kingdom_id=? AND item_key='hunt_spoils_food' AND quantity>=?) AND EXISTS(SELECT 1 FROM inventory_items WHERE kingdom_id=? AND item_key='hunt_spoils_wood' AND quantity>=?)").bind(mailId,kingdomId,kingdomId,rewardFood,kingdomId,rewardWood),
    db.prepare("UPDATE inventory_items SET quantity=quantity-? WHERE kingdom_id=? AND item_key='hunt_spoils_food' AND quantity>=? AND changes()=1").bind(rewardFood,kingdomId,rewardFood),
    db.prepare("UPDATE inventory_items SET quantity=quantity-? WHERE kingdom_id=? AND item_key='hunt_spoils_wood' AND quantity>=? AND changes()=1").bind(rewardWood,kingdomId,rewardWood),
    db.prepare("UPDATE kingdoms SET food=food+?,wood=wood+? WHERE id=? AND changes()=1").bind(rewardFood,rewardWood,kingdomId),
    db.prepare("INSERT INTO resource_ledger(kingdom_id,resource,amount,reason) SELECT ?, 'food', ?, 'saque de caça resgatado' WHERE changes()=1 UNION ALL SELECT ?, 'wood', ?, 'saque de caça resgatado' WHERE changes()=1").bind(kingdomId,rewardFood,kingdomId,rewardWood),
  ];
}

// commander-profile.js
var COMMANDER_GEAR_SLOTS = Object.freeze([
  { id: "weapon", label: "Arma" },
  { id: "helmet", label: "Elmo" },
  { id: "armor", label: "Armadura" },
  { id: "leggings", label: "Cal\xE7as", locked: true },
  { id: "boots", label: "Botas" },
  { id: "accessory", label: "Anel ou acess\xF3rio" },
  { id: "amulet", label: "Amuleto separado", locked: true },
  { id: "insignia", label: "Ins\xEDgnia", locked: true }
]);
function commanderProfile({ progression, power, gear, gearBonuses, energyRow, now }) {
  const equipped = new Map(gear.map((item) => [item.slot, item]));
  const energy = energyRow === void 0 ? null : huntEnergyAt(energyRow, now);
  return {
    level: progression?.level ?? null,
    phase: progression?.phase ?? null,
    experience: progression ? {
      current: progression.xp - progression.xpAtLevel,
      required: progression.xpAtNextLevel === null ? null : progression.xpAtNextLevel - progression.xpAtLevel
    } : null,
    stamina: energy ? {
      current: energy.energy,
      max: HUNT_ENERGY_MAX,
      nextRecoveryAt: energy.energy < HUNT_ENERGY_MAX ? energy.updatedAt + HUNT_ENERGY_RECOVERY_SECONDS : null
    } : null,
    power,
    gearBonuses: gearBonuses ? {
      attack: gearBonuses.attackPercent,
      defense: gearBonuses.defensePercent,
      health: gearBonuses.healthPercent,
      march: gearBonuses.marchSpeedPercent,
      production: gearBonuses.resourcePercent
    } : null,
    equippedSlots: COMMANDER_GEAR_SLOTS.map((slot) => {
      const item = equipped.get(slot.id);
      return {
        id: slot.id,
        label: slot.label,
        locked: slot.locked === true,
        item: item ? { id: item.id, name: item.name, level: item.level } : null
      };
    })
  };
}

// territory-attack-settlement.js
function guardTerritoryAttackSettlement(db, { resolvedAt, resolutionToken, marchId, kingdomId, now, target }) {
  return db.prepare("UPDATE marches SET status='completed',resolved_at=?,resolution_token=? WHERE id=? AND kingdom_id=? AND status='marching' AND arrives_at<=? AND EXISTS(SELECT 1 FROM world_territories t JOIN kingdoms k ON k.id=? WHERE t.id=? AND t.owner_kingdom_id IS NULL AND t.territory_key=? AND t.level IS ? AND t.territory_kind IS ? AND t.territory_kind NOT IN ('castle','throne') AND substr(t.territory_key,1,13)<>'royal_throne_' AND t.map_region IS ? AND t.map_region=COALESCE(NULLIF(k.map_region,0),1))").bind(resolvedAt, resolutionToken, marchId, kingdomId, now, kingdomId, target.id, target.territory_key, target.level, target.territory_kind, target.map_region);
}

// scripts/eldoria-realtime-routing.js
var ELDORIA_ROOM_SHARDS = 8;
var PLAYER_ID = /^izzy_[a-f0-9]{32}$/;
function shardForPlayerId(playerId) {
  if (typeof playerId !== "string" || !PLAYER_ID.test(playerId)) {
    throw new Error("Identidade do jogador inv\xE1lida para realtime.");
  }
  return parseInt(playerId.slice(-8), 16) % ELDORIA_ROOM_SHARDS;
}
function roomNameForShard(shard) {
  if (shard === null) return "eldoria";
  if (!Number.isSafeInteger(shard) || shard < 0 || shard >= ELDORIA_ROOM_SHARDS) {
    throw new Error("Sala realtime fora do limite.");
  }
  return "eldoria-shard-" + shard;
}
function parseRealtimeShard(raw) {
  if (raw === null) return null;
  if (typeof raw !== "string" || !/^[0-7]$/.test(raw)) {
    throw new Error("N\xFAmero de sala realtime inv\xE1lido.");
  }
  return Number(raw);
}
function worldInvalidationEnabled(env) {
  return env?.ENVIRONMENT === "beta" || env?.ENVIRONMENT === "preview" && env.PREVIEW_WORLD_REALTIME_INVALIDATION_ENABLED === "true" || env?.ENVIRONMENT === "production" && env.WORLD_REALTIME_INVALIDATION_ENABLED === "true";
}

// eldoria-room.js
var MAX_CONNECTIONS = 200;
var REALTIME_TICKET_TTL_MS = 3e4;
var PLAYER_ID_PATTERN = /^izzy_[a-f0-9]{32}$/;
var TICKET_PATTERN = /^[a-f0-9-]{72}$/i;
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
var EldoriaRoom = class {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    if (typeof ctx.setWebSocketAutoResponse === "function" && typeof globalThis.WebSocketRequestResponsePair === "function") {
      ctx.setWebSocketAutoResponse(new globalThis.WebSocketRequestResponsePair('{"type":"ping"}', '{"type":"pong"}'));
    }
  }
  async issueTicket(request) {
    if (request.method !== "POST") return new Response("Method Not Allowed", { status: 405 });
    const playerId = String(request.headers.get("X-COI-Player-Id") || "");
    if (!PLAYER_ID_PATTERN.test(playerId)) return new Response("Unauthorized", { status: 401 });
    const ticket = crypto.randomUUID() + crypto.randomUUID();
    const expiresAt = Date.now() + REALTIME_TICKET_TTL_MS;
    await this.ctx.storage.put("realtime-ticket:" + ticket, { playerId, expiresAt });
    const currentAlarm = await this.ctx.storage.getAlarm();
    if (currentAlarm === null || currentAlarm > expiresAt) {
      await this.ctx.storage.setAlarm(expiresAt);
    }
    return json({ ticket, expiresAt }, 201);
  }
  async consumeTicket(ticket) {
    if (!TICKET_PATTERN.test(ticket)) return null;
    const key = "realtime-ticket:" + ticket;
    return await this.ctx.storage.transaction(async (txn) => {
      const stored = await txn.get(key);
      if (!stored) return null;
      await txn.delete(key);
      if (!Number.isFinite(Number(stored.expiresAt)) || Number(stored.expiresAt) <= Date.now()) return null;
      if (!PLAYER_ID_PATTERN.test(String(stored.playerId || ""))) return null;
      return stored;
    });
  }
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/ticket") return this.issueTicket(request);
    if (url.hostname === "eldoria.internal" && url.pathname === "/world-changed" && request.method === "POST" && worldInvalidationEnabled(this.env)) {
      const message = JSON.stringify({ type: "world_changed" });
      for (const socket of this.ctx.getWebSockets()) {
        try {
          socket.send(message);
        } catch {
        }
      }
      return new Response(null, { status: 204 });
    }
    if (request.method !== "GET") return new Response("Method Not Allowed", { status: 405 });
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("WebSocket upgrade required", { status: 426 });
    }
    const offeredProtocols = String(request.headers.get("Sec-WebSocket-Protocol") || "").split(",").map((value) => value.trim()).filter(Boolean);
    if (!offeredProtocols.includes("coi-eldoria")) {
      return new Response("Realtime subprotocol required", { status: 400 });
    }
    const sockets = this.ctx.getWebSockets();
    if (sockets.length >= MAX_CONNECTIONS) {
      return new Response("Clash of Izzy realtime capacity reached", { status: 503 });
    }
    const ticket = String(request.headers.get("X-COI-Realtime-Ticket") || "");
    const ticketData = await this.consumeTicket(ticket);
    if (!ticketData) return new Response("Unauthorized", { status: 401 });
    if (this.ctx.getWebSockets().length >= MAX_CONNECTIONS) {
      return new Response("Clash of Izzy realtime capacity reached", { status: 503 });
    }
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ playerId: ticketData.playerId });
    server.send(JSON.stringify({ type: "connected", room: "eldoria" }));
    this.broadcastPresence();
    return new Response(null, {
      status: 101,
      webSocket: client,
      headers: { "Sec-WebSocket-Protocol": "coi-eldoria" }
    });
  }
  async alarm() {
    const now = Date.now();
    const tickets = await this.ctx.storage.list({ prefix: "realtime-ticket:" });
    let nextExpiry = null;
    for (const [key, value] of tickets) {
      const expiresAt = Number(value?.expiresAt || 0);
      if (!expiresAt || expiresAt <= now) {
        await this.ctx.storage.delete(key);
      } else {
        nextExpiry = nextExpiry === null ? expiresAt : Math.min(nextExpiry, expiresAt);
      }
    }
    if (nextExpiry !== null) await this.ctx.storage.setAlarm(nextExpiry);
  }
  async webSocketMessage(socket, message) {
    if (typeof message !== "string" || message.length > 1024) {
      try {
        socket.close(1009, "Message too large or invalid");
      } catch {
      }
      return;
    }
    let packet;
    try {
      packet = JSON.parse(message);
    } catch {
      socket.send(JSON.stringify({ type: "error", code: "invalid_json" }));
      return;
    }
    if (packet?.type === "ping") {
      socket.send(JSON.stringify({ type: "pong", at: Date.now() }));
      return;
    }
    socket.send(JSON.stringify({ type: "error", code: "unsupported_message" }));
  }
  async webSocketClose(socket, code, reason) {
    const validCode = Number.isInteger(code) && code >= 1e3 && code < 5e3 && ![1004, 1005, 1006, 1015].includes(code);
    try {
      if (validCode) socket.close(code, String(reason || ""));
      else socket.close();
    } catch {
      try {
        socket.close();
      } catch {
      }
    }
    this.broadcastPresence();
  }
  async webSocketError(socket) {
    try {
      socket.close(1011, "Realtime connection error");
    } catch {
    }
    this.broadcastPresence();
  }
  broadcastPresence() {
    const sockets = this.ctx.getWebSockets();
    const message = JSON.stringify({ type: "presence", online: sockets.length, room: "eldoria" });
    for (const socket of sockets) {
      try {
        socket.send(message);
      } catch {
      }
    }
  }
};

// scripts/eldoria-world-notify.js
async function notifyWorldChanged(env) {
  if (!worldInvalidationEnabled(env) || !env.ELDORIA_ROOM) return;
  const namespace = env.ELDORIA_ROOM;
  const shards = [null, ...Array.from({ length: ELDORIA_ROOM_SHARDS }, (_, i) => i)];
  await Promise.allSettled(shards.map(async (shard) => {
    const stub = namespace.get(namespace.idFromName(roomNameForShard(shard)));
    await stub.fetch(new Request("https://eldoria.internal/world-changed", { method: "POST", signal: AbortSignal.timeout(2e3) }));
  }));
}
async function notifyCommittedRallyMutation(env, method, response) {
  if (method === "POST" && response.ok) await notifyWorldChanged(env);
  return response;
}

// hospital-policy.js
var hospitalEnabled = (env) => env.GAME_4X_SYSTEMS_ENABLED === "true";
var HOSPITAL_PER_LEVEL = 100;
var HOSPITAL_HEAL_MAX = 100;
function recoverableLosses(sent, survived) {
  if (!Number.isSafeInteger(sent) || !Number.isSafeInteger(survived) || sent < 0 || survived < 0 || survived > sent) return 0;
  return Math.floor((sent - survived) / 2);
}
function hospitalHealCost(quantity, trainingFood) {
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > HOSPITAL_HEAL_MAX || !Number.isSafeInteger(trainingFood) || trainingFood < 1) return null;
  return quantity * Math.ceil(trainingFood / 2);
}
function hospitalAdmission(db, kingdomId, unit, quantity, guard, guardArgs, tier = 1) {
  return db.prepare("INSERT INTO army_units(kingdom_id,unit_type,tier,quantity,wounded) SELECT ?,?,?,0,MIN(?,MAX(0,COALESCE((SELECT level*(?+2*MIN(10,MAX(0,COALESCE((SELECT level FROM research WHERE kingdom_id=kingdom_buildings.kingdom_id AND research_key='military_medicine'),0)))) FROM kingdom_buildings WHERE kingdom_id=? AND building_type='hospital'),0)-(SELECT COALESCE(SUM(wounded),0) FROM army_units WHERE kingdom_id=?))) WHERE " + guard + " ON CONFLICT(kingdom_id,unit_type,tier) DO UPDATE SET wounded=wounded+excluded.wounded").bind(kingdomId, unit, Math.max(1, Math.min(19, Math.floor(Number(tier) || 1))), quantity, HOSPITAL_PER_LEVEL, kingdomId, kingdomId, ...guardArgs);
}

// castle-science.js
var scienceEnabled = (env) => env.ENVIRONMENT === "beta" && env.GAME_4X_SYSTEMS_ENABLED === "true";
var def = (name, category, effect, perLevel, academy, prerequisite, cost) => Object.freeze({ name, category, effect, perLevel, academy, prerequisite: Object.freeze(prerequisite), cost: Object.freeze(cost), maxLevel: 10 });
var imperial = (name, effect, prerequisite, cost) => Object.freeze({ ...def(name, "Ci\xEAncias imperiais", effect, 0.2, 10, prerequisite, cost), maxLevel: 30, imperial: true });
var IMPERIAL_VIP_CAPS = Object.freeze([0, 5, 10, 15, 20, 24, 27, 30]);
var SCIENCE_CATALOG = Object.freeze({
  scholarship: def("Erudi\xE7\xE3o de Clash of Izzy", "Desenvolvimento", "Redu\xE7\xE3o do tempo de pesquisa", 1.5, 1, ["economy", 1], { wood: 320, stone: 220, iron: 15 }),
  conscription: def("Disciplina de recrutas", "Militar", "Redu\xE7\xE3o do tempo de treinamento", 1.5, 2, ["military", 1], { wood: 400, stone: 240, iron: 40 }),
  field_logistics: def("Estradas de campanha", "Log\xEDstica", "Velocidade de marcha", 1, 3, ["military", 2], { wood: 420, stone: 300, iron: 50 }),
  military_medicine: def("Medicina de campanha", "Hospital", "Capacidade hospitalar", 2, 2, ["defense", 1], { wood: 340, stone: 260, iron: 25 }),
  imperial_attack: imperial("Ofensiva imperial", "Ataque das tropas", ["military", 10], { wood: 900, stone: 600, iron: 180 }),
  imperial_defense: imperial("Basti\xE3o imperial", "Defesa das tropas", ["defense", 10], { wood: 650, stone: 1e3, iron: 160 }),
  imperial_health: imperial("Vitalidade imperial", "Vida das tropas", ["defense", 10], { wood: 800, stone: 800, iron: 150 })
});
function scienceLevel(value, max = 10) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.min(max, Math.floor(n))) : 0;
}
function sciencePercent(key, level3) {
  return Object.hasOwn(SCIENCE_CATALOG, key) ? Number((SCIENCE_CATALOG[key].perLevel * scienceLevel(level3, SCIENCE_CATALOG[key].maxLevel)).toFixed(2)) : 0;
}
function imperialScienceCap(kingdom = {}) {
  return Number(kingdom.castle_level) === 30 ? IMPERIAL_VIP_CAPS[scienceLevel(kingdom.prestige, 7)] : 0;
}
function imperialCombatBonuses(rows2 = [], kingdom = {}) {
  const cap = imperialScienceCap(kingdom), levels = new Map(rows2.map((r) => [r.research_key, r.level]));
  return { attackPercent: sciencePercent("imperial_attack", scienceLevel(levels.get("imperial_attack"), cap)), defensePercent: sciencePercent("imperial_defense", scienceLevel(levels.get("imperial_defense"), cap)), healthPercent: sciencePercent("imperial_health", scienceLevel(levels.get("imperial_health"), cap)) };
}
function scienceRequirement(key, level3) {
  const d = SCIENCE_CATALOG[key];
  return Object.hasOwn(SCIENCE_CATALOG, key) ? d.academy + Math.floor(scienceLevel(level3, d.maxLevel) / (d.imperial ? 3 : 2)) : 0;
}
function scienceUpgradeCost(key, level3) {
  if (!Object.hasOwn(SCIENCE_CATALOG, key) || !Number.isSafeInteger(level3) || level3 < 0 || level3 >= SCIENCE_CATALOG[key].maxLevel) return null;
  return Object.fromEntries(Object.entries(SCIENCE_CATALOG[key].cost).map(([resource, base]) => [resource, base * (level3 + 1)]));
}
function scienceResourceShortfall(cost, kingdom = {}) {
  if (!cost || !kingdom || !Object.keys(cost).every((key) => Number.isFinite(kingdom[key]) && kingdom[key] >= 0)) return null;
  return Object.fromEntries(Object.entries(cost).map(([key, amount]) => [key, Math.max(0, Math.ceil(amount - kingdom[key]))]));
}
function scienceDuration(seconds, key, level3) {
  return Math.max(10, Math.ceil(seconds * (1 - sciencePercent(key, level3) / 100)));
}
function hospitalScienceCapacity(level3, medicine) {
  return Math.max(0, Math.floor(Number(level3) || 0)) * (100 + 2 * scienceLevel(medicine));
}
function scienceView(rows2 = [], academy = 0, kingdom = {}) {
  const levels = new Map(rows2.map((r) => [r.research_key, Number(r.level) || 0]));
  return Object.entries(SCIENCE_CATALOG).map(([key, d]) => {
    const level3 = scienceLevel(levels.get(key), d.maxLevel), requiredAcademy = scienceRequirement(key, level3), [requiredKey, requiredLevel] = d.prerequisite;
    const unlockedMax = d.imperial ? imperialScienceCap(kingdom) : d.maxLevel;
    const nextVip = d.imperial && level3 < d.maxLevel ? IMPERIAL_VIP_CAPS.findIndex((cap) => cap > level3) : null;
    const prerequisiteLevel = scienceLevel(levels.get(requiredKey), 30);
    const academyLevel = scienceLevel(academy, 30);
    const prerequisiteMet = prerequisiteLevel >= requiredLevel;
    const academyMet = academyLevel >= requiredAcademy;
    const lockedReason = level3 >= d.maxLevel ? "max_level" : level3 >= unlockedMax ? "vip" : !academyMet ? "academy" : !prerequisiteMet ? "prerequisite" : null;
    const nextBonusPercent = level3 < unlockedMax ? sciencePercent(key, level3 + 1) : null;
    const nextCost = scienceUpgradeCost(key, level3);
    const resourceShortfall = scienceResourceShortfall(nextCost, kingdom);
    const resourcesReady = resourceShortfall === null ? null : Object.values(resourceShortfall).every((n) => n === 0);
    return { key, ...d, level: level3, unlockedMax, nextVip, requiredAcademy, academyLevel, requiredKey, requiredLevel, prerequisiteLevel, prerequisiteMet, academyMet, lockedReason, available: lockedReason === null, bonusPercent: sciencePercent(key, Math.min(level3, unlockedMax)), nextBonusPercent, nextCost, resourceShortfall, resourcesReady };
  });
}

// angel-death-event.js
var ANGEL_DEATH_EVENT = Object.freeze({
  key: "angel_of_death",
  name: "Anjo da Morte",
  epithet: "O Ceifador do Fim",
  level: 1e3,
  timezone: "America/Sao_Paulo",
  bossHp: 12e9,
  schedule: "Sexta-feira 18:00 at\xE9 segunda-feira 00:00 (hor\xE1rio de Bras\xEDlia)"
});
var clamp2 = (value, min, max) => Math.max(min, Math.min(max, value));
var DAY_MS = 864e5;
function zonedParts(date) {
  const values = new Intl.DateTimeFormat("en-US", {
    timeZone: ANGEL_DEATH_EVENT.timezone,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  }).formatToParts(date);
  return Object.fromEntries(values.filter((part) => part.type !== "literal").map((part) => [part.type, part.value]));
}
function zonedDateTimeToUtc(year, month, day, hour, minute, second = 0) {
  const target = Date.UTC(year, month - 1, day, hour, minute, second);
  let guess = target;
  for (let attempt = 0; attempt < 3; attempt++) {
    const parts = zonedParts(new Date(guess));
    const represented = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
    guess += target - represented;
  }
  return new Date(guess);
}
function datePartsFromUtcDay(dayValue) {
  const date = new Date(dayValue);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}
function getAngelDeathWeekendWindow(now = /* @__PURE__ */ new Date()) {
  const instant = now instanceof Date ? now : new Date(now);
  if (!Number.isFinite(instant.getTime())) throw new TypeError("Data inv\xE1lida para o calend\xE1rio do evento.");
  const local = zonedParts(instant);
  const localMidnight = Date.UTC(Number(local.year), Number(local.month) - 1, Number(local.day));
  const weekday = new Date(localMidnight).getUTCDay();
  const daysSinceFriday = (weekday - 5 + 7) % 7;
  let friday = localMidnight - daysSinceFriday * DAY_MS;
  let start = zonedDateTimeToUtc(...Object.values(datePartsFromUtcDay(friday)), 18, 0, 0);
  let monday = datePartsFromUtcDay(friday + 3 * DAY_MS);
  let end = zonedDateTimeToUtc(monday.year, monday.month, monday.day, 0, 0, 0);
  if (instant.getTime() >= end.getTime()) {
    friday += 7 * DAY_MS;
    start = zonedDateTimeToUtc(...Object.values(datePartsFromUtcDay(friday)), 18, 0, 0);
    monday = datePartsFromUtcDay(friday + 3 * DAY_MS);
    end = zonedDateTimeToUtc(monday.year, monday.month, monday.day, 0, 0, 0);
  }
  return { startsAt: start.toISOString(), endsAt: end.toISOString(), timezone: ANGEL_DEATH_EVENT.timezone };
}
function sameAngelDeathAttackUnits(snapshot, units) {
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot) || !units || typeof units !== "object" || Array.isArray(units)) return false;
  const submitted = Object.entries(units).filter(([, raw]) => Number(raw) !== 0);
  if (submitted.length !== Object.keys(snapshot).length) return false;
  return submitted.every(([key, raw]) => {
    const qty = Number(raw);
    return Number.isSafeInteger(qty) && qty > 0 && Object.hasOwn(snapshot, key) && Number(snapshot[key]?.quantity) === qty;
  });
}
function simulateAngelDeathAttack({ army, castleLevel = 1, heroLevel: heroLevel2 = 1, dragonLevel = 1, militaryLevel = 0, attackBonusPercent = 0, defenseBonusPercent = 0, seed = 1 }) {
  const stacks = (army || []).filter((row) => Number(row.quantity) > 0 && COMBAT_UNIT_RULES[row.unit_type]);
  if (!stacks.length) throw new Error("Selecione pelo menos uma tropa v\xE1lida.");
  let totalPower = 0;
  let totalTroops = 0;
  for (const row of stacks) {
    const quantity = clamp2(Math.floor(Number(row.quantity) || 0), 0, 5e4);
    const tier = clamp2(Math.floor(Number(row.tier) || 1), 1, 19);
    totalPower += quantity * COMBAT_UNIT_RULES[row.unit_type].power * tier;
    totalTroops += quantity;
  }
  if (!totalTroops || totalTroops > 5e4) throw new Error("Envie entre 1 e 50.000 tropas por ataque.");
  const bonus = 1 + clamp2(Number(castleLevel) || 1, 1, 30) * 0.01 + clamp2(Number(heroLevel2) || 1, 1, 100) * 2e-3 + clamp2(Number(dragonLevel) || 1, 1, 100) * 2e-3 + clamp2(Number(militaryLevel) || 0, 0, 30) * 0.01 + clamp2(Number(attackBonusPercent) || 0, 0, 30) / 100;
  const damage = Math.max(1, Math.floor(totalPower * bonus * 18));
  let random = Number(seed) >>> 0;
  const nextRandom = () => {
    random = Math.imul(random ^ random >>> 15, 1 | random) + 1831565813 | 0;
    let value = random;
    value = Math.imul(value ^ value >>> 7, 61 | value);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
  const baseLossRate = clamp2(0.09 + clamp2(Number(castleLevel) || 1, 1, 30) * 1e-3 + nextRandom() * 0.03, 0.09, 0.18);
  const lossRate = clamp2(baseLossRate * (1 - clamp2(Number(defenseBonusPercent) || 0, 0, 30) / 200), 0.09, 0.18);
  const totalLosses = Math.min(totalTroops, Math.max(1, Math.floor(totalTroops * lossRate)));
  const allocations = stacks.map((row, index) => {
    const quantity = clamp2(Math.floor(Number(row.quantity) || 0), 0, 5e4);
    const exactLoss = totalLosses * quantity / totalTroops;
    const loss = Math.floor(exactLoss);
    return {
      row,
      quantity,
      loss,
      remainder: exactLoss - loss,
      tieBreak: nextRandom(),
      index
    };
  });
  let unassignedLosses = totalLosses - allocations.reduce((sum, entry) => sum + entry.loss, 0);
  allocations.sort(
    (left, right) => right.remainder - left.remainder || left.tieBreak - right.tieBreak || left.index - right.index
  );
  for (let index = 0; index < unassignedLosses; index++) allocations[index].loss += 1;
  const losses = {};
  for (const entry of allocations) {
    const key = entry.row.unit_type + "_" + clamp2(Math.floor(Number(entry.row.tier) || 1), 1, 19);
    losses[key] = (losses[key] || 0) + entry.loss;
  }
  const troopsLost = Object.values(losses).reduce((sum, loss) => sum + loss, 0);
  return { damage, score: damage, totalPower, totalTroops, losses, troopsLost, lossRate };
}
function angelDeathRewardForRank(rank) {
  const position = Math.max(1, Math.floor(Number(rank) || 1));
  if (position === 1) return { gems: 12e3, food: 5e6, wood: 5e6, stone: 3e6, iron: 1e6, gold: 5e6, deathEssence: 500 };
  if (position === 2) return { gems: 9e3, food: 4e6, wood: 4e6, stone: 25e5, iron: 8e5, gold: 4e6, deathEssence: 350 };
  if (position === 3) return { gems: 7e3, food: 3e6, wood: 3e6, stone: 2e6, iron: 6e5, gold: 3e6, deathEssence: 250 };
  if (position <= 10) return { gems: 6e3, food: 2e6, wood: 2e6, stone: 15e5, iron: 4e5, gold: 2e6, deathEssence: 150 };
  if (position <= 50) return { gems: 3e3, food: 15e5, wood: 15e5, stone: 1e6, iron: 3e5, gold: 1e6, deathEssence: 100 };
  if (position <= 100) return { gems: 1e3, food: 1e6, wood: 1e6, stone: 75e4, iron: 2e5, gold: 75e4, deathEssence: 60 };
  return { gems: 100, food: 5e5, wood: 5e5, stone: 3e5, iron: 1e5, gold: 5e5, deathEssence: 30 };
}

// api-rate-limit.js
var RATE_LIMIT_SQL = `
INSERT INTO api_rate_limits(rate_key,window_started_at,request_count,expires_at)
VALUES(?,?,1,?)
ON CONFLICT(rate_key) DO UPDATE SET
  request_count=CASE
    WHEN api_rate_limits.window_started_at=excluded.window_started_at
    THEN api_rate_limits.request_count+1
    ELSE 1
  END,
  window_started_at=excluded.window_started_at,
  expires_at=excluded.expires_at
WHERE api_rate_limits.window_started_at<=excluded.window_started_at
RETURNING request_count,window_started_at
`;
var encoder = new TextEncoder();
async function digestKey(secret, scope, identity) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const bytes = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(scope + ":" + String(identity).slice(0, 256))
  );
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
async function consumeRateLimit({
  db,
  secret,
  scope,
  identity,
  limit,
  windowSeconds,
  nowSeconds = Math.floor(Date.now() / 1e3)
}) {
  if (!db || !secret) throw new Error("Rate limiting requires D1 and SESSION_SECRET.");
  const safeLimit = Math.max(1, Math.min(1e5, Math.floor(Number(limit) || 1)));
  const safeWindow = Math.max(1, Math.min(86400, Math.floor(Number(windowSeconds) || 1)));
  const now = Math.max(0, Math.floor(Number(nowSeconds) || 0));
  const windowStartedAt = Math.floor(now / safeWindow) * safeWindow;
  const rateKey = await digestKey(secret, String(scope || "default").slice(0, 64), identity);
  const row = await db.prepare(RATE_LIMIT_SQL).bind(rateKey, windowStartedAt, windowStartedAt + safeWindow * 2).first();
  if (!row) {
    const current = await db.prepare(
      "SELECT request_count,window_started_at FROM api_rate_limits WHERE rate_key=?"
    ).bind(rateKey).first();
    if (!current || !Number.isSafeInteger(Number(current.request_count))) {
      throw new Error("Rate limit storage returned an invalid counter.");
    }
    const resetAt = Number(current.window_started_at) + safeWindow;
    return { allowed: false, remaining: 0, retryAfterSeconds: Math.max(1, resetAt - now), resetAt };
  }
  if (!Number.isSafeInteger(Number(row.request_count))) {
    throw new Error("Rate limit storage returned an invalid counter.");
  }
  return {
    allowed: Number(row.request_count) <= safeLimit,
    remaining: Math.max(0, safeLimit - Number(row.request_count)),
    retryAfterSeconds: Math.max(1, windowStartedAt + safeWindow - now),
    resetAt: windowStartedAt + safeWindow
  };
}

// search-ranking.js
function normalizeSearchText(value) {
  return String(value ?? "").normalize("NFKD").replace(/[\p{M}]/gu, "").toLocaleLowerCase("pt-BR").trim();
}
var supportedFuzzyToken = /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}]+$/u;
var searchWordPattern = /[\p{L}\p{N}_]+/gu;
function isTypoEligibleToken(value) {
  const token = normalizeSearchText(value);
  const length = Array.from(token).length;
  return length >= 5 && supportedFuzzyToken.test(token);
}
function damerauLevenshteinDistance(left, right, maxDistance = 2) {
  const source = Array.from(String(left ?? ""));
  const target = Array.from(String(right ?? ""));
  const sourceLength = source.length;
  const targetLength = target.length;
  const maximum = Math.max(0, Math.floor(Number(maxDistance) || 0));
  if (Math.abs(sourceLength - targetLength) > maximum) return null;
  if (sourceLength === 0) return targetLength <= maximum ? targetLength : null;
  if (targetLength === 0) return sourceLength <= maximum ? sourceLength : null;
  const infinity = sourceLength + targetLength;
  const matrix = Array.from(
    { length: sourceLength + 2 },
    () => new Array(targetLength + 2).fill(0)
  );
  matrix[0][0] = infinity;
  for (let i = 0; i <= sourceLength; i += 1) {
    matrix[i + 1][0] = infinity;
    matrix[i + 1][1] = i;
  }
  for (let j = 0; j <= targetLength; j += 1) {
    matrix[0][j + 1] = infinity;
    matrix[1][j + 1] = j;
  }
  const lastSeen = /* @__PURE__ */ new Map();
  for (let i = 1; i <= sourceLength; i += 1) {
    let lastMatchColumn = 0;
    for (let j = 1; j <= targetLength; j += 1) {
      const previousRow = lastSeen.get(target[j - 1]) || 0;
      const previousColumn = lastMatchColumn;
      let substitutionCost = 1;
      if (source[i - 1] === target[j - 1]) {
        substitutionCost = 0;
        lastMatchColumn = j;
      }
      matrix[i + 1][j + 1] = Math.min(
        matrix[i][j] + substitutionCost,
        matrix[i + 1][j] + 1,
        matrix[i][j + 1] + 1,
        matrix[previousRow][previousColumn] + (i - previousRow - 1) + 1 + (j - previousColumn - 1)
      );
    }
    lastSeen.set(source[i - 1], i);
  }
  const distance = matrix[sourceLength + 1][targetLength + 1];
  return distance <= maximum ? distance : null;
}
function typoDistanceForToken(queryToken, candidateToken) {
  const query = normalizeSearchText(queryToken);
  const candidate = normalizeSearchText(candidateToken);
  if (!query || !candidate || query === candidate) return 0;
  if (!isTypoEligibleToken(query) || !supportedFuzzyToken.test(candidate)) return null;
  const queryLength = Array.from(query).length;
  const candidateLength = Array.from(candidate).length;
  const maximum = queryLength >= 9 ? 2 : 1;
  if (candidateLength < queryLength - maximum || candidateLength > queryLength + maximum) return null;
  const baseDistance = damerauLevenshteinDistance(query, candidate, maximum);
  if (baseDistance === null) return null;
  const firstCharacterPenalty = Array.from(query)[0] === Array.from(candidate)[0] ? 0 : 1;
  const totalDistance = baseDistance + firstCharacterPenalty;
  return totalDistance <= maximum ? totalDistance : null;
}
function fuzzyTokenDistance(queryTokens, fields) {
  const tokens = Array.isArray(queryTokens) ? queryTokens : [];
  const normalizedFields = (Array.isArray(fields) ? fields : []).map(normalizeSearchText).filter(Boolean);
  const words = normalizedFields.flatMap((field) => field.match(searchWordPattern) || []);
  let totalTypos = 0;
  for (const rawToken of tokens) {
    const token = normalizeSearchText(rawToken);
    if (!token) continue;
    if (normalizedFields.some((field) => field.includes(token))) continue;
    if (!isTypoEligibleToken(token)) return null;
    let bestDistance = null;
    for (const word of words) {
      const distance = typoDistanceForToken(token, word);
      if (distance !== null && (bestDistance === null || distance < bestDistance)) {
        bestDistance = distance;
        if (bestDistance === 0) break;
      }
    }
    if (bestDistance === null) return null;
    totalTypos += bestDistance;
  }
  return totalTypos;
}
var cjkScripts = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
function buildTrigramSearchQuery(tokens) {
  const grams = /* @__PURE__ */ new Set();
  for (const rawToken of Array.isArray(tokens) ? tokens : []) {
    const rawText = String(rawToken ?? "").normalize("NFC").toLocaleLowerCase("pt-BR").trim();
    const token = cjkScripts.test(rawText) ? rawText : normalizeSearchText(rawText);
    const characters = Array.from(token);
    if (isTypoEligibleToken(token)) {
      for (let index = 0; index <= characters.length - 3; index += 1) {
        grams.add(characters.slice(index, index + 3).join(""));
      }
    } else if (cjkScripts.test(token) && characters.length >= 3) {
      for (let index = 0; index <= characters.length - 3; index += 1) {
        grams.add(characters.slice(index, index + 3).join(""));
      }
    }
  }
  if (!grams.size) return "";
  return [...grams].map((gram) => '"' + gram.replace(/"/g, '""') + '"').join(" OR ");
}

// kingdom-queue-rules.js
var UNIT_TRAINING_SECONDS = Object.freeze({
  militia: 2,
  swordsman: 3,
  spearman: 3,
  archer: 3,
  crossbowman: 4,
  cavalry: 6,
  knight: 8,
  mage: 7,
  catapult: 15,
  ram: 13,
  trebuchet: 18
});
function boundedInteger(value, fallback, minimum, maximum) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(minimum, Math.min(maximum, Math.floor(number)));
}
function calculateQueueDurationSeconds(queueType, options = {}) {
  const level3 = boundedInteger(options.level, 1, 1, 30);
  const quantity = boundedInteger(options.quantity, 1, 1, 100);
  const facilityLevel = boundedInteger(options.facilityLevel, 1, 1, 30);
  const researchLevel = boundedInteger(options.researchLevel, 0, 0, 30);
  if (queueType === "construction") {
    const facilityReduction = Math.min(0.35, (facilityLevel - 1) * 0.015);
    const researchReduction = Math.min(0.3, researchLevel * 0.02);
    const curveFactor = level3 <= 2 ? 1 : 1 + Math.pow(level3 - 2, 1.7) / 10;
    return Math.max(30, Math.ceil(60 * Math.pow(level3, 1.25) * curveFactor * (1 - facilityReduction) * (1 - researchReduction)));
  }
  if (queueType === "training") {
    const unitSeconds = UNIT_TRAINING_SECONDS[String(options.targetKey || "")];
    if (!unitSeconds) throw new TypeError("Tipo de tropa sem dura\xE7\xE3o de treinamento.");
    const facilityReduction = Math.min(0.35, (facilityLevel - 1) * 0.015);
    return Math.max(15, Math.ceil(unitSeconds * quantity * (1 - facilityReduction)));
  }
  if (queueType === "research") {
    const academyReduction = Math.min(0.3, (facilityLevel - 1) * 0.02);
    return Math.max(60, Math.ceil(180 * Math.pow(level3, 1.3) * (1 - academyReduction)));
  }
  throw new TypeError("Tipo de fila estrat\xE9gica inv\xE1lido.");
}

// city-layout-rules.js
var CITY_GRID_MIN = -25;
var CITY_GRID_MAX = 25;
var CITY_FOOTPRINTS = Object.freeze({
  castle: Object.freeze({ width: 5, height: 5 }),
  barracks: Object.freeze({ width: 3, height: 3 }),
  farm: Object.freeze({ width: 2, height: 2 }),
  quarry: Object.freeze({ width: 2, height: 2 }),
  lumber_mill: Object.freeze({ width: 2, height: 2 }),
  iron_mine: Object.freeze({ width: 2, height: 2 }),
  market: Object.freeze({ width: 3, height: 3 }),
  academy: Object.freeze({ width: 3, height: 3 }),
  wall: Object.freeze({ width: 3, height: 2 }),
  hospital: Object.freeze({ width: 3, height: 2 }),
  watchtower: Object.freeze({ width: 2, height: 2 }),
  stable: Object.freeze({ width: 3, height: 2 }),
  archery_range: Object.freeze({ width: 3, height: 2 }),
  siege_workshop: Object.freeze({ width: 3, height: 3 }),
  embassy: Object.freeze({ width: 2, height: 2 }),
  warehouse: Object.freeze({ width: 3, height: 2 })
});
function cityLayoutConfig() {
  return { min: CITY_GRID_MIN, max: CITY_GRID_MAX, footprints: CITY_FOOTPRINTS };
}
function sizeCase(column2) {
  const dimension = column2 === "width" ? "width" : "height";
  return "CASE other.building_type " + Object.entries(CITY_FOOTPRINTS).map(([type, size2]) => "WHEN '" + type + "' THEN " + size2[dimension]).join(" ") + " ELSE 5 END";
}
var specialCityEnabled = (env) => env?.ENVIRONMENT === "beta" ? env.GAME_4X_SYSTEMS_ENABLED === "true" : env?.ENVIRONMENT === "production" && env.CITY_SPECIAL_BUILDINGS_ENABLED === "true" || env?.ENVIRONMENT === "preview" && env.PREVIEW_CITY_SPECIAL_BUILDINGS_ENABLED === "true";
var SPECIAL_CITY_CLEAR = "NOT EXISTS(SELECT 1 FROM city_special_buildings s WHERE s.kingdom_id=? AND s.grid_x<? AND s.grid_x+s.width>? AND s.grid_z<? AND s.grid_z+s.height>?)";
var ATOMIC_MOVE_SQL = "UPDATE kingdom_buildings SET position_x=?,position_z=? WHERE kingdom_id=? AND building_type=? AND position_x=? AND position_z=? AND NOT EXISTS (SELECT 1 FROM kingdom_buildings other WHERE other.kingdom_id=? AND other.building_type<>? AND other.position_x<? AND other.position_x+(" + sizeCase("width") + ")>? AND other.position_z<? AND other.position_z+(" + sizeCase("height") + ")>?)";
async function moveCityBuilding(env, kingdomId, body) {
  const type = typeof body?.building === "string" ? body.building : "";
  const x = body?.gridX, z = body?.gridZ;
  const fromX = body?.fromX, fromZ = body?.fromZ;
  if (!Object.hasOwn(CITY_FOOTPRINTS, type) || !Number.isSafeInteger(x) || !Number.isSafeInteger(z) || typeof fromX !== "number" || !Number.isFinite(fromX) || typeof fromZ !== "number" || !Number.isFinite(fromZ)) {
    return { ok: false, status: 400, error: "Edif\xEDcio ou coordenadas inv\xE1lidos." };
  }
  const footprint = CITY_FOOTPRINTS[type];
  if (x < CITY_GRID_MIN || z < CITY_GRID_MIN || x + footprint.width > CITY_GRID_MAX || z + footprint.height > CITY_GRID_MAX) {
    return { ok: false, status: 400, error: "Constru\xE7\xE3o fora dos limites da cidade." };
  }
  const advanced = env.GAME_4X_SYSTEMS_ENABLED === "true";
  const defenseGuard = advanced ? " AND NOT EXISTS(SELECT 1 FROM city_defenses d WHERE d.kingdom_id=? AND d.grid_x<? AND d.grid_x+d.width>? AND d.grid_z<? AND d.grid_z+d.height>?)" : "";
  const binds = [
    x,
    z,
    kingdomId,
    type,
    fromX,
    fromZ,
    kingdomId,
    type,
    x + footprint.width,
    x,
    z + footprint.height,
    z
  ];
  if (advanced) binds.push(kingdomId, x + footprint.width, x, z + footprint.height, z);
  const specialGuard = specialCityEnabled(env) ? " AND " + SPECIAL_CITY_CLEAR : "";
  if (specialGuard) binds.push(kingdomId, x + footprint.width, x, z + footprint.height, z);
  const update = await env.DB.prepare(ATOMIC_MOVE_SQL + defenseGuard + specialGuard).bind(...binds).run();
  if (Number(update?.meta?.changes) !== 1) {
    return { ok: false, status: 409, error: "Posi\xE7\xE3o ocupada ou cidade desatualizada. Sincronize e tente novamente." };
  }
  return { ok: true, building: type, gridX: x, gridZ: z };
}

// city-special-buildings.js
var SPECIAL_CITY_CATALOG = Object.freeze({
  dragon_nest: Object.freeze({ name: "Ninho de Drag\xF5es", width: 3, height: 3 }),
  summon_altar: Object.freeze({ name: "Altar de Convoca\xE7\xE3o", width: 3, height: 3 })
});
var size = (dim) => "CASE b.building_type " + Object.entries(CITY_FOOTPRINTS).map(([type, fp]) => "WHEN '" + type + "' THEN " + fp[dim]).join(" ") + " ELSE 5 END";
var clear = "NOT EXISTS(SELECT 1 FROM kingdom_buildings b WHERE b.kingdom_id=? AND b.position_x<? AND b.position_x+(" + size("width") + ")>? AND b.position_z<? AND b.position_z+(" + size("height") + ")>?) AND NOT EXISTS(SELECT 1 FROM city_defenses d WHERE d.kingdom_id=? AND d.grid_x<? AND d.grid_x+d.width>? AND d.grid_z<? AND d.grid_z+d.height>?) AND NOT EXISTS(SELECT 1 FROM city_special_buildings s WHERE s.kingdom_id=? AND s.building_type<>? AND s.grid_x<? AND s.grid_x+s.width>? AND s.grid_z<? AND s.grid_z+s.height>?)";
async function positionSpecialCityBuilding(env, kingdomId, body) {
  const type = body?.building, x = body?.gridX, z = body?.gridZ;
  if (typeof type !== "string" || !Object.hasOwn(SPECIAL_CITY_CATALOG, type) || !Number.isSafeInteger(x) || !Number.isSafeInteger(z) || x < CITY_GRID_MIN || z < CITY_GRID_MIN || x + 3 > CITY_GRID_MAX || z + 3 > CITY_GRID_MAX)
    return { ok: false, status: 400, error: "Estrutura ou posi\xE7\xE3o inv\xE1lida." };
  const bounds = [x + 3, x, z + 3, z], args = [kingdomId, ...bounds, kingdomId, ...bounds, kingdomId, type, ...bounds];
  let statement;
  if (body.fromX === null && body.fromZ === null) {
    statement = env.DB.prepare("INSERT INTO city_special_buildings(kingdom_id,building_type,grid_x,grid_z) SELECT ?,?,?,? WHERE " + clear + " ON CONFLICT(kingdom_id,building_type) DO NOTHING").bind(kingdomId, type, x, z, ...args);
  } else {
    if (!Number.isSafeInteger(body.fromX) || !Number.isSafeInteger(body.fromZ)) return { ok: false, status: 400, error: "Posi\xE7\xE3o anterior inv\xE1lida." };
    statement = env.DB.prepare("UPDATE city_special_buildings SET grid_x=?,grid_z=? WHERE kingdom_id=? AND building_type=? AND grid_x=? AND grid_z=? AND " + clear).bind(x, z, kingdomId, type, body.fromX, body.fromZ, ...args);
  }
  const result = await statement.run();
  return result?.meta?.changes === 1 ? { ok: true, building: type, gridX: x, gridZ: z } : { ok: false, status: 409, error: "Local ocupado ou posi\xE7\xE3o desatualizada." };
}

// intermediate-production.js
var INTERMEDIATE_STORAGE_CAP = 1e5;
function advanced4xEnabled(env) {
  return env?.GAME_4X_SYSTEMS_ENABLED === "true";
}
var nonnegative = (n) => Math.max(0, Math.floor(Number(n) || 0));
var level = (n) => Math.max(1, Math.min(30, nonnegative(n) || 1));
function calculateChainProduction({ elapsedSeconds = 0, farmLevel = 1, millLevel = 1, bakeryLevel = 1, wheat = 0, flour = 0, foodFreeSpace = 0, multiplier = 1, millMultiplier = 1, remainders = {} } = {}) {
  const seconds = Math.max(0, Math.min(7 * 86400, nonnegative(elapsedSeconds)));
  const requestedFactor = multiplier == null ? 1 : Number(multiplier);
  const factor = Number.isFinite(requestedFactor) ? Math.max(0, Math.min(50, requestedFactor)) : 1;
  const millRequested = millMultiplier == null ? 1 : Number(millMultiplier);
  const millFactor = Number.isFinite(millRequested) ? Math.max(0, Math.min(2, millRequested)) : 1;
  const remainder = (k) => Math.max(0, Math.min(3599, Number(remainders[k]) || 0));
  const potential = (l, k, extra = 1) => {
    const t = 12 * level(l) * factor * extra * seconds + remainder(k);
    return { units: Math.floor(t / 3600), remainder: t % 3600 };
  };
  const grown = potential(farmLevel, "wheat");
  const milled = potential(millLevel, "mill", millFactor);
  const baked = potential(bakeryLevel, "bakery");
  const stockWheat = Math.min(INTERMEDIATE_STORAGE_CAP, nonnegative(wheat));
  const stockFlour = Math.min(INTERMEDIATE_STORAGE_CAP, nonnegative(flour));
  const wheatAdded = Math.min(grown.units, INTERMEDIATE_STORAGE_CAP - stockWheat);
  const millQuantity = Math.min(milled.units, stockWheat + wheatAdded, INTERMEDIATE_STORAGE_CAP - stockFlour);
  const flourAvailable = stockFlour + millQuantity;
  const foodQuantity = Math.min(baked.units, flourAvailable, nonnegative(foodFreeSpace));
  return Object.freeze({
    wheat: stockWheat + wheatAdded - millQuantity,
    flour: flourAvailable - foodQuantity,
    food: foodQuantity,
    processedWheat: millQuantity,
    harvestedWheat: wheatAdded,
    remainders: {
      wheat: wheatAdded < grown.units ? 0 : grown.remainder,
      mill: millQuantity < milled.units ? 0 : milled.remainder,
      bakery: foodQuantity < baked.units ? 0 : baked.remainder
    }
  });
}
async function ensureIntermediateResources(env, kingdomId) {
  await env.DB.prepare("INSERT OR IGNORE INTO intermediate_resources(kingdom_id) VALUES(?)").bind(kingdomId).run();
  return await env.DB.prepare("SELECT wheat,flour,mill_level,bakery_level,updated_at FROM intermediate_resources WHERE kingdom_id=?").bind(kingdomId).first();
}
async function upgradeIndustry(env, kingdomId, kind) {
  if (kind !== "mill" && kind !== "bakery") return { ok: false, status: 400, error: "Ind\xFAstria inv\xE1lida." };
  const row = await ensureIntermediateResources(env, kingdomId);
  const column2 = kind === "mill" ? "mill_level" : "bakery_level";
  const current = Number(row[column2]) || 1;
  if (current >= 30) return { ok: false, status: 409, error: "Ind\xFAstria j\xE1 est\xE1 no n\xEDvel m\xE1ximo." };
  const wood = 120 * (current + 1), stone = 80 * (current + 1);
  const result = await env.DB.batch([
    env.DB.prepare("UPDATE kingdoms SET wood=wood-?,stone=stone-?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND wood>=? AND stone>=? AND castle_level>=? AND EXISTS(SELECT 1 FROM intermediate_resources WHERE kingdom_id=? AND " + column2 + "=?)").bind(wood, stone, kingdomId, wood, stone, current + 1, kingdomId, current),
    env.DB.prepare("UPDATE intermediate_resources SET " + column2 + "=" + column2 + "+1,updated_at=CURRENT_TIMESTAMP WHERE kingdom_id=? AND " + column2 + "=? AND changes()=1").bind(kingdomId, current)
  ]);
  if (result[0]?.meta?.changes !== 1 || result[1]?.meta?.changes !== 1) return { ok: false, status: 409, error: "Recursos insuficientes, castelo abaixo do n\xEDvel exigido ou ind\xFAstria desatualizada." };
  return { ok: true, kind, level: current + 1, spent: { wood, stone } };
}

// city-defense-rules.js
var DEFENSE_CATALOG = Object.freeze({
  tower: Object.freeze({ name: "Torre de vigia", width: 2, height: 2, minCastleLevel: 5, wood: 150, stone: 240, iron: 60, power: 85 }),
  trap: Object.freeze({ name: "Armadilha", width: 1, height: 1, minCastleLevel: 3, wood: 70, stone: 20, iron: 30, power: 25 }),
  gate: Object.freeze({ name: "Port\xE3o fortificado", width: 3, height: 1, minCastleLevel: 7, wood: 180, stone: 300, iron: 100, power: 110 })
});
function defenseLimit(type, castleLevel) {
  const n = Math.max(1, Math.min(30, Math.floor(Number(castleLevel) || 1)));
  if (type === "tower") return Math.min(6, 1 + Math.floor(n / 5));
  if (type === "trap") return Math.min(16, 3 + Math.floor(n / 2));
  if (type === "gate") return Math.min(2, 1 + Math.floor(n / 20));
  return 0;
}
var buildingSizeCase = (dim) => "CASE b.building_type " + Object.entries(CITY_FOOTPRINTS).map(([type, size2]) => "WHEN '" + type + "' THEN " + size2[dim]).join(" ") + " ELSE 5 END";
var occupiedBuilding = "NOT EXISTS(SELECT 1 FROM kingdom_buildings b WHERE b.kingdom_id=? AND b.position_x<? AND b.position_x+(" + buildingSizeCase("width") + ")>? AND b.position_z<? AND b.position_z+(" + buildingSizeCase("height") + ")>?)";
var occupiedDefense = (excludingId = false) => "NOT EXISTS(SELECT 1 FROM city_defenses d WHERE d.kingdom_id=? " + (excludingId ? "AND d.id<>? " : "") + "AND d.grid_x<? AND d.grid_x+d.width>? AND d.grid_z<? AND d.grid_z+d.height>?)";
function locationBounds(x, z, spec) {
  return Number.isSafeInteger(x) && Number.isSafeInteger(z) && x >= CITY_GRID_MIN && z >= CITY_GRID_MIN && x + spec.width <= CITY_GRID_MAX && z + spec.height <= CITY_GRID_MAX;
}
async function placeCityDefense(env, kingdomId, body) {
  const type = String(body?.defense || "");
  const spec = DEFENSE_CATALOG[type];
  const x = body?.gridX, z = body?.gridZ;
  if (!spec || !locationBounds(x, z, spec)) return { ok: false, status: 400, error: "Defesa ou posi\xE7\xE3o inv\xE1lida." };
  const kingdom = await env.DB.prepare("SELECT castle_level FROM kingdoms WHERE id=?").bind(kingdomId).first();
  const countLimit = defenseLimit(type, kingdom?.castle_level);
  if (!kingdom || Number(kingdom.castle_level) < spec.minCastleLevel) return { ok: false, status: 409, error: "N\xEDvel do castelo insuficiente para esta defesa." };
  const sql = "UPDATE kingdoms SET wood=wood-?,stone=stone-?,iron=iron-?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND wood>=? AND stone>=? AND iron>=? AND castle_level>=? AND (SELECT COUNT(*) FROM city_defenses WHERE kingdom_id=? AND defense_type=?)<? AND " + occupiedBuilding + " AND " + occupiedDefense() + (specialCityEnabled(env) ? " AND " + SPECIAL_CITY_CLEAR : "");
  const debit = env.DB.prepare(sql).bind(
    spec.wood,
    spec.stone,
    spec.iron,
    kingdomId,
    spec.wood,
    spec.stone,
    spec.iron,
    spec.minCastleLevel,
    kingdomId,
    type,
    countLimit,
    kingdomId,
    x + spec.width,
    x,
    z + spec.height,
    z,
    kingdomId,
    x + spec.width,
    x,
    z + spec.height,
    z,
    ...specialCityEnabled(env) ? [kingdomId, x + spec.width, x, z + spec.height, z] : []
  );
  const place = env.DB.prepare("INSERT INTO city_defenses(kingdom_id,defense_type,grid_x,grid_z,width,height) SELECT ?,?,?,?,?,? WHERE changes()=1").bind(kingdomId, type, x, z, spec.width, spec.height);
  const ledger = env.DB.prepare(
    "INSERT INTO resource_ledger(kingdom_id,resource,amount,reason) SELECT ?,'wood',?,'defesa posicionada' WHERE changes()=1 UNION ALL SELECT ?,'stone',?,'defesa posicionada' WHERE changes()=1 UNION ALL SELECT ?,'iron',?,'defesa posicionada' WHERE changes()=1"
  ).bind(kingdomId, -spec.wood, kingdomId, -spec.stone, kingdomId, -spec.iron);
  const result = await env.DB.batch([debit, place, ledger]);
  if (Number(result[0]?.meta?.changes) !== 1 || Number(result[1]?.meta?.changes) !== 1)
    return { ok: false, status: 409, error: "Posi\xE7\xE3o ocupada, limite atingido ou recursos insuficientes." };
  return { ok: true, type, gridX: x, gridZ: z, spent: { wood: spec.wood, stone: spec.stone, iron: spec.iron } };
}
async function movePlacedDefense(env, kingdomId, body) {
  const id = body?.defenseId, x = body?.gridX, z = body?.gridZ;
  if (!Number.isSafeInteger(id) || id < 1) return { ok: false, status: 400, error: "Identificador de defesa inv\xE1lido." };
  const defense = await env.DB.prepare("SELECT defense_type,grid_x,grid_z FROM city_defenses WHERE id=? AND kingdom_id=?").bind(id, kingdomId).first();
  if (!defense) return { ok: false, status: 404, error: "Defesa n\xE3o encontrada." };
  const spec = DEFENSE_CATALOG[defense.defense_type];
  if (!spec || !locationBounds(x, z, spec)) return { ok: false, status: 400, error: "Posi\xE7\xE3o inv\xE1lida." };
  const sql = "UPDATE city_defenses SET grid_x=?,grid_z=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND kingdom_id=? AND grid_x=? AND grid_z=? AND " + occupiedBuilding + " AND " + occupiedDefense(true) + (specialCityEnabled(env) ? " AND " + SPECIAL_CITY_CLEAR : "");
  const moved = await env.DB.prepare(sql).bind(
    x,
    z,
    id,
    kingdomId,
    defense.grid_x,
    defense.grid_z,
    kingdomId,
    x + spec.width,
    x,
    z + spec.height,
    z,
    kingdomId,
    id,
    x + spec.width,
    x,
    z + spec.height,
    z,
    ...specialCityEnabled(env) ? [kingdomId, x + spec.width, x, z + spec.height, z] : []
  ).run();
  if (Number(moved?.meta?.changes) !== 1) return { ok: false, status: 409, error: "Defesa alterada ou posi\xE7\xE3o ocupada." };
  return { ok: true, id, gridX: x, gridZ: z };
}
function defensePowerFromRows(rows2 = []) {
  return rows2.reduce((total, row) => total + (DEFENSE_CATALOG[row.defense_type]?.power || 0) * Math.max(1, Number(row.level) || 1), 0);
}

// player-progression-4x.js
var PLAYER_MAX_LEVEL = 80;
function requiredXpForLevel(level3) {
  if (!Number.isSafeInteger(level3) || level3 < 1 || level3 > PLAYER_MAX_LEVEL) throw new RangeError("N\xEDvel de progress\xE3o inv\xE1lido.");
  return 30 * (level3 - 1) * (level3 - 1);
}
function progressionFromXp(value = 0) {
  const xp = Math.max(0, Math.floor(Number.isFinite(Number(value)) ? Number(value) : 0));
  let level3 = 1;
  while (level3 < PLAYER_MAX_LEVEL && xp >= requiredXpForLevel(level3 + 1)) level3++;
  return Object.freeze({
    level: level3,
    phase: "P" + (Math.floor((level3 - 1) / 10) + 1),
    phaseNumber: Math.floor((level3 - 1) / 10) + 1,
    xp,
    xpAtLevel: requiredXpForLevel(level3),
    xpAtNextLevel: level3 === PLAYER_MAX_LEVEL ? null : requiredXpForLevel(level3 + 1),
    maxLevel: PLAYER_MAX_LEVEL,
    // Prestige existente em kingdoms.prestige é independente; não duplicamos seus multiplicadores.
    bonuses: Object.freeze({ attackPercent: 0, defensePercent: 0, productionPercent: 0 })
  });
}
function queueProgressionXp(queue) {
  if (queue.queue_type === "construction") return Math.min(1e4, 100 * Math.max(1, Number(queue.to_level) || 1));
  if (queue.queue_type === "research") return Math.min(1e4, 75 * Math.max(1, Number(queue.to_level) || 1));
  if (queue.queue_type === "training") return Math.min(1e4, 5 * Math.max(1, Number(queue.quantity) || 1));
  return 0;
}
async function getKingdomProgression(env, kingdomId) {
  await env.DB.prepare("INSERT OR IGNORE INTO kingdom_progression(kingdom_id) VALUES(?)").bind(kingdomId).run();
  const row = await env.DB.prepare("SELECT xp FROM kingdom_progression WHERE kingdom_id=?").bind(kingdomId).first();
  return progressionFromXp(row?.xp || 0);
}
function progressionQueueStatements(env, queue, guard) {
  const xp = queueProgressionXp(queue);
  if (!xp) return [];
  const source = "queue:" + queue.id;
  return [
    env.DB.prepare("INSERT OR IGNORE INTO kingdom_progression(kingdom_id) VALUES(?)").bind(queue.kingdom_id),
    env.DB.prepare("INSERT OR IGNORE INTO progression_xp_ledger(kingdom_id,source_key,xp,reason) SELECT ?,?,?,? WHERE " + guard).bind(queue.kingdom_id, source, xp, queue.queue_type, queue.id, queue.completionToken),
    env.DB.prepare("UPDATE kingdom_progression SET xp=MIN(100000000,xp+?),updated_at=CURRENT_TIMESTAMP WHERE kingdom_id=? AND changes()=1").bind(xp, queue.kingdom_id)
  ];
}

// hero-assignments-4x.js
var HERO_4X_SLOTS = Object.freeze({
  "industry:mill": Object.freeze({ label: "Moinho", types: Object.freeze(["suporte"]) }),
  "defense:tower": Object.freeze({ label: "Torres do reino", types: Object.freeze(["arqueiro", "infantaria"]) })
});
var heroLevel = (value) => Number.isSafeInteger(Number(value)) ? Math.max(1, Math.min(100, Number(value))) : 1;
function millHeroMultiplier(level3) {
  return level3 == null ? 1 : 1 + Math.min(0.15, (5 + 0.5 * heroLevel(level3)) / 100);
}
function towerHeroMultiplier(level3) {
  return level3 == null ? 1 : 1 + Math.min(0.2, (10 + 0.5 * heroLevel(level3)) / 100);
}
async function assigned4xHeroLevel(env, kingdomId, slot) {
  if (!Object.hasOwn(HERO_4X_SLOTS, slot)) return null;
  const row = await env.DB.prepare(
    "SELECT hi.level FROM heroes h JOIN hero_inventory hi ON hi.kingdom_id=h.kingdom_id AND hi.hero_key=h.hero_key WHERE h.kingdom_id=? AND h.assigned_to=? ORDER BY h.id LIMIT 1"
  ).bind(kingdomId, slot).first();
  return row ? heroLevel(row.level) : null;
}
async function assign4xHero(env, kingdomId, heroKey, slot, heroType) {
  if (!Object.hasOwn(HERO_4X_SLOTS, slot) || !HERO_4X_SLOTS[slot].types.includes(heroType))
    return { ok: false, status: 400, error: "Her\xF3i sem especialidade para este posto 4X." };
  if (typeof heroKey !== "string" || heroKey.length < 1 || heroKey.length > 100 || !/^[a-z0-9_-]+$/.test(heroKey))
    return { ok: false, status: 400, error: "Identificador de her\xF3i inv\xE1lido." };
  const facility = slot === "industry:mill" ? " AND EXISTS(SELECT 1 FROM kingdom_buildings WHERE kingdom_id=? AND building_type='farm') AND EXISTS(SELECT 1 FROM intermediate_resources WHERE kingdom_id=?)" : " AND EXISTS(SELECT 1 FROM city_defenses WHERE kingdom_id=? AND defense_type='tower')";
  const params = slot === "industry:mill" ? [kingdomId, kingdomId] : [kingdomId];
  const statement = env.DB.prepare(
    "UPDATE heroes SET assigned_to=? WHERE kingdom_id=? AND hero_key=? AND EXISTS(SELECT 1 FROM hero_inventory hi WHERE hi.kingdom_id=heroes.kingdom_id AND hi.hero_key=heroes.hero_key) AND NOT EXISTS(SELECT 1 FROM heroes occupied WHERE occupied.kingdom_id=? AND occupied.assigned_to=? AND occupied.hero_key<>?) " + facility
  ).bind(slot, kingdomId, heroKey, kingdomId, slot, heroKey, ...params);
  const result = await statement.run();
  return Number(result?.meta?.changes) === 1 ? { ok: true, heroKey, slot } : { ok: false, status: 409, error: "Posto ocupado, edif\xEDcio indispon\xEDvel ou her\xF3i n\xE3o pertence ao reino." };
}
async function unassign4xHero(env, kingdomId, heroKey) {
  if (typeof heroKey !== "string" || heroKey.length < 1 || heroKey.length > 100)
    return { ok: false, status: 400, error: "Identificador de her\xF3i inv\xE1lido." };
  const result = await env.DB.prepare(
    "UPDATE heroes SET assigned_to=NULL WHERE kingdom_id=? AND hero_key=? AND assigned_to IN ('industry:mill','defense:tower')"
  ).bind(kingdomId, heroKey).run();
  return Number(result?.meta?.changes) === 1 ? { ok: true, heroKey } : { ok: false, status: 409, error: "Her\xF3i n\xE3o est\xE1 alocado a um posto 4X deste reino." };
}

// email-system.js
var EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/u;
var MAX_ATTEMPTS = 3;
var RETRY_SECONDS = 15 * 60;
function json2(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}
function htmlPage(title, message, status = 200) {
  const safeTitle = escapeHtml(title);
  const safeMessage = escapeHtml(message);
  return new Response(
    '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + safeTitle + '</title><body style="margin:0;background:#100b08;color:#eee5d5;font:16px Georgia,serif;display:grid;min-height:100vh;place-items:center"><main style="max-width:560px;margin:24px;padding:28px;border:1px solid #8b6f47;border-radius:16px;background:#24170f"><h1 style="color:#ffd700">' + safeTitle + "</h1><p>" + safeMessage + '</p><a style="color:#ffd700" href="/">Voltar ao Clash of Izzy</a></main></body></html>',
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } }
  );
}
function render(template, variables, html = false) {
  return String(template ?? "").replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (_match, key) => {
    const raw = variables[key] === void 0 || variables[key] === null ? "" : String(variables[key]);
    return html ? escapeHtml(raw) : raw.replace(/[\r\n]+/g, " ").slice(0, 500);
  });
}
function base64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
function getFrontendUrl(env) {
  try {
    const url = new URL(String(env.FRONTEND_URL || ""));
    if (url.protocol !== "https:" && !(env.ENVIRONMENT === "development" && url.protocol === "http:")) return null;
    if (url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}
async function sendResend(env, message) {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) throw new Error("email_provider_not_configured");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Authorization": "Bearer " + env.RESEND_API_KEY,
      "Content-Type": "application/json",
      "Idempotency-Key": String(message.idempotencyKey).slice(0, 200)
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [message.to],
      subject: String(message.subject).replace(/[\r\n]+/g, " ").slice(0, 180),
      html: message.html,
      text: message.text
    })
  });
  if (!response.ok) throw new Error("resend_http_" + response.status);
  let payload = {};
  try {
    payload = await response.json();
  } catch {
  }
  return { id: typeof payload.id === "string" ? payload.id.slice(0, 200) : null };
}
async function requestEmailVerification(env, externalPlayerId, rawEmail) {
  const email = String(rawEmail ?? "").trim().toLowerCase();
  if (email.length > 254 || !EMAIL_REGEX.test(email)) {
    return json2({ error: "Informe um endere\xE7o de e-mail v\xE1lido." }, 400);
  }
  const frontendUrl = getFrontendUrl(env);
  if (!frontendUrl || !env.RESEND_API_KEY || !env.EMAIL_FROM) {
    return json2({ error: "O servi\xE7o de e-mail ainda n\xE3o est\xE1 configurado no servidor." }, 503);
  }
  const player = await env.DB.prepare("SELECT id FROM players WHERE player_id=?").bind(externalPlayerId).first();
  if (!player) return json2({ error: "Jogador n\xE3o encontrado." }, 404);
  const existing = await env.DB.prepare(
    "SELECT email,email_verified_at FROM player_email_contacts WHERE player_id=?"
  ).bind(player.id).first();
  if (existing && existing.email.toLowerCase() === email && existing.email_verified_at) {
    return json2({ success: true, alreadyVerified: true });
  }
  const token = base64Url(crypto.getRandomValues(new Uint8Array(32)));
  const tokenHash = await sha256Hex(token);
  const now = Math.floor(Date.now() / 1e3);
  try {
    await env.DB.prepare(
      "INSERT INTO player_email_contacts (player_id,email,email_verified_at,verification_token_hash,verification_expires_at,updated_at) VALUES (?,?,NULL,?,?,?) ON CONFLICT(player_id) DO UPDATE SET email=excluded.email,email_verified_at=NULL,verification_token_hash=excluded.verification_token_hash,verification_expires_at=excluded.verification_expires_at,marketing_opt_in=CASE WHEN player_email_contacts.email<>excluded.email THEN 0 ELSE player_email_contacts.marketing_opt_in END,event_alerts_opt_in=CASE WHEN player_email_contacts.email<>excluded.email THEN 0 ELSE player_email_contacts.event_alerts_opt_in END,attack_alerts_opt_in=CASE WHEN player_email_contacts.email<>excluded.email THEN 0 ELSE player_email_contacts.attack_alerts_opt_in END,updated_at=excluded.updated_at"
    ).bind(player.id, email, tokenHash, now + 1800, now).run();
  } catch (error) {
    if (String(error?.message || error).toLowerCase().includes("unique")) {
      return json2({ error: "Este endere\xE7o j\xE1 est\xE1 vinculado a outra conta." }, 409);
    }
    throw error;
  }
  const verifyUrl = new URL("/api/email/verify", frontendUrl);
  verifyUrl.searchParams.set("token", token);
  const link = escapeHtml(verifyUrl.href);
  const html = '<div style="background:#1a0f08;color:#e0d5c0;padding:28px;font-family:Georgia,serif"><h1 style="color:#ffd700">Confirme seu e-mail</h1><p>Confirme que este endere\xE7o pertence a voc\xEA para receber notifica\xE7\xF5es opcionais do Clash of Izzy.</p><p><a style="display:inline-block;background:#4a7c3a;color:#fff;padding:12px 18px;border-radius:8px" href="' + link + '">Confirmar endere\xE7o</a></p><p>O link expira em 30 minutos. Se voc\xEA n\xE3o solicitou esta confirma\xE7\xE3o, ignore esta mensagem.</p></div>';
  try {
    await sendResend(env, {
      to: email,
      subject: "Confirme seu e-mail \u2014 Clash of Izzy",
      html,
      text: "Confirme seu endere\xE7o de e-mail no Clash of Izzy: " + verifyUrl.href + "\nO link expira em 30 minutos.",
      idempotencyKey: "verify-" + tokenHash.slice(0, 40)
    });
  } catch (error) {
    await env.DB.prepare(
      "UPDATE player_email_contacts SET verification_token_hash=NULL,verification_expires_at=NULL,updated_at=? WHERE player_id=? AND verification_token_hash=?"
    ).bind(now, player.id, tokenHash).run();
    console.error("email_verification_delivery_failed", String(error?.message || error));
    return json2({ error: "N\xE3o foi poss\xEDvel enviar a confirma\xE7\xE3o. Tente novamente mais tarde." }, 503);
  }
  return json2({ success: true, verificationSent: true, expiresInSeconds: 1800 }, 202);
}
async function verifyEmailToken(env, rawToken) {
  const token = String(rawToken ?? "");
  if (!/^[A-Za-z0-9_-]{40,64}$/.test(token)) {
    return htmlPage("Link inv\xE1lido", "Solicite uma nova confirma\xE7\xE3o nas configura\xE7\xF5es do jogo.", 400);
  }
  const tokenHash = await sha256Hex(token);
  const now = Math.floor(Date.now() / 1e3);
  const contact = await env.DB.prepare(
    "SELECT player_id FROM player_email_contacts WHERE verification_token_hash=? AND verification_expires_at>?"
  ).bind(tokenHash, now).first();
  if (!contact) return htmlPage("Link expirado ou inv\xE1lido", "Solicite uma nova confirma\xE7\xE3o nas configura\xE7\xF5es do jogo.", 410);
  const updated = await env.DB.prepare(
    "UPDATE player_email_contacts SET email_verified_at=?,verification_token_hash=NULL,verification_expires_at=NULL,updated_at=? WHERE player_id=? AND verification_token_hash=? AND verification_expires_at>?"
  ).bind(now, now, contact.player_id, tokenHash, now).run();
  if (!updated.meta?.changes) return htmlPage("Link j\xE1 utilizado", "Este link j\xE1 foi utilizado ou expirou.", 409);
  return htmlPage("E-mail confirmado", "Seu endere\xE7o foi confirmado. Agora voc\xEA pode ativar os tipos de notifica\xE7\xE3o desejados nas configura\xE7\xF5es do jogo.");
}
async function getInternalPlayerId(env, externalPlayerId) {
  const player = await env.DB.prepare("SELECT id FROM players WHERE player_id=?").bind(externalPlayerId).first();
  return player?.id ?? null;
}
function maskEmail(email) {
  const parts = String(email || "").split("@");
  if (parts.length !== 2) return "";
  return parts[0].slice(0, 1) + "***@" + parts[1];
}
async function getEmailPreferences(env, externalPlayerId) {
  const playerId = await getInternalPlayerId(env, externalPlayerId);
  if (!playerId) return json2({ error: "Jogador n\xE3o encontrado." }, 404);
  const row = await env.DB.prepare(
    "SELECT email,email_verified_at,marketing_opt_in,event_alerts_opt_in,attack_alerts_opt_in FROM player_email_contacts WHERE player_id=?"
  ).bind(playerId).first();
  return json2({
    configured: Boolean(row),
    emailVerified: Boolean(row?.email_verified_at),
    maskedEmail: row ? maskEmail(row.email) : null,
    preferences: {
      marketing: Boolean(row?.marketing_opt_in),
      events: Boolean(row?.event_alerts_opt_in),
      attackAlerts: Boolean(row?.attack_alerts_opt_in)
    }
  });
}
async function updateEmailPreferences(env, externalPlayerId, preferences) {
  const playerId = await getInternalPlayerId(env, externalPlayerId);
  if (!playerId) return json2({ error: "Jogador n\xE3o encontrado." }, 404);
  const row = await env.DB.prepare(
    "SELECT email_verified_at FROM player_email_contacts WHERE player_id=?"
  ).bind(playerId).first();
  if (!row?.email_verified_at) {
    return json2({ error: "Confirme um endere\xE7o de e-mail antes de alterar as prefer\xEAncias." }, 409);
  }
  const fields = [
    ["marketing", "marketing_opt_in"],
    ["events", "event_alerts_opt_in"],
    ["attackAlerts", "attack_alerts_opt_in"]
  ];
  if (fields.some(([key]) => typeof preferences?.[key] !== "boolean")) {
    return json2({ error: "Informe marketing, events e attackAlerts como true ou false." }, 400);
  }
  await env.DB.prepare(
    "UPDATE player_email_contacts SET marketing_opt_in=?,event_alerts_opt_in=?,attack_alerts_opt_in=?,updated_at=? WHERE player_id=? AND email_verified_at IS NOT NULL"
  ).bind(
    preferences.marketing ? 1 : 0,
    preferences.events ? 1 : 0,
    preferences.attackAlerts ? 1 : 0,
    Math.floor(Date.now() / 1e3),
    playerId
  ).run();
  return json2({ success: true });
}
async function getEmailHistory(env, externalPlayerId) {
  const playerId = await getInternalPlayerId(env, externalPlayerId);
  if (!playerId) return json2({ error: "Jogador n\xE3o encontrado." }, 404);
  const rows2 = await env.DB.prepare(
    "SELECT id,template_id,subject,status,sent_at FROM email_history WHERE player_id=? ORDER BY sent_at DESC,id DESC LIMIT 50"
  ).bind(playerId).all();
  return json2({ history: rows2.results || [] });
}
async function queueEmailForInternalPlayer(env, internalPlayerId, templateId, variables, options = {}) {
  const category = options.category || "transactional";
  const idempotencyKey = String(options.idempotencyKey || "").slice(0, 180);
  if (!Number.isSafeInteger(Number(internalPlayerId)) || Number(internalPlayerId) < 1 || !["transactional", "events", "attack_alerts", "marketing"].includes(category) || !/^[A-Za-z0-9:_-]{8,180}$/.test(idempotencyKey)) {
    return { success: false, reason: "invalid_request" };
  }
  const [contact, template] = await Promise.all([
    env.DB.prepare(
      "SELECT email,email_verified_at,marketing_opt_in,event_alerts_opt_in,attack_alerts_opt_in FROM player_email_contacts WHERE player_id=?"
    ).bind(Number(internalPlayerId)).first(),
    env.DB.prepare(
      "SELECT id FROM email_templates WHERE id=? AND active=1"
    ).bind(templateId).first()
  ]);
  if (!contact?.email_verified_at) return { success: false, reason: "email_not_verified" };
  if (!template) return { success: false, reason: "template_unavailable" };
  const preferenceColumn = {
    events: "event_alerts_opt_in",
    attack_alerts: "attack_alerts_opt_in",
    marketing: "marketing_opt_in"
  }[category];
  if (preferenceColumn && Number(contact[preferenceColumn]) !== 1) {
    return { success: false, reason: "preference_disabled" };
  }
  const safeVariables = JSON.stringify(variables && typeof variables === "object" ? variables : {});
  if (safeVariables.length > 8192) return { success: false, reason: "variables_too_large" };
  const inserted = await env.DB.prepare(
    "INSERT OR IGNORE INTO email_queue (player_id,recipient_email,template_id,category,variables_json,idempotency_key) VALUES (?,?,?,?,?,?)"
  ).bind(Number(internalPlayerId), contact.email, templateId, category, safeVariables, idempotencyKey).run();
  return { success: true, queued: Number(inserted.meta?.changes || 0) === 1 };
}
async function processEmailQueue(env, batchSize = 10) {
  if (!env.DB || !env.RESEND_API_KEY || !env.EMAIL_FROM) return { processed: 0, skipped: true };
  const now = Math.floor(Date.now() / 1e3);
  const limit = Math.max(1, Math.min(25, Math.floor(Number(batchSize) || 10)));
  await env.DB.prepare(
    "UPDATE email_queue SET status='pending',locked_at=NULL,scheduled_at=MIN(scheduled_at,?) WHERE status='sending' AND locked_at<? AND attempts<3"
  ).bind(now, now - 900).run();
  await env.DB.prepare(
    "UPDATE email_queue SET status='failed',locked_at=NULL,last_error='delivery_attempts_exhausted' WHERE status='sending' AND locked_at<? AND attempts>=3"
  ).bind(now - 900).run();
  const pending = await env.DB.prepare(
    "SELECT id FROM email_queue WHERE status='pending' AND scheduled_at<=? AND attempts<3 ORDER BY scheduled_at,id LIMIT ?"
  ).bind(now, limit).all();
  let processed = 0;
  for (const item of pending.results || []) {
    const claimed = await env.DB.prepare(
      "UPDATE email_queue SET status='sending',locked_at=?,attempts=attempts+1 WHERE id=? AND status='pending' AND scheduled_at<=? AND attempts<3"
    ).bind(now, item.id, now).run();
    if (!claimed.meta?.changes) continue;
    const current = await env.DB.prepare(
      "SELECT q.*,t.subject,t.html_template,t.text_template,c.email,c.email_verified_at,c.marketing_opt_in,c.event_alerts_opt_in,c.attack_alerts_opt_in FROM email_queue q JOIN email_templates t ON t.id=q.template_id LEFT JOIN player_email_contacts c ON c.player_id=q.player_id WHERE q.id=? AND q.status='sending'"
    ).bind(item.id).first();
    if (!current) continue;
    const prefAllowed = current.category === "transactional" || current.category === "events" && Number(current.event_alerts_opt_in) === 1 || current.category === "attack_alerts" && Number(current.attack_alerts_opt_in) === 1 || current.category === "marketing" && Number(current.marketing_opt_in) === 1;
    if (!current.email_verified_at || !prefAllowed || String(current.recipient_email).toLowerCase() !== String(current.email || "").toLowerCase()) {
      await env.DB.prepare(
        "UPDATE email_queue SET status='failed',locked_at=NULL,last_error='recipient_unverified_or_opted_out' WHERE id=? AND status='sending'"
      ).bind(item.id).run();
      processed += 1;
      continue;
    }
    try {
      const variables = JSON.parse(current.variables_json || "{}");
      const subject = render(current.subject, variables, false);
      const html = render(current.html_template, variables, true);
      const text = render(current.text_template, variables, false);
      const providerResult = await sendResend(env, {
        to: current.recipient_email,
        subject,
        html,
        text,
        idempotencyKey: current.idempotency_key
      });
      const sentAt = Math.floor(Date.now() / 1e3);
      await env.DB.batch([
        env.DB.prepare(
          "UPDATE email_queue SET status='sent',sent_at=?,locked_at=NULL,last_error=NULL WHERE id=? AND status='sending'"
        ).bind(sentAt, item.id),
        env.DB.prepare(
          "INSERT INTO email_history (player_id,template_id,recipient_email,subject,status,provider_message_id,sent_at) SELECT ?,?,?,?,'sent',?,? WHERE EXISTS(SELECT 1 FROM email_queue WHERE id=? AND status='sent' AND sent_at=?)"
        ).bind(
          current.player_id,
          current.template_id,
          current.recipient_email,
          subject,
          providerResult.id,
          sentAt,
          item.id,
          sentAt
        )
      ]);
    } catch (error) {
      const attempts = Number(current.attempts || 0);
      const message = String(error?.message || error).replace(/[^A-Za-z0-9_:-]/g, "_").slice(0, 120);
      if (attempts >= MAX_ATTEMPTS) {
        await env.DB.prepare(
          "UPDATE email_queue SET status='failed',locked_at=NULL,last_error=? WHERE id=? AND status='sending'"
        ).bind(message, item.id).run();
      } else {
        await env.DB.prepare(
          "UPDATE email_queue SET status='pending',locked_at=NULL,scheduled_at=?,last_error=? WHERE id=? AND status='sending'"
        ).bind(now + RETRY_SECONDS, message, item.id).run();
      }
      console.error("email_delivery_failed", item.id, message);
    }
    processed += 1;
  }
  return { processed, skipped: false };
}

// valhalla-config.js
var CONFIG_KEYS = [
  "valhalla_mode_active",
  "valhalla_resource_multiplier",
  "valhalla_speed_multiplier",
  "valhalla_start_time",
  "valhalla_end_time",
  "valhalla_daily_runes_reward"
];
function finiteNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}
function bounded(value, fallback, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, finiteNumber(value, fallback)));
}
function normalizeValhallaConfigRows(rows2 = [], now = Date.now()) {
  const values = new Map((Array.isArray(rows2) ? rows2 : []).map((row) => [
    String(row?.key || ""),
    String(row?.value ?? "")
  ]));
  const startTime = Math.max(0, Math.floor(bounded(values.get("valhalla_start_time"), 0, 0, 4102444800)));
  const endTime = Math.max(0, Math.floor(bounded(values.get("valhalla_end_time"), 0, 0, 4102444800)));
  const currentSeconds = Math.floor(now / 1e3);
  const configuredActive = values.get("valhalla_mode_active") === "1";
  const withinStart = startTime === 0 || currentSeconds >= startTime;
  const beforeEnd = endTime === 0 || currentSeconds < endTime;
  const resourceMultiplier = bounded(values.get("valhalla_resource_multiplier"), 5, 1, 20);
  const speedMultiplier = bounded(values.get("valhalla_speed_multiplier"), 0.2, 0.05, 1);
  const dailyRunesReward = Math.floor(bounded(values.get("valhalla_daily_runes_reward"), 100, 1, 1e5));
  return {
    active: configuredActive && withinStart && beforeEnd,
    resourceMultiplier,
    speedMultiplier,
    startTime,
    endTime,
    dailyRunesReward
  };
}
async function getValhallaConfig(env, now = Date.now()) {
  if (!env?.DB) throw new Error("Banco D1 indispon\xEDvel para ler a configura\xE7\xE3o de Valhalla.");
  const rows2 = await env.DB.prepare(
    "SELECT key,value FROM game_config WHERE key IN (" + CONFIG_KEYS.map(() => "?").join(",") + ")"
  ).bind(...CONFIG_KEYS).all();
  return normalizeValhallaConfigRows(rows2.results || [], now);
}
async function getValhallaMultipliers(env, now = Date.now()) {
  const config = await getValhallaConfig(env, now);
  return {
    active: config.active,
    resource: config.active ? config.resourceMultiplier : 1,
    speed: config.active ? config.speedMultiplier : 1
  };
}
function scaleValhallaDurationSeconds(baseSeconds, multipliers) {
  const base = Math.max(1, Math.floor(finiteNumber(baseSeconds, 1)));
  if (!multipliers?.active) return base;
  const speed = bounded(multipliers.speed, 1, 0.05, 1);
  return Math.max(10, Math.floor(base * speed));
}
async function handleValhallaConfig(_request, env) {
  try {
    const config = await getValhallaConfig(env);
    return new Response(JSON.stringify(config), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      }
    });
  } catch (error) {
    console.error("[VALHALLA CONFIG ERROR]", String(error?.message || error));
    return new Response(JSON.stringify({ error: "Erro ao carregar configura\xE7\xF5es de Valhalla." }), {
      status: 503,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      }
    });
  }
}

// valhalla-shop.js
var json3 = (data, status = 200) => Response.json(data, {
  status,
  headers: {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  }
});
function parseReward(raw) {
  try {
    const value = JSON.parse(String(raw || "{}"));
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}
function isSafeCount(value, maximum = 1e6) {
  return Number.isSafeInteger(value) && value > 0 && value <= maximum;
}
async function findKingdom(env, publicPlayerId) {
  return env.DB.prepare(
    "SELECT k.id,k.kingdom_name,k.destiny_runes,k.valhalla_rank,k.valhalla_title FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?"
  ).bind(publicPlayerId).first();
}
async function getCatalog(env, playerId) {
  const config = await getValhallaMultipliers(env);
  if (!config.active) {
    return json3({
      active: false,
      message: "A Ascens\xE3o de Valhalla n\xE3o est\xE1 ativa."
    });
  }
  const kingdom = await findKingdom(env, playerId);
  if (!kingdom) return json3({ error: "Reino n\xE3o encontrado." }, 404);
  const now = Math.floor(Date.now() / 1e3);
  const result = await env.DB.prepare(
    "SELECT c.id,c.name,c.description,c.category,c.cost_runes,c.stock_limit,c.is_featured,CASE WHEN c.stock_limit=-1 THEN -1 ELSE MAX(0,c.stock_limit-(SELECT COUNT(*) FROM valhalla_purchases vp WHERE vp.kingdom_id=? AND vp.catalog_id=c.id)) END AS remaining_stock,(SELECT COUNT(*) FROM valhalla_purchases vp WHERE vp.kingdom_id=? AND vp.catalog_id=c.id) AS purchased_count FROM valhalla_catalog c WHERE c.active=1 AND (c.available_from=0 OR c.available_from<=?) AND (c.available_until=0 OR c.available_until>=?) ORDER BY c.is_featured DESC,c.cost_runes ASC,c.name ASC"
  ).bind(kingdom.id, kingdom.id, now, now).all();
  return json3({
    active: true,
    player_runes: Number(kingdom.destiny_runes || 0),
    player_rank: Number(kingdom.valhalla_rank || 0),
    kingdom_name: kingdom.kingdom_name,
    catalog: result.results || []
  });
}
async function validateReward(env, item, reward) {
  if (!reward) return { error: "A recompensa deste item est\xE1 inv\xE1lida." };
  if (item.category === "troop_pack") {
    if (!reward.troops || typeof reward.troops !== "object" || Array.isArray(reward.troops)) {
      return { error: "Pacote de tropas inv\xE1lido." };
    }
    const entries = Object.entries(reward.troops);
    if (!entries.length || entries.length > 8) return { error: "Pacote de tropas inv\xE1lido." };
    const troopRows = await env.DB.prepare(
      "SELECT id FROM valhalla_troop_catalog WHERE active=1 AND id IN (" + entries.map(() => "?").join(",") + ")"
    ).bind(...entries.map(([key]) => key)).all();
    const allowed = new Set((troopRows.results || []).map((row) => row.id));
    for (const [unit, count] of entries) {
      if (!allowed.has(unit) || !isSafeCount(count)) {
        return { error: "O pacote cont\xE9m uma unidade ou quantidade inv\xE1lida." };
      }
    }
    return { delivery: { type: "troops", entries } };
  }
  if (item.category === "hero") {
    const heroKey = String(reward.hero || "");
    const level3 = Number(reward.level ?? 1);
    if (!/^[a-z0-9_]{2,64}$/.test(heroKey) || !Number.isSafeInteger(level3) || level3 < 1 || level3 > 100) {
      return { error: "Recompensa de her\xF3i inv\xE1lida." };
    }
    const hero = await env.DB.prepare(
      "SELECT hero_key,hero_name,rarity,base_level FROM valhalla_hero_catalog WHERE hero_key=? AND active=1"
    ).bind(heroKey).first();
    if (!hero) return { error: "Her\xF3i sazonal n\xE3o est\xE1 dispon\xEDvel no cat\xE1logo." };
    return { delivery: { type: "hero", hero, level: Math.max(level3, Number(hero.base_level || 1)) } };
  }
  if (item.category === "cosmetic") {
    const cosmeticId = String(reward.cosmetic || "");
    if (!/^[a-zA-Z0-9_-]{2,80}$/.test(cosmeticId)) {
      return { error: "Cosm\xE9tico inv\xE1lido." };
    }
    return { delivery: { type: "cosmetic", cosmeticId, appliesTo: String(reward.applies_to || "kingdom").slice(0, 40) } };
  }
  if (item.category === "title") {
    const title = String(reward.title || "");
    if (!/^[a-zA-Z0-9_-]{2,80}$/.test(title)) return { error: "T\xEDtulo sazonal inv\xE1lido." };
    return { delivery: { type: "title", title } };
  }
  if (item.category === "buff") {
    const buffKey = String(reward.buff || "");
    const multiplier = Number(reward.multiplier);
    const durationHours = Number(reward.duration_hours);
    const allowedBuffs = /* @__PURE__ */ new Set(["attack_power", "build_speed", "resource_production"]);
    if (!allowedBuffs.has(buffKey) || !Number.isFinite(multiplier) || multiplier <= 1 || multiplier > 5 || !Number.isSafeInteger(durationHours) || durationHours < 1 || durationHours > 168) {
      return { error: "Configura\xE7\xE3o do b\xF4nus tempor\xE1rio inv\xE1lida." };
    }
    return { delivery: { type: "buff", buffKey, multiplier, durationHours } };
  }
  return { error: "Categoria de recompensa n\xE3o suportada." };
}
async function getPurchaseFailure(env, kingdomId, item) {
  const [kingdom, stock] = await Promise.all([
    env.DB.prepare("SELECT destiny_runes FROM kingdoms WHERE id=?").bind(kingdomId).first(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM valhalla_purchases WHERE kingdom_id=? AND catalog_id=?").bind(kingdomId, item.id).first()
  ]);
  if (!kingdom) return json3({ error: "Reino n\xE3o encontrado." }, 404);
  const balance = Number(kingdom.destiny_runes || 0);
  if (balance < Number(item.cost_runes)) {
    return json3({
      error: "Runas do Destino insuficientes.",
      required: Number(item.cost_runes),
      available: balance
    }, 402);
  }
  if (Number(item.stock_limit) !== -1 && Number(stock?.count || 0) >= Number(item.stock_limit)) {
    return json3({
      error: "Limite de compras atingido para este item.",
      limit: Number(item.stock_limit),
      purchased: Number(stock?.count || 0)
    }, 409);
  }
  return json3({ error: "N\xE3o foi poss\xEDvel confirmar a compra. Atualize o cat\xE1logo e tente novamente." }, 409);
}
async function getExistingRequest(env, requestKey) {
  return env.DB.prepare(
    "SELECT id,kingdom_id,catalog_id,cost_runes,reward_json,request_key,purchased_at FROM valhalla_purchases WHERE request_key=?"
  ).bind(requestKey).first();
}
async function replayPurchase(env, existing, kingdomId, catalogId) {
  if (Number(existing.kingdom_id) !== Number(kingdomId) || existing.catalog_id !== catalogId) {
    return json3({ error: "request_key j\xE1 utilizado em outra compra." }, 409);
  }
  const kingdom = await env.DB.prepare("SELECT destiny_runes FROM kingdoms WHERE id=?").bind(kingdomId).first();
  return json3({
    success: true,
    replayed: true,
    message: "Esta compra j\xE1 foi processada anteriormente.",
    purchase_id: existing.id,
    new_runes_balance: Number(kingdom?.destiny_runes || 0),
    reward: parseReward(existing.reward_json)
  });
}
function buildDeliveryStatements(env, delivery, kingdomId, purchaseKey, purchaseIdKey) {
  const statements = [];
  if (delivery.type === "troops") {
    for (const [unit, quantity] of delivery.entries) {
      statements.push(env.DB.prepare(
        "INSERT INTO valhalla_troops(kingdom_id,unit_type,quantity,wounded,updated_at) SELECT ?,?,?,0,unixepoch() WHERE changes()>0 ON CONFLICT(kingdom_id,unit_type) DO UPDATE SET quantity=valhalla_troops.quantity+excluded.quantity,updated_at=unixepoch()"
      ).bind(kingdomId, unit, quantity));
    }
  } else if (delivery.type === "hero") {
    const rarity = delivery.hero.rarity === "mythic" ? "purple" : "purple";
    statements.push(env.DB.prepare(
      "INSERT INTO hero_inventory(kingdom_id,hero_key,rarity,level,experience) SELECT ?,?,?,?,0 WHERE changes()>0"
    ).bind(kingdomId, delivery.hero.hero_key, rarity, delivery.level));
    statements.push(env.DB.prepare(
      "INSERT INTO heroes(kingdom_id,hero_key,hero_name,level,experience,rarity) SELECT ?,?,?,?,?,? WHERE changes()>0"
    ).bind(
      kingdomId,
      delivery.hero.hero_key,
      delivery.hero.hero_name,
      delivery.level,
      0,
      delivery.hero.rarity
    ));
    statements.push(env.DB.prepare(
      "INSERT INTO hero_summon_history(kingdom_id,hero_key,rarity,result_type) SELECT ?,?,?, 'valhalla_shop' WHERE changes()>0"
    ).bind(kingdomId, delivery.hero.hero_key, delivery.hero.rarity));
  } else if (delivery.type === "cosmetic") {
    statements.push(env.DB.prepare(
      "INSERT INTO kingdom_cosmetics(kingdom_id,item_id,kind) SELECT ?,?,'valhalla_skin' WHERE changes()>0"
    ).bind(kingdomId, delivery.cosmeticId));
  } else if (delivery.type === "title") {
    statements.push(env.DB.prepare(
      "INSERT INTO kingdom_cosmetics(kingdom_id,item_id,kind) SELECT ?,?,'valhalla_title' WHERE changes()>0"
    ).bind(kingdomId, delivery.title));
    statements.push(env.DB.prepare(
      "UPDATE kingdoms SET valhalla_title=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND changes()>0"
    ).bind(delivery.title, kingdomId));
  } else if (delivery.type === "buff") {
    statements.push(env.DB.prepare(
      "INSERT INTO valhalla_buffs(kingdom_id,buff_key,multiplier,starts_at,expires_at,purchase_id) SELECT ?,?,?,unixepoch(),unixepoch()+?,(SELECT id FROM valhalla_purchases WHERE request_key=?) WHERE changes()>0"
    ).bind(
      kingdomId,
      delivery.buffKey,
      delivery.multiplier,
      delivery.durationHours * 3600,
      purchaseKey
    ));
  }
  statements.push(env.DB.prepare(
    "INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0"
  ).bind(
    kingdomId,
    "valhalla_shop_purchase",
    JSON.stringify({ request_key: purchaseKey, purchase_idempotency_key: purchaseIdKey, reward_type: delivery.type })
  ));
  return statements;
}
async function buyItem(env, playerId, body) {
  const catalogId = String(body.catalog_id || "").trim();
  const requestKey = String(body.request_key || "").trim();
  if (!/^[a-zA-Z0-9_-]{2,80}$/.test(catalogId)) {
    return json3({ error: "catalog_id obrigat\xF3rio ou inv\xE1lido." }, 400);
  }
  if (!/^[a-zA-Z0-9_-]{16,80}$/.test(requestKey)) {
    return json3({ error: "request_key obrigat\xF3rio (16\u201380 caracteres) para evitar compras duplicadas." }, 400);
  }
  const config = await getValhallaMultipliers(env);
  if (!config.active) return json3({ error: "A Loja de Valhalla n\xE3o est\xE1 ativa." }, 403);
  const kingdom = await findKingdom(env, playerId);
  if (!kingdom) return json3({ error: "Reino n\xE3o encontrado." }, 404);
  const existing = await getExistingRequest(env, requestKey);
  if (existing) return replayPurchase(env, existing, kingdom.id, catalogId);
  const now = Math.floor(Date.now() / 1e3);
  const item = await env.DB.prepare(
    "SELECT id,name,description,category,cost_runes,reward_json,stock_limit,available_from,available_until,is_featured,active FROM valhalla_catalog WHERE id=?"
  ).bind(catalogId).first();
  if (!item || Number(item.active) !== 1) return json3({ error: "Item n\xE3o encontrado ou indispon\xEDvel." }, 404);
  if (Number(item.available_from) > 0 && Number(item.available_from) > now) {
    return json3({ error: "Item ainda n\xE3o est\xE1 dispon\xEDvel." }, 409);
  }
  if (Number(item.available_until) > 0 && Number(item.available_until) < now) {
    return json3({ error: "A disponibilidade deste item terminou." }, 409);
  }
  const reward = parseReward(item.reward_json);
  const validated = await validateReward(env, item, reward);
  if (validated.error) {
    console.error("[VALHALLA SHOP] Recompensa inv\xE1lida no cat\xE1logo:", item.id, validated.error);
    return json3({ error: "A recompensa deste item n\xE3o est\xE1 configurada corretamente." }, 503);
  }
  const delivery = validated.delivery;
  if (delivery.type === "hero") {
    const owned = await env.DB.prepare(
      "SELECT 1 AS found FROM hero_inventory WHERE kingdom_id=? AND hero_key=? UNION ALL SELECT 1 AS found FROM heroes WHERE kingdom_id=? AND hero_key=? LIMIT 1"
    ).bind(kingdom.id, delivery.hero.hero_key, kingdom.id, delivery.hero.hero_key).first();
    if (owned) return json3({ error: "Este reino j\xE1 possui o her\xF3i sazonal." }, 409);
  }
  if (delivery.type === "cosmetic") {
    const owned = await env.DB.prepare(
      "SELECT 1 AS found FROM kingdom_cosmetics WHERE kingdom_id=? AND item_id=?"
    ).bind(kingdom.id, delivery.cosmeticId).first();
    if (owned) return json3({ error: "Este cosm\xE9tico j\xE1 pertence ao reino." }, 409);
  }
  if (delivery.type === "title") {
    const owned = await env.DB.prepare(
      "SELECT 1 AS found FROM kingdom_cosmetics WHERE kingdom_id=? AND item_id=?"
    ).bind(kingdom.id, delivery.title).first();
    if (owned) return json3({ error: "Este t\xEDtulo j\xE1 foi adquirido por este reino." }, 409);
  }
  const purchaseIdempotencyKey = "valhalla-shop:" + requestKey;
  const metadata = JSON.stringify({
    catalog_id: item.id,
    item_name: item.name,
    request_key: requestKey
  });
  const statements = [
    // Purchase is the first conditional write. Every following statement is chained
    // to changes()>0, so retries and failed preconditions cannot deliver rewards.
    env.DB.prepare(
      "INSERT INTO valhalla_purchases(kingdom_id,catalog_id,cost_runes,reward_json,request_key) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM kingdoms WHERE id=? AND destiny_runes>=?) AND EXISTS(SELECT 1 FROM valhalla_catalog WHERE id=? AND active=1 AND (available_from=0 OR available_from<=?) AND (available_until=0 OR available_until>=?)) AND (?=-1 OR (SELECT COUNT(*) FROM valhalla_purchases WHERE kingdom_id=? AND catalog_id=?)<?) AND NOT EXISTS(SELECT 1 FROM valhalla_purchases WHERE request_key=?) AND (?<>'hero' OR NOT EXISTS(SELECT 1 FROM hero_inventory WHERE kingdom_id=? AND hero_key=?)) AND (?<>'hero' OR NOT EXISTS(SELECT 1 FROM heroes WHERE kingdom_id=? AND hero_key=?)) AND (?<>'cosmetic' OR NOT EXISTS(SELECT 1 FROM kingdom_cosmetics WHERE kingdom_id=? AND item_id=?)) AND (?<>'title' OR NOT EXISTS(SELECT 1 FROM kingdom_cosmetics WHERE kingdom_id=? AND item_id=?))"
    ).bind(
      kingdom.id,
      item.id,
      item.cost_runes,
      item.reward_json,
      requestKey,
      kingdom.id,
      item.cost_runes,
      item.id,
      now,
      now,
      item.stock_limit,
      kingdom.id,
      item.id,
      item.stock_limit,
      requestKey,
      item.category,
      kingdom.id,
      delivery.hero?.hero_key || "",
      item.category,
      kingdom.id,
      delivery.hero?.hero_key || "",
      item.category,
      kingdom.id,
      delivery.cosmeticId || "",
      item.category,
      kingdom.id,
      delivery.title || ""
    ),
    env.DB.prepare(
      "UPDATE kingdoms SET destiny_runes=destiny_runes-?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND destiny_runes>=? AND changes()>0"
    ).bind(item.cost_runes, kingdom.id, item.cost_runes),
    env.DB.prepare(
      "INSERT INTO valhalla_rune_ledger(kingdom_id,entry_type,reason,amount,idempotency_key,metadata_json) SELECT ?,'debit','shop_purchase',?,?,? WHERE changes()>0"
    ).bind(kingdom.id, item.cost_runes, purchaseIdempotencyKey, metadata),
    ...buildDeliveryStatements(env, delivery, kingdom.id, requestKey, purchaseIdempotencyKey)
  ];
  let results;
  try {
    results = await env.DB.batch(statements);
  } catch (error) {
    const repeated = await getExistingRequest(env, requestKey);
    if (repeated) return replayPurchase(env, repeated, kingdom.id, catalogId);
    console.error("[VALHALLA SHOP] D1 batch failed:", String(error?.message || error));
    return json3({ error: "Falha ao processar a compra. Nenhuma recompensa foi liberada." }, 500);
  }
  if (!results[0]?.meta?.changes) {
    const repeated = await getExistingRequest(env, requestKey);
    if (repeated) return replayPurchase(env, repeated, kingdom.id, catalogId);
    return await getPurchaseFailure(env, kingdom.id, item);
  }
  if (!results[1]?.meta?.changes || !results[2]?.meta?.changes) {
    console.error("[VALHALLA SHOP] Inconsist\xEAncia em compra encadeada:", requestKey);
    return json3({ error: "A compra n\xE3o foi conclu\xEDda corretamente. Contate o suporte com o protocolo da solicita\xE7\xE3o." }, 500);
  }
  const purchase = await getExistingRequest(env, requestKey);
  const updatedKingdom = await env.DB.prepare(
    "SELECT destiny_runes FROM kingdoms WHERE id=?"
  ).bind(kingdom.id).first();
  return json3({
    success: true,
    replayed: false,
    message: "Compra realizada: " + item.name,
    purchase_id: purchase?.id || null,
    new_runes_balance: Number(updatedKingdom?.destiny_runes || 0),
    reward
  }, 201);
}
async function getHistory(env, playerId) {
  const kingdom = await findKingdom(env, playerId);
  if (!kingdom) return json3({ error: "Reino n\xE3o encontrado." }, 404);
  const result = await env.DB.prepare(
    "SELECT vp.id,vp.catalog_id,vc.name,vc.category,vp.cost_runes,vp.reward_json,vp.purchased_at,vp.request_key FROM valhalla_purchases vp JOIN valhalla_catalog vc ON vc.id=vp.catalog_id WHERE vp.kingdom_id=? ORDER BY vp.purchased_at DESC,vp.id DESC LIMIT 50"
  ).bind(kingdom.id).all();
  return json3({ history: result.results || [] });
}
async function getValhallaBuffMultipliers(env, kingdomId, now = Math.floor(Date.now() / 1e3)) {
  if (!env?.DB || !Number.isSafeInteger(Number(kingdomId)) || Number(kingdomId) <= 0) {
    return { attackPower: 1, buildSpeed: 1, resourceProduction: 1 };
  }
  const rows2 = await env.DB.prepare(
    "SELECT buff_key,MAX(multiplier) AS multiplier FROM valhalla_buffs WHERE kingdom_id=? AND starts_at<=? AND expires_at>? GROUP BY buff_key"
  ).bind(kingdomId, now, now).all();
  const values = Object.fromEntries((rows2.results || []).map((row) => [row.buff_key, Number(row.multiplier) || 1]));
  return {
    attackPower: Math.max(1, Math.min(5, values.attack_power || 1)),
    buildSpeed: Math.max(1, Math.min(5, values.build_speed || 1)),
    resourceProduction: Math.max(1, Math.min(5, values.resource_production || 1))
  };
}
async function handleValhallaShop(request, env, playerId, body = {}) {
  if (!env?.DB) return json3({ error: "Banco D1 indispon\xEDvel." }, 503);
  const path = new URL(request.url).pathname;
  try {
    if (request.method === "GET" && path === "/api/game/valhalla-shop/catalog") {
      return await getCatalog(env, playerId);
    }
    if (request.method === "GET" && path === "/api/game/valhalla-shop/history") {
      return await getHistory(env, playerId);
    }
    if (request.method === "POST" && path === "/api/game/valhalla-shop/buy") {
      return await buyItem(env, playerId, body);
    }
    return json3({ error: "Rota da Loja de Valhalla inv\xE1lida." }, 404);
  } catch (error) {
    console.error("[VALHALLA SHOP ERROR]", String(error?.message || error));
    return json3({ error: "Erro interno na Loja de Valhalla." }, 500);
  }
}

// valhalla-rewards.js
var ACTIVE_KINGDOM_PAGE_SIZE = 10;
var D1_BATCH_KINGDOM_SIZE = 10;
async function distributeValhallaDailyRunes(env, now = /* @__PURE__ */ new Date()) {
  if (!env?.DB) throw new Error("Banco D1 indispon\xEDvel para distribuir Runas do Destino.");
  const instant = now instanceof Date ? now : new Date(now);
  if (!Number.isFinite(instant.getTime())) throw new TypeError("Hor\xE1rio do Cron inv\xE1lido.");
  const config = await getValhallaConfig(env, instant.getTime());
  const rewardDate = instant.toISOString().slice(0, 10);
  if (!config.active || config.dailyRunesReward <= 0) {
    return { active: false, rewardDate, eligible: 0, granted: 0 };
  }
  const cutoff = new Date(instant.getTime() - 24 * 60 * 60 * 1e3).toISOString();
  const nowSeconds = Math.floor(instant.getTime() / 1e3);
  let eligible = 0;
  let granted = 0;
  let pagesProcessed = 0;
  const maxPagesPerScheduledRun = 1;
  while (pagesProcessed < maxPagesPerScheduledRun) {
    const candidates = await env.DB.prepare(
      "SELECT k.id FROM kingdoms k WHERE EXISTS (SELECT 1 FROM analytics_events ae WHERE ae.player_id=k.player_id AND ae.event='kingdom.opened' AND datetime(ae.created_at)>=datetime(?)) AND NOT EXISTS (SELECT 1 FROM valhalla_daily_rewards dr WHERE dr.kingdom_id=k.id AND dr.reward_date=?) ORDER BY k.id LIMIT ?"
    ).bind(cutoff, rewardDate, ACTIVE_KINGDOM_PAGE_SIZE).all();
    const kingdomIds = (candidates.results || []).map((row) => Number(row.id)).filter((id) => Number.isSafeInteger(id) && id > 0);
    if (!kingdomIds.length) break;
    eligible += kingdomIds.length;
    for (let offset = 0; offset < kingdomIds.length; offset += D1_BATCH_KINGDOM_SIZE) {
      const page = kingdomIds.slice(offset, offset + D1_BATCH_KINGDOM_SIZE);
      const statements = [];
      for (const kingdomId of page) {
        const idempotencyKey = "valhalla-daily:" + rewardDate + ":" + kingdomId;
        statements.push(
          env.DB.prepare(
            "INSERT OR IGNORE INTO valhalla_daily_rewards(kingdom_id,reward_date,rune_amount) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM game_config WHERE key='valhalla_mode_active' AND value='1') AND CAST(COALESCE((SELECT value FROM game_config WHERE key='valhalla_start_time'),'0') AS INTEGER)<=? AND (CAST(COALESCE((SELECT value FROM game_config WHERE key='valhalla_end_time'),'0') AS INTEGER)=0 OR CAST((SELECT value FROM game_config WHERE key='valhalla_end_time') AS INTEGER)>?)"
          ).bind(kingdomId, rewardDate, config.dailyRunesReward, nowSeconds, nowSeconds)
        );
        statements.push(
          env.DB.prepare(
            "UPDATE kingdoms SET destiny_runes=destiny_runes+? WHERE id=? AND changes()>0"
          ).bind(config.dailyRunesReward, kingdomId)
        );
        statements.push(
          env.DB.prepare(
            "INSERT INTO valhalla_rune_ledger(kingdom_id,entry_type,reason,amount,idempotency_key,metadata_json) SELECT ?,'credit','daily_reward',?,?,json_object('reward_date',?) WHERE changes()>0"
          ).bind(kingdomId, config.dailyRunesReward, idempotencyKey, rewardDate)
        );
      }
      const results = await env.DB.batch(statements);
      for (let index = 2; index < results.length; index += 3) {
        if (results[index]?.meta?.changes) granted++;
      }
      const inserted = results.filter((result, index) => index % 3 === 0 && result?.meta?.changes).length;
      if (inserted === 0) return { active: true, rewardDate, eligible, granted };
    }
    pagesProcessed += 1;
  }
  return { active: true, rewardDate, eligible, granted };
}

// valhalla-admin.js
var json4 = (data, status = 200) => Response.json(data, {
  status,
  headers: {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  }
});
function formatTimeRemaining(seconds) {
  if (seconds <= 0) return "Encerrado";
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor(seconds % 86400 / 3600);
  const minutes = Math.floor(seconds % 3600 / 60);
  const parts = [];
  if (days) parts.push(days + "d");
  if (hours) parts.push(hours + "h");
  if (minutes) parts.push(minutes + "m");
  return parts.join(" ") || "< 1m";
}
function finiteNumber2(value) {
  if (value === null || value === void 0 || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
async function getStatus(env) {
  const config = await getValhallaConfig(env);
  const rows2 = await env.DB.prepare(
    "SELECT key,value FROM game_config WHERE key LIKE 'valhalla_%'"
  ).all();
  const values = Object.fromEntries((rows2.results || []).map((row) => [row.key, row.value]));
  const now = Math.floor(Date.now() / 1e3);
  const remaining = config.active && config.endTime > 0 ? Math.max(0, config.endTime - now) : null;
  return json4({
    valhalla_mode_active: config.active ? "1" : "0",
    configured_active: values.valhalla_mode_active === "1",
    active: config.active,
    valhalla_resource_multiplier: config.resourceMultiplier,
    valhalla_speed_multiplier: config.speedMultiplier,
    valhalla_daily_runes_reward: config.dailyRunesReward,
    valhalla_start_time: config.startTime,
    valhalla_end_time: config.endTime,
    time_remaining_seconds: remaining,
    time_remaining_formatted: remaining === null ? "N/A" : formatTimeRemaining(remaining)
  });
}
async function toggleMode(body, env) {
  const action = String(body.action || "");
  if (action !== "activate" && action !== "deactivate") {
    return json4({ error: 'A\xE7\xE3o inv\xE1lida. Use "activate" ou "deactivate".' }, 400);
  }
  const current = await getValhallaConfig(env);
  const now = Math.floor(Date.now() / 1e3);
  if (action === "activate" && current.active) {
    return json4({
      success: true,
      unchanged: true,
      message: "A Ascens\xE3o de Valhalla j\xE1 est\xE1 ativa.",
      start_time: current.startTime,
      end_time: current.endTime
    });
  }
  if (action === "deactivate") {
    await env.DB.prepare(
      "UPDATE game_config SET value='0',updated_at=? WHERE key='valhalla_mode_active'"
    ).bind(now).run();
    console.log("[VALHALLA ADMIN] Modo desativado pelo painel Master.");
    return json4({ success: true, message: "Modo Ascens\xE3o de Valhalla desativado." });
  }
  const endTime = now + 14 * 24 * 60 * 60;
  await env.DB.batch([
    env.DB.prepare(
      "UPDATE game_config SET value='1',updated_at=? WHERE key='valhalla_mode_active'"
    ).bind(now),
    env.DB.prepare(
      "UPDATE game_config SET value=?,updated_at=? WHERE key='valhalla_start_time'"
    ).bind(String(now), now),
    env.DB.prepare(
      "UPDATE game_config SET value=?,updated_at=? WHERE key='valhalla_end_time'"
    ).bind(String(endTime), now)
  ]);
  console.log("[VALHALLA ADMIN] Modo ativado pelo painel Master. T\xE9rmino:", endTime);
  return json4({
    success: true,
    message: "Modo Ascens\xE3o de Valhalla ativado por 14 dias.",
    start_time: now,
    end_time: endTime,
    duration_days: 14
  });
}
async function updateConfig(body, env) {
  const updates = [];
  const now = Math.floor(Date.now() / 1e3);
  if (body.resource_multiplier !== void 0) {
    const value = finiteNumber2(body.resource_multiplier);
    if (value === null || value < 1 || value > 20) {
      return json4({ error: "Multiplicador de recursos deve estar entre 1 e 20." }, 400);
    }
    updates.push(["valhalla_resource_multiplier", String(value)]);
  }
  if (body.speed_multiplier !== void 0) {
    const value = finiteNumber2(body.speed_multiplier);
    if (value === null || value < 0.05 || value > 1) {
      return json4({ error: "Multiplicador de velocidade deve estar entre 0,05 e 1." }, 400);
    }
    updates.push(["valhalla_speed_multiplier", String(value)]);
  }
  if (body.daily_runes_reward !== void 0) {
    const value = finiteNumber2(body.daily_runes_reward);
    if (value === null || !Number.isSafeInteger(value) || value < 1 || value > 1e5) {
      return json4({ error: "Recompensa di\xE1ria deve ser um inteiro entre 1 e 100.000." }, 400);
    }
    updates.push(["valhalla_daily_runes_reward", String(value)]);
  }
  if (!updates.length) {
    return json4({ error: "Nenhuma configura\xE7\xE3o v\xE1lida foi fornecida." }, 400);
  }
  await env.DB.batch(updates.map(([key, value]) => env.DB.prepare(
    "UPDATE game_config SET value=?,updated_at=? WHERE key=?"
  ).bind(value, now, key)));
  console.log("[VALHALLA ADMIN] Configura\xE7\xF5es atualizadas:", Object.fromEntries(updates));
  return json4({ success: true, message: "Configura\xE7\xF5es de Valhalla atualizadas." });
}
async function getStats(env) {
  const [
    playersWithRunes,
    creditedRunes,
    circulatingRunes,
    totalPurchases,
    spentRunes,
    purchasesByCategory,
    topItems,
    rankedKingdoms,
    wildHunt
  ] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS count FROM kingdoms WHERE destiny_runes>0").first(),
    env.DB.prepare("SELECT COALESCE(SUM(amount),0) AS total FROM valhalla_rune_ledger WHERE entry_type='credit'").first(),
    env.DB.prepare("SELECT COALESCE(SUM(destiny_runes),0) AS total FROM kingdoms").first(),
    env.DB.prepare("SELECT COUNT(*) AS count,COALESCE(SUM(cost_runes),0) AS total_cost FROM valhalla_purchases").first(),
    env.DB.prepare("SELECT COALESCE(SUM(amount),0) AS total FROM valhalla_rune_ledger WHERE entry_type='debit'").first(),
    env.DB.prepare(
      "SELECT vc.category,COUNT(*) AS count,COALESCE(SUM(vp.cost_runes),0) AS total_cost FROM valhalla_purchases vp JOIN valhalla_catalog vc ON vc.id=vp.catalog_id GROUP BY vc.category ORDER BY count DESC"
    ).all(),
    env.DB.prepare(
      "SELECT vc.id,vc.name,vc.category,COUNT(*) AS purchase_count FROM valhalla_purchases vp JOIN valhalla_catalog vc ON vc.id=vp.catalog_id GROUP BY vp.catalog_id,vc.id,vc.name,vc.category ORDER BY purchase_count DESC,vc.name LIMIT 5"
    ).all(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM kingdoms WHERE valhalla_rank>0").first(),
    env.DB.prepare(
      "SELECT COUNT(*) AS total_spawns,COALESCE(SUM(CASE WHEN status='defeated' THEN 1 ELSE 0 END),0) AS defeated,COALESCE(SUM(CASE WHEN status='escaped' THEN 1 ELSE 0 END),0) AS escaped FROM valhalla_wild_hunt"
    ).first()
  ]);
  return json4({
    players_with_runes: Number(playersWithRunes?.count || 0),
    total_runes_distributed: Number(creditedRunes?.total || 0),
    total_runes_in_circulation: Number(circulatingRunes?.total || 0),
    total_purchases: Number(totalPurchases?.count || 0),
    total_purchase_cost: Number(totalPurchases?.total_cost || 0),
    total_runes_spent: Number(spentRunes?.total || 0),
    purchases_by_category: purchasesByCategory.results || [],
    top_items: topItems.results || [],
    ranked_players: Number(rankedKingdoms?.count || 0),
    wild_hunt: {
      total_spawns: Number(wildHunt?.total_spawns || 0),
      defeated: Number(wildHunt?.defeated || 0),
      escaped: Number(wildHunt?.escaped || 0)
    }
  });
}
async function getLeaderboard(env) {
  const result = await env.DB.prepare(
    "WITH rune_totals AS (SELECT kingdom_id,SUM(CASE WHEN entry_type='debit' THEN amount ELSE 0 END) AS runes_spent FROM valhalla_rune_ledger GROUP BY kingdom_id), purchase_totals AS (SELECT kingdom_id,COUNT(*) AS purchase_count FROM valhalla_purchases GROUP BY kingdom_id) SELECT k.id AS kingdom_id,p.name AS player_name,k.kingdom_name,k.destiny_runes,k.valhalla_rank,k.valhalla_title,COALESCE(rt.runes_spent,0) AS runes_spent,COALESCE(pt.purchase_count,0) AS purchase_count FROM kingdoms k JOIN players p ON p.id=k.player_id LEFT JOIN rune_totals rt ON rt.kingdom_id=k.id LEFT JOIN purchase_totals pt ON pt.kingdom_id=k.id WHERE k.destiny_runes>0 OR COALESCE(rt.runes_spent,0)>0 OR COALESCE(pt.purchase_count,0)>0 ORDER BY runes_spent DESC,k.destiny_runes DESC,k.kingdom_name LIMIT 50"
  ).all();
  const leaderboard = (result.results || []).map((row) => ({
    ...row,
    destiny_runes: Number(row.destiny_runes || 0),
    valhalla_rank: Number(row.valhalla_rank || 0),
    runes_spent: Number(row.runes_spent || 0),
    purchase_count: Number(row.purchase_count || 0)
  }));
  return json4({ leaderboard, total: leaderboard.length });
}
async function manualDistributeRunes(body, env) {
  const playerId = String(body.player_id || "").trim();
  const amount = finiteNumber2(body.amount);
  const reason = String(body.reason || "Distribui\xE7\xE3o manual").trim().slice(0, 200);
  const requestKey = String(body.request_key || "").trim();
  if (!playerId || playerId.length > 80 || amount === null || !Number.isSafeInteger(amount) || amount < 1 || amount > 1e5 || !/^[a-zA-Z0-9_-]{16,80}$/.test(requestKey)) {
    return json4({
      error: "Informe player_id, quantidade inteira de 1 a 100.000 e request_key v\xE1lido."
    }, 400);
  }
  const target = await env.DB.prepare(
    "SELECT p.name AS player_name,k.id AS kingdom_id,k.kingdom_name,k.destiny_runes FROM players p JOIN kingdoms k ON k.player_id=p.id WHERE p.player_id=?"
  ).bind(playerId).first();
  if (!target) return json4({ error: "Jogador ou reino n\xE3o encontrado." }, 404);
  const metadata = JSON.stringify({
    actor: "master",
    reason: reason || "Distribui\xE7\xE3o manual",
    request_key: requestKey
  });
  const results = await env.DB.batch([
    env.DB.prepare(
      "INSERT OR IGNORE INTO valhalla_rune_ledger(kingdom_id,entry_type,reason,amount,idempotency_key,metadata_json) SELECT ?,'credit','admin_adjustment',?,?,? WHERE EXISTS(SELECT 1 FROM kingdoms WHERE id=?)"
    ).bind(target.kingdom_id, amount, requestKey, metadata, target.kingdom_id),
    env.DB.prepare(
      "UPDATE kingdoms SET destiny_runes=destiny_runes+?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND changes()>0"
    ).bind(amount, target.kingdom_id)
  ]);
  if (!results[0]?.meta?.changes) {
    const existing = await env.DB.prepare(
      "SELECT kingdom_id,entry_type,reason,amount FROM valhalla_rune_ledger WHERE idempotency_key=?"
    ).bind(requestKey).first();
    if (existing && Number(existing.kingdom_id) === Number(target.kingdom_id) && existing.entry_type === "credit" && existing.reason === "admin_adjustment" && Number(existing.amount) === amount) {
      const current = await env.DB.prepare(
        "SELECT destiny_runes FROM kingdoms WHERE id=?"
      ).bind(target.kingdom_id).first();
      return json4({
        success: true,
        reused: true,
        message: "Esta distribui\xE7\xE3o j\xE1 havia sido processada.",
        new_balance: Number(current?.destiny_runes || 0),
        player_name: target.player_name,
        kingdom_name: target.kingdom_name
      });
    }
    return json4({ error: "Chave de solicita\xE7\xE3o j\xE1 utilizada ou distribui\xE7\xE3o n\xE3o registrada." }, 409);
  }
  if (!results[1]?.meta?.changes) {
    console.error("[VALHALLA ADMIN] Ledger creditado sem confirma\xE7\xE3o do saldo:", requestKey);
    return json4({ error: "N\xE3o foi poss\xEDvel confirmar a atualiza\xE7\xE3o do saldo. Verifique o ledger." }, 500);
  }
  const updated = await env.DB.prepare(
    "SELECT destiny_runes FROM kingdoms WHERE id=?"
  ).bind(target.kingdom_id).first();
  console.log("[VALHALLA ADMIN] Distribui\xE7\xE3o manual:", {
    kingdomId: target.kingdom_id,
    amount,
    requestKey,
    reason
  });
  return json4({
    success: true,
    reused: false,
    message: amount + " Runas do Destino distribu\xEDdas para " + (target.player_name || target.kingdom_name) + ".",
    new_balance: Number(updated?.destiny_runes || 0),
    player_name: target.player_name,
    kingdom_name: target.kingdom_name,
    amount,
    reason
  });
}
async function handleValhallaAdmin(request, env, body = {}) {
  if (!env?.DB) return json4({ error: "Banco D1 indispon\xEDvel." }, 503);
  const path = new URL(request.url).pathname;
  try {
    if (request.method === "GET" && path === "/api/valhalla-admin/status") {
      return await getStatus(env);
    }
    if (request.method === "GET" && path === "/api/valhalla-admin/stats") {
      return await getStats(env);
    }
    if (request.method === "GET" && path === "/api/valhalla-admin/leaderboard") {
      return await getLeaderboard(env);
    }
    if (request.method === "POST" && path === "/api/valhalla-admin/toggle") {
      return await toggleMode(body, env);
    }
    if (request.method === "POST" && path === "/api/valhalla-admin/update-config") {
      return await updateConfig(body, env);
    }
    if (request.method === "POST" && path === "/api/valhalla-admin/distribute-runes") {
      return await manualDistributeRunes(body, env);
    }
    return json4({ error: "Rota administrativa Valhalla inv\xE1lida." }, 404);
  } catch (error) {
    console.error("[VALHALLA ADMIN ERROR]", String(error?.message || error));
    return json4({ error: "Erro interno no controle administrativo de Valhalla." }, 500);
  }
}

// pets.js
var MAX_PET_LEVEL = 50;
var MAX_FEED_AMOUNT = 1e3;
function reply(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
function safeJson(value, fallback = {}) {
  try {
    const parsed = JSON.parse(value || "");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}
async function kingdomForPlayer(env, publicPlayerId) {
  const row = await env.DB.prepare(
    "SELECT k.id FROM players p JOIN kingdoms k ON k.player_id=p.id WHERE p.player_id=?"
  ).bind(publicPlayerId).first();
  return row ? Number(row.id) : null;
}
function calculatePetProgress(level3, experience, gainedExperience, maxLevel = MAX_PET_LEVEL) {
  let nextLevel = Math.max(1, Math.min(maxLevel, Math.floor(Number(level3) || 1)));
  let nextExperience = Math.max(0, Math.floor(Number(experience) || 0)) + Math.max(0, Math.floor(Number(gainedExperience) || 0));
  while (nextLevel < maxLevel && nextExperience >= nextLevel * 100) {
    nextExperience -= nextLevel * 100;
    nextLevel += 1;
  }
  return { level: nextLevel, experience: nextExperience };
}
function petBonusesFromRow(row) {
  const empty = {
    activePetId: null,
    marchSpeedPercent: 0,
    infantryAttackPercent: 0,
    resourceProductionMultiplier: 1
  };
  if (!row) return empty;
  const skill = safeJson(row.base_skill_json);
  const value = Math.max(0, Number(skill.value) || 0);
  const levelScale = 1 + Math.max(0, Number(row.level || 1) - 1) * 0.02;
  const scaled = value * levelScale;
  const bonuses = { ...empty, activePetId: row.pet_id };
  if (skill.type === "march_speed") {
    bonuses.marchSpeedPercent = Math.min(50, scaled * 100);
  } else if (skill.type === "infantry_attack") {
    bonuses.infantryAttackPercent = Math.min(30, scaled * 100);
  } else if (skill.type === "resource_prod") {
    bonuses.resourceProductionMultiplier = Math.min(1.5, 1 + scaled);
  }
  return bonuses;
}
async function getPetBonuses(env, kingdomId) {
  if (!env?.DB || !Number.isSafeInteger(Number(kingdomId)) || Number(kingdomId) <= 0) {
    return petBonusesFromRow(null);
  }
  const row = await env.DB.prepare(
    "SELECT kp.pet_id,kp.level,pc.base_skill_json FROM kingdom_pets kp JOIN pet_catalog pc ON pc.id=kp.pet_id WHERE kp.kingdom_id=? AND kp.is_active=1 AND pc.active=1 LIMIT 1"
  ).bind(Number(kingdomId)).first();
  return petBonusesFromRow(row);
}
async function getPetsState(env, kingdomId) {
  const reads = await env.DB.batch([
    env.DB.prepare(
      "SELECT pc.id,pc.name,pc.description,pc.rarity,pc.base_skill_json,pc.icon,pc.unlock_cost_gold, kp.level,kp.experience,kp.is_active,kp.acquired_at, CASE WHEN kp.pet_id IS NULL THEN 0 ELSE 1 END AS is_owned FROM pet_catalog pc LEFT JOIN kingdom_pets kp ON kp.pet_id=pc.id AND kp.kingdom_id=? WHERE pc.active=1 ORDER BY CASE pc.rarity WHEN 'mythic' THEN 0 WHEN 'legendary' THEN 1 WHEN 'epic' THEN 2 WHEN 'rare' THEN 3 ELSE 4 END,pc.name"
    ).bind(kingdomId),
    env.DB.prepare("SELECT gold FROM kingdoms WHERE id=?").bind(kingdomId),
    env.DB.prepare(
      "SELECT kp.pet_id,kp.level,pc.base_skill_json FROM kingdom_pets kp JOIN pet_catalog pc ON pc.id=kp.pet_id WHERE kp.kingdom_id=? AND kp.is_active=1 AND pc.active=1 LIMIT 1"
    ).bind(kingdomId)
  ]);
  const rows2 = reads[0];
  const kingdom = reads[1]?.results?.[0] || null;
  const bonuses = petBonusesFromRow(reads[2]?.results?.[0] || null);
  const pets = (rows2.results || []).map((row) => ({
    ...row,
    is_owned: Number(row.is_owned) === 1,
    is_active: Number(row.is_active || 0) === 1,
    skill: safeJson(row.base_skill_json)
  }));
  return { pets, bonuses, gold: Number(kingdom?.gold || 0), max_level: MAX_PET_LEVEL };
}
async function unlockPet(env, kingdomId, body) {
  const petId = String(body.pet_id || "").trim();
  if (!/^[a-z0-9_]{3,64}$/.test(petId)) return reply({ error: "Mascote inv\xE1lido." }, 400);
  const pet = await env.DB.prepare(
    "SELECT id,name,unlock_cost_gold FROM pet_catalog WHERE id=? AND active=1"
  ).bind(petId).first();
  if (!pet) return reply({ error: "Mascote n\xE3o encontrado ou indispon\xEDvel." }, 404);
  const owned = await env.DB.prepare(
    "SELECT 1 AS found FROM kingdom_pets WHERE kingdom_id=? AND pet_id=?"
  ).bind(kingdomId, petId).first();
  if (owned) return reply({ error: "Este mascote j\xE1 pertence ao seu reino." }, 409);
  const cost = Math.max(0, Math.floor(Number(pet.unlock_cost_gold) || 0));
  const result = await env.DB.batch([
    env.DB.prepare(
      "UPDATE kingdoms SET gold=gold-?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND gold>=? AND NOT EXISTS(SELECT 1 FROM kingdom_pets WHERE kingdom_id=? AND pet_id=?)"
    ).bind(cost, kingdomId, cost, kingdomId, petId),
    env.DB.prepare(
      "INSERT INTO kingdom_pets(kingdom_id,pet_id,level,experience,is_active) SELECT ?,?,1,0,0 WHERE changes()>0"
    ).bind(kingdomId, petId),
    env.DB.prepare(
      "INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,'pet_unlocked',? WHERE changes()>0"
    ).bind(kingdomId, JSON.stringify({ pet_id: petId, gold_spent: cost }))
  ]);
  if (!result[1]?.meta?.changes) {
    const current = await env.DB.prepare(
      "SELECT gold FROM kingdoms WHERE id=?"
    ).bind(kingdomId).first();
    if (Number(current?.gold || 0) < cost) {
      return reply({ error: "Ouro insuficiente para desbloquear este mascote.", required: cost, available: Number(current?.gold || 0) }, 402);
    }
    return reply({ error: "N\xE3o foi poss\xEDvel desbloquear o mascote. Atualize e tente novamente." }, 409);
  }
  return reply({ success: true, pet_id: petId, message: pet.name + " foi desbloqueado." }, 201);
}
async function activatePet(env, kingdomId, body) {
  const petId = String(body.pet_id || "").trim();
  if (!/^[a-z0-9_]{3,64}$/.test(petId)) return reply({ error: "Mascote inv\xE1lido." }, 400);
  const owned = await env.DB.prepare(
    "SELECT pet_id FROM kingdom_pets WHERE kingdom_id=? AND pet_id=?"
  ).bind(kingdomId, petId).first();
  if (!owned) return reply({ error: "Desbloqueie este mascote antes de ativ\xE1-lo." }, 404);
  const result = await env.DB.batch([
    env.DB.prepare("UPDATE kingdom_pets SET is_active=0,updated_at=unixepoch() WHERE kingdom_id=? AND is_active=1").bind(kingdomId),
    env.DB.prepare("UPDATE kingdom_pets SET is_active=1,updated_at=unixepoch() WHERE kingdom_id=? AND pet_id=?").bind(kingdomId, petId),
    env.DB.prepare(
      "INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,'pet_activated',? WHERE changes()>0"
    ).bind(kingdomId, JSON.stringify({ pet_id: petId }))
  ]);
  if (!result[1]?.meta?.changes) return reply({ error: "N\xE3o foi poss\xEDvel ativar o mascote." }, 409);
  return reply({ success: true, pet_id: petId, bonuses: await getPetBonuses(env, kingdomId) });
}
async function existingFeed(env, kingdomId, requestKey) {
  return env.DB.prepare(
    "SELECT pet_id,food_amount,gold_spent,exp_gained,level_after,experience_after FROM kingdom_pet_feed_requests WHERE kingdom_id=? AND request_key=?"
  ).bind(kingdomId, requestKey).first();
}
async function feedPet(env, kingdomId, body) {
  const petId = String(body.pet_id || "").trim();
  const amount = Number(body.food_amount);
  const requestKey = String(body.request_key || "").trim();
  if (!/^[a-z0-9_]{3,64}$/.test(petId) || !Number.isSafeInteger(amount) || amount < 1 || amount > MAX_FEED_AMOUNT) {
    return reply({ error: "Mascote ou quantidade de alimento inv\xE1lidos." }, 400);
  }
  if (!/^[A-Za-z0-9_-]{16,80}$/.test(requestKey)) {
    return reply({ error: "request_key obrigat\xF3rio (16\u201380 caracteres) para impedir consumo duplicado." }, 400);
  }
  const repeated = await existingFeed(env, kingdomId, requestKey);
  if (repeated) {
    if (repeated.pet_id !== petId || Number(repeated.food_amount) !== amount) {
      return reply({ error: "request_key j\xE1 utilizado em outra alimenta\xE7\xE3o." }, 409);
    }
    return reply({
      success: true,
      replayed: true,
      pet_id: petId,
      gold_spent: Number(repeated.gold_spent),
      exp_gained: Number(repeated.exp_gained),
      level: Number(repeated.level_after),
      experience: Number(repeated.experience_after)
    });
  }
  const state2 = await env.DB.prepare(
    "SELECT kp.level,kp.experience,k.gold FROM kingdom_pets kp JOIN kingdoms k ON k.id=kp.kingdom_id WHERE kp.kingdom_id=? AND kp.pet_id=?"
  ).bind(kingdomId, petId).first();
  if (!state2) return reply({ error: "Mascote n\xE3o desbloqueado." }, 404);
  const goldCost = amount * 10;
  const expGained = amount * 5;
  if (Number(state2.gold || 0) < goldCost) {
    return reply({ error: "Ouro insuficiente para alimentar o mascote.", required: goldCost, available: Number(state2.gold || 0) }, 402);
  }
  const currentLevel = Number(state2.level);
  const currentExperience = Number(state2.experience);
  const next = calculatePetProgress(currentLevel, currentExperience, expGained);
  const result = await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO kingdom_pet_feed_requests(kingdom_id,request_key,pet_id,food_amount,gold_spent,exp_gained,level_after,experience_after) SELECT ?,?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM kingdom_pet_feed_requests WHERE kingdom_id=? AND request_key=?) AND EXISTS(SELECT 1 FROM kingdoms WHERE id=? AND gold>=?) AND EXISTS(SELECT 1 FROM kingdom_pets WHERE kingdom_id=? AND pet_id=? AND level=? AND experience=?)"
    ).bind(
      kingdomId,
      requestKey,
      petId,
      amount,
      goldCost,
      expGained,
      next.level,
      next.experience,
      kingdomId,
      requestKey,
      kingdomId,
      goldCost,
      kingdomId,
      petId,
      currentLevel,
      currentExperience
    ),
    env.DB.prepare(
      "UPDATE kingdoms SET gold=gold-?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND gold>=? AND changes()>0"
    ).bind(goldCost, kingdomId, goldCost),
    env.DB.prepare(
      "UPDATE kingdom_pets SET level=?,experience=?,updated_at=unixepoch() WHERE kingdom_id=? AND pet_id=? AND level=? AND experience=? AND changes()>0"
    ).bind(next.level, next.experience, kingdomId, petId, currentLevel, currentExperience),
    env.DB.prepare(
      "INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,'pet_fed',? WHERE changes()>0"
    ).bind(kingdomId, JSON.stringify({ pet_id: petId, food_amount: amount, gold_spent: goldCost, exp_gained: expGained }))
  ]);
  if (!result[0]?.meta?.changes || !result[1]?.meta?.changes || !result[2]?.meta?.changes) {
    const after = await existingFeed(env, kingdomId, requestKey);
    if (after && after.pet_id === petId && Number(after.food_amount) === amount) {
      return reply({
        success: true,
        replayed: true,
        pet_id: petId,
        gold_spent: Number(after.gold_spent),
        exp_gained: Number(after.exp_gained),
        level: Number(after.level_after),
        experience: Number(after.experience_after)
      });
    }
    const latest = await env.DB.prepare("SELECT gold FROM kingdoms WHERE id=?").bind(kingdomId).first();
    if (Number(latest?.gold || 0) < goldCost) {
      return reply({ error: "Ouro insuficiente para alimentar o mascote.", required: goldCost, available: Number(latest?.gold || 0) }, 402);
    }
    return reply({ error: "O mascote foi atualizado por outra a\xE7\xE3o. Atualize e tente novamente." }, 409);
  }
  return reply({
    success: true,
    replayed: false,
    pet_id: petId,
    gold_spent: goldCost,
    exp_gained: expGained,
    level: next.level,
    experience: next.experience,
    bonuses: await getPetBonuses(env, kingdomId)
  }, 200);
}
async function handlePetsRoute(request, env, publicPlayerId, path, body = {}) {
  if (!env?.DB) return reply({ error: "Banco D1 indispon\xEDvel." }, 503);
  try {
    const kingdomId = await kingdomForPlayer(env, publicPlayerId);
    if (!kingdomId) return reply({ error: "Reino n\xE3o encontrado." }, 404);
    if (request.method === "GET" && path === "catalog") {
      return reply(await getPetsState(env, kingdomId));
    }
    if (request.method !== "POST") return reply({ error: "M\xE9todo n\xE3o permitido." }, 405);
    if (path === "unlock") return await unlockPet(env, kingdomId, body);
    if (path === "feed") return await feedPet(env, kingdomId, body);
    if (path === "activate") return await activatePet(env, kingdomId, body);
    return reply({ error: "Rota de mascotes inv\xE1lida." }, 404);
  } catch (error) {
    console.error("pets_request_failed", String(error?.message || error));
    return reply({ error: "N\xE3o foi poss\xEDvel processar a opera\xE7\xE3o de mascotes." }, 500);
  }
}

// march-capacity.js
var MAX_MARCH_CAPACITY = 2e5;
var MARCH_RARITY_BONUS = Object.freeze({ white: 0, blue: 4, purple: 8, gold: 14 });
function marchCapacity({ castleLevel = 1, academyLevel = 0, militaryResearchLevel = 0, hero = null } = {}) {
  const level3 = Math.min(30, Math.max(1, Math.floor(Number(castleLevel) || 1)));
  const academy = Math.min(30, Math.max(0, Math.floor(Number(academyLevel) || 0)));
  const military = Math.min(30, Math.max(0, Math.floor(Number(militaryResearchLevel) || 0)));
  const heroLevel2 = Math.min(100, Math.max(0, Math.floor(Number(hero?.level) || 0)));
  const stars = Math.min(8, Math.max(0, Math.floor(Number(hero?.stars) || 0)));
  const rarity = Object.hasOwn(MARCH_RARITY_BONUS, hero?.rarity) ? hero.rarity : "white";
  const castle = 400 + level3 * 2e3;
  const academyBonus = academy * 200;
  const heroPercent = heroLevel2 > 0 ? MARCH_RARITY_BONUS[rarity] + heroLevel2 * 0.15 + stars : 0;
  const researchPercent = military * 1.5;
  const maximum = Math.min(MAX_MARCH_CAPACITY, Math.floor((castle + academyBonus) * (1 + (heroPercent + researchPercent) / 100)));
  return {
    maximum,
    castleBonus: castle,
    academyBonus,
    heroBonusPercent: Number(heroPercent.toFixed(2)),
    researchBonusPercent: Number(researchPercent.toFixed(2)),
    heroName: hero?.name || null,
    heroRarity: heroLevel2 ? rarity : null
  };
}
function countTroops(troops) {
  if (!troops || typeof troops !== "object" || Array.isArray(troops)) return 0;
  let total = 0;
  for (const quantity of Object.values(troops)) {
    if (!Number.isSafeInteger(quantity) || quantity < 1) return -1;
    total += quantity;
    if (!Number.isSafeInteger(total)) return -1;
  }
  return total;
}
function withinMarchCapacity(troops, capacity) {
  const total = countTroops(troops);
  return total > 0 && total <= Number(capacity);
}
async function marchCapacityForKingdom(db, kingdomId) {
  const [kingdom, academy, research, hero] = await Promise.all([
    db.prepare("SELECT castle_level FROM kingdoms WHERE id=?").bind(kingdomId).first(),
    db.prepare("SELECT level FROM kingdom_buildings WHERE kingdom_id=? AND building_type='academy'").bind(kingdomId).first(),
    db.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key='military'").bind(kingdomId).first(),
    db.prepare("SELECT hi.level,hi.stars,hi.rarity,COALESCE(h.hero_name,hi.hero_key) AS name FROM hero_inventory hi LEFT JOIN heroes h ON h.kingdom_id=hi.kingdom_id AND h.hero_key=hi.hero_key WHERE hi.kingdom_id=? ORDER BY CASE hi.rarity WHEN 'gold' THEN 4 WHEN 'purple' THEN 3 WHEN 'blue' THEN 2 ELSE 1 END DESC, hi.level DESC,hi.stars DESC,hi.hero_key LIMIT 1").bind(kingdomId).first()
  ]);
  if (!kingdom) throw Error("Reino n\xE3o encontrado");
  return marchCapacity({
    castleLevel: kingdom.castle_level,
    academyLevel: academy?.level || 0,
    militaryResearchLevel: research?.level || 0,
    hero
  });
}

// rally.js
var UNIT_POWER = Object.freeze({
  militia: 2,
  swordsman: 5,
  spearman: 4,
  archer: 5,
  cavalry: 9,
  knight: 14,
  mage: 12,
  crossbowman: 7,
  catapult: 22,
  ram: 20,
  trebuchet: 30
});
var NODE_RESOURCE = Object.freeze({ mine: "iron", forest: "wood", farm: "food", quarry: "stone" });
var MAX_TOTAL_TROOPS = 2e5;
var rallyCapacitySql = (leader) => `MIN(${MAX_TOTAL_TROOPS},10000+10000*MAX(1,MIN(30,COALESCE((SELECT level FROM kingdom_buildings WHERE kingdom_id=${leader} AND building_type='embassy'),1))))`;
var rallyTroopsSql = (rally) => `(SELECT COALESCE(SUM(CAST(t.value AS INTEGER)),0) FROM rally_reinforcements rr,json_each(rr.troop_data) t WHERE rr.rally_id=${rally})`;
function reply2(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}
function parseTroops(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const entries = Object.entries(value);
  if (!entries.length || entries.length > Object.keys(UNIT_POWER).length * 19) return null;
  const troops = {};
  let total = 0;
  for (const [rawKey, raw] of entries) {
    const parsed = coiParseUnitKey(rawKey);
    if (!parsed || !Object.hasOwn(UNIT_POWER, parsed.unit) || !Number.isSafeInteger(raw) || raw < 1) return null;
    total += raw;
    if (total > MAX_TOTAL_TROOPS) return null;
    troops[parsed.key] = (troops[parsed.key] || 0) + raw;
  }
  return troops;
}
async function validateMarchCapacity(env, kingdomId, troops) {
  const capacity = await marchCapacityForKingdom(env.DB, kingdomId);
  const total = countTroops(troops);
  if (total < 1 || total > capacity.maximum) {
    return reply2({
      error: "Capacidade de marcha excedida. M\xE1ximo: " + capacity.maximum + " soldados. Evolua castelo, academia, her\xF3i e pesquisa militar.",
      marchCapacity: capacity
    }, 409);
  }
  return null;
}
function troopPower(troops) {
  return Object.entries(troops).reduce((sum, [rawKey, count]) => {
    const parsed = coiParseUnitKey(rawKey);
    return parsed && UNIT_POWER[parsed.unit] ? sum + UNIT_POWER[parsed.unit] * parsed.tier * count : sum;
  }, 0);
}
function resourceForNode(type) {
  return NODE_RESOURCE[type] || null;
}
function betaFiveMillion(env) {
  return env.ENVIRONMENT === "beta" && env.BETA_GATHERING_5M_ENABLED === "true";
}
function betaHarvestThreshold(node) {
  return Math.max(1, Math.floor(Number(node.max_resources) * 0.8));
}
function nodeReadyAt(node, now, required) {
  const capacity = Number(node.max_resources), rate = Number(node.regen_rate), stock = Number(node.current_resources);
  if (!Number.isFinite(required) || required > capacity || !Number.isFinite(stock)) return null;
  if (nodeRegeneration(node, now) >= required) return now;
  if (!Number.isFinite(rate) || rate <= 0) return null;
  return Math.max(now, Number(node.last_regen || now) + Math.ceil(Math.max(0, required - stock) * 3600 / rate));
}
function nodeRegeneration(node, now) {
  const elapsed = Math.max(0, now - Number(node.last_regen || now));
  return Math.min(Number(node.max_resources), Number(node.current_resources) + Math.floor(elapsed * Number(node.regen_rate) / 3600));
}
async function kingdomForPlayer2(env, publicPlayerId) {
  const row = await env.DB.prepare(
    "SELECT k.id FROM players p JOIN kingdoms k ON k.player_id=p.id WHERE p.player_id=?"
  ).bind(publicPlayerId).first();
  return row ? Number(row.id) : null;
}
function withdrawalStatement(troopsJson, kingdomId, extraSql, extraBindings) {
  const types = Object.keys(JSON.parse(troopsJson));
  const placeholders = types.map(() => "?").join(",");
  const sql = `UPDATE army_units
 SET quantity=quantity-CAST(json_extract(?, '$."'||unit_type||'@'||tier||'"') AS INTEGER)
 WHERE kingdom_id=? AND unit_type||'@'||tier IN (${placeholders})
 AND ${extraSql}
 AND NOT EXISTS (
   SELECT 1 FROM json_each(?) requested
   LEFT JOIN army_units available
     ON available.kingdom_id=? AND available.unit_type||'@'||available.tier=requested.key
   WHERE CAST(requested.value AS INTEGER)<1
      OR COALESCE(available.quantity,0)<CAST(requested.value AS INTEGER)
 )`;
  return { sql, bindings: [troopsJson, kingdomId, ...types, ...extraBindings, troopsJson, kingdomId] };
}
async function loadNodes(env, kingdomId) {
  const rows2 = await env.DB.prepare(
    "SELECT id,node_type,map_x,map_y,level,current_resources,max_resources,regen_rate,occupied_by,occupation_start,reserved_by_rally,last_regen FROM resource_nodes ORDER BY level DESC,id"
  ).all();
  const now = Math.floor(Date.now() / 1e3);
  return (rows2.results || []).map((row) => {
    const available = nodeRegeneration(row, now), capacity = Number(row.max_resources);
    const accelerated = expeditionHarvestEnabled(env) && capacity > 0;
    const threshold = accelerated ? betaHarvestThreshold(row) : capacity;
    const scale = accelerated ? 5e6 / threshold : 1;
    return {
      ...row,
      current_resources: accelerated && available >= threshold ? 5e6 : Math.floor(available * scale),
      max_resources: accelerated ? 5e6 : capacity,
      regen_rate: Math.floor(Number(row.regen_rate) * scale),
      collection_amount: accelerated ? available >= threshold ? 5e6 : 0 : Math.floor(available * 0.5),
      collection_ready_at: nodeReadyAt(row, now, accelerated ? threshold : 2),
      server_time: now,
      resource_type: resourceForNode(row.node_type),
      is_mine: Number(row.occupied_by || 0) === kingdomId
    };
  });
}
async function listRallies(env, kingdomId) {
  const membership = await env.DB.prepare("SELECT alliance_id FROM alliance_members WHERE kingdom_id=?").bind(kingdomId).first();
  if (!membership) return { rallies: [], in_alliance: false };
  const rows2 = await env.DB.prepare(`
  SELECT r.id,r.leader_kingdom_id,r.target_id,r.status,r.total_power,r.departure_time,r.arrival_time,
   r.rally_duration,k.kingdom_name AS leader_name,n.node_type,n.level AS node_level,
   (SELECT COUNT(*) FROM rally_reinforcements rr WHERE rr.rally_id=r.id) AS member_count,
   ${rallyTroopsSql("r.id")} AS total_troops,
   ${rallyCapacitySql("r.leader_kingdom_id")} AS troop_capacity,
   EXISTS(SELECT 1 FROM rally_reinforcements mine WHERE mine.rally_id=r.id AND mine.kingdom_id=?) AS joined
  FROM rallies r
  JOIN kingdoms k ON k.id=r.leader_kingdom_id
  JOIN resource_nodes n ON n.id=r.target_id
  WHERE r.alliance_id=? AND r.status IN ('gathering','marching')
  ORDER BY r.created_at DESC LIMIT 30
 `).bind(kingdomId, membership.alliance_id).all();
  return { rallies: rows2.results || [], in_alliance: true };
}
function rallyTravelSeconds(origin, target, marchSpeedPercent = 0) {
  if (![origin?.x, origin?.z, target?.x, target?.z].every(Number.isFinite)) return null;
  const bonus = Number.isFinite(marchSpeedPercent) ? Math.max(0, marchSpeedPercent) : 0;
  const distance = Math.hypot(target.x - origin.x, target.z - origin.z);
  const seconds = Math.max(60, Math.ceil(distance / 10 / (1 + bonus / 100)));
  return Number.isSafeInteger(seconds) ? seconds : null;
}
async function createRally(env, kingdomId, body) {
  const membership = await env.DB.prepare("SELECT alliance_id FROM alliance_members WHERE kingdom_id=?").bind(kingdomId).first();
  if (!membership) return reply2({ error: "Voc\xEA precisa estar em uma alian\xE7a para criar um rally." }, 403);
  const targetId = String(body.target_id || "").trim();
  if (!/^node_\d{3}$/.test(targetId)) return reply2({ error: "N\xF3 de recurso inv\xE1lido." }, 400);
  const node = await env.DB.prepare("SELECT id,map_x,map_y,occupied_by,reserved_by_rally FROM resource_nodes WHERE id=?").bind(targetId).first();
  if (!node) return reply2({ error: "N\xF3 de recurso n\xE3o encontrado." }, 404);
  if (node.occupied_by !== null || node.reserved_by_rally) return reply2({ error: "Este n\xF3 j\xE1 est\xE1 ocupado ou reservado." }, 409);
  const troops = parseTroops(body.troops);
  if (!troops) return reply2({ error: "Informe quantidades inteiras e positivas de tropas v\xE1lidas." }, 400);
  const marchError = await validateMarchCapacity(env, kingdomId, troops);
  if (marchError) return marchError;
  const troopJson = JSON.stringify(troops), count = Object.keys(troops).length;
  const rallyId = crypto.randomUUID(), now = Math.floor(Date.now() / 1e3), duration = 300;
  let origin = { x: 0, z: 0 };
  if (canonicalWorldEnabled(env)) {
    const home = await env.DB.prepare("SELECT map_x,map_z FROM kingdoms WHERE id=?").bind(kingdomId).first();
    if (!home || !Number.isFinite(home.map_x) || !Number.isFinite(home.map_z)) return reply2({ error: "Coordenadas do castelo indispon\xEDveis. Atualize o mapa." }, 409);
    origin = { x: home.map_x, z: home.map_z };
  }
  const petBonuses = await getPetBonuses(env, kingdomId);
  const travelSeconds = rallyTravelSeconds(origin, { x: node.map_x, z: node.map_y }, petBonuses.marchSpeedPercent);
  if (travelSeconds === null) return reply2({ error: "Coordenadas do destino indispon\xEDveis." }, 409);
  const arrival = now + duration + travelSeconds;
  const withdrawal = withdrawalStatement(
    troopJson,
    kingdomId,
    `EXISTS(SELECT 1 FROM alliance_members WHERE kingdom_id=? AND alliance_id=?) AND EXISTS(SELECT 1 FROM resource_nodes WHERE id=? AND occupied_by IS NULL AND reserved_by_rally IS NULL) AND ?<=${rallyCapacitySql("?")}`,
    [kingdomId, membership.alliance_id, targetId, countTroops(troops), kingdomId]
  );
  const result = await env.DB.batch([
    env.DB.prepare(withdrawal.sql).bind(...withdrawal.bindings),
    env.DB.prepare(`INSERT INTO rallies(id,leader_kingdom_id,alliance_id,target_type,target_id,status,total_power,rally_duration,departure_time,arrival_time)
   SELECT ?,?,?,'resource_node',?,'gathering',0,?,?,? WHERE changes()=?`).bind(rallyId, kingdomId, membership.alliance_id, targetId, duration, now + duration, arrival, count),
    env.DB.prepare("UPDATE resource_nodes SET reserved_by_rally=? WHERE id=? AND occupied_by IS NULL AND reserved_by_rally IS NULL AND changes()=1").bind(rallyId, targetId),
    env.DB.prepare("INSERT INTO rally_reinforcements(rally_id,kingdom_id,troop_data,power) SELECT ?,?,?,? WHERE changes()=1").bind(rallyId, kingdomId, troopJson, troopPower(troops)),
    env.DB.prepare("UPDATE rallies SET total_power=? WHERE id=? AND changes()=1").bind(troopPower(troops), rallyId)
  ]);
  if (Number(result[1]?.meta?.changes || 0) !== 1) {
    return reply2({ error: "Tropas insuficientes, capacidade do rally excedida ou n\xF3 reservado." }, 409);
  }
  return reply2({ success: true, rally_id: rallyId, departure_time: now + duration, arrival_time: arrival, power: troopPower(troops) }, 201);
}
async function joinRally(env, kingdomId, body) {
  const rallyId = String(body.rally_id || "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(rallyId)) return reply2({ error: "Rally inv\xE1lido." }, 400);
  const rally = await env.DB.prepare("SELECT id,alliance_id,status,departure_time FROM rallies WHERE id=?").bind(rallyId).first();
  if (!rally || rally.status !== "gathering" || Number(rally.departure_time) <= Math.floor(Date.now() / 1e3))
    return reply2({ error: "Rally n\xE3o encontrado ou per\xEDodo de reuni\xE3o encerrado." }, 409);
  const membership = await env.DB.prepare("SELECT alliance_id FROM alliance_members WHERE kingdom_id=?").bind(kingdomId).first();
  if (!membership || Number(membership.alliance_id) !== Number(rally.alliance_id))
    return reply2({ error: "Voc\xEA n\xE3o pertence \xE0 alian\xE7a deste rally." }, 403);
  const troops = parseTroops(body.troops);
  if (!troops) return reply2({ error: "Informe quantidades inteiras e positivas de tropas v\xE1lidas." }, 400);
  const marchError = await validateMarchCapacity(env, kingdomId, troops);
  if (marchError) return marchError;
  const troopJson = JSON.stringify(troops), count = Object.keys(troops).length, power = troopPower(troops);
  const withdrawal = withdrawalStatement(
    troopJson,
    kingdomId,
    `EXISTS(SELECT 1 FROM alliance_members WHERE kingdom_id=? AND alliance_id=?) AND EXISTS(SELECT 1 FROM rallies r WHERE r.id=? AND r.alliance_id=? AND r.status='gathering' AND r.departure_time>? AND ${rallyTroopsSql("r.id")}+?<=${rallyCapacitySql("r.leader_kingdom_id")}) AND NOT EXISTS(SELECT 1 FROM rally_reinforcements WHERE rally_id=? AND kingdom_id=?)`,
    [kingdomId, membership.alliance_id, rallyId, membership.alliance_id, Math.floor(Date.now() / 1e3), countTroops(troops), rallyId, kingdomId]
  );
  const result = await env.DB.batch([
    env.DB.prepare(withdrawal.sql).bind(...withdrawal.bindings),
    env.DB.prepare("INSERT INTO rally_reinforcements(rally_id,kingdom_id,troop_data,power) SELECT ?,?,?,? WHERE changes()=?").bind(rallyId, kingdomId, troopJson, power, count),
    env.DB.prepare("UPDATE rallies SET total_power=total_power+? WHERE id=? AND status='gathering' AND changes()=1").bind(power, rallyId)
  ]);
  if (Number(result[1]?.meta?.changes || 0) !== 1)
    return reply2({ error: "Tropas insuficientes, rally lotado ou participa\xE7\xE3o j\xE1 registrada." }, 409);
  return reply2({ success: true, power_added: power });
}
async function occupyNode(env, kingdomId, body) {
  const nodeId = String(body.node_id || "").trim();
  if (!/^node_\d{3}$/.test(nodeId)) return reply2({ error: "N\xF3 inv\xE1lido." }, 400);
  const node = await env.DB.prepare("SELECT id,occupied_by,reserved_by_rally FROM resource_nodes WHERE id=?").bind(nodeId).first();
  if (!node) return reply2({ error: "N\xF3 n\xE3o encontrado." }, 404);
  if (node.occupied_by !== null || node.reserved_by_rally) return reply2({ error: "N\xF3 j\xE1 ocupado ou reservado." }, 409);
  const troops = parseTroops(body.troops);
  if (!troops) return reply2({ error: "Envie ao menos uma tropa v\xE1lida para ocupar o n\xF3." }, 400);
  const marchError = await validateMarchCapacity(env, kingdomId, troops);
  if (marchError) return marchError;
  const troopJson = JSON.stringify(troops), count = Object.keys(troops).length, now = Math.floor(Date.now() / 1e3);
  const withdrawal = withdrawalStatement(
    troopJson,
    kingdomId,
    "EXISTS(SELECT 1 FROM resource_nodes WHERE id=? AND occupied_by IS NULL AND reserved_by_rally IS NULL)",
    [nodeId]
  );
  const result = await env.DB.batch([
    env.DB.prepare(withdrawal.sql).bind(...withdrawal.bindings),
    env.DB.prepare("UPDATE resource_nodes SET occupied_by=?,occupation_start=?,garrison_json=?,current_resources=MIN(max_resources,current_resources+CAST(MAX(0,?-last_regen)*regen_rate/3600 AS INTEGER)),last_regen=MAX(last_regen,?) WHERE id=? AND occupied_by IS NULL AND reserved_by_rally IS NULL AND changes()=?").bind(kingdomId, now, JSON.stringify({ owners: { [kingdomId]: troops } }), now, now, nodeId, count),
    env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,'resource_node_occupied',? WHERE changes()=1").bind(kingdomId, JSON.stringify({ nodeId }))
  ]);
  if (Number(result[1]?.meta?.changes || 0) !== 1) return reply2({ error: "Tropas insuficientes ou n\xF3 reservado por outro reino." }, 409);
  return reply2({ success: true, node_id: nodeId });
}
async function collectResources(env, kingdomId, body, returnTroops = false) {
  if (returnTroops && !betaFiveMillion(env)) return reply2({ error: "Retorno com coleta indispon\xEDvel." }, 404);
  const nodeId = String(body.node_id || "").trim();
  const node = await env.DB.prepare("SELECT * FROM resource_nodes WHERE id=?").bind(nodeId).first();
  if (!node || Number(node.occupied_by) !== kingdomId) return reply2({ error: "Seu reino n\xE3o ocupa este n\xF3." }, 403);
  const resource = resourceForNode(node.node_type);
  if (!resource) return reply2({ error: "Tipo de recurso inv\xE1lido." }, 409);
  const now = Math.floor(Date.now() / 1e3), available = nodeRegeneration(node, now);
  const accelerated = betaFiveMillion(env) && Number(node.max_resources) > 0;
  const amount = accelerated ? available >= betaHarvestThreshold(node) ? 5e6 : 0 : Math.floor(available * 0.5);
  if (amount < 1) return reply2({ error: "O n\xF3 ainda n\xE3o acumulou recursos suficientes." }, 409);
  const next = accelerated ? 0 : available - amount;
  const stockClock = Math.max(now, Number(node.last_regen) || 0);
  if (returnTroops) {
    const owners = parseOwnedGarrison(node.garrison_json);
    if (!owners || node.reserved_by_rally) return reply2({ error: "Guarni\xE7\xE3o indispon\xEDvel para retorno seguro." }, 409);
    const result2 = await env.DB.batch([
      env.DB.prepare("UPDATE resource_nodes SET occupied_by=NULL,occupation_start=NULL,garrison_json='{}',current_resources=?,last_regen=? WHERE id=? AND occupied_by=? AND reserved_by_rally IS NULL AND garrison_json=? AND occupation_start IS ? AND last_regen=? AND current_resources=?").bind(next, stockClock, nodeId, kingdomId, node.garrison_json, node.occupation_start, node.last_regen, node.current_resources),
      env.DB.prepare(`UPDATE kingdoms SET ${resource}=${resource}+?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND changes()=1`).bind(amount, kingdomId),
      env.DB.prepare("INSERT INTO resource_ledger(kingdom_id,resource,amount,reason) SELECT ?,?,?,? WHERE changes()=1").bind(kingdomId, resource, amount, "coleta e retorno: " + nodeId),
      env.DB.prepare("INSERT INTO army_units(kingdom_id,unit_type,tier,quantity) SELECT CAST(o.key AS INTEGER),CASE WHEN instr(j.key,'@')>0 THEN substr(j.key,1,instr(j.key,'@')-1) ELSE j.key END,CASE WHEN instr(j.key,'@')>0 THEN CAST(substr(j.key,instr(j.key,'@')+1) AS INTEGER) ELSE 1 END,CAST(j.value AS INTEGER) FROM json_each(?,'$.owners') o,json_each(o.value) j WHERE changes()=1 ON CONFLICT(kingdom_id,unit_type,tier) DO UPDATE SET quantity=quantity+excluded.quantity").bind(node.garrison_json)
    ]);
    if (Number(result2[0]?.meta?.changes || 0) !== 1) return reply2({ error: "O estado do n\xF3 mudou; atualize e tente novamente." }, 409);
    return reply2({ success: true, collected: amount, resource_type: resource, returned: countTroops(owners.find(([id]) => Number(id) === kingdomId)?.[1] || {}), returned_allies: owners.filter(([id]) => Number(id) !== kingdomId).reduce((sum, [, troops]) => sum + countTroops(troops), 0) });
  }
  const result = await env.DB.batch([
    env.DB.prepare("UPDATE resource_nodes SET current_resources=?,last_regen=? WHERE id=? AND occupied_by=? AND garrison_json=? AND occupation_start IS ? AND last_regen=? AND current_resources=?").bind(next, stockClock, nodeId, kingdomId, node.garrison_json, node.occupation_start, node.last_regen, node.current_resources),
    env.DB.prepare(`UPDATE kingdoms SET ${resource}=${resource}+?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND changes()=1`).bind(amount, kingdomId),
    env.DB.prepare("INSERT INTO resource_ledger(kingdom_id,resource,amount,reason) SELECT ?,?,?,? WHERE changes()=1").bind(kingdomId, resource, amount, "coleta de n\xF3 de recurso: " + nodeId)
  ]);
  if (Number(result[0]?.meta?.changes || 0) !== 1) return reply2({ error: "A coleta foi disputada por outra a\xE7\xE3o. Atualize e tente novamente." }, 409);
  return reply2({ success: true, collected: amount, resource_type: resource });
}
function parseOwnedGarrison(raw) {
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || !parsed.owners || typeof parsed.owners !== "object" || Array.isArray(parsed.owners)) return null;
  const owners = Object.entries(parsed.owners);
  if (!owners.length) return null;
  for (const [id, troops] of owners) {
    if (!/^[1-9][0-9]*$/.test(id) || !Number.isSafeInteger(Number(id)) || !parseTroops(troops)) return null;
  }
  return owners;
}
var DETACHED_TROOPS_SQL = "(SELECT COALESCE(SUM(CAST(j.value AS INTEGER)),0) FROM rally_reinforcements rr JOIN rallies r ON r.id=rr.rally_id,json_each(rr.troop_data) j WHERE rr.kingdom_id=? AND r.status IN ('gathering','marching'))+(SELECT COALESCE(SUM(CAST(j.value AS INTEGER)),0) FROM resource_nodes n,json_each(n.garrison_json,'$.owners') o,json_each(o.value) j WHERE n.occupied_by IS NOT NULL AND o.key=CAST(CAST(? AS INTEGER) AS TEXT))+(SELECT COALESCE(SUM(CAST(j.value AS INTEGER)),0) FROM resource_nodes n,json_each(n.garrison_json) j WHERE n.occupied_by=? AND json_type(n.garrison_json,'$.owners') IS NULL AND j.type='integer')";
async function detachedTroops(env, kingdomId) {
  const suffix = expeditionTroopSuffix(env, "?");
  const ids = suffix ? [kingdomId, kingdomId, kingdomId, kingdomId] : [kingdomId, kingdomId, kingdomId];
  const row = await env.DB.prepare("SELECT " + DETACHED_TROOPS_SQL + suffix + " AS total").bind(...ids).first();
  return Number(row?.total || 0);
}
async function recallNode(env, kingdomId, body) {
  const nodeId = String(body.node_id || "").trim();
  const node = await env.DB.prepare("SELECT garrison_json FROM resource_nodes WHERE id=? AND occupied_by=? AND reserved_by_rally IS NULL").bind(nodeId, kingdomId).first();
  if (!node) return reply2({ error: "Este n\xF3 n\xE3o est\xE1 ocupado pelo seu reino ou pertence a um rally." }, 404);
  const owners = parseOwnedGarrison(node.garrison_json);
  const now = Math.floor(Date.now() / 1e3);
  if (!owners) return reply2({ error: "Guarni\xE7\xE3o antiga sem origem comprovada. A devolu\xE7\xE3o exige reconcilia\xE7\xE3o administrativa.", code: "GARRISON_RECONCILIATION_REQUIRED" }, 409);
  const result = await env.DB.batch([
    env.DB.prepare("UPDATE resource_nodes SET occupied_by=NULL,occupation_start=NULL,garrison_json='{}',current_resources=MIN(max_resources,current_resources+CAST(MAX(0,?-last_regen)*regen_rate/3600 AS INTEGER)),last_regen=MAX(last_regen,?) WHERE id=? AND occupied_by=? AND reserved_by_rally IS NULL AND garrison_json=?").bind(now, now, nodeId, kingdomId, node.garrison_json),
    env.DB.prepare("INSERT INTO army_units(kingdom_id,unit_type,tier,quantity) SELECT CAST(o.key AS INTEGER),CASE WHEN instr(j.key,'@')>0 THEN substr(j.key,1,instr(j.key,'@')-1) ELSE j.key END,CASE WHEN instr(j.key,'@')>0 THEN CAST(substr(j.key,instr(j.key,'@')+1) AS INTEGER) ELSE 1 END,CAST(j.value AS INTEGER) FROM json_each(?,'$.owners') o,json_each(o.value) j WHERE changes()=1 ON CONFLICT(kingdom_id,unit_type,tier) DO UPDATE SET quantity=quantity+excluded.quantity").bind(node.garrison_json)
  ]);
  if (Number(result[0]?.meta?.changes || 0) !== 1) return reply2({ error: "O estado do n\xF3 mudou; atualize e tente novamente." }, 409);
  const returned = owners.find(([id]) => Number(id) === kingdomId)?.[1] || {};
  return reply2({ success: true, returned: countTroops(returned), returned_allies: owners.filter(([id]) => Number(id) !== kingdomId).reduce((sum, [, troops]) => sum + countTroops(troops), 0) });
}
async function processDueRallies(env, batchSize = 1) {
  if (!env?.DB) return false;
  const now = Math.floor(Date.now() / 1e3);
  const limit = Math.max(1, Math.min(10, Math.floor(Number(batchSize) || 1)));
  const departures = await env.DB.prepare("UPDATE rallies SET status='marching' WHERE id IN (SELECT id FROM rallies WHERE status='gathering' AND departure_time<=? ORDER BY departure_time,id LIMIT ?)").bind(now, limit).run();
  let changed = Number(departures?.meta?.changes || 0) > 0;
  const due = await env.DB.prepare("SELECT id,leader_kingdom_id,target_id FROM rallies WHERE status='marching' AND arrival_time<=? ORDER BY arrival_time,id LIMIT ?").bind(now, limit).all();
  for (const rally of due.results || []) {
    try {
      const rows2 = await env.DB.prepare("SELECT kingdom_id,troop_data FROM rally_reinforcements WHERE rally_id=? ORDER BY id").bind(rally.id).all();
      const owners = {};
      for (const row of rows2.results || []) {
        if (!Number.isSafeInteger(Number(row.kingdom_id)) || Number(row.kingdom_id) < 1) throw Error("Invalid rally owner");
        let troops;
        try {
          troops = parseTroops(JSON.parse(row.troop_data));
        } catch {
        }
        if (!troops) throw Error("Invalid rally reinforcement");
        owners[String(row.kingdom_id)] = troops;
      }
      if (!Object.hasOwn(owners, String(rally.leader_kingdom_id))) throw Error("Missing rally leader troops");
      const result = await env.DB.batch([
        env.DB.prepare("UPDATE resource_nodes SET occupied_by=?,occupation_start=?,garrison_json=?,reserved_by_rally=NULL,current_resources=MIN(max_resources,current_resources+CAST(MAX(0,?-last_regen)*regen_rate/3600 AS INTEGER)),last_regen=MAX(last_regen,?) WHERE id=? AND reserved_by_rally=? AND occupied_by IS NULL AND EXISTS(SELECT 1 FROM rallies WHERE id=? AND status='marching' AND arrival_time<=?)").bind(rally.leader_kingdom_id, now, JSON.stringify({ owners }), now, now, rally.target_id, rally.id, rally.id, now),
        env.DB.prepare("UPDATE rallies SET status='completed' WHERE id=? AND status='marching' AND changes()=1").bind(rally.id)
      ]);
      if (Number(result[0]?.meta?.changes || 0) === 1) {
        changed = true;
        continue;
      }
      const cancelled = await env.DB.batch([
        env.DB.prepare("UPDATE rallies SET status='cancelled' WHERE id=? AND status='marching' AND EXISTS(SELECT 1 FROM resource_nodes WHERE id=? AND reserved_by_rally=? AND occupied_by IS NOT NULL)").bind(rally.id, rally.target_id, rally.id),
        env.DB.prepare("INSERT INTO army_units(kingdom_id,unit_type,tier,quantity) SELECT CAST(o.key AS INTEGER),CASE WHEN instr(j.key,'@')>0 THEN substr(j.key,1,instr(j.key,'@')-1) ELSE j.key END,CASE WHEN instr(j.key,'@')>0 THEN CAST(substr(j.key,instr(j.key,'@')+1) AS INTEGER) ELSE 1 END,CAST(j.value AS INTEGER) FROM json_each(?,'$.owners') o,json_each(o.value) j WHERE changes()=1 ON CONFLICT(kingdom_id,unit_type,tier) DO UPDATE SET quantity=quantity+excluded.quantity").bind(JSON.stringify({ owners })),
        env.DB.prepare("UPDATE resource_nodes SET reserved_by_rally=NULL WHERE id=? AND reserved_by_rally=? AND changes()>0").bind(rally.target_id, rally.id)
      ]);
      if (cancelled[0]?.meta?.changes) changed = true;
      else console.warn("rally_settlement_deferred", rally.id);
    } catch (error) {
      console.error("rally_settlement_failed", rally.id, String(error?.message || error));
    }
  }
  return changed;
}
async function handleRally(request, env, publicPlayerId, path, body = {}) {
  try {
    const kingdomId = await kingdomForPlayer2(env, publicPlayerId);
    if (!kingdomId) return reply2({ error: "Reino n\xE3o encontrado." }, 404);
    if (request.method === "GET" && path === "world") {
      if (env.ENVIRONMENT === "beta" && await processDueRallies(env, 5)) await notifyWorldChanged(env);
      const [nodes, rallies] = await Promise.all([loadNodes(env, kingdomId), listRallies(env, kingdomId)]);
      return reply2({ nodes, ...rallies, serverTimeMs: Date.now(), collect_return_enabled: betaFiveMillion(env), individual_expeditions: expeditionAccountingEnabled(env), expedition_dispatch_enabled: expeditionDispatchEnabled(env) });
    }
    if (request.method === "GET" && path === "nodes") return reply2({ nodes: await loadNodes(env, kingdomId) });
    if (request.method === "GET" && path === "active") return reply2(await listRallies(env, kingdomId));
    if (request.method !== "POST") return reply2({ error: "M\xE9todo n\xE3o permitido." }, 405);
    if (path === "create") return await createRally(env, kingdomId, body);
    if (path === "join") return await joinRally(env, kingdomId, body);
    if (path === "occupy") {
      if (expeditionAccountingEnabled(env)) return reply2({ error: "Use a marcha individual para novas ocupa\xE7\xF5es." }, 409);
      return await occupyNode(env, kingdomId, body);
    }
    if (path === "collect") return await collectResources(env, kingdomId, body);
    if (path === "collect-return") return await collectResources(env, kingdomId, body, true);
    if (path === "recall") return await recallNode(env, kingdomId, body);
    return reply2({ error: "Rota de guerra inv\xE1lida." }, 404);
  } catch (error) {
    console.error("advanced_warfare_request_failed", String(error?.message || error));
    return reply2({ error: "N\xE3o foi poss\xEDvel processar a opera\xE7\xE3o de guerra." }, 500);
  }
}

// march-slots.js
function level2(value, min, max) {
  const x = Number(value);
  return Number.isSafeInteger(x) ? Math.max(min, Math.min(max, x)) : min;
}
function marchSlots({ castleLevel = 1, militaryLevel = 0, active = 0 } = {}) {
  const castle = level2(castleLevel, 1, 30);
  const research = level2(militaryLevel, 0, 30);
  const current = level2(active, 0, 1e9);
  const max = Math.min(5, 1 + (castle >= 5 ? 1 : 0) + (castle >= 15 ? 1 : 0) + (research >= 5 ? 1 : 0) + (research >= 15 ? 1 : 0));
  return { max, active: current, available: Math.max(0, max - current) };
}

// resource-expeditions.js
var TYPES = ["militia", "swordsman", "spearman", "archer", "crossbowman", "cavalry", "knight", "mage", "catapult", "ram", "trebuchet"];
var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function canonicalExpeditionUnits(raw, capacity) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || !Number.isSafeInteger(capacity) || capacity < 1 || capacity > MAX_MARCH_CAPACITY) return null;
  const keys = Object.keys(raw);
  const parsedKeys = keys.map((key) => coiParseUnitKey(key));
  if (!keys.length || parsedKeys.some((p, i) => !p || !TYPES.includes(p.unit) || !Number.isSafeInteger(raw[keys[i]]) || raw[keys[i]] < 1)) return null;
  const units = {};
  parsedKeys.forEach((p, i) => { units[p.key] = (units[p.key] || 0) + raw[keys[i]]; });
  const quantity = Object.values(units).reduce((sum, n) => sum + n, 0);
  return Number.isSafeInteger(quantity) && quantity <= capacity ? { json: JSON.stringify(units), types: keys.length, quantity } : null;
}
async function dispatchResourceExpedition(db, { kingdomId, nodeId, requestId, units, capacity, maxSlots, marchSpeedPercent = 0, now = Math.floor(Date.now() / 1e3) } = {}) {
  if (!Number.isSafeInteger(kingdomId) || kingdomId < 1 || typeof nodeId !== "string" || !/^node_\d{3}$/.test(nodeId) || typeof requestId !== "string" || !UUID.test(requestId) || !Number.isSafeInteger(maxSlots) || maxSlots < 1 || !Number.isSafeInteger(now) || now < 0) return { ok: false, code: "INVALID_DISPATCH" };
  const formation = canonicalExpeditionUnits(units, MAX_MARCH_CAPACITY);
  if (!formation) return { ok: false, code: "INVALID_FORMATION" };
  requestId = requestId.toLowerCase();
  const id = kingdomId + ":" + requestId, reservation = "expedition:" + id;
  const replay = async () => {
    const row = await db.prepare("SELECT id,node_id,units_json,phase FROM resource_expeditions WHERE kingdom_id=? AND request_id=?").bind(kingdomId, requestId).first();
    if (!row) return null;
    return row.node_id === nodeId && row.units_json === formation.json ? { ok: true, id: row.id, phase: row.phase, replayed: true } : { ok: false, code: "REQUEST_CONFLICT" };
  };
  const prior = await replay();
  if (prior) return prior;
  if (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > MAX_MARCH_CAPACITY || formation.quantity > capacity) return { ok: false, code: "INVALID_FORMATION" };
  const [home, node] = await Promise.all([
    db.prepare("SELECT map_x,map_z FROM kingdoms WHERE id=?").bind(kingdomId).first(),
    db.prepare("SELECT map_x,map_y FROM resource_nodes WHERE id=?").bind(nodeId).first()
  ]);
  if (!home || !node || ![home.map_x, home.map_z, node.map_x, node.map_y].every(Number.isSafeInteger)) return { ok: false, code: "INVALID_COORDINATES" };
  const travel = rallyTravelSeconds({ x: home.map_x, z: home.map_z }, { x: node.map_x, z: node.map_y }, marchSpeedPercent);
  if (travel === null || !Number.isSafeInteger(now + travel)) return { ok: false, code: "INVALID_TRAVEL" };
  const { json: json6, types } = formation;
  const results = await db.batch([
    db.prepare(`UPDATE army_units SET quantity=quantity-CAST((SELECT value FROM json_each(?) WHERE key=unit_type||'@'||tier) AS INTEGER)
   WHERE kingdom_id=? AND unit_type||'@'||tier IN (SELECT key FROM json_each(?))
   AND (SELECT COUNT(*) FROM json_each(?) r JOIN army_units a ON a.kingdom_id=? AND a.unit_type||'@'||a.tier=r.key WHERE a.quantity>=CAST(r.value AS INTEGER))=?
   AND EXISTS(SELECT 1 FROM kingdoms WHERE id=? AND map_x=? AND map_z=?)
   AND EXISTS(SELECT 1 FROM resource_nodes WHERE id=? AND map_x=? AND map_y=? AND occupied_by IS NULL AND reserved_by_rally IS NULL)
   AND NOT EXISTS(SELECT 1 FROM resource_expeditions WHERE kingdom_id=? AND request_id=?)
   AND NOT EXISTS(SELECT 1 FROM resource_expeditions WHERE node_id=? AND phase IN ('outbound','gathering'))
   AND ((SELECT COUNT(*) FROM marches WHERE kingdom_id=? AND status='marching')+
        (SELECT COUNT(*) FROM resource_expeditions WHERE kingdom_id=? AND phase IN ('outbound','gathering','returning')))<?`).bind(json6, kingdomId, json6, json6, kingdomId, types, kingdomId, home.map_x, home.map_z, nodeId, node.map_x, node.map_y, kingdomId, requestId, nodeId, kingdomId, kingdomId, maxSlots),
    db.prepare(`INSERT INTO resource_expeditions(id,kingdom_id,node_id,request_id,units_json,origin_x,origin_z,target_x,target_z,phase,phase_started_at,phase_due_at)
   SELECT ?,?,?,?,?,?,?,?,?,'outbound',?,? WHERE changes()=?`).bind(id, kingdomId, nodeId, requestId, json6, home.map_x, home.map_z, node.map_x, node.map_y, now, now + travel, types),
    db.prepare("UPDATE resource_nodes SET reserved_by_rally=? WHERE id=? AND occupied_by IS NULL AND reserved_by_rally IS NULL AND changes()=1").bind(reservation, nodeId)
  ]);
  if (Number(results[2]?.meta?.changes) === 1) return { ok: true, id, phase: "outbound", replayed: false };
  return await replay() || { ok: false, code: "DISPATCH_BLOCKED" };
}
async function advanceResourceExpeditionArrivals(db, { now = Math.floor(Date.now() / 1e3), limit = 10, kingdomId = null } = {}) {
  if (!Number.isSafeInteger(now) || now < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 50 || kingdomId !== null && (!Number.isSafeInteger(kingdomId) || kingdomId < 1)) throw new RangeError("Invalid arrival batch");
  const result = await db.prepare(`UPDATE resource_expeditions
 SET phase='gathering',phase_started_at=phase_due_at,phase_due_at=NULL,revision=revision+1
 WHERE phase='outbound' AND id IN (
  SELECT e.id FROM resource_expeditions e JOIN resource_nodes n ON n.id=e.node_id
  WHERE e.phase='outbound' AND e.phase_due_at<=?
    AND (? IS NULL OR e.kingdom_id=?)
    AND n.reserved_by_rally='expedition:'||e.id AND n.occupied_by IS NULL
    AND n.map_x=e.target_x AND n.map_y=e.target_z
  ORDER BY e.phase_due_at,e.id LIMIT ?
 )`).bind(now, kingdomId, kingdomId, limit).run();
  return Number(result?.meta?.changes || 0);
}
async function recallEmptyResourceExpedition(db, { kingdomId, id, now = Math.floor(Date.now() / 1e3), marchSpeedPercent = 0 } = {}) {
  if (!Number.isSafeInteger(kingdomId) || kingdomId < 1 || typeof id !== "string" || !Number.isSafeInteger(now) || now < 0) return { ok: false, code: "INVALID_RECALL" };
  const row = await db.prepare("SELECT * FROM resource_expeditions WHERE id=? AND kingdom_id=?").bind(id, kingdomId).first();
  if (!row) return { ok: false, code: "NOT_FOUND" };
  if (["returning", "completed"].includes(row.phase) && row.cargo_amount === 0) return { ok: true, replayed: true, phase: row.phase };
  if (!["outbound", "gathering"].includes(row.phase) || row.cargo_amount !== 0 || now < row.phase_started_at) return { ok: false, code: "RECALL_BLOCKED" };
  const seconds = rallyTravelSeconds({ x: row.target_x, z: row.target_z }, { x: row.origin_x, z: row.origin_z }, marchSpeedPercent);
  if (!Number.isSafeInteger(seconds) || seconds < 1 || !Number.isSafeInteger(now + seconds)) return { ok: false, code: "INVALID_TRAVEL" };
  const reservation = "expedition:" + id;
  const result = await db.batch([
    db.prepare(`UPDATE resource_expeditions SET phase='returning',phase_started_at=?,phase_due_at=?,revision=revision+1
   WHERE id=? AND kingdom_id=? AND phase=? AND revision=? AND cargo_amount=0
   AND EXISTS(SELECT 1 FROM resource_nodes WHERE id=? AND occupied_by IS NULL AND reserved_by_rally=?)`).bind(now, now + seconds, id, kingdomId, row.phase, row.revision, row.node_id, reservation),
    db.prepare("UPDATE resource_nodes SET reserved_by_rally=NULL WHERE id=? AND reserved_by_rally=? AND occupied_by IS NULL AND changes()=1").bind(row.node_id, reservation)
  ]);
  if (Number(result[1]?.meta?.changes) === 1) return { ok: true, replayed: false, phase: "returning" };
  const current = await db.prepare("SELECT phase,cargo_amount FROM resource_expeditions WHERE id=? AND kingdom_id=?").bind(id, kingdomId).first();
  if (current && ["returning", "completed"].includes(current.phase) && current.cargo_amount === 0)
    return { ok: true, replayed: true, phase: current.phase };
  return { ok: false, code: "RECALL_BLOCKED" };
}
async function settleEmptyResourceExpedition(db, { kingdomId, id, now = Math.floor(Date.now() / 1e3) } = {}) {
  if (!Number.isSafeInteger(kingdomId) || kingdomId < 1 || typeof id !== "string" || !Number.isSafeInteger(now) || now < 0) return { ok: false, code: "INVALID_RETURN" };
  const row = await db.prepare("SELECT * FROM resource_expeditions WHERE id=? AND kingdom_id=?").bind(id, kingdomId).first();
  if (!row) return { ok: false, code: "NOT_FOUND" };
  if (row.phase === "completed" && row.cargo_amount === 0) return { ok: true, replayed: true };
  if (row.phase !== "returning" || row.cargo_amount !== 0 || !Number.isSafeInteger(row.phase_due_at) || row.phase_due_at > now) return { ok: false, code: "RETURN_BLOCKED" };
  let formation;
  try {
    formation = canonicalExpeditionUnits(JSON.parse(row.units_json), MAX_MARCH_CAPACITY);
  } catch {
  }
  if (!formation) return { ok: false, code: "INVALID_FORMATION" };
  const result = await db.batch([
    db.prepare(`UPDATE resource_expeditions SET phase='completed',phase_started_at=phase_due_at,phase_due_at=NULL,revision=revision+1
   WHERE id=? AND kingdom_id=? AND phase='returning' AND revision=? AND phase_due_at<=? AND cargo_amount=0 AND units_json=?
   AND NOT EXISTS(SELECT 1 FROM resource_nodes WHERE id=? AND reserved_by_rally=?)`).bind(id, kingdomId, row.revision, now, row.units_json, row.node_id, "expedition:" + id),
    db.prepare(`INSERT INTO army_units(kingdom_id,unit_type,tier,quantity)
   SELECT ?,CASE WHEN instr(key,'@')>0 THEN substr(key,1,instr(key,'@')-1) ELSE key END,CASE WHEN instr(key,'@')>0 THEN CAST(substr(key,instr(key,'@')+1) AS INTEGER) ELSE 1 END,CAST(value AS INTEGER) FROM json_each(?) WHERE changes()=1
   ON CONFLICT(kingdom_id,unit_type,tier) DO UPDATE SET quantity=quantity+excluded.quantity`).bind(kingdomId, formation.json)
  ]);
  if (Number(result[0]?.meta?.changes) === 1) return { ok: true, replayed: false };
  const current = await db.prepare("SELECT phase,cargo_amount FROM resource_expeditions WHERE id=? AND kingdom_id=?").bind(id, kingdomId).first();
  if (current?.phase === "completed" && current.cargo_amount === 0) return { ok: true, replayed: true };
  return { ok: false, code: "RETURN_BLOCKED" };
}
async function settleLoadedResourceExpedition(db, { kingdomId, id, now = Math.floor(Date.now() / 1e3) } = {}) {
  if (!Number.isSafeInteger(kingdomId) || kingdomId < 1 || typeof id !== "string" || !Number.isSafeInteger(now) || now < 0) return { ok: false, code: "INVALID_RETURN" };
  const row = await db.prepare("SELECT * FROM resource_expeditions WHERE id=? AND kingdom_id=?").bind(id, kingdomId).first();
  if (!row) return { ok: false, code: "NOT_FOUND" };
  const resource = row.cargo_resource, amount = row.cargo_amount;
  if (!["food", "wood", "stone", "iron"].includes(resource) || !Number.isSafeInteger(amount) || amount < 1) return { ok: false, code: "INVALID_CARGO" };
  if (row.phase === "completed") return { ok: true, replayed: true, resource, amount };
  if (row.phase !== "returning" || !Number.isSafeInteger(row.phase_due_at) || row.phase_due_at > now) return { ok: false, code: "RETURN_BLOCKED" };
  let formation;
  try {
    formation = canonicalExpeditionUnits(JSON.parse(row.units_json), MAX_MARCH_CAPACITY);
  } catch {
  }
  if (!formation) return { ok: false, code: "INVALID_FORMATION" };
  const result = await db.batch([
    db.prepare(`UPDATE resource_expeditions SET phase='completed',phase_started_at=phase_due_at,phase_due_at=NULL,revision=revision+1
   WHERE id=? AND kingdom_id=? AND phase='returning' AND revision=? AND phase_due_at<=? AND cargo_resource=? AND cargo_amount=? AND units_json=?
   AND EXISTS(SELECT 1 FROM kingdoms WHERE id=? AND typeof(${resource})='integer' AND ${resource}>=0 AND ${resource}<=? AND typeof(${resource}_capacity)='integer' AND ${resource}_capacity>=${resource} AND ${resource}_capacity-${resource}>=?)
   AND NOT EXISTS(SELECT 1 FROM resource_nodes WHERE id=? AND reserved_by_rally=?)`).bind(id, kingdomId, row.revision, now, resource, amount, row.units_json, kingdomId, Number.MAX_SAFE_INTEGER - amount, amount, row.node_id, "expedition:" + id),
    db.prepare(`UPDATE kingdoms SET ${resource}=${resource}+?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND changes()=1`).bind(amount, kingdomId),
    db.prepare("INSERT INTO resource_ledger(kingdom_id,resource,amount,reason) SELECT ?,?,?,? WHERE changes()=1").bind(kingdomId, resource, amount, "expedition:" + id),
    db.prepare(`INSERT INTO army_units(kingdom_id,unit_type,tier,quantity)
   SELECT ?,CASE WHEN instr(key,'@')>0 THEN substr(key,1,instr(key,'@')-1) ELSE key END,CASE WHEN instr(key,'@')>0 THEN CAST(substr(key,instr(key,'@')+1) AS INTEGER) ELSE 1 END,CAST(value AS INTEGER) FROM json_each(?) WHERE changes()=1
   ON CONFLICT(kingdom_id,unit_type,tier) DO UPDATE SET quantity=quantity+excluded.quantity`).bind(kingdomId, formation.json),
    ...expeditionMaterialStatements(db, kingdomId, id, resource)
  ]);
  if (Number(result[0]?.meta?.changes) === 1) return { ok: true, replayed: false, resource, amount, materials: expeditionMaterialDrops(resource).map(([key, qty]) => ({ itemKey: key, quantity: qty })) };
  const current = await db.prepare("SELECT phase,cargo_resource,cargo_amount FROM resource_expeditions WHERE id=? AND kingdom_id=?").bind(id, kingdomId).first();
  if (current?.phase === "completed" && current.cargo_resource === resource && current.cargo_amount === amount)
    return { ok: true, replayed: true, resource, amount };
  return { ok: false, code: "RETURN_BLOCKED" };
}
async function harvestResourceExpedition(env, { kingdomId, id, now = Math.floor(Date.now() / 1e3), marchSpeedPercent = 0 } = {}) {
  if (!expeditionHarvestEnabled(env)) return { ok: false, code: "DISABLED" };
  if (!Number.isSafeInteger(kingdomId) || kingdomId < 1 || typeof id !== "string" || !Number.isSafeInteger(now) || now < 0) return { ok: false, code: "INVALID_HARVEST" };
  const db = env.DB;
  const row = await db.prepare("SELECT * FROM resource_expeditions WHERE id=? AND kingdom_id=?").bind(id, kingdomId).first();
  if (!row) return { ok: false, code: "NOT_FOUND" };
  if (["returning", "completed"].includes(row.phase) && row.cargo_amount > 0) return { ok: true, replayed: true, resource: row.cargo_resource, amount: row.cargo_amount };
  if (row.phase !== "gathering" || row.cargo_amount !== 0 || now < row.phase_started_at) return { ok: false, code: "HARVEST_BLOCKED" };
  const replayOrBlocked = async () => {
    const current = await db.prepare("SELECT phase,cargo_resource,cargo_amount FROM resource_expeditions WHERE id=? AND kingdom_id=?").bind(id, kingdomId).first();
    if (current && ["returning", "completed"].includes(current.phase) && current.cargo_amount > 0)
      return { ok: true, replayed: true, resource: current.cargo_resource, amount: current.cargo_amount };
    return { ok: false, code: "HARVEST_BLOCKED" };
  };
  const node = await db.prepare("SELECT * FROM resource_nodes WHERE id=?").bind(row.node_id).first();
  const resources = { mine: "iron", forest: "wood", farm: "food", quarry: "stone" };
  if (!node || !Object.hasOwn(resources, node.node_type) || node.reserved_by_rally !== "expedition:" + id || node.occupied_by !== null || node.map_x !== row.target_x || node.map_y !== row.target_z) return await replayOrBlocked();
  const stock = node.current_resources, max = node.max_resources, rate = node.regen_rate, last = node.last_regen;
  if (![stock, max, rate, last].every(Number.isSafeInteger) || stock < 0 || max < 1 || stock > max || rate < 0 || last < 0 || last > now) return { ok: false, code: "INVALID_STOCK" };
  const regenerated = (now - last) * rate;
  if (!Number.isSafeInteger(regenerated) || !Number.isSafeInteger(stock + Math.floor(regenerated / 3600))) return { ok: false, code: "INVALID_STOCK" };
  const available = Math.min(max, stock + Math.floor(regenerated / 3600));
  if (available < Math.max(1, Math.floor(max * 0.8))) return { ok: false, code: "NOT_READY" };
  const seconds = rallyTravelSeconds({ x: row.target_x, z: row.target_z }, { x: row.origin_x, z: row.origin_z }, marchSpeedPercent);
  if (!Number.isSafeInteger(seconds) || seconds < 1 || !Number.isSafeInteger(now + seconds)) return { ok: false, code: "INVALID_TRAVEL" };
  const resource = resources[node.node_type], gatherPercent = await gatherPercentForKingdom(env, kingdomId), amount = Math.floor(5e6 * (1 + gatherPercent / 100)), reservation = "expedition:" + id;
  const result = await db.batch([
    db.prepare(`UPDATE resource_expeditions SET phase='returning',phase_started_at=?,phase_due_at=?,cargo_resource=?,cargo_amount=?,revision=revision+1
   WHERE id=? AND kingdom_id=? AND phase='gathering' AND revision=? AND cargo_amount=0
   AND EXISTS(SELECT 1 FROM resource_nodes WHERE id=? AND reserved_by_rally=? AND occupied_by IS NULL AND map_x=? AND map_y=?
    AND node_type=? AND current_resources=? AND max_resources=? AND regen_rate=? AND last_regen=?)`).bind(now, now + seconds, resource, amount, id, kingdomId, row.revision, row.node_id, reservation, row.target_x, row.target_z, node.node_type, stock, max, rate, last),
    db.prepare("UPDATE resource_nodes SET reserved_by_rally=NULL,current_resources=0,last_regen=? WHERE id=? AND reserved_by_rally=? AND changes()=1").bind(now, row.node_id, reservation)
  ]);
  return Number(result[1]?.meta?.changes) === 1 ? { ok: true, replayed: false, resource, amount, baseAmount: 5e6, gatherPercent, materials: expeditionMaterialDrops(resource).map(([key, qty]) => ({ itemKey: key, quantity: qty })) } : await replayOrBlocked();
}
async function recoverOrphanedResourceExpedition(db, row, now) {
  const seconds = rallyTravelSeconds({ x: row.target_x, z: row.target_z }, { x: row.origin_x, z: row.origin_z });
  if (!Number.isSafeInteger(seconds) || seconds < 1 || !Number.isSafeInteger(now + seconds)) return false;
  const result = await db.batch([
    db.prepare(`UPDATE resource_expeditions SET phase='returning',phase_started_at=?,phase_due_at=?,revision=revision+1
   WHERE id=? AND kingdom_id=? AND phase=? AND revision=? AND cargo_amount=0
   AND phase_started_at<=? AND (phase='gathering' OR phase_due_at<=?)
   AND NOT EXISTS(SELECT 1 FROM resource_nodes n WHERE n.id=resource_expeditions.node_id
    AND n.reserved_by_rally='expedition:'||resource_expeditions.id AND n.occupied_by IS NULL
    AND n.map_x=resource_expeditions.target_x AND n.map_y=resource_expeditions.target_z)`).bind(now, now + seconds, row.id, row.kingdom_id, row.phase, row.revision, now, now),
    db.prepare("UPDATE resource_nodes SET reserved_by_rally=NULL WHERE id=? AND reserved_by_rally=? AND changes()=1").bind(row.node_id, "expedition:" + row.id)
  ]);
  return Number(result[0]?.meta?.changes) === 1;
}
async function reconcileKingdomResourceExpeditions(db, { kingdomId, now = Math.floor(Date.now() / 1e3), limit = 5, settleLoaded = settleLoadedResourceExpedition } = {}) {
  if (!Number.isSafeInteger(kingdomId) || kingdomId < 1 || !Number.isSafeInteger(now) || now < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 10) throw new RangeError("Invalid expedition reconciliation batch");
  const arrivals = await advanceResourceExpeditionArrivals(db, { kingdomId, now, limit });
  const remaining = limit - arrivals;
  const summary = { arrivals, completed: 0, recovered: 0, deferred: 0, errors: 0 };
  if (remaining <= 0) return summary;
  const due = await db.prepare("SELECT id,cargo_amount FROM resource_expeditions WHERE kingdom_id=? AND phase='returning' AND phase_due_at<=? ORDER BY phase_due_at,id LIMIT ?").bind(kingdomId, now, remaining).all();
  for (const row of due.results || []) {
    try {
      const settle = row.cargo_amount === 0 ? settleEmptyResourceExpedition : settleLoaded;
      const result = await settle(db, { kingdomId, id: row.id, now });
      if (result.ok) {
        if (!result.replayed) summary.completed++;
      } else summary.deferred++;
    } catch {
      summary.errors++;
    }
  }
  const orphanBudget = remaining - (due.results || []).length;
  if (orphanBudget > 0) {
    const orphans = await db.prepare(`SELECT e.* FROM resource_expeditions e WHERE e.kingdom_id=? AND e.cargo_amount=0
   AND e.phase_started_at<=? AND (e.phase='gathering' OR (e.phase='outbound' AND e.phase_due_at<=?))
   AND NOT EXISTS(SELECT 1 FROM resource_nodes n WHERE n.id=e.node_id AND n.reserved_by_rally='expedition:'||e.id
    AND n.occupied_by IS NULL AND n.map_x=e.target_x AND n.map_y=e.target_z)
   ORDER BY COALESCE(e.phase_due_at,e.phase_started_at),e.id LIMIT ?`).bind(kingdomId, now, now, orphanBudget).all();
    for (const row of orphans.results || []) {
      try {
        if (await recoverOrphanedResourceExpedition(db, row, now)) summary.recovered++;
        else summary.deferred++;
      } catch {
        summary.errors++;
      }
    }
  }
  return summary;
}
async function listKingdomResourceExpeditions(db, { kingdomId, limit = 10 } = {}) {
  if (!Number.isSafeInteger(kingdomId) || kingdomId < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 20) throw new RangeError("Invalid expedition list");
  const rows2 = await db.prepare(`SELECT id,node_id,origin_x,origin_z,target_x,target_z,phase,phase_started_at,phase_due_at,cargo_resource,cargo_amount,revision
  FROM resource_expeditions WHERE kingdom_id=? AND phase IN ('outbound','gathering','returning')
  ORDER BY phase_started_at,id LIMIT ?`).bind(kingdomId, limit).all();
  return (rows2.results || []).map((r) => {
    const home = { x: r.origin_x, z: r.origin_z }, node = { x: r.target_x, z: r.target_z };
    const returning = r.phase === "returning", gathering = r.phase === "gathering";
    return {
      id: r.id,
      nodeId: r.node_id,
      phase: r.phase,
      origin: returning || gathering ? node : home,
      destination: returning ? home : node,
      startedAt: r.phase_started_at,
      dueAt: r.phase_due_at,
      cargoResource: r.cargo_resource,
      cargoAmount: r.cargo_amount,
      revision: r.revision
    };
  });
}
async function reconcileDueResourceExpeditions(db, { now = Math.floor(Date.now() / 1e3), kingdomLimit = 2, perKingdom = 3, settleLoaded = settleLoadedResourceExpedition } = {}) {
  if (!Number.isSafeInteger(now) || now < 0 || !Number.isSafeInteger(kingdomLimit) || kingdomLimit < 1 || kingdomLimit > 5 || !Number.isSafeInteger(perKingdom) || perKingdom < 1 || perKingdom > 5) throw new RangeError("Invalid scheduled expedition batch");
  const due = await db.prepare(`SELECT e.kingdom_id,MIN(COALESCE(e.phase_due_at,e.phase_started_at)) AS due_at FROM resource_expeditions e
 WHERE (e.phase IN ('outbound','returning') AND e.phase_due_at<=?)
 OR (e.phase='gathering' AND e.phase_started_at<=? AND NOT EXISTS(SELECT 1 FROM resource_nodes n WHERE n.id=e.node_id AND n.reserved_by_rally='expedition:'||e.id AND n.occupied_by IS NULL AND n.map_x=e.target_x AND n.map_y=e.target_z))
 GROUP BY e.kingdom_id ORDER BY due_at,e.kingdom_id LIMIT ?`).bind(now, now, kingdomLimit).all();
  const total = { kingdoms: 0, arrivals: 0, completed: 0, recovered: 0, deferred: 0, errors: 0 };
  for (const row of due.results || []) {
    total.kingdoms++;
    try {
      const result = await reconcileKingdomResourceExpeditions(db, { kingdomId: row.kingdom_id, now, limit: perKingdom, settleLoaded });
      for (const key of ["arrivals", "completed", "recovered", "deferred", "errors"]) total[key] += result[key];
    } catch {
      total.errors++;
    }
  }
  return total;
}

// resource-expedition-overflow.js
var RESOURCE = /* @__PURE__ */ new Set(["food", "wood", "stone", "iron"]);
var UUID2 = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
var positive = (n) => Number.isSafeInteger(n) && n > 0;
var changes = (r) => Number(r?.meta?.changes || 0);
var validId = (id) => typeof id === "string" && id.length > 0 && id.length <= 128;
async function settleExpeditionOverflow(db, { kingdomId, id, now = Math.floor(Date.now() / 1e3) } = {}) {
  if (!positive(kingdomId) || !validId(id) || !Number.isSafeInteger(now) || now < 0) return { ok: false, code: "INVALID_RETURN" };
  const read = () => db.prepare("SELECT * FROM resource_expeditions WHERE kingdom_id=? AND id=?").bind(kingdomId, id).first();
  const replay = async () => {
    const entry = await db.prepare("SELECT resource,original_amount FROM resource_expedition_overflow WHERE kingdom_id=? AND expedition_id=?").bind(kingdomId, id).first();
    return entry ? { ok: true, replayed: true, resource: entry.resource, amount: entry.original_amount } : null;
  };
  const row = await read();
  if (!row) return { ok: false, code: "NOT_FOUND" };
  if (row.phase === "completed") return await replay() || { ok: false, code: "RETURN_BLOCKED" };
  const resource = row.cargo_resource, amount = row.cargo_amount;
  if (row.phase !== "returning" || !RESOURCE.has(resource) || !positive(amount) || !Number.isSafeInteger(row.phase_due_at) || row.phase_due_at > now) return { ok: false, code: "RETURN_BLOCKED" };
  let formation;
  try {
    formation = canonicalExpeditionUnits(JSON.parse(row.units_json), MAX_MARCH_CAPACITY);
  } catch {
  }
  if (!formation) return { ok: false, code: "INVALID_FORMATION" };
  const result = await db.batch([
    db.prepare(`UPDATE resource_expeditions SET phase='completed',phase_started_at=phase_due_at,phase_due_at=NULL,revision=revision+1
   WHERE id=? AND kingdom_id=? AND phase='returning' AND revision=? AND phase_due_at<=? AND cargo_resource=? AND cargo_amount=? AND units_json=?
   AND EXISTS(SELECT 1 FROM kingdoms WHERE id=? AND typeof(${resource})='integer' AND ${resource}>=0 AND typeof(${resource}_capacity)='integer' AND ${resource}_capacity>=${resource} AND ${resource}_capacity-${resource}<?)
   AND NOT EXISTS(SELECT 1 FROM resource_nodes WHERE id=? AND reserved_by_rally=?)`).bind(id, kingdomId, row.revision, now, resource, amount, row.units_json, kingdomId, amount, row.node_id, "expedition:" + id),
    db.prepare("INSERT INTO resource_expedition_overflow(expedition_id,kingdom_id,resource,original_amount,remaining) SELECT id,kingdom_id,cargo_resource,cargo_amount,cargo_amount FROM resource_expeditions WHERE id=? AND kingdom_id=? AND changes()=1").bind(id, kingdomId),
    db.prepare(`INSERT INTO army_units(kingdom_id,unit_type,tier,quantity)
   SELECT ?,CASE WHEN instr(key,'@')>0 THEN substr(key,1,instr(key,'@')-1) ELSE key END,CASE WHEN instr(key,'@')>0 THEN CAST(substr(key,instr(key,'@')+1) AS INTEGER) ELSE 1 END,CAST(value AS INTEGER) FROM json_each(?) WHERE changes()=1
   ON CONFLICT(kingdom_id,unit_type,tier) DO UPDATE SET quantity=quantity+excluded.quantity`).bind(kingdomId, formation.json),
    ...expeditionMaterialStatements(db, kingdomId, id, resource)
  ]);
  if (changes(result[0]) === 1) return { ok: true, replayed: false, resource, amount, materials: expeditionMaterialDrops(resource).map(([key, qty]) => ({ itemKey: key, quantity: qty })) };
  return await replay() || { ok: false, code: "RETURN_BLOCKED" };
}
async function claimExpeditionOverflow(db, { kingdomId, id, requestId, amount } = {}) {
  if (!positive(kingdomId) || !validId(id) || typeof requestId !== "string" || !UUID2.test(requestId) || !positive(amount)) return { ok: false, code: "INVALID_CLAIM" };
  requestId = requestId.toLowerCase();
  const replay = async () => {
    const row = await db.prepare("SELECT expedition_id,amount FROM resource_expedition_overflow_claims WHERE kingdom_id=? AND request_id=?").bind(kingdomId, requestId).first();
    if (!row) return null;
    return row.expedition_id === id && row.amount === amount ? { ok: true, replayed: true, amount } : { ok: false, code: "REQUEST_CONFLICT" };
  };
  const prior = await replay();
  if (prior) return prior;
  const entry = await db.prepare("SELECT resource FROM resource_expedition_overflow WHERE kingdom_id=? AND expedition_id=?").bind(kingdomId, id).first();
  if (!entry || !RESOURCE.has(entry.resource)) return { ok: false, code: "NOT_FOUND" };
  const resource = entry.resource;
  const result = await db.batch([
    db.prepare(`INSERT INTO resource_expedition_overflow_claims(kingdom_id,request_id,expedition_id,amount)
   SELECT ?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM resource_expedition_overflow_claims WHERE kingdom_id=? AND request_id=?)
   AND EXISTS(SELECT 1 FROM resource_expedition_overflow WHERE kingdom_id=? AND expedition_id=? AND resource=? AND remaining>=?)
   AND EXISTS(SELECT 1 FROM kingdoms WHERE id=? AND typeof(${resource})='integer' AND ${resource}>=0 AND ${resource}<=? AND typeof(${resource}_capacity)='integer' AND ${resource}_capacity>=${resource} AND ${resource}_capacity-${resource}>=?)`).bind(kingdomId, requestId, id, amount, kingdomId, requestId, kingdomId, id, resource, amount, kingdomId, Number.MAX_SAFE_INTEGER - amount, amount),
    db.prepare("UPDATE resource_expedition_overflow SET remaining=remaining-? WHERE kingdom_id=? AND expedition_id=? AND changes()=1").bind(amount, kingdomId, id),
    db.prepare(`UPDATE kingdoms SET ${resource}=${resource}+?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND changes()=1`).bind(amount, kingdomId),
    db.prepare("INSERT INTO resource_ledger(kingdom_id,resource,amount,reason) SELECT ?,?,?,? WHERE changes()=1").bind(kingdomId, resource, amount, "expedition-overflow:" + id + ":" + requestId)
  ]);
  if (changes(result[0]) === 1) return { ok: true, replayed: false, amount };
  const final = await db.prepare(`SELECT c.expedition_id AS claimed_id,c.amount AS claimed_amount,o.remaining
  FROM (SELECT 1) AS anchor
  LEFT JOIN resource_expedition_overflow_claims c ON c.kingdom_id=? AND c.request_id=?
  LEFT JOIN resource_expedition_overflow o ON o.kingdom_id=? AND o.expedition_id=?`).bind(kingdomId, requestId, kingdomId, id).first();
  if (final?.claimed_id != null) return final.claimed_id === id && final.claimed_amount === amount ? { ok: true, replayed: true, amount } : { ok: false, code: "REQUEST_CONFLICT" };
  if (Number.isSafeInteger(final?.remaining) && final.remaining < amount) return { ok: false, code: "CLAIM_EXHAUSTED" };
  return { ok: false, code: "CLAIM_BLOCKED" };
}
async function listExpeditionOverflow(db, { kingdomId, after = "", limit = 20 } = {}) {
  if (!positive(kingdomId) || typeof after !== "string" || after.length > 128 || !positive(limit) || limit > 50) throw new RangeError("Invalid overflow list");
  const result = await db.prepare("SELECT expedition_id,resource,original_amount,remaining FROM resource_expedition_overflow WHERE kingdom_id=? AND remaining>0 AND expedition_id>? ORDER BY expedition_id LIMIT ?").bind(kingdomId, after, limit + 1).all();
  const rows2 = result.results || [];
  const entries = rows2.slice(0, limit).map((row) => ({ id: row.expedition_id, resource: row.resource, amount: row.original_amount, remaining: row.remaining }));
  return { entries, nextCursor: rows2.length > limit ? entries[entries.length - 1].id : null };
}
function loadedSettlementForEnvironment(env) {
  if (!expeditionOverflowSettlementEnabled(env)) return settleLoadedResourceExpedition;
  return async (db, args) => {
    const direct = await settleLoadedResourceExpedition(db, args);
    if (direct.ok || direct.code !== "RETURN_BLOCKED") return direct;
    const overflow = await settleExpeditionOverflow(db, args);
    return overflow.ok ? overflow : direct;
  };
}

// resource-expedition-api.js
var reply3 = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
async function handleResourceExpedition(request, env, publicPlayerId, path, body = {}) {
  if (!expeditionAccountingEnabled(env)) return reply3({ error: "Expedi\xE7\xF5es indispon\xEDveis." }, 404);
  const overflowPath = path === "overflow-list" || path === "overflow-claim";
  if (overflowPath && !expeditionOverflowAccessEnabled(env)) return reply3({ error: "Dep\xF3sito protegido indispon\xEDvel." }, 404);
  if (!["list", "dispatch", "harvest", "recall", "overflow-list", "overflow-claim"].includes(path)) return reply3({ error: "Rota inv\xE1lida." }, 404);
  if (request.method !== (path === "list" || path === "overflow-list" ? "GET" : "POST")) return reply3({ error: "M\xE9todo n\xE3o permitido." }, 405);
  if (typeof publicPlayerId !== "string" || !publicPlayerId) return reply3({ error: "Sess\xE3o inv\xE1lida." }, 401);
  if (path === "dispatch" && !expeditionDispatchEnabled(env)) return reply3({ error: "Novas expedi\xE7\xF5es indispon\xEDveis." }, 409);
  const kingdom = await env.DB.prepare("SELECT k.id,k.castle_level FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?").bind(publicPlayerId).first();
  const kingdomId = Number(kingdom?.id);
  if (!Number.isSafeInteger(kingdomId) || kingdomId < 1) return reply3({ error: "Reino n\xE3o encontrado." }, 404);
  if (path === "overflow-list") {
    const cursor = new URL(request.url).searchParams.get("after") || "";
    if (cursor.length > 128) return reply3({ error: "Cursor inv\xE1lido." }, 400);
    return reply3(await listExpeditionOverflow(env.DB, { kingdomId, after: cursor }));
  }
  if (path === "overflow-claim") {
    if (!body || typeof body !== "object" || Array.isArray(body)) return reply3({ error: "Solicita\xE7\xE3o inv\xE1lida." }, 400);
    if (typeof body.id !== "string" || body.id.length > 80 || !body.id.startsWith(kingdomId + ":")) return reply3({ error: "Dep\xF3sito n\xE3o encontrado." }, 404);
    const result2 = await claimExpeditionOverflow(env.DB, { kingdomId, id: body.id, requestId: body.requestId, amount: body.amount });
    return result2.ok ? reply3(result2) : reply3({ error: "Resgate indispon\xEDvel.", code: result2.code }, result2.code === "NOT_FOUND" ? 404 : result2.code.startsWith("INVALID_") ? 400 : 409);
  }
  const now = Math.floor(Date.now() / 1e3);
  const reconciliation = await reconcileKingdomResourceExpeditions(env.DB, { kingdomId, now, limit: 5, settleLoaded: loadedSettlementForEnvironment(env) });
  if (reconciliation.arrivals || reconciliation.completed || reconciliation.recovered) await notifyWorldChanged(env);
  if (path === "list") return reply3({ expeditions: await listKingdomResourceExpeditions(env.DB, { kingdomId }), dispatchEnabled: expeditionDispatchEnabled(env), serverTime: now });
  if (!body || typeof body !== "object" || Array.isArray(body)) return reply3({ error: "Solicita\xE7\xE3o inv\xE1lida." }, 400);
  let result;
  const pet = await getPetBonuses(env, kingdomId);
  const marchSpeedPercent = pet.marchSpeedPercent;
  if (path === "dispatch") {
    const [capacity, research] = await Promise.all([marchCapacityForKingdom(env.DB, kingdomId), env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key='military'").bind(kingdomId).first()]);
    const slots = marchSlots({ castleLevel: kingdom.castle_level, militaryLevel: research?.level });
    result = await dispatchResourceExpedition(env.DB, { kingdomId, nodeId: body.nodeId, requestId: body.requestId, units: body.units, capacity: capacity.maximum, maxSlots: slots.max, marchSpeedPercent, now });
  } else {
    if (typeof body.id !== "string" || body.id.length > 80 || !body.id.startsWith(kingdomId + ":")) return reply3({ error: "Expedi\xE7\xE3o n\xE3o encontrada." }, 404);
    const args = { kingdomId, id: body.id, marchSpeedPercent, now };
    result = path === "harvest" ? await harvestResourceExpedition(env, args) : await recallEmptyResourceExpedition(env.DB, args);
  }
  if (!result.ok) return reply3({ error: "Opera\xE7\xE3o de expedi\xE7\xE3o indispon\xEDvel.", code: result.code }, result.code === "NOT_FOUND" ? 404 : result.code.startsWith("INVALID_") ? 400 : 409);
  if (!result.replayed) await notifyWorldChanged(env);
  return reply3(result, path === "dispatch" && !result.replayed ? 201 : 200);
}

// march-scheduler-policy.js
var MAX_DUE_KINGDOMS_PER_TICK = 4;
var MAX_DUE_MARCHES_PER_KINGDOM = 2;
var DUE_MARCH_KINGDOMS_SQL = "SELECT kingdom_id FROM marches WHERE status='marching' AND arrives_at<=? GROUP BY kingdom_id ORDER BY MIN(arrives_at), kingdom_id LIMIT ?";
async function resolveDueMarchKingdoms({
  db,
  now,
  resolveKingdom,
  onFailure = () => {
  },
  realmLimit = MAX_DUE_KINGDOMS_PER_TICK,
  marchLimit = MAX_DUE_MARCHES_PER_KINGDOM
} = {}) {
  if (!db || typeof resolveKingdom !== "function") {
    throw new Error("Missing scheduler database or settlement handler");
  }
  const maxRealms = Math.max(1, Math.min(
    MAX_DUE_KINGDOMS_PER_TICK,
    Math.floor(Number(realmLimit) || 1)
  ));
  const maxMarches = Math.max(1, Math.min(
    MAX_DUE_MARCHES_PER_KINGDOM,
    Math.floor(Number(marchLimit) || 1)
  ));
  const queryAt = typeof now === "string" && Number.isFinite(Date.parse(now)) ? now : (/* @__PURE__ */ new Date()).toISOString();
  const due = await db.prepare(DUE_MARCH_KINGDOMS_SQL).bind(queryAt, maxRealms).all();
  let completed = 0, failed = 0;
  const reportFailure = async (id, error) => {
    try {
      await onFailure(id, error);
    } catch {
      console.warn("Beta march failure reporter failed; continuing tick");
    }
  };
  for (const row of (due.results || []).slice(0, maxRealms)) {
    const id = Number(row.kingdom_id);
    if (!Number.isSafeInteger(id) || id <= 0) {
      failed++;
      await reportFailure(row.kingdom_id, new Error("Invalid realm identifier"));
      continue;
    }
    try {
      await resolveKingdom(id, maxMarches);
      completed++;
    } catch (error) {
      failed++;
      await reportFailure(id, error);
    }
  }
  return { selected: completed + failed, completed, failed };
}

// expedition-schema-health.js
var REQUIRED_INDEXES = {
  idx_resource_expeditions_active_node: "CREATE UNIQUE INDEX idx_resource_expeditions_active_node ON resource_expeditions(node_id) WHERE phase IN ('outbound','gathering')",
  idx_resource_expeditions_due: "CREATE INDEX idx_resource_expeditions_due ON resource_expeditions(phase,phase_due_at,id) WHERE phase IN ('outbound','returning')",
  idx_resource_expeditions_kingdom: "CREATE INDEX idx_resource_expeditions_kingdom ON resource_expeditions(kingdom_id,phase)",
  idx_expedition_return_due: "CREATE INDEX idx_expedition_return_due ON resource_expeditions(kingdom_id,phase_due_at,id) WHERE phase='returning'"
};
function normalizedIndexSql(sql) {
  if (typeof sql !== "string") return null;
  const tokens = sql.match(/'(?:''|[^'])*'|[A-Za-z_][A-Za-z0-9_]*|[^\s]/g);
  if (!tokens) return null;
  return tokens.map((t) => t.startsWith("'") ? t : t.toLowerCase()).join(" ").replace(/^create (unique )?index if not exists /, "create $1index ").replace(/ ;$/, "");
}
async function inspectExpeditionSchema(db) {
  try {
    const result = await db.prepare("SELECT name,sql FROM sqlite_master WHERE type='index' AND tbl_name='resource_expeditions'").all();
    const definitions = new Map((result.results || []).map((row) => [row.name, row.sql]));
    if (!Object.entries(REQUIRED_INDEXES).every(([name, sql]) => normalizedIndexSql(definitions.get(name)) === normalizedIndexSql(sql))) return false;
    const listed = await db.prepare('PRAGMA index_list("resource_expeditions")').all();
    let requestUnique = false;
    for (const index of listed.results || []) {
      if (index.unique !== 1 || index.partial !== 0 || index.origin !== "u" || typeof index.name !== "string" || !/^sqlite_autoindex_resource_expeditions_[0-9]+$/.test(index.name)) continue;
      const info = await db.prepare(`PRAGMA index_info("${index.name}")`).all();
      const columns = [...info.results || []].sort((a, b) => a.seqno - b.seqno);
      if (columns.length === 2 && columns[0].seqno === 0 && columns[0].name === "kingdom_id" && columns[1].seqno === 1 && columns[1].name === "request_id") {
        requestUnique = true;
        break;
      }
    }
    if (!requestUnique) return false;
    await db.prepare("SELECT id,kingdom_id,node_id,request_id,units_json,origin_x,origin_z,target_x,target_z,phase,phase_started_at,phase_due_at,cargo_resource,cargo_amount,revision FROM resource_expeditions LIMIT 0").all();
    return true;
  } catch {
    return false;
  }
}
async function inspectExpeditionOverflowSchema(db) {
  try {
    const tableSql = new Map((await db.prepare("SELECT name,sql FROM sqlite_master WHERE type='table' AND name IN ('resource_expedition_overflow','resource_expedition_overflow_claims')").all()).results?.map((row) => [row.name, row.sql]) || []);
    const canonicalTables = [
      [
        "resource_expedition_overflow",
        "CREATE TABLE resource_expedition_overflow (\n expedition_id TEXT PRIMARY KEY NOT NULL REFERENCES resource_expeditions(id) ON DELETE CASCADE,\n kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,\n resource TEXT NOT NULL CHECK(resource IN ('food','wood','stone','iron')),\n original_amount INTEGER NOT NULL CHECK(typeof(original_amount)='integer' AND original_amount BETWEEN 1 AND 9007199254740991),\n remaining INTEGER NOT NULL CHECK(typeof(remaining)='integer' AND remaining BETWEEN 0 AND original_amount)\n)"
      ],
      [
        "resource_expedition_overflow_claims",
        "CREATE TABLE resource_expedition_overflow_claims (\n kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,\n request_id TEXT NOT NULL,\n expedition_id TEXT NOT NULL REFERENCES resource_expedition_overflow(expedition_id) ON DELETE CASCADE,\n amount INTEGER NOT NULL CHECK(typeof(amount)='integer' AND amount BETWEEN 1 AND 9007199254740991),\n PRIMARY KEY(kingdom_id,request_id)\n)"
      ]
    ];
    if (!canonicalTables.every(([name, sql]) => normalizedIndexSql(tableSql.get(name)) === normalizedIndexSql(sql))) return false;
    const specs = [
      ["resource_expedition_overflow", ["expedition_id"], ["expedition_id", "kingdom_id", "resource", "original_amount", "remaining"]],
      ["resource_expedition_overflow_claims", ["kingdom_id", "request_id"], ["kingdom_id", "request_id", "expedition_id", "amount"]]
    ];
    for (const [table, keys, required] of specs) {
      const rows2 = (await db.prepare('PRAGMA table_info("' + table + '")').all()).results || [];
      const columns = new Map(rows2.map((row) => [row.name, row]));
      if (!required.every((name) => columns.get(name)?.notnull === 1)) return false;
      const pk = rows2.filter((row) => row.pk > 0).sort((a, b) => a.pk - b.pk);
      if (pk.length !== keys.length || !keys.every((name, i) => pk[i].name === name && pk[i].pk === i + 1)) return false;
    }
    const indexes = (await db.prepare("SELECT name,sql FROM sqlite_master WHERE type='index' AND tbl_name='resource_expedition_overflow'").all()).results || [];
    const index = indexes.find((row) => row.name === "idx_expedition_overflow_kingdom");
    if (normalizedIndexSql(index?.sql) !== normalizedIndexSql("CREATE INDEX idx_expedition_overflow_kingdom ON resource_expedition_overflow(kingdom_id,expedition_id) WHERE remaining>0")) return false;
    return true;
  } catch {
    return false;
  }
}

// civilization-schema-health.js
function normalizedSql(sql) {
  if (typeof sql !== "string") return null;
  const tokens = sql.match(/'(?:''|[^'])*'|[A-Za-z_][A-Za-z0-9_]*|[^\s]/g);
  if (!tokens) return null;
  return tokens.map((t) => t.startsWith("'") ? t : t.toLowerCase()).join(" ").replace(/^create (unique )?index if not exists /, "create $1index ").replace(/^create table if not exists /, "create table ").replace(/ ;$/, "");
}
async function inspectCivilizationSchema(db) {
  try {
    const tableSql = new Map((await db.prepare("SELECT name,sql FROM sqlite_master WHERE type='table' AND name IN ('kingdom_civilization','civilization_progress')").all()).results?.map((row) => [row.name, row.sql]) || []);
    const canonicalTables = [
      [
        "kingdom_civilization",
        "CREATE TABLE kingdom_civilization (\n  kingdom_id INTEGER PRIMARY KEY NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,\n  civilization TEXT NOT NULL CHECK (civilization IN ('egipcios','sumerios','anunnakis')),\n  chosen_at INTEGER NOT NULL,\n  starter_hero_key TEXT NOT NULL\n)"
      ],
      [
        "civilization_progress",
        "CREATE TABLE civilization_progress (\n  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,\n  hero_key TEXT NOT NULL,\n  level INTEGER NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 100),\n  PRIMARY KEY (kingdom_id, hero_key)\n)"
      ]
    ];
    if (!canonicalTables.every(([name, sql]) => normalizedSql(tableSql.get(name)) === normalizedSql(sql))) return false;
    const specs = [
      ["kingdom_civilization", ["kingdom_id"], ["kingdom_id", "civilization", "chosen_at", "starter_hero_key"]],
      ["civilization_progress", ["kingdom_id", "hero_key"], ["kingdom_id", "hero_key", "level"]]
    ];
    for (const [table, keys, required] of specs) {
      const rows2 = (await db.prepare('PRAGMA table_info("' + table + '")').all()).results || [];
      const columns = new Map(rows2.map((row) => [row.name, row]));
      if (!required.every((name) => columns.get(name)?.notnull === 1)) return false;
      const pk = rows2.filter((row) => row.pk > 0).sort((a, b) => a.pk - b.pk);
      if (pk.length !== keys.length || !keys.every((name, i) => pk[i].name === name && pk[i].pk === i + 1)) return false;
    }
    await db.prepare("SELECT kingdom_id,civilization,chosen_at,starter_hero_key FROM kingdom_civilization LIMIT 0").all();
    await db.prepare("SELECT kingdom_id,hero_key,level FROM civilization_progress LIMIT 0").all();
    return true;
  } catch {
    return false;
  }
}

// civilization.js
var CIVILIZATION_IDS = Object.freeze(["egipcios", "sumerios", "anunnakis"]);
var CIVILIZATION_HERO_CATALOG_KEY = Object.freeze({
  amon_ra: "amun_ra_solar",
  anubis: "anubis_duat",
  isis: "isis_eternal_wings",
  horus: "horus_eternal_eye",
  sekhmet: "sekhmet_crimson_lioness"
});
var heroEntry = (key, papel, origem) => {
  const catalogKey = CIVILIZATION_HERO_CATALOG_KEY[key] || key;
  const template = HERO_TEMPLATES[catalogKey] || CIVILIZATION_HERO_TEMPLATES[catalogKey] || null;
  return Object.freeze({
    key,
    catalogKey,
    nome: template?.name || key,
    papel,
    tipo: template?.type || null,
    raridade: template?.rarity || null,
    habilidade: template?.skill || null,
    origem
  });
};
var CIVILIZATIONS = Object.freeze({
  egipcios: Object.freeze({
    id: "egipcios",
    nome: "Eg\xEDpcios",
    simbolo: "Disco solar e pir\xE2mide",
    identidade: "O reino do Nilo: sol, rio e pedra. Her\xF3is deuses do pante\xE3o eg\xEDpcio, j\xE1 presentes na base do jogo.",
    foco: "Produ\xE7\xE3o de recursos e cura das tropas",
    cor: "#b8860b",
    temaCastelo: Object.freeze({ id: "castelo-nilo", nome: "Tema do Nilo", cor: "#b8860b", status: "PROPOSTA \u2014 arte da skin a desenhar" }),
    herois: Object.freeze([
      heroEntry("amon_ra", "Comandante Solar", "existente"),
      heroEntry("anubis", "Guardi\xE3o de Duat", "existente"),
      heroEntry("isis", "Sacerdotisa Alada", "existente"),
      heroEntry("horus", "Olho do C\xE9u", "existente"),
      heroEntry("sekhmet", "Leoa Carmesim", "existente"),
      heroEntry("merit_neith", "Rainha do Nilo", "novo")
    ]),
    heroiInicialProposta: Object.freeze({ key: "merit_neith", catalogKey: "merit_neith", nome: "Merit-Neith", status: "PROPOSTA \u2014 her\xF3i inicial a confirmar por Jorge" }),
    bonusProposta: Object.freeze({ tema: "Produ\xE7\xE3o e coleta", valorPct: null, status: "PROPOSTA \u2014 valor a definir por Jorge" }),
    oQueDa: "PROPOSTA \u2014 ao escolher os Eg\xEDpcios, o jogador adquire: 1 her\xF3i inicial eg\xEDpcio, b\xF4nus tem\xE1tico de produ\xE7\xE3o e coleta, e visual de castelo com tema do Nilo. Valores a definir por Jorge."
  }),
  sumerios: Object.freeze({
    id: "sumerios",
    nome: "Sum\xE9rios",
    simbolo: "Zigurate e estrela de oito pontas",
    identidade: "A primeira escrita: argila, zigurate e reis de Uruk. Her\xF3is lend\xE1rios da Mesopot\xE2mia.",
    foco: "Pesquisa da academia e constru\xE7\xE3o",
    cor: "#8a5a2b",
    temaCastelo: Object.freeze({ id: "castelo-zigurate", nome: "Tema de Zigurate", cor: "#8a5a2b", status: "PROPOSTA \u2014 arte da skin a desenhar" }),
    herois: Object.freeze([
      heroEntry("gilgamesh", "Rei de Uruk", "novo"),
      heroEntry("enkidu", "Guardi\xE3o da Estepe", "novo"),
      heroEntry("inanna", "Rainha do C\xE9u", "novo"),
      heroEntry("enki", "Senhor das \xC1guas", "novo"),
      heroEntry("utu", "Juiz do Sol", "novo"),
      heroEntry("ereshkigal", "Rainha de Kur", "novo")
    ]),
    heroiInicialProposta: Object.freeze({ key: "gilgamesh", catalogKey: "gilgamesh", nome: "Gilgamesh", status: "PROPOSTA \u2014 her\xF3i inicial a confirmar por Jorge" }),
    bonusProposta: Object.freeze({ tema: "Pesquisa e constru\xE7\xE3o", valorPct: null, status: "PROPOSTA \u2014 valor a definir por Jorge" }),
    oQueDa: "PROPOSTA \u2014 ao escolher os Sum\xE9rios, o jogador adquire: 1 her\xF3i inicial sum\xE9rio, b\xF4nus tem\xE1tico de pesquisa e constru\xE7\xE3o, e visual de castelo com tema de zigurate. Valores a definir por Jorge."
  }),
  anunnakis: Object.freeze({
    id: "anunnakis",
    nome: "Anunnakis",
    simbolo: "Disco alado e \xF3rbitas",
    identidade: "Os deuses das estrelas: c\xE9u, vento e mar primordial. Her\xF3is do pante\xE3o anunnaki.",
    foco: "Cerco e poder de marcha",
    cor: "#5a4a8a",
    temaCastelo: Object.freeze({ id: "castelo-estelar", nome: "Tema Estelar", cor: "#5a4a8a", status: "PROPOSTA \u2014 arte da skin a desenhar" }),
    herois: Object.freeze([
      heroEntry("anu", "Pai do C\xE9u", "novo"),
      heroEntry("enlil", "Senhor do Vento", "novo"),
      heroEntry("ninhursag", "M\xE3e da Terra", "novo"),
      heroEntry("marduk", "Matador de Tiamat", "novo"),
      heroEntry("nabu", "Escriba dos Deuses", "novo"),
      heroEntry("tiamat", "M\xE3e dos Drag\xF5es", "novo")
    ]),
    heroiInicialProposta: Object.freeze({ key: "anu", catalogKey: "anu", nome: "Anu", status: "PROPOSTA \u2014 her\xF3i inicial a confirmar por Jorge" }),
    bonusProposta: Object.freeze({ tema: "Cerco e marcha", valorPct: null, status: "PROPOSTA \u2014 valor a definir por Jorge" }),
    oQueDa: "PROPOSTA \u2014 ao escolher os Anunnakis, o jogador adquire: 1 her\xF3i inicial anunnaki, b\xF4nus tem\xE1tico de cerco e marcha, e visual de castelo com tema estelar. Valores a definir por Jorge."
  })
});
function isValidCivilization(id) {
  return typeof id === "string" && Object.hasOwn(CIVILIZATIONS, id);
}
function getCivilization(id) {
  return isValidCivilization(id) ? CIVILIZATIONS[id] : null;
}
function civilizationEnabled(env) {
  return env?.CIVILIZATION_ENABLED === "true";
}
function getCivilizationBonus(civilizationId) {
  const civ = getCivilization(civilizationId);
  if (!civ) return { tema: null, propostoPct: null, efetivoPct: 0, status: "PROPOSTA \u2014 civiliza\xE7\xE3o inv\xE1lida", ativo: false };
  return {
    tema: civ.bonusProposta.tema,
    propostoPct: civ.bonusProposta.valorPct,
    efetivoPct: 0,
    status: civ.bonusProposta.status,
    ativo: false
  };
}
function civilizationCatalogView() {
  return {
    total: CIVILIZATION_IDS.length,
    civilizacoes: CIVILIZATION_IDS.map((id) => {
      const civ = CIVILIZATIONS[id];
      return {
        id: civ.id,
        nome: civ.nome,
        simbolo: civ.simbolo,
        identidade: civ.identidade,
        foco: civ.foco,
        cor: civ.cor,
        temaCastelo: civ.temaCastelo,
        herois: civ.herois.map((h) => ({ key: h.key, nome: h.nome, papel: h.papel, tipo: h.tipo, raridade: h.raridade, habilidade: h.habilidade, origem: h.origem })),
        heroiInicialProposta: civ.heroiInicialProposta,
        bonusProposta: civ.bonusProposta,
        oQueDa: civ.oQueDa
      };
    }),
    escolhaETroca: {
      status: "PROPOSTA \u2014 a decidir por Jorge",
      propostaPadrao: "Escolha na cria\xE7\xE3o do reino, 1 civiliza\xE7\xE3o por reino; troca proposta com custo em gemas e espera \u2014 valores a definir por Jorge.",
      perguntasPendentes: [
        "O jogador escolhe a civiliza\xE7\xE3o na cria\xE7\xE3o do reino ou depois?",
        "Pode trocar de civiliza\xE7\xE3o? Com que custo e com que espera?",
        "A troca muda tropa, her\xF3i, visual do castelo ou s\xF3 o b\xF4nus?",
        "O b\xF4nus vale para todos os reinos ou s\xF3 para o reino 1?"
      ]
    }
  };
}
var LEGACY_RARITY = Object.freeze({ white: "common", blue: "rare", purple: "epic", gold: "legendary" });
var CivilizationError = class extends Error {
  constructor(code, status, message) {
    super(message);
    this.code = code;
    this.status = status;
  }
};
async function getKingdomCivilization(env, kingdomId) {
  const row = await env.DB.prepare(
    "SELECT kingdom_id,civilization,chosen_at,starter_hero_key FROM kingdom_civilization WHERE kingdom_id=?"
  ).bind(kingdomId).first();
  if (!row) return null;
  const civ = getCivilization(row.civilization);
  if (!civ) return { civilization: row.civilization, chosen_at: row.chosen_at, starter_hero_key: row.starter_hero_key, desconhecida: true };
  return {
    civilization: civ.id,
    nome: civ.nome,
    simbolo: civ.simbolo,
    foco: civ.foco,
    cor: civ.cor,
    temaCastelo: civ.temaCastelo,
    chosen_at: row.chosen_at,
    starter_hero_key: row.starter_hero_key,
    starter_hero: civ.herois.find((h) => h.catalogKey === row.starter_hero_key) || null,
    bonus: getCivilizationBonus(civ.id)
  };
}
async function civilizationStateView(env, kingdomId) {
  const chosen = await getKingdomCivilization(env, kingdomId);
  return { chosen, catalogo: CIVILIZATION_IDS };
}
async function chooseCivilization(env, kingdomId, civilizationId) {
  const civ = getCivilization(civilizationId);
  if (!civ) throw new CivilizationError("CIVILIZATION_INVALID", 400, "Civiliza\xE7\xE3o inv\xE1lida. Escolha egipcios, sumerios ou anunnakis.");
  const existing = await getKingdomCivilization(env, kingdomId);
  if (existing) throw new CivilizationError("CIVILIZATION_ALREADY_CHOSEN", 409, "Este reino j\xE1 tem uma civiliza\xE7\xE3o e n\xE3o pode trocar. A troca \xE9 decis\xE3o pendente do Jorge.");
  const starter = civ.heroiInicialProposta;
  const template = CIVILIZATION_HERO_TEMPLATES[starter.catalogKey] || HERO_TEMPLATES[starter.catalogKey] || null;
  if (!template) throw new CivilizationError("CIVILIZATION_STARTER_MISSING", 503, "Her\xF3i inicial da civiliza\xE7\xE3o n\xE3o encontrado no cat\xE1logo.");
  const chosenAt = Math.floor(Date.now() / 1e3);
  try {
    await env.DB.prepare(
      "INSERT INTO kingdom_civilization(kingdom_id,civilization,chosen_at,starter_hero_key) VALUES(?,?,?,?)"
    ).bind(kingdomId, civ.id, chosenAt, starter.catalogKey).run();
  } catch (error) {
    const raced = await getKingdomCivilization(env, kingdomId);
    if (raced) throw new CivilizationError("CIVILIZATION_ALREADY_CHOSEN", 409, "Este reino j\xE1 tem uma civiliza\xE7\xE3o e n\xE3o pode trocar. A troca \xE9 decis\xE3o pendente do Jorge.");
    throw error;
  }
  const legacyRarity = LEGACY_RARITY[template.rarity] || "common";
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO civilization_progress(kingdom_id,hero_key,level) VALUES(?,?,1)"
    ).bind(kingdomId, starter.catalogKey),
    env.DB.prepare(
      "INSERT OR IGNORE INTO heroes(kingdom_id,hero_key,hero_name,level,experience,rarity) VALUES(?,?,?,1,0,?)"
    ).bind(kingdomId, starter.catalogKey, template.name, legacyRarity),
    env.DB.prepare(
      "INSERT OR IGNORE INTO hero_inventory(kingdom_id,hero_key,rarity,level,experience,stars,skill_level,fragments) VALUES(?,?,?,1,0,1,1,0)"
    ).bind(kingdomId, starter.catalogKey, template.rarity)
  ]);
  return await getKingdomCivilization(env, kingdomId);
}

// equipment-enhancement.js
var ENHANCEMENT_COSTS = Object.freeze([10, 20, 35, 50, 75, 100, 150, 200, 300, 500]);
var MATERIAL_BY_RARITY = Object.freeze({ comum: "mat_fragmento_ferro", raro: "mat_cristal_azul", epico: "mat_cristal_roxo", lendario: "mat_essencia_dourada" });
var MATERIAL_NAMES = Object.freeze({ comum: "Fragmento de Ferro", raro: "Cristal Azul", epico: "Cristal Roxo", lendario: "Essência Dourada" });
var MATERIAL_ART = Object.freeze({ comum: "/assets/art/materiais/fragmento-ferro.webp", raro: "/assets/art/materiais/cristal-azul.webp", epico: "/assets/art/materiais/cristal-roxo.webp", lendario: "/assets/art/materiais/essencia-dourada.webp" });
var PEDRA_REFORCO_COSTS = Object.freeze([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
function huntMaterialDrops(level) { const t = { 1: [["mat_fragmento_ferro", 10], ["mat_pedra_reforco", 1]], 3: [["mat_fragmento_ferro", 20], ["mat_cristal_azul", 5], ["mat_pedra_reforco", 2]], 5: [["mat_cristal_azul", 10], ["mat_fragmento_ferro", 10], ["mat_pedra_reforco", 2]], 8: [["mat_cristal_roxo", 8], ["mat_cristal_azul", 10], ["mat_pedra_reforco", 3]], 12: [["mat_cristal_roxo", 15], ["mat_essencia_dourada", 3], ["mat_pedra_reforco", 4], ["item_bau_materiais", 1], ["ovo_dragao_azul", 1]], 18: [["mat_essencia_dourada", 10], ["mat_cristal_roxo", 20], ["mat_pedra_reforco", 5], ["item_bau_materiais", 1], ["item_chave_bau", 1], ["item_pergaminho_aceleracao", 1], ["ovo_dragao_roxo", 1], ["svip_medal", 1]] }; return t[level] || [["mat_fragmento_ferro", 5]]; }
var FRAGMENT_RECIPES = Object.freeze({
  comum: Object.freeze({ quantity: 10, gold: 150, iron: 15, castle: 1 }),
  raro: Object.freeze({ quantity: 10, gold: 400, iron: 40, castle: 5 }),
  epico: Object.freeze({ quantity: 10, gold: 1e3, iron: 100, castle: 10 }),
  lendario: Object.freeze({ quantity: 10, gold: 2500, iron: 250, castle: 15 })
});
function enhancementLevel(value) {
  return Number.isSafeInteger(value) && value >= 0 && value <= 10 ? value : 0;
}
function enhancementCost(level3) {
  return Number.isSafeInteger(level3) && level3 >= 0 && level3 < ENHANCEMENT_COSTS.length ? ENHANCEMENT_COSTS[level3] : null;
}
function enhancedStats(def2, level3, enhancement) {
  const factor = 1 + enhancementLevel(enhancement) * 0.025;
  return Object.fromEntries(Object.entries(def2.base).map(([key, value]) => [key, Number(((value + (def2.growth[key] || 0) * (level3 - 1)) * factor).toFixed(4))]));
}
function reinforcementSetBonus(levels) {
  const result = { attackPercent: 0, defensePercent: 0, healthPercent: 0, stage: 0 };
  if (!Array.isArray(levels) || levels.length !== 5) return result;
  const min = Math.min(...levels.map(enhancementLevel));
  if (min >= 2) {
    result.attackPercent += 1;
    result.stage = 2;
  }
  if (min >= 4) {
    result.defensePercent += 2;
    result.stage = 4;
  }
  if (min >= 6) {
    result.healthPercent += 3;
    result.stage = 6;
  }
  if (min >= 8) {
    result.attackPercent += 4;
    result.defensePercent += 4;
    result.stage = 8;
  }
  if (min >= 10) {
    result.attackPercent += 5;
    result.defensePercent += 5;
    result.healthPercent += 5;
    result.stage = 10;
  }
  return result;
}
function pveFragmentReward(level3) {
  const n = Number(level3);
  if (!Number.isSafeInteger(n) || n < 1 || n > 30) return null;
  if (n >= 20) return { rarity: "lendario", quantity: 1 };
  if (n >= 12) return { rarity: "epico", quantity: 1 };
  if (n >= 6) return { rarity: "raro", quantity: 1 };
  return { rarity: "comum", quantity: 1 };
}

// realm-progression.js
var REALM_THRESHOLDS = Object.freeze([0, 1001, 2001]);
var REALM_NAMES = Object.freeze(["Clash of Izzy \u2022 Origem", "Clash of Izzy \u2022 Fronteira", "Clash of Izzy \u2022 Ascens\xE3o"]);
function realmStatusView(total, openedIds = [], counts = {}, playerRegion = null) {
  if (!Number.isSafeInteger(total) || total < 0) throw new RangeError("Popula\xE7\xE3o inv\xE1lida");
  const opened = new Set(openedIds.map(Number));
  return {
    registeredPlayers: total,
    counting: "reinos registrados (um por jogador), n\xE3o jogadores simult\xE2neos",
    currentRealm: Number.isSafeInteger(playerRegion) && playerRegion >= 1 && playerRegion <= 3 ? playerRegion : null,
    realms: REALM_THRESHOLDS.map((threshold, index) => {
      const id = index + 1;
      const open = opened.has(id);
      return {
        id,
        name: REALM_NAMES[index],
        status: open ? "open" : "locked",
        open,
        unlockAtPlayers: threshold,
        playersRemaining: open ? 0 : Math.max(0, threshold - total),
        inhabitants: Math.max(0, Number(counts[id]) || 0)
      };
    })
  };
}

// throne-war.js
var THRONE_SHIELD_DAYS = 60;
var THRONE_PREPARATION_HOURS = 24;
var THRONE_CONTEST_HOURS = 8;
var THRONE_CYCLE_DAYS = 7;
var THRONE_HOLD_MINUTES = 150;
var DAY = 864e5;
var HOUR = 36e5;
function throneTimestamp(value) {
  if (typeof value !== "string") return NaN;
  const input = value.trim().replace(" ", "T");
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?$/i.test(input)) return NaN;
  return Date.parse(/(?:Z|[+-]\d{2}:\d{2})$/i.test(input) ? input : input + "Z");
}
var THRONE_UNIT_POWER = Object.freeze({
  militia: 1,
  swordsman: 3,
  spearman: 3,
  archer: 3,
  cavalry: 5,
  knight: 8,
  crossbowman: 5,
  catapult: 9,
  ram: 8,
  trebuchet: 12
});
function throneTimeline(openedAt, at = /* @__PURE__ */ new Date()) {
  const opened = throneTimestamp(openedAt);
  const now = at instanceof Date ? at.getTime() : new Date(at).getTime();
  if (!Number.isFinite(opened) || !Number.isFinite(now)) throw Error("Tempo do trono inv\xE1lido");
  const shieldEnd = opened + THRONE_SHIELD_DAYS * DAY;
  const contestLength = THRONE_CONTEST_HOURS * HOUR;
  const week = THRONE_CYCLE_DAYS * DAY;
  const phase = now < shieldEnd - HOUR * THRONE_PREPARATION_HOURS ? "shield" : now < shieldEnd ? "preparation" : (now - shieldEnd) % week < contestLength ? "contest" : "recovery";
  const cycle = now < shieldEnd ? 0 : Math.floor((now - shieldEnd) / week);
  const contestStart = shieldEnd + cycle * week;
  const contestEnd = contestStart + contestLength;
  const nextStageAt = phase === "shield" ? shieldEnd - THRONE_PREPARATION_HOURS * HOUR : phase === "preparation" ? shieldEnd : phase === "contest" ? contestEnd : shieldEnd + (cycle + 1) * week;
  return {
    phase,
    cycle,
    shieldUntil: new Date(shieldEnd).toISOString(),
    contestStartsAt: new Date(contestStart).toISOString(),
    contestEndsAt: new Date(contestEnd).toISOString(),
    nextStageAt: new Date(nextStageAt).toISOString(),
    remainingSeconds: Math.max(0, Math.ceil((nextStageAt - now) / 1e3)),
    shielded: now < shieldEnd
  };
}
function validateThroneArmy(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw Error("Selecione as tropas de cerco");
  const entries = Object.entries(raw);
  if (!entries.length || entries.length > 190) throw Error("Forma\xE7\xE3o de cerco inv\xE1lida");
  const army = {};
  let quantity = 0, power = 0;
  for (const [rawKey, value] of entries) {
    const parsed = coiParseUnitKey(rawKey);
    if (!parsed || !Object.hasOwn(THRONE_UNIT_POWER, parsed.unit) || !Number.isSafeInteger(value) || value < 1 || value > 1e4)
      throw Error("Tropa ou quantidade inv\xE1lida");
    army[parsed.key] = (army[parsed.key] || 0) + value;
    quantity += value;
    power += THRONE_UNIT_POWER[parsed.unit] * parsed.tier * value;
  }
  if (quantity < 200 || quantity > 1e4) throw Error("O cerco exige de 200 a 10.000 tropas");
  return { units: army, quantity, power };
}
function throneCombat(attackerPower, defenderPower) {
  const attack = Number(attackerPower), defense = Number(defenderPower);
  if (!Number.isSafeInteger(attack) || !Number.isSafeInteger(defense) || attack < 1 || defense < 1) throw Error("Poder de combate inv\xE1lido");
  return { won: attack >= defense, attackPower: attack, defenderPower: defense };
}
function mayCoronate(throne, openedAt, now = /* @__PURE__ */ new Date()) {
  const cycle = Number(throne?.occupation_cycle);
  const since = throneTimestamp(throne?.occupied_since);
  if (throne?.occupation_cycle == null || !Number.isSafeInteger(cycle) || cycle < 0 || !Number.isFinite(since) || !Number.isSafeInteger(Number(throne?.occupying_alliance_id)) || Number(throne.occupying_alliance_id) < 1) return false;
  const opened = throneTimestamp(openedAt);
  const contestStart = opened + THRONE_SHIELD_DAYS * DAY + cycle * THRONE_CYCLE_DAYS * DAY;
  const contestEnd = contestStart + THRONE_CONTEST_HOURS * HOUR;
  const finish = since + THRONE_HOLD_MINUTES * 6e4;
  return Number.isFinite(opened) && since >= contestStart && finish <= contestEnd && new Date(now).getTime() >= finish && !(throne.crowned_cycle != null && Number(throne.crowned_cycle) === cycle);
}
function thronePublicView(opening, throne, at = /* @__PURE__ */ new Date()) {
  const timeline = throneTimeline(opening.unlocked_at, at);
  const occupancyCycle = Number(throne?.occupation_cycle);
  const holding = throne?.occupation_cycle != null && occupancyCycle === timeline.cycle && Number(throne?.occupying_alliance_id) > 0;
  const winCycle = Number(throne?.crowned_cycle);
  return {
    ...timeline,
    realmId: Number(opening.realm_id),
    throneTerritoryId: Number(throne?.territory_id || 0),
    occupantAllianceId: holding ? Number(throne.occupying_alliance_id) : null,
    occupantAllianceTag: holding ? throne.occupant_alliance_tag || "" : null,
    holderSince: holding ? throne.occupied_since : null,
    kingAllianceId: throne?.crowned_cycle != null && winCycle === timeline.cycle ? Number(throne.crowned_alliance_id) || null : null,
    reigningAllianceTag: throne?.king_alliance_tag || null,
    reigningKingdom: throne?.kingdom_name || null,
    holdRequiredMinutes: THRONE_HOLD_MINUTES,
    minimumSiegeTroops: 200,
    minimumCastleLevel: 10,
    status: timeline.shielded ? "protected" : timeline.phase
  };
}
var throneQuery = "SELECT r.realm_id,r.unlocked_at,t.*, oa.tag AS occupant_alliance_tag,ka.tag AS king_alliance_tag,k.kingdom_name FROM realm_openings r JOIN realm_thrones t ON t.realm_id=r.realm_id LEFT JOIN alliances oa ON oa.id=t.occupying_alliance_id LEFT JOIN alliances ka ON ka.id=t.crowned_alliance_id LEFT JOIN kingdoms k ON k.id=t.crowned_kingdom_id WHERE r.realm_id=?";
async function getThroneStatus(env, realmId, now = /* @__PURE__ */ new Date()) {
  if (!Number.isSafeInteger(realmId) || realmId < 1 || realmId > 3) throw RangeError("Mapa inv\xE1lido");
  let row = await env.DB.prepare(throneQuery).bind(realmId).first();
  if (!row) return null;
  if (mayCoronate(row, row.unlocked_at, now)) {
    await env.DB.prepare(
      "UPDATE realm_thrones SET crowned_alliance_id=occupying_alliance_id,crowned_kingdom_id=occupying_kingdom_id,crowned_cycle=occupation_cycle,crowned_at=? WHERE realm_id=? AND revision=? AND occupying_alliance_id IS NOT NULL AND (crowned_cycle IS NULL OR crowned_cycle<>occupation_cycle)"
    ).bind(new Date(now).toISOString(), realmId, Number(row.revision)).run();
    row = await env.DB.prepare(throneQuery).bind(realmId).first();
  }
  return { row, public: thronePublicView(row, row, now) };
}
async function assaultThrone(env, kingdom, body, now = /* @__PURE__ */ new Date()) {
  const realmId = Number(kingdom?.map_region) || 1;
  const kingdomId = Number(kingdom?.id);
  if (!Number.isSafeInteger(kingdomId) || kingdomId < 1) return { ok: false, status: 401, error: "Reino inv\xE1lido" };
  if (Number(kingdom?.castle_level) < 10)
    return { ok: false, status: 409, error: "Castelo n\xEDvel 10 necess\xE1rio para o cerco" };
  const requestId = String(body?.requestId || "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId))
    return { ok: false, status: 400, error: "Identificador \xFAnico do cerco inv\xE1lido" };
  let selection;
  try {
    selection = validateThroneArmy(body?.units);
  } catch (e) {
    return { ok: false, status: 400, error: e.message };
  }
  const capacity = await marchCapacityForKingdom(env.DB, kingdomId);
  if (selection.quantity > capacity.maximum)
    return { ok: false, status: 409, error: "Capacidade de marcha excedida para o cerco. M\xE1ximo: " + capacity.maximum, marchCapacity: capacity };
  const membership = await env.DB.prepare(
    "SELECT am.alliance_id FROM alliance_members am JOIN alliances a ON a.id=am.alliance_id WHERE am.kingdom_id=?"
  ).bind(kingdomId).first();
  if (!membership) return { ok: false, status: 409, error: "\xC9 necess\xE1rio participar de uma alian\xE7a" };
  const state2 = await getThroneStatus(env, realmId, now);
  if (!state2) return { ok: false, status: 503, error: "Trono deste mapa ainda n\xE3o preparado" };
  const { row } = state2, timeline = throneTimeline(row.unlocked_at, now);
  if (timeline.phase !== "contest") return { ok: false, status: 409, error: "Trono protegido ou Guerra do Trono fora da disputa", shieldUntil: timeline.shieldUntil };
  if (Number(row.crowned_cycle) === timeline.cycle && row.crowned_alliance_id != null)
    return { ok: false, status: 409, error: "O trono j\xE1 foi conquistado nesta guerra" };
  if (Number(row.occupation_cycle) === timeline.cycle && Number(row.occupying_alliance_id) === Number(membership.alliance_id))
    return { ok: false, status: 409, error: "Sua alian\xE7a j\xE1 ocupa o Trono" };
  const defender = Number(row.occupation_cycle) === timeline.cycle && row.occupying_alliance_id ? Math.max(1200, Math.ceil(Number(row.occupying_power) * 0.8)) : 1200;
  const combat = throneCombat(selection.power, defender);
  const casualtyFraction = combat.won ? 0.12 : 0.24;
  const losses = Object.fromEntries(Object.entries(selection.units).map(([unit, qty]) => [unit, Math.max(1, Math.ceil(qty * casualtyFraction))]));
  const unitsJson = JSON.stringify(selection.units), lossesJson = JSON.stringify(losses);
  const types = Object.keys(selection.units).length;
  const timestamp = new Date(now).toISOString();
  const debit = env.DB.prepare(
    "UPDATE army_units SET quantity=quantity-CAST((SELECT value FROM json_each(?) WHERE key=army_units.unit_type||'@'||army_units.tier) AS INTEGER) WHERE kingdom_id=? AND unit_type||'@'||tier IN (SELECT key FROM json_each(?)) AND (SELECT COUNT(*) FROM json_each(?) req JOIN army_units u ON u.kingdom_id=? AND u.unit_type||'@'||u.tier=req.key AND u.quantity>=CAST(req.value AS INTEGER))=? AND EXISTS(SELECT 1 FROM realm_thrones t WHERE t.realm_id=? AND t.revision=? AND (t.crowned_cycle IS NULL OR t.crowned_cycle<>?) AND datetime('now')>=datetime(?) AND datetime('now')<datetime(?)) AND EXISTS(SELECT 1 FROM alliance_members WHERE kingdom_id=? AND alliance_id=?) AND NOT EXISTS(SELECT 1 FROM throne_assaults WHERE kingdom_id=? AND (request_id=? OR created_at>datetime('now','-5 minutes')))"
  ).bind(
    lossesJson,
    kingdomId,
    unitsJson,
    unitsJson,
    kingdomId,
    types,
    realmId,
    Number(row.revision),
    timeline.cycle,
    timeline.contestStartsAt,
    timeline.contestEndsAt,
    kingdomId,
    Number(membership.alliance_id),
    kingdomId,
    requestId
  );
  const attempt = env.DB.prepare(
    "INSERT INTO throne_assaults(realm_id,cycle,kingdom_id,alliance_id,request_id,units_json,casualties_json,attacker_power,defender_power,won) SELECT ?,?,?,?,?,?,?,?,?,? WHERE changes()=?"
  ).bind(
    realmId,
    timeline.cycle,
    kingdomId,
    Number(membership.alliance_id),
    requestId,
    unitsJson,
    lossesJson,
    combat.attackPower,
    combat.defenderPower,
    combat.won ? 1 : 0,
    types
  );
  const capture = env.DB.prepare(
    "UPDATE realm_thrones SET occupying_alliance_id=?,occupying_kingdom_id=?, occupied_since=?,occupation_cycle=?,occupying_power=?,revision=revision+1 WHERE realm_id=? AND revision=? AND ?=1 AND changes()=1 AND EXISTS(SELECT 1 FROM throne_assaults WHERE kingdom_id=? AND request_id=?)"
  ).bind(
    Number(membership.alliance_id),
    kingdomId,
    timestamp,
    timeline.cycle,
    combat.attackPower,
    realmId,
    Number(row.revision),
    combat.won ? 1 : 0,
    kingdomId,
    requestId
  );
  const record = env.DB.prepare(
    "INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,'throne_assault',? WHERE changes()=1 AND EXISTS (SELECT 1 FROM throne_assaults WHERE kingdom_id=? AND request_id=?)"
  ).bind(kingdomId, JSON.stringify({
    realmId,
    won: combat.won,
    cycle: timeline.cycle,
    losses,
    attackerPower: combat.attackPower,
    defenderPower: combat.defenderPower
  }), kingdomId, requestId);
  try {
    const results = await env.DB.batch([debit, attempt, record, capture]);
    if (Number(results[1]?.meta?.changes) !== 1)
      return { ok: false, status: 409, error: "Ex\xE9rcito insuficiente, cerco repetido ou evento encerrado" };
    return { ok: true, combat: {
      ...combat,
      realmId,
      cycle: timeline.cycle,
      losses,
      allianceId: Number(membership.alliance_id),
      occupying: combat.won,
      holdMinutes: THRONE_HOLD_MINUTES
    } };
  } catch (e) {
    if (/UNIQUE|constraint/i.test(String(e?.message || "")))
      return { ok: false, status: 409, error: "Cerco duplicado ou estado do trono alterado" };
    throw e;
  }
}

// eventos-trono-alianca.js (Clash of Izzy): eventos diarios com pontos,
// ranking e loja; placar/loja/guerra de alianca com fim e recompensa.
// Pontos nascem de acoes reais ja registradas nos diarios do servidor
// (filas, cacadas, expedicoes, relatorios, doacoes) e entram uma unica
// vez por fonte (ledger com UNIQUE). Resgates usam requestId unico e
// debito condicional: sem duplicar.
var ETA_EVENT_SHOP = Object.freeze([
  { key: "mat_fragmento_ferro", name: "Fragmento de Ferro ×20", quantity: 20, cost: 50 },
  { key: "mat_cristal_azul", name: "Cristal Azul ×10", quantity: 10, cost: 80 },
  { key: "mat_pedra_reforco", name: "Pedra de Reforço ×5", quantity: 5, cost: 80 },
  { key: "item_pergaminho_aceleracao", name: "Pergaminho de Aceleração", quantity: 1, cost: 100 },
  { key: "item_chave_bau", name: "Chave do Baú", quantity: 1, cost: 150 },
  { key: "mat_cristal_roxo", name: "Cristal Roxo ×5", quantity: 5, cost: 200 },
  { key: "item_bau_materiais", name: "Baú de Materiais", quantity: 1, cost: 300 },
  { key: "shield_8h", name: "Escudo 8 horas", quantity: 1, cost: 400 },
  { key: "mat_essencia_dourada", name: "Essência Dourada ×2", quantity: 2, cost: 600 }
]);
var ETA_ALLIANCE_SHOP = Object.freeze([
  { key: "mat_fragmento_ferro", name: "Fragmento de Ferro ×10", quantity: 10, cost: 10 },
  { key: "mat_cristal_azul", name: "Cristal Azul ×5", quantity: 5, cost: 20 },
  { key: "item_pergaminho_aceleracao", name: "Pergaminho de Aceleração", quantity: 1, cost: 30 },
  { key: "item_chave_bau", name: "Chave do Baú", quantity: 1, cost: 50 },
  { key: "shield_8h", name: "Escudo 8 horas", quantity: 1, cost: 120 }
]);
var etaReady = false;
async function etaEnsure(env) {
  if (etaReady) return;
  const db = env.DB;
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS daily_event_points(instance_key TEXT NOT NULL,kingdom_id INTEGER NOT NULL,points INTEGER NOT NULL DEFAULT 0,spent INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(instance_key,kingdom_id))"),
    db.prepare("CREATE TABLE IF NOT EXISTS daily_event_ledger(id INTEGER PRIMARY KEY AUTOINCREMENT,instance_key TEXT NOT NULL,kingdom_id INTEGER NOT NULL,source_key TEXT NOT NULL,points INTEGER NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE(instance_key,kingdom_id,source_key))"),
    db.prepare("CREATE TABLE IF NOT EXISTS daily_event_redemptions(id INTEGER PRIMARY KEY AUTOINCREMENT,instance_key TEXT NOT NULL,kingdom_id INTEGER NOT NULL,item_key TEXT NOT NULL,quantity INTEGER NOT NULL,points_cost INTEGER NOT NULL,request_id TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"),
    db.prepare("CREATE TABLE IF NOT EXISTS alliance_shop_points(kingdom_id INTEGER PRIMARY KEY,balance INTEGER NOT NULL DEFAULT 0,lifetime INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"),
    db.prepare("CREATE TABLE IF NOT EXISTS alliance_shop_ledger(id INTEGER PRIMARY KEY AUTOINCREMENT,kingdom_id INTEGER NOT NULL,source_key TEXT NOT NULL,points INTEGER NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE(kingdom_id,source_key))"),
    db.prepare("CREATE TABLE IF NOT EXISTS alliance_shop_redemptions(id INTEGER PRIMARY KEY AUTOINCREMENT,kingdom_id INTEGER NOT NULL,alliance_id INTEGER,item_key TEXT NOT NULL,quantity INTEGER NOT NULL,points_cost INTEGER NOT NULL,request_id TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"),
    db.prepare("CREATE TABLE IF NOT EXISTS alliance_war_ledger(id INTEGER PRIMARY KEY AUTOINCREMENT,war_id INTEGER NOT NULL,battle_report_id INTEGER NOT NULL UNIQUE,alliance_id INTEGER NOT NULL,points INTEGER NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"),
    db.prepare("CREATE TABLE IF NOT EXISTS alliance_war_rewards(war_id INTEGER NOT NULL,kingdom_id INTEGER NOT NULL,gems INTEGER NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(war_id,kingdom_id))")
  ]);
  for (const col of ["winner_alliance_id INTEGER", "rewarded_at TEXT"]) {
    try { await db.prepare("ALTER TABLE alliance_wars ADD COLUMN " + col).run(); } catch (e) { /* coluna ja existe */ }
  }
  etaReady = true;
}
function etaSqlite(iso) { return String(iso).slice(0, 19).replace("T", " "); }
async function etaKingdom(env, playerId) {
  return env.DB.prepare("SELECT k.id,k.kingdom_name,k.castle_level,k.power,k.map_region FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?").bind(playerId).first();
}
async function etaSyncEvent(env, kingdomId, event) {
  const db = env.DB, start = etaSqlite(event.startsAt), end = etaSqlite(event.endsAt);
  const win = (col) => "replace(substr(" + col + ",1,19),'T',' ')>='" + start + "' AND replace(substr(" + col + ",1,19),'T',' ')<'" + end + "'";
  let rows = [];
  const q = async (sql, binds) => (await db.prepare(sql).bind(...binds).all()).results || [];
  if (event.objective === "training_completed") {
    rows = (await q("SELECT id,quantity FROM kingdom_queues WHERE kingdom_id=? AND queue_type='training' AND status='completed' AND completion_token IS NOT NULL AND " + win("completed_at"), [kingdomId]))
      .map((r) => ["queue:" + r.id, Math.max(1, Number(r.quantity) || 1) * 2]);
  } else if (event.objective === "monster_defeated") {
    rows = (await q("SELECT m.id,h.level,h.outcome FROM marches m JOIN monster_hunt_marches h ON h.march_id=m.id WHERE m.kingdom_id=? AND m.status='completed' AND m.resolution_token IS NOT NULL AND h.outcome IN ('victory','wounded') AND " + win("m.resolved_at"), [kingdomId]))
      .map((r) => ["hunt:" + r.id, (Number(r.level) || 1) * (r.outcome === "victory" ? 10 : 3)]);
  } else if (event.objective === "expedition_completed") {
    rows = (await q("SELECT id,cargo_amount FROM resource_expeditions WHERE kingdom_id=? AND phase='completed' AND cargo_amount>0 AND phase_started_at>=? AND phase_started_at<?", [kingdomId, Date.parse(event.startsAt) / 1e3, Date.parse(event.endsAt) / 1e3]))
      .map((r) => ["expedition:" + r.id, Math.min(100, Math.max(5, Math.ceil((Number(r.cargo_amount) || 0) / 50000)))]);
  } else if (event.objective === "research_completed") {
    rows = (await q("SELECT id,queue_type,to_level FROM kingdom_queues WHERE kingdom_id=? AND queue_type IN ('research','construction') AND status='completed' AND completion_token IS NOT NULL AND " + win("completed_at"), [kingdomId]))
      .map((r) => ["queue:" + r.id, Math.max(1, Number(r.to_level) || 1) * 20]);
  } else if (event.objective === "hero_or_equipment_progress") {
    rows = (await q("SELECT id FROM kingdom_events WHERE kingdom_id=? AND event_type IN ('hero_trained','hero_star_evolved','hero_exp_book_used','equipment_upgraded','equipment_enhanced','equipment_crafted') AND " + win("created_at"), [kingdomId]))
      .map((r) => ["journal:" + r.id, 30]);
  } else if (event.objective === "alliance_contribution") {
    rows = (await q("SELECT id,amount FROM resource_ledger WHERE kingdom_id=? AND reason='doação para aliança' AND amount<=-100 AND " + win("created_at"), [kingdomId]))
      .map((r) => ["donation:" + r.id, Math.min(200, Math.floor(Math.abs(Number(r.amount) || 0) / 10))]);
  } else if (event.objective === "pve_boss_defeated") {
    const boss = await q("SELECT id,score FROM world_event_attacks WHERE kingdom_id=? AND " + win("created_at"), [kingdomId]);
    const pvp = await q("SELECT id,winner_kingdom_id FROM battle_reports WHERE attacker_kingdom_id=? AND battle_type='castle_pvp' AND " + win("created_at"), [kingdomId]);
    rows = boss.map((r) => ["boss:" + r.id, Math.max(10, Math.min(200, Number(r.score) || 10))])
      .concat(pvp.map((r) => ["pvp:" + r.id, Number(r.winner_kingdom_id) === kingdomId ? 100 : 25]));
  }
  if (rows.length) {
    await db.batch(rows.map(([source, points]) =>
      db.prepare("INSERT OR IGNORE INTO daily_event_ledger(instance_key,kingdom_id,source_key,points) VALUES(?,?,?,?)").bind(event.instanceKey, kingdomId, source, points)));
  }
  await db.prepare("INSERT INTO daily_event_points(instance_key,kingdom_id,points,spent) VALUES(?,?,COALESCE((SELECT SUM(points) FROM daily_event_ledger WHERE instance_key=? AND kingdom_id=?),0),0) ON CONFLICT(instance_key,kingdom_id) DO UPDATE SET points=excluded.points,updated_at=CURRENT_TIMESTAMP")
    .bind(event.instanceKey, kingdomId, event.instanceKey, kingdomId).run();
  return db.prepare("SELECT points,spent FROM daily_event_points WHERE instance_key=? AND kingdom_id=?").bind(event.instanceKey, kingdomId).first();
}
async function etaEventState(env, playerId) {
  await etaEnsure(env);
  const kingdom = await etaKingdom(env, playerId);
  if (!kingdom) return null;
  const calendar = dailyEventCalendar();
  const mine = await etaSyncEvent(env, Number(kingdom.id), calendar.current);
  const ranking = (await env.DB.prepare(
    "SELECT k.id AS kingdom_id,k.kingdom_name,k.castle_level,p.points,COALESCE((SELECT a.tag FROM alliance_members am JOIN alliances a ON a.id=am.alliance_id WHERE am.kingdom_id=k.id),'') AS alliance_tag,EXISTS(SELECT 1 FROM realm_thrones t WHERE t.crowned_kingdom_id=k.id AND t.crowned_cycle IS NOT NULL) AS is_king FROM daily_event_points p JOIN kingdoms k ON k.id=p.kingdom_id WHERE p.instance_key=? AND p.points>0 ORDER BY p.points DESC,k.id ASC LIMIT 50"
  ).bind(calendar.current.instanceKey).all()).results || [];
  const myRank = ranking.findIndex((r) => Number(r.kingdom_id) === Number(kingdom.id)) + 1;
  const throne = await getThroneStatus(env, Number(kingdom.map_region) || 1).catch(() => null);
  return {
    current: { ...calendar.current, startsAtBrasilia: "21:00 (Brasília) = 00:00 UTC", objectiveLabel: ETA_OBJECTIVE_LABELS[calendar.current.objective] || calendar.current.objective },
    upcoming: calendar.upcoming.map((e) => ({ key: e.key, name: e.name, objective: e.objective, objectiveLabel: ETA_OBJECTIVE_LABELS[e.objective] || e.objective, attackBonusPercent: e.attackBonusPercent, startsAt: e.startsAt, endsAt: e.endsAt })),
    points: Number(mine?.points || 0), spent: Number(mine?.spent || 0),
    balance: Number(mine?.points || 0) - Number(mine?.spent || 0),
    rank: myRank || null, ranking, shop: ETA_EVENT_SHOP,
    throne: throne ? throne.public : null
  };
}
var ETA_OBJECTIVE_LABELS = Object.freeze({
  training_completed: "Treine tropas (2 pontos por tropa)",
  monster_defeated: "Cace monstros (10 pontos por nível; ferir vale 3 por nível)",
  expedition_completed: "Colete recursos no mapa (até 100 pontos por expedição)",
  research_completed: "Construa e pesquise (20 pontos por nível concluído)",
  hero_or_equipment_progress: "Evolua heróis e equipamentos (30 pontos por avanço)",
  alliance_contribution: "Doe recursos à aliança (1 ponto a cada 10 doados, até 200 por doação)",
  pve_boss_defeated: "Supremacia: ataque o chefe mundial e vença PvP a castelo (vitória 100, derrota 25)"
});
async function etaEventRedeem(env, playerId, body) {
  await etaEnsure(env);
  const kingdom = await etaKingdom(env, playerId);
  if (!kingdom) return { status: 404, body: { error: "Reino não encontrado." } };
  const item = ETA_EVENT_SHOP.find((i) => i.key === String(body?.itemKey || ""));
  const requestId = String(body?.requestId || "");
  if (!item) return { status: 400, body: { error: "Item da loja do evento inválido." } };
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId))
    return { status: 400, body: { error: "Identificador único do resgate inválido." } };
  const event = dailyEventAt();
  const kingdomId = Number(kingdom.id);
  await etaSyncEvent(env, kingdomId, event);
  const prior = await env.DB.prepare("SELECT id FROM daily_event_redemptions WHERE request_id=?").bind(requestId).first();
  if (prior) return { status: 409, body: { error: "Resgate já processado; nada foi debitado de novo.", code: "ALREADY_REDEEMED" } };
  const results = await env.DB.batch([
    env.DB.prepare("UPDATE daily_event_points SET spent=spent+?,updated_at=CURRENT_TIMESTAMP WHERE instance_key=? AND kingdom_id=? AND points-spent>=? AND NOT EXISTS(SELECT 1 FROM daily_event_redemptions WHERE request_id=?)")
      .bind(item.cost, event.instanceKey, kingdomId, item.cost, requestId),
    env.DB.prepare("INSERT INTO daily_event_redemptions(instance_key,kingdom_id,item_key,quantity,points_cost,request_id) SELECT ?,?,?,?,?,? WHERE changes()=1")
      .bind(event.instanceKey, kingdomId, item.key, item.quantity, item.cost, requestId),
    env.DB.prepare("INSERT INTO inventory_items(kingdom_id,item_key,quantity) SELECT ?,?,? WHERE changes()=1 ON CONFLICT(kingdom_id,item_key) DO UPDATE SET quantity=quantity+excluded.quantity")
      .bind(kingdomId, item.key, item.quantity)
  ]);
  if (Number(results[0]?.meta?.changes) !== 1)
    return { status: 409, body: { error: "Pontos insuficientes para este resgate." } };
  const mine = await env.DB.prepare("SELECT points,spent FROM daily_event_points WHERE instance_key=? AND kingdom_id=?").bind(event.instanceKey, kingdomId).first();
  return { status: 200, body: { ok: true, item: item.name, balance: Number(mine.points) - Number(mine.spent) } };
}
async function etaSyncAlliancePoints(env, kingdomId) {
  const db = env.DB;
  const donations = (await db.prepare("SELECT id,amount FROM resource_ledger WHERE kingdom_id=? AND reason='doação para aliança' AND amount<=-100").bind(kingdomId).all()).results || [];
  if (donations.length) {
    await db.batch(donations.map((r) =>
      db.prepare("INSERT OR IGNORE INTO alliance_shop_ledger(kingdom_id,source_key,points) VALUES(?,?,?)")
        .bind(kingdomId, "donation:" + r.id, Math.max(1, Math.floor(Math.abs(Number(r.amount) || 0) / 100)))));
  }
  const total = await db.prepare("SELECT COALESCE(SUM(points),0) AS total FROM alliance_shop_ledger WHERE kingdom_id=?").bind(kingdomId).first();
  const row = await db.prepare("SELECT balance,lifetime FROM alliance_shop_points WHERE kingdom_id=?").bind(kingdomId).first();
  const lifetime = Number(total?.total || 0);
  if (!row) {
    await db.prepare("INSERT OR IGNORE INTO alliance_shop_points(kingdom_id,balance,lifetime) VALUES(?,?,?)").bind(kingdomId, lifetime, lifetime).run();
  } else if (lifetime > Number(row.lifetime)) {
    await db.prepare("UPDATE alliance_shop_points SET balance=balance+?,lifetime=?,updated_at=CURRENT_TIMESTAMP WHERE kingdom_id=? AND lifetime=?")
      .bind(lifetime - Number(row.lifetime), lifetime, kingdomId, Number(row.lifetime)).run();
  }
  return db.prepare("SELECT balance,lifetime FROM alliance_shop_points WHERE kingdom_id=?").bind(kingdomId).first();
}
async function etaSettleWars(env) {
  const db = env.DB, nowIso = new Date().toISOString();
  const wars = (await db.prepare("SELECT id,alliance_a_id,alliance_b_id,starts_at,ends_at,status,score_a,score_b FROM alliance_wars WHERE status='active'").all()).results || [];
  for (const war of wars) {
    const battles = (await db.prepare(
      "SELECT br.id,br.winner_kingdom_id,am.alliance_id AS attacker_alliance,dm.alliance_id AS defender_alliance FROM battle_reports br JOIN alliance_members am ON am.kingdom_id=br.attacker_kingdom_id JOIN alliance_members dm ON dm.kingdom_id=br.defender_kingdom_id WHERE br.battle_type='castle_pvp' AND replace(substr(br.created_at,1,19),'T',' ')>=? AND replace(substr(br.created_at,1,19),'T',' ')<? AND ((am.alliance_id=? AND dm.alliance_id=?) OR (am.alliance_id=? AND dm.alliance_id=?))"
    ).bind(etaSqlite(war.starts_at), etaSqlite(war.ends_at), war.alliance_a_id, war.alliance_b_id, war.alliance_b_id, war.alliance_a_id).all()).results || [];
    for (const b of battles) {
      const winnerAlliance = Number(b.attacker_alliance) === Number(war.alliance_a_id) || Number(b.attacker_alliance) === Number(war.alliance_b_id)
        ? (await db.prepare("SELECT alliance_id FROM alliance_members WHERE kingdom_id=?").bind(b.winner_kingdom_id).first())?.alliance_id : null;
      if (!winnerAlliance) continue;
      await db.prepare("INSERT OR IGNORE INTO alliance_war_ledger(war_id,battle_report_id,alliance_id,points) VALUES(?,?,?,100)")
        .bind(war.id, b.id, Number(winnerAlliance)).run();
    }
    await db.prepare("UPDATE alliance_wars SET score_a=COALESCE((SELECT SUM(points) FROM alliance_war_ledger WHERE war_id=? AND alliance_id=?),0),score_b=COALESCE((SELECT SUM(points) FROM alliance_war_ledger WHERE war_id=? AND alliance_id=?),0) WHERE id=?")
      .bind(war.id, war.alliance_a_id, war.id, war.alliance_b_id, war.id).run();
    if (war.ends_at <= nowIso) {
      const fresh = await db.prepare("SELECT score_a,score_b FROM alliance_wars WHERE id=? AND status='active'").bind(war.id).first();
      if (!fresh) continue;
      const winner = Number(fresh.score_a) === Number(fresh.score_b) ? null
        : Number(fresh.score_a) > Number(fresh.score_b) ? Number(war.alliance_a_id) : Number(war.alliance_b_id);
      const closed = await db.prepare("UPDATE alliance_wars SET status='finished',winner_alliance_id=? WHERE id=? AND status='active'")
        .bind(winner, war.id).run();
      if (Number(closed?.meta?.changes) === 1 && winner) {
        const members = (await db.prepare("SELECT kingdom_id FROM alliance_members WHERE alliance_id=?").bind(winner).all()).results || [];
        for (const m of members) {
          const gems = 50;
          const granted = await db.prepare("INSERT OR IGNORE INTO alliance_war_rewards(war_id,kingdom_id,gems) VALUES(?,?,?)").bind(war.id, m.kingdom_id, gems).run();
          if (Number(granted?.meta?.changes) === 1) {
            await db.prepare("UPDATE players SET gems=gems+? WHERE id=(SELECT player_id FROM kingdoms WHERE id=?)").bind(gems, m.kingdom_id).run();
          }
        }
        await db.prepare("UPDATE alliance_wars SET rewarded_at=CURRENT_TIMESTAMP WHERE id=?").bind(war.id).run();
      }
    }
  }
}
async function etaAllianceBoard(env, playerId) {
  await etaEnsure(env);
  await etaSettleWars(env);
  const kingdom = await etaKingdom(env, playerId);
  if (!kingdom) return null;
  const kingdomId = Number(kingdom.id);
  const event = dailyEventAt();
  const board = (await env.DB.prepare(
    "SELECT a.id,a.name,a.tag,a.level,COUNT(am.kingdom_id) AS members,COALESCE(SUM(k.power),0) AS power,COALESCE(SUM(am.contribution),0) AS contribution,COALESCE((SELECT SUM(p.points) FROM daily_event_points p JOIN alliance_members m2 ON m2.kingdom_id=p.kingdom_id WHERE m2.alliance_id=a.id AND p.instance_key=?),0) AS event_points,(SELECT COUNT(*) FROM alliance_wars w WHERE w.status='finished' AND w.winner_alliance_id=a.id) AS wars_won FROM alliances a LEFT JOIN alliance_members am ON am.alliance_id=a.id LEFT JOIN kingdoms k ON k.id=am.kingdom_id GROUP BY a.id ORDER BY power DESC,members DESC,a.id ASC LIMIT 50"
  ).bind(event.instanceKey).all()).results || [];
  const membership = await env.DB.prepare("SELECT alliance_id,rank,contribution FROM alliance_members WHERE kingdom_id=?").bind(kingdomId).first();
  const points = await etaSyncAlliancePoints(env, kingdomId);
  const wars = membership ? ((await env.DB.prepare(
    "SELECT w.id,w.alliance_a_id,w.alliance_b_id,w.starts_at,w.ends_at,w.status,w.score_a,w.score_b,w.winner_alliance_id,aa.name AS a_name,aa.tag AS a_tag,ab.name AS b_name,ab.tag AS b_tag FROM alliance_wars w JOIN alliances aa ON aa.id=w.alliance_a_id JOIN alliances ab ON ab.id=w.alliance_b_id WHERE w.alliance_a_id=? OR w.alliance_b_id=? ORDER BY w.id DESC LIMIT 10"
  ).bind(membership.alliance_id, membership.alliance_id).all()).results || []) : [];
  const throne = await getThroneStatus(env, Number(kingdom.map_region) || 1).catch(() => null);
  return {
    board, membership: membership || null, wars,
    shop: ETA_ALLIANCE_SHOP,
    shopBalance: Number(points?.balance || 0), shopLifetime: Number(points?.lifetime || 0),
    throne: throne ? throne.public : null
  };
}
async function etaAllianceShopBuy(env, playerId, body) {
  await etaEnsure(env);
  const kingdom = await etaKingdom(env, playerId);
  if (!kingdom) return { status: 404, body: { error: "Reino não encontrado." } };
  const item = ETA_ALLIANCE_SHOP.find((i) => i.key === String(body?.itemKey || ""));
  const requestId = String(body?.requestId || "");
  if (!item) return { status: 400, body: { error: "Item da loja de aliança inválido." } };
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId))
    return { status: 400, body: { error: "Identificador único da compra inválido." } };
  const kingdomId = Number(kingdom.id);
  const membership = await env.DB.prepare("SELECT alliance_id FROM alliance_members WHERE kingdom_id=?").bind(kingdomId).first();
  if (!membership) return { status: 409, body: { error: "Entre em uma aliança para usar a loja de aliança." } };
  await etaSyncAlliancePoints(env, kingdomId);
  const prior = await env.DB.prepare("SELECT id FROM alliance_shop_redemptions WHERE request_id=?").bind(requestId).first();
  if (prior) return { status: 409, body: { error: "Compra já processada; nada foi debitado de novo.", code: "ALREADY_REDEEMED" } };
  const results = await env.DB.batch([
    env.DB.prepare("UPDATE alliance_shop_points SET balance=balance-?,updated_at=CURRENT_TIMESTAMP WHERE kingdom_id=? AND balance>=? AND NOT EXISTS(SELECT 1 FROM alliance_shop_redemptions WHERE request_id=?)")
      .bind(item.cost, kingdomId, item.cost, requestId),
    env.DB.prepare("INSERT INTO alliance_shop_redemptions(kingdom_id,alliance_id,item_key,quantity,points_cost,request_id) SELECT ?,?,?,?,?,? WHERE changes()=1")
      .bind(kingdomId, membership.alliance_id, item.key, item.quantity, item.cost, requestId),
    env.DB.prepare("INSERT INTO inventory_items(kingdom_id,item_key,quantity) SELECT ?,?,? WHERE changes()=1 ON CONFLICT(kingdom_id,item_key) DO UPDATE SET quantity=quantity+excluded.quantity")
      .bind(kingdomId, item.key, item.quantity)
  ]);
  if (Number(results[0]?.meta?.changes) !== 1)
    return { status: 409, body: { error: "Pontos de contribuição insuficientes. Doe recursos à aliança para ganhar pontos." } };
  const points = await env.DB.prepare("SELECT balance FROM alliance_shop_points WHERE kingdom_id=?").bind(kingdomId).first();
  return { status: 200, body: { ok: true, item: item.name, balance: Number(points.balance) } };
}

// battle-replay.js
function reply4(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
function parseJson(value, fallback) {
  try {
    return JSON.parse(value || "");
  } catch {
    return fallback;
  }
}
async function getBattleReplay(env, publicPlayerId, rawBattleId) {
  const battleId = Number(rawBattleId);
  if (!Number.isSafeInteger(battleId) || battleId < 1) {
    return reply4({ error: "Identificador de batalha inv\xE1lido." }, 400);
  }
  const row = await env.DB.prepare(
    "SELECT br.id,br.battle_type,br.attacker_power,br.defender_power,br.losses_json,br.rewards_json,br.battle_log,br.replay_json,br.replay_expires_at,br.created_at,ak.kingdom_name AS attacker_name,dk.kingdom_name AS defender_name FROM battle_reports br JOIN players p ON p.player_id=? JOIN kingdoms mine ON mine.player_id=p.id LEFT JOIN kingdoms ak ON ak.id=br.attacker_kingdom_id LEFT JOIN kingdoms dk ON dk.id=br.defender_kingdom_id WHERE br.id=? AND (br.attacker_kingdom_id=mine.id OR br.defender_kingdom_id=mine.id) AND br.replay_expires_at>unixepoch() AND br.replay_json<>'{}' LIMIT 1"
  ).bind(publicPlayerId, battleId).first();
  if (!row) {
    return reply4({ error: "Replay n\xE3o encontrado, expirado ou sem permiss\xE3o de acesso." }, 404);
  }
  const replay = parseJson(row.replay_json, null);
  if (!replay || typeof replay !== "object" || Array.isArray(replay)) {
    return reply4({ error: "Replay indispon\xEDvel ou inv\xE1lido." }, 410);
  }
  return reply4({
    battle_id: row.id,
    battle_type: row.battle_type,
    created_at: row.created_at,
    expires_at: Number(row.replay_expires_at),
    participants: { attacker: row.attacker_name || "Reino atacante", defender: row.defender_name || "Alvo PvE" },
    result: {
      attacker_power: Number(row.attacker_power || 0),
      defender_power: Number(row.defender_power || 0),
      losses: parseJson(row.losses_json, {}),
      rewards: parseJson(row.rewards_json, {})
    },
    replay,
    log: parseJson(row.battle_log, [])
  });
}

// google-identity.js
var GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
function isGoogleWebClientId(value) {
  return typeof value === "string" && /^[0-9]{6,}-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(value);
}
function decodeBase64Url(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value) || value.length > 12e3) throw Error("invalid_base64");
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(normalized + "=".repeat((4 - normalized.length % 4) % 4)), (c) => c.charCodeAt(0));
}
function decodeJson(value) {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(value)));
}
async function verifyGoogleIdToken(jwt, clientId, nonce, fetchKeys = fetch, nowSeconds = Math.floor(Date.now() / 1e3)) {
  if (!isGoogleWebClientId(clientId) || typeof nonce !== "string" || !/^[0-9a-f-]{73}$/i.test(nonce) || typeof jwt !== "string" || jwt.length > 12e3) throw Error("invalid_google_token");
  const parts = jwt.split(".");
  if (parts.length !== 3) throw Error("invalid_google_token");
  const [header, claims] = parts.slice(0, 2).map(decodeJson);
  if (!header || header.alg !== "RS256" || typeof header.kid !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(header.kid)) throw Error("invalid_google_header");
  if (!claims || !["https://accounts.google.com", "accounts.google.com"].includes(claims.iss) || claims.aud !== clientId || claims.azp !== void 0 && typeof claims.azp !== "string" || claims.nonce !== nonce || !/^[0-9]{6,64}$/.test(String(claims.sub || "")) || !Number.isSafeInteger(claims.iat) || claims.iat > nowSeconds + 60 || claims.iat < nowSeconds - 3700 || !Number.isSafeInteger(claims.exp) || claims.exp <= nowSeconds || claims.exp > nowSeconds + 3700 || claims.nbf !== void 0 && (!Number.isSafeInteger(claims.nbf) || claims.nbf > nowSeconds + 60))
    throw Error("invalid_google_claims");
  const response = await fetchKeys(GOOGLE_JWKS_URL, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8e3) });
  if (!response.ok) throw Error("google_keys_unavailable");
  const jwks = await response.json();
  if (!Array.isArray(jwks?.keys) || jwks.keys.length > 20) throw Error("invalid_google_keys");
  const jwk = jwks.keys.find((key) => key.kid === header.kid && key.kty === "RSA" && (!key.use || key.use === "sig") && (!key.alg || key.alg === "RS256"));
  if (!jwk) throw Error("google_key_not_found");
  const publicKey = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    publicKey,
    decodeBase64Url(parts[2]),
    new TextEncoder().encode(parts[0] + "." + parts[1])
  );
  if (!valid) throw Error("invalid_google_signature");
  return { sub: String(claims.sub) };
}

// player-accounts.js
var DEFAULT_ITERATIONS = 1e5;
var MIN_PASSWORD_LENGTH = 12;
var MAX_PASSWORD_LENGTH = 128;
var encoder2 = new TextEncoder();
function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function fromBase64Url(value) {
  const normalized = String(value || "").replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
}
function constantTimeEqual(left, right) {
  if (!(left instanceof Uint8Array) || !(right instanceof Uint8Array) || left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left[index] ^ right[index];
  return difference === 0;
}
function validateAccountUsername(value) {
  const username = String(value || "").normalize("NFKC").trim();
  if (!/^[A-Za-z0-9_.-]{3,24}$/.test(username)) return null;
  return { display: username, key: username.toLowerCase() };
}
async function derivePasswordHash(password, salt, iterations = DEFAULT_ITERATIONS) {
  const secret = String(password);
  if (secret.length < MIN_PASSWORD_LENGTH || secret.length > MAX_PASSWORD_LENGTH) {
    throw new Error("A senha deve ter entre 12 e 128 caracteres.");
  }
  const saltBytes = salt instanceof Uint8Array ? salt : fromBase64Url(salt);
  const material = await crypto.subtle.importKey("raw", encoder2.encode(secret), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: saltBytes, iterations, hash: "SHA-256" },
    material,
    256
  );
  return toBase64Url(new Uint8Array(bits));
}
async function createPasswordRecord(password, iterations = DEFAULT_ITERATIONS) {
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const salt = toBase64Url(saltBytes);
  const hash = await derivePasswordHash(password, saltBytes, iterations);
  return { salt, hash, iterations };
}
async function verifyPasswordRecord(password, record) {
  if (!record || !record.password_salt || !record.password_hash) return false;
  const iterations = Number(record.password_iterations);
  if (!Number.isInteger(iterations) || iterations < 1e5 || iterations > 1e6) return false;
  let actual;
  try {
    actual = fromBase64Url(await derivePasswordHash(password, record.password_salt, iterations));
    return constantTimeEqual(actual, fromBase64Url(record.password_hash));
  } catch {
    return false;
  }
}
function normalizeEmail(value) {
  const email = String(value || "").normalize("NFKC").trim().toLowerCase();
  if (!email) return { display: null, key: null };
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/u.test(email)) return null;
  return { display: email, key: email };
}
function maskAccountEmail(value) {
  if (typeof value !== "string") return null;
  const email = value.trim();
  const separator = email.lastIndexOf("@");
  if (separator <= 0 || separator !== email.indexOf("@") || separator === email.length - 1) return null;
  const localPart = email.slice(0, separator);
  const domain = email.slice(separator + 1);
  const firstCharacter = Array.from(localPart)[0];
  if (!firstCharacter || !domain) return null;
  return firstCharacter + "***@" + domain;
}
function issueGameToken(playerId, sessionVersion, secret) {
  return signPayload(
    { sub: playerId, scope: "game", exp: Math.floor(Date.now() / 1e3) + 60 * 60 * 24 * 365, av: sessionVersion },
    secret
  );
}
async function signPayload(payload, secret) {
  const key = await crypto.subtle.importKey("raw", encoder2.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const body = toBase64Url(encoder2.encode(JSON.stringify(payload)));
  const signature = await crypto.subtle.sign("HMAC", key, encoder2.encode(body));
  return body + "." + toBase64Url(new Uint8Array(signature));
}
async function limited(ctx, env, scope, identity, limit, windowSeconds) {
  return ctx.rateLimitDecision(env, scope, identity, limit, windowSeconds);
}
async function handlePlayerAccountRoute(request, env, ctx) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/account/")) return null;
  if (!env.DB || !env.SESSION_SECRET) return ctx.json({ error: "Contas indispon\xEDveis no momento." }, 503);
  if (url.pathname === "/api/account/google/config" && request.method === "GET") {
    const clientId = isGoogleWebClientId(env.GOOGLE_WEB_CLIENT_ID) ? env.GOOGLE_WEB_CLIENT_ID : null;
    return ctx.json({ enabled: Boolean(clientId), clientId });
  }
  if (url.pathname === "/api/account/google/challenge" && request.method === "POST") {
    if (!isGoogleWebClientId(env.GOOGLE_WEB_CLIENT_ID)) return ctx.json({ error: "Google ainda n\xE3o configurado para este jogo." }, 503);
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const ipLimit = await limited(ctx, env, "google-challenge-ip", ip, 12, 900);
    if (ipLimit) return ipLimit;
    const body = await ctx.readBody(request, 2048);
    if (body.__bodyError || !["link", "login"].includes(body.purpose)) return ctx.json({ error: "Finalidade de autentica\xE7\xE3o inv\xE1lida." }, 400);
    let player = null;
    if (body.purpose === "link") {
      const playerId = await ctx.gameIdentity(request, env);
      if (!playerId) return ctx.json({ error: "Entre no reino existente antes de vincular o Google." }, 401);
      const playerLimit = await limited(ctx, env, "google-link-player", playerId, 5, 3600);
      if (playerLimit) return playerLimit;
      player = await env.DB.prepare("SELECT id FROM players WHERE player_id=?").bind(playerId).first();
      if (!player) return ctx.json({ error: "Reino n\xE3o encontrado." }, 404);
    }
    const nonce = crypto.randomUUID() + "-" + crypto.randomUUID();
    const expiresAt = Math.floor(Date.now() / 1e3) + 300;
    await env.DB.prepare(
      "INSERT INTO google_auth_challenges(nonce,purpose,player_id,expires_at) VALUES(?,?,?,?)"
    ).bind(nonce, body.purpose, player?.id || null, expiresAt).run();
    return ctx.json({ nonce, expiresAt, clientId: env.GOOGLE_WEB_CLIENT_ID }, 201);
  }
  if (url.pathname === "/api/account/google/complete" && request.method === "POST") {
    if (!isGoogleWebClientId(env.GOOGLE_WEB_CLIENT_ID)) return ctx.json({ error: "Google ainda n\xE3o configurado." }, 503);
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const ipLimit = await limited(ctx, env, "google-complete-ip", ip, 12, 900);
    if (ipLimit) return ipLimit;
    const body = await ctx.readBody(request, 16384);
    if (body.__bodyError || !["link", "login"].includes(body.purpose) || typeof body.nonce !== "string" || !/^[0-9a-f-]{73}$/i.test(body.nonce) || typeof body.idToken !== "string") return ctx.json({ error: "Credencial Google inv\xE1lida." }, 400);
    let player = null;
    if (body.purpose === "link") {
      const playerId = await ctx.gameIdentity(request, env);
      if (!playerId) return ctx.json({ error: "Sess\xE3o do reino inv\xE1lida. N\xE3o \xE9 poss\xEDvel vincular." }, 401);
      player = await env.DB.prepare("SELECT id,player_id,name FROM players WHERE player_id=?").bind(playerId).first();
      if (!player) return ctx.json({ error: "Reino n\xE3o encontrado." }, 404);
    }
    let verified;
    try {
      verified = await verifyGoogleIdToken(body.idToken, env.GOOGLE_WEB_CLIENT_ID, body.nonce);
    } catch (error) {
      if (String(error?.message || "").includes("keys_unavailable")) return ctx.json({ error: "Google temporariamente indispon\xEDvel." }, 503);
      return ctx.json({ error: "Falha na valida\xE7\xE3o segura da conta Google." }, 401);
    }
    const now = Math.floor(Date.now() / 1e3);
    const consumed = await env.DB.prepare(
      "UPDATE google_auth_challenges SET consumed_at=? WHERE nonce=? AND purpose=? AND consumed_at IS NULL AND expires_at>? AND ((purpose='login' AND player_id IS NULL) OR (purpose='link' AND player_id=?))"
    ).bind(now, body.nonce, body.purpose, now, player?.id || null).run();
    if (consumed.meta?.changes !== 1) return ctx.json({ error: "Confirma\xE7\xE3o Google expirada ou j\xE1 utilizada. Tente novamente." }, 409);
    const owner = await env.DB.prepare(
      "SELECT l.player_id,p.player_id AS public_player_id,p.name FROM google_account_links l JOIN players p ON p.id=l.player_id WHERE l.google_sub=?"
    ).bind(verified.sub).first();
    if (body.purpose === "login") {
      if (!owner) return ctx.json({ error: "Esta conta Google ainda n\xE3o est\xE1 vinculada a um reino. Abra o reino original e escolha Vincular Google.", code: "GOOGLE_NOT_LINKED" }, 404);
      player = { id: owner.player_id, player_id: owner.public_player_id, name: owner.name };
    } else {
      if (owner && owner.player_id !== player.id) return ctx.json({ error: "Esta conta Google j\xE1 protege outro reino. Fa\xE7a login na conta correta." }, 409);
      const existing = await env.DB.prepare("SELECT google_sub FROM google_account_links WHERE player_id=?").bind(player.id).first();
      if (existing && existing.google_sub !== verified.sub) return ctx.json({ error: "Este reino j\xE1 est\xE1 vinculado a outra conta Google." }, 409);
      if (!existing) await env.DB.prepare("INSERT OR IGNORE INTO google_account_links(player_id,google_sub) VALUES(?,?)").bind(player.id, verified.sub).run();
      const linked = await env.DB.prepare("SELECT google_sub FROM google_account_links WHERE player_id=?").bind(player.id).first();
      if (!linked || linked.google_sub !== verified.sub) return ctx.json({ error: "O v\xEDnculo Google n\xE3o foi conclu\xEDdo. Nenhum reino foi substitu\xEDdo." }, 409);
    }
    const account = await env.DB.prepare("SELECT session_version FROM player_accounts WHERE player_id=?").bind(player.id).first();
    const google = await env.DB.prepare("SELECT session_version FROM google_account_links WHERE player_id=? AND google_sub=?").bind(player.id, verified.sub).first();
    if (!google) return ctx.json({ error: "V\xEDnculo Google n\xE3o encontrado." }, 409);
    const sessionVersion = Number(account?.session_version ?? google.session_version);
    const token = await issueGameToken(String(player.player_id), sessionVersion, env.SESSION_SECRET);
    return ctx.json({ success: true, token, googleLinked: true, player: { player_id: player.player_id, name: player.name } });
  }
  if (url.pathname === "/api/account/login" && request.method === "POST") {
    const body = await ctx.readBody(request, 8192);
    if (body.__bodyError) return ctx.json({ error: "Solicita\xE7\xE3o de login inv\xE1lida." }, 400);
    const identifier = String(body.identifier || body.username || "").normalize("NFKC").trim().toLowerCase();
    const password = String(body.password || "");
    if (!identifier || identifier.length > 254 || password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
      return ctx.json({ error: "Usu\xE1rio/e-mail ou senha inv\xE1lidos." }, 400);
    }
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const ipLimit = await limited(ctx, env, "account-login-ip", ip, 12, 900);
    if (ipLimit) return ipLimit;
    const accountLimit = await limited(ctx, env, "account-login-identifier", identifier, 8, 900);
    if (accountLimit) return accountLimit;
    const account = await env.DB.prepare(
      "SELECT a.username,a.email,a.password_salt,a.password_hash,a.password_iterations,a.session_version,p.player_id,p.name FROM player_accounts a JOIN players p ON p.id=a.player_id WHERE a.username_key=? OR a.email_key=? LIMIT 1"
    ).bind(identifier, identifier).first();
    const valid = account ? await verifyPasswordRecord(password, account) : false;
    if (!valid) return ctx.json({ error: "Usu\xE1rio/e-mail ou senha inv\xE1lidos." }, 401);
    const token = await issueGameToken(String(account.player_id), Number(account.session_version), env.SESSION_SECRET);
    return ctx.json({
      success: true,
      token,
      player: { player_id: account.player_id, name: account.name },
      account: { username: account.username, emailMasked: maskAccountEmail(account.email) }
    });
  }
  if (url.pathname === "/api/account/status" && request.method === "GET") {
    const playerId = await ctx.gameIdentity(request, env);
    if (!playerId) return ctx.json({ error: "Sess\xE3o do jogador inv\xE1lida." }, 401);
    const account = await env.DB.prepare(
      "SELECT a.username,a.email,a.created_at FROM player_accounts a JOIN players p ON p.id=a.player_id WHERE p.player_id=?"
    ).bind(playerId).first();
    const googleLink = await env.DB.prepare(
      "SELECT l.linked_at FROM google_account_links l JOIN players p ON p.id=l.player_id WHERE p.player_id=?"
    ).bind(playerId).first();
    return ctx.json({ hasAccount: Boolean(account || googleLink), googleLinked: Boolean(googleLink), account: account ? {
      username: account.username,
      emailMasked: maskAccountEmail(account.email),
      created_at: account.created_at,
      googleLinked: Boolean(googleLink)
    } : googleLink ? { username: null, emailMasked: null, created_at: googleLink.linked_at, googleLinked: true } : null });
  }
  if (url.pathname === "/api/account/register" && request.method === "POST") {
    const playerId = await ctx.gameIdentity(request, env);
    if (!playerId) return ctx.json({ error: "Entre no reino existente antes de vincular sua conta." }, 401);
    const body = await ctx.readBody(request, 8192);
    if (body.__bodyError) return ctx.json({ error: "Cadastro inv\xE1lido." }, 400);
    const username = validateAccountUsername(body.username);
    const email = normalizeEmail(body.email);
    const password = String(body.password || "");
    if (!username) return ctx.json({ error: "Use um nome de usu\xE1rio de 3 a 24 caracteres: letras, n\xFAmeros, ponto, h\xEDfen ou sublinhado." }, 400);
    if (!email) return ctx.json({ error: "Informe um e-mail v\xE1lido ou deixe o campo vazio." }, 400);
    if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
      return ctx.json({ error: "A senha deve ter entre 12 e 128 caracteres." }, 400);
    }
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const ipLimit = await limited(ctx, env, "account-register-ip", ip, 5, 3600);
    if (ipLimit) return ipLimit;
    const playerLimit = await limited(ctx, env, "account-register-player", playerId, 3, 3600);
    if (playerLimit) return playerLimit;
    const player = await env.DB.prepare("SELECT id,player_id FROM players WHERE player_id=?").bind(playerId).first();
    if (!player) return ctx.json({ error: "Jogador n\xE3o encontrado." }, 404);
    const existing = await env.DB.prepare("SELECT id FROM player_accounts WHERE player_id=?").bind(player.id).first();
    if (existing) return ctx.json({ error: "Este reino j\xE1 est\xE1 vinculado a uma conta." }, 409);
    const record = await createPasswordRecord(password);
    let sessionVersion;
    try {
      const inserted = await env.DB.prepare(
        "INSERT INTO player_accounts(player_id,username,username_key,email,email_key,password_salt,password_hash,password_iterations,session_version) SELECT ?,?,?,?,?,?,?,?,COALESCE((SELECT session_version FROM google_account_links WHERE player_id=?),0)+1 RETURNING session_version"
      ).bind(player.id, username.display, username.key, email.display, email.key, record.salt, record.hash, record.iterations, player.id).first();
      sessionVersion = Number(inserted?.session_version);
      if (!Number.isSafeInteger(sessionVersion) || sessionVersion < 1) throw new Error("Invalid account session version");
    } catch (error) {
      const message = String(error?.message || error);
      if (message.includes("UNIQUE")) return ctx.json({ error: "Este nome de usu\xE1rio ou e-mail j\xE1 est\xE1 em uso." }, 409);
      console.error("account_register_failed", message);
      return ctx.json({ error: "N\xE3o foi poss\xEDvel proteger este reino com uma conta." }, 500);
    }
    const token = await issueGameToken(String(player.player_id), sessionVersion, env.SESSION_SECRET);
    return ctx.json({ success: true, token, account: { username: username.display, emailMasked: maskAccountEmail(email.display) } }, 201);
  }
  if (url.pathname === "/api/account/logout" && request.method === "POST") {
    const playerId = await ctx.gameIdentity(request, env);
    if (!playerId) return ctx.json({ error: "Sess\xE3o do jogador inv\xE1lida." }, 401);
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE player_accounts SET session_version=session_version+1,updated_at=CURRENT_TIMESTAMP WHERE player_id=(SELECT id FROM players WHERE player_id=?)"
      ).bind(playerId),
      env.DB.prepare(
        "UPDATE google_account_links SET session_version=session_version+1 WHERE player_id=(SELECT id FROM players WHERE player_id=?)"
      ).bind(playerId)
    ]);
    return ctx.json({ success: true });
  }

  if (url.pathname === "/api/account/password-reset" && request.method === "POST") {
    const body = await ctx.readBody(request, 8192);
    if (body.__bodyError) return ctx.json({ error: "Solicitação inválida." }, 400);
    const identifier = String(body.identifier || body.email || "").normalize("NFKC").trim().toLowerCase();
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const ipLimit = await limited(ctx, env, "account-reset-ip", ip, 5, 3600);
    if (ipLimit) return ipLimit;
    if (identifier) {
      const idLimit = await limited(ctx, env, "account-reset-identifier", identifier, 3, 3600);
      if (idLimit) return idLimit;
    }
    if (!env.RESEND_API_KEY || !env.EMAIL_FROM || !getFrontendUrl(env)) {
      return ctx.json({ error: "O serviço de e-mail ainda não está configurado no servidor. A recuperação por e-mail fica ativa assim que o provedor for ligado.", code: "EMAIL_NOT_CONFIGURED" }, 503);
    }
    const generic = { success: true, message: "Se houver uma conta com esse e-mail, o link de recuperação foi enviado. Ele expira em 30 minutos." };
    if (!identifier || identifier.length > 254) return ctx.json(generic, 202);
    const account = await env.DB.prepare("SELECT player_id,email FROM player_accounts WHERE email_key=? AND email IS NOT NULL LIMIT 1").bind(identifier).first();
    if (!account) return ctx.json(generic, 202);
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS password_reset_tokens(player_id INTEGER PRIMARY KEY,token_hash TEXT NOT NULL,expires_at INTEGER NOT NULL,created_at INTEGER NOT NULL)").run();
    const token = base64Url(crypto.getRandomValues(new Uint8Array(32)));
    const tokenHash = await sha256Hex(token);
    const now = Math.floor(Date.now() / 1e3);
    await env.DB.prepare("INSERT INTO password_reset_tokens(player_id,token_hash,expires_at,created_at) VALUES(?,?,?,?) ON CONFLICT(player_id) DO UPDATE SET token_hash=excluded.token_hash,expires_at=excluded.expires_at,created_at=excluded.created_at").bind(account.player_id, tokenHash, now + 1800, now).run();
    const resetUrl = new URL("/account.html", getFrontendUrl(env));
    resetUrl.searchParams.set("reset", token);
    try {
      await sendResend(env, {
        to: account.email,
        subject: "Recupere sua senha — Clash of Izzy",
        html: '<div style="background:#1a0f08;color:#e0d5c0;padding:28px;font-family:Georgia,serif"><h1 style="color:#ffd700">Recuperar senha</h1><p>Recebemos um pedido para redefinir a senha da sua conta do Clash of Izzy.</p><p><a style="display:inline-block;background:#4a7c3a;color:#fff;padding:12px 18px;border-radius:8px" href="' + escapeHtml(resetUrl.href) + '">Criar nova senha</a></p><p>O link expira em 30 minutos e só pode ser usado uma vez. Se você não pediu, ignore esta mensagem.</p></div>',
        text: "Crie uma nova senha do Clash of Izzy: " + resetUrl.href + "\nO link expira em 30 minutos e só pode ser usado uma vez.",
        idempotencyKey: "reset-" + tokenHash.slice(0, 40)
      });
    } catch (error) {
      await env.DB.prepare("DELETE FROM password_reset_tokens WHERE player_id=? AND token_hash=?").bind(account.player_id, tokenHash).run();
      console.error("password_reset_delivery_failed", String(error?.message || error));
      return ctx.json({ error: "Não foi possível enviar o e-mail de recuperação. Tente novamente mais tarde." }, 503);
    }
    return ctx.json(generic, 202);
  }
  if (url.pathname === "/api/account/password-reset/confirm" && request.method === "POST") {
    const body = await ctx.readBody(request, 8192);
    if (body.__bodyError) return ctx.json({ error: "Solicitação inválida." }, 400);
    const token = String(body.token || "");
    const password = String(body.password || "");
    if (!/^[A-Za-z0-9_-]{40,64}$/.test(token)) return ctx.json({ error: "Link de recuperação inválido." }, 400);
    if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
      return ctx.json({ error: "A senha deve ter entre 12 e 128 caracteres." }, 400);
    }
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const ipLimit = await limited(ctx, env, "account-reset-confirm-ip", ip, 10, 900);
    if (ipLimit) return ipLimit;
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS password_reset_tokens(player_id INTEGER PRIMARY KEY,token_hash TEXT NOT NULL,expires_at INTEGER NOT NULL,created_at INTEGER NOT NULL)").run();
    const tokenHash = await sha256Hex(token);
    const now = Math.floor(Date.now() / 1e3);
    const row = await env.DB.prepare("SELECT player_id FROM password_reset_tokens WHERE token_hash=? AND expires_at>?").bind(tokenHash, now).first();
    if (!row) return ctx.json({ error: "Link de recuperação expirado ou já utilizado. Solicite um novo." }, 410);
    const record = await createPasswordRecord(password);
    const result = await env.DB.batch([
      env.DB.prepare("DELETE FROM password_reset_tokens WHERE player_id=? AND token_hash=? AND expires_at>?").bind(row.player_id, tokenHash, now),
      env.DB.prepare("UPDATE player_accounts SET password_salt=?,password_hash=?,password_iterations=?,session_version=session_version+1,updated_at=CURRENT_TIMESTAMP WHERE player_id=? AND changes()=1").bind(record.salt, record.hash, record.iterations, row.player_id)
    ]);
    if (result[0]?.meta?.changes !== 1 || result[1]?.meta?.changes !== 1) return ctx.json({ error: "Link de recuperação expirado ou já utilizado. Solicite um novo." }, 410);
    return ctx.json({ success: true, message: "Senha redefinida. Entre com a nova senha; as sessões antigas foram encerradas." });
  }
  return ctx.json({ error: "Rota de conta n\xE3o encontrada." }, 404);
}

// support-orders.js
var SUPPORT_TIERS = Object.freeze({
  escudeiro: { label: "Escudeiro", amountCents: 1e3 },
  cavaleiro: { label: "Cavaleiro", amountCents: 5e3 },
  senhor: { label: "Senhor Feudal", amountCents: 2e4 }
});
var cents = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : 0;
};
var trustedCheckoutUrl = (value) => {
  try {
    const url = new URL(String(value));
    return url.protocol === "https:" && (url.hostname === "mercadopago.com.br" || url.hostname.endsWith(".mercadopago.com.br") || url.hostname === "mercadopago.com" || url.hostname.endsWith(".mercadopago.com")) && !url.username && !url.password;
  } catch {
    return false;
  }
};
async function createSupportCheckout(request, env, ctx) {
  if (request.method !== "POST") return ctx.json({ error: "M\xE9todo n\xE3o permitido." }, 405);
  if (!env.MP_ACCESS_TOKEN || !env.MP_WEBHOOK_SECRET) return ctx.json({ error: "Mercado Pago ainda n\xE3o est\xE1 configurado para contribui\xE7\xF5es." }, 503);
  const playerId = await ctx.gameIdentity(request, env);
  if (!playerId) return ctx.json({ error: "Abra o jogo e entre no seu reino antes de apoiar." }, 401);
  const limited2 = await ctx.rateLimitDecision(env, "support-checkout-player", playerId, 5, 3600);
  if (limited2) return limited2;
  const body = await ctx.readBody(request, 4096);
  if (body.__bodyError) return ctx.json({ error: "Solicita\xE7\xE3o inv\xE1lida." }, 400);
  const tier = String(body.tier || ""), selected = SUPPORT_TIERS[tier], requestKey = String(body.requestKey || "");
  if (!selected || !/^[a-zA-Z0-9_-]{12,80}$/.test(requestKey)) return ctx.json({ error: "Op\xE7\xE3o de apoio ou chave da solicita\xE7\xE3o inv\xE1lida." }, 400);
  const extRef = "coi_support_" + crypto.randomUUID().replaceAll("-", "");
  const idem = crypto.randomUUID();
  await env.DB.prepare(`INSERT OR IGNORE INTO support_orders(player_id,tier,amount_cents,request_key,external_reference,idempotency_key)
    SELECT id,?,?,?,?,? FROM players WHERE player_id=?`).bind(tier, selected.amountCents, requestKey, extRef, idem, playerId).run();
  const row = await env.DB.prepare(`SELECT s.* FROM support_orders s JOIN players p ON p.id=s.player_id WHERE p.player_id=? AND s.request_key=?`).bind(playerId, requestKey).first();
  if (!row) return ctx.json({ error: "N\xE3o foi poss\xEDvel identificar o reino." }, 404);
  if (row.tier !== tier || Number(row.amount_cents) !== selected.amountCents) return ctx.json({ error: "Esta chave pertence a outra contribui\xE7\xE3o." }, 409);
  if (row.status !== "pending") return ctx.json({ error: "Essa contribui\xE7\xE3o j\xE1 foi confirmada ou encerrada." }, 409);
  if (row.mp_order_id && row.mp_checkout_url) {
    if (!trustedCheckoutUrl(row.mp_checkout_url)) return ctx.json({ error: "Link de checkout n\xE3o confi\xE1vel." }, 502);
    return ctx.json({ success: true, checkoutUrl: row.mp_checkout_url, orderId: row.mp_order_id, reused: true });
  }
  const lockToken = crypto.randomUUID(), now = Math.floor(Date.now() / 1e3);
  const lock = await env.DB.prepare(`UPDATE support_orders SET lock_token=?,lock_expires_at=?
    WHERE id=? AND status='pending' AND mp_checkout_url IS NULL
    AND (lock_token IS NULL OR COALESCE(lock_expires_at,0)<=?)`).bind(lockToken, now + 120, row.id, now).run();
  if (!lock.meta?.changes) return ctx.json({ error: "Esta contribui\xE7\xE3o j\xE1 est\xE1 sendo preparada. Consulte novamente." }, 409);
  try {
    const amount = (selected.amountCents / 100).toFixed(2);
    const response = await fetch("https://api.mercadopago.com/v1/orders", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + env.MP_ACCESS_TOKEN,
        "Content-Type": "application/json",
        "Accept": "application/json",
        "X-Idempotency-Key": row.idempotency_key
      },
      body: JSON.stringify({
        type: "online",
        processing_mode: "manual",
        capture_mode: "automatic_async",
        total_amount: amount,
        external_reference: row.external_reference,
        description: "Contribui\xE7\xE3o opcional Clash of Izzy \u2014 " + selected.label,
        items: [{ title: "Apoio " + selected.label, quantity: 1, unit_price: amount, external_code: "support_" + tier }]
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.id || !trustedCheckoutUrl(data.checkout_url)) {
      console.error("support_order_provider_failed", response.status);
      return ctx.json({ error: "O Mercado Pago n\xE3o disponibilizou o checkout." }, 502);
    }
    const saved = await env.DB.prepare(`UPDATE support_orders SET mp_order_id=?,mp_checkout_url=?,mp_payment_status=?,
       lock_token=NULL,lock_expires_at=NULL WHERE id=? AND status='pending' AND lock_token=?`).bind(String(data.id), String(data.checkout_url), String(data.status || "created"), row.id, lockToken).run();
    if (saved.meta?.changes !== 1) return ctx.json({ error: "A contribui\xE7\xE3o mudou de estado. Consulte seu hist\xF3rico." }, 409);
    return ctx.json({ success: true, checkoutUrl: String(data.checkout_url), orderId: String(data.id) });
  } catch (error) {
    console.error("support_checkout_failed", String(error?.message || error).slice(0, 160));
    return ctx.json({ error: "Falha na prepara\xE7\xE3o do checkout." }, 502);
  } finally {
    await env.DB.prepare("UPDATE support_orders SET lock_token=NULL,lock_expires_at=NULL WHERE id=? AND lock_token=?").bind(row.id, lockToken).run().catch(() => {
    });
  }
}
async function finalizeSupportOrder(env, orderId, providerOrder, ctx) {
  const order = await env.DB.prepare(`SELECT * FROM support_orders WHERE mp_order_id=? AND external_reference=?`).bind(orderId, String(providerOrder.external_reference || "")).first();
  if (!order) return ctx.json({ received: true, ignored: true });
  if (order.status === "approved") return ctx.json({ received: true, processed: true, reused: true });
  const payments = Array.isArray(providerOrder.transactions?.payments) ? providerOrder.transactions.payments : [];
  const approved = payments.filter((p) => ["processed", "approved"].includes(String(p.status || "").toLowerCase()) && cents(p.paid_amount ?? p.amount) > 0);
  const received = approved.reduce((total, p) => total + cents(p.paid_amount ?? p.amount), 0);
  const valid = String(providerOrder.status || "").toLowerCase() === "processed" && String(providerOrder.currency || providerOrder.currency_id || "") === "BRL" && Number(order.amount_cents) > 0 && cents(providerOrder.total_amount) === order.amount_cents && cents(providerOrder.total_paid_amount) === order.amount_cents && approved.length > 0 && received === order.amount_cents;
  if (!valid) {
    await env.DB.prepare("UPDATE support_orders SET mp_payment_status=? WHERE id=? AND status='pending'").bind(String(providerOrder.status || "unknown").slice(0, 80), order.id).run();
    return ctx.json({ received: true, pending: true });
  }
  const done = await env.DB.prepare(`UPDATE support_orders
    SET status='approved',mp_payment_status='processed',confirmed_at=CURRENT_TIMESTAMP
    WHERE id=? AND status='pending' AND mp_order_id=? AND external_reference=?`).bind(order.id, orderId, order.external_reference).run();
  return ctx.json({ received: true, processed: true, reused: done.meta?.changes !== 1 });
}

// master-pack.js

var PROMO_UNTIL_MS = Date.UTC(2027, 1, 17, 3, 0, 0);
var PROMO_INFO = Object.freeze({ discount_percent: 50, until: "2027-02-16", label: "-50% até 16/02/2027", active: true });
var SKIN_666_NAME = "Apocalipse";
var PREMIUM_SKINS = Object.freeze({ "Apocalipse": Object.freeze({ cap: 35, gather: 15, desc: "Skin lendária premium Apocalipse: castelo infernal guardado por leão e onças sob coroa de fogo e lava. Equipada: ataque +35%, defesa +35% (sem o teto de bônus cortar) e coleta +15% na carga da expedição. Arte pintada na cidade e no mapa, acompanha o teletransporte. Preço fixo de R$ 666,00, fora da promoção de -50%." }), "Hidra das Sete Coroas": Object.freeze({ cap: 25, gather: 0, desc: "Skin lendária premium Hidra das Sete Coroas: hidra de dragão de várias cabeças coroada sobre o mar em tempestade. Equipada: ataque +25% e defesa +25% (sem o teto de bônus cortar). Arte pintada na cidade e no mapa, acompanha o teletransporte. Preço fixo de R$ 240,00, fora da promoção de -50%." }) });
function promoPriceForItem(item) { return item && PREMIUM_SKINS[item.name] ? Number(item.price_brl) : promoPriceBrl(item.price_brl); }
var MATERIALS_PACK_NAME = "Pacote de Materiais de Evolução";
var MATERIALS_PACK_DESC = "200 diamantes + Fragmento de Ferro 200, Cristal Azul 100, Cristal Roxo 50, Essência Dourada 10, Pedra de Reforço 30, Baú de Materiais 2, Chave do Baú 2 e Pergaminho de Aceleração 3, entregues na mochila após a confirmação do pagamento.";
var MATERIALS_PACK_CONTENTS = Object.freeze([["mat_fragmento_ferro",200],["mat_cristal_azul",100],["mat_cristal_roxo",50],["mat_essencia_dourada",10],["mat_pedra_reforco",30],["item_bau_materiais",2],["item_chave_bau",2],["item_pergaminho_aceleracao",3]]);
function promoActive() { return Date.now() < PROMO_UNTIL_MS; }
function promoPriceBrl(full) { const f = Number(full); return promoActive() ? Math.round(f * 100 / 2) / 100 : f; }
function promoItem(item) { const full = Number(item.price_brl); const promo = promoPriceForItem(item); return { ...item, price_brl: promo, full_price_brl: full, discount_percent: promo < full ? 50 : 0, promo_until: "2027-02-16", promo_label: promo < full ? "-50% até 16/02/2027" : null, ...(PREMIUM_SKINS[item.name] ? { description: PREMIUM_SKINS[item.name].desc, premium: true, promo_exempt: true, gather_bonus_percent: PREMIUM_SKINS[item.name].gather, cap_exempt: true } : item.name === MATERIALS_PACK_NAME ? { description: MATERIALS_PACK_DESC, contents: MATERIALS_PACK_CONTENTS } : item.name === EGG_PACK_NAME ? { description: EGG_PACK_DESC, contents: EGG_PACK_CONTENTS } : {}) }; }
function materialsGrantStatements(db, kingdomId) { return MATERIALS_PACK_CONTENTS.map(([key, qty]) => db.prepare("INSERT INTO inventory_items(kingdom_id,item_key,quantity) SELECT ?,?,? WHERE changes()=1 ON CONFLICT(kingdom_id,item_key) DO UPDATE SET quantity=quantity+excluded.quantity").bind(kingdomId, key, qty)); }
var EGG_PACK_NAME = "Pacote Ovo de Dragão";
var EGG_PACK_DESC = "300 diamantes + Ovo de Dragão Dourado 1, Ovo de Dragão Roxo 1 e Pergaminho de Teletransporte 1, entregues na mochila após a confirmação do pagamento.";
var EGG_PACK_CONTENTS = Object.freeze([["ovo_dragao_dourado",1],["ovo_dragao_roxo",1],["teleport_scroll",1]]);
function eggPackGrantStatements(db, kingdomId) { return EGG_PACK_CONTENTS.map(([key, qty]) => db.prepare("INSERT INTO inventory_items(kingdom_id,item_key,quantity) SELECT ?,?,? WHERE changes()=1 ON CONFLICT(kingdom_id,item_key) DO UPDATE SET quantity=quantity+excluded.quantity").bind(kingdomId, key, qty)); }
var DRAGON_EGGS = Object.freeze({ ovo_dragao_azul: { rarity: "blue", hatchSeconds: 60 }, ovo_dragao_roxo: { rarity: "purple", hatchSeconds: 3600 }, ovo_dragao_dourado: { rarity: "gold", hatchSeconds: 28800 } });

var MASTER_PACK_NAME = "Pacote Master de Clash of Izzy";
var MASTER_PACK_PRICE_BRL = 399;
var MASTER_PACK_GEMS = 1e4;
var MASTER_PACK_RESOURCES = Object.freeze({ food: 5e4, wood: 5e4, stone: 4e4, iron: 2e4, gold: 15e3 });
var MASTER_PACK_BONUSES = Object.freeze({ dragons: MASTER_DRAGON_KEYS, resources: MASTER_PACK_RESOURCES, gems: MASTER_PACK_GEMS, oneTime: true });
function masterGrantStatements(db, requestId) {
  const grant = db.prepare("INSERT OR IGNORE INTO master_bonus_claims(request_id,kingdom_id) SELECT id,kingdom_id FROM purchase_requests WHERE id=? AND status='approved' AND product_kind='vip_package' AND product_name=?").bind(requestId, MASTER_PACK_NAME);
  const resources = db.prepare("UPDATE kingdoms SET food=food+?,wood=wood+?,stone=stone+?,iron=iron+?,gold=gold+? WHERE id=(SELECT kingdom_id FROM master_bonus_claims WHERE request_id=?) AND changes()=1").bind(MASTER_PACK_RESOURCES.food, MASTER_PACK_RESOURCES.wood, MASTER_PACK_RESOURCES.stone, MASTER_PACK_RESOURCES.iron, MASTER_PACK_RESOURCES.gold, requestId);
  const unlocks = MASTER_DRAGON_KEYS.map((key) => db.prepare("INSERT OR IGNORE INTO kingdom_dragons(kingdom_id,dragon_key,source) SELECT kingdom_id,?,'master' FROM master_bonus_claims WHERE request_id=?").bind(key, requestId));
  const message = db.prepare("INSERT OR IGNORE INTO kingdom_mailbox(kingdom_id,source_key,title,body,reward_key) SELECT kingdom_id,?,? ,? ,'' FROM master_bonus_claims WHERE request_id=?").bind("master-order-" + requestId, "Pacote Master recebido", "Tr\xEAs drag\xF5es dourados liberados na sua cole\xE7\xE3o. Apenas um drag\xE3o pode ser equipado por vez. Diamantes e recursos j\xE1 foram creditados.", requestId);
  return [grant, resources, ...unlocks, message];
}

// level-packs.js
var LEVEL_PACKS = Object.freeze([
  { level: 10, phase: "P1", name: "Pacote Lord Iniciante", priceCents: 990, gems: 500, resources: { wood: 5e3, food: 5e3 } },
  { level: 20, phase: "P2", name: "Pacote Senhor Feudal", priceCents: 2990, gems: 2e3, resources: { wood: 2e4, stone: 1e4, iron: 5e3 } },
  { level: 30, phase: "P3", name: "Pacote Conde Soberano", priceCents: 5990, gems: 5e3, resources: { wood: 5e4, stone: 3e4, iron: 15e3, gold: 5e3 } },
  { level: 40, phase: "P4", name: "Pacote Marques Real", priceCents: 9990, gems: 1e4, resources: { wood: 1e5, food: 5e4, stone: 5e4, iron: 25e3, gold: 1e4 } },
  { level: 50, phase: "P5", name: "Pacote Duque Imperial", priceCents: 14990, gems: 2e4, resources: { wood: 2e5, food: 1e5, stone: 1e5, iron: 5e4, gold: 2e4 } },
  { level: 60, phase: "P6", name: "Pacote Principe Soberano", priceCents: 19990, gems: 35e3, resources: { wood: 35e4, food: 15e4, stone: 15e4, iron: 75e3, gold: 3e4 } },
  { level: 70, phase: "P7", name: "Pacote Rei Supremo", priceCents: 29990, gems: 6e4, resources: { wood: 5e5, food: 25e4, stone: 25e4, iron: 1e5, gold: 5e4 } },
  { level: 80, phase: "P8", name: "Pacote Imperador Eterno", priceCents: 49990, gems: 1e5, resources: { wood: 1e6, food: 5e5, stone: 5e5, iron: 2e5, gold: 1e5 } }
].map((pack) => Object.freeze({ ...pack, resources: Object.freeze({
  wood: 0,
  food: 0,
  stone: 0,
  iron: 0,
  gold: 0,
  ...pack.resources
}) })));
function getLevelPackByName(name) {
  return LEVEL_PACKS.find((pack) => pack.name === name) || null;
}
function levelPacksEnabledForPlayer(env, publicPlayerId) {
  if (env?.LEVEL_PACKS_ENABLED !== "true" || env?.GAME_4X_SYSTEMS_ENABLED !== "true") return false;
  if (env?.LEVEL_PACKS_PUBLIC_ENABLED === "true") return true;
  const allowlist = String(env?.LEVEL_PACKS_TEST_PLAYER_IDS || "").split(",").map((id) => id.trim()).filter(Boolean);
  return Boolean(publicPlayerId) && allowlist.includes(String(publicPlayerId));
}
function levelPackPriceApproved(env, pack) {
  return Boolean(pack) && (pack.level < 40 || env?.LEVEL_PACKS_PROPOSED_PRICES_APPROVED === "true");
}
function publicLevelPack(pack, env) {
  return {
    phase: pack.phase,
    requiredLevel: pack.level,
    oneTime: true,
    resources: { ...pack.resources },
    priceProvisional: !levelPackPriceApproved(env, pack)
  };
}
function levelPackMatchesOrder(pack, order) {
  return Boolean(pack) && order.product_kind === "vip_package" && order.product_name === pack.name && Number.isSafeInteger(Number(order.product_id)) && Number(order.product_id) > 0 && Number(order.gems_amount) === pack.gems && Math.round(Number(order.price_brl) * 100) === pack.priceCents;
}
function levelPackGrantStatements(db, requestId, productId, pack) {
  return [
    db.prepare(
      "INSERT OR IGNORE INTO level_pack_claims(request_id,kingdom_id,pack_level) SELECT id,kingdom_id,? FROM purchase_requests WHERE id=? AND status='approved' AND product_kind='vip_package' AND product_id=? AND product_name=? AND gems_amount=? AND ROUND(price_brl*100)=?"
    ).bind(pack.level, requestId, productId, pack.name, pack.gems, pack.priceCents),
    db.prepare(
      "UPDATE players SET gems=gems+? WHERE id=(SELECT r.player_id FROM purchase_requests r JOIN level_pack_claims c ON c.request_id=r.id WHERE r.id=?) AND changes()=1"
    ).bind(pack.gems, requestId),
    db.prepare(
      "UPDATE kingdoms SET wood=wood+?,food=food+?,stone=stone+?,iron=iron+?,gold=gold+?,updated_at=CURRENT_TIMESTAMP WHERE id=(SELECT kingdom_id FROM level_pack_claims WHERE request_id=?) AND changes()=1"
    ).bind(
      pack.resources.wood,
      pack.resources.food,
      pack.resources.stone,
      pack.resources.iron,
      pack.resources.gold,
      requestId
    )
  ];
}

// mercadopago-orders.js
function constantTimeHexEqual(left, right) {
  const a = String(left || "").toLowerCase();
  const b = String(right || "").toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(a) || !/^[a-f0-9]{64}$/.test(b) || a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return difference === 0;
}
function moneyToCents(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.round(amount * 100);
}
async function validateWebhookSignature(request, orderId, secret, nowMs = Date.now()) {
  const signatureHeader = request.headers.get("x-signature") || "";
  const requestId = request.headers.get("x-request-id") || "";
  const fields = Object.fromEntries(signatureHeader.split(",").map((part) => {
    const index = part.indexOf("=");
    return index < 0 ? ["", ""] : [part.slice(0, index).trim(), part.slice(index + 1).trim()];
  }));
  const timestamp = fields.ts;
  const received = fields.v1;
  if (!timestamp || !received || !requestId || !orderId || !secret) return false;
  if (!/^\d{10}(?:\d{3})?$/.test(timestamp)) return false;
  const timestampMs = Number(timestamp) * (timestamp.length === 10 ? 1e3 : 1);
  if (!Number.isFinite(timestampMs) || !Number.isFinite(nowMs) || Math.abs(nowMs - timestampMs) > 3e5) return false;
  const manifest = "id:" + String(orderId).toLowerCase() + ";request-id:" + requestId + ";ts:" + timestamp + ";";
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(manifest));
  const calculated = Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return constantTimeHexEqual(calculated, received);
}
function isTrustedCheckoutUrl(value) {
  try {
    const url = new URL(String(value || ""));
    const host = url.hostname.toLowerCase();
    const trustedHost = host === "mercadopago.com.br" || host.endsWith(".mercadopago.com.br") || host === "mercadopago.com" || host.endsWith(".mercadopago.com");
    return url.protocol === "https:" && trustedHost && !url.username && !url.password && !url.port;
  } catch {
    return false;
  }
}
async function createCheckout(request, env, ctx) {
  if (!env.MP_ACCESS_TOKEN || !env.MP_WEBHOOK_SECRET) return ctx.json({ error: "Checkout autom\xE1tico ainda n\xE3o configurado por completo; o link Mercado Pago atual continua dispon\xEDvel.", code: "MP_NOT_CONFIGURED" }, 503);
  const playerId = await ctx.gameIdentity(request, env);
  if (!playerId) return ctx.json({ error: "Sess\xE3o do jogador inv\xE1lida." }, 401);
  const limited2 = await ctx.rateLimitDecision(env, "mercadopago-checkout-player", playerId, 5, 3600);
  if (limited2) return limited2;
  const body = await ctx.readBody(request, 4096);
  if (body.__bodyError) return ctx.json({ error: "Solicita\xE7\xE3o de checkout inv\xE1lida." }, 400);
  const requestId = Number(body.requestId);
  if (!Number.isSafeInteger(requestId) || requestId < 1) return ctx.json({ error: "Pedido inv\xE1lido." }, 400);
  const order = await env.DB.prepare(
    "SELECT r.id,r.player_id,r.product_kind,r.product_id,r.product_name,r.price_brl,r.currency,r.status,r.payment_method,r.mp_external_reference,r.mp_idempotency_key,r.mp_order_id,r.mp_checkout_url,r.mp_checkout_lock,r.mp_checkout_lock_expires_at,p.player_id AS public_player_id FROM purchase_requests r JOIN players p ON p.id=r.player_id WHERE r.id=? AND p.player_id=?"
  ).bind(requestId, playerId).first();
  if (!order) return ctx.json({ error: "Pedido n\xE3o encontrado para este reino." }, 404);
  if (getLevelPackByName(order.product_name) && !levelPacksEnabledForPlayer(env, playerId)) return ctx.json({ error: "Os pacotes por n\xEDvel ainda n\xE3o est\xE3o liberados para esta conta.", code: "LEVEL_PACKS_DISABLED" }, 503);
  if (getLevelPackByName(order.product_name) && !levelPackPriceApproved(env, getLevelPackByName(order.product_name))) return ctx.json({ error: "Pre\xE7o do pacote ainda n\xE3o aprovado.", code: "LEVEL_PACK_PRICE_PENDING" }, 409);
  if (order.status !== "pending") return ctx.json({ error: "Este pedido n\xE3o est\xE1 mais aguardando pagamento." }, 409);
  if (order.payment_method !== "mercadopago_link") return ctx.json({ error: "Este pedido foi criado para confer\xEAncia manual e n\xE3o pode ser convertido em checkout autom\xE1tico." }, 409);
  if (order.mp_checkout_url && order.mp_order_id) {
    if (!isTrustedCheckoutUrl(order.mp_checkout_url)) return ctx.json({ error: "O checkout salvo n\xE3o pertence a um dom\xEDnio oficial do Mercado Pago." }, 502);
    return ctx.json({ success: true, checkoutUrl: order.mp_checkout_url, orderId: order.mp_order_id, reused: true });
  }
  const now = Math.floor(Date.now() / 1e3);
  const lockToken = crypto.randomUUID();
  const externalReference = order.mp_external_reference || "coi_" + crypto.randomUUID().replace(/-/g, "");
  const idempotencyKey = order.mp_idempotency_key || crypto.randomUUID();
  const claimed = await env.DB.prepare(
    "UPDATE purchase_requests SET mp_external_reference=COALESCE(mp_external_reference,?),mp_idempotency_key=COALESCE(mp_idempotency_key,?),mp_checkout_lock=?,mp_checkout_lock_expires_at=? WHERE id=? AND status='pending' AND mp_checkout_url IS NULL AND (mp_checkout_lock IS NULL OR COALESCE(mp_checkout_lock_expires_at,0)<=?)"
  ).bind(externalReference, idempotencyKey, lockToken, now + 90, requestId, now).run();
  if (!claimed.meta?.changes) {
    const current = await env.DB.prepare("SELECT mp_order_id,mp_checkout_url,mp_checkout_lock_expires_at FROM purchase_requests WHERE id=?").bind(requestId).first();
    if (current?.mp_checkout_url && current?.mp_order_id) {
      if (!isTrustedCheckoutUrl(current.mp_checkout_url)) return ctx.json({ error: "Checkout salvo com destino n\xE3o confi\xE1vel.", code: "MP_UNTRUSTED_URL" }, 409);
      return ctx.json({ success: true, checkoutUrl: current.mp_checkout_url, orderId: current.mp_order_id, reused: true });
    }
    return ctx.json({ error: "O checkout deste pedido j\xE1 est\xE1 sendo preparado. Tente novamente em instantes." }, 409);
  }
  try {
    const priceCents = moneyToCents(order.price_brl);
    if (!priceCents) throw new Error("invalid_price");
    const price = (priceCents / 100).toFixed(2);
    const payload = {
      type: "online",
      processing_mode: "manual",
      capture_mode: "automatic_async",
      total_amount: price,
      external_reference: externalReference,
      description: "Clash of Izzy \xB7 " + String(order.product_name).slice(0, 120),
      items: [{ title: String(order.product_name).slice(0, 120), quantity: 1, unit_price: price, external_code: String(order.product_kind) + "_" + String(order.product_id) }]
    };
    const response = await fetch("https://api.mercadopago.com/v1/orders", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + env.MP_ACCESS_TOKEN,
        "Content-Type": "application/json",
        "Accept": "application/json",
        "X-Idempotency-Key": idempotencyKey
      },
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.id || !result.checkout_url) {
      console.error("mercadopago_order_create_failed", response.status, String(result.message || result.error || "unknown").slice(0, 200));
      await env.DB.prepare("UPDATE purchase_requests SET mp_checkout_lock=NULL,mp_checkout_lock_expires_at=NULL WHERE id=? AND mp_checkout_lock=?").bind(requestId, lockToken).run();
      return ctx.json({ error: "O Mercado Pago n\xE3o conseguiu criar o checkout. O pedido foi preservado para nova tentativa." }, 502);
    }
    const checkout = new URL(String(result.checkout_url));
    if (!isTrustedCheckoutUrl(checkout.href)) throw new Error("invalid_checkout_url");
    const saved = await env.DB.prepare(
      "UPDATE purchase_requests SET mp_order_id=?,mp_checkout_url=?,mp_payment_status=?,mp_checkout_lock=NULL,mp_checkout_lock_expires_at=NULL WHERE id=? AND status='pending' AND mp_checkout_lock=? AND mp_external_reference=?"
    ).bind(String(result.id), checkout.href, String(result.status || "created"), requestId, lockToken, externalReference).run();
    if (!saved.meta?.changes) return ctx.json({ error: "O pedido mudou durante a cria\xE7\xE3o do checkout. Consulte o estado do pedido antes de tentar novamente." }, 409);
    return ctx.json({ success: true, checkoutUrl: checkout.href, orderId: String(result.id) });
  } catch (error) {
    await env.DB.prepare("UPDATE purchase_requests SET mp_checkout_lock=NULL,mp_checkout_lock_expires_at=NULL WHERE id=? AND mp_checkout_lock=?").bind(requestId, lockToken).run().catch(() => {
    });
    console.error("mercadopago_checkout_failed", String(error?.message || error));
    return ctx.json({ error: "N\xE3o foi poss\xEDvel preparar o checkout Mercado Pago." }, 502);
  }
}
async function handleWebhook(request, env, ctx) {
  if (!env.MP_ACCESS_TOKEN || !env.MP_WEBHOOK_SECRET) return ctx.json({ error: "Webhook de pagamento n\xE3o configurado." }, 503);
  const url = new URL(request.url);
  const type = String(url.searchParams.get("type") || "").toLowerCase();
  const orderId = String(url.searchParams.get("data.id") || "").trim();
  if (type !== "order" || !orderId) return ctx.json({ received: true, ignored: true });
  if (!await validateWebhookSignature(request, orderId, env.MP_WEBHOOK_SECRET)) {
    return ctx.json({ error: "Assinatura do webhook inv\xE1lida." }, 401);
  }
  let providerResponse;
  try {
    providerResponse = await fetch("https://api.mercadopago.com/v1/orders/" + encodeURIComponent(orderId), {
      headers: { "Authorization": "Bearer " + env.MP_ACCESS_TOKEN, "Accept": "application/json" }
    });
  } catch (error) {
    console.error("mercadopago_order_fetch_failed", String(error?.message || error));
    return ctx.json({ error: "N\xE3o foi poss\xEDvel consultar a order no Mercado Pago." }, 503);
  }
  const providerOrder = await providerResponse.json().catch(() => ({}));
  if (!providerResponse.ok) {
    console.error("mercadopago_order_fetch_failed", providerResponse.status);
    return ctx.json({ error: "N\xE3o foi poss\xEDvel confirmar a order no Mercado Pago." }, 503);
  }
  const purchase = await env.DB.prepare(
    "SELECT id,player_id,kingdom_id,product_kind,product_id,product_name,price_brl,gems_amount,currency,status,mp_order_id,mp_external_reference FROM purchase_requests WHERE mp_external_reference=? AND mp_order_id=?"
  ).bind(String(providerOrder.external_reference || ""), orderId).first();
  if (!purchase) return await finalizeSupportOrder(env, orderId, providerOrder, ctx);
  const levelPack = getLevelPackByName(purchase.product_name);
  if (levelPack && !levelPackMatchesOrder(levelPack, purchase)) {
    console.error("level_pack_catalog_mismatch", purchase.id, orderId);
    return ctx.json({ error: "Concilia\xE7\xE3o pendente: dados do pacote divergem do pedido original." }, 409);
  }
  const expectedCents = moneyToCents(purchase.price_brl);
  const actualCents = moneyToCents(providerOrder.total_amount);
  const paidCents = moneyToCents(providerOrder.total_paid_amount);
  const currency = String(providerOrder.currency || providerOrder.currency_id || "");
  const payments = Array.isArray(providerOrder.transactions?.payments) ? providerOrder.transactions.payments : [];
  const confirmedPayments = payments.filter(
    (payment) => ["processed", "approved"].includes(String(payment.status || "").toLowerCase()) && moneyToCents(payment.paid_amount ?? payment.amount) > 0
  );
  const paidPaymentsCents = confirmedPayments.reduce((sum, payment) => sum + moneyToCents(payment.paid_amount ?? payment.amount), 0);
  const paid = String(providerOrder.status || "").toLowerCase() === "processed" && currency === "BRL" && expectedCents > 0 && actualCents === expectedCents && paidCents === expectedCents && confirmedPayments.length > 0 && paidPaymentsCents === expectedCents;
  if (!paid) {
    await env.DB.prepare("UPDATE purchase_requests SET mp_payment_status=? WHERE id=? AND status='pending' AND mp_order_id=?").bind(String(providerOrder.status || "unknown").slice(0, 80), purchase.id, orderId).run();
    return ctx.json({ received: true, pending: true });
  }
  const paymentIds = confirmedPayments.map((payment) => String(payment.id || "")).filter(Boolean);
  const common = [
    env.DB.prepare(
      "INSERT OR IGNORE INTO mercadopago_orders(order_id,request_id,external_reference,amount_cents,currency,status,status_detail,payment_ids_json) VALUES(?,?,?,?,?,?,?,?)"
    ).bind(
      orderId,
      purchase.id,
      purchase.mp_external_reference,
      expectedCents,
      "BRL",
      String(providerOrder.status),
      String(providerOrder.status_detail || ""),
      JSON.stringify(paymentIds)
    ),
    env.DB.prepare(
      "UPDATE purchase_requests SET status='approved',reviewed_at=CURRENT_TIMESTAMP,reviewed_by='mercadopago-webhook',mp_payment_status='processed' WHERE id=? AND status='pending' AND mp_order_id=? AND mp_external_reference=? AND changes()=1"
    ).bind(purchase.id, orderId, purchase.mp_external_reference)
  ];
  if (purchase.product_kind === "vip_package") {
    if (levelPack) {
      common.push(...levelPackGrantStatements(env.DB, purchase.id, purchase.product_id, levelPack));
    } else {
      common.push(env.DB.prepare(
        "UPDATE players SET gems=gems+(SELECT gems_amount FROM purchase_requests WHERE id=?) WHERE id=? AND changes()=1"
      ).bind(purchase.id, purchase.player_id));
      if (purchase.product_name === MASTER_PACK_NAME) common.push(...masterGrantStatements(env.DB, purchase.id));
    }
  } else if (purchase.product_kind === "skin") {
    common.push(env.DB.prepare(
      "INSERT OR IGNORE INTO player_skins(player_id,skin_id) SELECT ?,? WHERE changes()=1"
    ).bind(purchase.player_id, purchase.product_id));
  }
  common.push(env.DB.prepare(
    "UPDATE mercadopago_orders SET fulfilled_at=CURRENT_TIMESTAMP WHERE order_id=? AND fulfilled_at IS NULL AND EXISTS(SELECT 1 FROM purchase_requests WHERE id=? AND status='approved')" + (levelPack ? " AND EXISTS(SELECT 1 FROM level_pack_claims WHERE request_id=?)" : "")
  ).bind(...levelPack ? [orderId, purchase.id, purchase.id] : [orderId, purchase.id]));
  try {
    const results = await env.DB.batch(common);
    if (levelPack && purchase.status === "pending" && !results[2]?.meta?.changes) {
      console.error("level_pack_duplicate_payment_requires_reconciliation", orderId, purchase.id);
      return ctx.json({ received: true, processed: true, manualReview: true });
    }
  } catch (error) {
    console.error("mercadopago_fulfillment_failed", orderId, String(error?.message || error));
    return ctx.json({ error: "A confirma\xE7\xE3o foi recebida, mas a libera\xE7\xE3o precisa ser reprocessada." }, 503);
  }
  return ctx.json({ received: true, processed: true });
}
async function handleMercadoPagoRoute(request, env, ctx) {
  const url = new URL(request.url);
  if (url.pathname === "/api/store/checkout" && request.method === "POST") return await createCheckout(request, env, ctx);
  if (url.pathname === "/api/webhook/mp" && request.method === "POST") return await handleWebhook(request, env, ctx);
  return null;
}

// pix-reconciliation.js
function normalizePixEndToEndId(value) {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!/^[Ee][0-9]{8}[A-Za-z0-9]{23}$/.test(raw)) return null;
  const id = raw.toUpperCase();
  return /^E[0-9]{8}[A-Z0-9]{23}$/.test(id) ? id : null;
}
function preparePixApproval(db, requestId, productKind, rawEndToEndId, receivedCents) {
  const reference = normalizePixEndToEndId(rawEndToEndId);
  if (!db || !Number.isSafeInteger(requestId) || requestId < 1 || !["vip_package", "skin"].includes(productKind) || !reference || !Number.isSafeInteger(receivedCents) || receivedCents < 1) {
    throw new Error("Conferencia Pix invalida.");
  }
  return db.prepare(
    "UPDATE purchase_requests SET status='approved',payment_reference=?,reviewed_at=CURRENT_TIMESTAMP,reviewed_by='admin' WHERE id=? AND status='pending' AND product_kind=? AND payment_method='pix' AND currency='BRL' AND price_brl>0 AND ROUND(price_brl*100)=? AND NOT EXISTS (SELECT 1 FROM purchase_requests previous WHERE previous.payment_method='pix' AND previous.status='approved' AND previous.payment_reference IS NOT NULL AND UPPER(previous.payment_reference)=?)"
  ).bind(reference, requestId, productKind, receivedCents, reference);
}

// skin-sets.js
var SKIN_SET_CATALOG = Object.freeze([
  {
    id: "egyptian_solar_court",
    name: "Corte Solar do Egito",
    theme: "Egito",
    subtitle: "Cinco rel\xEDquias dos deuses do Nilo",
    description: "O poder solar de R\xE1, a prote\xE7\xE3o do Duat e a f\xFAria de Sekhmet.",
    icon: "\u2600\uFE0F",
    items: [
      { id: "eg_ra_crown", name: "Diadema do Meio-Dia", slot: "head", slotLabel: "Coroa", icon: "\u2600\uFE0F", price: 1400, rarity: "lend\xE1ria", visual: "Ouro solar, l\xE1pis-laz\xFAli e disco radiante" },
      { id: "eg_anubis_armor", name: "\xC9gide do Guardi\xE3o do Duat", slot: "body", slotLabel: "Armadura", icon: "\u{130E2}", price: 1600, rarity: "lend\xE1ria", visual: "Obsidiana negra, ouro antigo e inscri\xE7\xF5es funer\xE1rias" },
      { id: "eg_horus_blade", name: "Lan\xE7a do Olho Celeste", slot: "weapon", slotLabel: "Arma", icon: "\u{13143}", price: 1500, rarity: "lend\xE1ria", visual: "A\xE7o dourado, penas de falc\xE3o e n\xFAcleo azul" },
      { id: "eg_isis_ankh", name: "Ankh das Asas Eternas", slot: "relic", slotLabel: "Rel\xEDquia", icon: "\u2625", price: 1300, rarity: "lend\xE1ria", visual: "Ankh de ouro, asas azul-turquesa e gema azul" },
      { id: "eg_sekhmet_aura", name: "Aura da Leoa Carmesim", slot: "aura", slotLabel: "Aura", icon: "\u2668\uFE0F", price: 1800, rarity: "m\xEDtica", visual: "Chamas rubras, poeira dourada e halo solar" }
    ],
    thresholds: [
      { pieces: 2, label: "Juramento do Nilo", bonuses: { defensePercent: 0.5 } },
      { pieces: 3, label: "B\xEAn\xE7\xE3o das Duas Terras", bonuses: { attackPercent: 0.75, defensePercent: 0.5 } },
      { pieces: 5, label: "Ascens\xE3o do Pante\xE3o Solar", bonuses: { attackPercent: 1.5, defensePercent: 1, healthPercent: 1, criticalChancePercent: 0.5 } }
    ]
  },
  {
    id: "sumerian_first_light",
    name: "Aurora dos Anunnaki",
    theme: "Sum\xE9ria",
    subtitle: "O primeiro fogo das cidades antigas",
    description: "Runas de argila, ouro martelado e a for\xE7a dos rios primordiais.",
    icon: "\u{1202D}",
    items: [
      { id: "su_enlil_crown", name: "Coroa dos Ventos de Enlil", slot: "head", slotLabel: "Coroa", icon: "\u{1F32C}\uFE0F", price: 1200, rarity: "lend\xE1ria", visual: "Ouro envelhecido, zigurate e espirais de vento" },
      { id: "su_inanna_armor", name: "Manto Estelar de Inanna", slot: "body", slotLabel: "Armadura", icon: "\u2B50", price: 1500, rarity: "lend\xE1ria", visual: "Bronze rosado, estrelas lapidadas e tecido p\xFArpura" },
      { id: "su_enki_scepter", name: "Cetro das \xC1guas de Enki", slot: "weapon", slotLabel: "Arma", icon: "\u{1F30A}", price: 1400, rarity: "lend\xE1ria", visual: "Cobre azul, ondas gravadas e pedra turquesa" },
      { id: "su_utu_disc", name: "Disco Solar de Utu", slot: "relic", slotLabel: "Rel\xEDquia", icon: "\u{1F31E}", price: 1300, rarity: "lend\xE1ria", visual: "Disco de bronze dourado com raios geom\xE9tricos" },
      { id: "su_ninhursag_aura", name: "Aura da Montanha-M\xE3e", slot: "aura", slotLabel: "Aura", icon: "\u{1F3D4}\uFE0F", price: 1700, rarity: "m\xEDtica", visual: "P\xF3 de ouro, terra f\xE9rtil e brilho verde-\xE2mbar" }
    ],
    thresholds: [
      { pieces: 2, label: "Pacto de Uruk", bonuses: { healthPercent: 0.5 } },
      { pieces: 3, label: "Sabedoria das T\xE1buas", bonuses: { attackPercent: 0.5, defensePercent: 0.5 } },
      { pieces: 5, label: "Despertar dos Anunnaki", bonuses: { attackPercent: 1, defensePercent: 0.5, healthPercent: 1.5 } }
    ]
  },
  {
    id: "mesopotamian_ishtar_gate",
    name: "Port\xF5es de Ishtar",
    theme: "Mesopot\xE2mia",
    subtitle: "O esplendor de Babil\xF4nia",
    description: "Azul profundo, le\xF5es de guarda, drag\xF5es mu\u0161\u1E2Bu\u0161\u0161u e bronze real.",
    icon: "\u{1F981}",
    items: [
      { id: "me_marduk_crown", name: "Coroa do Drag\xE3o de Marduk", slot: "head", slotLabel: "Coroa", icon: "\u{1F409}", price: 1450, rarity: "lend\xE1ria", visual: "L\xE1pis-laz\xFAli, ouro e escamas do mu\u0161\u1E2Bu\u0161\u0161u" },
      { id: "me_ishtar_armor", name: "Coura\xE7a da Estrela de Ishtar", slot: "body", slotLabel: "Armadura", icon: "\u2734\uFE0F", price: 1550, rarity: "lend\xE1ria", visual: "Azul vitrificado, cobre e estrela de oito pontas" },
      { id: "me_gilgamesh_axe", name: "Machado do Rei Gilgamesh", slot: "weapon", slotLabel: "Arma", icon: "\u{1FA93}", price: 1500, rarity: "lend\xE1ria", visual: "Bronze real, marfim e grava\xE7\xF5es de cedro" },
      { id: "me_tiamat_scale", name: "Escama Abissal de Tiamat", slot: "relic", slotLabel: "Rel\xEDquia", icon: "\u{1F432}", price: 1350, rarity: "lend\xE1ria", visual: "Cristal azul-escuro, p\xE9rolas e espiral oce\xE2nica" },
      { id: "me_nergal_aura", name: "Aura do Le\xE3o de Nergal", slot: "aura", slotLabel: "Aura", icon: "\u{1F525}", price: 1750, rarity: "m\xEDtica", visual: "Brasas de bronze, poeira azul e sombras de le\xF5es" }
    ],
    thresholds: [
      { pieces: 2, label: "Guardi\xF5es da Porta Azul", bonuses: { defensePercent: 0.5 } },
      { pieces: 3, label: "Realeza da Babil\xF4nia", bonuses: { attackPercent: 0.5, defensePercent: 0.75 } },
      { pieces: 5, label: "Imp\xE9rio das Duas Margens", bonuses: { attackPercent: 1, defensePercent: 1.5, healthPercent: 1 } }
    ]
  },
  {
    id: "poseidon_abyssal_tide",
    name: "Mar\xE9 Abissal de Poseidon",
    theme: "Gr\xE9cia \xB7 Oceano",
    subtitle: "O dom\xEDnio dos sete mares",
    description: "Tridente ancestral, coral de cristal e uma aura de tempestade marinha.",
    icon: "\u{1F531}",
    items: [
      { id: "po_poseidon_crown", name: "Diadema das Mar\xE9s", slot: "head", slotLabel: "Coroa", icon: "\u{1F531}", price: 1450, rarity: "lend\xE1ria", visual: "Prata marinha, conchas e safira" },
      { id: "po_amphitrite_armor", name: "Armadura de Anfitrite", slot: "body", slotLabel: "Armadura", icon: "\u{1F41A}", price: 1550, rarity: "lend\xE1ria", visual: "Escamas peroladas, coral e bronze mar\xEDtimo" },
      { id: "po_trident", name: "Tridente da Fenda Oce\xE2nica", slot: "weapon", slotLabel: "Arma", icon: "\u{1F531}", price: 1650, rarity: "lend\xE1ria", visual: "Metal azul-prateado e tr\xEAs cristais de \xE1gua" },
      { id: "po_tethys_pearl", name: "P\xE9rola de T\xE9tis", slot: "relic", slotLabel: "Rel\xEDquia", icon: "\u{1FAE7}", price: 1300, rarity: "lend\xE1ria", visual: "P\xE9rola luminosa envolta em correntes de \xE1gua" },
      { id: "po_abyss_aura", name: "Aura do Abismo Atl\xE2ntico", slot: "aura", slotLabel: "Aura", icon: "\u{1F30A}", price: 1850, rarity: "m\xEDtica", visual: "Arcos de ondas, espuma luminosa e rel\xE2mpagos azuis" }
    ],
    thresholds: [
      { pieces: 2, label: "Chamado das Correntes", bonuses: { healthPercent: 0.5, defensePercent: 0.25 } },
      { pieces: 3, label: "Prote\xE7\xE3o de Anfitrite", bonuses: { defensePercent: 1, healthPercent: 0.5 } },
      { pieces: 5, label: "Soberania dos Sete Mares", bonuses: { attackPercent: 1, defensePercent: 0.5, healthPercent: 1, criticalChancePercent: 0.25 } }
    ]
  }
]);
var PANTHEON_SKIN_ITEMS = Object.freeze(
  Object.fromEntries(SKIN_SET_CATALOG.flatMap((set) => set.items.map((item) => [
    item.id,
    Object.freeze({ ...item, theme: set.theme, setId: set.id, setName: set.name, kind: "set" })
  ])))
);
var BONUS_CAPS = Object.freeze({
  attackPercent: 2.5,
  defensePercent: 2.5,
  healthPercent: 2,
  criticalChancePercent: 0.75
});
function getSkinSetBonuses(equippedRows = []) {
  const equippedIds = new Set(
    (Array.isArray(equippedRows) ? equippedRows : []).filter((row) => {
      const id = row?.item_id;
      return typeof id === "string" && Object.hasOwn(PANTHEON_SKIN_ITEMS, id) && row.equipped_slot === PANTHEON_SKIN_ITEMS[id].slot;
    }).map((row) => row.item_id)
  );
  const totals = { attackPercent: 0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0 };
  const activeSets = [];
  for (const set of SKIN_SET_CATALOG) {
    const pieces = set.items.filter((item) => equippedIds.has(item.id)).length;
    const unlocked = set.thresholds.filter((entry) => pieces >= entry.pieces);
    if (!unlocked.length) continue;
    const setBonuses = { attackPercent: 0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0 };
    for (const threshold of unlocked) {
      for (const key of Object.keys(setBonuses)) {
        setBonuses[key] += Number(threshold.bonuses[key] || 0);
      }
    }
    for (const key of Object.keys(totals)) totals[key] += setBonuses[key];
    const latest = unlocked[unlocked.length - 1];
    activeSets.push({
      id: set.id,
      name: set.name,
      pieces,
      requiredPieces: latest.pieces,
      bonusName: unlocked.map((entry) => entry.label).join(" + "),
      thresholds: unlocked.map((entry) => ({ ...entry, bonuses: { ...entry.bonuses } })),
      bonuses: setBonuses
    });
  }
  for (const key of Object.keys(totals)) totals[key] = Math.min(BONUS_CAPS[key], Number(totals[key].toFixed(2)));
  return { ...totals, activeSets, caps: { ...BONUS_CAPS } };
}
function buildSkinSetGallery(ownedRows = []) {
  const ownedById = new Map(
    (Array.isArray(ownedRows) ? ownedRows : []).map((row) => [String(row.item_id), row])
  );
  const sets = SKIN_SET_CATALOG.map((set) => {
    const items = set.items.map((item) => {
      const row = ownedById.get(item.id);
      return {
        ...item,
        owned: Boolean(row),
        equipped: Boolean(row && row.equipped_slot === item.slot),
        equippedSlot: row?.equipped_slot || null
      };
    });
    const equippedCount = items.filter((item) => item.equipped).length;
    const nextThreshold = set.thresholds.find((entry) => equippedCount < entry.pieces) || null;
    const activeThresholds = set.thresholds.filter((entry) => equippedCount >= entry.pieces);
    const activeThreshold = activeThresholds[activeThresholds.length - 1] || null;
    const activeBonuses = { attackPercent: 0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0 };
    for (const threshold of activeThresholds) {
      for (const key of Object.keys(activeBonuses)) activeBonuses[key] += Number(threshold.bonuses[key] || 0);
    }
    return {
      id: set.id,
      name: set.name,
      theme: set.theme,
      subtitle: set.subtitle,
      description: set.description,
      icon: set.icon,
      items,
      equippedCount,
      totalPieces: set.items.length,
      nextThreshold: nextThreshold ? { ...nextThreshold, bonuses: { ...nextThreshold.bonuses } } : null,
      activeThreshold: activeThreshold ? { ...activeThreshold, bonuses: { ...activeThreshold.bonuses } } : null,
      activeThresholds: activeThresholds.map((entry) => ({ ...entry, bonuses: { ...entry.bonuses } })),
      activeBonuses
    };
  });
  return { sets, bonuses: getSkinSetBonuses(ownedRows) };
}

// daily-package-offers.js
var DAILY_PACKAGES = Object.freeze([
  Object.freeze({ name: "Pacote Inicial de Clash of Izzy", priceBRL: 3.99, gems: 35 }),
  Object.freeze({ name: "Pacote Di\xE1rio de Clash of Izzy", priceBRL: 9.99, gems: 100 }),
  Object.freeze({ name: "Pacote Premium Di\xE1rio de Clash of Izzy", priceBRL: 49.99, gems: 600 })
]);
var names = new Set(DAILY_PACKAGES.map((item) => item.name));
var DAILY_PACKAGE_COOLDOWN_HOURS = 24;
function isDailyPackage(name) {
  return typeof name === "string" && names.has(name);
}

// castle-vip.js
var CASTLE_MAX_LEVEL = 30;
var CASTLE_VIP_MAX_LEVEL = 7;
var CASTLE_VIP_GEM_COSTS = Object.freeze([1e3, 2500, 5e3, 1e4, 2e4, 4e4, 8e4]);
function castleVipLevel(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.min(CASTLE_VIP_MAX_LEVEL, Math.trunc(number))) : 0;
}
function getCastleVipBonuses(level3 = 0) {
  const tier = castleVipLevel(level3);
  return Object.freeze({ productionPercent: tier * 10, attackPercent: Number((tier * 0.5).toFixed(2)), defensePercent: tier });
}
function getCastleVipState(kingdom = {}) {
  const level3 = castleVipLevel(kingdom.prestige);
  const castleLevel = Math.max(1, Math.min(CASTLE_MAX_LEVEL, Number(kingdom.castle_level) || 1));
  const eligible = castleLevel >= CASTLE_MAX_LEVEL && level3 < CASTLE_VIP_MAX_LEVEL;
  const next = level3 < CASTLE_VIP_MAX_LEVEL ? Object.freeze({
    level: level3 + 1,
    gemCost: CASTLE_VIP_GEM_COSTS[level3],
    bonuses: getCastleVipBonuses(level3 + 1)
  }) : null;
  return {
    castleLevel,
    level: level3,
    maxLevel: CASTLE_VIP_MAX_LEVEL,
    eligible,
    completed: level3 === CASTLE_VIP_MAX_LEVEL,
    bonuses: getCastleVipBonuses(level3),
    next,
    note: castleLevel < CASTLE_MAX_LEVEL ? "Alcance o castelo n\xEDvel 30 para avan\xE7ar no Prestige do Castelo." : level3 === CASTLE_VIP_MAX_LEVEL ? "Prestige P7 \xE9 a evolu\xE7\xE3o m\xE1xima do castelo." : "Ascens\xE3o permanente: o castelo permanece n\xEDvel 30."
  };
}

// daily-rewards.js
var DAILY_REWARDS = Object.freeze([
  { day: 1, gems: 50, wood: 0, stone: 0, iron: 0, heroFragments: 0 },
  { day: 2, gems: 0, wood: 500, stone: 0, iron: 0, heroFragments: 0 },
  { day: 3, gems: 100, wood: 0, stone: 0, iron: 0, heroFragments: 0 },
  { day: 4, gems: 0, wood: 0, stone: 500, iron: 0, heroFragments: 0 },
  { day: 5, gems: 150, wood: 0, stone: 0, iron: 0, heroFragments: 0 },
  { day: 6, gems: 0, wood: 0, stone: 0, iron: 300, heroFragments: 0 },
  { day: 7, gems: 500, wood: 0, stone: 0, iron: 0, heroFragments: 1 }
]);
function nextRewardDay(lastDate, lastDay, todayUtc) {
  if (typeof lastDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(lastDate)) return 1;
  if (!Number.isInteger(lastDay) || lastDay < 1 || lastDay > 7) return 1;
  const date = /* @__PURE__ */ new Date(todayUtc + "T00:00:00.000Z");
  if (!Number.isFinite(date.getTime())) return 1;
  date.setUTCDate(date.getUTCDate() - 1);
  return lastDate === date.toISOString().slice(0, 10) ? lastDay % 7 + 1 : 1;
}
var getLatestSql = "SELECT claim_date,cycle_day FROM daily_reward_claims WHERE player_id=(SELECT id FROM players WHERE player_id=?) ORDER BY claim_date DESC LIMIT 1";
async function state(db, playerId) {
  const [today, last] = await db.batch([
    db.prepare("SELECT date('now') AS today FROM players p JOIN kingdoms k ON k.player_id=p.id WHERE p.player_id=?").bind(playerId),
    db.prepare(getLatestSql).bind(playerId)
  ]);
  const date = String(today.results?.[0]?.today || "");
  if (!date) return null;
  const previous = last.results?.[0] || null;
  const claimed = previous?.claim_date === date;
  const day = claimed ? Number(previous.cycle_day) : nextRewardDay(previous?.claim_date, Number(previous?.cycle_day), date);
  return { date, claimed, day, reward: DAILY_REWARDS[day - 1], rewards: DAILY_REWARDS };
}
async function handleDailyReward(request, env, playerId, json6) {
  if (request.method === "GET") {
    const current2 = await state(env.DB, playerId);
    return current2 ? json6(current2) : json6({ error: "Reino n\xE3o encontrado." }, 404);
  }
  if (request.method !== "POST") return json6({ error: "M\xE9todo n\xE3o permitido." }, 405);
  const before = await state(env.DB, playerId);
  if (!before) return json6({ error: "Reino n\xE3o encontrado." }, 404);
  const claimDate = before.date;
  const statements = [
    env.DB.prepare(`INSERT OR IGNORE INTO daily_reward_claims(player_id,claim_date,cycle_day)
      SELECT p.id,?,CASE WHEN prev.claim_date=date(?,'-1 day') THEN (prev.cycle_day%7)+1 ELSE 1 END
      FROM players p JOIN kingdoms k ON k.player_id=p.id
      LEFT JOIN daily_reward_claims prev ON prev.player_id=p.id
      AND prev.claim_date=(SELECT MAX(claim_date) FROM daily_reward_claims WHERE player_id=p.id)
      WHERE p.player_id=? AND date('now')=?`).bind(claimDate, claimDate, playerId, claimDate),
    env.DB.prepare(`UPDATE players SET gems=gems+CASE
      (SELECT cycle_day FROM daily_reward_claims WHERE player_id=players.id AND claim_date=?)
      WHEN 1 THEN 50 WHEN 3 THEN 100 WHEN 5 THEN 150 WHEN 7 THEN 500 ELSE 0 END
      WHERE player_id=? AND changes()=1`).bind(claimDate, playerId),
    env.DB.prepare(`UPDATE kingdoms SET
      wood=wood+CASE WHEN (SELECT cycle_day FROM daily_reward_claims WHERE player_id=kingdoms.player_id AND claim_date=?)=2 THEN 500 ELSE 0 END,
      stone=stone+CASE WHEN (SELECT cycle_day FROM daily_reward_claims WHERE player_id=kingdoms.player_id AND claim_date=?)=4 THEN 500 ELSE 0 END,
      iron=iron+CASE WHEN (SELECT cycle_day FROM daily_reward_claims WHERE player_id=kingdoms.player_id AND claim_date=?)=6 THEN 300 ELSE 0 END,
      updated_at=CURRENT_TIMESTAMP
      WHERE player_id=(SELECT id FROM players WHERE player_id=?) AND changes()=1`).bind(claimDate, claimDate, claimDate, playerId),
    env.DB.prepare(`INSERT INTO inventory_items(kingdom_id,item_key,quantity)
      SELECT k.id,'hero_fragment_common',1 FROM kingdoms k JOIN players p ON p.id=k.player_id
      JOIN daily_reward_claims d ON d.player_id=p.id AND d.claim_date=?
      WHERE p.player_id=? AND d.cycle_day=7 AND changes()=1
      ON CONFLICT(kingdom_id,item_key) DO UPDATE SET quantity=quantity+1`).bind(claimDate, playerId)
  ];
  const results = await env.DB.batch(statements);
  if (results[0]?.meta?.changes !== 1 || results[1]?.meta?.changes !== 1 || results[2]?.meta?.changes !== 1) {
    const current2 = await state(env.DB, playerId);
    if (!current2) return json6({ error: "Reino n\xE3o encontrado." }, 404);
    return json6({ error: "Recompensa de hoje j\xE1 resgatada ou reino indispon\xEDvel.", ...current2 }, 409);
  }
  const current = await state(env.DB, playerId);
  return json6({ success: true, ...current, claimedDate: claimDate, message: "Recompensa di\xE1ria adicionada ao seu reino." }, 201);
}

// daily-event-calendar.js
var rows = [
  ["ascensao_militar", "Ascens\xE3o Militar", "training_completed", 3],
  ["cacada_imperial", "Ca\xE7ada Imperial", "monster_defeated", 5],
  ["expedicao_real", "Expedi\xE7\xE3o Real", "expedition_completed", 3],
  ["era_tecnologia", "Era da Tecnologia", "research_completed", 3],
  ["legiao_herois", "Legi\xE3o dos Her\xF3is", "hero_or_equipment_progress", 5],
  ["gloria_alianca", "Gl\xF3ria da Alian\xE7a", "alliance_contribution", 5],
  ["supremacia_eldoria", "Supremacia de Clash of Izzy", "pve_boss_defeated", 5]
];
var DAILY_EVENTS = Object.freeze(rows.map(([key, name, objective, attackBonusPercent], index) => Object.freeze({ key, name, objective, attackBonusPercent, weekday: index + 1 })));
var dailyEventsPreviewEnabled = (env) => env?.ENVIRONMENT === "beta" && env?.DAILY_EVENTS_PREVIEW_ENABLED === "true";
var DAY2 = 864e5;
function dailyEventAt(now = /* @__PURE__ */ new Date()) {
  const date = new Date(now);
  if (!Number.isFinite(date.getTime())) throw new TypeError("Data de evento inv\xE1lida.");
  date.setUTCHours(0, 0, 0, 0);
  const start = date.toISOString(), end = new Date(date.getTime() + DAY2).toISOString();
  const event = DAILY_EVENTS[(date.getUTCDay() + 6) % 7];
  return { ...event, instanceKey: event.key + ":" + start.slice(0, 10), startsAt: start, endsAt: end, timezone: "UTC" };
}
function dailyEventCalendar(now = /* @__PURE__ */ new Date()) {
  const current = dailyEventAt(now);
  return {
    current,
    upcoming: Array.from({ length: 6 }, (_, i) => dailyEventAt(Date.parse(current.startsAt) + (i + 1) * DAY2)),
    rewardsEnabled: true,
    combatBonusesEnabled: true
  };
}
var objectivesByQueue = Object.freeze({ training_completed: "training", research_completed: "research" });
async function dailyEventPreview(env, playerId, now = /* @__PURE__ */ new Date()) {
  if (!dailyEventsPreviewEnabled(env)) return null;
  const calendar = dailyEventCalendar(now);
  const nowIso = new Date(now).toISOString();
  const queueType = objectivesByQueue[calendar.current.objective];
  const expedition = calendar.current.objective === "expedition_completed";
  const monster = calendar.current.objective === "monster_defeated";
  const boss = calendar.current.objective === "pve_boss_defeated";
  const hero = calendar.current.objective === "hero_or_equipment_progress";
  const alliance = calendar.current.objective === "alliance_contribution";
  if (!queueType && !expedition && !monster && !boss && !hero && !alliance) return calendar;
  const asSqliteUtc = (value) => new Date(value).toISOString().slice(0, 19).replace("T", " ");
  const journalWindow = () => [asSqliteUtc(calendar.current.startsAt), asSqliteUtc(calendar.current.endsAt), asSqliteUtc(now)];
  try {
    const row = expedition ? await env.DB.prepare(`SELECT 1 AS completed FROM players p
      JOIN kingdoms k ON k.player_id=p.id
      JOIN resource_expeditions e ON e.kingdom_id=k.id
      WHERE p.player_id=? AND e.phase='completed' AND e.cargo_amount>0
        AND e.cargo_resource IS NOT NULL AND e.phase_started_at>=? AND e.phase_started_at<? AND e.phase_started_at<=?
      LIMIT 1`).bind(playerId, Date.parse(calendar.current.startsAt) / 1e3, Date.parse(calendar.current.endsAt) / 1e3, Math.floor(Date.parse(nowIso) / 1e3)).first() : monster ? await env.DB.prepare(`SELECT 1 AS completed FROM players p
      JOIN kingdoms k ON k.player_id=p.id
      JOIN marches m ON m.kingdom_id=k.id
      JOIN monster_hunt_marches h ON h.march_id=m.id
      WHERE p.player_id=? AND m.status='completed' AND m.resolution_token IS NOT NULL
        AND h.outcome='victory' AND h.damage_dealt>0
        AND m.resolved_at>=? AND m.resolved_at<? AND m.resolved_at<=?
      LIMIT 1`).bind(playerId, calendar.current.startsAt, calendar.current.endsAt, nowIso).first() : (
      // The Sunday card counts contributors to this weekend's boss, even
      // if it was defeated before the Sunday server rollover.
      boss ? await env.DB.prepare(`SELECT 1 AS completed FROM players p
      JOIN kingdoms k ON k.player_id=p.id
      JOIN world_event_participants ep ON ep.kingdom_id=k.id
      JOIN world_events e ON e.id=ep.event_id
      WHERE p.player_id=? AND e.event_key='angel_of_death'
        AND e.starts_at<? AND e.ends_at>? AND e.boss_hp_remaining=0
        AND e.boss_defeated_at>=e.starts_at AND e.boss_defeated_at<e.ends_at
        AND e.boss_defeated_at<? AND e.boss_defeated_at<=?
        AND ep.attacks>0 AND ep.damage>0
      LIMIT 1`).bind(playerId, calendar.current.endsAt, calendar.current.startsAt, calendar.current.endsAt, new Date(now).toISOString()).first() : (
        // These journals are inserted after the successful mutation in the
        // existing gameplay batch. Inventory snapshots and membership are not proof.
        hero ? await env.DB.prepare(`SELECT 1 AS completed FROM players p
      JOIN kingdoms k ON k.player_id=p.id
      JOIN kingdom_events ke ON ke.kingdom_id=k.id
      WHERE p.player_id=? AND ke.event_type IN ('hero_trained','hero_star_evolved','hero_exp_book_used','equipment_upgraded','equipment_enhanced')
        AND ke.created_at>=? AND ke.created_at<? AND ke.created_at<=?
      LIMIT 1`).bind(playerId, ...journalWindow()).first() : alliance ? await env.DB.prepare(`SELECT 1 AS completed FROM players p
      JOIN kingdoms k ON k.player_id=p.id
      JOIN resource_ledger l ON l.kingdom_id=k.id
      WHERE p.player_id=? AND l.reason='doa\xE7\xE3o para alian\xE7a' AND l.amount<=-100
        AND l.created_at>=? AND l.created_at<? AND l.created_at<=?
      LIMIT 1`).bind(playerId, ...journalWindow()).first() : await env.DB.prepare(`SELECT 1 AS completed FROM players p
      JOIN kingdoms k ON k.player_id=p.id
      JOIN kingdom_queues q ON q.kingdom_id=k.id
      WHERE p.player_id=? AND q.queue_type=? AND q.status='completed'
        AND q.completion_token IS NOT NULL AND q.completed_at>=? AND q.completed_at<? AND q.completed_at<=?
      LIMIT 1`).bind(playerId, queueType, calendar.current.startsAt, calendar.current.endsAt, nowIso).first()
      )
    );
    return { ...calendar, progress: { instanceKey: calendar.current.instanceKey, status: row ? "completed" : "pending" } };
  } catch {
    return { ...calendar, progress: { instanceKey: calendar.current.instanceKey, status: "unavailable" } };
  }
}

// onboarding-bonus.js
var eligibilitySql = `SELECT p.id,
 EXISTS(SELECT 1 FROM player_nicknames n WHERE n.player_id=p.id) AS name_done,
 EXISTS(SELECT 1 FROM kingdom_queues q WHERE q.kingdom_id=k.id AND q.queue_type='construction' AND q.target_key='farm') AS farm_done,
 EXISTS(SELECT 1 FROM kingdom_queues q WHERE q.kingdom_id=k.id AND q.queue_type='training') AS training_done,
 EXISTS(SELECT 1 FROM onboarding_bonus_claims c WHERE c.player_id=p.id) AS claimed
 FROM players p JOIN kingdoms k ON k.player_id=p.id WHERE p.player_id=?`;
async function handleOnboarding(request, env, playerId, json6) {
  if (!["GET", "POST"].includes(request.method)) return json6({ error: "M\xE9todo n\xE3o permitido." }, 405);
  const progress = await env.DB.prepare(eligibilitySql).bind(playerId).first();
  if (!progress) return json6({ error: "Reino n\xE3o encontrado." }, 404);
  const name = Boolean(progress.name_done), farm = Boolean(progress.farm_done), training = Boolean(progress.training_done);
  const eligible = name && farm && training, claimed = Boolean(progress.claimed);
  if (request.method === "GET") return json6({ name, farm, training, eligible, claimed, rewardGems: 500 });
  if (claimed) return json6({ error: "B\xF4nus de tutorial j\xE1 resgatado.", name, farm, training, eligible, claimed }, 409);
  if (!eligible) return json6({ error: "Conclua as tr\xEAs a\xE7\xF5es do tutorial antes de resgatar.", name, farm, training, eligible, claimed }, 409);
  const result = await env.DB.batch([
    env.DB.prepare(`INSERT OR IGNORE INTO onboarding_bonus_claims(player_id)
      SELECT p.id FROM players p JOIN kingdoms k ON k.player_id=p.id
      WHERE p.player_id=?
        AND EXISTS(SELECT 1 FROM player_nicknames WHERE player_id=p.id)
        AND EXISTS(SELECT 1 FROM kingdom_queues WHERE kingdom_id=k.id AND queue_type='construction' AND target_key='farm')
        AND EXISTS(SELECT 1 FROM kingdom_queues WHERE kingdom_id=k.id AND queue_type='training')`).bind(playerId),
    env.DB.prepare("UPDATE players SET gems=gems+500 WHERE player_id=? AND changes()=1").bind(playerId)
  ]);
  if (result[0]?.meta?.changes !== 1 || result[1]?.meta?.changes !== 1)
    return json6({ error: "B\xF4nus j\xE1 resgatado ou indispon\xEDvel." }, 409);
  return json6({ success: true, claimed: true, rewardGems: 500, message: "Tutorial conclu\xEDdo. 500 gemas creditadas no servidor." }, 201);
}

// scripts/beta-progression-preview.js
function betaProgressionPreview(env) {
  if (env?.ENVIRONMENT !== "beta") return null;
  return { previewOnly: true, purchaseEnabled: false, packages: [
    ...LEVEL_PACKS.map((pack) => ({ name: pack.name, price_brl: pack.priceCents / 100, gems: pack.gems, levelPack: publicLevelPack(pack, env) })),
    { name: MASTER_PACK_NAME, price_brl: MASTER_PACK_PRICE_BRL, gems: MASTER_PACK_GEMS, bonus: MASTER_PACK_BONUSES, oneTime: true }
  ] };
}

// beta-access.js
var COOKIE_NAME = "__Host-izzy_beta";
var ACCESS_TTL_SECONDS = 7 * 24 * 60 * 60;
var ATTEMPT_WINDOW_SECONDS = 10 * 60;
var MAX_REDEEM_ATTEMPTS = 6;
var CODE_PATTERN = /^IZZY-[A-Z2-7]{20}$/;
function responseJson(value, status = 200, headers = {}) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers }
  });
}
async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
function newSessionToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");
}
function normalizeInviteCode(raw) {
  const code = typeof raw === "string" ? raw.trim().toUpperCase() : "";
  return CODE_PATTERN.test(code) ? code : null;
}
function betaPaymentDisabled(path, method, env) {
  if (env?.ENVIRONMENT !== "beta") return false;
  if (path === "/api/support/checkout" || path === "/api/admin/purchase-requests/review") return true;
  if (path.startsWith("/api/webhook/")) return true;
  if (path.startsWith("/api/store/") && method !== "GET") return true;
  return false;
}
function cookieToken(request) {
  const cookies = (request.headers.get("Cookie") || "").split(";");
  const value = cookies.map((part) => part.trim()).find((part) => part.startsWith(COOKIE_NAME + "="));
  const token = value?.slice(COOKIE_NAME.length + 1) || "";
  return /^[a-f0-9]{64}$/.test(token) ? token : null;
}
async function hasValidAccess(request, env) {
  const token = cookieToken(request);
  if (!token) return false;
  const row = await env.DB.prepare(
    "SELECT 1 AS permitted FROM beta_access_sessions s JOIN beta_invites i ON i.id=s.invite_id WHERE s.session_hash=? AND s.revoked_at IS NULL AND s.expires_at>unixepoch() AND i.disabled=0"
  ).bind(await sha256(token)).first();
  return Boolean(row);
}
async function redeemInvite(request, env, url) {
  if (request.method !== "POST") return responseJson({ error: "Metodo nao permitido." }, 405);
  const origin = request.headers.get("Origin");
  if (origin && origin !== url.origin) return responseJson({ error: "Origem nao permitida." }, 403);
  if (!(request.headers.get("Content-Type") || "").toLowerCase().startsWith("application/json")) {
    return responseJson({ error: "Envie JSON." }, 415);
  }
  if (Number(request.headers.get("Content-Length") || 0) > 1024) {
    return responseJson({ error: "Solicitacao muito grande." }, 413);
  }
  let source = "";
  const reader = request.body?.getReader();
  if (reader) {
    const decoder = new TextDecoder();
    let byteCount = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      byteCount += value.byteLength;
      if (byteCount > 1024) {
        await reader.cancel();
        return responseJson({ error: "Solicitacao muito grande." }, 413);
      }
      source += decoder.decode(value, { stream: true });
    }
    source += decoder.decode();
  }
  let input;
  try {
    input = JSON.parse(source);
  } catch {
    return responseJson({ error: "JSON invalido." }, 400);
  }
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const sourceHash = await sha256(ip);
  const bucket = Math.floor(Date.now() / (ATTEMPT_WINDOW_SECONDS * 1e3));
  const attempts = await env.DB.prepare(
    "INSERT INTO beta_redeem_attempts(source_hash,time_bucket,hits) VALUES(?,?,1) ON CONFLICT(source_hash,time_bucket) DO UPDATE SET hits=hits+1 RETURNING hits"
  ).bind(sourceHash, bucket).first();
  if (Number(attempts?.hits || 0) > MAX_REDEEM_ATTEMPTS) {
    return responseJson({ error: "Muitas tentativas. Tente novamente mais tarde." }, 429, { "Retry-After": "600" });
  }
  const code = normalizeInviteCode(input?.code);
  if (!code) return responseJson({ error: "Convite invalido ou expirado." }, 403);
  const claimTrigger = await env.DB.prepare(
    "SELECT 1 AS installed FROM sqlite_master WHERE type='trigger' AND name='beta_claim_invite_for_session'"
  ).first();
  if (!claimTrigger) {
    return responseJson({ error: "Controle de convites indispon\xEDvel.", code: "BETA_SCHEMA_INCOMPLETE" }, 503);
  }
  const token = newSessionToken();
  const issued = await env.DB.prepare(
    "INSERT INTO beta_access_sessions(session_hash,invite_id,expires_at) SELECT ?,id,? FROM beta_invites WHERE code_hash=? AND disabled=0 AND uses<max_uses AND (expires_at IS NULL OR expires_at>unixepoch()) RETURNING 1 AS issued"
  ).bind(await sha256(token), Math.floor(Date.now() / 1e3) + ACCESS_TTL_SECONDS, await sha256(code)).first();
  if (issued?.issued !== 1) {
    return responseJson({ error: "Convite invalido ou expirado." }, 403);
  }
  return responseJson({ ok: true, next: "/kingdom.html" }, 200, {
    "Set-Cookie": COOKIE_NAME + "=" + token + "; Path=/; Max-Age=" + ACCESS_TTL_SECONDS + "; Secure; HttpOnly; SameSite=Strict"
  });
}
async function betaAccessGuard(request, env) {
  if (env?.ENVIRONMENT !== "beta") {
    if (/^\/beta-access(?:\.html)?\/?$/.test(new URL(request.url).pathname)) {
      return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
    }
    return null;
  }
  if (!env.DB || env.INVITE_ONLY !== "true") {
    return responseJson({ error: "Servidor de acesso restrito indispon\xEDvel." }, 503);
  }
  const url = new URL(request.url);
  const path = url.pathname;
  if (path === "/api/health" && request.method === "GET") return null;
  try {
    if (path === "/api/beta/invite/redeem") return await redeemInvite(request, env, url);
    if (path === "/beta-access.html" && request.method === "GET") return null;
    if (path === "/admin" || path === "/admin.html" || path === "/api/admin" || path.startsWith("/api/admin/")) {
      if (path === "/api/admin/purchase-requests/review") {
        return responseJson({ error: "Pagamentos reais indispon\xEDveis neste servidor.", code: "BETA_PAYMENTS_DISABLED" }, 503);
      }
      return responseJson({ error: "Painel administrativo indispon\xEDvel neste servidor.", code: "BETA_ADMIN_DISABLED" }, 404);
    }
    if (path === "/public-portal" || path.startsWith("/public-portal/") || path === "/apoie" || path === "/apoie.html") {
      return responseJson({ error: "Portal de divulga\xE7\xE3o indispon\xEDvel neste servidor.", code: "BETA_MARKETING_DISABLED" }, 404);
    }
    if (path === "/manifest.json" || path === "/offline.html") {
      return responseJson({ error: "Instala\xE7\xE3o web indispon\xEDvel neste servidor.", code: "BETA_LEGACY_PWA_DISABLED" }, 404);
    }
    if (path === "/api/beta/signup") {
      return responseJson({ error: "Utilize um convite de acesso.", code: "BETA_LEGACY_SIGNUP_DISABLED" }, 404);
    }
    if (path === "/api/beta/access/status" && request.method === "GET") {
      const permitted = await hasValidAccess(request, env);
      return responseJson({ authorized: permitted }, permitted ? 200 : 401);
    }
    if (path === "/api/beta/access/logout") {
      if (request.method !== "POST") return responseJson({ error: "Metodo nao permitido." }, 405);
      if (request.headers.get("Origin") !== url.origin) return responseJson({ error: "Origem nao permitida." }, 403);
      const token = cookieToken(request);
      if (token) {
        await env.DB.prepare(
          "UPDATE beta_access_sessions SET revoked_at=unixepoch() WHERE session_hash=? AND revoked_at IS NULL"
        ).bind(await sha256(token)).run();
      }
      return responseJson({ ok: true }, 200, {
        "Set-Cookie": COOKIE_NAME + "=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Strict"
      });
    }
    const hasAccess = await hasValidAccess(request, env);
    if (path === "/" || path === "/index" || path === "/index.html" || path === "/portal" || path === "/portal.html") {
      return new Response(null, {
        status: 302,
        headers: {
          Location: new URL(hasAccess ? "/kingdom.html" : "/beta-access.html", url).href,
          "Cache-Control": "private, no-store"
        }
      });
    }
    if (!hasAccess) {
      if (path.startsWith("/api/")) return responseJson({ error: "Convite de acesso necess\xE1rio.", code: "BETA_INVITE_REQUIRED" }, 403);
      return new Response(null, {
        status: 302,
        headers: { Location: new URL("/beta-access.html", url).href, "Cache-Control": "no-store" }
      });
    }
    if (path === "/sw.js" && request.method === "GET") {
      const script = [
        "self.addEventListener('install', () => self.skipWaiting());",
        "self.addEventListener('activate', event => event.waitUntil((async () => {",
        "const keys = await caches.keys();",
        "await Promise.all(keys.filter(key => key.startsWith('clash-of-izzy-')).map(key => caches.delete(key)));",
        "await self.clients.claim();",
        "})()));"
      ].join("\n");
      return new Response(script, {
        status: 200,
        headers: {
          "Content-Type": "text/javascript; charset=utf-8",
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff"
        }
      });
    }
    if (path === "/api/beta/capabilities" && request.method === "GET") {
      return responseJson({
        environment: "beta",
        inviteOnly: true,
        enabled: {
          realm: true,
          battles: true,
          alliances: true,
          heroes: true,
          dragons: true,
          pets: true,
          world: true,
          freeResourceMarket: true,
          advanced4x: env.GAME_4X_SYSTEMS_ENABLED === "true"
        },
        realMoneyPayments: false,
        administration: false,
        backgroundCron: false
      });
    }
    if (path === "/api/beta/progression-preview" && request.method === "GET") {
      return responseJson(betaProgressionPreview(env));
    }
    if (path === "/api/store/catalog" && request.method === "GET") {
      return responseJson({ skins: [], packages: [], skin_edition: "beta", skin_limit: 0, whatsapp: "" });
    }
    if (path === "/api/store/payment-methods" && request.method === "GET") {
      return responseJson({ mercadoPago: false, nubankPix: false });
    }
    if (betaPaymentDisabled(path, request.method, env) || path === "/api/store" || path.startsWith("/api/store/")) {
      return responseJson({ error: "Pagamentos reais indispon\xEDveis neste servidor.", code: "BETA_PAYMENTS_DISABLED" }, 503);
    }
    return null;
  } catch {
    return responseJson({ error: "Controle de acesso temporariamente indispon\xEDvel." }, 503);
  }
}

// production-clock.js
function productionWindow(now, last) {
  const delta = Number.isFinite(last) ? Math.max(0, now - last) : 0;
  const elapsed = Math.min(7 * 24 * 3600, Math.floor(delta / 1e3));
  return { elapsed, timestamp: new Date(now - delta % 1e3).toISOString() };
}

// castle-shield.js
var DURATION = Object.freeze({ shield_8h: 28800, shield_3d: 259200 });
function containsCastleShield(grants) {
  return Object.keys(grants || {}).some((key) => Object.hasOwn(DURATION, key));
}
var castleShieldsEnabled = (env) => env?.GAME_4X_SYSTEMS_ENABLED === "true";
function shieldActive(until, now = Date.now()) {
  if (until == null) return false;
  const raw = String(until), parsed = Date.parse(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(raw) ? raw.replace(" ", "T") + "Z" : raw);
  return !Number.isFinite(parsed) || parsed > now;
}
async function castleShieldState(env, kingdomId) {
  const row = await env.DB.prepare("SELECT shield_until FROM world_territories WHERE territory_key=? AND owner_kingdom_id=? AND territory_kind='castle'").bind("kingdom_castle_" + kingdomId, kingdomId).first();
  return { available: castleShieldsEnabled(env) && Boolean(row), active: shieldActive(row?.shield_until), until: row?.shield_until ?? null };
}
async function activateCastleShield(env, kingdomId, body) {
  if (!castleShieldsEnabled(env)) return { ok: false, status: 409, error: "Prote\xE7\xE3o PvP ainda indispon\xEDvel; nenhum item consumido." };
  const item = body?.itemId, rawRequestId = body?.requestId;
  const requestId = typeof rawRequestId === "string" ? rawRequestId.toLowerCase() : null;
  if (!Number.isSafeInteger(kingdomId) || kingdomId < 1 || typeof item !== "string" || !Object.hasOwn(DURATION, item) || typeof requestId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) return { ok: false, status: 400, error: "Escudo ou identificador inv\xE1lido." };
  const key = "kingdom_castle_" + kingdomId;
  const event = JSON.stringify({ requestId, itemId: item });
  const eligible = "territory_key=? AND owner_kingdom_id=? AND territory_kind='castle' AND (shield_until IS NULL OR julianday(shield_until)<=julianday('now'))";
  const statements = [
    env.DB.prepare("UPDATE shop_inventory SET quantity=quantity-1 WHERE kingdom_id=? AND item_id=? AND quantity>=1 AND EXISTS(SELECT 1 FROM world_territories WHERE " + eligible + ") AND NOT EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='castle_shield_activated' AND json_extract(payload_json,'$.requestId')=?)").bind(kingdomId, item, key, kingdomId, kingdomId, requestId),
    env.DB.prepare("UPDATE world_territories SET shield_until=strftime('%Y-%m-%dT%H:%M:%fZ','now',?) WHERE " + eligible + " AND changes()=1").bind("+" + DURATION[item] + " seconds", key, kingdomId),
    env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,'castle_shield_activated',? WHERE changes()=1").bind(kingdomId, event)
  ];
  const result = await env.DB.batch(statements);
  if (Number(result[2]?.meta?.changes) !== 1) return { ok: false, status: 409, error: "Escudo ativo, item indispon\xEDvel ou opera\xE7\xE3o repetida." };
  return { ok: true, shield: await castleShieldState(env, kingdomId) };
}

// pvp-marchas.js (Clash of Izzy): PvP a castelo, prévia de marcha/caça,
// coleta com material e carga multiplicada, bônus bruto x efetivo.
// Servidor autoritativo; resolução PvP entra no mesmo lote D1 da marcha
// (guard de resolução), entao saque/perdas/relatorio não duplicam.
var PVP_LOOT_RATE = 0.2;
var PVP_LOOT_CAP_BASE = 20000;
function pvpRound2(n) { return Number((Number(n) || 0).toFixed(2)); }
function pvpUnitPower(unit, tier) { return ((typeof UNIT_RULES !== "undefined" && UNIT_RULES[unit]?.power) || 2) * Math.max(1, Math.min(19, Number(tier) || 1)); }
function pvpArmyPower(rows) { return (rows || []).reduce((sum, r) => sum + pvpUnitPower(r.unit_type, r.tier) * Math.max(0, Number(r.quantity) || 0), 0); }
function pvpLossSplit(rows, fraction) {
  const losses = {}, survivors = {};
  for (const r of rows || []) {
    const qty = Math.max(0, Math.floor(Number(r.quantity) || 0));
    const lost = Math.min(qty, Math.round(qty * fraction));
    const key = r.unit_type + ":t" + (Number(r.tier) || 1);
    losses[key] = (losses[key] || 0) + lost;
    survivors[key] = (survivors[key] || 0) + (qty - lost);
  }
  return { losses, survivors };
}
async function pvpKingdomProfile(env, kingdomId) {
  const db = env.DB;
  const [kingdom, hero, wallHero, dragon, buildings, research, army] = await Promise.all([
    db.prepare("SELECT id,kingdom_name,castle_level,prestige,equipped_skin_id,food,wood,stone,iron,gold,wall_hp,wall_max_hp,defense_power,map_region FROM kingdoms WHERE id=?").bind(kingdomId).first(),
    db.prepare("SELECT h.id,h.hero_key,h.hero_name,hi.level,hi.rarity,hi.stars FROM heroes h JOIN hero_inventory hi ON hi.kingdom_id=h.kingdom_id AND hi.hero_key=h.hero_key WHERE h.kingdom_id=? ORDER BY hi.level DESC,hi.stars DESC,hi.hero_key,h.id LIMIT 1").bind(kingdomId).first(),
    db.prepare("SELECT h.id,h.hero_key,h.hero_name,hi.level,hi.rarity,hi.stars FROM heroes h JOIN hero_inventory hi ON hi.kingdom_id=h.kingdom_id AND hi.hero_key=h.hero_key WHERE h.kingdom_id=? AND h.assigned_to='defense:wall' ORDER BY h.id LIMIT 1").bind(kingdomId).first(),
    db.prepare("SELECT dragon_key,level,bond FROM dragons WHERE kingdom_id=?").bind(kingdomId).first(),
    db.prepare("SELECT building_type,level FROM kingdom_buildings WHERE kingdom_id=?").bind(kingdomId).all(),
    db.prepare("SELECT research_key,level FROM research WHERE kingdom_id=?").bind(kingdomId).all(),
    db.prepare("SELECT unit_type,tier,quantity,wounded FROM army_units WHERE kingdom_id=? AND quantity>0 ORDER BY tier,unit_type").bind(kingdomId).all()
  ]);
  const levels = Object.fromEntries((buildings.results || []).map((b) => [b.building_type, Number(b.level) || 0]));
  const researchLevels = Object.fromEntries((research.results || []).map((r) => [r.research_key, Number(r.level) || 0]));
  const gearFor = async (heroId) => {
    if (!heroId) return equipmentBonuses([], research.results || []);
    const rows = await db.prepare("SELECT ke.item_key,ke.level,ke.is_locked,ke.enhancement FROM kingdom_equipment ke JOIN hero_equipment he ON he.item_key=ke.item_key JOIN heroes h ON h.id=he.hero_id WHERE ke.kingdom_id=? AND he.hero_id=? AND h.kingdom_id=?").bind(kingdomId, heroId, kingdomId).all();
    return equipmentBonuses(rows.results || [], research.results || []);
  };
  const [gear, wallGear, skin] = await Promise.all([
    gearFor(hero?.id), gearFor(wallHero?.id),
    getEquippedCastleSkinCombatBonuses(env, kingdomId, kingdom?.equipped_skin_id)
  ]);
  const heroBonus = getHeroCombatBonuses(hero || {});
  const wallHeroBônus = wallHero ? getHeroCombatBonuses(wallHero) : { attackPercent: 0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0 };
  const dragonBonus = getDragonCombatBonuses(dragon || {});
  const prestige = getCastleVipBonuses(kingdom?.prestige);
  const wallLevel = Math.max(1, levels.wall || 1);
  const rawAttack = pvpRound2(gear.rawAttackPercent + heroBonus.attackPercent + dragonBonus.attackPercent + prestige.attackPercent + skin.attackPercent);
  const rawDefense = pvpRound2((researchLevels.defense || 0) + wallGear.rawDefensePercent + wallHeroBônus.defensePercent + dragonBonus.defensePercent + prestige.defensePercent + skin.defensePercent + wallLevel * 2);
  const effAttack = pvpRound2(Math.min(30, gear.attackPercent + Math.min(20, heroBonus.attackPercent) + Math.min(5.5, dragonBonus.attackPercent) + Math.min(3.5, prestige.attackPercent)) + skin.attackPercent);
  const effDefense = pvpRound2(Math.min(30, (researchLevels.defense || 0) + wallGear.defensePercent + Math.min(20, wallHeroBônus.defensePercent) + Math.min(5.5, dragonBonus.defensePercent) + Math.min(7, prestige.defensePercent) + wallLevel * 2) + skin.defensePercent);
  return {
    kingdom, hero, wallHero, heroBonus, wallHeroBônus, dragonBonus, gear, wallGear, skin, prestige,
    wallLevel, wallPower: Math.max(0, Number(kingdom?.defense_power) || 0),
    wallHp: Math.max(0, Number(kingdom?.wall_hp) || 0), wallMaxHp: Math.max(1, Number(kingdom?.wall_max_hp) || 1),
    army: army.results || [], rawAttack, rawDefense, effAttack, effDefense,
    gatherPercent: (gear.gatherPercent || 0) + (skin.gatherPercent || 0), skinGatherPercent: skin.gatherPercent || 0
  };
}
function pvpLootFor(defenderKingdom, attackerCastleLevel) {
  const cap = PVP_LOOT_CAP_BASE * Math.max(1, Number(attackerCastleLevel) || 1);
  const loot = {};
  for (const res of ["food", "wood", "stone", "iron", "gold"]) {
    loot[res] = Math.min(cap, Math.floor(Math.max(0, Number(defenderKingdom?.[res]) || 0) * PVP_LOOT_RATE));
  }
  return { loot, capPerResource: cap, ratePercent: PVP_LOOT_RATE * 100 };
}
function pvpHospitalStatement(db, kingdomId, unit, tier, quantity, guard, guardArgs) {
  return db.prepare("INSERT INTO army_units(kingdom_id,unit_type,tier,quantity,wounded) SELECT ?,?,?,0,MIN(?,MAX(0,COALESCE((SELECT level*(100+2*MIN(10,MAX(0,COALESCE((SELECT level FROM research WHERE kingdom_id=kingdom_buildings.kingdom_id AND research_key='military_medicine'),0)))) FROM kingdom_buildings WHERE kingdom_id=? AND building_type='hospital'),0)-(SELECT COALESCE(SUM(wounded),0) FROM army_units WHERE kingdom_id=?))) WHERE " + guard + " ON CONFLICT(kingdom_id,unit_type,tier) DO UPDATE SET wounded=wounded+excluded.wounded")
    .bind(kingdomId, unit, tier, quantity, kingdomId, kingdomId, ...guardArgs);
}
async function pvpCastleSettlement(env, { march, kingdomId, target, units, guard, guardArgs }) {
  const db = env.DB;
  const defenderId = Number(target.owner_kingdom_id);
  const statements = [];
  const army = coiArmyRows(units, UNITS);
  const shieldRow = await db.prepare("SELECT shield_until FROM world_territories WHERE id=?").bind(target.id).first();
  const returnSurvivors = (rows) => {
    for (const r of rows) if (r.quantity > 0) statements.push(db.prepare("INSERT INTO army_units(kingdom_id,unit_type,tier,quantity) SELECT ?,?,?,? WHERE " + guard + " ON CONFLICT(kingdom_id,unit_type,tier) DO UPDATE SET quantity=quantity+excluded.quantity").bind(kingdomId, r.unit_type, r.tier, r.quantity, ...guardArgs));
  };
  if (shieldActive(shieldRow?.shield_until)) {
    returnSurvivors(army);
    const body = "Suas tropas chegaram ao castelo, mas o escudo de proteção estava ativo. Nenhuma batalha, nenhum saque e nenhuma perda.";
    statements.push(db.prepare("INSERT INTO kingdom_mailbox(kingdom_id,source_key,title,body,reward_key) SELECT ?,?,?,?,'' WHERE " + guard + " AND NOT EXISTS(SELECT 1 FROM kingdom_mailbox WHERE kingdom_id=? AND source_key=?)")
      .bind(kingdomId, "pvp:" + march.id, "Ataque bloqueado pelo escudo", body, ...guardArgs, kingdomId, "pvp:" + march.id));
    return { statements, handled: true, won: false, shieldBlocked: true };
  }
  const [atk, def] = await Promise.all([pvpKingdomProfile(env, kingdomId), pvpKingdomProfile(env, defenderId)]);
  const atkBase = pvpArmyPower(army);
  const defTroopBase = pvpArmyPower(def.army);
  const atkPower = Math.floor(atkBase * (1 + (atk.effAttack + dailyEventAt().attackBonusPercent) / 100));
  const defPower = Math.floor((defTroopBase + def.wallPower) * (1 + def.effDefense / 100));
  const roll = 0.95 + crypto.getRandomValues(new Uint32Array(1))[0] / 4294967295 * 0.1;
  const won = atkPower * roll > defPower;
  const total = Math.max(1, atkPower + defPower);
  const atkLossFraction = won ? Math.min(0.6, Math.max(0.02, (defPower / total) * 0.7)) : Math.min(0.9, Math.max(0.25, (defPower / total) * 0.95));
  const defLossFraction = won ? Math.min(0.85, Math.max(0.1, (atkPower / total) * 0.9)) : Math.min(0.4, Math.max(0.02, (atkPower / total) * 0.5));
  const atkSplit = pvpLossSplit(army, atkLossFraction);
  const defSplit = pvpLossSplit(def.army, defLossFraction);
  const { loot, capPerResource, ratePercent } = won ? pvpLootFor(def.kingdom, atk.kingdom?.castle_level) : { loot: { food: 0, wood: 0, stone: 0, iron: 0, gold: 0 }, capPerResource: PVP_LOOT_CAP_BASE, ratePercent: PVP_LOOT_RATE * 100 };
  const wallDamage = Math.min(def.wallHp, Math.floor(atkPower * (won ? 6 : 2)));
  const atkLossTotal = Object.values(atkSplit.losses).reduce((a, b) => a + b, 0);
  const defLossTotal = Object.values(defSplit.losses).reduce((a, b) => a + b, 0);
  const lootText = Object.entries(loot).filter(([, v]) => v > 0).map(([k, v]) => k + " " + v).join(", ") || "nenhum";
  const report = {
    mode: "castle_pvp", attackerKingdomId: kingdomId, defenderKingdomId: defenderId,
    attackerName: atk.kingdom?.kingdom_name || "Atacante", defenderName: def.kingdom?.kingdom_name || "Defensor",
    won, attackerPower: atkPower, defenderPower: defPower, wallPower: def.wallPower, wallLevel: def.wallLevel,
    wallHero: def.wallHero ? { heroKey: def.wallHero.hero_key, name: def.wallHero.hero_name, defensePercent: def.wallHeroBônus.defensePercent } : null,
    attackerUnits: army, defenderUnits: def.army.map((r) => ({ unit_type: r.unit_type, tier: r.tier, quantity: r.quantity })),
    attackerLosses: atkSplit.losses, defenderLosses: defSplit.losses, loot, lootCapPerResource: capPerResource, lootRatePercent: ratePercent,
    wallDamage, bonus: { attackerRawAttackPercent: atk.rawAttack, attackerEffectiveAttackPercent: atk.effAttack, defenderRawDefensePercent: def.rawDefense, defenderEffectiveDefensePercent: def.effDefense, capPercent: 30 }
  };
  // Sobreviventes do atacante voltam; feridos (metade das baixas) ao hospital.
  returnSurvivors(army.map((r) => ({ ...r, quantity: atkSplit.survivors[r.unit_type + ":t" + r.tier] || 0 })));
  for (const r of army) {
    const admitted = recoverableLosses(r.quantity, atkSplit.survivors[r.unit_type + ":t" + r.tier] || 0);
    if (admitted > 0) statements.push(pvpHospitalStatement(db, kingdomId, r.unit_type, r.tier, admitted, guard, guardArgs));
  }
  // Defensor: baixas saem do exército, metade vai ao hospital dele.
  for (const r of def.army) {
    const lost = defSplit.losses[r.unit_type + ":t" + r.tier] || 0;
    if (lost > 0) statements.push(db.prepare("UPDATE army_units SET quantity=MAX(0,quantity-?) WHERE kingdom_id=? AND unit_type=? AND tier=? AND " + guard).bind(lost, defenderId, r.unit_type, r.tier, ...guardArgs));
    const admitted = recoverableLosses(r.quantity, defSplit.survivors[r.unit_type + ":t" + r.tier] || 0);
    if (admitted > 0) statements.push(pvpHospitalStatement(db, defenderId, r.unit_type, r.tier, admitted, guard, guardArgs));
  }
  if (wallDamage > 0) statements.push(db.prepare("UPDATE kingdoms SET wall_hp=MAX(0,wall_hp-?) WHERE id=? AND " + guard).bind(wallDamage, defenderId, ...guardArgs));
  if (won && Object.values(loot).some((v) => v > 0)) {
    // Saque com teto, debitado do defensor e creditado ao atacante no mesmo lote.
    statements.push(db.prepare("UPDATE kingdoms SET food=MAX(0,food-?),wood=MAX(0,wood-?),stone=MAX(0,stone-?),iron=MAX(0,iron-?),gold=MAX(0,gold-?) WHERE id=? AND " + guard)
      .bind(loot.food, loot.wood, loot.stone, loot.iron, loot.gold, defenderId, ...guardArgs));
    statements.push(db.prepare("UPDATE kingdoms SET food=food+?,wood=wood+?,stone=stone+?,iron=iron+?,gold=gold+? WHERE id=? AND " + guard)
      .bind(loot.food, loot.wood, loot.stone, loot.iron, loot.gold, kingdomId, ...guardArgs));
  }
  statements.push(db.prepare("INSERT INTO battle_reports(attacker_kingdom_id,defender_kingdom_id,winner_kingdom_id,territory_id,battle_type,attacker_power,defender_power,losses_json,rewards_json,battle_log,replay_json) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE " + guard)
    .bind(kingdomId, defenderId, won ? kingdomId : defenderId, target.id, "castle_pvp", atkPower, defPower,
      JSON.stringify({ attacker: atkSplit.losses, defender: defSplit.losses }),
      JSON.stringify({ loot, wallDamage, wallHero: report.wallHero }),
      JSON.stringify([{ event: "castle_pvp", ...report }]),
      JSON.stringify({ version: 1, mode: "castle_pvp", outcome: { won, attacker_power: atkPower, defender_power: defPower, losses: atkSplit.losses, defender_losses: defSplit.losses }, modifiers: report.bônus, report }),
      ...guardArgs));
  const atkBody = (won ? "Vitória contra " : "Derrota contra ") + report.defenderName + ". Força " + atkPower + " x " + defPower +
    " (muralha nv." + def.wallLevel + (report.wallHero ? ", herói na muralha: " + report.wallHero.name + " +" + report.wallHero.defensePercent + "% defesa" : ", sem herói na muralha") + ")." +
    " Suas baixas: " + atkLossTotal + " (metade foi ao hospital). Baixas do defensor: " + defLossTotal + ". Saque: " + lootText + ". Dano à muralha: " + wallDamage + ".";
  const defBody = (won ? "Seu castelo foi atacado por " : "Seu castelo resistiu ao ataque de ") + report.attackerName + ". Força " + atkPower + " x " + defPower +
    " (muralha nv." + def.wallLevel + (report.wallHero ? ", herói na muralha: " + report.wallHero.name : ", sem herói na muralha") + ")." +
    " Suas baixas: " + defLossTotal + " (metade foi ao hospital). Baixas do atacante: " + atkLossTotal + ". Recursos saqueados: " + lootText + ". Dano à muralha: " + wallDamage + " (repare na tela do reino).";
  statements.push(db.prepare("INSERT INTO kingdom_mailbox(kingdom_id,source_key,title,body,reward_key) SELECT ?,?,?,?,'' WHERE " + guard + " AND NOT EXISTS(SELECT 1 FROM kingdom_mailbox WHERE kingdom_id=? AND source_key=?)")
    .bind(kingdomId, "pvp:" + march.id, won ? "Relatório de batalha: vitória no castelo" : "Relatório de batalha: derrota no castelo", atkBody, ...guardArgs, kingdomId, "pvp:" + march.id));
  statements.push(db.prepare("INSERT INTO kingdom_mailbox(kingdom_id,source_key,title,body,reward_key) SELECT ?,?,?,?,'' WHERE " + guard + " AND NOT EXISTS(SELECT 1 FROM kingdom_mailbox WHERE kingdom_id=? AND source_key=?)")
    .bind(defenderId, "pvp-def:" + march.id, won ? "Seu castelo foi atacado" : "Seu castelo resistiu ao ataque", defBody, ...guardArgs, defenderId, "pvp-def:" + march.id));
  statements.push(db.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,'castle_pvp_resolved',? WHERE " + guard)
    .bind(kingdomId, JSON.stringify(report), ...guardArgs));
  return { statements, handled: true, won, report };
}
async function marchPreview(env, kingdom, body) {
  const marchType = String(body?.marchType || "");
  const units = (body?.units && typeof body.units === "object" && !Array.isArray(body.units)) ? body.units : {};
  const rows = coiArmyRows(units, UNITS);
  const totalTroops = rows.reduce((a, r) => a + r.quantity, 0);
  if (marchType === "hunt") {
    const monsterId = Number(body.targetId);
    const monster = await env.DB.prepare("SELECT id,name,level,hp,max_hp,generation FROM world_monsters WHERE id=?").bind(monsterId).first();
    if (!monster) return { ok: false, status: 404, error: "Criatura não encontrada." };
    const progress = await huntProgressView(env.DB, kingdom.id);
    const combat = await huntCombatForKingdom(env.DB, kingdom.id);
    const damage = calculateHuntDamage(Object.fromEntries(rows.map((r) => [r.unit_type + "@" + r.tier, r.quantity])), combat.hero, combat.dragon);
    const prevLevel = HUNT_LEVELS[HUNT_LEVELS.indexOf(monster.level) - 1] || null;
    const locked = progress && monster.level > progress.unlockedLevel;
    return { ok: true, preview: {
      marchType, targetName: monster.name, level: monster.level, monsterHp: monster.hp,
      estimatedDamage: Math.min(damage, monster.hp), rawDamage: damage,
      victoryLikely: damage >= monster.hp, victoryLabel: damage >= monster.hp ? "Vitória provavel: o dano previsto alcança a vida da criatura." : "Sem vitória nesta marcha: o dano previsto não alcança a vida da criatura (ela fica ferida).",
      energyCost: HUNT_RULES[monster.level]?.energy ?? null, energyAvailable: progress?.energy ?? null,
      durationSeconds: 60, loot: { food: HUNT_RULES[monster.level]?.rewardFood || 0, wood: HUNT_RULES[monster.level]?.rewardWood || 0 },
      materials: huntMaterialDrops(monster.level).map(([key, qty]) => ({ itemKey: key, quantity: qty })),
      chain: HUNT_LEVELS, unlockedLevel: progress?.unlockedLevel ?? null, locked: Boolean(locked),
      requirement: locked ? "Requisito: derrote uma criatura Nv. " + prevLevel + " para liberar o Nv. " + monster.level + " (cadeia 1 > 3 > 5 > 8 > 12 > 18)." : "Liberado na cadeia 1 > 3 > 5 > 8 > 12 > 18.",
      totalTroops
    } };
  }
  if (marchType === "attack") {
    const targetId = Number(body.targetId);
    const target = await env.DB.prepare("SELECT id,name,level,owner_kingdom_id,territory_kind,shield_until FROM world_territories WHERE id=? AND map_region=?").bind(targetId, Number(kingdom.map_region) || 1).first();
    if (!target) return { ok: false, status: 404, error: "Alvo não encontrado." };
    const atk = await pvpKingdomProfile(env, kingdom.id);
    const atkPower = Math.floor(pvpArmyPower(rows) * (1 + (atk.effAttack + dailyEventAt().attackBonusPercent) / 100));
    const ownShield = await castleShieldState(env, kingdom.id);
    if (target.territory_kind === "castle" && target.owner_kingdom_id && Number(target.owner_kingdom_id) !== Number(kingdom.id)) {
      const def = await pvpKingdomProfile(env, Number(target.owner_kingdom_id));
      const defPower = Math.floor((pvpArmyPower(def.army) + def.wallPower) * (1 + def.effDefense / 100));
      const { loot, capPerResource, ratePercent } = pvpLootFor(def.kingdom, atk.kingdom?.castle_level);
      return { ok: true, preview: {
        marchType, targetName: def.kingdom?.kingdom_name || target.name, castlePvp: true,
        attackerPower: atkPower, defenderPowerEstimate: defPower, wallLevel: def.wallLevel, wallPower: def.wallPower,
        wallHero: def.wallHero ? { name: def.wallHero.hero_name, defensePercent: def.wallHeroBônus.defensePercent } : null,
        shieldActive: shieldActive(target.shield_until), shieldUntil: target.shield_until || null,
        victoryLikely: atkPower > defPower,
        victoryLabel: shieldActive(target.shield_until) ? "Escudo ativo: o ataque será bloqueado." : atkPower > defPower ? "Vitória provavel pela força prevista (muralha e tropas do defensor incluidos)." : "Derrota provavel: a defesa prevista (muralha + tropas) supera sua força.",
        lootIfWin: loot, lootCapPerResource: capPerResource, lootRatePercent: ratePercent,
        durationSeconds: 120, totalTroops,
        ownShieldBreaks: Boolean(ownShield.active),
        warning: ownShield.active ? "Atenção: atacar outro castelo quebra o seu escudo de proteção." : null,
        bonus: { rawAttackPercent: atk.rawAttack, effectiveAttackPercent: atk.effAttack, defenderRawDefensePercent: def.rawDefense, defenderEffectiveDefensePercent: def.effDefense, capPercent: 30 }
      } };
    }
    return { ok: true, preview: { marchType, targetName: target.name, castlePvp: false, attackerPower: atkPower, level: target.level, durationSeconds: 120, totalTroops, victoryLabel: "Território neutro: o servidor resolve a batalha na chegada." } };
  }
  return { ok: false, status: 400, error: "Prévia disponível para caça e ataque." };
}
function expeditionMaterialDrops(resource) {
  const table = {
    iron: [["mat_fragmento_ferro", 20], ["mat_pedra_reforco", 2]],
    stone: [["mat_pedra_reforco", 3], ["mat_fragmento_ferro", 10]],
    wood: [["mat_cristal_azul", 5], ["mat_fragmento_ferro", 10]],
    food: [["mat_fragmento_ferro", 10], ["mat_pedra_reforco", 2]]
  };
  return table[resource] || [["mat_fragmento_ferro", 10]];
}
function expeditionMaterialStatements(db, kingdomId, expeditionId, resource) {
  const marker = "expedition-material:" + expeditionId;
  const guardSql = "EXISTS(SELECT 1 FROM resource_expeditions WHERE id=? AND kingdom_id=? AND phase='completed') AND NOT EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='expedition_material' AND payload_json=?)";
  const stmts = expeditionMaterialDrops(resource).map(([key, qty]) =>
    db.prepare("INSERT INTO inventory_items(kingdom_id,item_key,quantity) SELECT ?,?,? WHERE " + guardSql + " ON CONFLICT(kingdom_id,item_key) DO UPDATE SET quantity=quantity+excluded.quantity")
      .bind(kingdomId, key, qty, expeditionId, kingdomId, kingdomId, marker));
  stmts.push(db.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,'expedition_material',? WHERE " + guardSql)
    .bind(kingdomId, marker, expeditionId, kingdomId, kingdomId, marker));
  return stmts;
}
async function gatherPercentForKingdom(env, kingdomId) {
  try {
    const profile = await pvpKingdomProfile(env, kingdomId);
    return Math.min(30, Math.max(0, Number(profile.gatherPercent) || 0));
  } catch { return 0; }
}
function bonusBreakdownView({ gear, heroBonus, dragonBonus, prestige, skin, skinSet, civilization }) {
  const row = (label, raw, cap) => ({ label, rawPercent: pvpRound2(raw), effectivePercent: pvpRound2(Math.min(cap, Math.max(0, raw))), capPercent: cap, capped: raw > cap });
  const civRaw = Number(civilization?.bonus?.propostoPct) || 0;
  const civEff = Number(civilization?.bonus?.efetivoPct) || 0;
  return {
    capNote: "Teto de combate: ataque/defesa/vida 30% nas demais fontes; o bônus da skin de castelo paga entra inteiro por cima (bruto = efetivo dela: 5% a 20% nas skins pagas, 35% na Apocalipse).",
    sources: [
      { source: "Equipamentos do soberano/herói", rows: [row("Ataque", gear.rawAttackPercent, 30), row("Defesa", gear.rawDefensePercent, 30), row("Vida", gear.rawHealthPercent, 30), row("Coleta (botas)", gear.gatherPercent, 15), row("Produção", gear.rawResourcePercent, 50)] },
      { source: "Herói comandante", rows: [row("Ataque", heroBonus.attackPercent, 20), row("Defesa", heroBonus.defensePercent, 20), row("Vida", heroBonus.healthPercent, 3), row("Crítico", heroBonus.criticalChancePercent, 15)] },
      { source: "Dragão equipado (so 1 da bônus)", rows: [row("Ataque", dragonBonus.attackPercent, 5.5), row("Defesa", dragonBonus.defensePercent, 5.5)] },
      { source: "Prestige do castelo", rows: [row("Ataque", prestige.attackPercent, 3.5), row("Defesa", prestige.defensePercent, 7), row("Produção", prestige.productionPercent, 70)] },
      { source: skin.capExempt ? "Skin premium " + skin.name + " (sem teto) + conjunto" : "Skin do castelo + conjunto", rows: [row("Ataque", (skin.attackPercent || 0) + (skinSet?.attackPercent || 0), (skin.attackPercent || 0) + 2.5), row("Defesa", (skin.defensePercent || 0) + (skinSet?.defensePercent || 0), (skin.defensePercent || 0) + 2.5), row("Vida", skinSet?.healthPercent || 0, 2), row("Coleta (skin)", skin.gatherPercent || 0, 15)] },
      { source: "Civilização", rows: [{ label: civilization?.nome || "Sem civilização escolhida", rawPercent: civRaw, effectivePercent: civEff, capPercent: null, capped: false, note: civilization ? (civilization.bônus?.status || "Bônus de civilização ainda e proposta, sem efeito no servidor.") : "Escolha uma civilização para ver o bônus proposto." }] }
    ],
    totalAttack: row("Ataque total (soma das fontes)", gear.rawAttackPercent + heroBonus.attackPercent + dragonBonus.attackPercent + prestige.attackPercent + skin.attackPercent + (skinSet?.attackPercent || 0), 30 + (skin.attackPercent || 0)),
    totalDefense: row("Defesa total (soma das fontes)", gear.rawDefensePercent + heroBonus.defensePercent + dragonBonus.defensePercent + prestige.defensePercent + skin.defensePercent + (skinSet?.defensePercent || 0), 30 + (skin.attackPercent || 0))
  };
}

// worker.js
var INITIAL_PAID_SKIN_LIMIT = 6;
var BUILDINGS = {
  castle: { label: "Castelo", wood: 300, stone: 200, food: 0, iron: 0 },
  barracks: { label: "Quartel", wood: 180, stone: 90, food: 0, iron: 0 },
  farm: { label: "Fazenda", wood: 120, stone: 50, food: 0, iron: 0 },
  quarry: { label: "Pedreira", wood: 150, stone: 60, food: 0, iron: 0 },
  lumber_mill: { label: "Serraria", wood: 150, stone: 60, food: 0, iron: 0 },
  iron_mine: { label: "Mina de ferro", wood: 180, stone: 100, food: 0, iron: 0 },
  market: { label: "Mercado", wood: 160, stone: 80, food: 0, iron: 0 },
  academy: { label: "Centro de Pesquisa Militar", wood: 220, stone: 160, food: 0, iron: 0 },
  wall: { label: "Muralha", wood: 250, stone: 250, food: 0, iron: 0 },
  hospital: { label: "Hospital", wood: 200, stone: 120, food: 0, iron: 0 },
  watchtower: { label: "Torre de vigia", wood: 180, stone: 140, food: 0, iron: 0 },
  stable: { label: "Est\xE1bulo", wood: 220, stone: 130, food: 0, iron: 0 },
  archery_range: { label: "Campo de arqueiros", wood: 190, stone: 110, food: 0, iron: 0 },
  siege_workshop: { label: "Oficina de cerco", wood: 300, stone: 220, food: 0, iron: 20 },
  embassy: { label: "Embaixada", wood: 220, stone: 180, food: 0, iron: 0 },
  warehouse: { label: "Armaz\xE9m", wood: 170, stone: 100, food: 0, iron: 0 }
};
var COSMETIC_SKINS = {
  c1: { name: "Pedra Antiga", icon: "\u{1F3F0}", rarity: "comum", theme: "Medieval", price: 250, visual: "Pedra clara, bandeiras de reino e acabamento cl\xE1ssico" },
  c2: { name: "Madeira R\xFAstica", icon: "\u{1F3DA}\uFE0F", rarity: "comum", theme: "Viking", price: 250, visual: "Madeira escura, cordas e escudos n\xF3rdicos" },
  c3: { name: "A\xE7o Forjado", icon: "\u2699\uFE0F", rarity: "comum", theme: "Industrial", price: 250, visual: "A\xE7o escovado e rebites de ferreiro" },
  c4: { name: "Areia do Deserto", icon: "\u{1F3DC}\uFE0F", rarity: "comum", theme: "Eg\xEDpcio", price: 250, visual: "Pedra dourada e tecidos do deserto" },
  c5: { name: "Gelo Eterno", icon: "\u2744\uFE0F", rarity: "comum", theme: "N\xF3rdico", price: 250, visual: "Cristais de gelo e brilho azul" },
  c6: { name: "Floresta Verde", icon: "\u{1F332}", rarity: "comum", theme: "\xC9lfico", price: 250, visual: "Madeira viva e folhagens" },
  c7: { name: "Vulc\xE3o", icon: "\u{1F30B}", rarity: "comum", theme: "Vulc\xE2nico", price: 250, visual: "Rocha escura e veios incandescentes" },
  c8: { name: "Oceano", icon: "\u{1F30A}", rarity: "comum", theme: "Marinho", price: 250, visual: "Pedra azul e reflexos de \xE1gua" },
  r1: { name: "Ouro Envelhecido", icon: "\u{1F451}", rarity: "rara", theme: "Real", price: 700, visual: "Ouro antigo e ornamentos reais" },
  r2: { name: "Cristal Azul", icon: "\u{1F48E}", rarity: "rara", theme: "Cristalino", price: 700, visual: "Cristais azuis transl\xFAcidos" },
  r3: { name: "Esmeralda", icon: "\u{1F49A}", rarity: "rara", theme: "\xC9lfico", price: 700, visual: "Jade e entalhes \xE9lficos" },
  r4: { name: "Rubi Sangrento", icon: "\u2764\uFE0F", rarity: "rara", theme: "Vamp\xEDrico", price: 700, visual: "Rubi escuro e detalhes carmesim" },
  r5: { name: "Ametista", icon: "\u{1F49C}", rarity: "rara", theme: "Arcano", price: 700, visual: "Ametista e inscri\xE7\xF5es arcanas" },
  e1: { name: "Diamante Eterno", icon: "\u{1F4A0}", rarity: "\xE9pica", theme: "Supremo", price: 1500, visual: "Facetas cristalinas e luz prateada" },
  e2: { name: "Fogo Drac\xF4nico", icon: "\u{1F525}", rarity: "\xE9pica", theme: "Drag\xE3o", price: 1500, visual: "Escamas e veios de fogo" },
  e3: { name: "Trov\xE3o Divino", icon: "\u26A1", rarity: "\xE9pica", theme: "Tempestade", price: 1500, visual: "Metal de tempestade e fa\xEDscas" },
  e4: { name: "Sombra Demon\xEDaca", icon: "\u{1F479}", rarity: "\xE9pica", theme: "Abissal", price: 1500, visual: "Obsidiana e fuma\xE7a sombria" },
  l1: { name: "Drag\xE3o Primordial", icon: "\u{1F409}", rarity: "lend\xE1ria", theme: "Supremo", price: 3e3, visual: "Escamas ancestrais e brilho drac\xF4nico" },
  l2: { name: "Celestial Divino", icon: "\u2728", rarity: "lend\xE1ria", theme: "Celestial", price: 3e3, visual: "Ouro branco e luz celestial" },
  l3: { name: "Caos Primordial", icon: "\u{1F300}", rarity: "lend\xE1ria", theme: "Caos", price: 3e3, visual: "Runas inst\xE1veis e energia c\xF3smica" },
  n1: { name: "Odin \u2014 Pai de Todos", icon: "\u{1FAB6}", rarity: "lend\xE1ria", theme: "Pante\xE3o N\xF3rdico", price: 2400, visual: "Manto azul-escuro, lan\xE7a r\xFAnica, dois corvos e brilho de sabedoria" },
  n2: { name: "Thor \u2014 Senhor do Trov\xE3o", icon: "\u26A1", rarity: "lend\xE1ria", theme: "Pante\xE3o N\xF3rdico", price: 2400, visual: "Armadura de tempestade, Mj\xF6lnir e arcos el\xE9tricos" },
  n3: { name: "Freyja \u2014 Brilho de F\xF3lkvangr", icon: "\u2728", rarity: "\xE9pica", theme: "Pante\xE3o N\xF3rdico", price: 1800, visual: "Manto dourado, colar Br\xEDsingamen e motivos de falc\xE3o" },
  n4: { name: "Loki \u2014 V\xE9u da Trapa\xE7a", icon: "\u{1F40D}", rarity: "\xE9pica", theme: "Pante\xE3o N\xF3rdico", price: 1800, visual: "Armadura verde e negra, runas mut\xE1veis e ilus\xF5es" },
  n5: { name: "T\xFDr \u2014 Juramento de Fenrir", icon: "\u{1F6E1}\uFE0F", rarity: "\xE9pica", theme: "Pante\xE3o N\xF3rdico", price: 1800, visual: "Armadura de juramento, escudo r\xFAnico e luz dourada" },
  n6: { name: "Heimdall \u2014 Guardi\xE3o do Bifr\xF6st", icon: "\u{1F308}", rarity: "\xE9pica", theme: "Pante\xE3o N\xF3rdico", price: 1800, visual: "Armadura dourada, espada Hofund e aurora Bifr\xF6st" }
};
Object.assign(COSMETIC_SKINS, PANTHEON_SKIN_ITEMS);
var COSMETIC_COLLECTIONS = [
  { id: "col_medieval", name: "Cole\xE7\xE3o Medieval", icon: "\u{1F3F0}", desc: "Complete as skins medievais", skins: ["c1", "c2", "c3"], gems: 500, shards: 20 },
  { id: "col_elemental", name: "Cole\xE7\xE3o Elemental", icon: "\u{1F30A}", desc: "Domine os elementos", skins: ["c5", "c6", "c7", "c8"], gems: 1e3, shards: 40 },
  { id: "col_rara", name: "Mestre das Raras", icon: "\u{1F48E}", desc: "Colecione todas as skins raras", skins: ["r1", "r2", "r3", "r4", "r5"], gems: 2e3, shards: 60 },
  { id: "col_epica", name: "Lenda \xC9pica", icon: "\u{1F525}", desc: "Obtenha todas as skins \xE9picas", skins: ["e1", "e2", "e3", "e4"], gems: 5e3, shards: 100 },
  { id: "col_lendaria", name: "Pante\xE3o Lend\xE1rio", icon: "\u{1F451}", desc: "Alcance todas as lend\xE1rias", skins: ["l1", "l2", "l3"], gems: 15e3, shards: 300 },
  { id: "col_norse", name: "Pante\xE3o de Asgard", icon: "\u26A1", desc: "Re\xFAna os seis visuais dos deuses n\xF3rdicos", skins: ["n1", "n2", "n3", "n4", "n5", "n6"], gems: 5e3, shards: 200 },
  { id: "col_completa", name: "Colecionador Supremo", icon: "\u{1F3C6}", desc: "Complete todas as cole\xE7\xF5es", skins: [], special: true, gems: 5e4, shards: 1e3 }
];
var SEASON_END = "2026-11-30T23:59:59.000Z";
var SEASONAL_COSMETICS = [
  { id: "s1", name: "Ab\xF3bora Assombrada", icon: "\u{1F383}", theme: "Halloween", visual: "Lanterna de ab\xF3bora, n\xE9voa e luz espectral", price: 3e3 },
  { id: "s2", name: "Castelo dos Mortos", icon: "\u{1F480}", theme: "Necromante", visual: "Pedra tumular, estandartes gastos e n\xE9voa", price: 4500 },
  { id: "s3", name: "Fortaleza Vamp\xEDrica", icon: "\u{1F9DB}", theme: "Vampiro Lorde", visual: "Veludo escuro, rubis e vitrais carmesim", price: 6e3 },
  { id: "s4", name: "Mans\xE3o Fantasma", icon: "\u{1F47B}", theme: "Assombra\xE7\xE3o", visual: "Arquitetura espectral e luz fria", price: 5e3 },
  { id: "s5", name: "Teia Demon\xEDaca", icon: "\u{1F577}\uFE0F", theme: "Aracn\xEDdeo", visual: "Obsidiana, seda e detalhes venenosos", price: 5500 },
  { id: "s6", name: "Noite Eterna", icon: "\u{1F987}", theme: "Lenda Sombria", visual: "Asas de morcego, lua negra e aura assombrada", price: 12e3, legendary: true }
];
var SKIN_FUSIONS = [
  { inputs: ["c1", "c2", "c3"], output: { id: "f_medieval", name: "Fortaleza Medieval Suprema", icon: "\u{1F3F0}", rarity: "fundida", visual: "Pedra nobre, madeira entalhada e a\xE7o polido" } },
  { inputs: ["c5", "c6", "c7"], output: { id: "f_elemental", name: "Converg\xEAncia Elemental", icon: "\u{1F32A}\uFE0F", rarity: "fundida", visual: "Gelo, folhas e rocha vulc\xE2nica em harmonia" } },
  { inputs: ["r1", "r2", "r3"], output: { id: "f_gemmaster", name: "Mestre dos Diamantes", icon: "\u{1F48E}", rarity: "fundida", visual: "Ouro, cristal azul e esmeralda" } },
  { inputs: ["e1", "e2", "e3"], output: { id: "f_ascendant", name: "Ascens\xE3o Divina", icon: "\u26A1", rarity: "fundida lend\xE1ria", visual: "Cristal, fogo drac\xF4nico e rel\xE2mpagos" } },
  { inputs: ["e2", "e4", "r4"], output: { id: "f_demonlord", name: "Senhor Dem\xF4nio", icon: "\u{1F479}", rarity: "fundida lend\xE1ria", visual: "Chamas, obsidiana e rubi" } },
  { inputs: ["l1", "l2", "l3"], output: { id: "f_cosmos", name: "Entidade C\xF3smica", icon: "\u{1F30C}", rarity: "fundida m\xEDtica", visual: "Escamas ancestrais, luz celestial e runas c\xF3smicas" } }
];
async function ensureCosmeticDefaults(env, kingdomId) {
  const initialized = await env.DB.prepare("INSERT OR IGNORE INTO kingdom_cosmetic_wallet(kingdom_id,shards) VALUES(?,150)").bind(kingdomId).run();
  if (initialized.meta.changes) {
    const starter = ["c1", "c2", "c3", "c4", "c5", "c6", "r1", "r2", "r3", "e1", "e2"];
    await env.DB.batch(starter.map((id) => env.DB.prepare("INSERT OR IGNORE INTO kingdom_cosmetics(kingdom_id,item_id,kind) VALUES(?,?,'standard')").bind(kingdomId, id)));
  }
}
async function getCosmeticState(env, kingdomId) {
  await ensureCosmeticDefaults(env, kingdomId);
  const [owned, claims, wallet] = await env.DB.batch([
    env.DB.prepare("SELECT item_id,kind,acquired_at,equipped_slot FROM kingdom_cosmetics WHERE kingdom_id=? ORDER BY acquired_at").bind(kingdomId),
    env.DB.prepare("SELECT collection_id FROM kingdom_collection_claims WHERE kingdom_id=?").bind(kingdomId),
    env.DB.prepare("SELECT shards FROM kingdom_cosmetic_wallet WHERE kingdom_id=?").bind(kingdomId)
  ]);
  const gallery = buildSkinSetGallery(owned.results || []);
  return { owned: owned.results || [], claimed: (claims.results || []).map((x) => x.collection_id), shards: wallet?.results?.[0]?.shards || 0, skins: COSMETIC_SKINS, collections: COSMETIC_COLLECTIONS, seasonal: SEASONAL_COSMETICS, seasonEnd: SEASON_END, seasonActive: Date.now() < Date.parse(SEASON_END), fusions: SKIN_FUSIONS, skinSets: gallery.sets, skinSetBonuses: gallery.bonuses };
}
var HERO_EXP_PER_BOOK = 1e4;
var HERO_SUMMON_OPTIONS = Object.freeze([{ quantity: 1, cost: 100 }, { quantity: 10, cost: 900 }]);
var SHOP_ITEMS = {
  food_small: { name: "Saco de Comida", icon: "\u{1F33E}", desc: "+5.000 comida", price: 500, currency: "gold", gives: { food: 5e3 }, category: "resources" },
  food_medium: { name: "Carro\xE7a de Comida", icon: "\u{1F33E}", desc: "+25.000 comida", price: 2e3, currency: "gold", gives: { food: 25e3 }, category: "resources" },
  food_large: { name: "Celeiro Real", icon: "\u{1F33E}", desc: "+150.000 comida", price: 1e4, currency: "gold", gives: { food: 15e4 }, category: "resources" },
  wood_small: { name: "Feixe de Madeira", icon: "\u{1FAB5}", desc: "+5.000 madeira", price: 500, currency: "gold", gives: { wood: 5e3 }, category: "resources" },
  wood_medium: { name: "Carga de Madeira", icon: "\u{1FAB5}", desc: "+25.000 madeira", price: 2e3, currency: "gold", gives: { wood: 25e3 }, category: "resources" },
  wood_large: { name: "Estoque Real", icon: "\u{1FAB5}", desc: "+150.000 madeira", price: 1e4, currency: "gold", gives: { wood: 15e4 }, category: "resources" },
  stone_small: { name: "Saco de Pedra", icon: "\u{1FAA8}", desc: "+5.000 pedra", price: 500, currency: "gold", gives: { stone: 5e3 }, category: "resources" },
  stone_medium: { name: "Carga de Pedra", icon: "\u{1FAA8}", desc: "+25.000 pedra", price: 2e3, currency: "gold", gives: { stone: 25e3 }, category: "resources" },
  stone_large: { name: "Reserva de Pedra", icon: "\u{1FAA8}", desc: "+150.000 pedra", price: 1e4, currency: "gold", gives: { stone: 15e4 }, category: "resources" },
  iron_small: { name: "Saco de Ferro", icon: "\u26D3\uFE0F", desc: "+5.000 ferro", price: 500, currency: "gold", gives: { iron: 5e3 }, category: "resources" },
  iron_medium: { name: "Carga de Ferro", icon: "\u26D3\uFE0F", desc: "+25.000 ferro", price: 2e3, currency: "gold", gives: { iron: 25e3 }, category: "resources" },
  iron_large: { name: "Reserva de Ferro", icon: "\u26D3\uFE0F", desc: "+150.000 ferro", price: 1e4, currency: "gold", gives: { iron: 15e4 }, category: "resources" },
  gold_small: { name: "Bolsa de Ouro", icon: "\u{1FA99}", desc: "+10.000 ouro", price: 100, currency: "gems", gives: { gold: 1e4 }, category: "resources" },
  gold_large: { name: "Ba\xFA de Ouro", icon: "\u{1FA99}", desc: "+100.000 ouro", price: 800, currency: "gems", gives: { gold: 1e5 }, category: "resources" },
  acc_5min: { name: "Acelerador 5 min", icon: "\u26A1", desc: "Item de acelera\xE7\xE3o de constru\xE7\xE3o", price: 20, currency: "gems", gives: { acc_5min: 1 }, category: "accelerators" },
  acc_1h: { name: "Acelerador 1 hora", icon: "\u26A1", desc: "Item de acelera\xE7\xE3o de constru\xE7\xE3o", price: 50, currency: "gems", gives: { acc_1h: 1 }, category: "accelerators" },
  acc_8h: { name: "Acelerador 8 horas", icon: "\u26A1", desc: "Item de acelera\xE7\xE3o de constru\xE7\xE3o", price: 200, currency: "gems", gives: { acc_8h: 1 }, category: "accelerators" },
  acc_1d: { name: "Acelerador 1 dia", icon: "\u26A1", desc: "Item de acelera\xE7\xE3o de constru\xE7\xE3o", price: 400, currency: "gems", gives: { acc_1d: 1 }, category: "accelerators" },
  train_1h: { name: "Acelerador de Treino 1h", icon: "\u2694\uFE0F", desc: "Item de acelera\xE7\xE3o de treinamento", price: 60, currency: "gems", gives: { train_1h: 1 }, category: "accelerators" },
  train_8h: { name: "Acelerador de Treino 8h", icon: "\u2694\uFE0F", desc: "Item de acelera\xE7\xE3o de treinamento", price: 250, currency: "gems", gives: { train_8h: 1 }, category: "accelerators" },
  res_1h: { name: "Acelerador de Pesquisa 1h", icon: "\u{1F52C}", desc: "Item de acelera\xE7\xE3o de pesquisa", price: 70, currency: "gems", gives: { res_1h: 1 }, category: "accelerators" },
  res_8h: { name: "Acelerador de Pesquisa 8h", icon: "\u{1F52C}", desc: "Item de acelera\xE7\xE3o de pesquisa", price: 280, currency: "gems", gives: { res_8h: 1 }, category: "accelerators" },
  teleport_scroll: { name: "Pergaminho de Teletransporte", icon: "\u{1F300}", desc: "Move seu castelo (com a skin) para outro ponto do mapa. Cooldown de 24h.", price: 200, currency: "gems", gives: { teleport_scroll: 1 }, category: "special" },
  shield_8h: { name: "Escudo 8 horas", icon: "\u{1F6E1}\uFE0F", desc: "Item de prote\xE7\xE3o para o reino", price: 300, currency: "gems", gives: { shield_8h: 1 }, category: "special" },
  shield_3d: { name: "Escudo 3 dias", icon: "\u{1F6E1}\uFE0F", desc: "Item de prote\xE7\xE3o para o reino", price: 1e3, currency: "gems", gives: { shield_3d: 1 }, category: "special" },
  hero_exp: { name: "Livro de EXP", icon: "\u{1F4D6}", desc: "+10.000 EXP para her\xF3i", price: 200, currency: "gems", gives: { hero_exp: 1 }, category: "special" },
  pack_starter: { name: "Pacote Iniciante", icon: "\u{1F381}", desc: "50k comida + 50k madeira + 10 aceleradores de 1h", price: 500, currency: "gems", gives: { food: 5e4, wood: 5e4, acc_1h: 10 }, category: "packages", originalPrice: 800 },
  pack_war: { name: "Pacote Guerra", icon: "\u2694\uFE0F", desc: "100k comida + aceleradores de treino e constru\xE7\xE3o", price: 1500, currency: "gems", gives: { food: 1e5, train_1h: 20, acc_1h: 10 }, category: "packages", originalPrice: 2500 },
  pack_legend: { name: "Pacote Lend\xE1rio", icon: "\u{1F451}", desc: "500k comida + 500k madeira + aceleradores + escudos + livros", price: 5e3, currency: "gems", gives: { food: 5e5, wood: 5e5, acc_1d: 20, shield_8h: 10, hero_exp: 5 }, category: "packages", originalPrice: 9e3 },
  ovo_dragao_azul: { name: "Ovo de Dragão Azul", icon: "\u{1F95A}", desc: "Choca um dragão azul no Ninho (1 min)", price: 300, currency: "gems", gives: { ovo_dragao_azul: 1 }, category: "special" },
  ovo_dragao_roxo: { name: "Ovo de Dragão Roxo", icon: "\u{1F95A}", desc: "Choca um dragão roxo no Ninho (1 h)", price: 900, currency: "gems", gives: { ovo_dragao_roxo: 1 }, category: "special" },
  teleport_scroll: { name: "Pergaminho de Teletransporte", icon: "\u{1F4DC}", desc: "Muda o castelo de lugar no mapa mundial", price: 200, currency: "gems", gives: { teleport_scroll: 1 }, category: "special" }
};
var MERCHANT_POOL = [
  { id: "food_large", stock: 3, discount: 0.7 },
  { id: "wood_large", stock: 3, discount: 0.7 },
  { id: "acc_1d", stock: 5, discount: 0.6 },
  { id: "acc_8h", stock: 5, discount: 0.65 },
  { id: "train_8h", stock: 5, discount: 0.65 },
  { id: "res_8h", stock: 3, discount: 0.7 },
  { id: "shield_3d", stock: 2, discount: 0.6 },
  { id: "hero_exp", stock: 5, discount: 0.75 },
  { id: "pack_war", stock: 1, discount: 0.8 },
  { id: "gold_large", stock: 2, discount: 0.5 },
  { id: "pack_starter", stock: 2, discount: 0.7 },
  { id: "food_medium", stock: 4, discount: 0.65 }
];
var SHOP_CYCLE_MS = 8 * 60 * 60 * 1e3;
var MERCHANT_EXCHANGE_POOL = [
  { id: "wood_acc_5min", name: "Madeira por acelera\xE7\xE3o", description: "Troque madeira excedente por 5 minutos de constru\xE7\xE3o.", costs: { wood: 2500 }, reward: { item: "acc_5min", quantity: 1 }, stock: 5 },
  { id: "stone_acc_5min", name: "Pedra por acelera\xE7\xE3o", description: "Troque pedra por 5 minutos de constru\xE7\xE3o.", costs: { stone: 2e3 }, reward: { item: "acc_5min", quantity: 1 }, stock: 5 },
  { id: "food_train_1h", name: "Provis\xF5es de recrutamento", description: "Troque comida por 1 hora de acelera\xE7\xE3o de treino.", costs: { food: 12e3 }, reward: { item: "train_1h", quantity: 1 }, stock: 3 },
  { id: "iron_train_1h", name: "Ferro de guerra", description: "Troque ferro por 1 hora de acelera\xE7\xE3o de treino.", costs: { iron: 900 }, reward: { item: "train_1h", quantity: 1 }, stock: 3 },
  { id: "wood_stone_build_1h", name: "Materiais de constru\xE7\xE3o", description: "Troque madeira e pedra por 1 hora de constru\xE7\xE3o.", costs: { wood: 9e3, stone: 5e3 }, reward: { item: "acc_1h", quantity: 1 }, stock: 2 },
  { id: "iron_stone_research_1h", name: "Materiais de pesquisa", description: "Troque ferro e pedra por 1 hora de pesquisa.", costs: { iron: 1200, stone: 3e3 }, reward: { item: "res_1h", quantity: 1 }, stock: 2 },
  { id: "mixed_build_8h", name: "Contrato de fortifica\xE7\xE3o", description: "Grande troca por 8 horas de constru\xE7\xE3o.", costs: { wood: 45e3, stone: 3e4, iron: 5e3 }, reward: { item: "acc_8h", quantity: 1 }, stock: 1 },
  { id: "gold_research_8h", name: "Tratado dos estudiosos", description: "Troque ouro por 8 horas de pesquisa.", costs: { gold: 12e3 }, reward: { item: "res_8h", quantity: 1 }, stock: 1 }
];
var HERO_FRAGMENT_SHOP = {
  white: { quantity: 5, costs: { gold: 1800, food: 2500 }, stock: 2 },
  blue: { quantity: 5, costs: { gold: 5200, food: 7e3 }, stock: 2 },
  purple: { quantity: 5, costs: { gold: 14500, food: 18e3 }, stock: 1 },
  gold: { quantity: 5, costs: { gold: 42e3, food: 36e3 }, stock: 1 }
};
function rotatingPick(pool, cycle, count) {
  const values = [...pool], seed = cycle * 2246822519 + 3266489917 >>> 0;
  let x = seed || 1;
  const rand = () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
  for (let i = values.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [values[i], values[j]] = [values[j], values[i]];
  }
  return values.slice(0, count);
}
function merchantExchangeOffers(cycle) {
  return rotatingPick(MERCHANT_EXCHANGE_POOL, cycle, 6);
}
async function getHeroShopState(env, kingdomId, cycle = merchantCycle()) {
  const [heroes, stocks] = await env.DB.batch([
    env.DB.prepare("SELECT hero_key,rarity,stars,fragments FROM hero_inventory WHERE kingdom_id=? ORDER BY rarity DESC,hero_key").bind(kingdomId),
    env.DB.prepare("SELECT item_id,stock FROM merchant_stock WHERE kingdom_id=? AND cycle_id=? AND item_id LIKE 'hero_frag_%'").bind(kingdomId, cycle)
  ]);
  const stock = Object.fromEntries((stocks.results || []).map((row) => [row.item_id, Number(row.stock) || 0]));
  const offers = (heroes.results || []).map((hero) => {
    const rule = HERO_FRAGMENT_SHOP[hero.rarity];
    if (!rule) return null;
    const itemId = "hero_frag_" + hero.hero_key;
    return { id: itemId, heroKey: hero.hero_key, name: HERO_TEMPLATES[hero.hero_key]?.name || hero.hero_key, rarity: hero.rarity, stars: Number(hero.stars) || 1, fragments: Number(hero.fragments) || 0, quantity: rule.quantity, costs: rule.costs, stock: stock[itemId] ?? rule.stock, description: "Fragmentos para evoluir este her\xF3i. A compra s\xF3 aparece para her\xF3is j\xE1 recrutados." };
  }).filter(Boolean);
  return { cycle, refreshAt: (cycle + 1) * SHOP_CYCLE_MS, offers };
}
function merchantCycle(now = Date.now()) {
  return Math.floor(now / SHOP_CYCLE_MS);
}
function merchantRotationError(body, cycle) {
  if (body.cycle === void 0 || body.cycle === cycle) return null;
  return json5({ error: "A caravana renovou as ofertas. Confira os pre\xE7os e o estoque da nova rota\xE7\xE3o.", code: "MERCHANT_ROTATION_CHANGED" }, 409);
}
function merchantOffers(cycle) {
  const pool = [...MERCHANT_POOL], seed = cycle * 2654435761 >>> 0;
  let x = seed || 1;
  const rand = () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 8).map((o) => ({ id: o.id, stock: o.stock, discount: Math.round((1 - o.discount) * 100), price: Math.max(1, Math.floor(SHOP_ITEMS[o.id].price * o.discount)) }));
}
async function getShopState(env, kingdomId) {
  const serverTime = Date.now(), cycle = merchantCycle(serverTime), offers = merchantOffers(cycle), exchanges = merchantExchangeOffers(cycle);
  const [rows2, inventory] = await env.DB.batch([
    env.DB.prepare("SELECT item_id,stock FROM merchant_stock WHERE kingdom_id=? AND cycle_id=?").bind(kingdomId, cycle),
    env.DB.prepare("SELECT item_id,quantity FROM shop_inventory WHERE kingdom_id=? AND quantity>0 ORDER BY item_id").bind(kingdomId)
  ]);
  const stock = Object.fromEntries((rows2.results || []).map((r) => [r.item_id, r.stock]));
  return {
    cycle,
    serverTime,
    refreshAt: (cycle + 1) * SHOP_CYCLE_MS,
    offers: offers.map((o) => ({ ...SHOP_ITEMS[o.id], id: o.id, price: o.price, discount: o.discount, stock: stock[o.id] ?? o.stock, originalPrice: SHOP_ITEMS[o.id].price })),
    exchangeOffers: exchanges.map((o) => ({ ...o, stock: stock[o.id] ?? o.stock, rewardName: SHOP_ITEMS[o.reward.item]?.name || o.reward.item })),
    items: SHOP_ITEMS,
    inventory: inventory.results || [],
    castleShield: await castleShieldState(env, kingdomId)
  };
}
function rollHeroRarity() {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296 * 100;
  let cumulative = 0;
  for (const [rarity, percentage] of Object.entries(HERO_SUMMON_RARITY_ODDS)) {
    cumulative += percentage;
    if (n < cumulative) return rarity;
  }
  return "gold";
}
function heroExperience(level3, experience, gained, cap) {
  let xp = experience + gained;
  while (level3 < cap && xp >= level3 * 50) {
    xp -= level3 * 50;
    level3++;
  }
  return { level: level3, experience: xp, gained };
}
var TROOP_CAPACITY_PER_BARRACKS_LEVEL = 500;
var UNITS = {
  militia: { label: "Mil\xEDcia", food: 12, wood: 2, iron: 0, power: 2 },
  swordsman: { label: "Espadachim", food: 22, wood: 4, iron: 3, power: 5 },
  spearman: { label: "Lanceiro", food: 18, wood: 5, iron: 2, power: 4 },
  archer: { label: "Arqueiro", food: 20, wood: 7, iron: 1, power: 5 },
  cavalry: { label: "Cavalaria", food: 35, wood: 8, iron: 8, power: 9 },
  knight: { label: "Cavaleiro", food: 50, wood: 10, iron: 15, power: 14 },
  mage: { label: "Mago", food: 42, wood: 18, iron: 10, power: 12 },
  crossbowman: { label: "Besteiro", food: 28, wood: 9, iron: 5, power: 7 },
  catapult: { label: "Catapulta", food: 70, wood: 45, iron: 20, power: 22 },
  ram: { label: "Ar\xEDete", food: 60, wood: 55, iron: 18, power: 20 },
  trebuchet: { label: "Trabuco", food: 90, wood: 75, iron: 30, power: 30 }
};
var TRAINING_FACILITIES = Object.freeze({
  militia: "barracks",
  swordsman: "barracks",
  spearman: "barracks",
  archer: "archery_range",
  crossbowman: "archery_range",
  cavalry: "stable",
  knight: "stable",
  mage: "academy",
  catapult: "siege_workshop",
  ram: "siege_workshop",
  trebuchet: "siege_workshop"
});
var TRAINING_OPTIONS = Object.fromEntries(Object.entries(UNITS).map(([unit, { food, wood, iron }]) => [
  unit,
  { building: TRAINING_FACILITIES[unit], cost: { food, wood, iron } }
]));
function nubankPixKey(env) {
  const key = String(env.NUBANK_PIX_KEY || "").trim().replace(/[.\-\s]/g, "");
  if (!/^\d{11}$/.test(key) || /^(\d)\1{10}$/.test(key)) return null;
  const digits = [...key].map(Number);
  for (const size2 of [9, 10]) {
    const sum = digits.slice(0, size2).reduce((acc, digit, index) => acc + digit * (size2 + 1 - index), 0);
    const mod = sum * 10 % 11;
    if ((mod === 10 ? 0 : mod) !== digits[size2]) return null;
  }
  return key;
}
function nubankPixReady(env) {
  return env.NUBANK_PIX_ENABLED === "true" && env.NUBANK_PIX_RECEIVER_VERIFIED === "true" && Boolean(nubankPixKey(env));
}
function json5(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin", "X-Frame-Options": "DENY", "Cache-Control": "no-store", ...extraHeaders } });
}
function b64url(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
async function sign(payload, secret) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const body = b64url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return body + "." + b64url(sig);
}
async function verify(token, secret) {
  try {
    if (typeof token !== "string" || token.length > 4096) return false;
    const parts = token.split(".");
    if (parts.length !== 2 || parts.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))) return false;
    const [body, signature] = parts;
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    const bytes = Uint8Array.from(atob(signature.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    if (!await crypto.subtle.verify("HMAC", key, bytes, new TextEncoder().encode(body))) return false;
    const payload = JSON.parse(atob(body.replace(/-/g, "+").replace(/_/g, "/")));
    return payload.exp > Math.floor(Date.now() / 1e3) ? payload : false;
  } catch {
    return false;
  }
}
async function rateLimitDecision(env, scope, identity, limit, windowSeconds) {
  if (!env.DB || !env.SESSION_SECRET) return json5({ error: "Prote\xE7\xE3o temporariamente indispon\xEDvel." }, 503);
  try {
    const result = await consumeRateLimit({ db: env.DB, secret: env.SESSION_SECRET, scope, identity, limit, windowSeconds });
    if (result.allowed) return null;
    return json5({ error: "Muitas tentativas. Aguarde antes de tentar novamente." }, 429, { "Retry-After": String(result.retryAfterSeconds) });
  } catch (error) {
    console.error("rate_limit_unavailable", String(error?.message || error));
    return json5({ error: "Prote\xE7\xE3o temporariamente indispon\xEDvel." }, 503);
  }
}
async function readBody(request, maxBytes = 32768) {
  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (declaredLength > maxBytes) return { __bodyError: "payload_too_large" };
  if (!request.body) return {};
  const reader = request.body.getReader(), chunks = [];
  let total = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      total += part.value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return { __bodyError: "payload_too_large" };
      }
      chunks.push(part.value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { __bodyError: "invalid_json" };
    return parsed;
  } catch {
    return { __bodyError: "invalid_json" };
  }
}
async function sessionVersionForPlayer(env, playerId) {
  const row = await env.DB.prepare(
    "SELECT COALESCE(a.session_version,g.session_version) AS version FROM players p LEFT JOIN player_accounts a ON a.player_id=p.id LEFT JOIN google_account_links g ON g.player_id=p.id WHERE p.player_id=?"
  ).bind(playerId).first();
  if (!row) return null;
  return row?.version ?? void 0;
}
async function gameIdentity(request, env) {
  const header = request.headers.get("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const p = env.SESSION_SECRET ? await verify(token, env.SESSION_SECRET) : false;
  if (!p || p.scope !== "game" || !p.sub) return null;
  const version = await sessionVersionForPlayer(env, String(p.sub));
  if (version === null) return null;
  if (version !== void 0) {
    if (!Number.isSafeInteger(p.av) || p.av !== Number(version)) return null;
  } else if (p.av !== void 0) return null;
  return String(p.sub);
}
var WORLD_RESOURCE_SITES = [
  ["forest_east", "Bosque Antigo", "forest", 18, 12, "wood"],
  ["forest_west", "Bosque Nebuloso", "forest", -22, 8, "wood"],
  ["golden_fields", "Campos Dourados", "plains", 12, -24, "food"],
  ["fertile_vale", "Vale F\xE9rtil", "plains", -18, -20, "food"],
  ["north_quarry", "Pedreira do Norte", "mountain", 30, 18, "stone"],
  ["grey_rock", "Rochedo Cinzento", "mountain", -32, -14, "stone"],
  ["iron_vein", "Veio de Ferro", "mountain", 34, -25, "iron"],
  ["old_mine", "Mina Abandonada", "mountain", -35, 28, "iron"]
];
var CASTLE_MIN_SPACING = 8;
var castlePositionClear = (region) => `NOT EXISTS(SELECT 1 FROM kingdoms k WHERE k.map_region=${region} AND k.map_x>pos.x-${CASTLE_MIN_SPACING} AND k.map_x<pos.x+${CASTLE_MIN_SPACING} AND k.map_z>pos.z-${CASTLE_MIN_SPACING} AND k.map_z<pos.z+${CASTLE_MIN_SPACING})`;
async function ensureKingdom(env, playerId) {
  const actionId = crypto.randomUUID();
  const guard = "EXISTS(SELECT 1 FROM kingdom_events e WHERE e.kingdom_id=k.id AND e.event_type='__internal_action_guard' AND e.payload_json=?)";
  const fresh = " FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=? AND " + guard;
  const seed = (sql, ...params) => env.DB.prepare(sql + fresh).bind(...params, playerId, actionId);
  await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO players(player_id,name,gems) VALUES(?,?,?)").bind(playerId, "Lorde de Clash of Izzy", 50),
    // A região e a posição são reservadas no mesmo INSERT para evitar
    // dois castelos na mesma coordenada. Nunca remapear reinos antigos.
    env.DB.prepare(
      canonicalWorldEnabled(env) ? (
        // Scan a bounded window of future slots inside the atomic foundation batch.
        // Realm 1 is the canonical destination for new canonical-world players. Legacy regions
        // and existing castles remain untouched until a separately audited migration.
        "WITH RECURSIVE candidates(slot) AS (SELECT COALESCE(MAX(map_slot)+1,0) FROM kingdoms WHERE map_region=1 UNION ALL SELECT slot+1 FROM candidates WHERE slot<(SELECT COALESCE(MAX(map_slot)+128,127) FROM kingdoms WHERE map_region=1)), positions AS (SELECT slot,((slot%20)-10)*5 AS x,(CAST(slot/20 AS INTEGER)-10)*5 AS z FROM candidates), reserved(x,z,clearance) AS (VALUES(0,0,10)," + WORLD_RESOURCE_SITES.map((site) => `(${site[3]},${site[4]},5)`).join(",") + "), next_slot AS (SELECT pos.slot,pos.x,pos.z FROM positions pos WHERE " + castlePositionClear("1") + " AND NOT EXISTS(SELECT 1 FROM world_territories t WHERE t.map_region=1 AND t.x>pos.x-5 AND t.x<pos.x+5 AND t.z>pos.z-5 AND t.z<pos.z+5) AND NOT EXISTS(SELECT 1 FROM resource_nodes n WHERE n.map_x>pos.x-5 AND n.map_x<pos.x+5 AND n.map_y>pos.z-5 AND n.map_y<pos.z+5) AND NOT EXISTS(SELECT 1 FROM world_monsters m WHERE m.map_region=1 AND m.x>pos.x-5 AND m.x<pos.x+5 AND m.z>pos.z-5 AND m.z<pos.z+5) AND NOT EXISTS(SELECT 1 FROM reserved p WHERE ABS(p.x-pos.x)<p.clearance AND ABS(p.z-pos.z)<p.clearance) ORDER BY pos.slot LIMIT 1), frontier(row_number) AS (SELECT CAST(MAX(COALESCE((SELECT MAX(map_z) FROM kingdoms WHERE map_region=1),0)+" + CASTLE_MIN_SPACING + ",COALESCE((SELECT MAX(z) FROM world_territories WHERE map_region=1),0)+5,COALESCE((SELECT MAX(map_y) FROM resource_nodes),0)+5,COALESCE((SELECT MAX(z) FROM world_monsters WHERE map_region=1),0)+5,(SELECT MAX(z+clearance) FROM reserved),(SELECT MAX(z) FROM positions))/5 AS INTEGER)+11 WHERE NOT EXISTS(SELECT 1 FROM next_slot)), chosen AS (SELECT slot,x,z FROM next_slot UNION ALL SELECT row_number*20,-50,(row_number-10)*5 FROM frontier) INSERT INTO kingdoms(player_id,kingdom_name,food,wood,stone,iron,gold,last_production_at,map_region,map_slot,map_x,map_z) SELECT p.id,?,?,?,?,?,?,?,1,slot,x,z FROM chosen CROSS JOIN players p WHERE p.player_id=? AND NOT EXISTS(SELECT 1 FROM kingdoms WHERE player_id=p.id)"
      ) : (
        // Keep legacy realm routing, but do not create new spacing violations
        // while canonical gameplay is disabled or being staged for promotion.
        "WITH RECURSIVE destination AS (SELECT MAX(COALESCE((SELECT MAX(realm_id) FROM realm_openings),1),CASE WHEN (SELECT COUNT(*) FROM kingdoms)>2000 THEN 3 WHEN (SELECT COUNT(*) FROM kingdoms)>1000 THEN 2 ELSE 1 END) AS realm_id), start AS (SELECT realm_id,MAX(0,COALESCE((SELECT MAX(map_slot)+1 FROM kingdoms WHERE map_region=destination.realm_id),0)) AS slot FROM destination), candidates(realm_id,slot,offset) AS (SELECT realm_id,slot,0 FROM start UNION ALL SELECT realm_id,slot+1,offset+1 FROM candidates WHERE offset<127), positions AS (SELECT realm_id,slot,((slot%20)-10)*5 AS x,(CAST(slot/20 AS INTEGER)-10)*5 AS z FROM candidates), next_slot AS (SELECT pos.realm_id,pos.slot,pos.x,pos.z FROM positions pos WHERE " + castlePositionClear("pos.realm_id") + " ORDER BY pos.slot LIMIT 1), frontier AS (SELECT d.realm_id,CAST(MAX((SELECT MAX(z) FROM positions),COALESCE((SELECT MAX(map_z) FROM kingdoms WHERE map_region=d.realm_id),0)+" + CASTLE_MIN_SPACING + ")/5 AS INTEGER)+11 AS row_number FROM destination d WHERE NOT EXISTS(SELECT 1 FROM next_slot)), chosen AS (SELECT realm_id,slot,x,z FROM next_slot UNION ALL SELECT realm_id,row_number*20,-50,(row_number-10)*5 FROM frontier) INSERT INTO kingdoms(player_id,kingdom_name,food,wood,stone,iron,gold,last_production_at,map_region,map_slot,map_x,map_z) SELECT p.id,?,?,?,?,?,?,?,realm_id,slot,x,z FROM chosen CROSS JOIN players p WHERE p.player_id=? AND NOT EXISTS(SELECT 1 FROM kingdoms WHERE player_id=p.id)"
      )
      // Credit the welcome letter as part of the new kingdom, never on re-entry.
    ).bind("Reino de Clash of Izzy", 5e3 + 1e3, 5e3 + 500, 3e3, 1e3, 1e3, (/* @__PURE__ */ new Date()).toISOString(), playerId),
    env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT k.id,'__internal_action_guard',? FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=? AND changes()=1").bind(actionId, playerId),
    ...Object.keys(BUILDINGS).map((key, i) => seed("INSERT INTO kingdom_buildings(kingdom_id,building_type,level,position_x,position_z) SELECT k.id,?,1,?,?", key, (i % 4 - 1.5) * 7, Math.floor(i / 4) * 7 - 7)),
    ...Object.keys(UNITS).map((key) => seed("INSERT OR IGNORE INTO army_units(kingdom_id,unit_type,tier,quantity) SELECT k.id,?,1,?", key, key === "militia" ? 30 : 0)),
    seed("INSERT INTO heroes(kingdom_id,hero_key,hero_name,rarity) SELECT k.id,'kael_sunwarden','Kael, Guardi\xE3o do Sol','rare'"),
    seed("INSERT INTO dragons(kingdom_id,dragon_key,dragon_name) SELECT k.id,'ember_wyrm','Brasa'"),
    seed("INSERT INTO kingdom_dragons(kingdom_id,dragon_key,source) SELECT k.id,'ember_wyrm','starter'"),
    seed("INSERT INTO kingdom_mailbox(kingdom_id,source_key,title,body,reward_key,claimed_at,read_at) SELECT k.id,'welcome:v1','Boas-vindas ao Clash of Izzy','Foram entregues automaticamente 1.000 de comida e 500 de madeira ao seu reino.','welcome_v1',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP"),
    env.DB.prepare("INSERT INTO kingdom_pets(kingdom_id,pet_id,level,experience,is_active) SELECT k.id,'pet_raven',1,0,1" + fresh + " AND EXISTS(SELECT 1 FROM pet_catalog WHERE id='pet_raven' AND active=1)").bind(playerId, actionId),
    // Marcos permanentes: mais de 1000 reinos liberam o mapa 2; mais de 2000
    // liberam o mapa 3 (limite do mapa 3 é PROPOSTA provisória, pendente de
    // confirmação do Jorge antes de ir para produção).
    env.DB.prepare("INSERT OR IGNORE INTO realm_openings(realm_id) SELECT 2 WHERE (SELECT COUNT(*) FROM kingdoms)>1000"),
    env.DB.prepare("INSERT OR IGNORE INTO realm_openings(realm_id) SELECT 3 WHERE (SELECT COUNT(*) FROM kingdoms)>2000"),
    env.DB.prepare("INSERT OR IGNORE INTO world_territories(territory_key,name,terrain,x,z,level,resource_type,resource_rate,territory_kind,map_region,shield_until) SELECT 'royal_throne_'||realm_id,'Trono Imperial de Clash of Izzy','royal',0,0,30,NULL,0,'resource',realm_id,datetime(unlocked_at,'+60 days') FROM realm_openings"),
    env.DB.prepare("INSERT OR IGNORE INTO realm_thrones(realm_id,territory_id,shield_until) SELECT r.realm_id,t.id,datetime(r.unlocked_at,'+60 days') FROM realm_openings r JOIN world_territories t ON t.territory_key='royal_throne_'||r.realm_id AND t.map_region=r.realm_id"),
    seed("INSERT INTO world_territories(territory_key,name,terrain,x,z,owner_kingdom_id,level,resource_type,resource_rate,territory_kind,map_region) SELECT 'kingdom_castle_'||k.id,'Castelo de '||k.kingdom_name,'plains',k.map_x,k.map_z,k.id,k.castle_level,'castle',0,'castle',k.map_region"),
    env.DB.prepare("DELETE FROM kingdom_events WHERE event_type='__internal_action_guard' AND payload_json=? AND kingdom_id=(SELECT k.id FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?)").bind(actionId, playerId)
  ]);
  const k = await env.DB.prepare("SELECT k.id FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?").bind(playerId).first();
  if (!k) throw new Error("N\xE3o foi poss\xEDvel reservar o castelo");
  const kingdom = await env.DB.prepare("SELECT id,kingdom_name,castle_level,map_x,map_z,map_region FROM kingdoms WHERE id=?").bind(k.id).first();
  await env.DB.prepare(
    "INSERT OR IGNORE INTO world_territories(territory_key,name,terrain,x,z,owner_kingdom_id,level,resource_type,resource_rate,territory_kind,map_region) VALUES(?,?,'plains',?,?,?,?,'castle',0,'castle',?)"
  ).bind("kingdom_castle_" + k.id, "Castelo de " + (kingdom?.kingdom_name || "Clash of Izzy"), kingdom?.map_x || 0, kingdom?.map_z || 0, k.id, kingdom?.castle_level || 1, Number(kingdom?.map_region) || 1).run();
  await recalculateKingdomStats(env, k.id);
  await recalculateKingdomPower(env, k.id);
  return k.id;
}
async function scaleKingdomQueueDurationSeconds(env, kingdomId, baseSeconds, queueType, valhallaMultipliers) {
  const seasonal0 = scaleValhallaDurationSeconds(baseSeconds, valhallaMultipliers);
  let seasonal = seasonal0;
  try {
    const slot = queueType === "construction" ? "armor" : queueType === "research" ? "helmet" : queueType === "training" ? "accessory" : null;
    if (slot) {
      const row = await env.DB.prepare("SELECT MAX(ke.enhancement) AS plus FROM kingdom_equipment ke JOIN hero_equipment he ON he.item_key=ke.item_key JOIN heroes h ON h.id=he.hero_id JOIN hero_inventory hi ON hi.kingdom_id=h.kingdom_id AND hi.hero_key=h.hero_key WHERE ke.kingdom_id=? AND he.slot=? AND ke.is_locked=0 ORDER BY hi.level DESC, hi.stars DESC LIMIT 1").bind(kingdomId, slot).first();
      const pct = Math.min(10, Math.max(0, Number(row?.plus) || 0) * 0.3);
      if (pct > 0) seasonal = Math.max(5, Math.floor(seasonal0 / (1 + pct / 100)));
    }
  } catch (e) { seasonal = seasonal0; }
  if (queueType !== "construction") {
    const key = queueType === "research" ? "scholarship" : queueType === "training" ? "conscription" : null;
    if (!key || !scienceEnabled(env)) return seasonal;
    const tech = await env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key=?").bind(kingdomId, key).first();
    return scienceDuration(seasonal, key, tech?.level);
  }
  const buffs = await getValhallaBuffMultipliers(env, kingdomId);
  return Math.max(10, Math.floor(seasonal / Math.max(1, buffs.buildSpeed)));
}
async function recalculateKingdomStats(env, kingdomId) {
  const reads = await env.DB.batch([
    env.DB.prepare("SELECT food,wood,stone,iron,gold,wall_hp,castle_level FROM kingdoms WHERE id=?").bind(kingdomId),
    env.DB.prepare("SELECT building_type,level FROM kingdom_buildings WHERE kingdom_id=?").bind(kingdomId)
  ]);
  const kingdom = reads[0]?.results?.[0] || null;
  const rows2 = reads[1];
  if (!kingdom) return null;
  const levels = Object.fromEntries((rows2.results || []).map((row) => [row.building_type, Math.max(0, Number(row.level) || 0)]));
  const warehouse = levels.warehouse || 1;
  const capacities = {
    food: 5e4 + warehouse * 2e4 + (levels.farm || 1) * 1500,
    wood: 5e4 + warehouse * 2e4 + (levels.lumber_mill || 1) * 1500,
    stone: 3e4 + warehouse * 12e3 + (levels.quarry || 1) * 1e3,
    iron: 25e3 + warehouse * 12e3 + (levels.iron_mine || 1) * 750,
    gold: 2e4 + warehouse * 8e3 + (levels.market || 1) * 500
  };
  const wallMax = 5e3 + (levels.wall || 1) * 5e3;
  let defense = 50 + (levels.wall || 1) * 40 + (levels.watchtower || 0) * 50 + (Number(kingdom.castle_level) || 1) * 10;
  if (advanced4xEnabled(env)) {
    const defenseRows = await env.DB.prepare("SELECT defense_type,level FROM city_defenses WHERE kingdom_id=?").bind(kingdomId).all();
    defense += Math.floor(defensePowerFromRows(defenseRows.results || []) * towerHeroMultiplier(await assigned4xHeroLevel(env, kingdomId, "defense:tower")));
  }
  await env.DB.prepare(
    "UPDATE kingdoms SET food_capacity=MAX(?,food),wood_capacity=MAX(?,wood),stone_capacity=MAX(?,stone),iron_capacity=MAX(?,iron),gold_capacity=MAX(?,gold),wall_max_hp=?,wall_hp=MIN(wall_hp,?),defense_power=? WHERE id=?"
  ).bind(capacities.food, capacities.wood, capacities.stone, capacities.iron, capacities.gold, wallMax, wallMax, defense, kingdomId).run();
  return { capacities, wallMax, defense };
}
async function recalculateKingdomPower(env, kingdomId) {
  const reads = await env.DB.batch([
    env.DB.prepare("SELECT building_type,level FROM kingdom_buildings WHERE kingdom_id=?").bind(kingdomId),
    env.DB.prepare("SELECT unit_type,tier,quantity FROM army_units WHERE kingdom_id=?").bind(kingdomId),
    env.DB.prepare("SELECT research_key,level FROM research WHERE kingdom_id=?").bind(kingdomId),
    env.DB.prepare("SELECT level FROM heroes WHERE kingdom_id=?").bind(kingdomId),
    env.DB.prepare("SELECT level FROM dragons WHERE kingdom_id=?").bind(kingdomId),
    env.DB.prepare("SELECT prestige FROM kingdoms WHERE id=?").bind(kingdomId)
  ]);
  const [buildings, troops, research, heroes] = reads;
  const dragon = reads[4]?.results?.[0] || null;
  const kingdom = reads[5]?.results?.[0] || null;
  const weights = { castle: 100, barracks: 30, farm: 10, quarry: 15, lumber_mill: 10, iron_mine: 15, market: 12, academy: 20, wall: 50, hospital: 15, watchtower: 25, stable: 30, archery_range: 25, siege_workshop: 40, embassy: 15, warehouse: 12 };
  const sources = { buildings: 0, troops: 0, research: 0, heroes: 0, dragons: (Number(dragon?.level) || 0) * 40, prestige: Math.max(0, Number(kingdom?.prestige) || 0) * 100, defenses: 0 };
  for (const row of buildings.results || []) sources.buildings += Math.pow(Number(row.level) || 0, 2) * (weights[row.building_type] || 10);
  for (const row of troops.results || []) sources.troops += (Number(row.quantity) || 0) * (Number(UNITS[row.unit_type]?.power) || 1) * Math.max(1, Math.min(19, Number(row.tier) || 1));
  for (const row of research.results || []) sources.research += (Number(row.level) || 0) * 20;
  for (const row of heroes.results || []) sources.heroes += (Number(row.level) || 0) * 25;
  if (advanced4xEnabled(env)) {
    const defenses = await env.DB.prepare("SELECT defense_type,level FROM city_defenses WHERE kingdom_id=?").bind(kingdomId).all();
    sources.defenses = Math.floor(defensePowerFromRows(defenses.results || []) * towerHeroMultiplier(await assigned4xHeroLevel(env, kingdomId, "defense:tower")));
  }
  const total = Math.max(0, Math.floor(Object.values(sources).reduce((sum, value) => sum + value, 0)));
  await env.DB.prepare("UPDATE kingdoms SET power=? WHERE id=?").bind(total, kingdomId).run();
  return { total, sources };
}
async function logKingdomAction(env, kingdomId, playerDbId, actionType, details) {
  try {
    await env.DB.prepare("INSERT INTO action_logs(kingdom_id,player_id,action_type,details_json) VALUES(?,?,?,?)").bind(kingdomId, playerDbId || null, actionType, JSON.stringify(details || {})).run();
  } catch (error) {
    console.warn("kingdom_action_log_failed", String(error?.message || error));
  }
}
async function applyProduction(env, kingdomId) {
  const row = await env.DB.prepare("SELECT * FROM kingdoms WHERE id=?").bind(kingdomId).first();
  if (!row) return;
  const now = Date.now(), last = Date.parse(row.last_production_at || row.updated_at || new Date(now).toISOString());
  const { elapsed, timestamp: productionTimestamp } = productionWindow(now, last);
  if (elapsed < 1) return;
  const b = await env.DB.prepare("SELECT building_type,level FROM kingdom_buildings WHERE kingdom_id=?").bind(kingdomId).all();
  const levels = Object.fromEntries((b.results || []).map((x) => [x.building_type, x.level]));
  const perHour = {
    wood: 8 * (levels.lumber_mill || 1),
    stone: 6 * (levels.quarry || 1),
    food: advanced4xEnabled(env) ? 0 : 12 * (levels.farm || 1),
    iron: 2 * (levels.iron_mine || 1),
    gold: 1.5 * (levels.market || 1)
  };
  await ensureEquipmentTables(env, kingdomId);
  const activeHero = await env.DB.prepare("SELECT h.id FROM heroes h JOIN hero_inventory hi ON hi.kingdom_id=h.kingdom_id AND hi.hero_key=h.hero_key WHERE h.kingdom_id=? ORDER BY hi.level DESC,hi.stars DESC,hi.hero_key,h.id LIMIT 1").bind(kingdomId).first();
  const [equippedRows, gearResearchRows] = await Promise.all([
    activeHero ? env.DB.prepare("SELECT ke.item_key,ke.level,ke.is_locked,ke.enhancement FROM kingdom_equipment ke JOIN hero_equipment he ON he.item_key=ke.item_key JOIN heroes h ON h.id=he.hero_id WHERE ke.kingdom_id=? AND he.hero_id=? AND h.kingdom_id=?").bind(kingdomId, activeHero.id, kingdomId).all() : Promise.resolve({ results: [] }),
    env.DB.prepare("SELECT research_key,level FROM research WHERE kingdom_id=? AND research_key IN ('gear_forging','gear_ward','gear_vitality','gear_logistics')").bind(kingdomId).all()
  ]);
  const equipmentProductionBonus = equipmentBonuses(equippedRows.results || [], gearResearchRows.results || []).resourcePercent / 100;
  const economy = scienceEnabled(env) ? await env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key='economy'").bind(kingdomId).first() : null;
  const economyMultiplier = 1 + Math.max(0, Math.min(30, Number(economy?.level) || 0)) / 100;
  const prestigeBonus = (1 + getCastleVipBonuses(row.prestige).productionPercent / 100) * (1 + equipmentProductionBonus) * economyMultiplier;
  const [valhallaMultipliers, valhallaBuffs, petBonuses] = await Promise.all([
    getValhallaMultipliers(env),
    getValhallaBuffMultipliers(env, kingdomId),
    getPetBonuses(env, kingdomId)
  ]);
  let previousRemainders = {};
  try {
    const parsed = JSON.parse(row.production_remainders || "{}");
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) previousRemainders = parsed;
  } catch {
  }
  const gains = {}, nextRemainders = {};
  const chainEnabled = advanced4xEnabled(env);
  const chainState = chainEnabled ? await ensureIntermediateResources(env, kingdomId) : null;
  let chainResult = null;
  const capacities = { food: Number(row.food_capacity) || 5e4, wood: Number(row.wood_capacity) || 5e4, stone: Number(row.stone_capacity) || 3e4, iron: Number(row.iron_capacity) || 25e3, gold: Number(row.gold_capacity) || 2e4 };
  for (const [key, rate] of Object.entries(perHour)) {
    const accumulated = rate * valhallaMultipliers.resource * valhallaBuffs.resourceProduction * petBonuses.resourceProductionMultiplier * prestigeBonus * elapsed + Math.max(0, Math.min(3599, Number(previousRemainders[key]) || 0));
    const produced = Math.floor(accumulated / 3600);
    const current = Math.max(0, Number(row[key]) || 0);
    gains[key] = Math.min(produced, Math.max(0, capacities[key] - current));
    nextRemainders[key] = gains[key] < produced ? 0 : accumulated - produced * 3600;
  }
  if (chainEnabled) {
    chainResult = calculateChainProduction({
      elapsedSeconds: elapsed,
      farmLevel: levels.farm || 1,
      millLevel: chainState.mill_level,
      bakeryLevel: chainState.bakery_level,
      millMultiplier: millHeroMultiplier(await assigned4xHeroLevel(env, kingdomId, "industry:mill")),
      wheat: chainState.wheat,
      flour: chainState.flour,
      foodFreeSpace: Math.max(0, capacities.food - Math.max(0, Number(row.food) || 0)),
      multiplier: valhallaMultipliers.resource * valhallaBuffs.resourceProduction * petBonuses.resourceProductionMultiplier * prestigeBonus,
      remainders: previousRemainders
    });
    gains.food = chainResult.food;
    Object.assign(nextRemainders, chainResult.remainders);
  }
  const productionUpdate = env.DB.prepare("UPDATE kingdoms SET food=food+?,wood=wood+?,stone=stone+?,iron=iron+?,gold=gold+?,last_production_at=?,production_remainders=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND COALESCE(last_production_at,'')=COALESCE(?, '')").bind(gains.food, gains.wood, gains.stone, gains.iron, gains.gold, productionTimestamp, JSON.stringify(nextRemainders), kingdomId, row.last_production_at ?? "");
  const ledgerRows = Object.entries(gains).filter(([, amount]) => amount > 0);
  const ledgerInsert = ledgerRows.length ? env.DB.prepare("INSERT INTO resource_ledger(kingdom_id,resource,amount,reason) " + ledgerRows.map(() => "SELECT ?,?,?,? WHERE changes()>0").join(" UNION ALL ")).bind(...ledgerRows.flatMap(([resource, amount]) => [kingdomId, resource, amount, "produ\xE7\xE3o autom\xE1tica"])) : null;
  const writes = [productionUpdate];
  if (chainEnabled) {
    writes.push(env.DB.prepare("UPDATE intermediate_resources SET wheat=?,flour=?,updated_at=CURRENT_TIMESTAMP WHERE kingdom_id=? AND changes()=1").bind(chainResult.wheat, chainResult.flour, kingdomId));
  }
  if (ledgerInsert) writes.push(ledgerInsert);
  await env.DB.batch(writes);
}
async function seedWorld(env, region = 1) {
  await env.DB.batch(WORLD_RESOURCE_SITES.map((n) => env.DB.prepare("INSERT OR IGNORE INTO world_territories(territory_key,name,terrain,x,z,resource_type,resource_rate,map_region) VALUES(?,?,?,?,?,?,?,?)").bind(n[0] + (region === 1 ? "" : "_realm_" + region), ...n.slice(1), 90, region)));
}
async function processMarches(env, kingdomId, batchSize = 50) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const beta = monsterHuntAccountingEnabled(env);
  const due = await env.DB.prepare("SELECT m.id,m.units_json,m.march_type,m.target_territory_id" + (beta ? ",h.monster_id,h.level AS hunt_level FROM marches m LEFT JOIN monster_hunt_marches h ON h.march_id=m.id" : " FROM marches m") + " WHERE m.kingdom_id=? AND m.status='marching' AND m.arrives_at<=? ORDER BY m.arrives_at,m.id LIMIT ?").bind(kingdomId, now, Math.max(1, Math.min(50, Math.floor(Number(batchSize) || 50)))).all();
  for (const m of due.results || []) {
    let units = {};
    try {
      units = JSON.parse(m.units_json || "{}");
    } catch {
    }
    const resolvedAt = (/* @__PURE__ */ new Date()).toISOString(), resolutionToken = crypto.randomUUID();
    const guard = "EXISTS(SELECT 1 FROM marches WHERE id=? AND kingdom_id=? AND status='completed' AND resolution_token=?)";
    const statements = [
      // A resolução inteira é uma transação D1. Se qualquer escrita falhar, o status e todas as recompensas voltam juntos.
      env.DB.prepare("UPDATE marches SET status='completed',resolved_at=?,resolution_token=? WHERE id=? AND kingdom_id=? AND status='marching' AND arrives_at<=?").bind(resolvedAt, resolutionToken, m.id, kingdomId, now)
    ];
    if (m.monster_id) {
      statements.push(...monsterHuntSettlement(env.DB, m, { kingdomId, token: resolutionToken, resolvedAt, guard }));
    }
    let pvpHandled = false;
    if (m.march_type === "attack" && !m.monster_id) {
      const target = await env.DB.prepare("SELECT t.id,t.territory_key,t.name,t.level,t.owner_kingdom_id,t.territory_kind,t.map_region FROM world_territories t JOIN kingdoms k ON k.id=? WHERE t.id=? AND t.map_region=COALESCE(NULLIF(k.map_region,0),1)").bind(kingdomId, m.target_territory_id).first();
      const army = coiArmyRows(units, UNITS);
      let simulatedWin = false, attackerPower = 0, defenderPower = 0, criticalHits = 0, losses = {}, battleLog = [], survivors = {}, replayData = {};
      if (target && target.territory_kind === "castle" && target.owner_kingdom_id && Number(target.owner_kingdom_id) !== Number(kingdomId) && army.length) {
        const pvp = await pvpCastleSettlement(env, { march: m, kingdomId, target, units, guard, guardArgs: [m.id, kingdomId, resolutionToken] });
        statements.push(...pvp.statements);
        pvpHandled = true;
      }
      if (target && target.territory_kind !== "castle" && target.territory_kind !== "throne" && !target.territory_key?.startsWith("royal_throne_") && target.owner_kingdom_id == null && army.length) {
        statements[0] = guardTerritoryAttackSettlement(env.DB, { resolvedAt, resolutionToken, marchId: m.id, kingdomId, now, target });
        const [kingdom, hero, dragon, military, defense] = await Promise.all([
          env.DB.prepare("SELECT castle_level,prestige,equipped_skin_id FROM kingdoms WHERE id=?").bind(kingdomId).first(),
          env.DB.prepare("SELECT h.id,h.level,hi.hero_key,hi.rarity,hi.stars FROM heroes h JOIN hero_inventory hi ON hi.kingdom_id=h.kingdom_id AND hi.hero_key=h.hero_key WHERE h.kingdom_id=? ORDER BY hi.level DESC,hi.stars DESC,hi.hero_key,h.id LIMIT 1").bind(kingdomId).first(),
          env.DB.prepare("SELECT dragon_key,level,bond FROM dragons WHERE kingdom_id=?").bind(kingdomId).first(),
          env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key='military'").bind(kingdomId).first(),
          env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key='defense'").bind(kingdomId).first()
        ]);
        const [equipmentRows, gearResearchRows] = await Promise.all([
          hero?.id ? env.DB.prepare("SELECT ke.item_key,ke.level,ke.is_locked,ke.enhancement FROM kingdom_equipment ke JOIN hero_equipment he ON he.item_key=ke.item_key JOIN heroes h ON h.id=he.hero_id WHERE ke.kingdom_id=? AND he.hero_id=? AND h.kingdom_id=?").bind(kingdomId, hero.id, kingdomId).all() : Promise.resolve({ results: [] }),
          env.DB.prepare("SELECT research_key,level FROM research WHERE kingdom_id=? AND research_key IN ('gear_forging','gear_ward','gear_vitality','gear_logistics')").bind(kingdomId).all()
        ]);
        const gear = equipmentBonuses(equipmentRows.results || [], gearResearchRows.results || []);
        const imperial2 = scienceEnabled(env) && imperialScienceCap(kingdom || {}) ? imperialCombatBonuses((await env.DB.prepare("SELECT research_key,level FROM research WHERE kingdom_id=? AND research_key IN ('imperial_attack','imperial_defense','imperial_health')").bind(kingdomId).all()).results || [], kingdom) : imperialCombatBonuses();
        const heroCombat = getHeroCombatBonuses(hero || {});
        const skinBonus = await getEquippedCastleSkinCombatBonuses(env, kingdomId, kingdom?.equipped_skin_id);
        const [valhallaBuffs, petBonuses, cosmeticState] = await Promise.all([getValhallaBuffMultipliers(env, kingdomId), getPetBonuses(env, kingdomId), getCosmeticState(env, kingdomId)]);
        const castleLevel = Number(kingdom?.castle_level || 1);
        const criticalSeed = crypto.getRandomValues(new Uint32Array(1))[0];
        const battleRoll = 0.85 + crypto.getRandomValues(new Uint32Array(1))[0] / 4294967295 * 0.3;
        const simulation = simulateBattle({
          army,
          castleLevel,
          defenderLevel: Math.max(1, Math.min(30, Number(target.level) || 1)),
          rulesVersion: combatRulesVersion(env),
          heroLevel: Number(hero?.level || 1),
          dragonLevel: Number(dragon?.level || 1),
          dragonAttackBonusPercent: getDragonCombatBonuses(dragon).attackPercent,
          dragonDefenseBonusPercent: getDragonCombatBonuses(dragon).defensePercent,
          castleVipAttackBonusPercent: getCastleVipBonuses(kingdom?.prestige).attackPercent,
          castleVipDefenseBonusPercent: getCastleVipBonuses(kingdom?.prestige).defensePercent,
          researchLevel: Number(military?.level || 0),
          defenseBonusPercent: Math.min(30, Math.max(0, Number(defense?.level || 0) + gear.defensePercent)),
          equipmentAttackBonusPercent: gear.attackPercent + Math.round((valhallaBuffs.attackPower - 1) * 100),
          skinAttackBonusPercent: skinBonus.attackPercent,
          skinDefenseBonusPercent: skinBonus.defensePercent,
          skinSetAttackBonusPercent: cosmeticState.skinSetBonuses.attackPercent,
          skinSetDefenseBonusPercent: cosmeticState.skinSetBonuses.defensePercent,
          skinSetHealthBonusPercent: cosmeticState.skinSetBonuses.healthPercent,
          skinSetCriticalChancePercent: cosmeticState.skinSetBonuses.criticalChancePercent,
          equipmentHealthBonusPercent: gear.healthPercent,
          imperialAttackBonusPercent: imperial2.attackPercent,
          imperialDefenseBonusPercent: imperial2.defensePercent,
          imperialHealthBonusPercent: imperial2.healthPercent,
          heroAttackBonusPercent: heroCombat.attackPercent,
          heroDefenseBonusPercent: heroCombat.defensePercent,
          heroHealthBonusPercent: heroCombat.healthPercent,
          heroCriticalChancePercent: heroCombat.criticalChancePercent,
          infantryAttackBonusPercent: petBonuses.infantryAttackPercent,
          criticalChancePercent: gear.criticalChancePercent,
          criticalDamageMultiplier: 1.5,
          criticalSeed,
          castlePowerBonusPercent: Math.min(30, Math.max(0, castleLevel)),
          roll: battleRoll
        });
        simulatedWin = simulation.won;
        attackerPower = simulation.attackerPower;
        defenderPower = simulation.defenderPower;
        criticalHits = simulation.criticalHits || 0;
        losses = simulation.losses || {};
        replayData = { version: 1, mode: "territory_pve", combat_rules_version: simulation.rulesVersion || 1, seed: { criticalSeed, roll: battleRoll }, participants: { attacker: { kingdom_id: kingdomId, army: army.map((unit) => ({ ...unit })) }, defender: { territory_id: target.id, level: Math.max(1, Math.min(30, Number(target.level) || 1)) } }, modifiers: { hero: heroCombat, imperialScience: imperial2, equipment: { attack: gear.attackPercent, health: gear.healthPercent, defense: gear.defensePercent, critical: gear.criticalChancePercent, legendary_set: gear.legendarySetActive }, castle_skin: skinBonus, skin_sets: cosmeticState.skinSetBonuses, pet: { active_pet_id: petBonuses.activePetId, infantry_attack: petBonuses.infantryAttackPercent } }, outcome: { won: simulation.won, rounds: simulation.rounds, attacker_power: simulation.attackerPower, defender_power: simulation.defenderPower, losses: simulation.losses || {}, ...simulation.defenderLosses ? { defender_losses: simulation.defenderLosses } : {} }, frames: (simulation.log || []).map((frame, index) => ({ sequence: index + 1, ...frame })) };
        battleLog = [{ event: "combat_metadata", criticalSeed, criticalChancePercent: gear.criticalChancePercent, hero: heroCombat, equipment: gear, castleSkin: skinBonus, skinSets: cosmeticState.skinSetBonuses, pet: petBonuses, criticalHits: simulation.criticalHits || 0 }, ...simulation.log || []];
        Object.assign(survivors, applyUnitLosses(army, losses));
      } else {
        for (const u of army) survivors[u.unit_type + "@" + u.tier] = u.quantity;
        battleLog = [{ event: "attack_cancelled", reason: target ? "territory_already_owned" : "territory_missing" }];
      }
      if (!pvpHandled) {
      const fragmentReward = pveFragmentReward(target?.level);
      statements.push(env.DB.prepare("UPDATE world_territories SET owner_kingdom_id=? WHERE id=? AND owner_kingdom_id IS NULL AND territory_kind NOT IN ('castle','throne') AND substr(territory_key,1,13)<>'royal_throne_' AND ?=1 AND " + guard).bind(kingdomId, m.target_territory_id, simulatedWin ? 1 : 0, m.id, kingdomId, resolutionToken));
      statements.push(env.DB.prepare("INSERT INTO battle_reports(attacker_kingdom_id,winner_kingdom_id,territory_id,battle_type,attacker_power,defender_power,losses_json,rewards_json,battle_log,replay_json) SELECT ?,CASE WHEN changes()>0 THEN ? ELSE NULL END,?,?,?,?,?,CASE WHEN changes()>0 THEN ? ELSE ? END,?,? WHERE " + guard).bind(kingdomId, kingdomId, m.target_territory_id, "territory_pve", attackerPower, defenderPower, JSON.stringify(losses), JSON.stringify({ territoryCaptured: true, criticalHits, ...fragmentReward ? { equipmentFragments: fragmentReward } : {} }), JSON.stringify({ territoryCaptured: false, criticalHits }), JSON.stringify(battleLog), JSON.stringify(replayData), m.id, kingdomId, resolutionToken));
      statements.push(env.DB.prepare("INSERT INTO inventory_items(kingdom_id,item_key,quantity) SELECT ?,?,1 WHERE (SELECT winner_kingdom_id FROM battle_reports WHERE attacker_kingdom_id=? AND territory_id=? ORDER BY id DESC LIMIT 1)=? AND " + guard + " ON CONFLICT(kingdom_id,item_key) DO UPDATE SET quantity=quantity+1").bind(kingdomId, "power_crystal", kingdomId, m.target_territory_id, kingdomId, m.id, kingdomId, resolutionToken));
      if (fragmentReward) statements.push(env.DB.prepare("INSERT INTO inventory_items(kingdom_id,item_key,quantity) SELECT ?,?,? WHERE (SELECT winner_kingdom_id FROM battle_reports WHERE attacker_kingdom_id=? AND territory_id=? ORDER BY id DESC LIMIT 1)=? AND " + guard + " ON CONFLICT(kingdom_id,item_key) DO UPDATE SET quantity=quantity+excluded.quantity").bind(kingdomId, MATERIAL_BY_RARITY[fragmentReward.rarity], fragmentReward.quantity, kingdomId, m.target_territory_id, kingdomId, m.id, kingdomId, resolutionToken));
      for (const [rawKey, qty] of Object.entries(survivors)) {
        const parsed = coiParseUnitKey(rawKey);
        if (parsed && qty > 0) statements.push(env.DB.prepare("INSERT INTO army_units(kingdom_id,unit_type,tier,quantity) SELECT ?,?,?,? WHERE " + guard + " ON CONFLICT(kingdom_id,unit_type,tier) DO UPDATE SET quantity=quantity+excluded.quantity").bind(kingdomId, parsed.unit, parsed.tier, qty, m.id, kingdomId, resolutionToken));
      }
      if (hospitalEnabled(env)) for (const u of army) {
        const admitted = recoverableLosses(u.quantity, Number(survivors[u.unit_type + "@" + u.tier] || 0));
        if (admitted > 0) statements.push(hospitalAdmission(env.DB, kingdomId, u.unit_type, admitted, guard, [m.id, kingdomId, resolutionToken], u.tier));
      }
      statements.push(env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,CASE WHEN json_extract((SELECT rewards_json FROM battle_reports WHERE attacker_kingdom_id=? AND territory_id=? ORDER BY id DESC LIMIT 1),'$.territoryCaptured')=1 THEN 'territory_captured' ELSE 'territory_attack_resolved' END,json_object('territoryId',?,'won',json_extract((SELECT rewards_json FROM battle_reports WHERE attacker_kingdom_id=? AND territory_id=? ORDER BY id DESC LIMIT 1),'$.territoryCaptured'),'losses',json(?)) WHERE " + guard).bind(kingdomId, kingdomId, m.target_territory_id, m.target_territory_id, kingdomId, m.target_territory_id, JSON.stringify(losses), m.id, kingdomId, resolutionToken));
      }
    } else {
      if (m.march_type === "scout") {
        const scoutEligible = "EXISTS(SELECT 1 FROM world_territories t JOIN kingdoms k ON k.id=? WHERE t.id=? AND t.map_region=COALESCE(NULLIF(k.map_region,0),1) AND t.territory_kind NOT IN ('castle','throne') AND substr(t.territory_key,1,13)<>'royal_throne_' AND (t.owner_kingdom_id IS NULL OR t.owner_kingdom_id=k.id))";
        statements.push(env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,'territory_scouted',json_object('marchId',?,'territoryId',t.id,'name',t.name,'terrain',t.terrain,'level',t.level,'resourceType',t.resource_type,'resourceRate',t.resource_rate,'observedAt',?) FROM world_territories t WHERE t.id=? AND " + guard + " AND " + scoutEligible).bind(kingdomId, m.id, resolvedAt, m.target_territory_id, m.id, kingdomId, resolutionToken, kingdomId, m.target_territory_id));
        statements.push(env.DB.prepare("INSERT INTO inventory_items(kingdom_id,item_key,quantity) SELECT ?,?,1 WHERE " + guard + " AND " + scoutEligible + " ON CONFLICT(kingdom_id,item_key) DO UPDATE SET quantity=quantity+1").bind(kingdomId, "svip_medal", m.id, kingdomId, resolutionToken, kingdomId, m.target_territory_id));
      }
      for (const [rawKey, raw] of Object.entries(units)) {
        const parsed = coiParseUnitKey(rawKey);
        const qty = Math.max(0, Math.floor(Number(raw) || 0));
        if (!parsed || !Object.hasOwn(UNITS, parsed.unit) || qty < 1) continue;
        statements.push(env.DB.prepare("INSERT INTO army_units(kingdom_id,unit_type,tier,quantity) SELECT ?,?,?,? WHERE " + guard + " ON CONFLICT(kingdom_id,unit_type,tier) DO UPDATE SET quantity=quantity+excluded.quantity").bind(kingdomId, parsed.unit, parsed.tier, qty, m.id, kingdomId, resolutionToken));
      }
      if (m.march_type === "gather") {
        const target = await env.DB.prepare("SELECT resource_type,resource_rate FROM world_territories WHERE id=?").bind(m.target_territory_id).first();
        if (target && ["food", "wood", "stone", "iron"].includes(target.resource_type)) {
          const amount = env.ENVIRONMENT === "beta" && env.BETA_GATHERING_5M_ENABLED === "true" ? 5e6 : Math.max(1, Number(target.resource_rate) || 90);
          const eligible = "EXISTS(SELECT 1 FROM world_territories t JOIN kingdoms k ON k.id=? WHERE t.id=? AND t.map_region=COALESCE(NULLIF(k.map_region,0),1) AND (t.owner_kingdom_id IS NULL OR t.owner_kingdom_id=k.id) AND t.territory_kind<>'castle' AND substr(t.territory_key,1,13)<>'royal_throne_' AND t.resource_type=? AND t.resource_rate IS ?)";
          const checks = [m.id, kingdomId, resolutionToken, kingdomId, m.target_territory_id, target.resource_type, target.resource_rate];
          statements.push(env.DB.prepare("UPDATE kingdoms SET " + target.resource_type + "=" + target.resource_type + "+? WHERE id=? AND " + guard + " AND " + eligible).bind(amount, kingdomId, ...checks));
          statements.push(env.DB.prepare("INSERT INTO resource_ledger(kingdom_id,resource,amount,reason) SELECT ?,?,?,? WHERE " + guard + " AND " + eligible).bind(kingdomId, target.resource_type, amount, "coleta por marcha", ...checks));
          statements.push(env.DB.prepare("INSERT INTO inventory_items(kingdom_id,item_key,quantity) SELECT ?,?,1 WHERE " + guard + " AND " + eligible + " ON CONFLICT(kingdom_id,item_key) DO UPDATE SET quantity=quantity+1").bind(kingdomId, "power_crystal", ...checks));
          statements.push(env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,'territory_gathered',json_object('marchId',?,'resource',?,'amount',CASE WHEN " + eligible + " THEN ? ELSE 0 END) WHERE " + guard).bind(kingdomId, m.id, target.resource_type, kingdomId, m.target_territory_id, target.resource_type, target.resource_rate, amount, m.id, kingdomId, resolutionToken));
        }
      }
    }
    statements.push(env.DB.prepare(
      "INSERT INTO action_logs(kingdom_id,player_id,action_type,details_json) SELECT ?,NULL,'march_resolved',? WHERE EXISTS(SELECT 1 FROM marches WHERE id=? AND kingdom_id=? AND status='completed' AND resolution_token=?)"
    ).bind(kingdomId, JSON.stringify({ marchId: m.id, marchType: m.monster_id ? "hunt" : m.march_type, targetTerritoryId: m.target_territory_id, ...m.monster_id ? { monsterId: m.monster_id } : {} }), m.id, kingdomId, resolutionToken));
    const resolution = await env.DB.batch(statements);
    const worldChanged = m.monster_id ? resolution[2]?.meta?.changes > 0 : m.march_type === "attack" && resolution[1]?.meta?.changes > 0;
    if (worldChanged) await notifyWorldChanged(env);
  }
}
var CASTLE_MATERIALS = {
  teleport_scroll: { name: "Pergaminho de Teletransporte", description: "Use no mapa mundial para mover o castelo com a skin. Cooldown de 24 horas.", art: null },
  ovo_dragao_azul: { name: "Ovo de Dragão Azul", description: "Choca um dragão azul no Ninho (1 min de choca). Cai no monstro Nv. 12 e na loja do reino. Arte provisória do sistema.", art: "/assets/art/itens/ovo-dragao-azul.svg" },
  ovo_dragao_roxo: { name: "Ovo de Dragão Roxo", description: "Choca um dragão roxo no Ninho (1 h de choca). Cai no monstro Nv. 18 e na loja do reino. Arte provisória do sistema.", art: "/assets/art/itens/ovo-dragao-roxo.svg" },
  ovo_dragao_dourado: { name: "Ovo de Dragão Dourado", description: "Choca um dragão dourado no Ninho (8 h de choca). Só no Pacote Ovo de Dragão da loja. Arte provisória do sistema.", art: "/assets/art/itens/ovo-dragao-dourado.svg" },
  teleport_scroll: { name: "Pergaminho de Teletransporte", description: "Muda o castelo de lugar no mapa mundial (recarga de 24 h). Compre na loja do reino ou no Pacote Ovo de Dragão. Arte provisória do sistema.", art: "/assets/art/itens/pergaminho-teletransporte.svg" },
  mat_fragmento_ferro: { name: "Fragmento de Ferro", description: "Material comum de reforço +1 a +10. Cai na caça a monstros e no Baú de Materiais.", art: "/assets/art/materiais/fragmento-ferro.webp" },
  mat_cristal_azul: { name: "Cristal Azul", description: "Material raro (azul) de reforço +1 a +10. Cai na caça a monstros fortes e no Baú de Materiais.", art: "/assets/art/materiais/cristal-azul.webp" },
  mat_cristal_roxo: { name: "Cristal Roxo", description: "Material épico (roxo) de reforço +1 a +10. Cai na caça a monstros fortes e no Baú de Materiais.", art: "/assets/art/materiais/cristal-roxo.webp" },
  mat_essencia_dourada: { name: "Essência Dourada", description: "Material lendário de reforço +1 a +10. Cai nos monstros mais fortes e no Baú de Materiais.", art: "/assets/art/materiais/essencia-dourada.webp" },
  mat_pedra_reforco: { name: "Pedra de Reforço", description: "Material geral exigido em todo reforço de equipamento, junto do material da raridade.", art: "/assets/art/materiais/pedra-reforco.webp" },
  item_pergaminho_aceleracao: { name: "Pergaminho de Aceleração", description: "Use na mochila para acelerar a fila em andamento em 30 minutos.", art: "/assets/art/materiais/pergaminho-aceleracao.webp" },
  item_bau_materiais: { name: "Baú de Materiais", description: "Abra com a Chave do Baú para receber materiais de evolução.", art: "/assets/art/materiais/bau-materiais.webp" },
  item_chave_bau: { name: "Chave do Baú", description: "Abre o Baú de Materiais.", art: "/assets/art/materiais/chave-bau.webp" },
  royal_blueprint: { name: "Projeto Real", description: "Projeto especial para ampliar o Castelo." },
  imperial_seal: { name: "Bras\xE3o Imperial", description: "Selo raro exigido nas grandes evolu\xE7\xF5es." },
  power_crystal: { name: "Cristal de Poder", description: "Cristal usado para fortalecer o Castelo." },
  imperial_crest: { name: "Bras\xE3o de Prest\xEDgio", description: "Material raro das evolu\xE7\xF5es avan\xE7adas." },
  svip_medal: { name: "Medalha SVIP", description: "Medalha especial obtida em eventos; n\xE3o \xE9 obrigat\xF3ria para evoluir o Castelo. Cai no monstro Nv. 18; troque na mochila por 50 diamantes. Arte provisória do sistema.", art: "/assets/art/itens/medalha-svip.svg" },
 hunt_spoils_food: { name: "Saque de caça — Comida", description: "Comida saqueada de criatura. Resgate a carta no correio para creditar no reino." },
 hunt_spoils_wood: { name: "Saque de caça — Madeira", description: "Madeira saqueada de criatura. Resgate a carta no correio para creditar no reino." }
};
function buildingUpgradeOption(key, level3) {
  const base = BUILDINGS[key];
  if (!base || level3 >= 30) return null;
  const materials = key === "castle" ? level3 >= 25 ? { imperial_crest: 2, power_crystal: 2 } : level3 >= 20 ? { imperial_crest: 1, power_crystal: 2 } : level3 >= 15 ? { power_crystal: 2, imperial_seal: 1 } : level3 >= 10 ? { imperial_seal: 2, royal_blueprint: 1 } : level3 >= 5 ? { royal_blueprint: 2 } : {} : {};
  const curveFactor = level3 <= 3 ? 1 : 1 + Math.pow(level3 - 3, 1.6) / 12;
  const cost = Object.fromEntries(["wood", "stone", "food", "iron"].map((resource) => [resource, Math.ceil(base[resource] * level3 * curveFactor)]));
  return { nextLevel: level3 + 1, cost, materials, requiredCastleLevel: key === "castle" ? null : level3 + 1 };
}
var EQUIPMENT_CATALOG = {
  // ARMA: Comum → Raro → Épico → Lendário
  iron_sword: { name: "L\xE2mina de Ferro", slot: "weapon", rarity: "comum", tierRank: 1, tierLabel: "Comum", maxLevel: 20, icon: "\u2694\uFE0F", description: "Primeira arma da trilha de forja.", base: { attack: 12, critical: 0.2 }, growth: { attack: 3.5, critical: 0.05 } },
  espada_guerreiro: { name: "Espada do Guerreiro", slot: "weapon", rarity: "raro", tierRank: 2, tierLabel: "Raro", requiresItem: "iron_sword", maxLevel: 30, icon: "\u{1F5E1}\uFE0F", description: "L\xE2mina refor\xE7ada, evolu\xE7\xE3o direta da L\xE2mina de Ferro.", base: { attack: 24, health: 35 }, growth: { attack: 2.3, health: 4 }, craft: { gold: 1400, iron: 65 }, requiredResearch: { gear_forging: 1 } },
  rune_spear: { name: "Lan\xE7a das Runas", slot: "weapon", rarity: "epico", tierRank: 3, tierLabel: "\xC9pico", requiresItem: "espada_guerreiro", maxLevel: 20, icon: "\u{1F531}", description: "Arma r\xFAnica de ataque e acerto cr\xEDtico.", base: { attack: 21, critical: 0.4 }, growth: { attack: 4.5, critical: 0.08 }, craft: { gold: 3400, iron: 140 }, requiredResearch: { gear_forging: 3, gear_ward: 1 } },
  mjolnir_fragment: { name: "Mj\xF6lnir \u2014 Martelo do Trov\xE3o", slot: "weapon", rarity: "lendario", tierRank: 4, tierLabel: "Lend\xE1rio", requiresItem: "rune_spear", maxLevel: 20, icon: "\u26A1", description: "Rel\xEDquia suprema de ataque e acerto cr\xEDtico.", base: { attack: 32, defense: 5, critical: 0.8 }, growth: { attack: 6, defense: 1, critical: 0.12 }, craft: { gold: 7200, iron: 280 }, requiredResearch: { gear_forging: 5, gear_ward: 3 } },
  // ELMO: Comum → Raro → Épico → Lendário
  iron_helm: { name: "Elmo do Recruta", slot: "helmet", rarity: "comum", tierRank: 1, tierLabel: "Comum", maxLevel: 20, icon: "\u26D1\uFE0F", description: "Prote\xE7\xE3o b\xE1sica para o comandante.", base: { defense: 10, health: 10 }, growth: { defense: 2.5, health: 2 } },
  raven_helm: { name: "Elmo dos Corvos", slot: "helmet", rarity: "raro", tierRank: 2, tierLabel: "Raro", requiresItem: "iron_helm", maxLevel: 20, icon: "\u{1FAB6}", description: "Elmo de Odin com prote\xE7\xE3o e precis\xE3o.", base: { defense: 13, critical: 0.25 }, growth: { defense: 3, critical: 0.05 }, craft: { gold: 1250, iron: 60 }, requiredResearch: { gear_ward: 1 } },
  runic_helm: { name: "Elmo R\xFAnico de Asgard", slot: "helmet", rarity: "epico", tierRank: 3, tierLabel: "\xC9pico", requiresItem: "raven_helm", maxLevel: 20, icon: "\u{1F6E1}\uFE0F", description: "Runas antigas ampliam defesa e vitalidade.", base: { defense: 22, health: 35, critical: 0.2 }, growth: { defense: 4.2, health: 4, critical: 0.04 }, craft: { gold: 3600, iron: 150 }, requiredResearch: { gear_ward: 3, gear_vitality: 1 } },
  coroa_izzy: { name: "Coroa de Clash of Izzy", slot: "helmet", rarity: "lendario", tierRank: 4, tierLabel: "Lend\xE1rio", requiresItem: "runic_helm", maxLevel: 20, icon: "\u{1F451}", description: "Rel\xEDquia real: equil\xEDbrio de ataque, defesa e produ\xE7\xE3o.", base: { attack: 8, defense: 24, health: 25, resourceBonus: 5 }, growth: { attack: 1.5, defense: 4.2, health: 3, resourceBonus: 2 }, craft: { gold: 7e3, iron: 260 }, requiredResearch: { gear_ward: 5, gear_vitality: 3 } },
  // ARMADURA: Comum → Raro → Épico → Lendário
  leather_armor: { name: "Gib\xE3o de Couro", slot: "armor", rarity: "comum", tierRank: 1, tierLabel: "Comum", maxLevel: 20, icon: "\u{1F94B}", description: "Armadura inicial, leve e resistente.", base: { defense: 12, health: 20 }, growth: { defense: 2, health: 3 } },
  warden_plate: { name: "Coura\xE7a do Guardi\xE3o", slot: "armor", rarity: "raro", tierRank: 2, tierLabel: "Raro", requiresItem: "leather_armor", maxLevel: 20, icon: "\u{1F6E1}\uFE0F", description: "Placas refor\xE7adas para a linha de frente.", base: { defense: 20, health: 25 }, growth: { defense: 4, health: 6 }, craft: { gold: 1600, iron: 80 }, requiredResearch: { gear_ward: 2 } },
  manto_real: { name: "Manto Real", slot: "armor", rarity: "epico", tierRank: 3, tierLabel: "\xC9pico", requiresItem: "warden_plate", maxLevel: 15, icon: "\u{1F9E5}", description: "Manto real encantado que aumenta a vitalidade.", base: { defense: 8, health: 50 }, growth: { defense: 1.5, health: 25 }, craft: { gold: 3800, iron: 160 }, requiredResearch: { gear_ward: 3, gear_vitality: 2 } },
  aegis_asgard: { name: "\xC9gide de Asgard", slot: "armor", rarity: "lendario", tierRank: 4, tierLabel: "Lend\xE1rio", requiresItem: "manto_real", maxLevel: 20, icon: "\u{1F6E1}\uFE0F", description: "Armadura lend\xE1ria de prote\xE7\xE3o e vigor.", base: { attack: 5, defense: 26, health: 50 }, growth: { attack: 1, defense: 4, health: 8 }, craft: { gold: 7600, iron: 300 }, requiredResearch: { gear_ward: 5, gear_vitality: 4 } },
  // BOTAS: Comum → Raro → Épico → Lendário
  scout_boots: { name: "Botas do Batedor", slot: "boots", rarity: "comum", tierRank: 1, tierLabel: "Comum", maxLevel: 20, icon: "\u{1F97E}", description: "Cal\xE7ado simples para as primeiras marchas.", base: { march: 0.4, health: 10 }, growth: { march: 0.1, health: 2 } },
  wolf_boots: { name: "Botas do Lobo Cinzento", slot: "boots", rarity: "raro", tierRank: 2, tierLabel: "Raro", requiresItem: "scout_boots", maxLevel: 20, icon: "\u{1F43A}", description: "Couro n\xF3rdico refor\xE7ado para marchas velozes.", base: { march: 0.8, defense: 5, health: 15 }, growth: { march: 0.2, defense: 1, health: 2 }, craft: { gold: 1450, iron: 65 }, requiredResearch: { gear_logistics: 2 } },
  storm_boots: { name: "Botas da Tempestade", slot: "boots", rarity: "epico", tierRank: 3, tierLabel: "\xC9pico", requiresItem: "wolf_boots", maxLevel: 20, icon: "\u{1F329}\uFE0F", description: "Botas encantadas que aceleram as marchas.", base: { march: 1.4, defense: 4, health: 20 }, growth: { march: 0.3, defense: 0.8, health: 3 }, craft: { gold: 3600, iron: 150 }, requiredResearch: { gear_logistics: 3, gear_vitality: 1 } },
  asgardian_greaves: { name: "Grevas da Valqu\xEDria", slot: "boots", rarity: "lendario", tierRank: 4, tierLabel: "Lend\xE1rio", requiresItem: "storm_boots", maxLevel: 20, icon: "\u{1FABD}", description: "Grevas lend\xE1rias de ataque, defesa e mobilidade.", base: { attack: 4, defense: 8, health: 30, march: 1.5 }, growth: { attack: 0.8, defense: 1.2, health: 3, march: 0.33 }, craft: { gold: 6900, iron: 260 }, requiredResearch: { gear_logistics: 5, gear_vitality: 3 } },
  // ACESSÓRIO: Comum → Raro → Épico → Lendário
  copper_ring: { name: "Anel de Cobre", slot: "accessory", rarity: "comum", tierRank: 1, tierLabel: "Comum", maxLevel: 20, icon: "\u{1F48D}", description: "Acess\xF3rio b\xE1sico com b\xF4nus pequeno de ataque.", base: { attack: 8, critical: 0.1 }, growth: { attack: 1.5, critical: 0.02 } },
  frost_ring: { name: "Anel do Inverno", slot: "accessory", rarity: "raro", tierRank: 2, tierLabel: "Raro", requiresItem: "copper_ring", maxLevel: 20, icon: "\u2744\uFE0F", description: "Equilibra ataque e defesa com runas de gelo.", base: { attack: 6, defense: 6 }, growth: { attack: 1.5, defense: 1.5 }, craft: { gold: 1350, iron: 60 }, requiredResearch: { gear_ward: 1 } },
  moon_charm: { name: "Amuleto da Lua Prateada", slot: "accessory", rarity: "epico", tierRank: 3, tierLabel: "\xC9pico", requiresItem: "frost_ring", maxLevel: 20, icon: "\u{1F319}", description: "Amuleto de equil\xEDbrio entre ataque cr\xEDtico e vida.", base: { attack: 12, defense: 8, health: 25, critical: 0.35 }, growth: { attack: 2, defense: 1, health: 3, critical: 0.05 }, craft: { gold: 3500, iron: 145 }, requiredResearch: { gear_forging: 2, gear_vitality: 2 } },
  valkyrie_charm: { name: "Talism\xE3 das Valqu\xEDrias", slot: "accessory", rarity: "lendario", tierRank: 4, tierLabel: "Lend\xE1rio", requiresItem: "moon_charm", maxLevel: 20, icon: "\u2728", description: "Rel\xEDquia lend\xE1ria de ataque, defesa e vitalidade.", base: { attack: 12, defense: 16, health: 45, critical: 0.35 }, growth: { attack: 2.2, defense: 1.8, health: 3.5, critical: 0.07 }, craft: { gold: 6500, iron: 220 }, requiredResearch: { gear_vitality: 4, gear_forging: 3 } },
  // Peça alternativa antiga preservada para quem já a possui.
  anel_poder: { name: "Anel do Poder", slot: "accessory", rarity: "raro", tierRank: 2, tierLabel: "Raro alternativo", requiresItem: "copper_ring", maxLevel: 10, icon: "\u{1F48D}", description: "Anel antigo que fortalece o ataque.", base: { attack: 20 }, growth: { attack: 8 }, craft: { gold: 950, iron: 45 }, requiredResearch: { gear_forging: 1 } }
};
var EQUIPMENT_PROGRESSION = [
  { slot: "weapon", label: "Arma", items: ["iron_sword", "espada_guerreiro", "rune_spear", "mjolnir_fragment"] },
  { slot: "helmet", label: "Elmo", items: ["iron_helm", "raven_helm", "runic_helm", "coroa_izzy"] },
  { slot: "armor", label: "Armadura", items: ["leather_armor", "warden_plate", "manto_real", "aegis_asgard"] },
  { slot: "boots", label: "Botas", items: ["scout_boots", "wolf_boots", "storm_boots", "asgardian_greaves"] },
  { slot: "accessory", label: "Acess\xF3rio", items: ["copper_ring", "frost_ring", "moon_charm", "valkyrie_charm"] }
];
var STARTER_EQUIPMENT_KEYS = ["iron_sword", "iron_helm", "leather_armor", "scout_boots", "copper_ring"];
var EQUIPMENT_RESEARCH = {
  gear_forging: { name: "Metalurgia R\xFAnica", icon: "\u2692\uFE0F", description: "Aumenta o ataque concedido pelos equipamentos.", effect: "Ataque", perLevel: 0.75, maxLevel: 10, cost: { wood: 500, stone: 300, iron: 60 } },
  gear_ward: { name: "Runas de Prote\xE7\xE3o", icon: "\u16C9", description: "Aprimora a defesa concedida pelas pe\xE7as.", effect: "Defesa", perLevel: 0.75, maxLevel: 10, cost: { wood: 450, stone: 400, iron: 70 } },
  gear_vitality: { name: "Forja Vital", icon: "\u2764\uFE0F", description: "Amplia a vida concedida pelos equipamentos.", effect: "Vida", perLevel: 0.5, maxLevel: 10, cost: { wood: 500, stone: 350, iron: 60 } },
  gear_logistics: { name: "Passos de Asgard", icon: "\u{1F32C}\uFE0F", description: "Aumenta a velocidade das marchas do reino.", effect: "Marcha", perLevel: 0.5, maxLevel: 10, cost: { wood: 600, stone: 350, iron: 100 } }
};
async function ensureEquipmentTables(env, kingdomId) {
  await env.DB.batch(STARTER_EQUIPMENT_KEYS.map((key) => env.DB.prepare("INSERT OR IGNORE INTO kingdom_equipment(kingdom_id,item_key,level,is_locked) VALUES(?,?,1,0)").bind(kingdomId, key)));
  return (await env.DB.prepare("SELECT item_key,level,is_locked,updated_at,enhancement FROM kingdom_equipment WHERE kingdom_id=? ORDER BY item_key").bind(kingdomId).all()).results || [];
}
function equipmentBonuses(rows2 = [], researchRows = []) {
  const totals = { attack: 0, defense: 0, health: 0, resourceBonus: 0, critical: 0, march: 0 }; const slotPlus = { boots: 0, armor: 0, helmet: 0, accessory: 0 };
  const equippedKeys = /* @__PURE__ */ new Set(), reinforcementByKey = /* @__PURE__ */ new Map();
  for (const row of rows2) {
    const item = equipmentView(row);
    if (!item || item.isLocked) continue;
    equippedKeys.add(item.id);
    reinforcementByKey.set(item.id, item.enhancement); if (item.slot in slotPlus) slotPlus[item.slot] = Math.max(slotPlus[item.slot], Math.min(10, Number(item.enhancement) || 0));
    for (const key of Object.keys(totals)) totals[key] += Math.max(0, Number(item.stats?.[key]) || 0);
  }
  const legendaryKeys = ["mjolnir_fragment", "coroa_izzy", "aegis_asgard", "asgardian_greaves", "valkyrie_charm"];
  const legendarySetActive = legendaryKeys.every((key) => equippedKeys.has(key));
  const legendarySetBonus = legendarySetActive ? { attackPercent: 1, defensePercent: 1, healthPercent: 0.5 } : { attackPercent: 0, defensePercent: 0, healthPercent: 0 };
  const reinforcementBonus = reinforcementSetBonus(legendarySetActive ? legendaryKeys.map((key) => reinforcementByKey.get(key)) : []);
  totals.attack += (legendarySetBonus.attackPercent + reinforcementBonus.attackPercent) * 10;
  totals.defense += (legendarySetBonus.defensePercent + reinforcementBonus.defensePercent) * 10;
  totals.health += (legendarySetBonus.healthPercent + reinforcementBonus.healthPercent) * 25;
  const levels = Object.fromEntries(researchRows.map((row) => [row.research_key, Math.max(0, Number(row.level) || 0)]));
  const forging = Math.min(10, levels.gear_forging || 0) * 0.75;
  const ward = Math.min(10, levels.gear_ward || 0) * 0.75;
  const vitality = Math.min(10, levels.gear_vitality || 0) * 0.5;
  const logistics = Math.min(10, levels.gear_logistics || 0) * 0.5;
  return {
    attackPercent: Math.min(30, Number((totals.attack / 10 + forging).toFixed(2))),
    defensePercent: Math.min(30, Number((totals.defense / 10 + ward).toFixed(2))),
    healthPercent: Math.min(30, Number((totals.health / 25 + vitality).toFixed(2))),
    resourcePercent: Math.min(50, totals.resourceBonus),
    criticalChancePercent: Math.min(15, totals.critical),
    marchSpeedPercent: Math.min(25, totals.march + logistics),
    gatherPercent: Math.min(15, Number((slotPlus.boots * 0.5).toFixed(2))),
    constructionPercent: Math.min(10, Number((slotPlus.armor * 0.3).toFixed(2))),
    researchPercent: Math.min(10, Number((slotPlus.helmet * 0.3).toFixed(2))),
    trainingPercent: Math.min(10, Number((slotPlus.accessory * 0.3).toFixed(2))),
    rawAttackPercent: Number((totals.attack / 10 + forging).toFixed(2)),
    rawDefensePercent: Number((totals.defense / 10 + ward).toFixed(2)),
    rawHealthPercent: Number((totals.health / 25 + vitality).toFixed(2)),
    rawResourcePercent: Number(totals.resourceBonus.toFixed(2)),
    legendarySetActive,
    legendarySetBonus,
    reinforcementBonus
  };
}
function equipmentView(row) {
  const def2 = EQUIPMENT_CATALOG[row.item_key];
  if (!def2) return null;
  const level3 = Math.max(1, Math.min(def2.maxLevel, Math.floor(Number(row.level) || 1))), enhancement = enhancementLevel(Number(row.enhancement || 0));
  const stats = enhancedStats(def2, level3, enhancement), next = enhancedStats(def2, level3 + 1, enhancement);
  const multiplier = { comum: 1, raro: 1.1, epico: 1.2, lendario: 1.5 }[def2.rarity] || 1;
  return { id: row.item_key, name: def2.name, slot: def2.slot, rarity: def2.rarity, tierRank: def2.tierRank || 0, tierLabel: def2.tierLabel || def2.rarity, requiresItem: def2.requiresItem || null, icon: def2.icon || "\u2694\uFE0F", description: def2.description || "", craft: def2.craft || null, requiredResearch: def2.requiredResearch || {}, level: level3, maxLevel: def2.maxLevel, enhancement, enhancementCost: enhancementCost(enhancement), nextEnhancementStats: enhancement < 10 ? enhancedStats(def2, level3, enhancement + 1) : null, isLocked: Boolean(row.is_locked), stats, nextLevelStats: level3 < def2.maxLevel ? next : null, upgradeCost: Math.floor(100 * Math.pow(1.3, level3) * multiplier) };
}
function buildEquipmentProgression(ownedRows = []) {
  const owned = new Map(ownedRows.map((row) => [row.item_key, row]));
  return EQUIPMENT_PROGRESSION.map((path) => ({
    slot: path.slot,
    label: path.label,
    stages: path.items.map((key, index) => {
      const def2 = EQUIPMENT_CATALOG[key], row = owned.get(key), previous = def2.requiresItem || null;
      return { id: key, name: def2.name, icon: def2.icon, rarity: def2.rarity, tierRank: def2.tierRank, description: def2.description, base: def2.base, craft: def2.craft || null, requiresItem: previous, requiredResearch: def2.requiredResearch || {}, owned: Boolean(row), level: row ? Math.max(1, Number(row.level) || 1) : null, isLocked: Boolean(row?.is_locked), available: index === 0 ? !row : !row && Boolean(owned.get(previous) && !Number(owned.get(previous).is_locked)) };
    })
  }));
}
function castleSkinCombatView(row) {
  if (!row) return { id: null, name: null, attackPercent: 0, defensePercent: 0, gatherPercent: 0, capExempt: false };
  const premium = PREMIUM_SKINS[String(row.name || "")];
  const capExempt = Boolean(premium);
  const cap = premium ? premium.cap : 20;
  return { id: Number(row.id) || null, name: String(row.name || "Skin de Castelo"), attackPercent: Math.max(0, Math.min(cap, Number(row.attack_bonus_percent) || 0)), defensePercent: Math.max(0, Math.min(cap, Number(row.defense_bonus_percent) || 0)), gatherPercent: premium ? premium.gather : 0, capExempt };
}
async function getEquippedCastleSkinCombatBonuses(env, kingdomId, skinId) {
  const id = Number(skinId);
  if (!Number.isSafeInteger(id) || id < 1) return castleSkinCombatView(null);
  const row = await env.DB.prepare(
    "SELECT s.id,s.name,s.attack_bonus_percent,s.defense_bonus_percent FROM skins s JOIN player_skins ps ON ps.skin_id=s.id JOIN players p ON p.id=ps.player_id JOIN kingdoms k ON k.player_id=p.id WHERE k.id=? AND s.id=? LIMIT 1"
  ).bind(kingdomId, id).first();
  return castleSkinCombatView(row);
}
async function syncHeroSystems(env, kingdomId) {
  const names2 = JSON.stringify(Object.fromEntries(Object.entries(HERO_TEMPLATES).map(([key, hero]) => [key, hero.name])));
  await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO hero_inventory(kingdom_id,hero_key,rarity,level,experience) SELECT kingdom_id,hero_key,CASE rarity WHEN 'common' THEN 'white' WHEN 'rare' THEN 'blue' WHEN 'epic' THEN 'purple' WHEN 'legendary' THEN 'purple' WHEN 'mythic' THEN 'purple' ELSE 'white' END,level,experience FROM heroes WHERE kingdom_id=?").bind(kingdomId),
    env.DB.prepare(
      "INSERT INTO heroes(kingdom_id,hero_key,hero_name,level,experience,rarity) SELECT hi.kingdom_id,hi.hero_key,COALESCE(names.value,vhc.hero_name,hi.hero_key),hi.level,hi.experience,COALESCE(vhc.rarity,CASE hi.rarity WHEN 'white' THEN 'common' WHEN 'blue' THEN 'rare' ELSE 'legendary' END) FROM hero_inventory hi LEFT JOIN valhalla_hero_catalog vhc ON vhc.hero_key=hi.hero_key LEFT JOIN json_each(?) names ON names.key=hi.hero_key WHERE hi.kingdom_id=? ON CONFLICT(kingdom_id,hero_key) DO UPDATE SET level=excluded.level,experience=excluded.experience,rarity=excluded.rarity,hero_name=CASE WHEN heroes.hero_name IS NULL OR heroes.hero_name='' THEN excluded.hero_name ELSE heroes.hero_name END WHERE heroes.level<>excluded.level OR heroes.experience<>excluded.experience OR heroes.rarity<>excluded.rarity OR heroes.hero_name IS NULL OR heroes.hero_name=''"
    ).bind(names2, kingdomId)
  ]);
}

// relatorio-antigo.js (Clash of Izzy): chat mundial com retencao e
// moderacao basica + ranking global de poder.
async function coiEnsureWorldChat(env) {
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS world_chat(id INTEGER PRIMARY KEY AUTOINCREMENT,kingdom_id INTEGER NOT NULL,message TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
}
function coiModerateChat(text) {
  let msg = String(text || "").replace(/\s+/g, " ").trim().slice(0, 300);
  msg = msg.replace(/(?:https?:\/\/|www\.)\S+/gi, "[link removido]");
  msg = msg.replace(/(.)\1{7,}/g, "$1$1$1");
  const blocked = ["filho da puta", "vai se foder", "merda", "porra", "caralho", "puta", "foder"];
  const lower = msg.toLowerCase();
  for (const word of blocked) {
    if (lower.includes(word)) msg = msg.replace(new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, "\\async function gameState(env, playerId) {"), "gi"), "***");
  }
  return msg;
}
async function coiWorldChat(env, playerId, request, body) {
  const kingdom = await env.DB.prepare("SELECT k.id,k.kingdom_name,k.castle_level FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?").bind(playerId).first();
  if (!kingdom) return json5({ error: "Reino não encontrado." }, 404);
  await coiEnsureWorldChat(env);
  if (request.method === "POST") {
    const limited2 = await rateLimitDecision(env, "world-chat-write-player", playerId, 12, 60);
    if (limited2) return limited2;
    const message = coiModerateChat(body?.message);
    if (!message) return json5({ error: "Digite uma mensagem de 1 a 300 caracteres." }, 400);
    await env.DB.batch([
      env.DB.prepare("INSERT INTO world_chat(kingdom_id,message) VALUES(?,?)").bind(kingdom.id, message),
      env.DB.prepare("DELETE FROM world_chat WHERE id NOT IN (SELECT id FROM world_chat ORDER BY id DESC LIMIT 200)")
    ]);
  } else {
    const limited2 = await rateLimitDecision(env, "world-chat-read-player", playerId, 120, 60);
    if (limited2) return limited2;
  }
  const rows = await env.DB.prepare("SELECT c.id,c.message,c.created_at,k.kingdom_name,k.castle_level,COALESCE((SELECT a.tag FROM alliance_members am JOIN alliances a ON a.id=am.alliance_id WHERE am.kingdom_id=k.id LIMIT 1),'') AS alliance_tag FROM world_chat c JOIN kingdoms k ON k.id=c.kingdom_id ORDER BY c.id DESC LIMIT 50").all();
  return json5({ messages: (rows.results || []).reverse(), retention: 200, moderation: "limite de ritmo, links removidos e filtro basico de ofensas" });
}
async function coiPowerRanking(env, playerId) {
  const limited2 = await rateLimitDecision(env, "power-ranking-read-player", playerId, 60, 60);
  if (limited2) return limited2;
  const me = await env.DB.prepare("SELECT k.id,k.power FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?").bind(playerId).first();
  if (!me) return json5({ error: "Reino não encontrado." }, 404);
  const rows = await env.DB.prepare("SELECT k.id AS kingdom_id,k.kingdom_name,k.castle_level,k.prestige,k.power,COALESCE((SELECT a.tag FROM alliance_members am JOIN alliances a ON a.id=am.alliance_id WHERE am.kingdom_id=k.id LIMIT 1),'') AS alliance_tag FROM kingdoms k ORDER BY k.power DESC,k.castle_level DESC,k.id ASC LIMIT 50").all();
  const ahead = await env.DB.prepare("SELECT COUNT(*) AS n FROM kingdoms WHERE power>? OR (power=? AND id<?)").bind(me.power, me.power, me.id).first();
  const total = await env.DB.prepare("SELECT COUNT(*) AS n FROM kingdoms").first();
  return json5({ ranking: (rows.results || []).map((r, i) => ({ rank: i + 1, ...r })), myRank: Number(ahead?.n || 0) + 1, myPower: Number(me.power || 0), totalKingdoms: Number(total?.n || 0) });
}

async function gameState(env, playerId) {
  const p = await env.DB.prepare("SELECT p.id,p.player_id,p.name,p.gems,n.nickname FROM players p LEFT JOIN player_nicknames n ON n.player_id=p.id WHERE p.player_id=?").bind(playerId).first();
  if (!p) return null;
  const kingdom = await env.DB.prepare("SELECT * FROM kingdoms WHERE player_id=?").bind(p.id).first();
  if (!kingdom) return null;
  await syncHeroSystems(env, kingdom.id);
  await applyProduction(env, kingdom.id);
  await seedWorld(env, Number(kingdom.map_region) || 1);
  await processMarches(env, kingdom.id);
  if (expeditionAccountingEnabled(env)) {
    const progress = await reconcileKingdomResourceExpeditions(env.DB, { kingdomId: kingdom.id, limit: 5, settleLoaded: loadedSettlementForEnvironment(env) });
    if (progress.arrivals || progress.completed || progress.recovered) await notifyWorldChanged(env);
  }
  await processDueKingdomQueues(env, kingdom.id);
  await recalculateKingdomStats(env, kingdom.id);
  const power = await recalculateKingdomPower(env, kingdom.id);
  const stateResults = await env.DB.batch([
    env.DB.prepare("SELECT kingdoms.*,((SELECT COUNT(*) FROM marches WHERE kingdom_id=kingdoms.id AND status='marching')" + expeditionSlotSuffix(env, "kingdoms.id") + ") AS active_marches FROM kingdoms WHERE id=?").bind(kingdom.id),
    env.DB.prepare("SELECT building_type,level,position_x,position_z FROM kingdom_buildings WHERE kingdom_id=? ORDER BY id").bind(kingdom.id),
    env.DB.prepare("SELECT unit_type,tier,quantity,wounded FROM army_units WHERE kingdom_id=? ORDER BY tier,unit_type").bind(kingdom.id),
    env.DB.prepare("SELECT id,hero_key,hero_name,level,experience,rarity,assigned_to FROM heroes WHERE kingdom_id=? ORDER BY level DESC,id").bind(kingdom.id),
    env.DB.prepare("SELECT dragon_key,dragon_name,level,experience,bond FROM dragons WHERE kingdom_id=?").bind(kingdom.id),
    env.DB.prepare("SELECT research_key,level FROM research WHERE kingdom_id=?").bind(kingdom.id),
    env.DB.prepare(
      "SELECT wt.id,wt.name,wt.terrain,CASE WHEN wt.territory_kind='castle' THEN wt.x-? ELSE wt.x END AS x,CASE WHEN wt.territory_kind='castle' THEN wt.z-? ELSE wt.z END AS z,wt.x AS world_x,wt.z AS world_z,wt.map_region AS world_region,wt.territory_key,wt.shield_until,wt.resource_type,wt.resource_rate,wt.owner_kingdom_id,wt.level,wt.alliance_id,COALESCE((SELECT a.tag FROM alliances a WHERE a.id=wt.alliance_id),'') AS controlling_alliance_tag,CASE WHEN wt.territory_key LIKE 'royal_throne_%' THEN 'throne' ELSE wt.territory_kind END AS territory_kind,owner.id AS kingdom_id,owner.kingdom_name,owner.castle_level,owner.power,owner.equipped_skin_id AS castle_skin_id,COALESCE(n.nickname,op.name) AS commander_name,COALESCE((SELECT a.tag FROM alliance_members am JOIN alliances a ON a.id=am.alliance_id WHERE am.kingdom_id=owner.id),'') AS alliance_tag FROM world_territories wt LEFT JOIN kingdoms owner ON owner.id=wt.owner_kingdom_id LEFT JOIN players op ON op.id=owner.player_id LEFT JOIN player_nicknames n ON n.player_id=op.id WHERE wt.map_region=? AND (wt.territory_kind='resource' OR (wt.territory_kind='castle' AND wt.owner_kingdom_id<>? AND wt.x BETWEEN ? AND ? AND wt.z BETWEEN ? AND ?)) ORDER BY wt.territory_kind,wt.id LIMIT 250"
    ).bind(
      canonicalWorldEnabled(env) ? 0 : Number(kingdom.map_x) || 0,
      canonicalWorldEnabled(env) ? 0 : Number(kingdom.map_z) || 0,
      Number(kingdom.map_region) || 1,
      kingdom.id,
      (Number(kingdom.map_x) || 0) - 55,
      (Number(kingdom.map_x) || 0) + 55,
      (Number(kingdom.map_z) || 0) - 45,
      (Number(kingdom.map_z) || 0) + 45
    ),
    env.DB.prepare(monsterHuntAccountingEnabled(env) ? "SELECT m.id,CASE WHEN h.march_id IS NULL THEN m.march_type ELSE 'hunt' END AS march_type,m.status,m.started_at,m.arrives_at,m.target_territory_id,m.units_json,t.x AS target_x,t.z AS target_z,h.monster_id,w.name AS monster_name,w.x AS monster_x,w.z AS monster_z,h.outcome AS hunt_outcome,h.damage_dealt AS hunt_damage FROM marches m LEFT JOIN monster_hunt_marches h ON h.march_id=m.id LEFT JOIN world_monsters w ON w.id=h.monster_id LEFT JOIN world_territories t ON t.id=m.target_territory_id AND t.map_region=? WHERE m.kingdom_id=? ORDER BY m.id DESC LIMIT 20" : "SELECT m.id,m.march_type,m.status,m.started_at,m.arrives_at,m.target_territory_id,m.units_json,t.x AS target_x,t.z AS target_z FROM marches m LEFT JOIN world_territories t ON t.id=m.target_territory_id AND t.map_region=? WHERE m.kingdom_id=? ORDER BY m.id DESC LIMIT 20").bind(Number(kingdom.map_region) || 1, kingdom.id),
    env.DB.prepare("SELECT id,battle_type,attacker_power,defender_power,winner_kingdom_id,losses_json,rewards_json,created_at,CASE WHEN replay_expires_at>unixepoch() AND replay_json<>'{}' THEN 1 ELSE 0 END AS has_replay FROM battle_reports WHERE attacker_kingdom_id=? OR defender_kingdom_id=? ORDER BY id DESC LIMIT 20").bind(kingdom.id, kingdom.id),
    env.DB.prepare(
      "SELECT hi.*,vhc.hero_name AS seasonal_hero_name,vhc.rarity AS seasonal_rarity,vhc.description AS seasonal_description,vhc.stats_json AS seasonal_stats_json,vhc.base_level AS seasonal_base_level FROM hero_inventory hi LEFT JOIN valhalla_hero_catalog vhc ON vhc.hero_key=hi.hero_key WHERE hi.kingdom_id=? ORDER BY hi.level DESC,hi.stars DESC,hi.hero_key"
    ).bind(kingdom.id),
    env.DB.prepare("SELECT hero_key,rarity,result_type,created_at FROM hero_summon_history WHERE kingdom_id=? ORDER BY id DESC LIMIT 20").bind(kingdom.id),
    env.DB.prepare("SELECT item_key,quantity FROM inventory_items WHERE kingdom_id=? AND quantity>0 ORDER BY item_key").bind(kingdom.id),
    env.DB.prepare("SELECT id,event_type,payload_json FROM kingdom_events WHERE kingdom_id=? AND event_type!='__internal_action_guard' ORDER BY id DESC LIMIT 15").bind(kingdom.id),
    env.DB.prepare("SELECT id,queue_type,queue_slot,target_key,quantity,from_level,to_level,reward_item,status,started_at,completes_at,completed_at FROM kingdom_queues WHERE kingdom_id=? ORDER BY CASE WHEN status='running' THEN 0 ELSE 1 END,queue_type,queue_slot,id DESC LIMIT 20").bind(kingdom.id),
    env.DB.prepare("SELECT s.id,s.name,s.price_brl,s.attack_bonus_percent,s.defense_bonus_percent,ps.unlocked_at FROM player_skins ps JOIN skins s ON s.id=ps.skin_id WHERE ps.player_id=? ORDER BY s.id").bind(p.id)
  ]);
  const fresh = stateResults[0]?.results?.[0] || null;
  const buildings = stateResults[1], troops = stateResults[2], heroes = stateResults[3];
  const dragon = stateResults[4]?.results?.[0] || null, research = stateResults[5];
  const territories = stateResults[6], marches = stateResults[7], reports = stateResults[8];
  const heroInventory = stateResults[9], heroHistory = stateResults[10], inventoryItems = stateResults[11];
  const recentEvents = stateResults[12], queues = stateResults[13], castleSkins = stateResults[14];
  const [pendingInvites, alliance] = await env.DB.batch([
    env.DB.prepare("SELECT i.id,i.created_at,a.name,a.tag FROM alliance_invites i JOIN alliances a ON a.id=i.alliance_id WHERE i.target_kingdom_id=? ORDER BY i.id DESC").bind(kingdom.id),
    env.DB.prepare("SELECT a.id,a.name,a.tag,a.description,a.level,a.xp,a.max_members,a.territory_count,a.shared_food,a.shared_wood,a.shared_stone,a.shared_iron,a.shared_gold,am.role,am.rank,am.contribution,(SELECT COUNT(*) FROM alliance_members x WHERE x.alliance_id=a.id) AS member_count FROM alliance_members am JOIN alliances a ON a.id=am.alliance_id WHERE am.kingdom_id=?").bind(kingdom.id)
  ]);
  const allianceRow = alliance?.results?.[0] || null;
  let allianceDetails = null;
  if (allianceRow) {
    const [members, chat, invites, wars] = await env.DB.batch([
      env.DB.prepare("SELECT am.kingdom_id,am.rank,am.contribution,k.kingdom_name,k.power FROM alliance_members am JOIN kingdoms k ON k.id=am.kingdom_id WHERE am.alliance_id=? ORDER BY CASE am.rank WHEN 'lider' THEN 4 WHEN 'co_lider' THEN 3 WHEN 'oficial' THEN 2 ELSE 1 END DESC,k.power DESC").bind(allianceRow.id),
      env.DB.prepare("SELECT c.id,c.message,c.created_at,k.kingdom_name FROM alliance_chat c JOIN kingdoms k ON k.id=c.kingdom_id WHERE c.alliance_id=? AND EXISTS(SELECT 1 FROM alliance_members WHERE alliance_id=c.alliance_id AND kingdom_id=?) ORDER BY c.id DESC LIMIT 50").bind(allianceRow.id, kingdom.id),
      env.DB.prepare("SELECT i.id,i.created_at,a.name,a.tag FROM alliance_invites i JOIN alliances a ON a.id=i.alliance_id WHERE i.target_kingdom_id=? ORDER BY i.id DESC").bind(kingdom.id),
      env.DB.prepare("SELECT w.id,w.alliance_a_id,w.alliance_b_id,w.starts_at,w.ends_at,w.status,w.score_a,w.score_b,aa.name AS alliance_a_name,aa.tag AS alliance_a_tag,ab.name AS alliance_b_name,ab.tag AS alliance_b_tag FROM alliance_wars w JOIN alliances aa ON aa.id=w.alliance_a_id JOIN alliances ab ON ab.id=w.alliance_b_id WHERE (w.alliance_a_id=? OR w.alliance_b_id=?) ORDER BY w.id DESC LIMIT 10").bind(allianceRow.id, allianceRow.id)
    ]);
    allianceDetails = { ...allianceRow, members: members.results || [], chat: (chat.results || []).reverse(), invites: invites.results || [], wars: wars.results || [] };
  }
  const totalTroops = (troops.results || []).reduce((n, u) => n + Number(u.quantity || 0), 0);
  const barracksLevel = Math.max(1, Number((buildings.results || []).find((row) => row.building_type === "barracks")?.level || 1));
  const troopCapacity = barracksLevel * TROOP_CAPACITY_PER_BARRACKS_LEVEL;
  const fieldTroops = (marches.results || []).filter((row) => row.status === "marching").reduce((total, row) => {
    try {
      return total + Object.values(JSON.parse(row.units_json || "{}")).reduce((sum, value) => sum + Math.max(0, Math.floor(Number(value) || 0)), 0);
    } catch {
      return total;
    }
  }, 0);
  const queuedTraining = (queues.results || []).filter((row) => row.queue_type === "training" && row.status === "running").reduce((sum, row) => sum + Math.max(0, Number(row.quantity) || 0), 0);
  const woundedTroops = hospitalEnabled(env) ? (troops.results || []).reduce((n, u) => n + Number(u.wounded || 0), 0) : 0;
  const rallyTroops = await detachedTroops(env, kingdom.id);
  const armyCount = totalTroops + fieldTroops + queuedTraining + woundedTroops + rallyTroops;
  const hospital = hospitalEnabled(env) ? { capacity: hospitalScienceCapacity((buildings.results || []).find((b) => b.building_type === "hospital")?.level, (research.results || []).find((r) => r.research_key === "military_medicine")?.level), wounded: woundedTroops, maxTreatment: HOSPITAL_HEAL_MAX, patients: (troops.results || []).filter((u) => u.wounded > 0 && Object.hasOwn(UNITS, u.unit_type)).map((u) => ({ unit: u.unit_type, tier: u.tier, wounded: u.wounded, label: UNITS[u.unit_type].label, foodPerUnit: hospitalHealCost(1, UNITS[u.unit_type].food) })) } : null;
  const academyLevel = (buildings.results || []).find((row) => row.building_type === "academy")?.level || 0;
  const militaryLevel = (research.results || []).find((row) => row.research_key === "military")?.level || 0;
  const topMarchHero = [...heroInventory.results || []].sort((a, b) => {
    const rank = { white: 1, blue: 2, purple: 3, gold: 4 };
    return (rank[b.rarity] || 0) - (rank[a.rarity] || 0) || Number(b.level || 0) - Number(a.level || 0) || Number(b.stars || 0) - Number(a.stars || 0);
  })[0] || null;
  const marchLimit = marchCapacity({
    castleLevel: fresh?.castle_level,
    academyLevel,
    militaryResearchLevel: militaryLevel,
    hero: topMarchHero ? { ...topMarchHero, name: topMarchHero.hero_key } : null
  });
  const marchQueues = marchSlots({ castleLevel: fresh?.castle_level, militaryLevel, active: fresh?.active_marches });
  const shop = await getShopState(env, kingdom.id);
  const heroShop = await getHeroShopState(env, kingdom.id, shop.cycle);
  const cosmetics = await getCosmeticState(env, kingdom.id);
  const equipmentRows = await ensureEquipmentTables(env, kingdom.id);
  const fragmentRows = (await env.DB.prepare("SELECT item_key,quantity FROM inventory_items WHERE kingdom_id=? AND item_key IN ('mat_fragmento_ferro','mat_cristal_azul','mat_cristal_roxo','mat_essencia_dourada','mat_pedra_reforco')").bind(kingdom.id).all()).results || [];
  const matBalance = (key) => Number(fragmentRows.find((row) => row.item_key === key)?.quantity || 0);
  const equipmentFragments = Object.fromEntries(Object.entries(FRAGMENT_RECIPES).map(([rarity, recipe]) => [rarity, { ...recipe, balance: matBalance(MATERIAL_BY_RARITY[rarity]), materialName: MATERIAL_NAMES[rarity], art: MATERIAL_ART[rarity], pedraBalance: matBalance("mat_pedra_reforco"), pedraCosts: PEDRA_REFORCO_COSTS }]));
  const heroEquipment = (await env.DB.prepare("SELECT he.hero_id,h.hero_name,he.slot,he.item_key,he.level FROM hero_equipment he JOIN heroes h ON h.id=he.hero_id WHERE h.kingdom_id=? ORDER BY h.level DESC,h.id,he.slot").bind(kingdom.id).all()).results || [];
  const equippedByItem = new Map(heroEquipment.map((item) => [item.item_key, Number(item.hero_id)]));
  const equipment = equipmentRows.map((row) => ({ ...equipmentView(row), equippedHeroId: equippedByItem.get(row.item_key) || null })).filter(Boolean);
  const ownedEquipmentKeys = new Set(equipmentRows.map((row) => row.item_key));
  const equipmentCatalog = Object.entries(EQUIPMENT_CATALOG).map(([id, def2]) => ({ ...def2, id, owned: ownedEquipmentKeys.has(id) }));
  const researchLevels = new Map((research.results || []).map((row) => [row.research_key, Number(row.level) || 0]));
  const equipmentResearch = Object.entries(EQUIPMENT_RESEARCH).map(([id, def2]) => {
    const level3 = researchLevels.get(id) || 0;
    return { ...def2, id, level: level3, nextCost: Object.fromEntries(Object.entries(def2.cost).map(([resource, amount]) => [resource, amount * (level3 + 1)])) };
  });
  const activeHeroKey = (heroInventory.results || [])[0]?.hero_key || (heroes.results || [])[0]?.hero_key;
  const activeHeroId = Number((heroes.results || []).find((hero) => hero.hero_key === activeHeroKey)?.id || 0);
  const activeGearRows = heroEquipment.filter((item) => Number(item.hero_id) === activeHeroId).map((item) => equipmentRows.find((row) => row.item_key === item.item_key)).filter(Boolean);
  const activeGear = equipmentBonuses(activeGearRows, research.results || []);
  const equipmentProgression = buildEquipmentProgression(equipmentRows);
  const activeCastleSkinRow = (castleSkins.results || []).find((row) => Number(row.id) === Number(fresh?.equipped_skin_id)) || null;
  const activeCastleSkin = castleSkinCombatView(activeCastleSkinRow);
  const petState = await getPetsState(env, kingdom.id);
  const [dragonOwnedRows, mailRows, huntRows] = await env.DB.batch([
    env.DB.prepare("SELECT dragon_key,level,experience,bond FROM kingdom_dragons WHERE kingdom_id=? ORDER BY dragon_key").bind(kingdom.id),
    env.DB.prepare("SELECT id,source_key,title,body,reward_key,read_at,claimed_at,created_at FROM kingdom_mailbox WHERE kingdom_id=? ORDER BY id DESC LIMIT 50").bind(kingdom.id),
    ...monsterHuntAccountingEnabled(env) ? [
      env.DB.prepare("SELECT energy,updated_at FROM monster_hunt_progress WHERE kingdom_id=?").bind(kingdom.id)
    ] : []
  ]);
  const dragonCollection = getDragonCollectionView((dragonOwnedRows.results || []).map((row) => row.dragon_key), dragon?.dragon_key, dragon?.level, dragon?.bond, dragonOwnedRows.results || []);
  const advancedState = advanced4xEnabled(env) ? await Promise.all([
    ensureIntermediateResources(env, kingdom.id),
    env.DB.prepare("SELECT id,defense_type,grid_x,grid_z,width,height,level FROM city_defenses WHERE kingdom_id=? ORDER BY id").bind(kingdom.id).all(),
    getKingdomProgression(env, kingdom.id)
  ]) : null;
  const playerProfile = commanderProfile({
    progression: advancedState?.[2],
    power,
    gear: equipment.filter((item) => item.equippedHeroId === activeHeroId),
    gearBonuses: activeGear,
    energyRow: huntRows ? huntRows.results?.[0] ?? null : void 0,
    now: Math.floor(Date.now() / 1e3)
  });
  const specialCityBuildings = specialCityEnabled(env) ? (await env.DB.prepare("SELECT building_type,grid_x,grid_z,width,height FROM city_special_buildings WHERE kingdom_id=? ORDER BY building_type").bind(kingdom.id).all()).results || [] : [];
  const resourceExpeditions = expeditionAccountingEnabled(env) ? await listKingdomResourceExpeditions(env.DB, { kingdomId: kingdom.id }) : [];
  let civilization = null;
  if (civilizationEnabled(env)) {
    try {
      civilization = await getKingdomCivilization(env, kingdom.id);
    } catch (error) {
      console.error("civilization_state_failed", String(error?.message || error));
    }
  }
  const castleShield = await castleShieldState(env, kingdom.id);
  const teleportRow = await env.DB.prepare("SELECT last_teleport_at,teleport_count FROM kingdom_teleports WHERE kingdom_id=?").bind(kingdom.id).first().catch(() => null);
  const wallHeroRow = (heroes.results || []).find((h) => h.assigned_to === "defense:wall") || null;
  const bonusBreakdown = bonusBreakdownView({ gear: activeGear, heroBonus: getHeroCombatBonuses((heroInventory.results || [])[0] || {}), dragonBonus: getDragonCombatBonuses(dragon || {}), prestige: getCastleVipBonuses(fresh?.prestige), skin: activeCastleSkin, skinSet: cosmetics.skinSetBonuses, civilization });
  return {
    serverTimeMs: Date.now(),
    civilization,
    resourceExpeditions,
    resourceExpeditionOverflowEnabled: expeditionOverflowAccessEnabled(env),
    resourceExpeditionDispatchEnabled: expeditionDispatchEnabled(env),
    worldCoordinateSpace: canonicalWorldEnabled(env) ? "absolute-v1" : "legacy",
    activeCommanderHeroId: activeHeroId || null,
    activeCommanderHeroKey: activeHeroKey || null,
    heroSummonOptions: HERO_SUMMON_OPTIONS,
    trainingOptions: TRAINING_OPTIONS,
    trainingTierCaps: Object.fromEntries((buildings.results || []).map((b) => [b.building_type, Math.min(19, b.level)])),
    buildingUpgradeOptions: Object.fromEntries((buildings.results || []).map((b) => [b.building_type, buildingUpgradeOption(b.building_type, b.level)])),
    legacyWorldGatherEnabled: !legacyGatherAdmissionBlocked(env),
    worldGatherFixedAmount: env.ENVIRONMENT === "beta" && env.BETA_GATHERING_5M_ENABLED === "true" ? 5e6 : null,
    academyScience: scienceEnabled(env) ? scienceView(research.results || [], academyLevel, fresh || {}) : null,
    hospital,
    specialCityBuildings,
    specialCityCatalog: specialCityEnabled(env) ? SPECIAL_CITY_CATALOG : null,
    advanced4xEnabled: Boolean(advancedState),
    intermediateResources: advancedState?.[0] || null,
    cityDefenses: advancedState?.[1]?.results || [],
    playerProgression: advancedState?.[2] || null,
    defenseCatalog: advancedState ? DEFENSE_CATALOG : null,
    castleVip: getCastleVipState(fresh),
    equipmentFragments,
    dragonCollection,
    mailbox: mailRows.results || [],
    equipment,
    heroEquipment,
    equipmentCatalog,
    equipmentResearch,
    equipmentProgression,
    equipmentBonuses: activeGear,
    activeCastleSkin,
    cosmetics,
    castleSkins: castleSkins.results || [],
    heroShop,
    player: { player_id: p.player_id, name: p.name, nickname: p.nickname || null, gems: p.gems },
    pets: petState.pets,
    petBonuses: petState.bonuses,
    petGold: petState.gold,
    kingdom: fresh,
    shop,
    castleMaterials: CASTLE_MATERIALS,
    recentEvents: recentEvents.results || [],
    inventoryItems: inventoryItems.results || [],
    cityLayout: cityLayoutConfig(),
    buildings: buildings.results || [],
    troops: troops.results || [],
    heroes: heroes.results || [],
    heroInventory: (heroInventory.results || []).map(heroView),
    heroSummonOdds: getHeroSummonOdds(),
    heroSummonHistory: heroHistory.results || [],
    dragon,
    research: research.results || [],
    researchBonuses: { troopDefensePercent: Math.min(30, Math.max(0, Number((research.results || []).find((x) => x.research_key === "defense")?.level || 0))) },
    castleShield,
    wallHero: wallHeroRow ? { heroKey: wallHeroRow.hero_key, name: wallHeroRow.hero_name, level: wallHeroRow.level } : null,
    teleport: { cooldownSeconds: 86400, lastTeleportAt: teleportRow?.last_teleport_at ?? null, cooldownUntil: teleportRow ? Number(teleportRow.last_teleport_at) + 86400 : null, count: teleportRow?.teleport_count ?? 0, itemKey: "teleport_scroll" },
    bonusBreakdown,
    combatBonuses: { castlePowerPercent: Math.min(30, Math.max(0, Number(fresh?.castle_level || 1))), castleSkinAttackPercent: activeCastleSkin.attackPercent, castleSkinDefensePercent: activeCastleSkin.defensePercent, legendarySetActive: activeGear.legendarySetActive === true },
    territories: territories.results || [],
    marches: marches.results || [],
    battleReports: reports.results || [],
    alliance: allianceDetails,
    pendingInvites: pendingInvites.results || [],
    queues: queues.results || [],
    totalTroops,
    fieldTroops,
    rallyTroops,
    queuedTraining,
    armyCount,
    troopCapacity,
    marchCapacity: marchLimit,
    marchSlots: marchQueues,
    playerProfile
  };
}
async function gameAction(env, playerId, body) {
  const p = await env.DB.prepare("SELECT id FROM players WHERE player_id=?").bind(playerId).first();
  if (!p) return json5({ error: "Jogador n\xE3o encontrado." }, 404);
  const k = await env.DB.prepare("SELECT * FROM kingdoms WHERE player_id=?").bind(p.id).first();
  if (!k) return json5({ error: "Reino n\xE3o encontrado." }, 404);
  await syncHeroSystems(env, k.id);
  await applyProduction(env, k.id);
  const type = String(body.type || "");
  let battleOutcome = null;
  if (type === "set_nickname") {
    const nickname = String(body.nickname || "").normalize("NFKC").trim();
    if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(nickname)) return json5({ error: "Use um nickname de 3 a 20 caracteres: letras, n\xFAmeros, _ ou -." }, 400);
    const nicknameKey = nickname.toLocaleLowerCase("en-US");
    try {
      await env.DB.prepare("INSERT INTO player_nicknames(player_id,nickname,nickname_key) VALUES(?,?,?) ON CONFLICT(player_id) DO UPDATE SET nickname=excluded.nickname,nickname_key=excluded.nickname_key").bind(p.id, nickname, nicknameKey).run();
    } catch (error) {
      const conflict = await env.DB.prepare("SELECT player_id FROM player_nicknames WHERE nickname_key=?").bind(nicknameKey).first();
      if (conflict && Number(conflict.player_id) !== Number(p.id)) return json5({ error: "Este nickname j\xE1 est\xE1 em uso. Escolha outro." }, 409);
      throw error;
    }
  } else if (type === "castle_skin_equip") {
    const rawSkinId = body.skinId;
    if (rawSkinId === null || rawSkinId === void 0 || rawSkinId === "") {
      await env.DB.batch([
        env.DB.prepare("UPDATE kingdoms SET equipped_skin_id=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND equipped_skin_id IS NOT NULL").bind(k.id),
        env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()=1").bind(k.id, "castle_skin_unequipped", "{}")
      ]);
    } else {
      const skinId = Number(rawSkinId);
      if (!Number.isSafeInteger(skinId) || skinId < 1) return json5({ error: "Skin de castelo inv\xE1lida." }, 400);
      const result = await env.DB.batch([
        env.DB.prepare("UPDATE kingdoms SET equipped_skin_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND equipped_skin_id IS NOT ? AND EXISTS(SELECT 1 FROM player_skins WHERE player_id=? AND skin_id=?)").bind(skinId, k.id, skinId, p.id, skinId),
        env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()=1").bind(k.id, "castle_skin_equipped", JSON.stringify({ skinId })),
        env.DB.prepare("SELECT 1 AS owned FROM player_skins WHERE player_id=? AND skin_id=?").bind(p.id, skinId)
      ]);
      if (!result[2]?.results?.length) return json5({ error: "Voc\xEA n\xE3o possui esta skin." }, 404);
    }
  } else if (type === "equipment_craft") {
    const itemKey = String(body.itemId || ""), def2 = EQUIPMENT_CATALOG[itemKey];
    if (!def2 || !def2.craft) return json5({ error: "Projeto de forja inv\xE1lido." }, 400);
    const owned = await ensureEquipmentTables(env, k.id);
    if (owned.some((row) => row.item_key === itemKey)) return json5({ error: "Voc\xEA j\xE1 possui este equipamento." }, 409);
    if (def2.requiresItem) {
      const predecessor = owned.find((row) => row.item_key === def2.requiresItem);
      if (!predecessor) return json5({ error: "Progress\xE3o bloqueada: forje primeiro " + (EQUIPMENT_CATALOG[def2.requiresItem]?.name || def2.requiresItem) + " (" + (EQUIPMENT_CATALOG[def2.requiresItem]?.tierLabel || "raridade anterior") + ")." }, 409);
      if (Number(predecessor.is_locked)) return json5({ error: "Destrave a pe\xE7a anterior antes de avan\xE7ar para a pr\xF3xima raridade." }, 409);
    }
    for (const [researchKey, requiredLevel] of Object.entries(def2.requiredResearch || {})) {
      const current = await env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key=?").bind(k.id, researchKey).first();
      if (Number(current?.level || 0) < requiredLevel) return json5({ error: "Pesquise " + (EQUIPMENT_RESEARCH[researchKey]?.name || researchKey) + " n\xEDvel " + requiredLevel + " antes de forjar esta pe\xE7a." }, 409);
    }
    const goldCost = Math.max(0, Math.floor(Number(def2.craft.gold) || 0)), ironCost = Math.max(0, Math.floor(Number(def2.craft.iron) || 0));
    const actionId = crypto.randomUUID(), guard = "EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?)";
    const result = await env.DB.batch([
      env.DB.prepare("UPDATE kingdoms SET gold=gold-?,iron=iron-?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND gold>=? AND iron>=? AND NOT EXISTS(SELECT 1 FROM kingdom_equipment WHERE kingdom_id=? AND item_key=?)" + (def2.requiresItem ? " AND EXISTS(SELECT 1 FROM kingdom_equipment WHERE kingdom_id=? AND item_key=? AND is_locked=0)" : "")).bind(...[goldCost, ironCost, k.id, goldCost, ironCost, k.id, itemKey, ...def2.requiresItem ? [k.id, def2.requiresItem] : []]),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id, "__internal_action_guard", actionId),
      env.DB.prepare("INSERT INTO kingdom_equipment(kingdom_id,item_key,level,is_locked) SELECT ?,?,1,0 WHERE " + guard).bind(k.id, itemKey, k.id, actionId),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE " + guard).bind(k.id, "equipment_crafted", JSON.stringify({ item: itemKey, gold: goldCost, iron: ironCost }), k.id, actionId),
      env.DB.prepare("DELETE FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?").bind(k.id, actionId)
    ]);
    if (!result[0]?.meta?.changes) return json5({ error: "Ouro ou ferro insuficiente, ou projeto j\xE1 forjado." }, 409);
  } else if (type === "equipment_upgrade") {
    const itemKey = String(body.itemId || ""), def2 = EQUIPMENT_CATALOG[itemKey];
    if (!def2) return json5({ error: "Equipamento inv\xE1lido." }, 400);
    const rows2 = await ensureEquipmentTables(env, k.id), row = rows2.find((x) => x.item_key === itemKey);
    if (!row) return json5({ error: "Equipamento n\xE3o encontrado." }, 404);
    if (Number(row.is_locked)) return json5({ error: "Destrave o equipamento antes de evoluir." }, 409);
    const level3 = Number(row.level);
    if (env.ENVIRONMENT === "beta" || body.expectedLevel !== void 0) {
      if (!Number.isSafeInteger(body.expectedLevel) || body.expectedLevel < 1)
        return json5({ error: "Informe o n\xEDvel atual do equipamento." }, 400);
      if (body.expectedLevel !== level3)
        return json5({ error: "N\xEDvel desatualizado. Sincronize o equipamento antes de evoluir." }, 409);
    }
    if (level3 >= def2.maxLevel) return json5({ error: "Este equipamento j\xE1 atingiu o n\xEDvel m\xE1ximo." }, 409);
    const multiplier = { comum: 1, raro: 1.1, epico: 1.2, lendario: 1.5 }[def2.rarity] || 1;
    const cost = Math.floor(100 * Math.pow(1.3, level3) * multiplier);
    const actionId = crypto.randomUUID(), guard = "EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?)";
    const statements = [
      env.DB.prepare("UPDATE kingdoms SET gold=gold-?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND gold>=? AND EXISTS(SELECT 1 FROM kingdom_equipment WHERE kingdom_id=? AND item_key=? AND level=? AND is_locked=0)").bind(cost, k.id, cost, k.id, itemKey, level3),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id, "__internal_action_guard", actionId),
      env.DB.prepare("UPDATE kingdom_equipment SET level=level+1,updated_at=CURRENT_TIMESTAMP WHERE kingdom_id=? AND item_key=? AND level=? AND is_locked=0 AND " + guard).bind(k.id, itemKey, level3, k.id, actionId),
      env.DB.prepare("UPDATE hero_equipment SET level=? WHERE item_key=? AND hero_id IN (SELECT id FROM heroes WHERE kingdom_id=?) AND " + guard).bind(level3 + 1, itemKey, k.id, k.id, actionId),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE " + guard).bind(k.id, "equipment_upgraded", JSON.stringify({ item: itemKey, from: level3, to: level3 + 1, cost }), k.id, actionId),
      env.DB.prepare("DELETE FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?").bind(k.id, actionId)
    ];
    const result = await env.DB.batch(statements);
    if (!result[0]?.meta?.changes || !result[2]?.meta?.changes) return json5({ error: "Ouro insuficiente ou equipamento alterado. Atualize e tente novamente." }, 409);
  } else if (type === "equipment_fragment_forge") {
    const rarity = String(body.rarity || "");
    if (!Object.hasOwn(FRAGMENT_RECIPES, rarity)) return json5({ error: "Fragmento inv\xE1lido." }, 400);
    const recipe = FRAGMENT_RECIPES[rarity];
    const result = await env.DB.batch([
      env.DB.prepare("UPDATE kingdoms SET gold=gold-?,iron=iron-? WHERE id=? AND gold>=? AND iron>=? AND castle_level>=?").bind(recipe.gold, recipe.iron, k.id, recipe.gold, recipe.iron, recipe.castle),
      env.DB.prepare("INSERT INTO inventory_items(kingdom_id,item_key,quantity) SELECT ?,?,? WHERE changes()=1 ON CONFLICT(kingdom_id,item_key) DO UPDATE SET quantity=quantity+excluded.quantity").bind(k.id, MATERIAL_BY_RARITY[rarity], recipe.quantity)
    ]);
    if (result[0]?.meta?.changes !== 1 || result[1]?.meta?.changes !== 1) return json5({ error: "Recursos insuficientes ou n\xEDvel de castelo indispon\xEDvel." }, 409);
  } else if (type === "equipment_enhance") {
    const itemKey = String(body.itemId || "");
    if (!Object.hasOwn(EQUIPMENT_CATALOG, itemKey)) return json5({ error: "Equipamento inv\xE1lido." }, 400);
    const def2 = EQUIPMENT_CATALOG[itemKey], expected = body.expectedEnhancement;
    if (!Number.isSafeInteger(expected) || expected < 0 || expected >= 10) return json5({ error: "Refor\xE7o inv\xE1lido ou m\xE1ximo." }, 400);
    const cost = enhancementCost(expected);
    if (cost === null) return json5({ error: "Custo de refor\xE7o indispon\xEDvel." }, 409);
    const result = await env.DB.batch([
      env.DB.prepare("UPDATE inventory_items SET quantity=quantity-? WHERE kingdom_id=? AND item_key=? AND quantity>=? AND EXISTS(SELECT 1 FROM kingdom_equipment WHERE kingdom_id=? AND item_key=? AND enhancement=? AND is_locked=0) AND EXISTS(SELECT 1 FROM inventory_items WHERE kingdom_id=? AND item_key='mat_pedra_reforco' AND quantity>=?)").bind(cost, k.id, MATERIAL_BY_RARITY[def2.rarity], cost, k.id, itemKey, expected, k.id, PEDRA_REFORCO_COSTS[expected]),
      env.DB.prepare("UPDATE inventory_items SET quantity=quantity-? WHERE kingdom_id=? AND item_key='mat_pedra_reforco' AND quantity>=? AND changes()=1").bind(PEDRA_REFORCO_COSTS[expected], k.id, PEDRA_REFORCO_COSTS[expected]),
      env.DB.prepare("UPDATE kingdom_equipment SET enhancement=enhancement+1,updated_at=CURRENT_TIMESTAMP WHERE kingdom_id=? AND item_key=? AND enhancement=? AND is_locked=0 AND changes()=1").bind(k.id, itemKey, expected),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()=1").bind(k.id, "equipment_enhanced", JSON.stringify({ item: itemKey, from: expected, to: expected + 1, rarity: def2.rarity, cost }))
    ]);
    if (result[0]?.meta?.changes !== 1 || result[1]?.meta?.changes !== 1 || result[2]?.meta?.changes !== 1) return json5({ error: "Material insuficiente para o reforco: pede o material da raridade e Pedra de Reforco. Cace monstros, abra o Bau de Materiais ou forje o material aqui." }, 409);
  } else if (type === "material_chest_open") {
    const chestLoot = [["mat_fragmento_ferro", 20], ["mat_cristal_azul", 10], ["mat_cristal_roxo", 5], ["mat_essencia_dourada", 2], ["mat_pedra_reforco", 5], ["item_pergaminho_aceleracao", 1]];
    const result = await env.DB.batch([
      env.DB.prepare("UPDATE inventory_items SET quantity=quantity-1 WHERE kingdom_id=? AND item_key='item_bau_materiais' AND quantity>=1 AND EXISTS(SELECT 1 FROM inventory_items WHERE kingdom_id=? AND item_key='item_chave_bau' AND quantity>=1)").bind(k.id, k.id),
      env.DB.prepare("UPDATE inventory_items SET quantity=quantity-1 WHERE kingdom_id=? AND item_key='item_chave_bau' AND quantity>=1 AND changes()=1").bind(k.id),
      ...chestLoot.map(([key, qty]) => env.DB.prepare("INSERT INTO inventory_items(kingdom_id,item_key,quantity) SELECT ?,?,? WHERE changes()=1 ON CONFLICT(kingdom_id,item_key) DO UPDATE SET quantity=quantity+excluded.quantity").bind(k.id, key, qty))
    ]);
    if (result[0]?.meta?.changes !== 1 || result[1]?.meta?.changes !== 1) return json5({ error: "Você precisa de 1 Baú de Materiais e 1 Chave do Baú na mochila. O baú cai nos monstros Nv. 12 e 18." }, 409);
  } else if (type === "speed_scroll_use") {
    const result = await env.DB.batch([
      env.DB.prepare("UPDATE kingdom_queues SET completes_at=strftime('%Y-%m-%dT%H:%M:%fZ', completes_at, '-30 minutes') WHERE id=(SELECT id FROM kingdom_queues WHERE kingdom_id=? AND status='running' ORDER BY completes_at ASC LIMIT 1) AND EXISTS(SELECT 1 FROM inventory_items WHERE kingdom_id=? AND item_key='item_pergaminho_aceleracao' AND quantity>=1)").bind(k.id, k.id),
      env.DB.prepare("UPDATE inventory_items SET quantity=quantity-1 WHERE kingdom_id=? AND item_key='item_pergaminho_aceleracao' AND quantity>=1 AND changes()=1").bind(k.id)
    ]);
    if (result[0]?.meta?.changes !== 1 || result[1]?.meta?.changes !== 1) return json5({ error: "Sem Pergaminho de Aceleração ou sem fila em andamento para acelerar." }, 409);
  } else if (type === "dragon_egg_hatch") {
    const eggKey = String(body.itemKey || "");
    const egg = Object.hasOwn(DRAGON_EGGS, eggKey) ? DRAGON_EGGS[eggKey] : null;
    if (!egg) return json5({ error: "Ovo inválido." }, 400);
    const nowSec = Math.floor(Date.now() / 1000);
    const incubating = await env.DB.prepare("SELECT id,payload_json FROM kingdom_events WHERE kingdom_id=? AND event_type='dragon_egg_incubating' ORDER BY id DESC LIMIT 1").bind(k.id).first();
    if (incubating) {
      let payload = {}; try { payload = JSON.parse(incubating.payload_json); } catch {}
      if (Number(payload.readyAt || 0) > nowSec) return json5({ error: "O ovo ainda está chocando no Ninho de Dragões. Faltam " + Math.ceil((Number(payload.readyAt) - nowSec) / 60) + " min para nascer. Toque de novo quando o tempo acabar." }, 409);
      const born = await env.DB.batch([
        env.DB.prepare("DELETE FROM kingdom_events WHERE id=? AND kingdom_id=? AND event_type='dragon_egg_incubating'").bind(incubating.id, k.id),
        env.DB.prepare("INSERT OR IGNORE INTO kingdom_dragons(kingdom_id,dragon_key,source) SELECT ?,?,'game' WHERE changes()=1").bind(k.id, String(payload.dragonKey || "")),
        env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,'dragon_egg_hatched',? WHERE changes()=1").bind(k.id, JSON.stringify({ egg: payload.egg, dragonKey: payload.dragonKey }))
      ]);
      if (!born[0]?.meta?.changes) return json5({ error: "Choca já recolhida. Atualize o reino." }, 409);
    } else {
      const ownedRows = (await env.DB.prepare("SELECT dragon_key FROM kingdom_dragons WHERE kingdom_id=?").bind(k.id).all()).results || [];
      const ownedKeys = new Set(ownedRows.map((row) => row.dragon_key));
      const target = DRAGON_CATALOG.find((d) => d.rarity === egg.rarity && !ownedKeys.has(d.key));
      if (!target) return json5({ error: "Você já tem todos os dragões desta raridade. Guarde o ovo para um evento futuro." }, 409);
      const readyAt = nowSec + egg.hatchSeconds;
      const started = await env.DB.batch([
        env.DB.prepare("UPDATE inventory_items SET quantity=quantity-1 WHERE kingdom_id=? AND item_key=? AND quantity>=1 AND NOT EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='dragon_egg_incubating')").bind(k.id, eggKey, k.id),
        env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,'dragon_egg_incubating',? WHERE changes()=1").bind(k.id, JSON.stringify({ egg: eggKey, dragonKey: target.key, readyAt }))
      ]);
      if (!started[0]?.meta?.changes || !started[1]?.meta?.changes) return json5({ error: "Sem ovo na mochila ou já há um ovo chocando." }, 409);
    }
  } else if (type === "medalha_use") {
    const result = await env.DB.batch([
      env.DB.prepare("UPDATE inventory_items SET quantity=quantity-1 WHERE kingdom_id=? AND item_key='svip_medal' AND quantity>=1").bind(k.id),
      env.DB.prepare("UPDATE players SET gems=gems+50 WHERE id=? AND changes()=1").bind(p.id)
    ]);
    if (!result[0]?.meta?.changes || !result[1]?.meta?.changes) return json5({ error: "Sem Medalha SVIP na mochila. Ela cai no monstro Nv. 18." }, 409);
  } else if (type === "equipment_equip") {
    const itemKey = String(body.itemId || ""), heroId = Number(body.heroId), def2 = EQUIPMENT_CATALOG[itemKey];
    if (!def2 || !Number.isSafeInteger(heroId) || heroId < 1) return json5({ error: "Equipamento ou her\xF3i inv\xE1lido." }, 400);
    const rows2 = await ensureEquipmentTables(env, k.id), row = rows2.find((x) => x.item_key === itemKey);
    if (!row) return json5({ error: "Equipamento n\xE3o encontrado no invent\xE1rio." }, 404);
    const hero = await env.DB.prepare("SELECT id FROM heroes WHERE id=? AND kingdom_id=?").bind(heroId, k.id).first();
    if (!hero) return json5({ error: "Her\xF3i n\xE3o pertence a este reino." }, 404);
    const result = await env.DB.batch([
      env.DB.prepare("DELETE FROM hero_equipment WHERE item_key=? AND hero_id IN (SELECT id FROM heroes WHERE kingdom_id=?) AND EXISTS(SELECT 1 FROM heroes WHERE id=? AND kingdom_id=?) AND EXISTS(SELECT 1 FROM kingdom_equipment WHERE kingdom_id=? AND item_key=?)").bind(itemKey, k.id, heroId, k.id, k.id, itemKey),
      env.DB.prepare("INSERT INTO hero_equipment(hero_id,slot,item_key,level) SELECT ?,?,ke.item_key,ke.level FROM kingdom_equipment ke JOIN heroes h ON h.id=? AND h.kingdom_id=ke.kingdom_id WHERE ke.kingdom_id=? AND ke.item_key=? ON CONFLICT(hero_id,slot) DO UPDATE SET item_key=excluded.item_key,level=excluded.level").bind(heroId, def2.slot, heroId, k.id, itemKey)
    ]);
    if (result[1]?.meta?.changes !== 1) return json5({ error: "N\xE3o foi poss\xEDvel equipar a pe\xE7a. Sincronize o reino." }, 409);
  } else if (type === "equipment_unequip") {
    const itemKey = String(body.itemId || ""), heroId = Number(body.heroId);
    if (!EQUIPMENT_CATALOG[itemKey] || !Number.isSafeInteger(heroId) || heroId < 1) return json5({ error: "Equipamento ou her\xF3i inv\xE1lido." }, 400);
    const hero = await env.DB.prepare("SELECT id FROM heroes WHERE id=? AND kingdom_id=?").bind(heroId, k.id).first();
    if (!hero) return json5({ error: "Her\xF3i n\xE3o pertence a este reino." }, 404);
    const result = await env.DB.prepare("DELETE FROM hero_equipment WHERE hero_id=? AND item_key=?").bind(heroId, itemKey).run();
    if (!result.meta.changes) return json5({ error: "Este equipamento n\xE3o est\xE1 equipado nesse her\xF3i." }, 409);
  } else if (type === "equipment_lock") {
    const itemKey = String(body.itemId || "");
    if (!EQUIPMENT_CATALOG[itemKey]) return json5({ error: "Equipamento inv\xE1lido." }, 400);
    const rows2 = await ensureEquipmentTables(env, k.id), row = rows2.find((x) => x.item_key === itemKey);
    if (!row) return json5({ error: "Equipamento n\xE3o encontrado." }, 404);
    await env.DB.prepare("UPDATE kingdom_equipment SET is_locked=?,updated_at=CURRENT_TIMESTAMP WHERE kingdom_id=? AND item_key=?").bind(Number(!Number(row.is_locked)), k.id, itemKey).run();
  } else if (type === "skin_set_equip") {
    const itemId = String(body.itemId || ""), skin = Object.hasOwn(PANTHEON_SKIN_ITEMS, itemId) ? PANTHEON_SKIN_ITEMS[itemId] : null;
    if (!skin) return json5({ error: "Pe\xE7a de conjunto inv\xE1lida." }, 400);
    const owned = await env.DB.prepare("SELECT 1 FROM kingdom_cosmetics WHERE kingdom_id=? AND item_id=?").bind(k.id, itemId).first();
    if (!owned) return json5({ error: "Voc\xEA precisa adquirir esta pe\xE7a antes de equip\xE1-la." }, 404);
    const result = await env.DB.batch([
      env.DB.prepare("UPDATE kingdom_cosmetics SET equipped_slot=NULL WHERE kingdom_id=? AND equipped_slot=? AND EXISTS(SELECT 1 FROM kingdom_cosmetics WHERE kingdom_id=? AND item_id=?)").bind(k.id, skin.slot, k.id, itemId),
      env.DB.prepare("UPDATE kingdom_cosmetics SET equipped_slot=? WHERE kingdom_id=? AND item_id=?").bind(skin.slot, k.id, itemId),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id, "skin_set_piece_equipped", JSON.stringify({ itemId, slot: skin.slot, setId: skin.setId }))
    ]);
    if (!result[1]?.meta?.changes) return json5({ error: "N\xE3o foi poss\xEDvel equipar esta pe\xE7a. Sincronize o invent\xE1rio e tente novamente." }, 409);
  } else if (type === "skin_set_unequip") {
    const slot = String(body.slot || "");
    if (!["head", "body", "weapon", "relic", "aura"].includes(slot)) return json5({ error: "Espa\xE7o de equipamento inv\xE1lido." }, 400);
    const result = await env.DB.prepare("UPDATE kingdom_cosmetics SET equipped_slot=NULL WHERE kingdom_id=? AND equipped_slot=?").bind(k.id, slot).run();
    if (result.meta?.changes) await env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) VALUES(?,?,?)").bind(k.id, "skin_set_piece_unequipped", JSON.stringify({ slot })).run();
  } else if (type === "cosmetic_buy") {
    await ensureCosmeticDefaults(env, k.id);
    const id = String(body.skin || ""), skin = Object.hasOwn(COSMETIC_SKINS, id) ? COSMETIC_SKINS[id] : null;
    if (!skin) return json5({ error: "Skin inv\xE1lida." }, 400);
    const price = Math.max(1, Math.floor(Number(skin.price) || 0));
    const result = await env.DB.batch([
      env.DB.prepare("UPDATE players SET gems=gems-? WHERE id=? AND gems>=? AND NOT EXISTS(SELECT 1 FROM kingdom_cosmetics WHERE kingdom_id=? AND item_id=?)").bind(price, p.id, price, k.id, id),
      env.DB.prepare("INSERT INTO kingdom_cosmetics(kingdom_id,item_id,kind) SELECT ?,?,'standard' WHERE changes()>0").bind(k.id, id),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id, "cosmetic_skin_purchased", JSON.stringify({ skin: id, price }))
    ]);
    if (!result[0]?.meta?.changes) return json5({ error: "Diamantes insuficientes ou skin j\xE1 adquirida." }, 409);
  } else if (type === "cosmetic_claim") {
    await ensureCosmeticDefaults(env, k.id);
    const collectionId = String(body.collection || ""), col = COSMETIC_COLLECTIONS.find((x) => x.id === collectionId);
    if (!col) return json5({ error: "Cole\xE7\xE3o inv\xE1lida." }, 400);
    const ownedRows = await env.DB.prepare("SELECT item_id FROM kingdom_cosmetics WHERE kingdom_id=?").bind(k.id).all();
    const owned = new Set((ownedRows.results || []).map((x) => x.item_id));
    const complete = col.special ? COSMETIC_COLLECTIONS.filter((x) => !x.special).every((x) => x.skins.every((id) => owned.has(id))) : col.skins.every((id) => owned.has(id));
    if (!complete) return json5({ error: "Ainda faltam skins para completar esta cole\xE7\xE3o." }, 409);
    const result = await env.DB.batch([
      env.DB.prepare("INSERT INTO kingdom_collection_claims(kingdom_id,collection_id) VALUES(?,?) ON CONFLICT(kingdom_id,collection_id) DO NOTHING").bind(k.id, collectionId),
      env.DB.prepare("UPDATE players SET gems=gems+? WHERE id=? AND changes()>0").bind(col.gems, p.id),
      env.DB.prepare("UPDATE kingdom_cosmetic_wallet SET shards=shards+? WHERE kingdom_id=? AND changes()>0").bind(col.shards, k.id),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id, "collection_reward", JSON.stringify({ collection: collectionId, gems: col.gems, shards: col.shards }))
    ]);
    if (!result[0]?.meta?.changes) return json5({ error: "Esta recompensa j\xE1 foi resgatada." }, 409);
  } else if (type === "seasonal_buy") {
    const id = String(body.skin || ""), skin = SEASONAL_COSMETICS.find((x) => x.id === id);
    if (!skin) return json5({ error: "Skin sazonal inv\xE1lida." }, 400);
    if (Date.now() >= Date.parse(SEASON_END)) return json5({ error: "O evento sazonal terminou." }, 409);
    const exists = await env.DB.prepare("SELECT 1 FROM kingdom_cosmetics WHERE kingdom_id=? AND item_id=?").bind(k.id, id).first();
    if (exists) return json5({ error: "Voc\xEA j\xE1 possui esta skin." }, 409);
    const purchase = await env.DB.batch([
      env.DB.prepare("UPDATE players SET gems=gems-? WHERE id=? AND gems>=? AND NOT EXISTS(SELECT 1 FROM kingdom_cosmetics WHERE kingdom_id=? AND item_id=?)").bind(skin.price, p.id, skin.price, k.id, id),
      env.DB.prepare("INSERT INTO kingdom_cosmetics(kingdom_id,item_id,kind) SELECT ?,?,'seasonal' WHERE changes()>0").bind(k.id, id),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id, "seasonal_skin_purchased", JSON.stringify({ skin: id, price: skin.price }))
    ]);
    if (!purchase[0]?.meta?.changes) return json5({ error: "Diamantes insuficientes ou skin j\xE1 adquirida." }, 409);
  } else if (type === "skin_fuse") {
    const inputs = Array.isArray(body.inputs) ? body.inputs.map(String) : [];
    if (inputs.length !== 3 || new Set(inputs).size !== 3) return json5({ error: "Selecione tr\xEAs skins diferentes." }, 400);
    const recipe = SKIN_FUSIONS.find((x) => [...x.inputs].sort().join("|") === [...inputs].sort().join("|"));
    if (!recipe) return json5({ error: "Essa combina\xE7\xE3o n\xE3o possui uma receita de fus\xE3o." }, 400);
    const output = recipe.output;
    const owned = await env.DB.prepare("SELECT item_id FROM kingdom_cosmetics WHERE kingdom_id=? AND item_id IN (?,?,?)").bind(k.id, ...inputs).all();
    if ((owned.results || []).length !== 3) return json5({ error: "Voc\xEA n\xE3o possui todas as skins selecionadas." }, 409);
    const fusion = await env.DB.batch([
      env.DB.prepare("UPDATE kingdom_cosmetic_wallet SET shards=shards-50 WHERE kingdom_id=? AND shards>=50 AND (SELECT COUNT(*) FROM kingdom_cosmetics WHERE kingdom_id=? AND item_id IN (?,?,?))=3 AND NOT EXISTS(SELECT 1 FROM kingdom_cosmetics WHERE kingdom_id=? AND item_id=?)").bind(k.id, k.id, ...inputs, k.id, output.id),
      env.DB.prepare("DELETE FROM kingdom_cosmetics WHERE kingdom_id=? AND item_id=? AND changes()>0").bind(k.id, inputs[0]),
      env.DB.prepare("DELETE FROM kingdom_cosmetics WHERE kingdom_id=? AND item_id=? AND changes()>0").bind(k.id, inputs[1]),
      env.DB.prepare("DELETE FROM kingdom_cosmetics WHERE kingdom_id=? AND item_id=? AND changes()>0").bind(k.id, inputs[2]),
      env.DB.prepare("INSERT INTO kingdom_cosmetics(kingdom_id,item_id,kind) SELECT ?,?,'fused' WHERE changes()>0").bind(k.id, output.id),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id, "skin_fused", JSON.stringify({ inputs, output: output.id, shards: 50 }))
    ]);
    if (!fusion[0]?.meta?.changes) return json5({ error: "Fragmentos insuficientes, skins alteradas ou fus\xE3o j\xE1 realizada." }, 409);
  } else if (type === "wall_hero_assign") {
    const heroKey = body.heroKey === null ? null : String(body.heroKey || "");
    if (heroKey !== null && !/^[a-z0-9_-]+$/.test(heroKey)) return json5({ error: "Herói inválido." }, 400);
    if (heroKey === null) {
      await env.DB.prepare("UPDATE heroes SET assigned_to=NULL WHERE kingdom_id=? AND assigned_to='defense:wall'").bind(k.id).run();
    } else {
      const result = await env.DB.batch([
        env.DB.prepare("UPDATE heroes SET assigned_to=NULL WHERE kingdom_id=? AND assigned_to='defense:wall' AND hero_key<>?").bind(k.id, heroKey),
        env.DB.prepare("UPDATE heroes SET assigned_to='defense:wall' WHERE kingdom_id=? AND hero_key=? AND EXISTS(SELECT 1 FROM hero_inventory hi WHERE hi.kingdom_id=heroes.kingdom_id AND hi.hero_key=heroes.hero_key)").bind(k.id, heroKey)
      ]);
      if (!result[1]?.meta?.changes) return json5({ error: "Herói não pertence ao seu reino." }, 409);
    }
  } else if (type === "wall_repair") {
    const missing = Math.max(0, Number(k.wall_max_hp || 0) - Number(k.wall_hp || 0));
    if (!missing) return json5({ error: "A muralha já está inteira." }, 409);
    const cost = Math.ceil(missing / 10);
    const result = await env.DB.prepare("UPDATE kingdoms SET stone=stone-?,wall_hp=wall_max_hp WHERE id=? AND stone>=? AND wall_hp<wall_max_hp").bind(cost, k.id, cost).run();
    if (!result?.meta?.changes) return json5({ error: "Pedra insuficiente para reparar a muralha: custa " + cost + " de pedra." }, 409);
  } else if (type === "march_preview") {
    const result = await marchPreview(env, k, body);
    if (!result.ok) return json5({ error: result.error }, result.status || 400);
    return json5({ success: true, preview: result.preview });
  } else if (type === "castle_shield_activate") {
    const result = await activateCastleShield(env, Number(k.id), body);
    if (!result.ok) return json5({ error: result.error }, result.status);
  } else if (type === "shop_buy") {
    const itemId = String(body.item || ""), source = String(body.source || "shop"), item = Object.hasOwn(SHOP_ITEMS, itemId) ? SHOP_ITEMS[itemId] : null;
    if (!item || !["shop", "merchant"].includes(source)) return json5({ error: "Produto ou origem inv\xE1lidos." }, 400);
    let price = item.price, cycle = null, offer = null;
    if (source === "merchant") {
      cycle = merchantCycle();
      const rotationError = merchantRotationError(body, cycle);
      if (rotationError) return rotationError;
      offer = merchantOffers(cycle).find((x) => x.id === itemId);
      if (!offer) return json5({ error: "Esta oferta n\xE3o pertence \xE0 rota\xE7\xE3o atual." }, 409);
      price = offer.price;
    }
    if (containsCastleShield(item.gives) && !castleShieldsEnabled(env))
      return json5({ error: "Escudos dispon\xEDveis quando a prote\xE7\xE3o PvP do castelo estiver ativa." }, 409);
    const actionId = crypto.randomUUID(), guard = "EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?)";
    const statements = [];
    if (offer) statements.push(env.DB.prepare("INSERT OR IGNORE INTO merchant_stock(kingdom_id,cycle_id,item_id,stock) VALUES(?,?,?,?)").bind(k.id, cycle, itemId, offer.stock));
    const stockCheck = offer ? " AND EXISTS(SELECT 1 FROM merchant_stock WHERE kingdom_id=? AND cycle_id=? AND item_id=? AND stock>0)" : "";
    const stockBindings = offer ? [k.id, cycle, itemId] : [];
    const debitIndex = statements.length;
    statements.push(item.currency === "gems" ? env.DB.prepare("UPDATE players SET gems=gems-? WHERE id=? AND gems>=?" + stockCheck).bind(price, p.id, price, ...stockBindings) : env.DB.prepare("UPDATE kingdoms SET gold=gold-? WHERE id=? AND gold>=?" + stockCheck).bind(price, k.id, price, ...stockBindings));
    if (offer) statements.push(env.DB.prepare("UPDATE merchant_stock SET stock=stock-1 WHERE kingdom_id=? AND cycle_id=? AND item_id=? AND stock>0 AND changes()=1").bind(k.id, cycle, itemId));
    const guardIndex = statements.length;
    statements.push(env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()=1").bind(k.id, "__internal_action_guard", actionId));
    for (const [key, amount] of Object.entries(item.gives)) {
      if (["food", "wood", "stone", "iron", "gold"].includes(key)) statements.push(env.DB.prepare("UPDATE kingdoms SET " + key + "=" + key + "+? WHERE id=? AND " + guard).bind(amount, k.id, k.id, actionId));
      else if (key.startsWith("ovo_dragao_") || key === "teleport_scroll" || key === "svip_medal") statements.push(env.DB.prepare("INSERT INTO inventory_items(kingdom_id,item_key,quantity) SELECT ?,?,? WHERE " + guard + " ON CONFLICT(kingdom_id,item_key) DO UPDATE SET quantity=quantity+excluded.quantity").bind(k.id, key, amount, k.id, actionId));
      else statements.push(env.DB.prepare("INSERT INTO shop_inventory(kingdom_id,item_id,quantity) SELECT ?,?,? WHERE " + guard + " ON CONFLICT(kingdom_id,item_id) DO UPDATE SET quantity=quantity+excluded.quantity").bind(k.id, key, amount, k.id, actionId));
    }
    statements.push(env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE " + guard).bind(k.id, "shop_purchase", JSON.stringify({ item: itemId, source, price, currency: item.currency }), k.id, actionId));
    statements.push(env.DB.prepare("DELETE FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?").bind(k.id, actionId));
    const purchase = await env.DB.batch(statements);
    if (purchase[debitIndex]?.meta?.changes !== 1 || purchase[guardIndex]?.meta?.changes !== 1) return json5({ error: "Saldo insuficiente ou oferta esgotada. Nenhum valor foi debitado." }, 409);
  } else if (type === "merchant_exchange") {
    const cycle = merchantCycle(), rotationError = merchantRotationError(body, cycle);
    if (rotationError) return rotationError;
    const offerId = String(body.offerId || ""), offer = merchantExchangeOffers(cycle).find((item) => item.id === offerId);
    if (!offer) return json5({ error: "Esta troca n\xE3o pertence \xE0 rota\xE7\xE3o atual do mercador." }, 409);
    await env.DB.prepare("INSERT OR IGNORE INTO merchant_stock(kingdom_id,cycle_id,item_id,stock) VALUES(?,?,?,?)").bind(k.id, cycle, offer.id, offer.stock).run();
    const actionId = crypto.randomUUID(), stockGuard = crypto.randomUUID(), paidGuard = crypto.randomUUID();
    const guard = (id) => "EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?)";
    const resourceBindings = ["food", "wood", "stone", "iron", "gold"].map((key) => Number(offer.costs[key] || 0));
    const resourceChecks = ["food", "wood", "stone", "iron", "gold"].map((key) => " AND " + key + ">=?").join("");
    const batch = await env.DB.batch([
      env.DB.prepare("UPDATE merchant_stock SET stock=stock-1 WHERE kingdom_id=? AND cycle_id=? AND item_id=? AND stock>0").bind(k.id, cycle, offer.id),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id, "__internal_action_guard", stockGuard),
      env.DB.prepare("UPDATE kingdoms SET food=food-?,wood=wood-?,stone=stone-?,iron=iron-?,gold=gold-?,updated_at=CURRENT_TIMESTAMP WHERE id=?" + resourceChecks + " AND " + guard(stockGuard)).bind(...resourceBindings, k.id, ...resourceBindings, k.id, stockGuard),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0 AND " + guard(stockGuard)).bind(k.id, "__internal_action_guard", paidGuard, k.id, stockGuard),
      env.DB.prepare("INSERT INTO shop_inventory(kingdom_id,item_id,quantity) SELECT ?,?,? WHERE " + guard(paidGuard) + " ON CONFLICT(kingdom_id,item_id) DO UPDATE SET quantity=quantity+excluded.quantity").bind(k.id, offer.reward.item, offer.reward.quantity, k.id, paidGuard),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE " + guard(paidGuard)).bind(k.id, "merchant_exchange", JSON.stringify({ offer: offer.id, costs: offer.costs, reward: offer.reward }), k.id, paidGuard),
      env.DB.prepare("UPDATE merchant_stock SET stock=stock+1 WHERE kingdom_id=? AND cycle_id=? AND item_id=? AND " + guard(stockGuard) + " AND NOT " + guard(paidGuard)).bind(k.id, cycle, offer.id, k.id, stockGuard, k.id, paidGuard),
      env.DB.prepare("DELETE FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json IN (?,?)").bind(k.id, stockGuard, paidGuard)
    ]);
    if (!batch[0]?.meta?.changes) return json5({ error: "Oferta esgotada nesta rota\xE7\xE3o." }, 409);
    if (!batch[2]?.meta?.changes) return json5({ error: "Recursos insuficientes para concluir esta troca. Nenhum recurso foi debitado." }, 409);
  } else if (type === "hero_shop_buy") {
    const cycle = merchantCycle(), rotationError = merchantRotationError(body, cycle);
    if (rotationError) return rotationError;
    const heroKey = String(body.heroKey || "");
    if (!/^[a-z0-9_]{2,64}$/.test(heroKey)) return json5({ error: "Her\xF3i inv\xE1lido para a loja." }, 400);
    const hero = await env.DB.prepare("SELECT rarity,fragments FROM hero_inventory WHERE kingdom_id=? AND hero_key=?").bind(k.id, heroKey).first();
    if (!hero) return json5({ error: "A loja s\xF3 vende fragmentos de her\xF3is que voc\xEA j\xE1 recrutou." }, 404);
    const rule = HERO_FRAGMENT_SHOP[hero.rarity];
    if (!rule) return json5({ error: "Este her\xF3i n\xE3o possui oferta de fragmentos nesta rota\xE7\xE3o." }, 409);
    const itemId = "hero_frag_" + heroKey;
    await env.DB.prepare("INSERT OR IGNORE INTO merchant_stock(kingdom_id,cycle_id,item_id,stock) VALUES(?,?,?,?)").bind(k.id, cycle, itemId, rule.stock).run();
    const actionId = crypto.randomUUID(), stockGuard = crypto.randomUUID(), paidGuard = crypto.randomUUID();
    const guard = (id) => "EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?)";
    const keys = ["food", "wood", "stone", "iron", "gold"], values = keys.map((key) => Number(rule.costs[key] || 0));
    const checks = keys.map((key) => " AND " + key + ">=?").join("");
    const batch = await env.DB.batch([
      env.DB.prepare("UPDATE merchant_stock SET stock=stock-1 WHERE kingdom_id=? AND cycle_id=? AND item_id=? AND stock>0").bind(k.id, cycle, itemId),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id, "__internal_action_guard", stockGuard),
      env.DB.prepare("UPDATE kingdoms SET food=food-?,wood=wood-?,stone=stone-?,iron=iron-?,gold=gold-?,updated_at=CURRENT_TIMESTAMP WHERE id=?" + checks + " AND EXISTS(SELECT 1 FROM hero_inventory WHERE kingdom_id=? AND hero_key=?) AND " + guard(stockGuard)).bind(...values, k.id, ...values, k.id, heroKey, k.id, stockGuard),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0 AND " + guard(stockGuard)).bind(k.id, "__internal_action_guard", paidGuard, k.id, stockGuard),
      env.DB.prepare("UPDATE hero_inventory SET fragments=fragments+? WHERE kingdom_id=? AND hero_key=? AND " + guard(paidGuard)).bind(rule.quantity, k.id, heroKey, k.id, paidGuard),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0 AND " + guard(paidGuard)).bind(k.id, "__internal_action_guard", actionId, k.id, paidGuard),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE " + guard(actionId)).bind(k.id, "hero_fragments_purchased", JSON.stringify({ hero: heroKey, quantity: rule.quantity, costs: rule.costs }), k.id, actionId),
      env.DB.prepare("UPDATE merchant_stock SET stock=stock+1 WHERE kingdom_id=? AND cycle_id=? AND item_id=? AND " + guard(stockGuard) + " AND NOT " + guard(paidGuard)).bind(k.id, cycle, itemId, k.id, stockGuard, k.id, paidGuard),
      env.DB.prepare("DELETE FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json IN (?,?,?)").bind(k.id, stockGuard, paidGuard, actionId)
    ]);
    if (!batch[0]?.meta?.changes) return json5({ error: "Oferta de fragmentos esgotada nesta rota\xE7\xE3o." }, 409);
    if (!batch[2]?.meta?.changes) return json5({ error: "Recursos insuficientes para comprar fragmentos. Nenhum recurso foi debitado." }, 409);
    if (!batch[4]?.meta?.changes) return json5({ error: "N\xE3o foi poss\xEDvel creditar os fragmentos. Atualize a loja." }, 409);
  } else if (type === "queue_speedup") {
    const queueId = Number(body.queueId), itemId = String(body.itemId || ""), quantity = Number(body.quantity ?? 1);
    const speedups = {
      construction: { acc_5min: 300, acc_1h: 3600, acc_8h: 28800, acc_1d: 86400 },
      training: { train_1h: 3600, train_8h: 28800 },
      research: { res_1h: 3600, res_8h: 28800 }
    };
    if (!Number.isSafeInteger(queueId) || queueId < 1 || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 25) return json5({ error: "Fila ou quantidade de aceleradores inv\xE1lida." }, 400);
    const queue = await env.DB.prepare("SELECT id,queue_type,status,started_at,completes_at FROM kingdom_queues WHERE id=? AND kingdom_id=? AND status='running'").bind(queueId, k.id).first();
    if (!queue) return json5({ error: "Fila ativa n\xE3o encontrada neste reino." }, 404);
    const secondsPerItem = speedups[queue.queue_type]?.[itemId];
    if (!secondsPerItem) return json5({ error: "Este acelerador n\xE3o corresponde ao tipo desta fila." }, 400);
    const inventory = await env.DB.prepare("SELECT quantity FROM shop_inventory WHERE kingdom_id=? AND item_id=?").bind(k.id, itemId).first();
    if (Number(inventory?.quantity || 0) < quantity) return json5({ error: "Quantidade de aceleradores insuficiente." }, 409);
    const now = Date.now(), remaining = Math.max(0, Date.parse(queue.completes_at) - now);
    if (!Number.isFinite(remaining) || remaining <= 0) return json5({ error: "Esta fila j\xE1 est\xE1 concluindo. Atualize o reino para sincronizar." }, 409);
    const reduction = Math.min(remaining, secondsPerItem * quantity * 1e3);
    const newCompletesAt = new Date(Math.max(Date.parse(queue.started_at) + 1e3, Date.parse(queue.completes_at) - reduction)).toISOString();
    const stockGuard = crypto.randomUUID(), actionId = crypto.randomUUID();
    const guard = (id) => "EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?)";
    const batch = await env.DB.batch([
      env.DB.prepare("UPDATE shop_inventory SET quantity=quantity-? WHERE kingdom_id=? AND item_id=? AND quantity>=?").bind(quantity, k.id, itemId, quantity),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id, "__internal_action_guard", stockGuard),
      env.DB.prepare("UPDATE kingdom_queues SET completes_at=? WHERE id=? AND kingdom_id=? AND queue_type=? AND status='running' AND completes_at=? AND " + guard(stockGuard)).bind(newCompletesAt, queueId, k.id, queue.queue_type, queue.completes_at, k.id, stockGuard),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0 AND " + guard(stockGuard)).bind(k.id, "__internal_action_guard", actionId, k.id, stockGuard),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE " + guard(actionId)).bind(k.id, "queue_speedup", JSON.stringify({ queueId, itemId, quantity, reducedSeconds: Math.ceil(reduction / 1e3), completesAt: newCompletesAt }), k.id, actionId),
      env.DB.prepare("UPDATE shop_inventory SET quantity=quantity+? WHERE kingdom_id=? AND item_id=? AND " + guard(stockGuard) + " AND NOT " + guard(actionId)).bind(quantity, k.id, itemId, k.id, stockGuard, k.id, actionId),
      env.DB.prepare("DELETE FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json IN (?,?)").bind(k.id, stockGuard, actionId)
    ]);
    if (!batch[0]?.meta?.changes) return json5({ error: "Aceleradores insuficientes ou invent\xE1rio alterado." }, 409);
    if (!batch[2]?.meta?.changes) return json5({ error: "A fila foi alterada por outra a\xE7\xE3o. O acelerador foi devolvido." }, 409);
  } else if (type === "alliance_create") {
    const name = String(body.name || "").trim().slice(0, 32);
    const tag = String(body.tag || name.replace(/[^a-z0-9]/gi, "").slice(0, 4)).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
    if (name.length < 3 || tag.length < 2) return json5({ error: "Informe nome com 3 caracteres e sigla com 2 a 5 letras." }, 400);
    const existing = await env.DB.prepare("SELECT alliance_id FROM alliance_members WHERE kingdom_id=?").bind(k.id).first();
    if (existing) return json5({ error: "Seu reino j\xE1 pertence a uma alian\xE7a." }, 409);
    try {
      const result = await env.DB.batch([
        env.DB.prepare("INSERT INTO alliances(name,tag,leader_kingdom_id,description) SELECT ?,?,?,'Alian\xE7a de Clash of Izzy' WHERE NOT EXISTS(SELECT 1 FROM alliance_members WHERE kingdom_id=?)").bind(name, tag, k.id, k.id),
        env.DB.prepare("INSERT INTO alliance_members(alliance_id,kingdom_id,role,rank) SELECT id,?,'leader','lider' FROM alliances WHERE tag=? AND leader_kingdom_id=? AND changes()=1").bind(k.id, tag, k.id)
      ]);
      if (!result[0]?.meta?.changes || !result[1]?.meta?.changes) return json5({ error: "Seu reino j\xE1 pertence a uma alian\xE7a." }, 409);
    } catch (e) {
      return json5({ error: "Nome ou sigla j\xE1 est\xE3o em uso." }, 409);
    }
  } else if (type === "alliance_join") {
    const tag = String(body.tag || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
    if (!tag) return json5({ error: "Informe a sigla da alian\xE7a." }, 400);
    const existing = await env.DB.prepare("SELECT alliance_id FROM alliance_members WHERE kingdom_id=?").bind(k.id).first();
    if (existing) return json5({ error: "Seu reino j\xE1 pertence a uma alian\xE7a." }, 409);
    const alliance = await env.DB.prepare("SELECT id,max_members FROM alliances WHERE tag=?").bind(tag).first();
    if (!alliance) return json5({ error: "Alian\xE7a n\xE3o encontrada." }, 404);
    const joined = await env.DB.prepare("INSERT INTO alliance_members(alliance_id,kingdom_id,role) SELECT ?,?,'member' WHERE (SELECT COUNT(*) FROM alliance_members WHERE alliance_id=?) < ?").bind(alliance.id, k.id, alliance.id, alliance.max_members).run();
    if (!joined.meta.changes) return json5({ error: "A alian\xE7a atingiu o limite de membros." }, 409);
  } else if (type === "alliance_invite") {
    const member = await env.DB.prepare("SELECT alliance_id,rank FROM alliance_members WHERE kingdom_id=?").bind(k.id).first();
    if (!member || !["lider", "co_lider", "oficial"].includes(member.rank)) return json5({ error: "Seu cargo n\xE3o permite convidar jogadores." }, 403);
    const targetName = String(body.targetName || "").trim().slice(0, 32);
    const target = await env.DB.prepare("SELECT id FROM kingdoms WHERE kingdom_name=?").bind(targetName).first();
    if (!target) return json5({ error: "Reino n\xE3o encontrado. Confira o nome exato." }, 404);
    if (target.id === k.id) return json5({ error: "Voc\xEA j\xE1 est\xE1 nesta alian\xE7a." }, 409);
    const already = await env.DB.prepare("SELECT 1 FROM alliance_members WHERE kingdom_id=?").bind(target.id).first();
    if (already) return json5({ error: "Este reino j\xE1 pertence a uma alian\xE7a." }, 409);
    const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM alliance_members WHERE alliance_id=?").bind(member.alliance_id).first();
    const cap = await env.DB.prepare("SELECT max_members FROM alliances WHERE id=?").bind(member.alliance_id).first();
    if (count.n >= cap.max_members) return json5({ error: "Alian\xE7a atingiu o limite de membros." }, 409);
    await env.DB.prepare("INSERT OR IGNORE INTO alliance_invites(alliance_id,target_kingdom_id,invited_by_kingdom_id) VALUES(?,?,?)").bind(member.alliance_id, target.id, k.id).run();
  } else if (type === "alliance_accept_invite") {
    const inviteId = Number(body.inviteId);
    const invite = await env.DB.prepare("SELECT i.alliance_id,a.max_members FROM alliance_invites i JOIN alliances a ON a.id=i.alliance_id WHERE i.id=? AND i.target_kingdom_id=?").bind(inviteId, k.id).first();
    if (!invite) return json5({ error: "Convite n\xE3o encontrado." }, 404);
    const current = await env.DB.prepare("SELECT 1 FROM alliance_members WHERE kingdom_id=?").bind(k.id).first();
    if (current) return json5({ error: "Seu reino j\xE1 pertence a uma alian\xE7a." }, 409);
    const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM alliance_members WHERE alliance_id=?").bind(invite.alliance_id).first();
    if (count.n >= invite.max_members) return json5({ error: "A alian\xE7a est\xE1 cheia." }, 409);
    const accepted = await env.DB.batch([
      env.DB.prepare("INSERT INTO alliance_members(alliance_id,kingdom_id,role,rank) SELECT i.alliance_id,?,'member','membro' FROM alliance_invites i JOIN alliances a ON a.id=i.alliance_id WHERE i.id=? AND i.target_kingdom_id=? AND NOT EXISTS(SELECT 1 FROM alliance_members WHERE kingdom_id=?) AND (SELECT COUNT(*) FROM alliance_members WHERE alliance_id=i.alliance_id)<a.max_members").bind(k.id, inviteId, k.id, k.id),
      env.DB.prepare("DELETE FROM alliance_invites WHERE id=? AND target_kingdom_id=? AND changes()=1").bind(inviteId, k.id)
    ]);
    if (accepted[0]?.meta?.changes !== 1) return json5({ error: "Convite alterado, alian\xE7a cheia ou reino j\xE1 associado." }, 409);
  } else if (type === "alliance_promote") {
    const member = await env.DB.prepare("SELECT alliance_id,rank FROM alliance_members WHERE kingdom_id=?").bind(k.id).first();
    const targetId = Number(body.targetKingdomId), newRank = String(body.rank || "");
    const ranks = { membro: 1, oficial: 2, co_lider: 3, lider: 4 };
    if (!member || !Object.hasOwn(ranks, newRank)) return json5({ error: "Cargo ou alian\xE7a inv\xE1lidos." }, 400);
    const target = await env.DB.prepare("SELECT rank FROM alliance_members WHERE alliance_id=? AND kingdom_id=?").bind(member.alliance_id, targetId).first();
    if (!target) return json5({ error: "Membro n\xE3o encontrado." }, 404);
    if (member.rank !== "lider" && !(member.rank === "co_lider" && newRank === "oficial" && target.rank === "membro")) return json5({ error: "Somente o l\xEDder pode atribuir esse cargo." }, 403);
    if (newRank === "lider") return json5({ error: "Transfira a lideran\xE7a pelo painel de gest\xE3o." }, 400);
    if (ranks[newRank] >= ranks[member.rank] || ranks[target.rank] >= ranks[member.rank]) return json5({ error: "Voc\xEA n\xE3o pode alterar um cargo igual ou superior ao seu." }, 403);
    await env.DB.prepare("UPDATE alliance_members SET rank=?,role=? WHERE alliance_id=? AND kingdom_id=?").bind(newRank, newRank === "lider" ? "leader" : newRank === "membro" ? "member" : "officer", member.alliance_id, targetId).run();
  } else if (type === "alliance_kick") {
    const member = await env.DB.prepare("SELECT alliance_id,rank FROM alliance_members WHERE kingdom_id=?").bind(k.id).first();
    const targetId = Number(body.targetKingdomId);
    if (!member) return json5({ error: "Voc\xEA n\xE3o pertence a uma alian\xE7a." }, 409);
    const target = await env.DB.prepare("SELECT rank FROM alliance_members WHERE alliance_id=? AND kingdom_id=?").bind(member.alliance_id, targetId).first();
    if (!target) return json5({ error: "Membro n\xE3o encontrado." }, 404);
    const ranks = { membro: 1, oficial: 2, co_lider: 3, lider: 4 };
    if (ranks[member.rank] <= ranks[target.rank] || member.rank === "oficial") return json5({ error: "Seu cargo n\xE3o permite expulsar esse membro." }, 403);
    await env.DB.prepare("DELETE FROM alliance_members WHERE alliance_id=? AND kingdom_id=?").bind(member.alliance_id, targetId).run();
  } else if (type === "alliance_donate") {
    const member = await env.DB.prepare("SELECT alliance_id FROM alliance_members WHERE kingdom_id=?").bind(k.id).first();
    const resource = String(body.resource || ""), amount = Number(body.amount);
    const allowed = { food: "shared_food", wood: "shared_wood", stone: "shared_stone", iron: "shared_iron", gold: "shared_gold" };
    if (!member || !Object.hasOwn(allowed, resource) || !Number.isSafeInteger(amount) || amount < 100 || amount > 1e6) return json5({ error: "Doa\xE7\xE3o inv\xE1lida. M\xEDnimo de 100 recursos." }, 400);
    const xp = Math.floor(amount / 100);
    const donation = await env.DB.batch([
      env.DB.prepare("UPDATE kingdoms SET " + resource + "=" + resource + "-? WHERE id=? AND " + resource + ">=? AND EXISTS(SELECT 1 FROM alliance_members m JOIN alliances a ON a.id=m.alliance_id WHERE m.kingdom_id=? AND m.alliance_id=?)").bind(amount, k.id, amount, k.id, member.alliance_id),
      env.DB.prepare("UPDATE alliances SET " + allowed[resource] + "=" + allowed[resource] + "+?,xp=xp+? WHERE id=? AND changes()=1").bind(amount, xp, member.alliance_id),
      env.DB.prepare("UPDATE alliance_members SET contribution=contribution+? WHERE alliance_id=? AND kingdom_id=? AND changes()=1").bind(xp, member.alliance_id, k.id),
      env.DB.prepare("INSERT INTO resource_ledger(kingdom_id,resource,amount,reason) SELECT ?,?,?,? WHERE changes()=1").bind(k.id, resource, -amount, "doa\xE7\xE3o para alian\xE7a")
    ]);
    if (donation[0]?.meta?.changes !== 1) return json5({ error: "Recursos insuficientes ou associa\xE7\xE3o alterada." }, 409);
    let a = await env.DB.prepare("SELECT level,xp,max_members FROM alliances WHERE id=?").bind(member.alliance_id).first();
    while (a.xp >= a.level * 1e3) {
      const need = a.level * 1e3;
      await env.DB.prepare("UPDATE alliances SET xp=xp-?,level=level+1,max_members=max_members+10 WHERE id=? AND level=?").bind(need, member.alliance_id, a.level).run();
      a = await env.DB.prepare("SELECT level,xp,max_members FROM alliances WHERE id=?").bind(member.alliance_id).first();
    }
  } else if (type === "alliance_help") {
    const member = await env.DB.prepare("SELECT alliance_id,help_count,help_reset_at FROM alliance_members WHERE kingdom_id=?").bind(k.id).first();
    const targetId = Number(body.targetKingdomId);
    const target = await env.DB.prepare("SELECT kingdom_name FROM alliance_members am JOIN kingdoms k ON k.id=am.kingdom_id WHERE am.alliance_id=? AND am.kingdom_id=?").bind(member?.alliance_id, targetId).first();
    if (!member || !target) return json5({ error: "Membro n\xE3o encontrado nesta alian\xE7a." }, 404);
    const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10), used = member.help_reset_at === today ? member.help_count : 0;
    const alliance = await env.DB.prepare("SELECT level FROM alliances WHERE id=?").bind(member.alliance_id).first();
    if (used >= 5 + alliance.level * 2) return json5({ error: "Voc\xEA atingiu o limite di\xE1rio de ajudas." }, 409);
    const help = await env.DB.batch([
      env.DB.prepare("UPDATE alliance_members SET help_count=CASE WHEN help_reset_at=? THEN help_count+1 ELSE 1 END,help_reset_at=? WHERE alliance_id=? AND kingdom_id=? AND (CASE WHEN help_reset_at=? THEN help_count ELSE 0 END)<(SELECT 5+level*2 FROM alliances WHERE id=?) AND EXISTS(SELECT 1 FROM alliance_members WHERE alliance_id=? AND kingdom_id=?)").bind(today, today, member.alliance_id, k.id, today, member.alliance_id, member.alliance_id, targetId),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()=1").bind(targetId, "alliance_help", JSON.stringify({ from: k.id, fromName: k.kingdom_name || "Aliado" }))
    ]);
    if (help[0]?.meta?.changes !== 1) return json5({ error: "Limite di\xE1rio atingido ou associa\xE7\xE3o alterada." }, 409);
  } else if (type === "alliance_chat") {
    const member = await env.DB.prepare("SELECT alliance_id FROM alliance_members WHERE kingdom_id=?").bind(k.id).first();
    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!member) return json5({ error: "Voc\xEA n\xE3o pertence a uma alian\xE7a." }, 409);
    if (!message || Array.from(message).length > 300) return json5({ error: "Digite uma mensagem de 1 a 300 caracteres." }, 400);
    const chatLimit = await rateLimitDecision(env, "alliance-chat-write-player", playerId, 12, 60);
    if (chatLimit) return chatLimit;
    const sent = await env.DB.batch([
      env.DB.prepare("INSERT INTO alliance_chat(alliance_id,kingdom_id,message) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM alliance_members WHERE alliance_id=? AND kingdom_id=?)").bind(member.alliance_id, k.id, message, member.alliance_id, k.id),
      env.DB.prepare("DELETE FROM alliance_chat WHERE alliance_id=? AND id NOT IN (SELECT id FROM alliance_chat WHERE alliance_id=? ORDER BY id DESC LIMIT 50) AND changes()=1").bind(member.alliance_id, member.alliance_id)
    ]);
    if (sent[0]?.meta?.changes !== 1) return json5({ error: "Sua associa\xE7\xE3o mudou. Atualize a alian\xE7a antes de enviar." }, 409);
  } else if (type === "alliance_war_declare") {
    const member = await env.DB.prepare("SELECT alliance_id,rank FROM alliance_members WHERE kingdom_id=?").bind(k.id).first();
    const targetTag = String(body.targetTag || "").trim().toUpperCase();
    if (!member || !["lider", "co_lider", "oficial"].includes(member.rank)) return json5({ error: "Seu cargo n\xE3o pode declarar guerra." }, 403);
    const enemy = await env.DB.prepare("SELECT id FROM alliances WHERE tag=?").bind(targetTag).first();
    if (!enemy || enemy.id === member.alliance_id) return json5({ error: "Alian\xE7a advers\xE1ria inv\xE1lida." }, 404);
    const active = await env.DB.prepare("SELECT id FROM alliance_wars WHERE status='active' AND ends_at>? AND ((alliance_a_id=? AND alliance_b_id=?) OR (alliance_a_id=? AND alliance_b_id=?))").bind((/* @__PURE__ */ new Date()).toISOString(), member.alliance_id, enemy.id, enemy.id, member.alliance_id).first();
    if (active) return json5({ error: "J\xE1 existe uma guerra ativa entre essas alian\xE7as." }, 409);
    if (isMaintenanceWindow(new Date())) return json5({ error: "Manutenção diária 04:00-04:30 (Brasília). Novas guerras começam após a janela.", code: "MAINTENANCE_WINDOW" }, 503); const start = /* @__PURE__ */ new Date(), end = new Date(start.getTime() + 24 * 60 * 60 * 1e3);
    await env.DB.prepare("INSERT INTO alliance_wars(alliance_a_id,alliance_b_id,starts_at,ends_at) VALUES(?,?,?,?)").bind(member.alliance_id, enemy.id, start.toISOString(), end.toISOString()).run();
  } else if (type === "alliance_claim_territory") {
    const member = await env.DB.prepare("SELECT alliance_id,rank FROM alliance_members WHERE kingdom_id=?").bind(k.id).first();
    const territoryId = Number(body.territoryId);
    if (!member || !["lider", "co_lider", "oficial"].includes(member.rank)) return json5({ error: "Seu cargo n\xE3o pode reivindicar territ\xF3rio." }, 403);
    const t = await env.DB.prepare("SELECT id,territory_key,territory_kind,alliance_id,owner_kingdom_id FROM world_territories WHERE id=? AND map_region=?").bind(territoryId, Number(k.map_region) || 1).first();
    if (!t) return json5({ error: "Territ\xF3rio n\xE3o encontrado." }, 404);
    if (t.territory_kind === "throne" || t.territory_key?.startsWith("royal_throne_")) return json5({ error: "O Trono Imperial n\xE3o pode ser reivindicado fora da Guerra do Trono." }, 409);
    if (t.territory_kind === "castle") return json5({ error: "Castelos de jogadores n\xE3o podem ser reivindicados pela alian\xE7a." }, 409);
    if (t.owner_kingdom_id != null && !await env.DB.prepare("SELECT 1 FROM alliance_members WHERE kingdom_id=? AND alliance_id=?").bind(t.owner_kingdom_id, member.alliance_id).first()) return json5({ error: "Territ\xF3rio pertence a um reino externo \xE0 alian\xE7a." }, 409);
    if (t.alliance_id && t.alliance_id !== member.alliance_id) return json5({ error: "Territ\xF3rio controlado por outra alian\xE7a." }, 409);
    if (t.alliance_id != null) return json5({ error: "Este territ\xF3rio j\xE1 pertence a uma alian\xE7a." }, 409);
    const claim = await env.DB.batch([
      env.DB.prepare("UPDATE alliances SET shared_food=shared_food-1000,shared_wood=shared_wood-1000 WHERE id=? AND shared_food>=1000 AND shared_wood>=1000 AND EXISTS(SELECT 1 FROM alliance_members WHERE alliance_id=? AND kingdom_id=? AND rank IN ('lider','co_lider','oficial')) AND EXISTS(SELECT 1 FROM world_territories WHERE id=? AND map_region=? AND alliance_id IS NULL AND territory_kind NOT IN ('castle','throne') AND substr(territory_key,1,13)<>'royal_throne_' AND (owner_kingdom_id IS NULL OR EXISTS(SELECT 1 FROM alliance_members am WHERE am.kingdom_id=world_territories.owner_kingdom_id AND am.alliance_id=?)))").bind(member.alliance_id, member.alliance_id, k.id, territoryId, Number(k.map_region) || 1, member.alliance_id),
      env.DB.prepare("UPDATE world_territories SET alliance_id=? WHERE id=? AND alliance_id IS NULL AND changes()=1").bind(member.alliance_id, territoryId),
      env.DB.prepare("UPDATE alliances SET territory_count=territory_count+1 WHERE id=? AND changes()=1").bind(member.alliance_id)
    ]);
    if (claim[0]?.meta?.changes !== 1) return json5({ error: "Territ\xF3rio ocupado, cargo alterado ou recursos insuficientes no dep\xF3sito." }, 409);
  } else if (type === "alliance_leave") {
    const membership = await env.DB.prepare("SELECT alliance_id,role FROM alliance_members WHERE kingdom_id=?").bind(k.id).first();
    if (!membership) return json5({ error: "Seu reino n\xE3o pertence a uma alian\xE7a." }, 409);
    if (membership.role === "leader") {
      const count = await env.DB.prepare("SELECT COUNT(*) AS total FROM alliance_members WHERE alliance_id=?").bind(membership.alliance_id).first();
      if (count.total > 1) return json5({ error: "O l\xEDder deve transferir a lideran\xE7a antes de sair." }, 409);
      const removed = await env.DB.prepare("DELETE FROM alliances WHERE id=? AND leader_kingdom_id=? AND (SELECT COUNT(*) FROM alliance_members WHERE alliance_id=?)=1 AND NOT EXISTS(SELECT 1 FROM rallies WHERE alliance_id=? AND status IN ('gathering','marching'))").bind(membership.alliance_id, k.id, membership.alliance_id, membership.alliance_id).run();
      if (removed.meta?.changes !== 1) return json5({ error: "Alian\xE7a alterada ou rally ativo. Aguarde a resolu\xE7\xE3o antes de sair." }, 409);
    } else await env.DB.prepare("DELETE FROM alliance_members WHERE kingdom_id=?").bind(k.id).run();
  } else if (type === "dragon_unlock") {
    const dragonKey = String(body.dragonKey || ""), dragon = Object.hasOwn(DRAGON_BY_KEY, dragonKey) ? DRAGON_BY_KEY[dragonKey] : null;
    if (!dragon) return json5({ error: "Drag\xE3o n\xE3o encontrado." }, 404);
    if (dragon.master) return json5({ error: "Drag\xF5es dourados s\xE3o exclusivos do pacote Master confirmado." }, 403);
    if (Number(k.castle_level || 1) < Number(dragon.castle || 1)) return json5({ error: "Eleve o castelo para liberar este drag\xE3o." }, 409);
    const cost = dragon;
    const result = await env.DB.batch([
      env.DB.prepare("UPDATE kingdoms SET food=food-?,wood=wood-?,stone=stone-?,gold=gold-? WHERE id=? AND food>=? AND wood>=? AND stone>=? AND gold>=? AND NOT EXISTS(SELECT 1 FROM kingdom_dragons WHERE kingdom_id=? AND dragon_key=?)").bind(cost.food, cost.wood, cost.stone, cost.gold, k.id, cost.food, cost.wood, cost.stone, cost.gold, k.id, dragon.key),
      env.DB.prepare("INSERT OR IGNORE INTO kingdom_dragons(kingdom_id,dragon_key,source) SELECT ?,?,'game' WHERE changes()=1").bind(k.id, dragon.key)
    ]);
    if (!result[0]?.meta?.changes || !result[1]?.meta?.changes) return json5({ error: "Requisitos insuficientes ou drag\xE3o j\xE1 liberado." }, 409);
  } else if (type === "dragon_equip") {
    const dragonKey = String(body.dragonKey || ""), dragon = Object.hasOwn(DRAGON_BY_KEY, dragonKey) ? DRAGON_BY_KEY[dragonKey] : null;
    if (!dragon) return json5({ error: "Drag\xE3o n\xE3o encontrado." }, 404);
    const result = await env.DB.prepare("UPDATE dragons SET dragon_key=?,dragon_name=?,(level,experience,bond)=(SELECT level,experience,bond FROM kingdom_dragons WHERE kingdom_id=? AND dragon_key=?) WHERE kingdom_id=? AND EXISTS(SELECT 1 FROM kingdom_dragons WHERE kingdom_id=? AND dragon_key=?)").bind(dragon.key, dragon.name, k.id, dragon.key, k.id, k.id, dragon.key).run();
    if (!result.meta?.changes) return json5({ error: "Desbloqueie o drag\xE3o antes de equipar." }, 409);
  } else if (type === "mail_read") {
    const id = Number(body.mailId);
    if (!Number.isSafeInteger(id) || id < 1) return json5({ error: "Mensagem inv\xE1lida." }, 400);
    const marked = await env.DB.prepare("UPDATE kingdom_mailbox SET read_at=COALESCE(read_at,CURRENT_TIMESTAMP) WHERE id=? AND kingdom_id=?").bind(id, k.id).run();
    if (!marked.meta?.changes) return json5({ error: "Mensagem n\xE3o encontrada." }, 404);
  } else if (type === "mail_claim") {
    const id = Number(body.mailId);
    if (!Number.isSafeInteger(id) || id < 1) return json5({ error: "Mensagem inválida." }, 400);
    const mail = await env.DB.prepare("SELECT source_key,reward_key FROM kingdom_mailbox WHERE id=? AND kingdom_id=? AND claimed_at IS NULL").bind(id, k.id).first();
    if (!mail) return json5({ error: "Recompensa já resgatada ou indisponível." }, 409);
    if (mail.reward_key === "hunt_loot") {
      const prefix = "hunt:";
      const marchId = String(mail.source_key || "").startsWith(prefix) ? Number(String(mail.source_key).slice(prefix.length)) : NaN;
      const hunt = Number.isSafeInteger(marchId) && marchId > 0 ? await env.DB.prepare("SELECT h.level FROM monster_hunt_marches h JOIN marches m ON m.id=h.march_id WHERE h.march_id=? AND m.kingdom_id=? AND h.outcome='victory'").bind(marchId, k.id).first() : null;
      const loot = hunt ? huntLootForLevel(hunt.level) : null;
      if (!loot) return json5({ error: "Recompensa já resgatada ou indisponível." }, 409);
      const receipt = await env.DB.batch(monsterHuntLootClaim(env.DB, { kingdomId: k.id, mailId: id, rewardFood: loot.rewardFood, rewardWood: loot.rewardWood }));
      if (receipt.some(step => !step?.meta?.changes)) return json5({ error: "Recompensa já resgatada ou indisponível." }, 409);
    } else if (mail.reward_key === "welcome_v1") {
      const receipt = await env.DB.batch([
        env.DB.prepare("UPDATE kingdom_mailbox SET claimed_at=CURRENT_TIMESTAMP,read_at=COALESCE(read_at,CURRENT_TIMESTAMP) WHERE id=? AND kingdom_id=? AND reward_key='welcome_v1' AND claimed_at IS NULL").bind(id, k.id),
        env.DB.prepare("UPDATE kingdoms SET food=food+1000,wood=wood+500 WHERE id=? AND changes()=1").bind(k.id)
      ]);
      if (!receipt[0]?.meta?.changes || !receipt[1]?.meta?.changes) return json5({ error: "Recompensa já resgatada ou indisponível." }, 409);
    } else {
      return json5({ error: "Recompensa já resgatada ou indisponível." }, 409);
    }
  } else if (type === "dragon_upgrade") {
    const dragon = await env.DB.prepare("SELECT dragon_key,level FROM dragons WHERE kingdom_id=?").bind(k.id).first();
    if (!dragon) return json5({ error: "Drag\xE3o n\xE3o encontrado." }, 404);
    const level3 = Number(dragon.level), dragonKey = String(dragon.dragon_key);
    if (!Number.isSafeInteger(level3) || level3 < 1 || level3 >= 100) return json5({ error: "Drag\xE3o j\xE1 atingiu o n\xEDvel m\xE1ximo ou possui n\xEDvel inv\xE1lido." }, 409);
    if (env.ENVIRONMENT === "beta" || body.expectedLevel !== void 0 || body.dragonKey !== void 0) {
      if (!Number.isSafeInteger(body.expectedLevel) || body.expectedLevel < 1 || typeof body.dragonKey !== "string" || !Object.hasOwn(DRAGON_BY_KEY, body.dragonKey))
        return json5({ error: "Informe o drag\xE3o e seu n\xEDvel atual." }, 400);
      if (body.expectedLevel !== level3 || body.dragonKey !== dragonKey)
        return json5({ error: "Drag\xE3o ou n\xEDvel desatualizado. Sincronize a cole\xE7\xE3o." }, 409);
    }
    const cost = dragonUpgradeCost(level3);
    const result = await env.DB.batch([
      env.DB.prepare("UPDATE kingdoms SET food=food-?,wood=wood-?,stone=stone-?,iron=iron-? WHERE id=? AND food>=? AND wood>=? AND stone>=? AND iron>=? AND EXISTS(SELECT 1 FROM dragons d JOIN kingdom_dragons kd ON kd.kingdom_id=d.kingdom_id AND kd.dragon_key=d.dragon_key AND kd.level=d.level AND kd.experience=d.experience AND kd.bond=d.bond WHERE d.kingdom_id=? AND d.level=? AND d.dragon_key=?)").bind(cost.food, cost.wood, cost.stone, cost.iron, k.id, cost.food, cost.wood, cost.stone, cost.iron, k.id, level3, dragonKey),
      env.DB.prepare("UPDATE dragons SET level=level+1,experience=experience+100,bond=MIN(100,bond+2) WHERE kingdom_id=? AND level=? AND dragon_key=? AND changes()=1").bind(k.id, level3, dragonKey),
      env.DB.prepare("UPDATE kingdom_dragons SET (level,experience,bond)=(SELECT level,experience,bond FROM dragons WHERE kingdom_id=? AND dragon_key=?) WHERE kingdom_id=? AND dragon_key=? AND changes()=1").bind(k.id, dragonKey, k.id, dragonKey),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()=1").bind(k.id, "dragon_evolved", JSON.stringify({ dragonKey, level: level3 + 1, cost }))
    ]);
    if (result.some((entry) => entry?.meta?.changes !== 1)) return json5({ error: "Recursos insuficientes ou drag\xE3o alterado." }, 409);
  } else if (type === "hero_summon") {
    const { quantity, cost } = HERO_SUMMON_OPTIONS[Number(body.quantity) === 10 ? 1 : 0];
    const ownedRows = await env.DB.prepare("SELECT hero_key FROM hero_inventory WHERE kingdom_id=?").bind(k.id).all();
    const owned = new Set((ownedRows.results || []).map((row) => row.hero_key));
    const results = [], statements = [], actionId = crypto.randomUUID(), guard = "EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?)";
    statements.push(env.DB.prepare("UPDATE players SET gems=gems-? WHERE id=? AND gems>=?").bind(cost, p.id, cost));
    statements.push(env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id, "__internal_action_guard", actionId));
    for (let i = 0; i < quantity; i++) {
      const rarity = rollHeroRarity(), pool = Object.entries(HERO_TEMPLATES).filter(([, hero]) => hero.rarity === rarity);
      if (!pool.length) throw new Error("Nenhum her\xF3i dispon\xEDvel para a raridade sorteada.");
      const pick = Math.floor(crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296 * pool.length), heroKey = pool[pick][0];
      const duplicate = owned.has(heroKey), fragmentGain = HERO_RARITY[rarity].fragments;
      if (duplicate) {
        statements.push(env.DB.prepare("UPDATE hero_inventory SET fragments=fragments+? WHERE kingdom_id=? AND hero_key=? AND " + guard).bind(fragmentGain, k.id, heroKey, k.id, actionId));
      } else {
        statements.push(env.DB.prepare("INSERT INTO hero_inventory(kingdom_id,hero_key,rarity,level,experience,stars,skill_level,fragments) SELECT ?,?,?,1,0,1,1,0 WHERE " + guard + " ON CONFLICT(kingdom_id,hero_key) DO UPDATE SET fragments=hero_inventory.fragments+?").bind(k.id, heroKey, rarity, k.id, actionId, fragmentGain));
        owned.add(heroKey);
      }
      const tableRarity = rarity === "white" ? "common" : rarity === "blue" ? "rare" : "legendary";
      statements.push(env.DB.prepare("INSERT INTO heroes(kingdom_id,hero_key,hero_name,level,experience,rarity) SELECT ?,?,?,1,0,? WHERE " + guard + " ON CONFLICT(kingdom_id,hero_key) DO UPDATE SET rarity=excluded.rarity,hero_name=CASE WHEN heroes.hero_name IS NULL OR heroes.hero_name='' THEN excluded.hero_name ELSE heroes.hero_name END").bind(k.id, heroKey, HERO_TEMPLATES[heroKey].name, tableRarity, k.id, actionId));
      statements.push(env.DB.prepare("INSERT INTO hero_summon_history(kingdom_id,hero_key,rarity,result_type) SELECT ?,?,?,? WHERE " + guard).bind(k.id, heroKey, rarity, duplicate ? "duplicate" : "new", k.id, actionId));
      results.push({ hero_key: heroKey, name: HERO_TEMPLATES[heroKey].name, rarity, result_type: duplicate ? "duplicate" : "new", fragments: duplicate ? fragmentGain : 0 });
    }
    statements.push(env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE " + guard).bind(k.id, "hero_summoned", JSON.stringify({ quantity, cost, summons: results }), k.id, actionId));
    statements.push(env.DB.prepare("DELETE FROM hero_summon_history WHERE kingdom_id=? AND id NOT IN (SELECT id FROM hero_summon_history WHERE kingdom_id=? ORDER BY id DESC LIMIT 100) AND " + guard).bind(k.id, k.id, k.id, actionId));
    statements.push(env.DB.prepare("DELETE FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?").bind(k.id, actionId));
    const batch = await env.DB.batch(statements);
    if (!batch[0]?.meta?.changes) return json5({ error: "Diamantes insuficientes para invocar." }, 409);
    battleOutcome = { summons: results, cost };
  } else if (type === "hero_use_exp_book") {
    const heroKey = String(body.heroKey || "");
    const hero = await env.DB.prepare("SELECT level,experience,rarity FROM hero_inventory WHERE kingdom_id=? AND hero_key=?").bind(k.id, heroKey).first();
    if (!hero) return json5({ error: "Her\xF3i n\xE3o encontrado na cole\xE7\xE3o." }, 404);
    const cap = heroView({ hero_key: heroKey, rarity: hero.rarity }).max_level;
    if (hero.level >= cap) return json5({ error: "Este her\xF3i j\xE1 atingiu o n\xEDvel m\xE1ximo." }, 409);
    const { level: level3, experience } = heroExperience(hero.level, hero.experience, HERO_EXP_PER_BOOK, cap);
    const snapshot = [k.id, heroKey, hero.level, hero.experience];
    const existing = "kingdom_id=? AND hero_key=? AND level=? AND experience=?";
    const batch = await env.DB.batch([
      env.DB.prepare("UPDATE shop_inventory SET quantity=quantity-1 WHERE kingdom_id=? AND item_id='hero_exp' AND quantity>0 AND EXISTS(SELECT 1 FROM hero_inventory WHERE " + existing + ") AND EXISTS(SELECT 1 FROM heroes WHERE " + existing + ")").bind(k.id, ...snapshot, ...snapshot),
      env.DB.prepare("UPDATE hero_inventory SET level=?,experience=? WHERE " + existing + " AND changes()=1").bind(level3, experience, ...snapshot),
      env.DB.prepare("UPDATE heroes SET level=?,experience=? WHERE " + existing + " AND changes()=1").bind(level3, experience, ...snapshot),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,'hero_exp_book_used',? WHERE changes()=1").bind(k.id, JSON.stringify({ hero: heroKey, level: level3, experience, gained: HERO_EXP_PER_BOOK }))
    ]);
    if (batch[3]?.meta?.changes !== 1) return json5({ error: "Livro indispon\xEDvel ou progresso do her\xF3i alterado. Atualize o mercado." }, 409);
  } else if (type === "hero_evolve") {
    const heroKey = String(body.hero || ""), hero = await env.DB.prepare("SELECT rarity,stars,fragments FROM hero_inventory WHERE kingdom_id=? AND hero_key=?").bind(k.id, heroKey).first();
    if (!hero || !Object.hasOwn(HERO_TEMPLATES, heroKey)) return json5({ error: "Her\xF3i n\xE3o encontrado na cole\xE7\xE3o." }, 404);
    const rarity = HERO_RARITY[HERO_TEMPLATES[heroKey].rarity], stars = Number(hero.stars), next = stars + 1, needed = HERO_STAR_COST[next];
    if (!rarity || !Number.isSafeInteger(stars) || stars < 1 || stars >= rarity.maxStars || !needed) return json5({ error: "Her\xF3i j\xE1 atingiu o m\xE1ximo de estrelas ou possui estado inv\xE1lido." }, 409);
    if (env.ENVIRONMENT === "beta" || body.expectedStars !== void 0) {
      if (!Number.isSafeInteger(body.expectedStars) || body.expectedStars < 1) return json5({ error: "Informe as estrelas atuais do her\xF3i." }, 400);
      if (body.expectedStars !== stars) return json5({ error: "Estrelas desatualizadas. Sincronize a cole\xE7\xE3o." }, 409);
    }
    if (Number(hero.fragments) < needed) return json5({ error: "Fragmentos insuficientes. Necess\xE1rio: " + needed + "." }, 409);
    const result = await env.DB.batch([
      env.DB.prepare("UPDATE hero_inventory SET stars=stars+1,fragments=fragments-? WHERE kingdom_id=? AND hero_key=? AND stars=? AND stars<? AND fragments>=?").bind(needed, k.id, heroKey, stars, rarity.maxStars, needed),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()=1").bind(k.id, "hero_star_evolved", JSON.stringify({ hero: heroKey, from: stars, to: next, fragments: needed }))
    ]);
    if (result[0]?.meta?.changes !== 1 || result[1]?.meta?.changes !== 1) return json5({ error: "Fragmentos ou estrelas alterados. Sincronize a cole\xE7\xE3o." }, 409);
  } else if (type === "hero_train") {
    const key = String(body.hero || "kael_sunwarden");
    const [hero, inventoryHero] = await Promise.all([
      env.DB.prepare("SELECT id,level,experience FROM heroes WHERE kingdom_id=? AND hero_key=?").bind(k.id, key).first(),
      env.DB.prepare("SELECT level,experience,rarity FROM hero_inventory WHERE kingdom_id=? AND hero_key=?").bind(k.id, key).first()
    ]);
    if (!hero || !inventoryHero) return json5({ error: "Her\xF3i n\xE3o encontrado na cole\xE7\xE3o." }, 404);
    const maxLevel = HERO_RARITY[inventoryHero.rarity]?.maxLevel || 100, level3 = Math.max(Number(hero.level) || 1, Number(inventoryHero.level) || 1);
    if (level3 >= maxLevel) return json5({ error: "Her\xF3i j\xE1 atingiu o n\xEDvel m\xE1ximo da raridade." }, 409);
    const cost = { food: 200 * level3, wood: 100 * level3, gold: 75 * level3 }, actionId = crypto.randomUUID(), guard = "EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?)";
    const result = await env.DB.batch([
      env.DB.prepare("UPDATE kingdoms SET food=food-?,wood=wood-?,gold=gold-? WHERE id=? AND food>=? AND wood>=? AND gold>=? AND EXISTS(SELECT 1 FROM heroes WHERE id=? AND level=?) AND EXISTS(SELECT 1 FROM hero_inventory WHERE kingdom_id=? AND hero_key=? AND level=?)").bind(cost.food, cost.wood, cost.gold, k.id, cost.food, cost.wood, cost.gold, hero.id, level3, k.id, key, level3),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id, "__internal_action_guard", actionId),
      env.DB.prepare("UPDATE hero_inventory SET level=level+1,experience=experience+100 WHERE kingdom_id=? AND hero_key=? AND level=? AND " + guard).bind(k.id, key, level3, k.id, actionId),
      env.DB.prepare("UPDATE heroes SET level=level+1,experience=experience+100 WHERE id=? AND level=? AND " + guard + " AND changes()>0").bind(hero.id, level3, k.id, actionId),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE " + guard + " AND changes()>0").bind(k.id, "hero_trained", JSON.stringify({ hero: key, level: level3 + 1, cost }), k.id, actionId),
      env.DB.prepare("DELETE FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?").bind(k.id, actionId)
    ]);
    if (!result[0]?.meta?.changes) return json5({ error: "Recursos insuficientes ou her\xF3i alterado por outra a\xE7\xE3o." }, 409);
    if (!result[2]?.meta?.changes || !result[3]?.meta?.changes) return json5({ error: "N\xE3o foi poss\xEDvel sincronizar o treinamento do her\xF3i." }, 409);
  } else if (type === "castle_vip_upgrade" || type === "prestige") {
    const current = Number(k.prestige || 0), castle = await env.DB.prepare("SELECT level FROM kingdom_buildings WHERE kingdom_id=? AND building_type='castle'").bind(k.id).first();
    if (!castle || Number(castle.level) !== CASTLE_MAX_LEVEL || Number(k.castle_level) !== CASTLE_MAX_LEVEL) return json5({ error: "Alcance o castelo n\xEDvel 30 para iniciar ou continuar o Prestige do Castelo." }, 409);
    if (current >= CASTLE_VIP_MAX_LEVEL) return json5({ error: "Prestige P7 j\xE1 alcan\xE7ado: evolu\xE7\xE3o m\xE1xima do castelo." }, 409);
    const expected = Number(body.expectedVipLevel);
    if (!Number.isSafeInteger(expected) || expected !== current) return json5({ error: "N\xEDvel Prestige desatualizado. Atualize o castelo antes de confirmar." }, 409);
    const state2 = getCastleVipState(k), cost = state2.next.gemCost, target = current + 1;
    const result = await env.DB.batch([
      env.DB.prepare("UPDATE kingdoms SET prestige=prestige+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND prestige=? AND castle_level=30 AND EXISTS(SELECT 1 FROM kingdom_buildings WHERE kingdom_id=? AND building_type='castle' AND level=30) AND EXISTS(SELECT 1 FROM players WHERE id=? AND gems>=?)").bind(k.id, current, k.id, p.id, cost),
      env.DB.prepare("UPDATE players SET gems=gems-? WHERE id=? AND gems>=? AND changes()=1").bind(cost, p.id, cost),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()=1").bind(k.id, "castle_vip_upgraded", JSON.stringify({ vipLevel: target, gemsSpent: cost, bonuses: getCastleVipBonuses(target), castleLevel: CASTLE_MAX_LEVEL }))
    ]);
    if (!result[0]?.meta?.changes || !result[1]?.meta?.changes || !result[2]?.meta?.changes) return json5({ error: "Evolu\xE7\xE3o Prestige n\xE3o conclu\xEDda: diamantes insuficientes ou estado alterado." }, 409);
  } else if (type === "assign_hero_to_building" || type === "assign_hero_to_defense" || type === "unassign_hero_4x") {
    if (!advanced4xEnabled(env)) return json5({ error: "Sistemas 4X ainda n\xE3o habilitados no servidor." }, 503);
    const heroKey = typeof body.heroKey === "string" ? body.heroKey : "";
    if (type === "assign_hero_to_building" && body.building !== "mill")
      return json5({ error: "A aloca\xE7\xE3o de produ\xE7\xE3o atualmente aceita somente moinho." }, 400);
    if (type === "assign_hero_to_defense" && body.defense !== "tower")
      return json5({ error: "A aloca\xE7\xE3o militar atualmente aceita somente torres." }, 400);
    const slot = type === "assign_hero_to_building" ? "industry:mill" : "defense:tower";
    const result = type === "unassign_hero_4x" ? await unassign4xHero(env, k.id, heroKey) : await assign4xHero(env, k.id, heroKey, slot, HERO_TEMPLATES[heroKey]?.type);
    if (!result.ok) return json5({ error: result.error }, result.status);
    await recalculateKingdomStats(env, k.id);
    await recalculateKingdomPower(env, k.id);
    await logKingdomAction(env, k.id, p.id, type, result);
  } else if (type === "city_defense_place" || type === "city_defense_move" || type === "industry_upgrade") {
    if (!advanced4xEnabled(env)) return json5({ error: "Sistemas 4X ainda n\xE3o habilitados no servidor." }, 503);
    const result = type === "city_defense_place" ? await placeCityDefense(env, k.id, body) : type === "city_defense_move" ? await movePlacedDefense(env, k.id, body) : await upgradeIndustry(env, k.id, String(body.industry || ""));
    if (!result.ok) return json5({ error: result.error }, result.status);
    if (type === "city_defense_place" || type === "city_defense_move") {
      await recalculateKingdomStats(env, k.id);
      await recalculateKingdomPower(env, k.id);
    }
    await logKingdomAction(env, k.id, p.id, type, result);
  } else if (type === "city_special_position") {
    if (!specialCityEnabled(env)) return json5({ error: "Estruturas especiais indispon\xEDveis." }, 503);
    const result = await positionSpecialCityBuilding(env, k.id, body);
    if (!result.ok) return json5({ error: result.error }, result.status);
    await logKingdomAction(env, k.id, p.id, type, result);
  } else if (type === "city_layout_move") {
    const move = await moveCityBuilding(env, k.id, body);
    if (!move.ok) return json5({ error: move.error }, move.status);
    await logKingdomAction(env, k.id, p.id, "city_layout_moved", { building: move.building, gridX: move.gridX, gridZ: move.gridZ });
  } else if (type === "upgrade") {
    const key = String(body.building || "");
    if (!Object.hasOwn(BUILDINGS, key)) return json5({ error: "Edif\xEDcio inv\xE1lido." }, 400);
    const b = await env.DB.prepare("SELECT level FROM kingdom_buildings WHERE kingdom_id=? AND building_type=?").bind(k.id, key).first();
    if (!b) return json5({ error: "Edif\xEDcio n\xE3o encontrado." }, 404);
    if (b.level >= 30) return json5({ error: "Edif\xEDcio j\xE1 est\xE1 no n\xEDvel m\xE1ximo." }, 409);
    if (key !== "castle") {
      const castle2 = await env.DB.prepare("SELECT level FROM kingdom_buildings WHERE kingdom_id=? AND building_type='castle'").bind(k.id).first();
      if (!castle2 || b.level >= castle2.level) return json5({ error: "O n\xEDvel do edif\xEDcio n\xE3o pode superar o castelo." }, 409);
    }
    const sameBuildingQueue = await env.DB.prepare("SELECT id FROM kingdom_queues WHERE kingdom_id=? AND queue_type='construction' AND target_key=? AND status='running'").bind(k.id, key).first();
    if (sameBuildingQueue) return json5({ error: "Este edif\xEDcio j\xE1 est\xE1 em uma fila de melhoria." }, 409);
    const runningBuilds = await env.DB.prepare("SELECT queue_slot FROM kingdom_queues WHERE kingdom_id=? AND queue_type='construction' AND status='running'").bind(k.id).all();
    const occupiedBuildSlots = new Set((runningBuilds.results || []).map((row) => Number(row.queue_slot) || 1));
    const queueSlot = !occupiedBuildSlots.has(1) ? 1 : !occupiedBuildSlots.has(2) ? 2 : 0;
    if (!queueSlot) return json5({ error: "As duas filas de constru\xE7\xE3o est\xE3o ocupadas." }, 409);
    const upgradeOption = buildingUpgradeOption(key, b.level);
    const materialNeeds = upgradeOption.materials;
    for (const [item, quantity] of Object.entries(materialNeeds)) {
      const owned = await env.DB.prepare("SELECT quantity FROM inventory_items WHERE kingdom_id=? AND item_key=?").bind(k.id, item).first();
      if (!owned || owned.quantity < quantity) return json5({ error: "Materiais insuficientes: " + CASTLE_MATERIALS[item].name + " (" + quantity + " necess\xE1rios)." }, 409);
    }
    const cost = upgradeOption.cost;
    const castle = await env.DB.prepare("SELECT level FROM kingdom_buildings WHERE kingdom_id=? AND building_type='castle'").bind(k.id).first();
    if (!castle) return json5({ error: "Castelo n\xE3o encontrado." }, 409);
    const constructionResearch = await env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key='construction'").bind(k.id).first();
    const valhallaMultipliers = await getValhallaMultipliers(env);
    const durationSeconds = await scaleKingdomQueueDurationSeconds(env, k.id, calculateQueueDurationSeconds("construction", { level: b.level, facilityLevel: Number(castle.level || 1), researchLevel: Number(constructionResearch?.level || 0) }), "construction", valhallaMultipliers);
    const startedAt = (/* @__PURE__ */ new Date()).toISOString(), completesAt = new Date(Date.now() + durationSeconds * 1e3).toISOString();
    const actionId = crypto.randomUUID(), guard = "EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?)";
    const materialChecks = Object.entries(materialNeeds).map(() => " AND EXISTS(SELECT 1 FROM inventory_items WHERE kingdom_id=? AND item_key=? AND quantity>=?)").join("");
    const materialBindings = Object.entries(materialNeeds).flatMap(([item, quantity]) => [k.id, item, quantity]);
    const debit = env.DB.prepare("UPDATE kingdoms SET wood=wood-?,stone=stone-?,food=food-?,iron=iron-?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND wood>=? AND stone>=? AND food>=? AND iron>=? AND EXISTS(SELECT 1 FROM kingdom_buildings WHERE kingdom_id=? AND building_type=? AND level=?) AND (?='castle' OR EXISTS(SELECT 1 FROM kingdom_buildings WHERE kingdom_id=? AND building_type='castle' AND level>?))" + materialChecks + " AND NOT EXISTS(SELECT 1 FROM kingdom_queues WHERE kingdom_id=? AND queue_type='construction' AND target_key=? AND status='running') AND NOT EXISTS(SELECT 1 FROM kingdom_queues WHERE kingdom_id=? AND queue_type='construction' AND queue_slot=? AND status='running')").bind(cost.wood, cost.stone, cost.food, cost.iron, k.id, cost.wood, cost.stone, cost.food, cost.iron, k.id, key, b.level, key, k.id, b.level, ...materialBindings, k.id, key, k.id, queueSlot);
    const statements = [
      debit,
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id, "__internal_action_guard", actionId)
    ];
    for (const [item, quantity] of Object.entries(materialNeeds)) {
      statements.push(env.DB.prepare("UPDATE inventory_items SET quantity=quantity-? WHERE kingdom_id=? AND item_key=? AND " + guard).bind(quantity, k.id, item, k.id, actionId));
    }
    statements.push(env.DB.prepare("INSERT INTO kingdom_queues(kingdom_id,queue_type,queue_slot,target_key,quantity,from_level,to_level,reward_item,status,started_at,completes_at) SELECT ?,?,?,?,?,?,?,?,'running',?,? WHERE " + guard).bind(k.id, "construction", queueSlot, key, 1, b.level, b.level + 1, "imperial_seal", startedAt, completesAt, k.id, actionId));
    statements.push(env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE " + guard).bind(k.id, "construction_started", JSON.stringify({ building: key, queueSlot, level: b.level + 1, cost, durationSeconds, completesAt }), k.id, actionId));
    statements.push(env.DB.prepare("INSERT INTO action_logs(kingdom_id,player_id,action_type,details_json) SELECT ?,?,?,? WHERE " + guard).bind(k.id, p.id, "construction_started", JSON.stringify({ building: key, queueSlot, level: b.level + 1, cost, durationSeconds }), k.id, actionId));
    statements.push(env.DB.prepare("DELETE FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?").bind(k.id, actionId));
    const result = await env.DB.batch(statements);
    if (!result[1]?.meta?.changes) return json5({ error: "Recursos ou materiais insuficientes, ou fila de constru\xE7\xE3o ocupada. Atualize e tente novamente." }, 409);
  } else if (type === "hospital_heal") {
    if (!hospitalEnabled(env)) return json5({ error: "Hospital indispon\xEDvel." }, 503);
    const unit = body.unit, tier = body.tier, quantity = body.quantity, expected = body.expectedWounded;
    const spec = typeof unit === "string" && Object.hasOwn(UNITS, unit) ? UNITS[unit] : null;
    const food = spec ? hospitalHealCost(quantity, spec.food) : null;
    if (food === null || !Number.isSafeInteger(tier) || tier < 1 || tier > 19 || !Number.isSafeInteger(expected) || expected < quantity) return json5({ error: "Tratamento inv\xE1lido." }, 400);
    const result = await env.DB.batch([
      env.DB.prepare("UPDATE kingdoms SET food=food-? WHERE id=? AND food>=? AND EXISTS(SELECT 1 FROM kingdom_buildings WHERE kingdom_id=? AND building_type='hospital' AND level>=1) AND EXISTS(SELECT 1 FROM army_units WHERE kingdom_id=? AND unit_type=? AND tier=? AND wounded=? AND wounded>=?)").bind(food, k.id, food, k.id, k.id, unit, tier, expected, quantity),
      env.DB.prepare("UPDATE army_units SET wounded=wounded-?,quantity=quantity+? WHERE kingdom_id=? AND unit_type=? AND tier=? AND wounded=? AND wounded>=? AND changes()=1").bind(quantity, quantity, k.id, unit, tier, expected, quantity),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()=1").bind(k.id, "hospital_healed", JSON.stringify({ unit, tier, quantity, food }))
    ]);
    if (result.some((row) => row?.meta?.changes !== 1)) return json5({ error: "Feridos, hospital ou recursos alterados. Sincronize o reino." }, 409);
  } else if (type === "train") {
    if (typeof body.unit !== "string" || !Object.hasOwn(UNITS, body.unit) || !Number.isSafeInteger(body.quantity) || body.quantity < 1 || body.quantity > 100)
      return json5({ error: "Informe uma tropa v\xE1lida e uma quantidade inteira de 1 a 100." }, 400);
    if (Object.hasOwn(body, "tier") && (!Number.isSafeInteger(body.tier) || body.tier < 1 || body.tier > 19))
      return json5({ error: "N\xEDvel de tropa ainda n\xE3o dispon\xEDvel para treinamento.", code: "TRAINING_TIER_UNAVAILABLE" }, 400);
    const unit = body.unit, quantity = body.quantity, tier = Number.isSafeInteger(body.tier) ? body.tier : 1;
    const spec = UNITS[unit];
    const requiredBuilding = TRAINING_FACILITIES[unit];
    const trainingHall = await env.DB.prepare("SELECT level FROM kingdom_buildings WHERE kingdom_id=? AND building_type=?").bind(k.id, requiredBuilding).first();
    if (!trainingHall || trainingHall.level < 1) return json5({ error: "Construa o edif\xEDcio de treinamento exigido." }, 409);
    const tierBuildingLabels = { barracks: "Quartel", archery_range: "Campo de arqueiros", stable: "Est\u00E1bulo", siege_workshop: "Oficina de cerco", academy: "Academia" };
    if (tier > trainingHall.level) return json5({ error: "T" + tier + " exige " + (tierBuildingLabels[requiredBuilding] || requiredBuilding) + " n\u00EDvel " + tier + ". Seu edif\u00EDcio est\u00E1 no n\u00EDvel " + trainingHall.level + " (m\u00E1ximo T" + Math.min(19, trainingHall.level) + "). Evolua o edif\u00EDcio e o castelo para destravar.", code: "TIER_LOCKED", requiredBuilding, requiredLevel: tier, buildingLevel: trainingHall.level, maxTier: Math.min(19, trainingHall.level) }, 409);
    const barracks = await env.DB.prepare("SELECT level FROM kingdom_buildings WHERE kingdom_id=? AND building_type='barracks'").bind(k.id).first();
    if (!barracks) return json5({ error: "Construa o quartel antes de treinar tropas." }, 409);
    const troopCapacity = Math.max(1, Number(barracks.level) || 1) * TROOP_CAPACITY_PER_BARRACKS_LEVEL;
    const [ownedArmy, fieldArmy, pendingArmy] = await Promise.all([
      env.DB.prepare("SELECT COALESCE(SUM(" + (hospitalEnabled(env) ? "quantity+wounded" : "quantity") + "),0) AS total FROM army_units WHERE kingdom_id=?").bind(k.id).first(),
      env.DB.prepare("SELECT COALESCE(SUM(CAST(j.value AS INTEGER)),0) AS total FROM marches m,json_each(m.units_json) j WHERE m.kingdom_id=? AND m.status='marching'").bind(k.id).first(),
      env.DB.prepare("SELECT COALESCE(SUM(quantity),0) AS total FROM kingdom_queues WHERE kingdom_id=? AND queue_type='training' AND status='running'").bind(k.id).first()
    ]);
    const usedCapacity = Number(ownedArmy?.total || 0) + Number(fieldArmy?.total || 0) + Number(pendingArmy?.total || 0) + await detachedTroops(env, k.id);
    if (usedCapacity + quantity > troopCapacity) return json5({ error: "Capacidade do ex\xE9rcito excedida. Quartel n\xEDvel " + barracks.level + " permite " + troopCapacity + " tropas; j\xE1 ocupadas: " + usedCapacity + ".", capacity: troopCapacity, used: usedCapacity, available: Math.max(0, troopCapacity - usedCapacity) }, 409);
    const activeTraining = await env.DB.prepare("SELECT queue_slot FROM kingdom_queues WHERE kingdom_id=? AND queue_type='training' AND status='running'").bind(k.id).all();
    const occupiedTrainingSlots = new Set((activeTraining.results || []).map((row) => Number(row.queue_slot) || 1));
    const queueSlot = !occupiedTrainingSlots.has(1) ? 1 : !occupiedTrainingSlots.has(2) ? 2 : 0;
    if (!queueSlot) return json5({ error: "As duas filas de treinamento est\xE3o ocupadas. Aguarde uma delas terminar." }, 409);
    const cost = { food: spec.food * quantity, wood: spec.wood * quantity, iron: spec.iron * quantity };
    const valhallaMultipliers = await getValhallaMultipliers(env);
    const durationSeconds = await scaleKingdomQueueDurationSeconds(env, k.id, calculateQueueDurationSeconds("training", { targetKey: unit, quantity, facilityLevel: Number(trainingHall.level || 1) }), "training", valhallaMultipliers);
    const startedAt = (/* @__PURE__ */ new Date()).toISOString(), completesAt = new Date(Date.now() + durationSeconds * 1e3).toISOString();
    const actionId = crypto.randomUUID(), guard = "EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?)";
    const debit = env.DB.prepare("UPDATE kingdoms SET food=food-?,wood=wood-?,iron=iron-?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND food>=? AND wood>=? AND iron>=? AND EXISTS(SELECT 1 FROM kingdom_buildings WHERE kingdom_id=? AND building_type=? AND level>=1) AND NOT EXISTS(SELECT 1 FROM kingdom_queues WHERE kingdom_id=? AND queue_type='training' AND queue_slot=? AND status='running') AND ((SELECT COALESCE(SUM(" + (hospitalEnabled(env) ? "quantity+wounded" : "quantity") + "),0) FROM army_units WHERE kingdom_id=?)+(SELECT COALESCE(SUM(CAST(j.value AS INTEGER)),0) FROM marches m,json_each(m.units_json) j WHERE m.kingdom_id=? AND m.status='marching')+(SELECT COALESCE(SUM(quantity),0) FROM kingdom_queues WHERE kingdom_id=? AND queue_type='training' AND status='running')+" + DETACHED_TROOPS_SQL + expeditionTroopSuffix(env, "kingdoms.id") + "+?)<= (SELECT level*? FROM kingdom_buildings WHERE kingdom_id=? AND building_type='barracks')").bind(cost.food, cost.wood, cost.iron, k.id, cost.food, cost.wood, cost.iron, k.id, requiredBuilding, k.id, queueSlot, k.id, k.id, k.id, k.id, k.id, k.id, quantity, TROOP_CAPACITY_PER_BARRACKS_LEVEL, k.id);
    const statements = [debit, env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id, "__internal_action_guard", actionId)];
    statements.push(env.DB.prepare("INSERT INTO kingdom_queues(kingdom_id,queue_type,queue_slot,target_key,quantity,from_level,to_level,reward_item,status,started_at,completes_at) SELECT ?,?,?,?,?,?,?,?,'running',?,? WHERE " + guard).bind(k.id, "training", queueSlot, unit, quantity, 0, tier, "royal_blueprint", startedAt, completesAt, k.id, actionId));
    statements.push(env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE " + guard).bind(k.id, "troop_training_started", JSON.stringify({ unit, quantity, queueSlot, cost, durationSeconds, completesAt }), k.id, actionId));
    statements.push(env.DB.prepare("INSERT INTO action_logs(kingdom_id,player_id,action_type,details_json) SELECT ?,?,?,? WHERE " + guard).bind(k.id, p.id, "training_started", JSON.stringify({ unit, quantity, queueSlot, cost, durationSeconds }), k.id, actionId));
    statements.push(env.DB.prepare("DELETE FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?").bind(k.id, actionId));
    const result = await env.DB.batch(statements);
    if (!result[1]?.meta?.changes) return json5({ error: "Recursos insuficientes ou fila de treinamento ocupada. Atualize e tente novamente." }, 409);
  } else if (type === "research") {
    const key = String(body.research || "economy");
    const science = scienceEnabled(env) && Object.hasOwn(SCIENCE_CATALOG, key) ? SCIENCE_CATALOG[key] : null;
    const allowed = { economy: { wood: 250, stone: 120, iron: 0 }, military: { wood: 300, stone: 180, iron: 40 }, construction: { wood: 350, stone: 250, iron: 0 }, defense: { wood: 220, stone: 300, iron: 25 }, gear_forging: { wood: 500, stone: 300, iron: 60 }, gear_ward: { wood: 450, stone: 400, iron: 70 }, gear_vitality: { wood: 500, stone: 350, iron: 60 }, gear_logistics: { wood: 600, stone: 350, iron: 100 } };
    if (!Object.hasOwn(allowed, key) && !science) return json5({ error: "Pesquisa inv\xE1lida." }, 400);
    const current = await env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key=?").bind(k.id, key).first();
    const level3 = current?.level || 0, maxLevel = science?.maxLevel || (key.startsWith("gear_") ? EQUIPMENT_RESEARCH[key]?.maxLevel || 10 : 30);
    if (science || body.expectedLevel !== void 0) {
      if (!Number.isSafeInteger(body.expectedLevel) || body.expectedLevel < 0) return json5({ error: "Informe o n\xEDvel atual da ci\xEAncia." }, 400);
      if (body.expectedLevel !== level3) return json5({ error: "Ci\xEAncia desatualizada. Sincronize a Academia." }, 409);
    }
    if (level3 >= maxLevel) return json5({ error: "Pesquisa no n\xEDvel m\xE1ximo." }, 409);
    const center = await env.DB.prepare("SELECT level FROM kingdom_buildings WHERE kingdom_id=? AND building_type='academy'").bind(k.id).first();
    const centerLevel = Number(center?.level || 0);
    if ((key === "defense" || key.startsWith("gear_")) && centerLevel < 1) return json5({ error: "Construa o Centro de Pesquisa Militar primeiro." }, 409);
    if ((key === "defense" || key.startsWith("gear_")) && level3 >= Math.min(maxLevel, centerLevel * 3)) return json5({ error: "Melhore o Centro de Pesquisa Militar para desbloquear mais n\xEDveis desta ci\xEAncia." }, 409);
    const requiredAcademy = science ? scienceRequirement(key, level3) : 0;
    if (science) {
      if (science.imperial && level3 >= imperialScienceCap(k)) return json5({ error: "Ci\xEAncias imperiais exigem castelo n\xEDvel 30 e Prestige suficiente." }, 409);
      if (centerLevel < requiredAcademy) return json5({ error: "Academia n\xEDvel " + requiredAcademy + " necess\xE1ria." }, 409);
      const prerequisite = await env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key=?").bind(k.id, science.prerequisite[0]).first();
      if (Number(prerequisite?.level || 0) < science.prerequisite[1]) return json5({ error: "Conclua a ci\xEAncia anterior antes de avan\xE7ar." }, 409);
    }
    const activeQueue = await env.DB.prepare("SELECT id FROM kingdom_queues WHERE kingdom_id=? AND queue_type='research' AND status='running'").bind(k.id).first();
    if (activeQueue) return json5({ error: "Sua fila de pesquisa j\xE1 est\xE1 ocupada. Aguarde a tecnologia atual." }, 409);
    const c = allowed[key], factor = level3 + 1, cost = science ? scienceUpgradeCost(key, level3) : { wood: c.wood * factor, stone: c.stone * factor, iron: c.iron * factor };
    if (!cost) return json5({ error: "Custo da ci\xEAncia indispon\xEDvel. Sincronize a Academia." }, 409);
    const valhallaMultipliers = await getValhallaMultipliers(env);
    const durationSeconds = await scaleKingdomQueueDurationSeconds(env, k.id, calculateQueueDurationSeconds("research", { level: level3 + 1, facilityLevel: Math.max(1, centerLevel) }), "research", valhallaMultipliers);
    const startedAt = (/* @__PURE__ */ new Date()).toISOString(), completesAt = new Date(Date.now() + durationSeconds * 1e3).toISOString();
    const actionId = crypto.randomUUID(), guard = "EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?)";
    const debit = env.DB.prepare("UPDATE kingdoms SET wood=wood-?,stone=stone-?,iron=iron-?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND wood>=? AND stone>=? AND iron>=? AND COALESCE((SELECT level FROM research WHERE kingdom_id=? AND research_key=?),0)=? AND (? NOT IN ('defense','gear_forging','gear_ward','gear_vitality','gear_logistics') OR EXISTS(SELECT 1 FROM kingdom_buildings WHERE kingdom_id=? AND building_type='academy' AND level>=?)) AND NOT EXISTS(SELECT 1 FROM kingdom_queues WHERE kingdom_id=? AND queue_type='research' AND status='running')" + (science ? " AND EXISTS(SELECT 1 FROM kingdom_buildings WHERE kingdom_id=? AND building_type='academy' AND level>=?) AND EXISTS(SELECT 1 FROM research WHERE kingdom_id=? AND research_key=? AND level>=?)" : "") + (science?.imperial ? " AND castle_level=30 AND prestige>=? AND prestige<=7" : "")).bind(cost.wood, cost.stone, cost.iron, k.id, cost.wood, cost.stone, cost.iron, k.id, key, level3, key, k.id, Math.ceil((level3 + 1) / 3), k.id, ...science ? [k.id, requiredAcademy, k.id, ...science.prerequisite] : [], ...science?.imperial ? [Number(k.prestige)] : []);
    const statements = [debit, env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id, "__internal_action_guard", actionId)];
    statements.push(env.DB.prepare("INSERT INTO kingdom_queues(kingdom_id,queue_type,target_key,quantity,from_level,to_level,reward_item,status,started_at,completes_at) SELECT ?,?,?,?,?,?,?,'running',?,? WHERE " + guard).bind(k.id, "research", key, 1, level3, level3 + 1, "imperial_crest", startedAt, completesAt, k.id, actionId));
    statements.push(env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE " + guard).bind(k.id, "research_started", JSON.stringify({ research: key, level: level3 + 1, cost, durationSeconds, completesAt }), k.id, actionId));
    statements.push(env.DB.prepare("DELETE FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?").bind(k.id, actionId));
    const result = await env.DB.batch(statements);
    if (!result[1]?.meta?.changes) return json5({ error: "Recursos insuficientes, pesquisa alterada ou fila de pesquisa ocupada. Atualize e tente novamente." }, 409);
  } else if (type === "throne_assault") {
    const result = await assaultThrone(env, k, body);
    if (!result.ok) return json5({ error: result.error, ...result.shieldUntil ? { shieldUntil: result.shieldUntil } : {} }, result.status);
    battleOutcome = result.combat;
  } else if (type === "march") {
    const marchType = body.marchType;
    const hunting = marchType === "hunt";
    if (!["gather", "scout", "attack", "hunt"].includes(marchType)) return json5({ error: "Tipo de marcha inv\xE1lido." }, 400);
    if (hunting && !worldMonstersEnabled(env)) return json5({ error: "Ca\xE7a indispon\xEDvel." }, 404);
    if (marchType === "gather" && legacyGatherAdmissionBlocked(env)) return json5({ error: "Use o sistema de expedi\xE7\xF5es de recursos para novas coletas.", code: "LEGACY_GATHER_DISABLED" }, 409);
    const targetId = Number(body.targetId);
    if (!Number.isSafeInteger(targetId) || targetId < 1) return json5({ error: "Territ\xF3rio inv\xE1lido." }, 400);
    const region = Number(k.map_region) || 1;
    if (hunting && (!Number.isSafeInteger(body.generation) || body.generation < 1 || typeof body.requestId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.requestId)))
      return json5({ error: "Identifica\xE7\xE3o da expedi\xE7\xE3o de ca\xE7a inv\xE1lida." }, 400);
    let target;
    if (!hunting) {
      target = await env.DB.prepare("SELECT id,territory_key,resource_type,owner_kingdom_id,territory_kind FROM world_territories WHERE id=? AND map_region=?").bind(targetId, region).first();
      if (!target) return json5({ error: "Territ\xF3rio n\xE3o encontrado." }, 404);
      if (target.territory_kind === "throne" || target.territory_key?.startsWith("royal_throne_"))
        return json5({ error: "O Trono Imperial exige Guerra do Trono; n\xE3o pode ser atacado por marcha normal." }, 409);
      if (marchType === "attack" && target.territory_kind !== "castle" && target.owner_kingdom_id && Number(target.owner_kingdom_id) !== Number(k.id)) return json5({ error: "Este território pertence a outro reino." }, 409);
      if (marchType === "attack" && target.territory_kind === "castle") {
        if (!target.owner_kingdom_id || Number(target.owner_kingdom_id) === Number(k.id)) return json5({ error: "Você não pode atacar o próprio castelo." }, 409);
        const shieldRow = await env.DB.prepare("SELECT shield_until FROM world_territories WHERE id=?").bind(target.id).first();
        if (shieldActive(shieldRow?.shield_until)) return json5({ error: "Este castelo está protegido por escudo até " + shieldRow.shield_until + ". O ataque foi bloqueado e nenhuma tropa saiu.", code: "DEFENDER_SHIELDED", shieldUntil: shieldRow.shield_until }, 409);
        const allied = await env.DB.prepare("SELECT 1 AS allied FROM alliance_members am JOIN alliance_members dm ON dm.alliance_id=am.alliance_id WHERE am.kingdom_id=? AND dm.kingdom_id=? LIMIT 1").bind(k.id, target.owner_kingdom_id).first();
        if (allied) return json5({ error: "Você não pode atacar um castelo da sua aliança." }, 409);
      }
      if (target.territory_kind === "castle" && marchType !== "attack") return json5({ error: "Castelos de jogadores n\xE3o podem ser coletados nem usados como ponto de explora\xE7\xE3o." }, 409);
      if (marchType !== "attack" && target.owner_kingdom_id && Number(target.owner_kingdom_id) !== Number(k.id)) return json5({ error: "Este territ\xF3rio pertence a outro reino." }, 409);
      if (marchType === "gather" && !["food", "wood", "stone", "iron"].includes(target.resource_type)) return json5({ error: "Este territ\xF3rio n\xE3o possui recurso colet\xE1vel." }, 409);
    }
    const requested = body.units;
    if (!requested || typeof requested !== "object" || Array.isArray(requested)) return json5({ error: "Informe a composi\xE7\xE3o da marcha." }, 400);
    const selected = {};
    for (const [rawKey, qty] of Object.entries(requested)) {
      const parsed = coiParseUnitKey(rawKey);
      if (!parsed || !Object.hasOwn(UNITS, parsed.unit) || !Number.isSafeInteger(qty) || qty < 1 || qty > 1e4)
        return json5({ error: "Composi\xE7\xE3o de marcha inv\xE1lida. Use unidade ou unidade@tier (T1 a T19)." }, 400);
      selected[parsed.key] = (selected[parsed.key] || 0) + qty;
    }
    const unitTypes = Object.keys(selected);
    if (!unitTypes.length) return json5({ error: "Selecione pelo menos uma tropa v\xE1lida." }, 400);
    const capacity = await marchCapacityForKingdom(env.DB, k.id);
    if (!withinMarchCapacity(selected, capacity.maximum))
      return json5({
        error: "Capacidade de marcha excedida. Limite: " + capacity.maximum + " soldados. Melhore castelo, academia, her\xF3i e pesquisa militar.",
        marchCapacity: capacity
      }, 409);
    const research = await env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key='military'").bind(k.id).first();
    const slots = marchSlots({ castleLevel: k.castle_level, militaryLevel: research?.level || 0 });
    const unitsJson = JSON.stringify(hunting ? Object.fromEntries(unitTypes.sort().map((type2) => [type2, selected[type2]])) : selected);
    const baseSeconds = marchType === "scout" ? 15 : marchType === "attack" ? 120 : 60;
    await ensureEquipmentTables(env, k.id);
    const activeHero = await env.DB.prepare("SELECT h.id FROM heroes h JOIN hero_inventory hi ON hi.kingdom_id=h.kingdom_id AND hi.hero_key=h.hero_key WHERE h.kingdom_id=? ORDER BY hi.level DESC,hi.stars DESC,hi.hero_key,h.id LIMIT 1").bind(k.id).first();
    const [equippedRows, gearResearchRows] = await Promise.all([
      activeHero ? env.DB.prepare("SELECT ke.item_key,ke.level,ke.is_locked,ke.enhancement FROM kingdom_equipment ke JOIN hero_equipment he ON he.item_key=ke.item_key WHERE ke.kingdom_id=? AND he.hero_id=?").bind(k.id, activeHero.id).all() : Promise.resolve({ results: [] }),
      env.DB.prepare("SELECT research_key,level FROM research WHERE kingdom_id=? AND research_key IN ('gear_forging','gear_ward','gear_vitality','gear_logistics')").bind(k.id).all()
    ]);
    const equipmentMarchBonus = equipmentBonuses(equippedRows.results || [], gearResearchRows.results || []).marchSpeedPercent;
    const petBonuses = await getPetBonuses(env, k.id);
    const logistics = scienceEnabled(env) ? await env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key='field_logistics'").bind(k.id).first() : null;
    const marchBonus = equipmentMarchBonus + petBonuses.marchSpeedPercent + sciencePercent("field_logistics", logistics?.level);
    const seconds = calculateMarchDuration(baseSeconds, marchBonus);
    const started = Date.now(), arrival = new Date(started + seconds * 1e3).toISOString();
    if (hunting) {
      const combat = await huntCombatForKingdom(env.DB, k.id);
      const damage = calculateHuntDamage(selected, combat.hero, combat.dragon);
      const hunt = await dispatchMonsterHunt(env, {
        kingdomId: k.id,
        region,
        playerId: p.id,
        monsterId: targetId,
        generation: body.generation,
        requestId: body.requestId,
        unitsJson,
        unitCount: unitTypes.length,
        maxSlots: slots.max,
        damage,
        startedAt: new Date(started).toISOString(),
        arrivesAt: arrival
      });
      if (!hunt.ok) return json5({ error: hunt.error }, hunt.status);
    } else {
    "UPDATE army_units SET quantity=quantity-CAST((SELECT value FROM json_each(?) WHERE key=army_units.unit_type||'@'||army_units.tier) AS INTEGER) WHERE kingdom_id=? AND unit_type||'@'||tier IN (SELECT key FROM json_each(?)) AND (SELECT COUNT(*) FROM json_each(?) req JOIN army_units u ON u.kingdom_id=? AND u.unit_type||'@'||u.tier=req.key AND u.quantity>=CAST(req.value AS INTEGER))=? AND (SELECT COUNT(*) FROM marches WHERE kingdom_id=? AND status='marching')<? AND EXISTS(SELECT 1 FROM world_territories t JOIN kingdoms k ON k.id=? WHERE t.id=? AND t.map_region=COALESCE(NULLIF(k.map_region,0),1) AND t.territory_kind<>'throne' AND substr(t.territory_key,1,13)<>'royal_throne_' AND ((?='attack' AND ((t.territory_kind<>'castle' AND t.owner_kingdom_id IS NULL) OR (t.territory_kind='castle' AND t.owner_kingdom_id IS NOT NULL AND t.owner_kingdom_id<>k.id AND (t.shield_until IS NULL OR julianday(t.shield_until)<=julianday('now'))))) OR (? IN ('gather','scout') AND t.territory_kind<>'castle' AND (t.owner_kingdom_id IS NULL OR t.owner_kingdom_id=k.id))) AND (?<>'gather' OR t.resource_type IN ('food','wood','stone','iron')) AND NOT EXISTS(SELECT 1 FROM alliance_members am JOIN alliance_members dm ON dm.alliance_id=am.alliance_id WHERE am.kingdom_id=k.id AND dm.kingdom_id=t.owner_kingdom_id))";
      const debit = env.DB.prepare(withExpeditionSlotGuard(marchDebitSql, env, "army_units.kingdom_id")).bind(unitsJson, k.id, unitsJson, unitsJson, k.id, unitTypes.length, k.id, slots.max, k.id, target.id, marchType, marchType, marchType);
      const createMarch = env.DB.prepare("INSERT INTO marches(kingdom_id,target_territory_id,march_type,units_json,status,started_at,arrives_at) SELECT ?,?,?,?,?,?,? WHERE changes()=?").bind(k.id, target.id, marchType, unitsJson, "marching", new Date(started).toISOString(), arrival, unitTypes.length);
      const result = await env.DB.batch([
        debit,
        createMarch,
        env.DB.prepare("INSERT INTO action_logs(kingdom_id,player_id,action_type,details_json) SELECT ?,?,?,? WHERE changes()>0").bind(k.id, p.id, "march_started", JSON.stringify({ targetId, marchType, units: selected }))
      ]);
      if (!result[1]?.meta?.changes) return json5({ error: "Tropas insuficientes, filas ocupadas, alvo protegido por escudo ou território alterado. Atualize o reino e tente novamente." }, 409);
      if (marchType === "attack" && target.territory_kind === "castle") {
        // Padrao CoK: atacar outro castelo quebra o proprio escudo.
        await env.DB.prepare("UPDATE world_territories SET shield_until=NULL WHERE territory_key=? AND owner_kingdom_id=? AND territory_kind='castle' AND shield_until IS NOT NULL AND julianday(shield_until)>julianday('now')").bind("kingdom_castle_" + k.id, k.id).run();
      }
    }
  } else if (type === "battle") {
    const units = await env.DB.prepare("SELECT unit_type,tier,quantity FROM army_units WHERE kingdom_id=? AND quantity>0 ORDER BY unit_type,tier").bind(k.id).all();
    const armyRows = units.results || [];
    const total = armyRows.reduce((n, u) => n + u.quantity, 0);
    if (total < 1) return json5({ error: "Treine tropas antes de iniciar uma batalha." }, 409);
    const [hero, dragon, tech, defenseTech, battleState, activeHero] = await Promise.all([
      env.DB.prepare("SELECT level FROM heroes WHERE kingdom_id=? ORDER BY level DESC LIMIT 1").bind(k.id).first(),
      env.DB.prepare("SELECT dragon_key,level,bond FROM dragons WHERE kingdom_id=?").bind(k.id).first(),
      env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key='military'").bind(k.id).first(),
      env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key='defense'").bind(k.id).first(),
      env.DB.prepare("SELECT battle_token FROM kingdoms WHERE id=?").bind(k.id).first(),
      env.DB.prepare("SELECT hero_key,rarity,level,experience,stars FROM hero_inventory WHERE kingdom_id=? ORDER BY level DESC,stars DESC,hero_key LIMIT 1").bind(k.id).first()
    ]);
    const gearHero = activeHero?.hero_key ? await env.DB.prepare("SELECT id FROM heroes WHERE kingdom_id=? AND hero_key=?").bind(k.id, activeHero.hero_key).first() : null;
    await ensureEquipmentTables(env, k.id);
    const [equippedRows, gearResearchRows] = await Promise.all([
      gearHero ? env.DB.prepare("SELECT ke.item_key,ke.level,ke.is_locked,ke.enhancement FROM kingdom_equipment ke JOIN hero_equipment he ON he.item_key=ke.item_key WHERE ke.kingdom_id=? AND he.hero_id=?").bind(k.id, gearHero.id).all() : Promise.resolve({ results: [] }),
      env.DB.prepare("SELECT research_key,level FROM research WHERE kingdom_id=? AND research_key IN ('gear_forging','gear_ward','gear_vitality','gear_logistics')").bind(k.id).all()
    ]);
    const gear = equipmentBonuses(equippedRows.results || [], gearResearchRows.results || []);
    const imperial2 = scienceEnabled(env) && imperialScienceCap(k) ? imperialCombatBonuses((await env.DB.prepare("SELECT research_key,level FROM research WHERE kingdom_id=? AND research_key IN ('imperial_attack','imperial_defense','imperial_health')").bind(k.id).all()).results || [], k) : imperialCombatBonuses();
    const heroCombat = getHeroCombatBonuses(activeHero || {});
    const skinBonus = await getEquippedCastleSkinCombatBonuses(env, k.id, k.equipped_skin_id);
    const [valhallaBuffs, petBonuses, cosmeticState] = await Promise.all([getValhallaBuffMultipliers(env, k.id), getPetBonuses(env, k.id), getCosmeticState(env, k.id)]);
    const defenseBonusPercent = Math.min(30, Math.max(0, Number(defenseTech?.level || 0) + gear.defensePercent));
    const roll = 0.85 + crypto.getRandomValues(new Uint32Array(1))[0] / 4294967295 * 0.3;
    const criticalSeed = crypto.getRandomValues(new Uint32Array(1))[0];
    const simulation = simulateBattle({
      army: armyRows,
      castleLevel: Number(k.castle_level || 1),
      heroLevel: Number(hero?.level || 1),
      dragonLevel: Number(dragon?.level || 1),
      dragonAttackBonusPercent: getDragonCombatBonuses(dragon).attackPercent,
      dragonDefenseBonusPercent: getDragonCombatBonuses(dragon).defensePercent,
      castleVipAttackBonusPercent: getCastleVipBonuses(k.prestige).attackPercent,
      castleVipDefenseBonusPercent: getCastleVipBonuses(k.prestige).defensePercent,
      researchLevel: Number(tech?.level || 0),
      defenseBonusPercent,
      equipmentAttackBonusPercent: gear.attackPercent + Math.round((valhallaBuffs.attackPower - 1) * 100),
      skinAttackBonusPercent: skinBonus.attackPercent,
      skinDefenseBonusPercent: skinBonus.defensePercent,
      skinSetAttackBonusPercent: cosmeticState.skinSetBonuses.attackPercent,
      skinSetDefenseBonusPercent: cosmeticState.skinSetBonuses.defensePercent,
      skinSetHealthBonusPercent: cosmeticState.skinSetBonuses.healthPercent,
      skinSetCriticalChancePercent: cosmeticState.skinSetBonuses.criticalChancePercent,
      equipmentHealthBonusPercent: gear.healthPercent,
      imperialAttackBonusPercent: imperial2.attackPercent,
      imperialDefenseBonusPercent: imperial2.defensePercent,
      imperialHealthBonusPercent: imperial2.healthPercent,
      heroAttackBonusPercent: heroCombat.attackPercent,
      heroDefenseBonusPercent: heroCombat.defensePercent,
      heroHealthBonusPercent: heroCombat.healthPercent,
      heroCriticalChancePercent: heroCombat.criticalChancePercent,
      infantryAttackBonusPercent: petBonuses.infantryAttackPercent,
      criticalChancePercent: gear.criticalChancePercent,
      criticalDamageMultiplier: 1.5,
      criticalSeed,
      castlePowerBonusPercent: Math.min(30, Math.max(0, Number(k.castle_level || 1))),
      roll
    });
    const won = simulation.won, attackerPower = simulation.attackerPower, defenderPower = simulation.defenderPower;
    const losses = {}, remainingLosses = { ...simulation.losses }, snapshot = {};
    for (const unit of armyRows) {
      const lost = Math.min(unit.quantity, Math.max(0, Number(remainingLosses[unit.unit_type] || 0)));
      remainingLosses[unit.unit_type] = Math.max(0, Number(remainingLosses[unit.unit_type] || 0) - lost);
      losses[unit.unit_type] = (losses[unit.unit_type] || 0) + lost;
      snapshot[unit.unit_type + "_" + unit.tier] = { quantity: unit.quantity, loss: lost };
    }
    const snapshotJson = JSON.stringify(snapshot), expectedRows = armyRows.length;
    const replayData = { version: 1, mode: "pve", seed: { criticalSeed, roll }, participants: { attacker: { kingdom_id: k.id, army: armyRows.map((unit) => ({ ...unit })) }, defender: { type: "pve", castle_level: Number(k.castle_level || 1) } }, modifiers: { hero: heroCombat, imperialScience: imperial2, equipment: { attack: gear.attackPercent, health: gear.healthPercent, defense: gear.defensePercent, critical: gear.criticalChancePercent, legendary_set: gear.legendarySetActive }, castle_skin: skinBonus, skin_sets: cosmeticState.skinSetBonuses, valhalla: { attack_power: valhallaBuffs.attackPower }, pet: { active_pet_id: petBonuses.activePetId, infantry_attack: petBonuses.infantryAttackPercent } }, outcome: { won, rounds: simulation.rounds, attacker_power: attackerPower, defender_power: defenderPower, losses, simulatedTroopResults: simulation.troopResults }, frames: (simulation.log || []).map((frame, index) => ({ sequence: index + 1, ...frame })) };
    const previousBattleToken = battleState?.battle_token ?? "", battleToken = crypto.randomUUID(), actionId = crypto.randomUUID();
    const guard = "EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?)";
    const battleLock = env.DB.prepare("UPDATE kingdoms SET battle_token=? WHERE id=? AND COALESCE(battle_token,'')=COALESCE(?, '')").bind(battleToken, k.id, previousBattleToken);
    const troopUpdate = env.DB.prepare("UPDATE army_units SET quantity=quantity WHERE kingdom_id=? AND quantity>0 AND (SELECT COUNT(*) FROM json_each(?) AS requested JOIN army_units AS current ON current.kingdom_id=? AND current.unit_type||'_'||current.tier=requested.key AND current.quantity=CAST(json_extract(requested.value,'$.quantity') AS INTEGER))=? AND (SELECT COUNT(*) FROM army_units WHERE kingdom_id=? AND quantity>0)=? AND EXISTS(SELECT 1 FROM kingdoms WHERE id=? AND battle_token=?)").bind(k.id, snapshotJson, k.id, expectedRows, k.id, expectedRows, k.id, battleToken);
    const statements = [
      battleLock,
      troopUpdate,
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()=? AND EXISTS(SELECT 1 FROM kingdoms WHERE id=? AND battle_token=?)").bind(k.id, "__internal_action_guard", actionId, expectedRows, k.id, battleToken)
    ];
    const rewards = won ? { food: 500, wood: 300, stone: 200, gold: 100 } : { food: 0, wood: 0, stone: 0, gold: 0 };
    if (won) {
      statements.push(env.DB.prepare("UPDATE kingdoms SET food=food+500,wood=wood+300,stone=stone+200,gold=gold+100 WHERE id=? AND " + guard).bind(k.id, k.id, actionId));
      statements.push(env.DB.prepare("INSERT INTO inventory_items(kingdom_id,item_key,quantity) SELECT ?,?,1 WHERE " + guard + " ON CONFLICT(kingdom_id,item_key) DO UPDATE SET quantity=quantity+1").bind(k.id, "royal_blueprint", k.id, actionId));
    }
    const battleReportIndex = statements.length;
    statements.push(env.DB.prepare("INSERT INTO battle_reports(attacker_kingdom_id,winner_kingdom_id,battle_type,attacker_power,defender_power,losses_json,rewards_json,battle_log,replay_json) SELECT ?,?,?,?,?,?,?,?,? WHERE " + guard).bind(k.id, won ? k.id : null, "pve", attackerPower, defenderPower, JSON.stringify(losses), JSON.stringify(rewards), JSON.stringify([{ event: "battle_started" }, { event: "combat_metadata", criticalSeed, criticalChancePercent: gear.criticalChancePercent, pet: petBonuses }, { event: "combat_simulated", rounds: simulation.rounds, criticalHits: simulation.criticalHits || 0, log: simulation.log }, { event: won ? "victory" : "defeat" }, { attackerPower, defenderPower }]), JSON.stringify(replayData), k.id, actionId));
    if (won) {
      const ledgerRows = Object.entries(rewards).filter(([, amount]) => amount > 0);
      if (ledgerRows.length) statements.push(env.DB.prepare("INSERT INTO resource_ledger(kingdom_id,resource,amount,reason) " + ledgerRows.map(() => "SELECT ?,?,?,? WHERE " + guard).join(" UNION ALL ")).bind(...ledgerRows.flatMap(([resource, amount]) => [k.id, resource, amount, "recompensa de batalha PvE", k.id, actionId])));
    }
    let heroUpdateIndex = -1, heroProgress = null;
    if (activeHero) {
      const cap = HERO_RARITY[activeHero.rarity]?.maxLevel || 30;
      heroProgress = { hero: activeHero.hero_key, ...heroExperience(activeHero.level, activeHero.experience, won ? 100 : 40, cap) };
      heroUpdateIndex = statements.length;
      statements.push(env.DB.prepare("UPDATE hero_inventory SET level=?,experience=? WHERE kingdom_id=? AND hero_key=? AND level=? AND experience=? AND " + guard).bind(heroProgress.level, heroProgress.experience, k.id, activeHero.hero_key, activeHero.level, activeHero.experience, k.id, actionId));
    }
    statements.push(env.DB.prepare("DELETE FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?").bind(k.id, actionId));
    const result = await env.DB.batch(statements);
    if (!result[2]?.meta?.changes) return json5({ error: "O ex\xE9rcito mudou ou outra batalha foi processada. Atualize o reino e tente novamente." }, 409);
    battleOutcome = { battle_id: Number(result[battleReportIndex]?.meta?.last_row_id || 0) || null, won, attackerPower, defenderPower, losses, rewards, simulatedTroopResults: simulation.troopResults, message: won ? "Vit\xF3ria! O reino recebeu recursos. As tropas foram preservadas." : "Derrota! As tropas foram preservadas; reorganize o ex\xE9rcito e tente novamente." };
    if (heroProgress && result[heroUpdateIndex]?.meta?.changes) battleOutcome.heroProgress = heroProgress;
  } else if (type === "rename") {
    const name = String(body.name || "").trim().slice(0, 32);
    if (name.length < 3) return json5({ error: "O nome deve ter de 3 a 32 caracteres." }, 400);
    await env.DB.batch([
      env.DB.prepare("UPDATE kingdoms SET kingdom_name=? WHERE id=?").bind(name, k.id),
      env.DB.prepare("UPDATE world_territories SET name=? WHERE territory_key=? AND territory_kind='castle'").bind("Castelo de " + name, "kingdom_castle_" + k.id)
    ]);
  } else {
    return json5({ error: "A\xE7\xE3o de jogo desconhecida." }, 400);
  }
  if (type === "alliance_claim_territory" || type === "throne_assault") await notifyWorldChanged(env);
  return json5({ success: true, state: await gameState(env, playerId), ...battleOutcome ? { battle: battleOutcome } : {} });
}
async function ensureAngelDeathWeekend(env, now = /* @__PURE__ */ new Date()) {
  let window = getAngelDeathWeekendWindow(now);
  const instant = now.toISOString();
  const current = await env.DB.prepare("SELECT id FROM world_events WHERE event_key=? AND starts_at=?").bind(ANGEL_DEATH_EVENT.key, window.startsAt).first();
  if (!current && now.getTime() - Date.parse(window.startsAt) > 15 * 60 * 1e3 && now.getTime() < Date.parse(window.endsAt)) {
    const history = await env.DB.prepare("SELECT id FROM world_events WHERE event_key=? ORDER BY starts_at DESC LIMIT 1").bind(ANGEL_DEATH_EVENT.key).first();
    if (!history) window = getAngelDeathWeekendWindow(new Date(Date.parse(window.startsAt) + 7 * 864e5));
  }
  await env.DB.prepare("INSERT OR IGNORE INTO world_events(event_key,starts_at,ends_at,status,boss_hp_total,boss_hp_remaining) VALUES(?,?,?,?,?,?)").bind(ANGEL_DEATH_EVENT.key, window.startsAt, window.endsAt, Date.parse(window.startsAt) <= now.getTime() ? "active" : "scheduled", ANGEL_DEATH_EVENT.bossHp, ANGEL_DEATH_EVENT.bossHp).run();
  await env.DB.prepare("UPDATE world_events SET status='active' WHERE event_key=? AND starts_at<=? AND ends_at>? AND status='scheduled'").bind(ANGEL_DEATH_EVENT.key, instant, instant).run();
  return window;
}
async function angelDeathEventState(env, playerId) {
  const now = /* @__PURE__ */ new Date();
  await ensureAngelDeathWeekend(env, now);
  const event = await env.DB.prepare("SELECT id,event_key,starts_at,ends_at,status,boss_hp_total,boss_hp_remaining,boss_defeated_at,rewards_distributed_at FROM world_events WHERE event_key=? AND ends_at>? ORDER BY starts_at LIMIT 1").bind(ANGEL_DEATH_EVENT.key, now.toISOString()).first();
  if (!event) return { event: null, participant: null, leaderboard: [] };
  const player = await env.DB.prepare("SELECT k.id FROM players p JOIN kingdoms k ON k.player_id=p.id WHERE p.player_id=?").bind(playerId).first();
  let participant = null;
  if (player) {
    participant = await env.DB.prepare("SELECT score,damage,attacks,troops_lost,last_attack_at FROM world_event_participants WHERE event_id=? AND kingdom_id=?").bind(event.id, player.id).first();
    if (participant) {
      const rank = await env.DB.prepare("SELECT COUNT(*)+1 AS rank FROM world_event_participants WHERE event_id=? AND (score>? OR (score=? AND damage>?) OR (score=? AND damage=? AND last_attack_at<?) OR (score=? AND damage=? AND last_attack_at=? AND kingdom_id<?))").bind(event.id, participant.score, participant.score, participant.damage, participant.score, participant.damage, participant.last_attack_at, participant.score, participant.damage, participant.last_attack_at, player.id).first();
      participant = { ...participant, rank: Number(rank?.rank || 1) };
    } else participant = { score: 0, damage: 0, attacks: 0, troops_lost: 0, rank: null, last_attack_at: null };
  }
  const rows2 = await env.DB.prepare("SELECT COALESCE(n.nickname,NULLIF(p.name,'Jogador'),k.kingdom_name) AS display_name,k.kingdom_name,ep.score,ep.damage,ep.attacks,ep.troops_lost FROM world_event_participants ep JOIN kingdoms k ON k.id=ep.kingdom_id JOIN players p ON p.id=k.player_id LEFT JOIN player_nicknames n ON n.player_id=p.id WHERE ep.event_id=? AND ep.score>0 ORDER BY ep.score DESC,ep.damage DESC,ep.last_attack_at ASC,ep.kingdom_id ASC LIMIT 10").bind(event.id).all();
  return { event: { ...event, boss_name: ANGEL_DEATH_EVENT.name, boss_epithet: ANGEL_DEATH_EVENT.epithet, boss_level: ANGEL_DEATH_EVENT.level, timezone: ANGEL_DEATH_EVENT.timezone, schedule: ANGEL_DEATH_EVENT.schedule }, participant, leaderboard: rows2.results || [] };
}
async function angelDeathEventAttack(env, playerId, body, now = /* @__PURE__ */ new Date()) {
  const requestId = String(body.requestId || "").trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) return json5({ error: "Identificador de ataque inv\xE1lido. Atualize a p\xE1gina e tente novamente." }, 400);
  if (!Number.isSafeInteger(body.eventId) || body.eventId < 1) return json5({ error: "Atualize o aplicativo e confirme a edi\xE7\xE3o do evento antes de atacar.", code: "EVENT_ATTACK_CYCLE_REQUIRED" }, 400);
  const player = await env.DB.prepare("SELECT id FROM players WHERE player_id=?").bind(playerId).first();
  if (!player) return json5({ error: "Jogador n\xE3o encontrado." }, 404);
  const kingdom = await env.DB.prepare("SELECT * FROM kingdoms WHERE player_id=?").bind(player.id).first();
  if (!kingdom) return json5({ error: "Reino n\xE3o encontrado." }, 404);
  const instant = now.toISOString();
  const event = await env.DB.prepare("SELECT id,boss_hp_remaining,status FROM world_events WHERE event_key=? AND status='active' AND starts_at<=? AND ends_at>? ORDER BY starts_at DESC LIMIT 1").bind(ANGEL_DEATH_EVENT.key, instant, instant).first();
  if (!event) return json5({ error: "O Anjo da Morte n\xE3o est\xE1 ativo. O evento acontece automaticamente no fim de semana." }, 409);
  if (body.eventId !== event.id) return json5({ error: "A edi\xE7\xE3o do evento mudou. Atualize o calend\xE1rio antes de atacar.", code: "EVENT_ATTACK_CYCLE_MISMATCH" }, 409);
  const duplicate = await env.DB.prepare("SELECT damage,score,troop_losses_json FROM world_event_attacks WHERE event_id=? AND kingdom_id=? AND request_id=?").bind(event.id, kingdom.id, requestId).first();
  if (duplicate) {
    const snapshot2 = JSON.parse(duplicate.troop_losses_json || "{}");
    if (!sameAngelDeathAttackUnits(snapshot2, body.units))
      return json5({ error: "Este identificador pertence a um ataque anterior com outras tropas. Reenvie a composi\xE7\xE3o original antes de iniciar um novo ataque.", code: "EVENT_ATTACK_PAYLOAD_MISMATCH" }, 409);
    const losses = Object.fromEntries(Object.entries(snapshot2).map(([key, value]) => [key, Number(value?.loss || 0)]));
    return json5({ success: true, duplicate: true, damage: Number(duplicate.damage || 0), score: Number(duplicate.score || 0), losses, troopsLost: Object.values(losses).reduce((sum, value) => sum + value, 0) });
  }
  if (Number(event.boss_hp_remaining) <= 0) return json5({ error: "O Anjo da Morte j\xE1 foi derrotado. A classifica\xE7\xE3o ser\xE1 fechada no fim de semana." }, 409);
  const requested = body.units;
  if (!requested || typeof requested !== "object" || Array.isArray(requested)) return json5({ error: "Selecione as tropas que participar\xE3o do ataque." }, 400);
  const availableRows = await env.DB.prepare("SELECT unit_type,tier,quantity FROM army_units WHERE kingdom_id=? AND quantity>0 ORDER BY unit_type,tier").bind(kingdom.id).all();
  const available = new Map((availableRows.results || []).map((row) => [row.unit_type + "_" + row.tier, row]));
  const selected = [];
  let total = 0;
  for (const [key, raw] of Object.entries(requested)) {
    if (!/^(militia|swordsman|spearman|archer|crossbowman|cavalry|knight|catapult|ram|trebuchet)_(?:[1-9]|10)$/.test(key)) return json5({ error: "Tipo de tropa inv\xE1lido." }, 400);
    const quantity = Number(raw);
    if (!Number.isSafeInteger(quantity) || quantity < 0 || quantity > 5e4) return json5({ error: "Quantidade de tropas inv\xE1lida." }, 400);
    if (quantity === 0) continue;
    const row = available.get(key);
    if (!row || quantity > Number(row.quantity)) return json5({ error: "Seu ex\xE9rcito mudou. Atualize a p\xE1gina antes de atacar." }, 409);
    selected.push({ ...row, quantity });
    total += quantity;
  }
  if (!selected.length) return json5({ error: "Selecione pelo menos uma tropa." }, 400);
  if (total > 5e4) return json5({ error: "O limite por ataque \xE9 de 50.000 tropas." }, 400);
  const [hero, dragon, tech, battleState] = await Promise.all([
    env.DB.prepare("SELECT h.id,h.level,hi.hero_key,hi.rarity,hi.stars FROM heroes h JOIN hero_inventory hi ON hi.kingdom_id=h.kingdom_id AND hi.hero_key=h.hero_key WHERE h.kingdom_id=? ORDER BY hi.level DESC,hi.stars DESC,hi.hero_key,h.id LIMIT 1").bind(kingdom.id).first(),
    env.DB.prepare("SELECT level FROM dragons WHERE kingdom_id=?").bind(kingdom.id).first(),
    env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key='military'").bind(kingdom.id).first(),
    env.DB.prepare("SELECT battle_token FROM kingdoms WHERE id=?").bind(kingdom.id).first()
  ]);
  await ensureEquipmentTables(env, kingdom.id);
  const [equippedRows, gearResearchRows] = await Promise.all([
    hero?.id ? env.DB.prepare("SELECT ke.item_key,ke.level,ke.is_locked,ke.enhancement FROM kingdom_equipment ke JOIN hero_equipment he ON he.item_key=ke.item_key JOIN heroes h ON h.id=he.hero_id WHERE ke.kingdom_id=? AND he.hero_id=? AND h.kingdom_id=?").bind(kingdom.id, hero.id, kingdom.id).all() : Promise.resolve({ results: [] }),
    env.DB.prepare("SELECT research_key,level FROM research WHERE kingdom_id=? AND research_key IN ('gear_forging','gear_ward','gear_vitality','gear_logistics')").bind(kingdom.id).all()
  ]);
  const gear = equipmentBonuses(equippedRows.results || [], gearResearchRows.results || []);
  const heroCombat = getHeroCombatBonuses(hero || {});
  const skinBonus = await getEquippedCastleSkinCombatBonuses(env, kingdom.id, kingdom.equipped_skin_id);
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  const simulation = simulateAngelDeathAttack({
    army: selected,
    castleLevel: kingdom.castle_level,
    heroLevel: hero?.level || 1,
    dragonLevel: dragon?.level || 1,
    militaryLevel: tech?.level || 0,
    attackBonusPercent: gear.attackPercent + skinBonus.attackPercent + heroCombat.attackPercent,
    defenseBonusPercent: gear.defensePercent + skinBonus.defensePercent + heroCombat.defensePercent,
    seed
  });
  const snapshot = {};
  for (const row of selected) {
    const key = row.unit_type + "_" + row.tier;
    snapshot[key] = { quantity: row.quantity, loss: Number(simulation.losses[key] || 0) };
  }
  const snapshotJson = JSON.stringify(snapshot), expectedRows = selected.length;
  const previousBattleToken = battleState?.battle_token ?? "", battleToken = crypto.randomUUID();
  const troopUpdate = env.DB.prepare("UPDATE army_units SET quantity=quantity-CAST(json_extract((SELECT value FROM json_each(?) WHERE key=army_units.unit_type||'_'||army_units.tier),'$.loss') AS INTEGER) WHERE kingdom_id=? AND quantity>0 AND EXISTS(SELECT 1 FROM json_each(?) AS selected WHERE selected.key=army_units.unit_type||'_'||army_units.tier) AND (SELECT COUNT(*) FROM json_each(?) AS requested JOIN army_units AS current ON current.kingdom_id=? AND current.unit_type||'_'||current.tier=requested.key AND current.quantity=CAST(json_extract(requested.value,'$.quantity') AS INTEGER))=? AND EXISTS(SELECT 1 FROM kingdoms WHERE id=? AND battle_token=?) AND EXISTS(SELECT 1 FROM world_events WHERE id=? AND status='active' AND boss_hp_remaining>0 AND starts_at<=? AND ends_at>?)").bind(snapshotJson, kingdom.id, snapshotJson, snapshotJson, kingdom.id, expectedRows, kingdom.id, battleToken, event.id, instant, instant);
  const statements = [
    env.DB.prepare("UPDATE kingdoms SET battle_token=? WHERE id=? AND COALESCE(battle_token,'')=COALESCE(?, '')").bind(battleToken, kingdom.id, previousBattleToken),
    troopUpdate,
    env.DB.prepare("INSERT INTO world_event_attacks(event_id,kingdom_id,request_id,damage,score,troop_losses_json) SELECT ?,?,?,MIN(?,boss_hp_remaining),MIN(?,boss_hp_remaining),? FROM world_events WHERE id=? AND status='active' AND boss_hp_remaining>0 AND starts_at<=? AND ends_at>? AND changes()=? AND EXISTS(SELECT 1 FROM kingdoms WHERE id=? AND battle_token=?)").bind(event.id, kingdom.id, requestId, simulation.damage, simulation.damage, snapshotJson, event.id, instant, instant, expectedRows, kingdom.id, battleToken),
    env.DB.prepare("UPDATE world_events SET boss_hp_remaining=MAX(0,boss_hp_remaining-(SELECT damage FROM world_event_attacks WHERE event_id=? AND kingdom_id=? AND request_id=?)),boss_defeated_at=CASE WHEN boss_hp_remaining<=(SELECT damage FROM world_event_attacks WHERE event_id=? AND kingdom_id=? AND request_id=?) THEN COALESCE(boss_defeated_at,?) ELSE boss_defeated_at END WHERE id=? AND EXISTS(SELECT 1 FROM world_event_attacks WHERE event_id=? AND kingdom_id=? AND request_id=?)").bind(event.id, kingdom.id, requestId, event.id, kingdom.id, requestId, instant, event.id, event.id, kingdom.id, requestId),
    env.DB.prepare("INSERT OR IGNORE INTO world_event_participants(event_id,kingdom_id,first_attack_at,last_attack_at) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM world_event_attacks WHERE event_id=? AND kingdom_id=? AND request_id=?)").bind(event.id, kingdom.id, instant, instant, event.id, kingdom.id, requestId),
    env.DB.prepare("UPDATE world_event_participants SET score=score+(SELECT score FROM world_event_attacks WHERE event_id=? AND kingdom_id=? AND request_id=?),damage=damage+(SELECT damage FROM world_event_attacks WHERE event_id=? AND kingdom_id=? AND request_id=?),attacks=attacks+1,troops_lost=troops_lost+?,last_attack_at=? WHERE event_id=? AND kingdom_id=? AND EXISTS(SELECT 1 FROM world_event_attacks WHERE event_id=? AND kingdom_id=? AND request_id=?)").bind(event.id, kingdom.id, requestId, event.id, kingdom.id, requestId, simulation.troopsLost, instant, event.id, kingdom.id, event.id, kingdom.id, requestId)
  ];
  const result = await env.DB.batch(statements);
  if (!result[2]?.meta?.changes) return json5({ error: "O ex\xE9rcito mudou, o chefe foi derrotado ou outro ataque foi processado. Atualize e tente novamente." }, 409);
  const [updated, attackRecord] = await Promise.all([
    env.DB.prepare("SELECT boss_hp_remaining FROM world_events WHERE id=?").bind(event.id).first(),
    env.DB.prepare("SELECT damage,score FROM world_event_attacks WHERE event_id=? AND kingdom_id=? AND request_id=?").bind(event.id, kingdom.id, requestId).first()
  ]);
  return json5({ success: true, damage: Number(attackRecord?.damage || 0), score: Number(attackRecord?.score || 0), losses: simulation.losses, troopsLost: simulation.troopsLost, lossRatePercent: Math.round(simulation.lossRate * 100), bossHpRemaining: Number(updated?.boss_hp_remaining || 0), message: "Ataque registrado. As baixas foram aplicadas permanentemente ao ex\xE9rcito deste evento." });
}
async function distributeAngelDeathRewards(env, eventId, now = /* @__PURE__ */ new Date()) {
  const participants = await env.DB.prepare(
    "SELECT ranked.kingdom_id,ranked.player_id,ranked.score,ranked.final_rank FROM (SELECT ep.kingdom_id,k.player_id,ep.score,ROW_NUMBER() OVER (ORDER BY ep.score DESC,ep.damage DESC,ep.last_attack_at ASC,ep.kingdom_id ASC) AS final_rank FROM world_event_participants ep JOIN kingdoms k ON k.id=ep.kingdom_id WHERE ep.event_id=? AND ep.score>0) ranked LEFT JOIN world_event_rewards wr ON wr.event_id=? AND wr.kingdom_id=ranked.kingdom_id WHERE wr.id IS NULL OR wr.paid_at IS NULL ORDER BY ranked.final_rank LIMIT 10"
  ).bind(eventId, eventId).all();
  const rows2 = participants.results || [];
  if (rows2.length) {
    const statements = [];
    for (let index = 0; index < rows2.length; index++) {
      const participant = rows2[index], rank = Number(participant.final_rank) || index + 1, reward = angelDeathRewardForRank(rank), rewardJson = JSON.stringify(reward);
      statements.push(env.DB.prepare("INSERT OR IGNORE INTO world_event_rewards(event_id,kingdom_id,rank,score,reward_json) VALUES(?,?,?,?,?)").bind(eventId, participant.kingdom_id, rank, participant.score, rewardJson));
      statements.push(env.DB.prepare("UPDATE kingdoms SET food=food+?,wood=wood+?,stone=stone+?,iron=iron+?,gold=gold+?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND changes()>0").bind(reward.food, reward.wood, reward.stone, reward.iron, reward.gold, participant.kingdom_id));
      statements.push(env.DB.prepare("UPDATE players SET gems=gems+? WHERE id=? AND changes()>0").bind(reward.gems, participant.player_id));
      statements.push(env.DB.prepare("INSERT INTO inventory_items(kingdom_id,item_key,quantity) SELECT ?, 'death_essence', ? WHERE changes()>0 ON CONFLICT(kingdom_id,item_key) DO UPDATE SET quantity=quantity+excluded.quantity").bind(participant.kingdom_id, reward.deathEssence));
      statements.push(env.DB.prepare("UPDATE world_event_rewards SET paid_at=? WHERE event_id=? AND kingdom_id=? AND paid_at IS NULL AND changes()>0").bind(now.toISOString(), eventId, participant.kingdom_id));
    }
    await env.DB.batch(statements);
  }
  await env.DB.prepare("UPDATE world_events SET status='completed',rewards_distributed_at=? WHERE id=? AND ends_at<=? AND NOT EXISTS(SELECT 1 FROM world_event_participants ep LEFT JOIN world_event_rewards wr ON wr.event_id=ep.event_id AND wr.kingdom_id=ep.kingdom_id WHERE ep.event_id=? AND ep.score>0 AND (wr.id IS NULL OR wr.paid_at IS NULL))").bind(now.toISOString(), eventId, now.toISOString(), eventId).run();
}
async function processAngelDeathEventLifecycle(env, now = /* @__PURE__ */ new Date()) {
  if (!env.DB) return;
  await ensureAngelDeathWeekend(env, now);
  const due = await env.DB.prepare("SELECT id FROM world_events WHERE event_key=? AND status IN ('scheduled','active') AND ends_at<=? ORDER BY ends_at LIMIT 1").bind(ANGEL_DEATH_EVENT.key, now.toISOString()).all();
  for (const row of due.results || []) {
    try {
      await distributeAngelDeathRewards(env, row.id, now);
    } catch (error) {
      console.error("angel_death_reward_distribution_failed", row.id, String(error?.message || error));
    }
  }
}
async function processDueKingdomQueues(env, kingdomId = null) {
  if (!env.DB) return;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const query = kingdomId ? env.DB.prepare("SELECT * FROM kingdom_queues WHERE kingdom_id=? AND status='running' AND completes_at<=? ORDER BY completes_at,id LIMIT 25").bind(kingdomId, now) : env.DB.prepare("SELECT * FROM kingdom_queues WHERE status='running' AND completes_at<=? ORDER BY completes_at,id LIMIT 3").bind(now);
  const due = await query.all();
  for (const queue of due.results || []) {
    const completionToken = crypto.randomUUID(), completedAt = (/* @__PURE__ */ new Date()).toISOString();
    const eligible = "((queue_type='construction' AND EXISTS(SELECT 1 FROM kingdom_buildings b WHERE b.kingdom_id=kingdom_queues.kingdom_id AND b.building_type=kingdom_queues.target_key AND b.level=kingdom_queues.from_level)) OR (queue_type='research' AND COALESCE((SELECT r.level FROM research r WHERE r.kingdom_id=kingdom_queues.kingdom_id AND r.research_key=kingdom_queues.target_key),0)=kingdom_queues.from_level) OR queue_type='training')";
    const statements = [env.DB.prepare("UPDATE kingdom_queues SET status='completed',completed_at=?,completion_token=? WHERE id=? AND status='running' AND completes_at<=? AND " + eligible).bind(completedAt, completionToken, queue.id, now)];
    const guard = "EXISTS(SELECT 1 FROM kingdom_queues WHERE id=? AND status='completed' AND completion_token=?)";
    if (queue.queue_type === "construction") {
      statements.push(env.DB.prepare("UPDATE kingdom_buildings SET level=?,upgraded_at=? WHERE kingdom_id=? AND building_type=? AND level=? AND " + guard).bind(queue.to_level, completedAt, queue.kingdom_id, queue.target_key, queue.from_level, queue.id, completionToken));
      if (queue.target_key === "castle") {
        statements.push(env.DB.prepare("UPDATE kingdoms SET castle_level=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND " + guard).bind(queue.to_level, queue.kingdom_id, queue.id, completionToken));
        statements.push(env.DB.prepare("UPDATE world_territories SET level=?,name=(SELECT 'Castelo de '||kingdom_name FROM kingdoms WHERE id=?) WHERE territory_key=? AND " + guard).bind(queue.to_level, queue.kingdom_id, "kingdom_castle_" + queue.kingdom_id, queue.id, completionToken));
      }
    } else if (queue.queue_type === "training") {
      statements.push(env.DB.prepare("INSERT INTO army_units(kingdom_id,unit_type,tier,quantity) SELECT ?,?,?,? WHERE " + guard + " ON CONFLICT(kingdom_id,unit_type,tier) DO UPDATE SET quantity=quantity+excluded.quantity").bind(queue.kingdom_id, queue.target_key, Math.max(1, Number(queue.to_level) || 1), queue.quantity, queue.id, completionToken));
    } else if (queue.queue_type === "research") {
      statements.push(env.DB.prepare("INSERT INTO research(kingdom_id,research_key,level,completed_at) SELECT ?,?,?,? WHERE " + guard + " ON CONFLICT(kingdom_id,research_key) DO UPDATE SET level=excluded.level,completed_at=excluded.completed_at").bind(queue.kingdom_id, queue.target_key, queue.to_level, completedAt, queue.id, completionToken));
    }
    if (queue.reward_item) {
      statements.push(env.DB.prepare("INSERT INTO inventory_items(kingdom_id,item_key,quantity) SELECT ?,?,1 WHERE " + guard + " ON CONFLICT(kingdom_id,item_key) DO UPDATE SET quantity=quantity+1").bind(queue.kingdom_id, queue.reward_item, queue.id, completionToken));
    }
    const eventType = queue.queue_type === "construction" ? "building_upgraded" : queue.queue_type === "training" ? "troops_trained" : "research_upgraded";
    const eventPayload = queue.queue_type === "construction" ? { building: queue.target_key, level: queue.to_level, queueId: queue.id } : queue.queue_type === "training" ? { unit: queue.target_key, quantity: queue.quantity, queueId: queue.id } : { research: queue.target_key, level: queue.to_level, queueId: queue.id };
    statements.push(env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE " + guard).bind(queue.kingdom_id, eventType, JSON.stringify(eventPayload), queue.id, completionToken));
    statements.push(env.DB.prepare("INSERT INTO action_logs(kingdom_id,player_id,action_type,details_json) SELECT ?,NULL,?,? WHERE " + guard).bind(queue.kingdom_id, queue.queue_type + "_completed", JSON.stringify(eventPayload), queue.id, completionToken));
    if (advanced4xEnabled(env)) statements.push(...progressionQueueStatements(env, { ...queue, completionToken }, guard));
    try {
      await env.DB.batch(statements);
      if (queue.queue_type === "construction") await recalculateKingdomStats(env, queue.kingdom_id);
      await recalculateKingdomPower(env, queue.kingdom_id);
    } catch (error) {
      console.error("kingdom_queue_completion_failed", queue.id, String(error?.message || error));
    }
  }
}
async function processDueMarches(env) {
  if (!env.DB) return;
  return resolveDueMarchKingdoms({
    db: env.DB,
    now: (/* @__PURE__ */ new Date()).toISOString(),
    resolveKingdom: (kingdomId, limit) => processMarches(env, kingdomId, limit),
    onFailure: (kingdomId, error) => console.error(
      "scheduled_march_resolution_failed",
      kingdomId,
      String(error?.message || error)
    )
  });
}
// maintenance-window.js (Clash of Izzy): janela diaria 04:00-04:30 de Brasilia (America/Sao_Paulo). Congela o inicio de novos eventos e novas guerras; o que ja esta em andamento termina normalmente.
function brasiliaMinutes(date) { const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(date); const get = (t) => Number(parts.find((p) => p.type === t).value); return get("hour") * 60 + get("minute"); }
function isMaintenanceWindow(date) { const now = brasiliaMinutes(date); return now >= 240 && now < 270; }
// teleport.js (Clash of Izzy): teletransporte do jogador. A skin acompanha porque kingdoms.equipped_skin_id nao muda com as coordenadas.
var TELEPORT_COOLDOWN_SECONDS = 86400;
var TELEPORT_ITEM_KEY = "teleport_scroll";
var TELEPORT_MAX_COORDINATE = 1000000;
async function handleTeleport(env, playerId, body) {
  const x = body?.x, z = body?.z;
  if (!Number.isSafeInteger(x) || !Number.isSafeInteger(z) || Math.abs(x) > TELEPORT_MAX_COORDINATE || Math.abs(z) > TELEPORT_MAX_COORDINATE) return json5({ error: "Destino inválido.", code: "destino-invalido" }, 400);
  const k = await env.DB.prepare("SELECT k.id,k.map_x,k.map_z,k.map_region,k.equipped_skin_id FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?").bind(playerId).first();
  if (!k) return json5({ error: "Reino não encontrado.", code: "reino-nao-encontrado" }, 404);
  const now = Math.floor(Date.now() / 1000);
  const last = await env.DB.prepare("SELECT last_teleport_at FROM kingdom_teleports WHERE kingdom_id=?").bind(k.id).first();
  if (last && now - Number(last.last_teleport_at) < TELEPORT_COOLDOWN_SECONDS) return json5({ error: "Teletransporte em cooldown.", code: "em-cooldown", retryAfterSeconds: TELEPORT_COOLDOWN_SECONDS - (now - Number(last.last_teleport_at)) }, 409);
  const blocked = await env.DB.prepare("SELECT 1 AS busy FROM world_territories WHERE map_region=? AND territory_kind IN ('castle','throne') AND ABS(x-?)<10 AND ABS(z-?)<10 LIMIT 1").bind(k.map_region, x, z).first();
  if (blocked) return json5({ error: "Destino ocupado.", code: "destino-ocupado" }, 409);
  let item = await env.DB.prepare("UPDATE inventory_items SET quantity=quantity-1 WHERE kingdom_id=? AND item_key=? AND quantity>=1 RETURNING quantity").bind(k.id, TELEPORT_ITEM_KEY).first();
  if (!item) item = await env.DB.prepare("UPDATE shop_inventory SET quantity=quantity-1 WHERE kingdom_id=? AND item_id=? AND quantity>=1 RETURNING quantity").bind(k.id, TELEPORT_ITEM_KEY).first();
  if (!item) return json5({ error: "Sem Pergaminho de Teletransporte. Compre no Mercado (200 diamantes) e tente de novo.", code: "sem-item-de-teletransporte" }, 409);
  try {
    await env.DB.batch([
      env.DB.prepare("UPDATE kingdoms SET map_x=?,map_z=? WHERE id=?").bind(x, z, k.id),
      env.DB.prepare("UPDATE world_territories SET x=?,z=? WHERE territory_key=? AND territory_kind='castle'").bind(x, z, "kingdom_castle_" + k.id),
      env.DB.prepare("INSERT INTO kingdom_teleports(kingdom_id,last_teleport_at,teleport_count) VALUES(?,?,1) ON CONFLICT(kingdom_id) DO UPDATE SET last_teleport_at=excluded.last_teleport_at,teleport_count=teleport_count+1").bind(k.id, now)
    ]);
  } catch (e) { return json5({ error: "Falha ao teleportar.", code: "teleport-falhou" }, 500); }
  return json5({ ok: true, x, z, map_region: k.map_region, skinId: k.equipped_skin_id, cooldownUntil: now + TELEPORT_COOLDOWN_SECONDS });
}
var worker_default = {
  async scheduled(controller, env) {
    const maintenanceFreeze = isMaintenanceWindow(new Date());
    if (maintenanceFreeze) console.log("maintenance_window_freeze", new Date().toISOString());
    try {
      await processDueKingdomQueues(env);
    } catch (error) {
      console.error("scheduled_kingdom_queue_resolution_failed", String(error?.message || error));
    }
    try {
      const scheduledAt = controller?.scheduledTime ? new Date(controller.scheduledTime) : /* @__PURE__ */ new Date();
      const rewardResult = await distributeValhallaDailyRunes(env, scheduledAt);
      if (rewardResult.granted > 0) console.log("valhalla_daily_runes_distributed", rewardResult);
    } catch (error) {
      console.error("scheduled_valhalla_runes_failed", String(error?.message || error));
    }
    try {
      await processDueMarches(env);
    } catch (error) {
      console.error("scheduled_marches_failed", String(error?.message || error));
    }
    try {
      await processDueRallies(env);
    } catch (error) {
      console.error("scheduled_rally_resolution_failed", String(error?.message || error));
    }
    if (expeditionAccountingEnabled(env)) {
      try {
        const progress = await reconcileDueResourceExpeditions(env.DB, { settleLoaded: loadedSettlementForEnvironment(env) });
        if (progress.arrivals || progress.completed || progress.recovered) await notifyWorldChanged(env);
        if (progress.errors || progress.deferred) console.warn("scheduled_expedition_deferred", progress.errors, progress.deferred);
      } catch (error) {
        console.error("scheduled_expedition_resolution_failed", String(error?.message || error));
      }
    }
    if (!maintenanceFreeze) {
      try {
        await processAngelDeathEventLifecycle(env);
      } catch (error) {
        console.error("angel_death_event_scheduler_failed", String(error?.message || error));
      }
    }
    try {
      await env.DB.prepare("DELETE FROM api_rate_limits WHERE rate_key IN (SELECT rate_key FROM api_rate_limits WHERE expires_at<=? ORDER BY expires_at LIMIT 100)").bind(Math.floor(Date.now() / 1e3)).run();
    } catch (error) {
      console.error("scheduled_rate_limit_cleanup_failed", String(error?.message || error));
    }
    try {
      await env.DB.prepare("UPDATE battle_reports SET replay_json='{}',battle_log='[]' WHERE id IN (SELECT id FROM battle_reports WHERE replay_expires_at>0 AND replay_expires_at<=? AND (replay_json<>'{}' OR battle_log<>'[]') ORDER BY replay_expires_at,id LIMIT 25)").bind(Math.floor(Date.now() / 1e3)).run();
    } catch (error) {
      console.error("scheduled_battle_replay_expiry_failed", String(error?.message || error));
    }
    if (env.ENVIRONMENT !== "beta" || env.BETA_EMAIL_DELIVERY_APPROVED === "true") {
      try {
        await processEmailQueue(env, 1);
      } catch (error) {
        console.error("scheduled_email_queue_failed", String(error?.message || error));
      }
    }
  },
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204 });
    const url = new URL(request.url);
    const betaGateResponse = await betaAccessGuard(request, env);
    if (betaGateResponse) return betaGateResponse;
    if (url.pathname === "/api/realtime/eldoria/ticket") {
      if (request.method !== "POST") return json5({ error: "M\xE9todo n\xE3o permitido." }, 405);
      if (!env.ELDORIA_ROOM) return json5({ error: "Sala realtime ainda n\xE3o implantada." }, 503);
      const playerId = await gameIdentity(request, env);
      if (!playerId) return json5({ error: "Sess\xE3o do jogador inv\xE1lida." }, 401);
      const limited2 = await rateLimitDecision(env, "eldoria-realtime-ticket", playerId, 20, 60);
      if (limited2) return limited2;
      const shard = request.headers.get("X-COI-Shard-Support") === "1" ? shardForPlayerId(playerId) : null;
      const roomId = env.ELDORIA_ROOM.idFromName(roomNameForShard(shard));
      const headers = new Headers();
      headers.set("X-COI-Player-Id", playerId);
      const response = await env.ELDORIA_ROOM.get(roomId).fetch(new Request("https://eldoria.internal/ticket", { method: "POST", headers }));
      if (shard === null || response.status !== 201) return response;
      const issued = await response.json();
      return json5({ ...issued, room: shard }, 201);
    }
    if (url.pathname === "/api/realtime/eldoria") {
      if (request.method !== "GET") return json5({ error: "M\xE9todo n\xE3o permitido." }, 405);
      if (!env.ELDORIA_ROOM) return json5({ error: "Sala realtime ainda n\xE3o implantada." }, 503);
      if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return json5({ error: "Conex\xE3o WebSocket necess\xE1ria." }, 426);
      const offeredProtocols = String(request.headers.get("Sec-WebSocket-Protocol") || "").split(",").map((value) => value.trim()).filter(Boolean);
      const ticketProtocol = offeredProtocols.find((value) => value.startsWith("coi-ticket."));
      if (!offeredProtocols.includes("coi-eldoria") || !ticketProtocol) return json5({ error: "Ticket realtime ausente ou inv\xE1lido." }, 401);
      const ticket = ticketProtocol.slice("coi-ticket.".length);
      if (!/^[a-f0-9-]{72}$/i.test(ticket)) return json5({ error: "Ticket realtime inv\xE1lido." }, 401);
      const headers = new Headers(request.headers);
      headers.set("X-COI-Realtime-Ticket", ticket);
      if (url.searchParams.getAll("room").length > 1) return json5({ error: "Sala realtime amb\xEDgua." }, 400);
      let shard;
      try {
        shard = parseRealtimeShard(url.searchParams.get("room"));
      } catch {
        return json5({ error: "Sala realtime inv\xE1lida." }, 400);
      }
      const roomId = env.ELDORIA_ROOM.idFromName(roomNameForShard(shard));
      return await env.ELDORIA_ROOM.get(roomId).fetch(new Request(request, { headers }));
    }
    if (url.pathname === "/api/email/verify" && request.method === "GET") return await verifyEmailToken(env, url.searchParams.get("token"));
    if (!url.pathname.startsWith("/api/")) {
      const asset = await env.ASSETS.fetch(request);
      if (env.ENVIRONMENT !== "beta") return asset;
      const headers = new Headers(asset.headers);
      headers.set("Cache-Control", "private, no-store");
      headers.set("Referrer-Policy", "no-referrer");
      headers.set("X-Content-Type-Options", "nosniff");
      headers.set("X-Frame-Options", "DENY");
      return new Response(asset.body, { status: asset.status, statusText: asset.statusText, headers });
    }
    if (url.pathname === "/api/admin/health") {
      if (request.method !== "GET") return json5({ error: "M\xE9todo n\xE3o permitido." }, 405);
      const auth2 = request.headers.get("Authorization") || "", token2 = auth2.startsWith("Bearer ") ? auth2.slice(7) : "";
      const payload2 = env.SESSION_SECRET ? await verify(token2, env.SESSION_SECRET) : false;
      if (!payload2 || payload2.scope !== "admin" || payload2.sub !== "admin") return json5({ error: "Sess\xE3o administrativa inv\xE1lida ou expirada." }, 401);
      return json5({ hasDB: Boolean(env.DB), hasADMIN_EMAIL: Boolean(env.ADMIN_EMAIL), hasADMIN_PASSWORD: Boolean(env.ADMIN_PASSWORD), hasSESSION_SECRET: Boolean(env.SESSION_SECRET), hasMP_ACCESS_TOKEN: Boolean(env.MP_ACCESS_TOKEN), hasMP_WEBHOOK_SECRET: Boolean(env.MP_WEBHOOK_SECRET), hasMercadoPagoAutomaticCheckout: env.COMMERCIAL_SALES_ENABLED === "true" && env.MP_PAYMENTS_ENABLED === "true" && Boolean(env.MP_ACCESS_TOKEN && env.MP_WEBHOOK_SECRET), hasEmailProvider: Boolean(env.RESEND_API_KEY && env.EMAIL_FROM && env.FRONTEND_URL), hasResendApiKey: Boolean(env.RESEND_API_KEY), hasEmailFrom: Boolean(env.EMAIL_FROM), hasFrontendUrl: Boolean(env.FRONTEND_URL) });
    }
    if (url.pathname === "/api/health" && request.method === "GET") {
      const checks = { database: false, session: Boolean(env.SESSION_SECRET), schema: false };
      const requireExpeditionSchema = expeditionAccountingEnabled(env);
      const requireOverflowSchema = expeditionOverflowAccessEnabled(env);
      const requireCivilizationSchema = civilizationEnabled(env);
      if (requireOverflowSchema) checks.overflowSchema = false;
      if (requireCivilizationSchema) checks.civilizationSchema = false;
      if (env.ENVIRONMENT === "beta" || requireExpeditionSchema) checks.expeditionSchema = false;
      const requiredTables = ["players", "player_accounts", "google_account_links", "google_auth_challenges", "mercadopago_orders", "kingdoms", "kingdom_buildings", "army_units", "heroes", "dragons", "kingdom_dragons", "kingdom_mailbox", "master_bonus_claims", "resource_ledger", "world_territories", "marches", "research", "battle_reports", "inventory_items", "kingdom_events", "alliances", "alliance_members", "alliance_invites", "alliance_chat", "alliance_wars", "kingdom_equipment", "api_rate_limits", "purchase_requests", "game_search_documents", "game_search_fts", "game_search_substring_fts", "player_nicknames", "game_player_search_fts", "game_player_substring_fts", "world_events", "world_event_participants", "world_event_attacks", "world_event_rewards", "realm_openings", "realm_thrones", "throne_assaults", "kingdom_queues", "email_templates", "player_email_contacts", "email_queue", "email_history", "analytics_events", "feedback", "beta_signups", "daily_reward_claims", "onboarding_bonus_claims", "support_orders", "referral_tracking", "game_config", "valhalla_troop_catalog", "valhalla_hero_catalog", "valhalla_catalog", "valhalla_troops", "valhalla_rune_ledger", "valhalla_purchases", "valhalla_buffs", "valhalla_daily_rewards", "valhalla_wild_hunt", "valhalla_wild_hunt_attacks", "valhalla_leaderboard", "valhalla_rewards_claimed", "resource_nodes", "rallies", "rally_reinforcements", "kingdom_tech", "tech_catalog", "pet_catalog", "kingdom_pets", "kingdom_pet_feed_requests"];
      requiredTables.push("equipment_fragments");
      if (specialCityEnabled(env)) requiredTables.push("city_special_buildings");
      if (env.ENVIRONMENT === "beta") requiredTables.push("beta_invites", "beta_access_sessions", "beta_redeem_attempts");
      if (monsterHuntAccountingEnabled(env)) requiredTables.push("world_monsters", "monster_hunt_progress", "monster_hunt_marches");
      else if (canonicalWorldEnabled(env)) requiredTables.push("world_monsters");
      if (requireExpeditionSchema) requiredTables.push("resource_expeditions");
      if (requireOverflowSchema) requiredTables.push("resource_expedition_overflow", "resource_expedition_overflow_claims");
      if (requireCivilizationSchema) requiredTables.push("kingdom_civilization", "civilization_progress");
      if (advanced4xEnabled(env)) requiredTables.push("intermediate_resources", "city_defenses", "kingdom_progression", "progression_xp_ledger");
      let missingTables = [...requiredTables];
      let missingTriggers = env.ENVIRONMENT === "beta" ? ["beta_claim_invite_for_session"] : [];
      if (env.DB) {
        try {
          await env.DB.prepare("SELECT 1 AS ready").first();
          checks.database = true;
          const rows2 = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
          const existing = new Set((rows2.results || []).map((row) => row.name));
          missingTables = requiredTables.filter((name) => !existing.has(name));
          if (env.ENVIRONMENT === "beta") {
            const triggerRows = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='trigger' AND name='beta_claim_invite_for_session'").all();
            const existingTriggers = new Set((triggerRows.results || []).map((row) => row.name));
            missingTriggers = missingTriggers.filter((name) => !existingTriggers.has(name));
          }
          if ((env.ENVIRONMENT === "beta" || requireExpeditionSchema) && existing.has("resource_expeditions")) {
            checks.expeditionSchema = await inspectExpeditionSchema(env.DB);
          }
          if (requireOverflowSchema) {
            checks.overflowSchema = await inspectExpeditionOverflowSchema(env.DB);
          }
          if (requireCivilizationSchema) {
            checks.civilizationSchema = await inspectCivilizationSchema(env.DB);
          }
          await env.DB.prepare("SELECT level,experience,bond FROM kingdom_dragons LIMIT 0").all();
          checks.schema = missingTables.length === 0 && missingTriggers.length === 0 && (!requireExpeditionSchema || checks.expeditionSchema === true) && (!requireOverflowSchema || checks.overflowSchema === true) && (!requireCivilizationSchema || checks.civilizationSchema === true);
        } catch (error) {
          console.error("health_check_failed", String(error?.message || error));
        }
      }
      const ready = checks.database && checks.session && checks.schema;
      return json5({ ok: ready, status: ready ? "ready" : "not_ready", checks, missingTables, ...env.ENVIRONMENT === "beta" ? { missingTriggers } : {}, androidApiContract: "eldoria-android-v1", releaseSha: typeof env.ELDORIA_RELEASE_SHA === "string" && /^[a-f0-9]{40}$/.test(env.ELDORIA_RELEASE_SHA) ? env.ELDORIA_RELEASE_SHA : null, commercialReadiness: { salesDisabled: env.COMMERCIAL_SALES_ENABLED === "false", mercadoPagoDisabled: env.MP_PAYMENTS_ENABLED === "false", nubankPixDisabled: env.NUBANK_PIX_ENABLED === "false" }, gameplayReadiness: { advanced4x: advanced4xEnabled(env), canonicalWorld: canonicalWorldEnabled(env), specialCity: specialCityEnabled(env), civilizations: ready && civilizationEnabled(env) && checks.civilizationSchema === true, expeditionAccounting: expeditionAccountingEnabled(env), expeditionDispatch: expeditionDispatchEnabled(env), expeditionOverflow: ready && expeditionOverflowAccessEnabled(env) && expeditionOverflowSettlementEnabled(env) && checks.overflowSchema === true, monsterHunts: ready && worldMonstersEnabled(env), worldInvalidation: worldInvalidationEnabled(env) && Boolean(env.ELDORIA_ROOM) } }, ready ? 200 : 503);
    }
    if (url.pathname === "/api/public/stats") {
      if (request.method !== "GET") return json5({ error: "M\xE9todo n\xE3o permitido." }, 405);
      if (!env.DB) return json5({ error: "Estat\xEDsticas temporariamente indispon\xEDveis." }, 503);
      const limited2 = await rateLimitDecision(env, "public-stats-ip", request.headers.get("CF-Connecting-IP") || "unknown", 60, 60);
      if (limited2) return limited2;
      try {
        const catalog = await env.DB.prepare(
          "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('players','battle_reports','alliances','purchase_requests','support_orders')"
        ).all();
        const tables = new Set((catalog.results || []).map((item) => String(item.name)));
        if (!["players", "battle_reports", "alliances"].every((name) => tables.has(name))) {
          return json5({ error: "Estat\xEDsticas temporariamente indispon\xEDveis." }, 503);
        }
        const statements = [
          env.DB.prepare("SELECT COUNT(*) AS total FROM players"),
          env.DB.prepare("SELECT COUNT(*) AS total FROM battle_reports WHERE created_at>=datetime('now','-1 day')"),
          env.DB.prepare("SELECT COUNT(*) AS total FROM alliances")
        ];
        const packageIndex = tables.has("purchase_requests") ? statements.push(
          env.DB.prepare("SELECT COALESCE(ROUND(SUM(price_brl*100)),0) AS total_cents FROM purchase_requests WHERE status='approved' AND product_kind='vip_package' AND product_name IN ('Apoio Escudeiro','Apoio Cavaleiro','Apoio Senhor Feudal')")
        ) - 1 : -1;
        const voluntaryIndex = tables.has("support_orders") ? statements.push(
          env.DB.prepare("SELECT COALESCE(SUM(amount_cents),0) AS total_cents FROM support_orders WHERE status='approved'")
        ) - 1 : -1;
        const results = await env.DB.batch(statements);
        const supportVerified = packageIndex >= 0 && voluntaryIndex >= 0;
        const packages = supportVerified ? Number(results[packageIndex]?.results?.[0]?.total_cents || 0) : null;
        const voluntary = supportVerified ? Number(results[voluntaryIndex]?.results?.[0]?.total_cents || 0) : null;
        const headers = { "Access-Control-Allow-Origin": "https://clash-of-izzy-portal.jorgepereiragha.workers.dev", "Vary": "Origin", "Cache-Control": "public, max-age=60" };
        return json5({
          totalPlayers: Number(results[0]?.results?.[0]?.total || 0),
          battles24h: Number(results[1]?.results?.[0]?.total || 0),
          totalAlliances: Number(results[2]?.results?.[0]?.total || 0),
          supportTotalCents: supportVerified ? packages + voluntary : null,
          supportPackagesTotalCents: packages,
          supportVoluntaryTotalCents: voluntary,
          supportVerified,
          verified: true
        }, 200, headers);
      } catch (error) {
        console.error("public_stats_failed", String(error?.message || error));
        return json5({ error: "Estat\xEDsticas temporariamente indispon\xEDveis." }, 503);
      }
    }
    if (!env.DB) return json5({ error: "Banco D1 n\xE3o vinculado ao Worker." }, 503);
    if (url.pathname.startsWith("/api/account/")) return await handlePlayerAccountRoute(request, env, { json: json5, readBody, gameIdentity, rateLimitDecision });
    if (env.COMMERCIAL_SALES_ENABLED !== "true") {
      if (url.pathname === "/api/store/payment-methods" && request.method === "GET")
        return json5({ mercadoPago: false, nubankPix: false });
      if (request.method === "POST" && ["/api/store/purchase-request", "/api/store/checkout", "/api/store/pix-instructions", "/api/support/checkout"].includes(url.pathname))
        return json5({ error: "Vendas temporariamente desativadas.", code: "COMMERCIAL_SALES_DISABLED" }, 503);
    }
    if (request.method === "POST" && ["/api/store/checkout", "/api/support/checkout"].includes(url.pathname) && env.MP_PAYMENTS_ENABLED !== "true")
      return json5({ error: "Mercado Pago ainda n\xE3o habilitado.", code: "MP_NOT_CONFIGURED" }, 503);
    const mpRouteResponse = await handleMercadoPagoRoute(request, env, { json: json5, readBody, gameIdentity, rateLimitDecision });
    if (mpRouteResponse) return mpRouteResponse;
    if (url.pathname === "/api/support/checkout") return await createSupportCheckout(request, env, { json: json5, readBody, gameIdentity, rateLimitDecision });
    if (url.pathname === "/api/config/valhalla" && request.method === "GET") return await handleValhallaConfig(request, env);
    if (url.pathname === "/api/beta/signup" && request.method === "POST") {
      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      const limited2 = await rateLimitDecision(env, "beta-signup-ip", ip, 5, 3600);
      if (limited2) return limited2;
      const body2 = await readBody(request, 4096);
      if (body2.__bodyError) return json5({ error: "Inscri\xE7\xE3o inv\xE1lida." }, body2.__bodyError === "payload_too_large" ? 413 : 400);
      const email = String(body2.email || "").trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/u.test(email) || email.length > 254) return json5({ error: "Informe um e-mail v\xE1lido." }, 400);
      if (body2.consent !== true) return json5({ error: "\xC9 necess\xE1rio consentir com o recebimento de convites e atualiza\xE7\xF5es do beta." }, 400);
      try {
        const inserted = await env.DB.prepare("INSERT INTO beta_signups(email,consent_at,consent_version) VALUES(?,CURRENT_TIMESTAMP,'beta-2026-11')").bind(email).run();
        if (!inserted.meta?.changes) return json5({ error: "Este e-mail j\xE1 est\xE1 inscrito." }, 409);
        return json5({ success: true, message: "Inscri\xE7\xE3o confirmada. Voc\xEA receber\xE1 atualiza\xE7\xF5es sobre o beta." }, 201);
      } catch (error) {
        if (String(error?.message || error).includes("UNIQUE")) return json5({ error: "Este e-mail j\xE1 est\xE1 inscrito." }, 409);
        console.error("beta_signup_failed", String(error?.message || error));
        return json5({ error: "N\xE3o foi poss\xEDvel concluir a inscri\xE7\xE3o." }, 500);
      }
    }
    if (url.pathname === "/api/throne/status" && request.method === "GET") {
      if (url.searchParams.getAll("realm").length !== 1) return json5({ error: "Selecione um \xFAnico mapa." }, 400);
      const realmId = Number(url.searchParams.get("realm"));
      if (!Number.isSafeInteger(realmId) || realmId < 1 || realmId > 3) return json5({ error: "Mapa inv\xE1lido." }, 400);
      const limited2 = await rateLimitDecision(env, "throne-status-ip", request.headers.get("CF-Connecting-IP") || "unknown", 40, 60);
      if (limited2) return limited2;
      const result = await getThroneStatus(env, realmId);
      return result ? json5(result.public) : json5({ error: "Trono bloqueado: mapa ainda n\xE3o aberto." }, 404);
    }
    if (url.pathname === "/api/realms/status" && request.method === "GET") {
      const limited2 = await rateLimitDecision(env, "realms-status-ip", request.headers.get("CF-Connecting-IP") || "unknown", 30, 60);
      if (limited2) return limited2;
      const [population, opened, counts] = await Promise.all([
        env.DB.prepare("SELECT COUNT(*) AS total FROM kingdoms").first(),
        env.DB.prepare("SELECT realm_id FROM realm_openings ORDER BY realm_id").all(),
        env.DB.prepare("SELECT map_region,COUNT(*) AS total FROM kingdoms GROUP BY map_region").all()
      ]);
      const perRealm = Object.fromEntries((counts.results || []).map((row) => [row.map_region, Number(row.total) || 0]));
      return json5(realmStatusView(Number(population?.total) || 0, (opened.results || []).map((row) => row.realm_id), perRealm));
    }
    if (url.pathname === "/api/store/catalog" && request.method === "GET") {
      try {
        const ip = request.headers.get("CF-Connecting-IP") || "unknown";
        const limited2 = await rateLimitDecision(env, "store-catalog-ip", ip, 60, 60);
        if (limited2) return limited2;
        const levelPackPlayerId = env.LEVEL_PACKS_PUBLIC_ENABLED === "true" ? null : request.headers.get("Authorization") ? await gameIdentity(request, env) : null;
        const levelPacksVisible = levelPacksEnabledForPlayer(env, levelPackPlayerId);
        const [skins, packages] = await Promise.all([
          env.DB.prepare("SELECT id,name,price_brl,attack_bonus_percent,defense_bonus_percent FROM skins WHERE id IN (SELECT id FROM skins ORDER BY id LIMIT ?) OR name IN (?,?) ORDER BY CASE WHEN name=? THEN 2 WHEN name=? THEN 1 ELSE 0 END,id").bind(INITIAL_PAID_SKIN_LIMIT, SKIN_666_NAME, "Hidra das Sete Coroas", SKIN_666_NAME, "Hidra das Sete Coroas").all(),
          env.DB.prepare("SELECT id,name,price_brl,gems FROM vip_packages ORDER BY price_brl,name").all()
        ]);
        return json5({ promotion: { ...PROMO_INFO, active: promoActive() }, skins: (skins.results || []).map(promoItem), packages: (packages.results || []).filter((item) => (item.name !== MASTER_PACK_NAME || env.MASTER_PACK_ENABLED === "true") && (!getLevelPackByName(item.name) || levelPacksVisible)).map((item) => {
          item = promoItem(item);
          const levelPack = getLevelPackByName(item.name);
          return levelPack ? { ...item, levelPack: publicLevelPack(levelPack, env) } : item.name === MASTER_PACK_NAME ? { ...item, bonus: MASTER_PACK_BONUSES, oneTime: true } : isDailyPackage(item.name) ? { ...item, dailyLimitHours: DAILY_PACKAGE_COOLDOWN_HOURS } : item;
        }), skin_edition: "initial", skin_limit: INITIAL_PAID_SKIN_LIMIT, whatsapp: "+5547996531437" });
      } catch (e) {
        return json5({ error: "Cat\xE1logo indispon\xEDvel no momento." }, 503);
      }
    }
    if (url.pathname === "/api/game/start" && request.method === "POST") {
      if (!env.SESSION_SECRET) return json5({ error: "SESSION_SECRET n\xE3o configurado no Worker." }, 503);
      try {
        const authorization = request.headers.get("Authorization") || "";
        const existingPlayerId = authorization ? await gameIdentity(request, env) : null;
        if (authorization && !existingPlayerId) return json5({ error: "Sess\xE3o inv\xE1lida ou expirada. Entre na sua conta para recuperar o reino.", code: "GAME_SESSION_INVALID" }, 401);
        if (existingPlayerId) {
          const existingKingdom = await env.DB.prepare("SELECT 1 FROM players p JOIN kingdoms k ON k.player_id=p.id WHERE p.player_id=?").bind(existingPlayerId).first();
          if (!existingKingdom) return json5({ error: "O reino vinculado \xE0 sess\xE3o n\xE3o foi encontrado. Entre em contato com o suporte.", code: "GAME_REALM_MISSING" }, 404);
          if (existingKingdom) {
            const resumedLimit = await rateLimitDecision(env, "game-resume-player", existingPlayerId, 120, 3600);
            if (resumedLimit) return resumedLimit;
            const sessionVersion = await sessionVersionForPlayer(env, existingPlayerId);
            const payload2 = { sub: existingPlayerId, scope: "game", exp: Math.floor(Date.now() / 1e3) + 60 * 60 * 24 * 365 };
            if (sessionVersion !== void 0) payload2.av = Number(sessionVersion);
            const token3 = await sign(payload2, env.SESSION_SECRET);
            return json5({ token: token3, state: await gameState(env, existingPlayerId), referral_recorded: false, resumed: true }, 200);
          }
        }
        const ip = request.headers.get("CF-Connecting-IP") || "unknown";
        const limited2 = await rateLimitDecision(env, "game-start-ip", ip, 20, 3600);
        if (limited2) return limited2;
        const startBody = await readBody(request, 4096);
        if (startBody.__bodyError) return json5({ error: "Solicita\xE7\xE3o de cria\xE7\xE3o de reino inv\xE1lida." }, startBody.__bodyError === "payload_too_large" ? 413 : 400);
        const requestedCivilization = String(startBody.civilization || "").trim();
        if (requestedCivilization && !isValidCivilization(requestedCivilization)) return json5({ error: "Civiliza\xE7\xE3o inv\xE1lida. Escolha egipcios, sumerios ou anunnakis." }, 400);
        const playerId = "izzy_" + crypto.randomUUID().replace(/-/g, "");
        const kingdomId = await ensureKingdom(env, playerId);
        if (requestedCivilization && civilizationEnabled(env)) {
          try {
            await chooseCivilization(env, kingdomId, requestedCivilization);
          } catch (error) {
            console.error("civilization_start_failed", String(error?.message || error));
          }
        }
        let referralRecorded = false;
        const referrerCode = String(startBody.referrer_code || "").trim();
        if (/^izzy_[a-f0-9]{32}$/.test(referrerCode) && referrerCode !== playerId) {
          try {
            const tracked = await env.DB.prepare(
              "INSERT OR IGNORE INTO referral_tracking(referrer_player_id,referred_player_id) SELECT referrer.id,referred.id FROM players referrer JOIN players referred ON referred.player_id=? WHERE referrer.player_id=? AND referrer.id<>referred.id"
            ).bind(playerId, referrerCode).run();
            referralRecorded = Number(tracked.meta?.changes || 0) > 0;
          } catch (error) {
            console.error("referral_tracking_failed", String(error?.message || error));
          }
        }
        const token2 = await sign({ sub: playerId, scope: "game", exp: Math.floor(Date.now() / 1e3) + 60 * 60 * 24 * 365 }, env.SESSION_SECRET);
        return json5({ token: token2, state: await gameState(env, playerId), referral_recorded: referralRecorded }, 201);
      } catch (e) {
        console.error("game_start_failed", String(e?.message || e));
        return json5({ error: "N\xE3o foi poss\xEDvel fundar o reino. Verifique a configura\xE7\xE3o e as migra\xE7\xF5es do banco." }, 503);
      }
    }
    if (url.pathname === "/api/store/payment-methods" && request.method === "GET") return json5({ mercadoPago: env.MP_PAYMENTS_ENABLED === "true" && Boolean(env.MP_ACCESS_TOKEN && env.MP_WEBHOOK_SECRET), nubankPix: nubankPixReady(env) });
    if (url.pathname === "/api/store/pix-instructions" && request.method === "POST") {
      if (!env.SESSION_SECRET) return json5({ error: "Sess\xE3o indispon\xEDvel." }, 503);
      const playerId = await gameIdentity(request, env);
      if (!playerId) return json5({ error: "Sess\xE3o do jogador inv\xE1lida." }, 401);
      if (!nubankPixReady(env)) return json5({ error: "Nubank Pix ainda n\xE3o est\xE1 configurado.", code: "NUBANK_PIX_NOT_CONFIGURED" }, 503);
      const limited2 = await rateLimitDecision(env, "pix-instructions-player", playerId, 12, 600);
      if (limited2) return limited2;
      const body2 = await readBody(request, 1024);
      const requestId = Number(body2.requestId);
      if (body2.__bodyError || !Number.isSafeInteger(requestId) || requestId < 1) return json5({ error: "Pedido inv\xE1lido." }, 400);
      const pending = await env.DB.prepare(
        "SELECT id,product_name,price_brl,currency FROM purchase_requests WHERE id=? AND player_id=(SELECT id FROM players WHERE player_id=?) AND payment_method='pix' AND status='pending'"
      ).bind(requestId, playerId).first();
      if (!pending) return json5({ error: "Pedido Pix pendente n\xE3o encontrado para este jogador." }, 404);
      return json5({ requestId: pending.id, product: pending.product_name, amountBRL: Number(pending.price_brl), currency: "BRL", bank: "Nubank", pixKey: nubankPixKey(env), message: "Confira o nome do recebedor apresentado por seu banco antes de confirmar. O pedido s\xF3 ser\xE1 entregue ap\xF3s concilia\xE7\xE3o manual." });
    }
    if (url.pathname === "/api/store/purchase-request" && request.method === "POST") {
      if (!env.SESSION_SECRET) return json5({ error: "Sess\xE3o indispon\xEDvel." }, 503);
      const playerId = await gameIdentity(request, env);
      if (!playerId) return json5({ error: "Sess\xE3o do jogador inv\xE1lida." }, 401);
      const limited2 = await rateLimitDecision(env, "purchase-request-player", playerId, 5, 3600);
      if (limited2) return limited2;
      const body2 = await readBody(request, 8192);
      if (body2.__bodyError) return json5({ error: "Solicita\xE7\xE3o inv\xE1lida." }, 400);
      const kind = String(body2.kind || ""), itemId = Number(body2.itemId), requestKey = String(body2.requestKey || "");
      if (!Number.isSafeInteger(itemId) || itemId < 1 || !requestKey || !/^[a-zA-Z0-9_-]{12,64}$/.test(requestKey) || !["vip_package", "skin"].includes(kind)) return json5({ error: "Pacote ou solicita\xE7\xE3o inv\xE1lida." }, 400);
      const requestedPaymentMethod = String(body2.paymentMethod || "mercadopago_link");
      if (!["mercadopago_link", "manual_whatsapp", "pix"].includes(requestedPaymentMethod)) return json5({ error: "M\xE9todo de pagamento inv\xE1lido." }, 400);
      if (requestedPaymentMethod === "pix" && !nubankPixReady(env)) return json5({ error: "O Pix Nubank ainda n\xE3o est\xE1 habilitado para pedidos.", code: "NUBANK_PIX_NOT_CONFIGURED" }, 503);
      if (requestedPaymentMethod === "mercadopago_link" && (env.MP_PAYMENTS_ENABLED !== "true" || !env.MP_ACCESS_TOKEN || !env.MP_WEBHOOK_SECRET)) return json5({ error: "O checkout Mercado Pago ainda n\xE3o est\xE1 habilitado para pedidos.", code: "MP_NOT_CONFIGURED" }, 503);
      const paymentMethod = requestedPaymentMethod === "mercadopago_link" ? "mercadopago_link" : requestedPaymentMethod === "pix" ? "pix" : "manual";
      const paymentReference = null;
      const player = await env.DB.prepare("SELECT id,name,player_id FROM players WHERE player_id=?").bind(playerId).first();
      if (!player) return json5({ error: "Jogador n\xE3o encontrado." }, 404);
      const kingdom = await env.DB.prepare("SELECT id,kingdom_name FROM kingdoms WHERE player_id=?").bind(player.id).first();
      if (!kingdom) return json5({ error: "Reino n\xE3o encontrado." }, 404);
      const item = kind === "vip_package" ? await env.DB.prepare("SELECT id,name,price_brl,gems FROM vip_packages WHERE id=?").bind(itemId).first() : await env.DB.prepare("SELECT id,name,price_brl FROM skins WHERE id=? AND (id IN (SELECT id FROM skins ORDER BY id LIMIT ?) OR name IN (?,?))").bind(itemId, INITIAL_PAID_SKIN_LIMIT, SKIN_666_NAME, "Hidra das Sete Coroas").first();
      if (!item) return json5({ error: kind === "skin" ? "Esta skin est\xE1 bloqueada para uma atualiza\xE7\xE3o futura." : "Produto n\xE3o encontrado no cat\xE1logo." }, 404);
      item.price_brl = promoPriceForItem(item);
      const levelPack = kind === "vip_package" ? getLevelPackByName(item.name) : null;
      if (levelPack) {
        if (!levelPacksEnabledForPlayer(env, playerId)) return json5({ error: "Pacotes de progress\xE3o n\xE3o liberados para esta conta.", code: "LEVEL_PACKS_DISABLED" }, 503);
        if (!levelPackPriceApproved(env, levelPack)) return json5({ error: "Pre\xE7o deste pacote ainda n\xE3o aprovado para comercializa\xE7\xE3o.", code: "LEVEL_PACK_PRICE_PENDING" }, 409);
        if (paymentMethod !== "mercadopago_link") return json5({ error: "Pacotes por n\xEDvel exigem checkout vinculado e confirmado no Mercado Pago." }, 400);
        if (Math.round(Number(item.price_brl) * 100) !== levelPack.priceCents || Number(item.gems) !== levelPack.gems)
          return json5({ error: "O pre\xE7o ou a recompensa n\xE3o coincide com o cat\xE1logo oficial.", code: "LEVEL_PACK_CATALOG_MISMATCH" }, 409);
        const progression = await getKingdomProgression(env, kingdom.id);
        if (progression.level < levelPack.level)
          return json5({ error: "Este pacote exige progress\xE3o n\xEDvel " + levelPack.level + ". N\xEDvel atual: " + progression.level + ".", code: "LEVEL_REQUIRED" }, 403);
        const claimed = await env.DB.prepare("SELECT 1 FROM level_pack_claims WHERE kingdom_id=? AND pack_level=?").bind(kingdom.id, levelPack.level).first();
        if (claimed) return json5({ error: "Pacote j\xE1 recebido neste reino. A compra \xE9 \xFAnica por faixa de progress\xE3o.", code: "LEVEL_PACK_ALREADY_OWNED" }, 409);
      }
      if (kind === "vip_package" && item.name === MASTER_PACK_NAME) {
        if (env.MASTER_PACK_ENABLED !== "true") return json5({ error: "Pacote Master ainda n\xE3o liberado para comercializa\xE7\xE3o." }, 503);
        const acquired = await env.DB.prepare("SELECT 1 FROM purchase_requests WHERE player_id=? AND product_kind='vip_package' AND product_name=? AND status='approved'").bind(player.id, MASTER_PACK_NAME).first();
        if (acquired) return json5({ error: "Pacote Master j\xE1 adquirido. Este b\xF4nus \xE9 \xFAnico por reino." }, 409);
      }
      if (kind === "skin") {
        const owned = await env.DB.prepare("SELECT 1 FROM player_skins WHERE player_id=? AND skin_id=?").bind(player.id, item.id).first();
        if (owned) return json5({ error: "Voc\xEA j\xE1 possui esta skin." }, 409);
      }
      const keyed = await env.DB.prepare("SELECT id,status,product_kind,product_id,product_name,price_brl,payment_method,mp_order_id,mp_checkout_url FROM purchase_requests WHERE player_id=? AND request_key=?").bind(player.id, requestKey).first();
      if (keyed) {
        if (keyed.payment_method !== paymentMethod) return json5({ error: "A chave de idempot\xEAncia j\xE1 pertence a outro meio de pagamento." }, 409);
        if (keyed.product_kind !== kind || Number(keyed.product_id) !== itemId)
          return json5({ error: "A chave de idempot\xEAncia j\xE1 pertence a outro produto.", code: "PURCHASE_KEY_PRODUCT_MISMATCH" }, 409);
        return json5({ success: true, request: keyed, reused: true }, 200);
      }
      const pending = await env.DB.prepare("SELECT id,status,product_name,price_brl,payment_method,mp_order_id,mp_checkout_url FROM purchase_requests WHERE player_id=? AND product_kind=? AND product_id=? AND status='pending'").bind(player.id, kind, item.id).first();
      if (pending && pending.payment_method !== paymentMethod) return json5({ error: "J\xE1 existe um pedido deste produto aberto por outro meio de pagamento. Conclua ou resolva o pedido anterior antes de criar outro." }, 409);
      if (pending) return json5({ success: true, request: pending, reused: true, message: "Voc\xEA j\xE1 possui um pedido aguardando pagamento." }, 200);
      const dailyPurchase = kind === "vip_package" && isDailyPackage(item.name);
      try {
        const statement = dailyPurchase ? env.DB.prepare(
          "INSERT INTO purchase_requests(player_id,kingdom_id,product_kind,product_id,product_name,price_brl,currency,gems_amount,payment_method,payment_reference,request_key) SELECT ?,?,?,?,?,?,'BRL',?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM purchase_requests WHERE player_id=? AND product_kind='vip_package' AND product_id=? AND status='approved' AND COALESCE(reviewed_at,created_at)>=datetime('now','-24 hours'))"
        ).bind(player.id, kingdom.id, kind, item.id, item.name, item.price_brl, Number(item.gems || 0), paymentMethod, paymentReference, requestKey, player.id, item.id) : env.DB.prepare("INSERT INTO purchase_requests(player_id,kingdom_id,product_kind,product_id,product_name,price_brl,currency,gems_amount,payment_method,payment_reference,request_key) VALUES(?,?,?,?,?,?,'BRL',?,?,?,?)").bind(player.id, kingdom.id, kind, item.id, item.name, item.price_brl, kind === "vip_package" ? Number(item.gems || 0) : 0, paymentMethod, paymentReference, requestKey);
        const inserted = await statement.run();
        if (dailyPurchase && !inserted.meta?.changes) return json5({ error: "Este pacote j\xE1 foi adquirido nas \xFAltimas 24 horas. Cada categoria pode ser comprada novamente ap\xF3s 24 horas do \xFAltimo pagamento confirmado.", code: "DAILY_PACKAGE_LIMIT" }, 409);
      } catch (error) {
        const existing = await env.DB.prepare("SELECT id,status,product_kind,product_id,product_name,price_brl,payment_method FROM purchase_requests WHERE player_id=? AND request_key=?").bind(player.id, requestKey).first();
        if (existing) {
          if (existing.payment_method !== paymentMethod) return json5({ error: "A chave de idempot\xEAncia j\xE1 pertence a outro meio de pagamento." }, 409);
          if (existing.product_kind !== kind || Number(existing.product_id) !== itemId)
            return json5({ error: "A chave de idempot\xEAncia j\xE1 pertence a outro produto.", code: "PURCHASE_KEY_PRODUCT_MISMATCH" }, 409);
          return json5({ success: true, request: existing, reused: true }, 200);
        }
        const duplicate = await env.DB.prepare("SELECT id,status,product_name,price_brl,payment_method FROM purchase_requests WHERE player_id=? AND product_kind=? AND product_id=? AND status='pending'").bind(player.id, kind, item.id).first();
        if (duplicate) {
          if (duplicate.payment_method !== paymentMethod) return json5({ error: "J\xE1 existe um pedido deste produto em outro meio de pagamento." }, 409);
          return json5({ success: true, request: duplicate, reused: true, message: "Voc\xEA j\xE1 possui um pedido aguardando pagamento." }, 200);
        }
        throw error;
      }
      const created = await env.DB.prepare("SELECT id,status,product_name,price_brl,currency,payment_method,payment_reference,created_at FROM purchase_requests WHERE player_id=? AND request_key=?").bind(player.id, requestKey).first();
      return json5({ success: true, request: created, message: paymentMethod === "mercadopago_link" ? "Pedido registrado. Finalize o pagamento no checkout seguro." : paymentMethod === "pix" ? "Pedido Pix Nubank registrado e ainda n\xE3o pago. Solicite cobran\xE7a no suporte e aguarde a concilia\xE7\xE3o banc\xE1ria." : "Pedido registrado para confer\xEAncia manual." }, 201);
    }
    const isGamePath = url.pathname.startsWith("/api/game/");
    if (isGamePath) {
      const playerId = await gameIdentity(request, env);
      if (!playerId) return json5({ error: "Sess\xE3o do jogador inv\xE1lida." }, 401);
      try {
        if (url.pathname === "/api/game/civilizations" && request.method === "GET") {
          const limited2 = await rateLimitDecision(env, "civilizations-catalog-player", playerId, 60, 60);
          if (limited2) return limited2;
          if (!civilizationEnabled(env)) return json5({ error: "Civiliza\xE7\xF5es indispon\xEDveis." }, 503);
          return json5(civilizationCatalogView());
        }
        if (url.pathname === "/api/game/civilization" && request.method === "GET") {
          const limited2 = await rateLimitDecision(env, "civilization-state-player", playerId, 60, 60);
          if (limited2) return limited2;
          if (!civilizationEnabled(env)) return json5({ error: "Civiliza\xE7\xF5es indispon\xEDveis." }, 503);
          const kingdom = await env.DB.prepare("SELECT k.id FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?").bind(playerId).first();
          if (!kingdom) return json5({ error: "Reino n\xE3o encontrado." }, 404);
          return json5(await civilizationStateView(env, kingdom.id));
        }
        if (url.pathname === "/api/game/civilization/choose" && request.method === "POST") {
          const limited2 = await rateLimitDecision(env, "civilization-choose-player", playerId, 10, 60);
          if (limited2) return limited2;
          if (!civilizationEnabled(env)) return json5({ error: "Civiliza\xE7\xF5es indispon\xEDveis." }, 503);
          const body2 = await readBody(request);
          if (body2.__bodyError) return json5({ error: "JSON inv\xE1lido." }, 400);
          const kingdom = await env.DB.prepare("SELECT k.id FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?").bind(playerId).first();
          if (!kingdom) return json5({ error: "Reino n\xE3o encontrado." }, 404);
          try {
            const chosen = await chooseCivilization(env, kingdom.id, String(body2.civilization || "").trim());
            return json5({ ok: true, civilization: chosen }, 201);
          } catch (error) {
            if (error instanceof CivilizationError) return json5({ error: error.message, code: error.code }, error.status);
            console.error("civilization_choose_failed", String(error?.message || error));
            return json5({ error: "N\xE3o foi poss\xEDvel escolher a civiliza\xE7\xE3o. Tente novamente." }, 500);
          }
        }
        if (url.pathname === "/api/game/daily-reward") {
          const limited2 = await rateLimitDecision(env, "daily-reward-player", playerId, request.method === "POST" ? 10 : 40, 3600);
          if (limited2) return limited2;
          return await handleDailyReward(request, env, playerId, json5);
        }
        if (url.pathname === "/api/game/onboarding") {
          const limited2 = await rateLimitDecision(env, "onboarding-player", playerId, request.method === "POST" ? 10 : 40, 3600);
          if (limited2) return limited2;
          return await handleOnboarding(request, env, playerId, json5);
        }
        if (url.pathname === "/api/game/referral/link" && request.method === "GET") {
          const limited2 = await rateLimitDecision(env, "referral-link-player", playerId, 15, 60);
          if (limited2) return limited2;
          const player = await env.DB.prepare("SELECT id FROM players WHERE player_id=?").bind(playerId).first();
          if (!player) return json5({ error: "Jogador n\xE3o encontrado." }, 404);
          const count = await env.DB.prepare("SELECT COUNT(*) AS total FROM referral_tracking WHERE referrer_player_id=?").bind(player.id).first();
          const invite = new URL("/kingdom.html", url.origin);
          invite.searchParams.set("ref", playerId);
          return json5({ referral_code: playerId, referral_url: invite.href, referral_count: Number(count?.total || 0) });
        }
        if (url.pathname === "/api/game/pets" || url.pathname.startsWith("/api/game/pets/")) {
          const petPath = url.pathname === "/api/game/pets" ? "catalog" : url.pathname.slice("/api/game/pets/".length);
          const isRead = request.method === "GET" && petPath === "catalog";
          const isWrite = request.method === "POST" && ["unlock", "feed", "activate"].includes(petPath);
          if (!isRead && !isWrite) return json5({ error: "Rota ou m\xE9todo de mascotes inv\xE1lido." }, request.method === "GET" || request.method === "POST" ? 404 : 405);
          const limited2 = await rateLimitDecision(env, isWrite ? "pet-write-player" : "pet-read-player", playerId, isWrite ? 20 : 60, 60);
          if (limited2) return limited2;
          let petBody = {};
          if (isWrite) {
            petBody = await readBody(request, 4096);
            if (petBody.__bodyError) return json5({ error: "Solicita\xE7\xE3o de mascote inv\xE1lida." }, petBody.__bodyError === "payload_too_large" ? 413 : 400);
          }
          return await handlePetsRoute(request, env, playerId, petPath, petBody);
        }
        if (url.pathname === "/api/game/battle/replay") {
          if (request.method !== "GET") return json5({ error: "M\xE9todo n\xE3o permitido." }, 405);
          const limited2 = await rateLimitDecision(env, "battle-replay-player", playerId, 30, 60);
          if (limited2) return limited2;
          return await getBattleReplay(env, playerId, url.searchParams.get("battle_id"));
        }
        if (url.pathname.startsWith("/api/game/valhalla-shop/")) {
          const method = request.method;
          if (!["GET", "POST"].includes(method)) return json5({ error: "M\xE9todo n\xE3o permitido." }, 405);
          if (method === "POST" && url.pathname !== "/api/game/valhalla-shop/buy") return json5({ error: "Rota da loja inv\xE1lida." }, 404);
          if (method === "GET" && !["/api/game/valhalla-shop/catalog", "/api/game/valhalla-shop/history"].includes(url.pathname)) return json5({ error: "Rota da loja inv\xE1lida." }, 404);
          const limited2 = await rateLimitDecision(
            env,
            method === "POST" ? "valhalla-shop-buy-player" : "valhalla-shop-read-player",
            playerId,
            method === "POST" ? 12 : 60,
            60
          );
          if (limited2) return limited2;
          let body2 = {};
          if (method === "POST") {
            body2 = await readBody(request, 4096);
            if (body2.__bodyError) return json5({ error: "Solicita\xE7\xE3o de compra inv\xE1lida." }, body2.__bodyError === "payload_too_large" ? 413 : 400);
          }
          return await handleValhallaShop(request, env, playerId, body2);
        }
        if (url.pathname === "/api/game/email/verification" && request.method === "POST") {
          const limited2 = await rateLimitDecision(env, "email-verification-player", playerId, 3, 3600);
          if (limited2) return limited2;
          const networkLimit = await rateLimitDecision(env, "email-verification-network", request.headers.get("CF-Connecting-IP") || "unknown", 10, 3600);
          if (networkLimit) return networkLimit;
          const body2 = await readBody(request, 4096);
          if (body2.__bodyError) return json5({ error: "Solicita\xE7\xE3o de confirma\xE7\xE3o inv\xE1lida." }, 400);
          return await requestEmailVerification(env, playerId, body2.email);
        }
        if (url.pathname === "/api/game/email/preferences" && request.method === "GET") return await getEmailPreferences(env, playerId);
        if (url.pathname === "/api/game/email/preferences" && request.method === "PUT") {
          const body2 = await readBody(request, 4096);
          if (body2.__bodyError) return json5({ error: "Prefer\xEAncias inv\xE1lidas." }, 400);
          return await updateEmailPreferences(env, playerId, body2);
        }
        if (url.pathname === "/api/game/email/history" && request.method === "GET") return await getEmailHistory(env, playerId);
        if (url.pathname === "/api/game/analytics" && request.method === "POST") {
          const limited2 = await rateLimitDecision(env, "game-analytics-player", playerId, 120, 60);
          if (limited2) return limited2;
          const body2 = await readBody(request, 8192);
          if (body2.__bodyError) return json5({ error: "Evento de analytics inv\xE1lido." }, body2.__bodyError === "payload_too_large" ? 413 : 400);
          const event = String(body2.event || "").trim().toLowerCase();
          if (!/^[a-z][a-z0-9_.:-]{1,79}$/.test(event)) return json5({ error: "Nome de evento inv\xE1lido." }, 400);
          let sessionId = null;
          if (body2.sessionId !== void 0 && body2.sessionId !== null && body2.sessionId !== "") {
            sessionId = String(body2.sessionId);
            if (!/^[a-zA-Z0-9_-]{1,80}$/.test(sessionId)) return json5({ error: "ID de sess\xE3o inv\xE1lido." }, 400);
          }
          let dataJson = null;
          if (body2.data !== void 0 && body2.data !== null) {
            if (typeof body2.data !== "object" || Array.isArray(body2.data)) return json5({ error: "Dados de analytics devem ser um objeto." }, 400);
            const safeData = {};
            for (const [key, value] of Object.entries(body2.data).slice(0, 20)) {
              if (!["screen", "source", "action", "result", "castle_level", "rating", "duration_ms", "count", "mode", "platform", "phase"].includes(key)) continue;
              if (typeof value === "string") safeData[key] = value.slice(0, 120);
              else if (typeof value === "number" && Number.isFinite(value)) safeData[key] = value;
              else if (typeof value === "boolean") safeData[key] = value;
            }
            dataJson = JSON.stringify(safeData);
            if (dataJson.length > 4096) return json5({ error: "Dados de analytics excedem o limite permitido." }, 413);
          }
          const player = await env.DB.prepare("SELECT id FROM players WHERE player_id=?").bind(playerId).first();
          if (!player) return json5({ error: "Jogador n\xE3o encontrado." }, 404);
          await env.DB.prepare("INSERT INTO analytics_events(player_id,event,session_id,data_json) VALUES(?,?,?,?)").bind(player.id, event, sessionId, dataJson).run();
          return json5({ success: true }, 201);
        }
        if (url.pathname === "/api/game/feedback" && request.method === "POST") {
          const limited2 = await rateLimitDecision(env, "game-feedback-player", playerId, 3, 3600);
          if (limited2) return limited2;
          const body2 = await readBody(request, 4096);
          if (body2.__bodyError) return json5({ error: "Feedback inv\xE1lido." }, body2.__bodyError === "payload_too_large" ? 413 : 400);
          const rating = Number(body2.rating);
          if (!Number.isSafeInteger(rating) || rating < 1 || rating > 5) return json5({ error: "A avalia\xE7\xE3o deve ser de 1 a 5." }, 400);
          if (body2.text !== void 0 && typeof body2.text !== "string") return json5({ error: "O coment\xE1rio deve ser texto." }, 400);
          const feedbackText = String(body2.text || "").trim();
          if (feedbackText.length > 2e3) return json5({ error: "O coment\xE1rio excede 2.000 caracteres." }, 400);
          const player = await env.DB.prepare("SELECT id FROM players WHERE player_id=?").bind(playerId).first();
          if (!player) return json5({ error: "Jogador n\xE3o encontrado." }, 404);
          await env.DB.prepare("INSERT INTO feedback(player_id,rating,text) VALUES(?,?,?)").bind(player.id, rating, feedbackText || null).run();
          return json5({ success: true, message: "Feedback recebido. Obrigado por ajudar a melhorar o Clash of Izzy." }, 201);
        }
        if (url.pathname === "/api/game/state" && request.method === "GET") {
          const limited2 = await rateLimitDecision(env, "game-state-player", playerId, 120, 60);
          if (limited2) return limited2;
        }
        if (url.pathname === "/api/game/event" && request.method === "GET") {
          const limited2 = await rateLimitDecision(env, "angel-death-state-player", playerId, 30, 60);
          if (limited2) return limited2;
          const eventState = await angelDeathEventState(env, playerId);
          const dailyCalendar = dailyEventCalendar();
          return json5(dailyCalendar ? { ...eventState, dailyCalendar } : eventState);
        }
        if (url.pathname === "/api/game/teleport" && request.method === "POST") {
  const tpPlayer = await gameIdentity(request, env);
  if (!tpPlayer) return json5({ error: "Sessão do jogador inválida." }, 401);
  const limited2 = await rateLimitDecision(env, "teleport-player", tpPlayer, 6, 60);
  if (limited2) return limited2;
  const body2 = await readBody(request, 8192);
  if (body2.__bodyError) return json5({ error: "Solicitação inválida." }, body2.__bodyError === "payload_too_large" ? 413 : 400);
  return await handleTeleport(env, tpPlayer, body2);
}
if (url.pathname === "/api/game/event/attack" && request.method === "POST") {
          const limited2 = await rateLimitDecision(env, "angel-death-attack-player", playerId, 6, 60);
          if (limited2) return limited2;
          const networkLimit = await rateLimitDecision(env, "angel-death-attack-network", request.headers.get("CF-Connecting-IP") || "unknown", 60, 60);
          if (networkLimit) return networkLimit;
          const body2 = await readBody(request, 8192);
          if (body2.__bodyError) return json5({ error: "Solicita\xE7\xE3o de ataque inv\xE1lida." }, body2.__bodyError === "payload_too_large" ? 413 : 400);
          return await angelDeathEventAttack(env, playerId, body2);
        }
        if (url.pathname === "/api/game/nickname/availability") {
          if (request.method !== "POST") return json5({ errorCode: "ELDORIA_METHOD_NOT_ALLOWED" }, 405);
          const limited2 = await rateLimitDecision(env, "nickname-availability-player", playerId, 15, 60);
          if (limited2) return limited2;
          const networkLimit = await rateLimitDecision(env, "nickname-availability-network", request.headers.get("CF-Connecting-IP") || "unknown", 90, 60);
          if (networkLimit) return networkLimit;
          const body2 = await readBody(request, 1024);
          if (body2.__bodyError) return json5({ errorCode: "ELDORIA_INVALID_REQUEST" }, body2.__bodyError === "payload_too_large" ? 413 : 400);
          const result = await checkNicknameAvailability(env.DB, playerId, body2.nickName);
          return json5({ cmd: "user.check.nickName", params: result.body }, result.status);
        }
        if (url.pathname === "/api/game/players/search" && request.method === "GET") {
          const limited2 = await rateLimitDecision(env, "player-search-player", playerId, 20, 60);
          if (limited2) return limited2;
          const networkLimit = await rateLimitDecision(env, "player-search-network", request.headers.get("CF-Connecting-IP") || "unknown", 120, 60);
          if (networkLimit) return networkLimit;
          const rawQuery = String(url.searchParams.get("q") || "").normalize("NFKC").trim();
          if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(rawQuery)) return json5({ error: "Digite ao menos 3 caracteres v\xE1lidos para pesquisar jogadores.", players: [] }, 400);
          const queryKey = rawQuery.toLocaleLowerCase("en-US");
          const escaped = queryKey.replace(/[!%_]/g, (ch) => "!" + ch);
          const limit = Math.min(10, Math.max(1, Math.floor(Number(url.searchParams.get("limit")) || 8)));
          const rows2 = await env.DB.prepare(
            "SELECT n.nickname,k.kingdom_name,k.castle_level,k.power,COALESCE((SELECT a.tag FROM alliance_members am JOIN alliances a ON a.id=am.alliance_id WHERE am.kingdom_id=k.id),'') AS alliance_tag FROM player_nicknames n JOIN kingdoms k ON k.player_id=n.player_id WHERE n.player_id<>(SELECT id FROM players WHERE player_id=?) AND n.nickname_key LIKE ? ESCAPE '!' ORDER BY CASE WHEN n.nickname_key=? THEN 0 ELSE 1 END,k.power DESC,n.nickname_key LIMIT ?"
          ).bind(playerId, escaped + "%", queryKey, limit).all();
          const players = (rows2.results || []).map((row) => ({ nickname: row.nickname, kingdom_name: row.kingdom_name, castle_level: Number(row.castle_level || 1), power: Number(row.power || 0) }));
          return json5({ query: rawQuery, players, count: players.length });
        }
        if (url.pathname === "/api/game/search" && request.method === "GET") {
          const limited2 = await rateLimitDecision(env, "game-search-player", playerId, 30, 60);
          if (limited2) return limited2;
          const networkLimit = await rateLimitDecision(env, "game-search-network", request.headers.get("CF-Connecting-IP") || "unknown", 180, 60);
          if (networkLimit) return networkLimit;
          const rawQuery = String(url.searchParams.get("q") || "").normalize("NFKC").trim();
          const queryLength = Array.from(rawQuery).length;
          const containsCjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(rawQuery);
          const needsShortUnicodeFallback = queryLength < 3;
          if (queryLength < (containsCjk ? 1 : 2)) return json5({ error: "Digite pelo menos 2 caracteres (ou 1 caractere CJK).", results: [] }, 400);
          if (queryLength > 48) return json5({ error: "A busca aceita at\xE9 48 caracteres.", results: [] }, 400);
          const kind = String(url.searchParams.get("type") || "all").toLowerCase();
          if (!["all", "players", "kingdoms", "alliances", "territories", "skins"].includes(kind)) return json5({ error: "Categoria de busca inv\xE1lida.", results: [] }, 400);
          const entityType = { kingdoms: "kingdom", alliances: "alliance", territories: "territory", skins: "skin" }[kind] || "";
          const tokens = (rawQuery.match(/[\p{L}\p{N}_]+/gu) || []).slice(0, 8);
          if (!tokens.length) return json5({ error: "Digite um nome ou termo v\xE1lido.", results: [] }, 400);
          const tokenVariants = (token2) => {
            const normalized2 = token2.normalize("NFKD").replace(/[\p{M}]/gu, "").toLocaleLowerCase("pt-BR");
            const variants = /* @__PURE__ */ new Set([normalized2]);
            if (normalized2.length > 4) {
              if (normalized2.endsWith("oes")) variants.add(normalized2.slice(0, -3) + "ao");
              else if (normalized2.endsWith("aes")) variants.add(normalized2.slice(0, -3) + "ao");
              else if (normalized2.endsWith("ais")) variants.add(normalized2.slice(0, -3) + "al");
              else if (normalized2.endsWith("eis")) variants.add(normalized2.slice(0, -3) + "el");
              else if (normalized2.endsWith("ao")) {
                variants.add(normalized2.slice(0, -2) + "oes");
                variants.add(normalized2.slice(0, -2) + "aes");
              } else if (normalized2.endsWith("al")) variants.add(normalized2.slice(0, -2) + "ais");
              else if (normalized2.endsWith("el")) variants.add(normalized2.slice(0, -2) + "eis");
              else if (normalized2.endsWith("il")) variants.add(normalized2.slice(0, -2) + "is");
              else if (normalized2.endsWith("es")) variants.add(normalized2.slice(0, -2));
              else if (normalized2.endsWith("s")) variants.add(normalized2.slice(0, -1));
            }
            return [...variants];
          };
          const ftsQuery = tokens.map((token2) => "(" + tokenVariants(token2).map((variant) => '"' + variant.replace(/"/g, '""') + '"*').join(" OR ") + ")").join(" AND ");
          const playerFtsQuery = tokens.map((token2) => '"' + token2.replace(/"/g, '""') + '"*').join(" AND ");
          const substringQuery = '"' + rawQuery.replace(/"/g, '""') + '"';
          const fuzzyQuery = buildTrigramSearchQuery(tokens);
          const escaped = rawQuery.toLocaleLowerCase("en-US").replace(/[!%_]/g, (ch) => "!" + ch);
          const pattern = "%" + escaped + "%";
          const prefixPattern = escaped + "%";
          const limit = Math.min(20, Math.max(1, Math.floor(Number(url.searchParams.get("limit")) || 10)));
          const normalized = (value) => String(value || "").normalize("NFKD").replace(/[\p{M}]/gu, "").toLocaleLowerCase("pt-BR").trim();
          const queryKey = normalized(rawQuery);
          const resultMap = /* @__PURE__ */ new Map();
          let usedFts = false;
          const addResult = (item, rank = 0, requireFuzzy = false) => {
            const name = item.nickname || item.name || "";
            const candidate = normalized(name);
            const searchableFields = [item.nickname, item.name, item.tag, item.description, item.kingdom_name, item.terrain].map(normalized).filter(Boolean);
            const exactMatch = searchableFields.some((value) => value === queryKey);
            const prefixMatch = searchableFields.some((value) => value.startsWith(queryKey));
            const phraseMatch = searchableFields.some((value) => value.includes(queryKey));
            const coveredTokens = tokens.filter((token2) => {
              const normalizedToken = normalized(token2);
              return searchableFields.some((value) => value.includes(normalizedToken));
            }).length;
            const typoCount = fuzzyTokenDistance(tokens, searchableFields);
            if (requireFuzzy && typoCount === null) return;
            const priority = exactMatch ? 0 : prefixMatch ? 1 : phraseMatch ? 2 : coveredTokens === tokens.length ? 3 : typoCount !== null ? 4 : 5;
            const key = item.type + "|" + candidate;
            const existing = resultMap.get(key);
            if (!existing || priority < existing._priority || priority === existing._priority && (typoCount ?? 99) < existing._typos || priority === existing._priority && (typoCount ?? 99) === existing._typos && Number(rank) < existing._rank)
              resultMap.set(key, { ...item, _priority: priority, _typos: typoCount ?? 99, _rank: Number(rank) || 0 });
          };
          const wantsEntities = kind !== "players";
          const wantsPlayers = kind === "all" || kind === "players";
          let entitySubstringAvailable = queryLength < 3;
          let playerSubstringAvailable = queryLength < 3;
          if (wantsEntities) {
            try {
              const indexed = await env.DB.prepare(
                "SELECT d.entity_type,d.entity_key,d.title,d.subtitle,COALESCE((SELECT tag FROM alliances WHERE id=CAST(d.entity_key AS INTEGER)), '') AS alliance_tag,COALESCE((SELECT terrain FROM world_territories WHERE id=CAST(d.entity_key AS INTEGER)), '') AS territory_terrain,COALESCE((SELECT power FROM kingdoms WHERE id=CAST(d.entity_key AS INTEGER)),0) AS power,COALESCE((SELECT a.tag FROM alliance_members am JOIN alliances a ON a.id=am.alliance_id WHERE am.kingdom_id=CAST(d.entity_key AS INTEGER)), '') AS kingdom_alliance_tag,COALESCE((SELECT level FROM alliances WHERE id=CAST(d.entity_key AS INTEGER)),1) AS alliance_level,COALESCE((SELECT COUNT(*) FROM alliance_members WHERE alliance_id=CAST(d.entity_key AS INTEGER)),0) AS member_count,COALESCE((SELECT territory_count FROM alliances WHERE id=CAST(d.entity_key AS INTEGER)),0) AS territory_count,f.rank AS search_rank FROM game_search_fts f JOIN game_search_documents d ON d.id=f.rowid WHERE game_search_fts MATCH ? AND (?='all' OR d.entity_type=?) AND (d.entity_type<>'kingdom' OR (CAST(d.entity_key AS INTEGER)<>COALESCE((SELECT k.id FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?),-1))) AND (d.entity_type<>'skin' OR CAST(d.entity_key AS INTEGER) IN (SELECT id FROM skins ORDER BY id LIMIT ?)) ORDER BY f.rank LIMIT ?"
              ).bind(ftsQuery, kind, entityType, playerId, INITIAL_PAID_SKIN_LIMIT, limit * 4).all();
              if ((indexed.results || []).length) usedFts = true;
              for (const row of indexed.results || []) {
                if (row.entity_type === "kingdom") addResult({ type: "kingdom", name: row.title, power: Number(row.power || 0), allianceTag: row.kingdom_alliance_tag || "" }, row.search_rank);
                else if (row.entity_type === "alliance") addResult({ type: "alliance", name: row.title, tag: row.alliance_tag, description: row.subtitle, level: Number(row.alliance_level || 1), members: Number(row.member_count || 0), territories: Number(row.territory_count || 0) }, row.search_rank);
                else if (row.entity_type === "territory") addResult({ type: "territory", name: row.title, terrain: row.territory_terrain }, row.search_rank);
                else if (row.entity_type === "skin") addResult({ type: "skin", name: row.title, description: row.subtitle }, row.search_rank);
              }
            } catch (error) {
              console.warn("game_search_fts_unavailable", String(error?.message || error));
            }
            if (queryLength >= 3) {
              try {
                const partial = await env.DB.prepare(
                  "SELECT d.entity_type,d.entity_key,d.title,d.subtitle,COALESCE((SELECT tag FROM alliances WHERE id=CAST(d.entity_key AS INTEGER)), '') AS alliance_tag,COALESCE((SELECT terrain FROM world_territories WHERE id=CAST(d.entity_key AS INTEGER)), '') AS territory_terrain,COALESCE((SELECT power FROM kingdoms WHERE id=CAST(d.entity_key AS INTEGER)),0) AS power,COALESCE((SELECT a.tag FROM alliance_members am JOIN alliances a ON a.id=am.alliance_id WHERE am.kingdom_id=CAST(d.entity_key AS INTEGER)), '') AS kingdom_alliance_tag,COALESCE((SELECT level FROM alliances WHERE id=CAST(d.entity_key AS INTEGER)),1) AS alliance_level,COALESCE((SELECT COUNT(*) FROM alliance_members WHERE alliance_id=CAST(d.entity_key AS INTEGER)),0) AS member_count,COALESCE((SELECT territory_count FROM alliances WHERE id=CAST(d.entity_key AS INTEGER)),0) AS territory_count,s.rank AS search_rank FROM game_search_substring_fts s JOIN game_search_documents d ON d.id=s.rowid WHERE game_search_substring_fts MATCH ? AND (?='all' OR d.entity_type=?) AND (d.entity_type<>'kingdom' OR (CAST(d.entity_key AS INTEGER)<>COALESCE((SELECT k.id FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?),-1))) AND (d.entity_type<>'skin' OR CAST(d.entity_key AS INTEGER) IN (SELECT id FROM skins ORDER BY id LIMIT ?)) ORDER BY s.rank LIMIT ?"
                ).bind(substringQuery, kind, entityType, playerId, INITIAL_PAID_SKIN_LIMIT, limit * 4).all();
                entitySubstringAvailable = true;
                if ((partial.results || []).length) usedFts = true;
                for (const row of partial.results || []) {
                  if (row.entity_type === "kingdom") addResult({ type: "kingdom", name: row.title, power: Number(row.power || 0), allianceTag: row.kingdom_alliance_tag || "" }, row.search_rank);
                  else if (row.entity_type === "alliance") addResult({ type: "alliance", name: row.title, tag: row.alliance_tag, description: row.subtitle, level: Number(row.alliance_level || 1), members: Number(row.member_count || 0), territories: Number(row.territory_count || 0) }, row.search_rank);
                  else if (row.entity_type === "territory") addResult({ type: "territory", name: row.title, terrain: row.territory_terrain }, row.search_rank);
                  else if (row.entity_type === "skin") addResult({ type: "skin", name: row.title, description: row.subtitle }, row.search_rank);
                }
              } catch (error) {
                entitySubstringAvailable = false;
                console.warn("game_search_substring_unavailable", String(error?.message || error));
              }
            }
            if (fuzzyQuery) {
              try {
                const fuzzy = await env.DB.prepare(
                  "SELECT d.entity_type,d.entity_key,d.title,d.subtitle,COALESCE((SELECT tag FROM alliances WHERE id=CAST(d.entity_key AS INTEGER)), '') AS alliance_tag,COALESCE((SELECT terrain FROM world_territories WHERE id=CAST(d.entity_key AS INTEGER)), '') AS territory_terrain,COALESCE((SELECT power FROM kingdoms WHERE id=CAST(d.entity_key AS INTEGER)),0) AS power,COALESCE((SELECT a.tag FROM alliance_members am JOIN alliances a ON a.id=am.alliance_id WHERE am.kingdom_id=CAST(d.entity_key AS INTEGER)), '') AS kingdom_alliance_tag,COALESCE((SELECT level FROM alliances WHERE id=CAST(d.entity_key AS INTEGER)),1) AS alliance_level,COALESCE((SELECT COUNT(*) FROM alliance_members WHERE alliance_id=CAST(d.entity_key AS INTEGER)),0) AS member_count,COALESCE((SELECT territory_count FROM alliances WHERE id=CAST(d.entity_key AS INTEGER)),0) AS territory_count,s.rank AS search_rank FROM game_search_substring_fts s JOIN game_search_documents d ON d.id=s.rowid WHERE game_search_substring_fts MATCH ? AND (?='all' OR d.entity_type=?) AND (d.entity_type<>'kingdom' OR (CAST(d.entity_key AS INTEGER)<>COALESCE((SELECT k.id FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?),-1))) AND (d.entity_type<>'skin' OR CAST(d.entity_key AS INTEGER) IN (SELECT id FROM skins ORDER BY id LIMIT ?)) ORDER BY s.rank LIMIT ?"
                ).bind(fuzzyQuery, kind, entityType, playerId, INITIAL_PAID_SKIN_LIMIT, Math.min(160, limit * 8)).all();
                if ((fuzzy.results || []).length) usedFts = true;
                for (const row of fuzzy.results || []) {
                  if (row.entity_type === "kingdom") addResult({ type: "kingdom", name: row.title, power: Number(row.power || 0), allianceTag: row.kingdom_alliance_tag || "" }, row.search_rank, true);
                  else if (row.entity_type === "alliance") addResult({ type: "alliance", name: row.title, tag: row.alliance_tag, description: row.subtitle, level: Number(row.alliance_level || 1), members: Number(row.member_count || 0), territories: Number(row.territory_count || 0) }, row.search_rank, true);
                  else if (row.entity_type === "territory") addResult({ type: "territory", name: row.title, terrain: row.territory_terrain }, row.search_rank, true);
                  else if (row.entity_type === "skin") addResult({ type: "skin", name: row.title, description: row.subtitle }, row.search_rank, true);
                }
              } catch (error) {
                console.warn("game_search_typo_candidates_unavailable", String(error?.message || error));
              }
            }
            const hasType = (type) => [...resultMap.values()].some((item) => item.type === type);
            const categoryLimit = kind === "all" ? Math.max(1, Math.ceil(limit / 5)) : limit;
            if ((kind === "all" || kind === "kingdoms") && (!hasType("kingdom") || !entitySubstringAvailable || needsShortUnicodeFallback)) {
              const current = await env.DB.prepare("SELECT k.id FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?").bind(playerId).first();
              const rows2 = await env.DB.prepare("SELECT k.kingdom_name,k.power,COALESCE((SELECT a.tag FROM alliance_members am JOIN alliances a ON a.id=am.alliance_id WHERE am.kingdom_id=k.id),'') AS alliance_tag FROM kingdoms k WHERE k.id<>? AND k.kingdom_name LIKE ? ESCAPE '!' COLLATE NOCASE ORDER BY CASE WHEN lower(k.kingdom_name)=? THEN 0 WHEN lower(k.kingdom_name) LIKE ? ESCAPE '!' THEN 1 ELSE 2 END,k.power DESC,k.kingdom_name LIMIT ?").bind(current?.id || -1, pattern, queryKey, prefixPattern, categoryLimit).all();
              for (const row of rows2.results || []) addResult({ type: "kingdom", name: row.kingdom_name, power: Number(row.power || 0), allianceTag: row.alliance_tag || "" });
            }
            if ((kind === "all" || kind === "alliances") && (!hasType("alliance") || !entitySubstringAvailable || needsShortUnicodeFallback)) {
              const rows2 = await env.DB.prepare("SELECT a.name,a.tag,a.level,a.territory_count,COUNT(am.kingdom_id) AS member_count FROM alliances a LEFT JOIN alliance_members am ON am.alliance_id=a.id WHERE (a.name LIKE ? ESCAPE '!' COLLATE NOCASE OR a.tag LIKE ? ESCAPE '!' COLLATE NOCASE) GROUP BY a.id ORDER BY CASE WHEN lower(a.tag)=? THEN 0 WHEN lower(a.name)=? THEN 1 WHEN lower(a.tag) LIKE ? ESCAPE '!' THEN 2 ELSE 3 END,a.level DESC,a.name LIMIT ?").bind(pattern, pattern, queryKey, queryKey, prefixPattern, categoryLimit).all();
              for (const row of rows2.results || []) addResult({ type: "alliance", name: row.name, tag: row.tag, level: Number(row.level || 1), members: Number(row.member_count || 0), territories: Number(row.territory_count || 0) });
            }
            if ((kind === "all" || kind === "territories") && (!hasType("territory") || !entitySubstringAvailable || needsShortUnicodeFallback)) {
              const rows2 = await env.DB.prepare("SELECT name,terrain FROM world_territories WHERE (name LIKE ? ESCAPE '!' COLLATE NOCASE OR terrain LIKE ? ESCAPE '!' COLLATE NOCASE) ORDER BY level DESC,name LIMIT ?").bind(pattern, pattern, categoryLimit).all();
              for (const row of rows2.results || []) addResult({ type: "territory", name: row.name, terrain: row.terrain });
            }
            if ((kind === "all" || kind === "skins") && (!hasType("skin") || !entitySubstringAvailable || needsShortUnicodeFallback)) {
              const rows2 = await env.DB.prepare("SELECT name FROM skins WHERE id IN (SELECT id FROM skins ORDER BY id LIMIT ?) AND name LIKE ? ESCAPE '!' COLLATE NOCASE ORDER BY id LIMIT ?").bind(INITIAL_PAID_SKIN_LIMIT, pattern, categoryLimit).all();
              for (const row of rows2.results || []) addResult({ type: "skin", name: row.name, description: "Skin cosm\xE9tica" });
            }
          }
          if (wantsPlayers) {
            try {
              const players = await env.DB.prepare(
                "SELECT n.nickname,k.kingdom_name,k.castle_level,k.power,COALESCE((SELECT a.tag FROM alliance_members am JOIN alliances a ON a.id=am.alliance_id WHERE am.kingdom_id=k.id),'') AS alliance_tag,f.rank AS search_rank FROM game_player_search_fts f JOIN player_nicknames n ON n.player_id=f.rowid JOIN kingdoms k ON k.player_id=n.player_id WHERE game_player_search_fts MATCH ? AND n.player_id<>(SELECT id FROM players WHERE player_id=?) ORDER BY f.rank LIMIT ?"
              ).bind(playerFtsQuery, playerId, limit * 2).all();
              if ((players.results || []).length) usedFts = true;
              for (const row of players.results || []) addResult({ type: "player", name: row.nickname, nickname: row.nickname, kingdom_name: row.kingdom_name, castle_level: Number(row.castle_level || 1), power: Number(row.power || 0), allianceTag: row.alliance_tag || "" }, row.search_rank);
            } catch (error) {
              console.warn("game_player_search_fts_unavailable", String(error?.message || error));
            }
            if (queryLength >= 3) {
              try {
                const players = await env.DB.prepare(
                  "SELECT n.nickname,k.kingdom_name,k.castle_level,k.power,COALESCE((SELECT a.tag FROM alliance_members am JOIN alliances a ON a.id=am.alliance_id WHERE am.kingdom_id=k.id),'') AS alliance_tag,f.rank AS search_rank FROM game_player_substring_fts f JOIN player_nicknames n ON n.player_id=f.rowid JOIN kingdoms k ON k.player_id=n.player_id WHERE game_player_substring_fts MATCH ? AND n.player_id<>(SELECT id FROM players WHERE player_id=?) ORDER BY f.rank LIMIT ?"
                ).bind(substringQuery, playerId, limit * 2).all();
                playerSubstringAvailable = true;
                if ((players.results || []).length) usedFts = true;
                for (const row of players.results || []) addResult({ type: "player", name: row.nickname, nickname: row.nickname, kingdom_name: row.kingdom_name, castle_level: Number(row.castle_level || 1), power: Number(row.power || 0), allianceTag: row.alliance_tag || "" }, row.search_rank);
              } catch (error) {
                playerSubstringAvailable = false;
                console.warn("game_player_substring_unavailable", String(error?.message || error));
              }
            }
            if (fuzzyQuery) {
              try {
                const fuzzyPlayers = await env.DB.prepare(
                  "SELECT n.nickname,k.kingdom_name,k.castle_level,k.power,COALESCE((SELECT a.tag FROM alliance_members am JOIN alliances a ON a.id=am.alliance_id WHERE am.kingdom_id=k.id),'') AS alliance_tag,s.rank AS search_rank FROM game_player_substring_fts s JOIN player_nicknames n ON n.player_id=s.rowid JOIN kingdoms k ON k.player_id=n.player_id WHERE game_player_substring_fts MATCH ? AND n.player_id<>(SELECT id FROM players WHERE player_id=?) ORDER BY s.rank LIMIT ?"
                ).bind(fuzzyQuery, playerId, Math.min(160, limit * 8)).all();
                if ((fuzzyPlayers.results || []).length) usedFts = true;
                for (const row of fuzzyPlayers.results || []) addResult({ type: "player", name: row.nickname, nickname: row.nickname, kingdom_name: row.kingdom_name, castle_level: Number(row.castle_level || 1), power: Number(row.power || 0), allianceTag: row.alliance_tag || "" }, row.search_rank, true);
              } catch (error) {
                console.warn("game_player_typo_candidates_unavailable", String(error?.message || error));
              }
            }
            const hasPlayers = [...resultMap.values()].some((item) => item.type === "player");
            if (!hasPlayers || !playerSubstringAvailable || needsShortUnicodeFallback) {
              const players = await env.DB.prepare("SELECT n.nickname,k.kingdom_name,k.castle_level,k.power,COALESCE((SELECT a.tag FROM alliance_members am JOIN alliances a ON a.id=am.alliance_id WHERE am.kingdom_id=k.id),'') AS alliance_tag FROM player_nicknames n JOIN kingdoms k ON k.player_id=n.player_id WHERE n.player_id<>(SELECT id FROM players WHERE player_id=?) AND n.nickname_key LIKE ? ESCAPE '!' ORDER BY CASE WHEN n.nickname_key=? THEN 0 WHEN n.nickname_key LIKE ? ESCAPE '!' THEN 1 ELSE 2 END,k.power DESC,n.nickname_key LIMIT ?").bind(playerId, pattern, queryKey, prefixPattern, limit).all();
              for (const row of players.results || []) addResult({ type: "player", name: row.nickname, nickname: row.nickname, kingdom_name: row.kingdom_name, castle_level: Number(row.castle_level || 1), power: Number(row.power || 0), allianceTag: row.alliance_tag || "" });
            }
          }
          const results = [...resultMap.values()].sort((a, b) => a._priority - b._priority || a._typos - b._typos || a._rank - b._rank || Number(b.power || 0) - Number(a.power || 0) || String(a.name).localeCompare(String(b.name), "pt-BR")).slice(0, limit).map(({ _priority, _typos, _rank, ...item }) => item);
          return json5({ query: rawQuery, results, count: results.length, engine: usedFts ? "fts5+trigram" : "like-fallback" });
        }
        if (url.pathname === "/api/game/action" && request.method === "POST") {
          const playerLimit = await rateLimitDecision(env, "game-action-player", playerId, 120, 60);
          if (playerLimit) return playerLimit;
          const ip = request.headers.get("CF-Connecting-IP") || "unknown";
          const networkLimit = await rateLimitDecision(env, "game-action-network", ip, 600, 60);
          if (networkLimit) return networkLimit;
        }
        if (url.pathname === "/api/game/alliance/chat") {
          if (request.method !== "GET") return json5({ error: "M\xE9todo n\xE3o permitido." }, 405);
          const playerLimit = await rateLimitDecision(env, "alliance-chat-read-player", playerId, 60, 60);
          if (playerLimit) return playerLimit;
          const rows2 = await env.DB.prepare(
            "SELECT a.id AS alliance_id,a.name AS alliance_name,a.tag AS alliance_tag,c.id,c.message,c.created_at,author.kingdom_name FROM kingdoms own JOIN alliance_members am ON am.kingdom_id=own.id JOIN alliances a ON a.id=am.alliance_id LEFT JOIN alliance_chat c ON c.alliance_id=a.id LEFT JOIN kingdoms author ON author.id=c.kingdom_id WHERE own.player_id=(SELECT id FROM players WHERE player_id=?) ORDER BY c.id DESC LIMIT 50"
          ).bind(playerId).all();
          const messages = (rows2.results || []).filter((row) => row.id !== null).reverse().map((row) => ({
            id: row.id,
            message: row.message,
            created_at: row.created_at,
            kingdom_name: row.kingdom_name
          }));
          const first = (rows2.results || [])[0];
          const alliance = first ? { id: first.alliance_id, name: first.alliance_name, tag: first.alliance_tag } : null;
          return json5({ alliance, chat: messages });
        }
        if (url.pathname === "/api/game/monster-hunt/progress" && request.method === "GET") {
          if (!worldMonstersEnabled(env)) return json5({ error: "Ca\xE7a indispon\xEDvel." }, 404);
          const limited2 = await rateLimitDecision(env, "monster-hunt-progress-player", playerId, 30, 60);
          if (limited2) return limited2;
          const kingdom = await env.DB.prepare("SELECT k.id FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?").bind(playerId).first();
          if (!kingdom) return json5({ error: "Reino n\xE3o encontrado." }, 404);
          const progress = await huntProgressView(env.DB, Number(kingdom.id));
          return progress ? json5({ progress, combatEnabled: true }) : json5({ error: "Progresso indispon\xEDvel." }, 409);
        }
        if (url.pathname === "/api/game/world-monsters" && request.method === "GET") {
          const limited2 = await rateLimitDecision(env, "world-monsters-read-player", playerId, 30, 60);
          if (limited2) return limited2;
          const preview = await worldMonsterPreview(env, playerId);
          return preview ? json5(preview) : json5({ error: "Reino n\xE3o encontrado." }, 404);
        }
        if (url.pathname === "/api/game/world-sector" && request.method === "GET" && canonicalWorldEnabled(env)) {
          const sector = parseWorldSector(url.searchParams);
          if (!sector) return json5({ error: "Informe coordenadas inteiras de Clash of Izzy." }, 400);
          const limited2 = await rateLimitDecision(env, "world-sector-read-player", playerId, 30, 60);
          if (limited2) return limited2;
          const kingdom = await env.DB.prepare("SELECT k.id,k.map_region FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?").bind(playerId).first();
          if (!kingdom) return json5({ error: "Reino n\xE3o encontrado." }, 404);
          return json5(await readWorldSector(env.DB, kingdom, sector));
        }
        if (url.pathname.startsWith("/api/game/resource-expeditions/")) {
          if (!expeditionAccountingEnabled(env)) return json5({ error: "Expedi\xE7\xF5es indispon\xEDveis." }, 404);
          const path = url.pathname.slice("/api/game/resource-expeditions/".length);
          if (!["list", "dispatch", "harvest", "recall", "overflow-list", "overflow-claim"].includes(path)) return json5({ error: "Rota inv\xE1lida." }, 404);
          if ((path === "overflow-list" || path === "overflow-claim") && !expeditionOverflowAccessEnabled(env)) return json5({ error: "Dep\xF3sito protegido indispon\xEDvel." }, 404);
          const isWrite = request.method === "POST";
          if (request.method !== (path === "list" || path === "overflow-list" ? "GET" : "POST")) return json5({ error: "M\xE9todo n\xE3o permitido." }, 405);
          const playerLimit = await rateLimitDecision(env, isWrite ? "rally-write-player" : "rally-read-player", playerId, isWrite ? 20 : 120, 60);
          if (playerLimit) return playerLimit;
          if (isWrite) {
            const networkLimit = await rateLimitDecision(env, "rally-write-network", request.headers.get("CF-Connecting-IP") || "unknown", 120, 60);
            if (networkLimit) return networkLimit;
          }
          const body2 = isWrite ? await readBody(request, 8192) : {};
          if (body2.__bodyError) return json5({ error: "Solicita\xE7\xE3o de expedi\xE7\xE3o inv\xE1lida." }, body2.__bodyError === "payload_too_large" ? 413 : 400);
          return await handleResourceExpedition(request, env, playerId, path, body2);
        }
        if (url.pathname.startsWith("/api/game/rally/")) {
          const rallyPath = url.pathname.slice("/api/game/rally/".length);
          if (!["world", "active", "nodes", "create", "join", "occupy", "collect", "recall", "collect-return"].includes(rallyPath)) return json5({ error: "Rota de guerra n\xE3o encontrada." }, 404);
          const isWrite = request.method === "POST";
          if (!isWrite && request.method !== "GET") return json5({ error: "M\xE9todo n\xE3o permitido." }, 405);
          const playerLimit = await rateLimitDecision(env, isWrite ? "rally-write-player" : "rally-read-player", playerId, isWrite ? 20 : 120, 60);
          if (playerLimit) return playerLimit;
          if (isWrite) {
            const networkLimit = await rateLimitDecision(env, "rally-write-network", request.headers.get("CF-Connecting-IP") || "unknown", 120, 60);
            if (networkLimit) return networkLimit;
          }
          const rallyBody = isWrite ? await readBody(request, 8192) : {};
          if (rallyBody.__bodyError) return json5({ error: "Solicita\xE7\xE3o de guerra inv\xE1lida." }, rallyBody.__bodyError === "payload_too_large" ? 413 : 400);
          const rallyResponse = await handleRally(request, env, playerId, rallyPath, rallyBody);
          return await notifyCommittedRallyMutation(env, request.method, rallyResponse);
        }
        if (url.pathname === "/api/game/chat/world" && (request.method === "GET" || request.method === "POST")) {
          const body2 = request.method === "POST" ? await readBody(request, 8192) : {};
          if (body2.__bodyError) return json5({ error: "Solicitação inválida." }, 400);
          return await coiWorldChat(env, playerId, request, body2);
        }
        if (url.pathname === "/api/game/ranking/power" && request.method === "GET") {
          return await coiPowerRanking(env, playerId);
        }
        if (url.pathname === "/api/game/daily-event" && request.method === "GET") {
          const limited2 = await rateLimitDecision(env, "daily-event-read-player", playerId, 60, 60);
          if (limited2) return limited2;
          const etaState = await etaEventState(env, playerId);
          return etaState ? json5(etaState) : json5({ error: "Reino não encontrado." }, 404);
        }
        if (url.pathname === "/api/game/daily-event/redeem" && request.method === "POST") {
          const limited2 = await rateLimitDecision(env, "daily-event-redeem-player", playerId, 20, 60);
          if (limited2) return limited2;
          const body2 = await readBody(request, 8192);
          if (body2.__bodyError) return json5({ error: "Solicitação inválida." }, 400);
          const etaResult = await etaEventRedeem(env, playerId, body2);
          return json5(etaResult.body, etaResult.status);
        }
        if (url.pathname === "/api/game/alliance/board" && request.method === "GET") {
          const limited2 = await rateLimitDecision(env, "alliance-board-read-player", playerId, 60, 60);
          if (limited2) return limited2;
          const etaBoard = await etaAllianceBoard(env, playerId);
          return etaBoard ? json5(etaBoard) : json5({ error: "Reino não encontrado." }, 404);
        }
        if (url.pathname === "/api/game/alliance/shop/buy" && request.method === "POST") {
          const limited2 = await rateLimitDecision(env, "alliance-shop-buy-player", playerId, 20, 60);
          if (limited2) return limited2;
          const body2 = await readBody(request, 8192);
          if (body2.__bodyError) return json5({ error: "Solicitação inválida." }, 400);
          const etaResult = await etaAllianceShopBuy(env, playerId, body2);
          return json5(etaResult.body, etaResult.status);
        }
        if (url.pathname === "/api/game/state" && request.method === "GET") {
          const state2 = await gameState(env, playerId);
          return state2 ? json5({ state: state2 }) : json5({ error: "Reino n\xE3o encontrado." }, 404);
        }
        if (url.pathname === "/api/game/action" && request.method === "POST") {
          const body2 = await readBody(request);
          if (body2.__bodyError) return json5({ error: body2.__bodyError === "payload_too_large" ? "Requisi\xE7\xE3o muito grande." : "JSON inv\xE1lido." }, body2.__bodyError === "payload_too_large" ? 413 : 400);
          return await gameAction(env, playerId, body2);
        }
        return json5({ error: "Rota de jogo n\xE3o encontrada." }, 404);
      } catch (e) {
        console.error("game_request_failed", String(e?.message || e));
        return json5({ error: "Falha ao processar o jogo. Tente novamente." }, 500);
      }
    }
    const valhallaAdminPath = url.pathname.startsWith("/api/valhalla-admin/");
    if (request.method !== "POST" && !(request.method === "GET" && (valhallaAdminPath || url.pathname === "/api/admin/launch-metrics"))) return json5({ error: "M\xE9todo n\xE3o permitido." }, 405);
    const body = request.method === "POST" ? await readBody(request) : {};
    if (body.__bodyError) return json5({ error: body.__bodyError === "payload_too_large" ? "Requisi\xE7\xE3o muito grande." : "JSON inv\xE1lido." }, body.__bodyError === "payload_too_large" ? 413 : 400);
    if (url.pathname === "/api/admin/login") {
      if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD || !env.SESSION_SECRET) return json5({ error: "Configure ADMIN_EMAIL, ADMIN_PASSWORD e SESSION_SECRET nos segredos do Worker." }, 503);
      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      const email = String(body.email || "").trim().toLowerCase().slice(0, 254) || "empty";
      const ipLimit = await rateLimitDecision(env, "admin-login-ip", ip, 10, 900);
      if (ipLimit) return ipLimit;
      const accountLimit = await rateLimitDecision(env, "admin-login-account", email, 5, 900);
      if (accountLimit) return accountLimit;
      if (email !== String(env.ADMIN_EMAIL).trim().toLowerCase() || body.password !== env.ADMIN_PASSWORD) return json5({ error: "E-mail ou senha incorretos." }, 401);
      const token2 = await sign({ sub: "admin", scope: "admin", exp: Math.floor(Date.now() / 1e3) + 28800 }, env.SESSION_SECRET);
      return json5({ token: token2, expiresIn: 28800 });
    }
    const auth = request.headers.get("Authorization") || "", token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    const payload = env.SESSION_SECRET ? await verify(token, env.SESSION_SECRET) : false;
    if (!payload || payload.scope !== "admin") return json5({ error: "Sess\xE3o administrativa inv\xE1lida ou expirada." }, 401);
    try {
      if (valhallaAdminPath) {
        const scope = request.method === "GET" ? "valhalla-admin-read" : "valhalla-admin-write";
        const limited2 = await rateLimitDecision(env, scope, "master", request.method === "GET" ? 120 : 30, 60);
        if (limited2) return limited2;
        return await handleValhallaAdmin(request, env, body);
      }
      if (url.pathname === "/api/admin/launch-metrics" && request.method === "GET") {
        const limited2 = await rateLimitDecision(env, "admin-launch-metrics", "master", 30, 60);
        if (limited2) return limited2;
        const results = await env.DB.batch([
          env.DB.prepare("SELECT COUNT(DISTINCT player_id) AS total FROM analytics_events WHERE event='kingdom.opened' AND date(created_at)=date('now')"),
          env.DB.prepare("SELECT COUNT(*) AS cohort,COALESCE(SUM(CASE WHEN EXISTS(SELECT 1 FROM analytics_events e WHERE e.player_id=p.id AND e.event='kingdom.opened' AND date(e.created_at)=date('now')) THEN 1 ELSE 0 END),0) AS returned FROM players p WHERE date(p.created_at)=date('now','-1 day')"),
          env.DB.prepare("SELECT COUNT(*) AS cohort,COALESCE(SUM(CASE WHEN EXISTS(SELECT 1 FROM analytics_events e WHERE e.player_id=p.id AND e.event='kingdom.opened' AND date(e.created_at)=date('now')) THEN 1 ELSE 0 END),0) AS returned FROM players p WHERE date(p.created_at)=date('now','-7 day')"),
          env.DB.prepare("SELECT COUNT(*) AS total FROM feedback"),
          env.DB.prepare("SELECT COUNT(*) AS total FROM beta_signups")
        ]);
        const d1 = results[1]?.results?.[0] || {}, d7 = results[2]?.results?.[0] || {};
        const retention = (row) => {
          const cohort = Number(row.cohort || 0), returned = Number(row.returned || 0);
          return { cohort, returned, percent: cohort ? Math.round(returned / cohort * 1e4) / 100 : null };
        };
        return json5({
          observedAt: (/* @__PURE__ */ new Date()).toISOString(),
          timezone: "UTC",
          dauUtc: Number(results[0]?.results?.[0]?.total || 0),
          retentionD1: retention(d1),
          retentionD7: retention(d7),
          feedbackTotal: Number(results[3]?.results?.[0]?.total || 0),
          betaSignupsTotal: Number(results[4]?.results?.[0]?.total || 0),
          note: "DAU \xE9 o n\xFAmero de jogadores com kingdom.opened hoje UTC; D1 e D7 usam coortes de cria\xE7\xE3o do reino em dias UTC."
        });
      }
      if (url.pathname === "/api/admin/purchase-requests") {
        const rows2 = await env.DB.prepare("SELECT r.id,r.product_kind,r.product_name,r.price_brl,r.currency,r.gems_amount,r.payment_method,r.payment_reference,r.mp_order_id,r.mp_payment_status,r.status,r.created_at,p.player_id,p.name AS player_name,k.kingdom_name FROM purchase_requests r JOIN players p ON p.id=r.player_id JOIN kingdoms k ON k.id=r.kingdom_id WHERE r.status='pending' ORDER BY r.created_at ASC LIMIT 100").all();
        return json5({ requests: rows2.results || [] });
      }
      if (url.pathname === "/api/admin/purchase-requests/review") {
        const id = Number(body.requestId), decision = String(body.decision || "");
        if (!Number.isSafeInteger(id) || id < 1 || !["approve", "reject"].includes(decision)) return json5({ error: "Pedido ou decis\xE3o inv\xE1lidos." }, 400);
        const pending = await env.DB.prepare("SELECT id,product_kind,product_id,product_name,player_id,kingdom_id,gems_amount,price_brl,payment_method,mp_order_id,mp_payment_status FROM purchase_requests WHERE id=? AND status='pending'").bind(id).first();
        if (!pending) return json5({ error: "Pedido j\xE1 processado ou n\xE3o encontrado." }, 409);
        if (pending.payment_method === "mercadopago_link" || pending.mp_order_id) {
          return json5({ error: "Pedido Mercado Pago: altera\xE7\xF5es manuais bloqueadas. O estado \xE9 controlado pela confirma\xE7\xE3o ou opera\xE7\xE3o de estorno no provedor." }, 409);
        }
        let pixReference = null, pixReceivedCents = null;
        if (decision === "approve" && pending.payment_method === "pix") {
          if (body.bankStatementConfirmed !== true) return json5({ error: "Confirme no extrato da conta autorizada o recebimento real do Pix antes de liberar." }, 400);
          pixReceivedCents = body.bankStatementAmountCents;
          if (!Number.isSafeInteger(pixReceivedCents) || pixReceivedCents < 1 || pixReceivedCents !== Math.round(Number(pending.price_brl) * 100)) return json5({ error: "O valor recebido no extrato precisa coincidir exatamente com o valor do pedido.", code: "PIX_AMOUNT_MISMATCH" }, 400);
          pixReference = normalizePixEndToEndId(body.bankStatementReference);
          if (!pixReference) return json5({ error: "Informe o EndToEndId (E2E) de 32 caracteres conferido no extrato Nubank." }, 400);
        }
        const approvalStatement = decision === "approve" ? pending.payment_method === "pix" ? preparePixApproval(env.DB, id, pending.product_kind, pixReference, pixReceivedCents) : env.DB.prepare("UPDATE purchase_requests SET status='approved',reviewed_at=CURRENT_TIMESTAMP,reviewed_by='admin' WHERE id=? AND status='pending' AND product_kind=?").bind(id, pending.product_kind) : null;
        let result;
        if (decision === "reject") {
          result = await env.DB.prepare("UPDATE purchase_requests SET status='rejected',reviewed_at=CURRENT_TIMESTAMP,reviewed_by='admin' WHERE id=? AND status='pending'").bind(id).run();
        } else if (pending.product_kind === "vip_package") {
          result = await env.DB.batch([
            approvalStatement,
            env.DB.prepare("UPDATE players SET gems=gems+? WHERE id=? AND changes()=1 AND EXISTS(SELECT 1 FROM purchase_requests WHERE id=? AND status='approved')").bind(pending.gems_amount, pending.player_id, id),
            ...pending.product_name === MASTER_PACK_NAME ? masterGrantStatements(env.DB, id) : pending.product_name === MATERIALS_PACK_NAME ? materialsGrantStatements(env.DB, pending.kingdom_id) : pending.product_name === EGG_PACK_NAME ? eggPackGrantStatements(env.DB, pending.kingdom_id) : []
          ]);
          if (!result[0]?.meta?.changes) return json5({ error: "Pedido j\xE1 processado ou refer\xEAncia de pagamento duplicada." }, 409);
        } else {
          result = await env.DB.batch([
            approvalStatement,
            env.DB.prepare("INSERT OR IGNORE INTO player_skins(player_id,skin_id) SELECT player_id,product_id FROM purchase_requests WHERE id=? AND status='approved'").bind(id)
          ]);
          if (!result[0]?.meta?.changes) return json5({ error: "Pedido j\xE1 processado ou refer\xEAncia de pagamento duplicada." }, 409);
        }
        if (decision === "reject" && !result.meta?.changes) return json5({ error: "Pedido j\xE1 processado." }, 409);
        if (decision === "approve") {
          try {
            await queueEmailForInternalPlayer(env, pending.player_id, "purchase_confirmation", {
              request_id: id,
              product_name: pending.product_name,
              gems_amount: Number(pending.gems_amount || 0)
            }, { category: "transactional", idempotencyKey: "purchase:" + id });
          } catch (error) {
            console.error("purchase_confirmation_email_queue_failed", id, String(error?.message || error));
          }
        }
        return json5({ success: true, message: decision === "approve" ? "Pedido aprovado e pacote liberado." : "Pedido recusado." });
      }
      if (url.pathname === "/api/admin/player-search") {
        const query = String(body.query || body.playerId || "").trim().slice(0, 64);
        if (!query) return json5({ error: "Informe o nickname ou ID do jogador." }, 400);
        const exact = await env.DB.prepare("SELECT id,player_id,name,gems,created_at FROM players WHERE player_id=? COLLATE NOCASE").bind(query).first();
        const players = exact ? [exact] : (await env.DB.prepare("SELECT id,player_id,name,gems,created_at FROM players WHERE name LIKE ? COLLATE NOCASE OR player_id LIKE ? COLLATE NOCASE ORDER BY created_at DESC LIMIT 20").bind("%" + query + "%", "%" + query + "%").all()).results || [];
        return json5({ players, player: players[0] || null });
      }
      if (url.pathname === "/api/admin/gems") {
        const id = String(body.playerId || "").trim(), amount = Number(body.amount);
        if (!id || !Number.isSafeInteger(amount) || amount <= 0 || amount > 1e8) return json5({ error: "ID ou quantidade de diamantes inv\xE1lida." }, 400);
        const result = await env.DB.prepare("UPDATE players SET gems=gems+? WHERE player_id=?").bind(amount, id).run();
        if (!result.meta.changes) return json5({ error: "Jogador n\xE3o encontrado." }, 404);
        const player = await env.DB.prepare("SELECT player_id,gems FROM players WHERE player_id=?").bind(id).first();
        return json5({ success: true, player });
      }
      if (url.pathname === "/api/admin/unlock-skin") {
        const id = String(body.playerId || "").trim(), name = String(body.skin || "").trim();
        if (!id || !name) return json5({ error: "Informe o ID do jogador e a skin." }, 400);
        const player = await env.DB.prepare("SELECT id FROM players WHERE player_id=?").bind(id).first();
        if (!player) return json5({ error: "Jogador n\xE3o encontrado." }, 404);
        const skin = await env.DB.prepare("SELECT id FROM skins WHERE name=? AND (id IN (SELECT id FROM skins ORDER BY id LIMIT ?) OR name IN (?,?))").bind(name, INITIAL_PAID_SKIN_LIMIT, SKIN_666_NAME, "Hidra das Sete Coroas").first();
        if (!skin) return json5({ error: "Skin n\xE3o cadastrada ou bloqueada na edi\xE7\xE3o inicial." }, 404);
        await env.DB.prepare("INSERT OR IGNORE INTO player_skins(player_id,skin_id) VALUES(?,?)").bind(player.id, skin.id).run();
        return json5({ success: true, message: "Skin liberada para o jogador." });
      }
      if (url.pathname === "/api/admin/vip-packages") {
        const name = String(body.name || "").trim(), price = Number(body.price), gems = Number(body.gems);
        if (!name || !Number.isFinite(price) || price <= 0 || !Number.isSafeInteger(gems) || gems < 0) return json5({ error: "Dados do pacote VIP inv\xE1lidos." }, 400);
        await env.DB.prepare("INSERT INTO vip_packages(name,price_brl,gems) VALUES(?,?,?)").bind(name, price, gems).run();
        return json5({ success: true, message: "Pacote VIP cadastrado." });
      }
      if (url.pathname === "/api/admin/skins") {
        const name = String(body.name || "").trim(), price = Number(body.price);
        if (!name || !Number.isFinite(price) || price < 50 || price > 1e3) return json5({ error: "Informe nome e pre\xE7o entre R$ 50 e R$ 1.000." }, 400);
        const count = await env.DB.prepare("SELECT COUNT(*) AS total FROM skins").first();
        if (count.total >= 200) return json5({ error: "Limite de 200 skins atingido." }, 409);
        await env.DB.prepare("INSERT INTO skins(name,price_brl) VALUES(?,?)").bind(name, price).run();
        return json5({ success: true, message: "Skin cadastrada no cat\xE1logo." });
      }
      return json5({ error: "Rota administrativa n\xE3o encontrada." }, 404);
    } catch (e) {
      console.error("admin_request_failed", String(e?.message || e));
      return json5({ error: "Erro interno ao processar a solicita\xE7\xE3o." }, 500);
    }
  }
};
export {
  EldoriaRoom,
  worker_default as default,
  ensureKingdom,
  syncHeroSystems
};
