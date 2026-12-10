import { HUNT_ENERGY_MAX, HUNT_ENERGY_RECOVERY_SECONDS, huntEnergyAt } from "./monster-hunt-policy.js";

export const COMMANDER_GEAR_SLOTS = Object.freeze([
  { id: "weapon", label: "Arma" },
  { id: "helmet", label: "Elmo" },
  { id: "armor", label: "Armadura" },
  { id: "leggings", label: "Calças", locked: true },
  { id: "boots", label: "Botas" },
  { id: "accessory", label: "Anel ou acessório" },
  { id: "amulet", label: "Amuleto separado", locked: true },
  { id: "insignia", label: "Insígnia", locked: true }
]);

// Percentual real de cada peça: mesma conversão do agregado do servidor
// (ataque/defesa /10, vida /25, crítico/marcha/produção já em %).
function percentStats(stats) {
  if (!stats || typeof stats !== "object") return {};
  const divisors = { attack: 10, defense: 10, health: 25, critical: 1, march: 1, resourceBonus: 1 };
  const out = {};
  for (const [key, divisor] of Object.entries(divisors)) {
    const value = Number(stats[key]);
    if (Number.isFinite(value) && value > 0) out[key] = Number((value / divisor).toFixed(2));
  }
  return out;
}

export function commanderProfile({ progression, power, gear, gearBonuses, energyRow, now }) {
  const equipped = new Map(gear.map(item => [item.slot, item]));
  const energy = energyRow === undefined ? null : huntEnergyAt(energyRow, now);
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
      attack: gearBonuses.attackPercent, defense: gearBonuses.defensePercent,
      health: gearBonuses.healthPercent, march: gearBonuses.marchSpeedPercent,
      production: gearBonuses.resourcePercent
    } : null,
    equippedSlots: COMMANDER_GEAR_SLOTS.map(slot => {
      const item = equipped.get(slot.id);
      return { id: slot.id, label: slot.label, locked: slot.locked === true,
        item: item ? { id: item.id, name: item.name, level: item.level,
          rarity: item.rarity ?? null, tierLabel: item.tierLabel ?? null,
          enhancement: Number.isSafeInteger(item.enhancement) ? item.enhancement : 0,
          percentStats: percentStats(item.stats) } : null };
    })
  };
}
