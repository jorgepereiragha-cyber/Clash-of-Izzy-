// Catálogo de monstros do Clash of Izzy — gerado por scripts/build-catalog.py.
// Base real: migration 0048 + monster-hunt-policy.js (HEAD 080b1f8).
// Degraus 20-30 (formas Anciãs): proposta de balanceamento, não dados do servidor.
export const MONSTER_LADDER = Object.freeze([1, 3, 5, 8, 12, 18, 20, 22, 24, 26, 28, 30]);
export const MONSTER_ENERGY_MAX = 120;
export const MONSTER_ENERGY_RECOVERY_SECONDS = 300;
export const MONSTER_ELDER_DAILY_CAP = 3;
export const MONSTER_TYPES = Object.freeze([
 {
  "key": "ash_wolf",
  "name": "Lobo das Cinzas",
  "elderName": "Lobo Ancião das Cinzas",
  "element": "Cinza e brasa",
  "habitat": "Bosque das Cinzas, ao norte",
  "model3d": "ash_wolf",
  "description": "Matilha que caça na névoa de cinzas. O primeiro monstro que um reino enfrenta: 30 milicianos bastam.",
  "baseSpawn": {
   "spawnKey": "wolf_north",
   "x": -12,
   "z": 24
  },
  "elderSpawn": {
   "spawnKey": "wolf_elder_north",
   "x": -30,
   "z": -20
  },
  "stages": [
   {
    "level": 1,
    "hp": 240,
    "attack": 12,
    "defense": 6,
    "energyCost": 10,
    "respawnSeconds": 120,
    "rewards": {
     "food": 180,
     "wood": 120,
     "stone": 0,
     "gems": 0,
     "heroFragments": 0,
     "monsterEssence": 0
    },
    "rarity": "comum",
    "stage": "base",
    "status": "real",
    "art": "/assets/art/monsters/lobo-das-cinzas.webp"
   },
   {
    "level": 20,
    "hp": 30000,
    "attack": 1500,
    "defense": 750,
    "energyCost": 35,
    "respawnSeconds": 720,
    "rewards": {
     "food": 5600,
     "wood": 3700,
     "stone": 2000,
     "gems": 25,
     "heroFragments": 5,
     "monsterEssence": 1
    },
    "rarity": "épico",
    "stage": "anciao",
    "status": "proposta",
    "art": "/assets/art/monsters/lobo-anciao-das-cinzas.webp"
   }
  ]
 },
 {
  "key": "iron_boar",
  "name": "Javali de Ferro",
  "elderName": "Javali Ancião de Ferro",
  "element": "Ferro e fogo",
  "habitat": "Planícies ferruginosas, a leste",
  "model3d": "iron_boar",
  "description": "Couraça de ferro enferrujado e presas em brasa. Carrega em linha reta e não desvia.",
  "baseSpawn": {
   "spawnKey": "boar_east",
   "x": 22,
   "z": -8
  },
  "elderSpawn": {
   "spawnKey": "boar_elder_east",
   "x": 30,
   "z": 18
  },
  "stages": [
   {
    "level": 3,
    "hp": 720,
    "attack": 36,
    "defense": 18,
    "energyCost": 12,
    "respawnSeconds": 180,
    "rewards": {
     "food": 420,
     "wood": 280,
     "stone": 0,
     "gems": 0,
     "heroFragments": 0,
     "monsterEssence": 0
    },
    "rarity": "comum",
    "stage": "base",
    "status": "real",
    "art": "/assets/art/monsters/javali-de-ferro.webp"
   },
   {
    "level": 22,
    "hp": 49000,
    "attack": 2450,
    "defense": 1225,
    "energyCost": 38,
    "respawnSeconds": 840,
    "rewards": {
     "food": 8700,
     "wood": 5800,
     "stone": 3500,
     "gems": 40,
     "heroFragments": 15,
     "monsterEssence": 2
    },
    "rarity": "épico",
    "stage": "anciao",
    "status": "proposta",
    "art": "/assets/art/monsters/javali-de-ferro.webp"
   }
  ]
 },
 {
  "key": "frost_bear",
  "name": "Urso da Geada",
  "elderName": "Urso Ancião da Geada",
  "element": "Gelo",
  "habitat": "Floresta de gelo, a oeste",
  "model3d": "frost_bear",
  "description": "Pelo branco com cristais de gelo nos ombros. Hiberna entre as caçadas e acorda faminto.",
  "baseSpawn": {
   "spawnKey": "bear_west",
   "x": -28,
   "z": 2
  },
  "elderSpawn": {
   "spawnKey": "bear_elder_west",
   "x": -8,
   "z": -38
  },
  "stages": [
   {
    "level": 5,
    "hp": 1500,
    "attack": 75,
    "defense": 38,
    "energyCost": 15,
    "respawnSeconds": 240,
    "rewards": {
     "food": 750,
     "wood": 500,
     "stone": 0,
     "gems": 0,
     "heroFragments": 0,
     "monsterEssence": 0
    },
    "rarity": "comum",
    "stage": "base",
    "status": "real",
    "art": "/assets/art/monsters/urso-da-geada.webp"
   },
   {
    "level": 24,
    "hp": 81000,
    "attack": 4050,
    "defense": 2025,
    "energyCost": 42,
    "respawnSeconds": 960,
    "rewards": {
     "food": 13500,
     "wood": 9000,
     "stone": 6000,
     "gems": 60,
     "heroFragments": 15,
     "monsterEssence": 3
    },
    "rarity": "lendário",
    "stage": "anciao",
    "status": "proposta",
    "art": "/assets/art/monsters/urso-da-geada.webp"
   }
  ]
 },
 {
  "key": "marsh_wyrm",
  "name": "Serpe do Pântano",
  "elderName": "Serpe Anciã do Pântano",
  "element": "Veneno e pântano",
  "habitat": "Pântano do sul",
  "model3d": "marsh_wyrm",
  "description": "Serpente longa de escamas musgosas. Enrola a presa antes de morder.",
  "baseSpawn": {
   "spawnKey": "wyrm_south",
   "x": 8,
   "z": -34
  },
  "elderSpawn": {
   "spawnKey": "wyrm_elder_south",
   "x": 40,
   "z": -22
  },
  "stages": [
   {
    "level": 8,
    "hp": 3200,
    "attack": 160,
    "defense": 80,
    "energyCost": 20,
    "respawnSeconds": 300,
    "rewards": {
     "food": 1200,
     "wood": 800,
     "stone": 0,
     "gems": 0,
     "heroFragments": 0,
     "monsterEssence": 0
    },
    "rarity": "raro",
    "stage": "base",
    "status": "real",
    "art": "/assets/art/monsters/serpe-do-pantano.webp"
   },
   {
    "level": 26,
    "hp": 134000,
    "attack": 6700,
    "defense": 3350,
    "energyCost": 46,
    "respawnSeconds": 1080,
    "rewards": {
     "food": 21000,
     "wood": 14000,
     "stone": 10000,
     "gems": 90,
     "heroFragments": 40,
     "monsterEssence": 4
    },
    "rarity": "lendário",
    "stage": "anciao",
    "status": "proposta",
    "art": "/assets/art/monsters/serpe-do-pantano.webp"
   }
  ]
 },
 {
  "key": "stone_golem",
  "name": "Guardião de Pedra",
  "elderName": "Guardião Ancião de Pedra",
  "element": "Pedra e runa",
  "habitat": "Ruínas de pedra, ao norte",
  "model3d": "stone_golem",
  "description": "Granito rachado com runas acesas no peito. Cada passo treme o chão.",
  "baseSpawn": {
   "spawnKey": "golem_north",
   "x": 3,
   "z": 35
  },
  "elderSpawn": {
   "spawnKey": "golem_elder_north",
   "x": -38,
   "z": 28
  },
  "stages": [
   {
    "level": 12,
    "hp": 7200,
    "attack": 360,
    "defense": 180,
    "energyCost": 25,
    "respawnSeconds": 420,
    "rewards": {
     "food": 2100,
     "wood": 1400,
     "stone": 0,
     "gems": 0,
     "heroFragments": 0,
     "monsterEssence": 0
    },
    "rarity": "raro",
    "stage": "base",
    "status": "real",
    "art": "/assets/art/monsters/guardiao-de-pedra.webp"
   },
   {
    "level": 28,
    "hp": 221000,
    "attack": 11050,
    "defense": 5525,
    "energyCost": 50,
    "respawnSeconds": 1200,
    "rewards": {
     "food": 32500,
     "wood": 21700,
     "stone": 17000,
     "gems": 130,
     "heroFragments": 40,
     "monsterEssence": 5
    },
    "rarity": "lendário",
    "stage": "anciao",
    "status": "proposta",
    "art": "/assets/art/monsters/guardiao-de-pedra.webp"
   }
  ]
 },
 {
  "key": "ember_drake",
  "name": "Draco das Brasas",
  "elderName": "Draco Ancião das Brasas",
  "element": "Fogo",
  "habitat": "Caldeira vulcânica, a leste",
  "model3d": "ember_drake",
  "description": "Draco de escamas em brasa e asas de fogo. O topo da escada antiga — e o ápice, na forma Anciã.",
  "baseSpawn": {
   "spawnKey": "drake_east",
   "x": 42,
   "z": 6
  },
  "elderSpawn": {
   "spawnKey": "drake_elder_east",
   "x": 12,
   "z": 40
  },
  "stages": [
   {
    "level": 18,
    "hp": 18000,
    "attack": 900,
    "defense": 450,
    "energyCost": 30,
    "respawnSeconds": 600,
    "rewards": {
     "food": 3600,
     "wood": 2400,
     "stone": 0,
     "gems": 0,
     "heroFragments": 0,
     "monsterEssence": 0
    },
    "rarity": "épico",
    "stage": "base",
    "status": "real",
    "art": "/assets/art/monsters/draco-das-brasas.webp"
   },
   {
    "level": 30,
    "hp": 360000,
    "attack": 18000,
    "defense": 9000,
    "energyCost": 55,
    "respawnSeconds": 1440,
    "rewards": {
     "food": 50000,
     "wood": 33500,
     "stone": 28000,
     "gems": 200,
     "heroFragments": 65,
     "monsterEssence": 6
    },
    "rarity": "lendário",
    "stage": "anciao",
    "status": "proposta",
    "art": "/assets/art/monsters/draco-anciao-das-brasas.webp"
   }
  ]
 }
]);
export function monsterType(key) {
  return MONSTER_TYPES.find((t) => t.key === key) || null;
}
export function monsterStageAtLevel(level) {
  for (const t of MONSTER_TYPES)
    for (const s of t.stages)
      if (s.level === level) return { type: t, stage: s };
  return null;
}
export function monsterRewardsForLevel(level) {
  const hit = monsterStageAtLevel(level);
  return hit ? hit.stage.rewards : null;
}
