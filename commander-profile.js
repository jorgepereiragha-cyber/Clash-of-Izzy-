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
        item: item ? { id: item.id, name: item.name, level: item.level } : null };
    })
  };
}
