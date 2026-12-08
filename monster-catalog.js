// Catálogo de monstros do Clash of Izzy — fonte única da evolução dos monstros.
// 72 entradas: 6 tipos x 12 níveis da escada [1, 3, 5, 8, 12, 18, 20, 22, 24, 26, 28, 30].
// Cada entrada tem nome, tipo, nível, HP, recompensa e arte próprios (caminhos distintos).
//
// O QUE É REAL (lido no repositório, head 66fc950b):
// - Os 6 tipos, os 6 nomes base, os níveis base 1/3/5/8/12/18, os HP base
//   (240/720/1.500/3.200/7.200/18.000) e as coordenadas base vêm de
//   migrations/0048_world_monsters.sql (18 spawns: 6 por região, 3 regiões).
// - Energia 120, recuperação 300 s, custos, renascimentos e recompensas de
//   comida/madeira vêm de monster-hunt-policy.js (HUNT_RULES).
// - As 6 formas Anciãs (níveis 20/22/24/26/28/30, HP 30.000–360.000) e o teto
//   de 3 abates Anciãos/dia vêm de migrations/0059_monster_levels_30.sql e de
//   monster-hunt-marches.js — mas ATENÇÃO: as CHECKs de 0049 (cleared_level) e
//   de 0050 (level) ainda só aceitam os 6 níveis base, então nenhuma caçada
//   Anciã pode ser despachada nem assentada no D1 hoje. Ver
//   integration/monster-worker-block.txt (correção documentada, sem migração criada).
// - A diagonal canônica (12 entradas, uma por nível) é a única semeada no D1
//   hoje: 36 spawns (12 por região x 3 regiões). As outras 60 entradas são a
//   evolução de cada tipo ao longo da escada — desenho autoritativo, sem spawn
//   no D1 até decisão de jogo.
//
// O QUE É PROPOSTA (design deste catálogo, status: "proposta"):
// - As 60 entradas de evolução fora da diagonal (cada tipo em todos os 12
//   níveis), os HP/recompensas delas, os ATQ/DEF (ATQ = HP/20, DEF = HP/40,
//   só para a ficha — o servidor hoje só usa HP), as gemas, os fragmentos,
//   a pedra e a Essência de Monstro das recompensas Anciãs.
// - HP de evolução: HP(tipo, nível) = HPcanônico(nível) x (1 + (posto(tipo) -
//   posto(tipoCanônico(nível))) x 0,02 x (1 - 0,6 x (nível-1)/29)). A diagonal
//   tem fator 1 (valores exatos das migrações); fora dela o HP é distinto,
//   crescente dentro de cada tipo, e o Ápice (Draco Ancião nv 30, 360.000 HP)
//   continua sendo o maior HP do catálogo.
//
// ARTE (status honesto — nada fingido):
// - "em_producao": as 8 artes da auditoria. Os arquivos WebP originais
//   existem no pacote monstros-nivel-30/art/individual/, mas o diretório
//   assets/art/monsters/ NÃO existe no worktree — nenhum dos 8 está ligado.
//   Entram copiando os 8 arquivos para assets/art/monsters/ (ver plano em
//   MONSTER_ART_PLAN). Até lá, a UI usa o símbolo genérico de
//   assets/art/eldoria/monsters.svg (um por tipo) — ver world-monster-preview.js.
// - "planejada": as outras 64 entradas têm caminho de arte próprio e distinto,
//   mas o retrato ainda não foi produzido (16 folhas 2x2, ver MONSTER_ART_PLAN).
// - Nenhuma entrada tem artStatus "disponivel" neste head: nenhum arquivo de
//   arte de monstro existe dentro do worktree.
//
// REGRAS (funções puras neste módulo; o servidor nunca confia no cliente):
// - Energia: 120 no máximo, +1 a cada 300 s; custo por nível na tabela.
// - Desbloqueio: um nível por vez, na ordem da escada (derrotar o anterior).
// - Ancião (nível 20+): no máximo 3 abates por reino e por dia (dia em UTC).
// - Idempotência: o assentamento é o mesmo caminho de monster-hunt-marches.js
//   (dispatch_key + token + guarda de vitória); uma vitória credita uma vez.
// - Ápice vencível pelo exército final de referência: 3.250 cavaleiros
//   (poder 14, dano x4) com +100% de bônus dão 364.000 de dano > 360.000 HP.
// - Sem vendas: a caça não vende nada; gemas vêm só do jogo.


export const MONSTER_LADDER = Object.freeze([1, 3, 5, 8, 12, 18, 20, 22, 24, 26, 28, 30]);

export const MONSTER_ENERGY_MAX = 120;

export const MONSTER_ENERGY_RECOVERY_SECONDS = 300;

export const MONSTER_ELDER_DAILY_CAP = 3;

export const MONSTER_APEX_LEVEL = 30;

export const MONSTER_APEX_ID = "ember_drake_lv30";

export const MONSTER_TYPE_COUNT = 6;

export const MONSTER_ENTRY_COUNT = 72;

export const MONSTER_ART_STATUS = Object.freeze({ IN_PRODUCTION: "em_producao", PLANNED: "planejada", AVAILABLE: "disponivel" });

export const MONSTER_TYPES = Object.freeze([
 {
  "key": "ash_wolf",
  "name": "Lobo das Cinzas",
  "elderName": "Lobo Ancião das Cinzas",
  "element": "Cinza e brasa",
  "habitat": "Bosque das Cinzas, ao norte",
  "model3d": "ash_wolf",
  "description": "Matilha que caça na névoa de cinzas. O primeiro monstro que um reino enfrenta: 30 milicianos bastam.",
  "baseSpawn": {"spawnKey":"wolf_north","x":-12,"z":24},
  "elderSpawn": {"spawnKey":"wolf_elder_north","x":-30,"z":-20},
  "stages": [
   {"id": "ash_wolf_lv1", "typeKey": "ash_wolf", "name": "Lobo das Cinzas", "level": 1, "hp": 240, "attack": 12, "defense": 6, "energyCost": 10, "respawnSeconds": 120, "rewards": {"food": 180, "wood": 120, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "real", "canonical": true, "art": "/assets/art/monsters/lobo-das-cinzas.webp", "artStatus": "em_producao", "spawn": {"spawnKey": "wolf_north", "x": -12, "z": 24}
},
   {"id": "ash_wolf_lv3", "typeKey": "ash_wolf", "name": "Lobo de Brasa Fria", "level": 3, "hp": 706, "attack": 35, "defense": 18, "energyCost": 12, "respawnSeconds": 180, "rewards": {"food": 412, "wood": 275, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/lobo-de-brasa-fria.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "ash_wolf_lv5", "typeKey": "ash_wolf", "name": "Lobo da Névoa Cinzenta", "level": 5, "hp": 1445, "attack": 72, "defense": 36, "energyCost": 15, "respawnSeconds": 240, "rewards": {"food": 722, "wood": 482, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/lobo-da-nevoa-cinzenta.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "ash_wolf_lv8", "typeKey": "ash_wolf", "name": "Lobo Uivante das Brasas", "level": 8, "hp": 3036, "attack": 152, "defense": 76, "energyCost": 20, "respawnSeconds": 300, "rewards": {"food": 1138, "wood": 759, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "raro", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/lobo-uivante-das-brasas.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "ash_wolf_lv12", "typeKey": "ash_wolf", "name": "Lobo de Presas de Carvão", "level": 12, "hp": 6755, "attack": 338, "defense": 169, "energyCost": 25, "respawnSeconds": 420, "rewards": {"food": 1970, "wood": 1313, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "raro", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/lobo-de-presas-de-carvao.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "ash_wolf_lv18", "typeKey": "ash_wolf", "name": "Lobo Alfa das Cinzas", "level": 18, "hp": 16833, "attack": 842, "defense": 421, "energyCost": 30, "respawnSeconds": 600, "rewards": {"food": 3367, "wood": 2244, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "épico", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/lobo-alfa-das-cinzas.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "ash_wolf_lv20", "typeKey": "ash_wolf", "name": "Lobo Ancião das Cinzas", "level": 20, "hp": 30000, "attack": 1500, "defense": 750, "energyCost": 35, "respawnSeconds": 720, "rewards": {"food": 5600, "wood": 3700, "stone": 2000, "gems": 25, "heroFragments": 5, "monsterEssence": 1}, "rarity": "épico", "stage": "anciao", "status": "proposta", "canonical": true, "art": "/assets/art/monsters/lobo-anciao-das-cinzas.webp", "artStatus": "em_producao", "spawn": {"spawnKey": "wolf_elder_north", "x": -30, "z": -20}
},
   {"id": "ash_wolf_lv22", "typeKey": "ash_wolf", "name": "Lobo Ancião da Fuligem", "level": 22, "hp": 48446, "attack": 2422, "defense": 1211, "energyCost": 38, "respawnSeconds": 840, "rewards": {"food": 8602, "wood": 5734, "stone": 3460, "gems": 40, "heroFragments": 15, "monsterEssence": 2}, "rarity": "épico", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/lobo-anciao-da-fuligem.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "ash_wolf_lv24", "typeKey": "ash_wolf", "name": "Lobo Ancião do Véu Cinzento", "level": 24, "hp": 79302, "attack": 3965, "defense": 1983, "energyCost": 42, "respawnSeconds": 960, "rewards": {"food": 13217, "wood": 8811, "stone": 5874, "gems": 59, "heroFragments": 15, "monsterEssence": 3}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/lobo-anciao-do-veu-cinzento.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "ash_wolf_lv26", "typeKey": "ash_wolf", "name": "Lobo Ancião das Brasas Eternas", "level": 26, "hp": 130119, "attack": 6506, "defense": 3253, "energyCost": 46, "respawnSeconds": 1080, "rewards": {"food": 20392, "wood": 13594, "stone": 9710, "gems": 87, "heroFragments": 39, "monsterEssence": 4}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/lobo-anciao-das-brasas-eternas.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "ash_wolf_lv28", "typeKey": "ash_wolf", "name": "Lobo Ancião da Matilha Cinzenta", "level": 28, "hp": 213196, "attack": 10660, "defense": 5330, "energyCost": 50, "respawnSeconds": 1200, "rewards": {"food": 31352, "wood": 20934, "stone": 16400, "gems": 125, "heroFragments": 39, "monsterEssence": 5}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/lobo-anciao-da-matilha-cinzenta.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "ash_wolf_lv30", "typeKey": "ash_wolf", "name": "Lobo Ancião do Fim das Cinzas", "level": 30, "hp": 345600, "attack": 17280, "defense": 8640, "energyCost": 55, "respawnSeconds": 1440, "rewards": {"food": 48000, "wood": 32160, "stone": 26880, "gems": 192, "heroFragments": 62, "monsterEssence": 6}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/lobo-anciao-do-fim-das-cinzas.webp", "artStatus": "planejada", "spawn": null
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
  "baseSpawn": {"spawnKey":"boar_east","x":22,"z":-8},
  "elderSpawn": {"spawnKey":"boar_elder_east","x":30,"z":18},
  "stages": [
   {"id": "iron_boar_lv1", "typeKey": "iron_boar", "name": "Javali de Ferrugem", "level": 1, "hp": 245, "attack": 12, "defense": 6, "energyCost": 10, "respawnSeconds": 120, "rewards": {"food": 184, "wood": 122, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/javali-de-ferrugem.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "iron_boar_lv3", "typeKey": "iron_boar", "name": "Javali de Ferro", "level": 3, "hp": 720, "attack": 36, "defense": 18, "energyCost": 12, "respawnSeconds": 180, "rewards": {"food": 420, "wood": 280, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "real", "canonical": true, "art": "/assets/art/monsters/javali-de-ferro.webp", "artStatus": "em_producao", "spawn": {"spawnKey": "boar_east", "x": 22, "z": -8}
},
   {"id": "iron_boar_lv5", "typeKey": "iron_boar", "name": "Javali de Couraça Negra", "level": 5, "hp": 1472, "attack": 74, "defense": 37, "energyCost": 15, "respawnSeconds": 240, "rewards": {"food": 736, "wood": 491, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/javali-de-couraca-negra.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "iron_boar_lv8", "typeKey": "iron_boar", "name": "Javali de Presas em Brasa", "level": 8, "hp": 3091, "attack": 155, "defense": 77, "energyCost": 20, "respawnSeconds": 300, "rewards": {"food": 1159, "wood": 773, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "raro", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/javali-de-presas-em-brasa.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "iron_boar_lv12", "typeKey": "iron_boar", "name": "Javali de Ferro Ardente", "level": 12, "hp": 6866, "attack": 343, "defense": 172, "energyCost": 25, "respawnSeconds": 420, "rewards": {"food": 2003, "wood": 1335, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "raro", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/javali-de-ferro-ardente.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "iron_boar_lv18", "typeKey": "iron_boar", "name": "Javali Senhor da Planície", "level": 18, "hp": 17066, "attack": 853, "defense": 427, "energyCost": 30, "respawnSeconds": 600, "rewards": {"food": 3413, "wood": 2276, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "épico", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/javali-senhor-da-planicie.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "iron_boar_lv20", "typeKey": "iron_boar", "name": "Javali Ancião da Ferrugem", "level": 20, "hp": 30364, "attack": 1518, "defense": 759, "energyCost": 35, "respawnSeconds": 720, "rewards": {"food": 5668, "wood": 3745, "stone": 2024, "gems": 25, "heroFragments": 5, "monsterEssence": 1}, "rarity": "épico", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/javali-anciao-da-ferrugem.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "iron_boar_lv22", "typeKey": "iron_boar", "name": "Javali Ancião de Ferro", "level": 22, "hp": 49000, "attack": 2450, "defense": 1225, "energyCost": 38, "respawnSeconds": 840, "rewards": {"food": 8700, "wood": 5800, "stone": 3500, "gems": 40, "heroFragments": 15, "monsterEssence": 2}, "rarity": "épico", "stage": "anciao", "status": "proposta", "canonical": true, "art": "/assets/art/monsters/javali-anciao-de-ferro.webp", "artStatus": "planejada", "spawn": {"spawnKey": "boar_elder_east", "x": 30, "z": 18}
},
   {"id": "iron_boar_lv24", "typeKey": "iron_boar", "name": "Javali Ancião de Couraça Negra", "level": 24, "hp": 80151, "attack": 4008, "defense": 2004, "energyCost": 42, "respawnSeconds": 960, "rewards": {"food": 13358, "wood": 8906, "stone": 5937, "gems": 59, "heroFragments": 15, "monsterEssence": 3}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/javali-anciao-de-couraca-negra.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "iron_boar_lv26", "typeKey": "iron_boar", "name": "Javali Ancião das Presas de Aço", "level": 26, "hp": 131412, "attack": 6571, "defense": 3285, "energyCost": 46, "respawnSeconds": 1080, "rewards": {"food": 20594, "wood": 13730, "stone": 9807, "gems": 88, "heroFragments": 39, "monsterEssence": 4}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/javali-anciao-das-presas-de-aco.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "iron_boar_lv28", "typeKey": "iron_boar", "name": "Javali Ancião do Trovão de Ferro", "level": 28, "hp": 215147, "attack": 10757, "defense": 5379, "energyCost": 50, "respawnSeconds": 1200, "rewards": {"food": 31639, "wood": 21125, "stone": 16550, "gems": 127, "heroFragments": 39, "monsterEssence": 5}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/javali-anciao-do-trovao-de-ferro.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "iron_boar_lv30", "typeKey": "iron_boar", "name": "Javali Ancião da Forja Eterna", "level": 30, "hp": 348480, "attack": 17424, "defense": 8712, "energyCost": 55, "respawnSeconds": 1440, "rewards": {"food": 48400, "wood": 32428, "stone": 27104, "gems": 194, "heroFragments": 63, "monsterEssence": 6}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/javali-anciao-da-forja-eterna.webp", "artStatus": "planejada", "spawn": null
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
  "baseSpawn": {"spawnKey":"bear_west","x":-28,"z":2},
  "elderSpawn": {"spawnKey":"bear_elder_west","x":-8,"z":-38},
  "stages": [
   {"id": "frost_bear_lv1", "typeKey": "frost_bear", "name": "Urso da Neve", "level": 1, "hp": 250, "attack": 13, "defense": 6, "energyCost": 10, "respawnSeconds": 120, "rewards": {"food": 187, "wood": 125, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/urso-da-neve.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "frost_bear_lv3", "typeKey": "frost_bear", "name": "Urso de Gelo Partido", "level": 3, "hp": 734, "attack": 37, "defense": 18, "energyCost": 12, "respawnSeconds": 180, "rewards": {"food": 428, "wood": 285, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/urso-de-gelo-partido.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "frost_bear_lv5", "typeKey": "frost_bear", "name": "Urso da Geada", "level": 5, "hp": 1500, "attack": 75, "defense": 38, "energyCost": 15, "respawnSeconds": 240, "rewards": {"food": 750, "wood": 500, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "real", "canonical": true, "art": "/assets/art/monsters/urso-da-geada.webp", "artStatus": "em_producao", "spawn": {"spawnKey": "bear_west", "x": -28, "z": 2}
},
   {"id": "frost_bear_lv8", "typeKey": "frost_bear", "name": "Urso de Cristal de Gelo", "level": 8, "hp": 3145, "attack": 157, "defense": 79, "energyCost": 20, "respawnSeconds": 300, "rewards": {"food": 1179, "wood": 786, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "raro", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/urso-de-cristal-de-gelo.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "frost_bear_lv12", "typeKey": "frost_bear", "name": "Urso da Tempestade de Neve", "level": 12, "hp": 6978, "attack": 349, "defense": 174, "energyCost": 25, "respawnSeconds": 420, "rewards": {"food": 2035, "wood": 1357, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "raro", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/urso-da-tempestade-de-neve.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "frost_bear_lv18", "typeKey": "frost_bear", "name": "Urso Rei do Gelo", "level": 18, "hp": 17300, "attack": 865, "defense": 433, "energyCost": 30, "respawnSeconds": 600, "rewards": {"food": 3460, "wood": 2307, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "épico", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/urso-rei-do-gelo.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "frost_bear_lv20", "typeKey": "frost_bear", "name": "Urso Ancião da Nevasca", "level": 20, "hp": 30728, "attack": 1536, "defense": 768, "energyCost": 35, "respawnSeconds": 720, "rewards": {"food": 5736, "wood": 3790, "stone": 2049, "gems": 26, "heroFragments": 5, "monsterEssence": 1}, "rarity": "épico", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/urso-anciao-da-nevasca.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "frost_bear_lv22", "typeKey": "frost_bear", "name": "Urso Ancião do Gelo Partido", "level": 22, "hp": 49554, "attack": 2478, "defense": 1239, "energyCost": 38, "respawnSeconds": 840, "rewards": {"food": 8798, "wood": 5866, "stone": 3540, "gems": 40, "heroFragments": 15, "monsterEssence": 2}, "rarity": "épico", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/urso-anciao-do-gelo-partido.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "frost_bear_lv24", "typeKey": "frost_bear", "name": "Urso Ancião da Geada", "level": 24, "hp": 81000, "attack": 4050, "defense": 2025, "energyCost": 42, "respawnSeconds": 960, "rewards": {"food": 13500, "wood": 9000, "stone": 6000, "gems": 60, "heroFragments": 15, "monsterEssence": 3}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": true, "art": "/assets/art/monsters/urso-anciao-da-geada.webp", "artStatus": "planejada", "spawn": {"spawnKey": "bear_elder_west", "x": -8, "z": -38}
},
   {"id": "frost_bear_lv26", "typeKey": "frost_bear", "name": "Urso Ancião de Cristal Eterno", "level": 26, "hp": 132706, "attack": 6635, "defense": 3318, "energyCost": 46, "respawnSeconds": 1080, "rewards": {"food": 20797, "wood": 13865, "stone": 9903, "gems": 89, "heroFragments": 40, "monsterEssence": 4}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/urso-anciao-de-cristal-eterno.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "frost_bear_lv28", "typeKey": "frost_bear", "name": "Urso Ancião da Aurora Gélida", "level": 28, "hp": 217098, "attack": 10855, "defense": 5427, "energyCost": 50, "respawnSeconds": 1200, "rewards": {"food": 31926, "wood": 21317, "stone": 16700, "gems": 128, "heroFragments": 39, "monsterEssence": 5}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/urso-anciao-da-aurora-gelida.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "frost_bear_lv30", "typeKey": "frost_bear", "name": "Urso Ancião do Inverno Sem Fim", "level": 30, "hp": 351360, "attack": 17568, "defense": 8784, "energyCost": 55, "respawnSeconds": 1440, "rewards": {"food": 48800, "wood": 32696, "stone": 27328, "gems": 195, "heroFragments": 63, "monsterEssence": 6}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/urso-anciao-do-inverno-sem-fim.webp", "artStatus": "planejada", "spawn": null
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
  "baseSpawn": {"spawnKey":"wyrm_south","x":8,"z":-34},
  "elderSpawn": {"spawnKey":"wyrm_elder_south","x":40,"z":-22},
  "stages": [
   {"id": "marsh_wyrm_lv1", "typeKey": "marsh_wyrm", "name": "Serpe do Lodo", "level": 1, "hp": 254, "attack": 13, "defense": 6, "energyCost": 10, "respawnSeconds": 120, "rewards": {"food": 191, "wood": 127, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/serpe-do-lodo.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "marsh_wyrm_lv3", "typeKey": "marsh_wyrm", "name": "Serpe do Brejo", "level": 3, "hp": 748, "attack": 37, "defense": 19, "energyCost": 12, "respawnSeconds": 180, "rewards": {"food": 436, "wood": 291, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/serpe-do-brejo.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "marsh_wyrm_lv5", "typeKey": "marsh_wyrm", "name": "Serpe Venenosa do Pântano", "level": 5, "hp": 1528, "attack": 76, "defense": 38, "energyCost": 15, "respawnSeconds": 240, "rewards": {"food": 764, "wood": 509, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/serpe-venenosa-do-pantano.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "marsh_wyrm_lv8", "typeKey": "marsh_wyrm", "name": "Serpe do Pântano", "level": 8, "hp": 3200, "attack": 160, "defense": 80, "energyCost": 20, "respawnSeconds": 300, "rewards": {"food": 1200, "wood": 800, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "raro", "stage": "base", "status": "real", "canonical": true, "art": "/assets/art/monsters/serpe-do-pantano.webp", "artStatus": "em_producao", "spawn": {"spawnKey": "wyrm_south", "x": 8, "z": -34}
},
   {"id": "marsh_wyrm_lv12", "typeKey": "marsh_wyrm", "name": "Serpe de Escamas Musgosas", "level": 12, "hp": 7089, "attack": 354, "defense": 177, "energyCost": 25, "respawnSeconds": 420, "rewards": {"food": 2068, "wood": 1378, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "raro", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/serpe-de-escamas-musgosas.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "marsh_wyrm_lv18", "typeKey": "marsh_wyrm", "name": "Serpe Rainha do Pântano", "level": 18, "hp": 17533, "attack": 877, "defense": 438, "energyCost": 30, "respawnSeconds": 600, "rewards": {"food": 3507, "wood": 2338, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "épico", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/serpe-rainha-do-pantano.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "marsh_wyrm_lv20", "typeKey": "marsh_wyrm", "name": "Serpe Anciã do Lodo", "level": 20, "hp": 31092, "attack": 1555, "defense": 777, "energyCost": 35, "respawnSeconds": 720, "rewards": {"food": 5804, "wood": 3835, "stone": 2073, "gems": 26, "heroFragments": 5, "monsterEssence": 1}, "rarity": "épico", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/serpe-ancia-do-lodo.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "marsh_wyrm_lv22", "typeKey": "marsh_wyrm", "name": "Serpe Anciã do Brejo Profundo", "level": 22, "hp": 50108, "attack": 2505, "defense": 1253, "energyCost": 38, "respawnSeconds": 840, "rewards": {"food": 8897, "wood": 5931, "stone": 3579, "gems": 41, "heroFragments": 15, "monsterEssence": 2}, "rarity": "épico", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/serpe-ancia-do-brejo-profundo.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "marsh_wyrm_lv24", "typeKey": "marsh_wyrm", "name": "Serpe Anciã Venenosa", "level": 24, "hp": 81849, "attack": 4092, "defense": 2046, "energyCost": 42, "respawnSeconds": 960, "rewards": {"food": 13642, "wood": 9094, "stone": 6063, "gems": 61, "heroFragments": 15, "monsterEssence": 3}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/serpe-ancia-venenosa.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "marsh_wyrm_lv26", "typeKey": "marsh_wyrm", "name": "Serpe Anciã do Pântano", "level": 26, "hp": 134000, "attack": 6700, "defense": 3350, "energyCost": 46, "respawnSeconds": 1080, "rewards": {"food": 21000, "wood": 14000, "stone": 10000, "gems": 90, "heroFragments": 40, "monsterEssence": 4}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": true, "art": "/assets/art/monsters/serpe-ancia-do-pantano.webp", "artStatus": "planejada", "spawn": {"spawnKey": "wyrm_elder_south", "x": 40, "z": -22}
},
   {"id": "marsh_wyrm_lv28", "typeKey": "marsh_wyrm", "name": "Serpe Anciã de Escamas de Jade", "level": 28, "hp": 219049, "attack": 10952, "defense": 5476, "energyCost": 50, "respawnSeconds": 1200, "rewards": {"food": 32213, "wood": 21508, "stone": 16850, "gems": 129, "heroFragments": 40, "monsterEssence": 5}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/serpe-ancia-de-escamas-de-jade.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "marsh_wyrm_lv30", "typeKey": "marsh_wyrm", "name": "Serpe Anciã da Maré Venenosa", "level": 30, "hp": 354240, "attack": 17712, "defense": 8856, "energyCost": 55, "respawnSeconds": 1440, "rewards": {"food": 49200, "wood": 32964, "stone": 27552, "gems": 197, "heroFragments": 64, "monsterEssence": 6}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/serpe-ancia-da-mare-venenosa.webp", "artStatus": "planejada", "spawn": null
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
  "baseSpawn": {"spawnKey":"golem_north","x":3,"z":35},
  "elderSpawn": {"spawnKey":"golem_elder_north","x":-38,"z":28},
  "stages": [
   {"id": "stone_golem_lv1", "typeKey": "stone_golem", "name": "Guardião de Seixo", "level": 1, "hp": 259, "attack": 13, "defense": 6, "energyCost": 10, "respawnSeconds": 120, "rewards": {"food": 194, "wood": 130, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/guardiao-de-seixo.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "stone_golem_lv3", "typeKey": "stone_golem", "name": "Guardião de Rocha", "level": 3, "hp": 761, "attack": 38, "defense": 19, "energyCost": 12, "respawnSeconds": 180, "rewards": {"food": 444, "wood": 296, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/guardiao-de-rocha.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "stone_golem_lv5", "typeKey": "stone_golem", "name": "Guardião de Granito", "level": 5, "hp": 1555, "attack": 78, "defense": 39, "energyCost": 15, "respawnSeconds": 240, "rewards": {"food": 778, "wood": 518, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/guardiao-de-granito.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "stone_golem_lv8", "typeKey": "stone_golem", "name": "Guardião de Pedra Rachada", "level": 8, "hp": 3255, "attack": 163, "defense": 81, "energyCost": 20, "respawnSeconds": 300, "rewards": {"food": 1221, "wood": 814, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "raro", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/guardiao-de-pedra-rachada.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "stone_golem_lv12", "typeKey": "stone_golem", "name": "Guardião de Pedra", "level": 12, "hp": 7200, "attack": 360, "defense": 180, "energyCost": 25, "respawnSeconds": 420, "rewards": {"food": 2100, "wood": 1400, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "raro", "stage": "base", "status": "real", "canonical": true, "art": "/assets/art/monsters/guardiao-de-pedra.webp", "artStatus": "em_producao", "spawn": {"spawnKey": "golem_north", "x": 3, "z": 35}
},
   {"id": "stone_golem_lv18", "typeKey": "stone_golem", "name": "Guardião de Pedra Viva", "level": 18, "hp": 17767, "attack": 888, "defense": 444, "energyCost": 30, "respawnSeconds": 600, "rewards": {"food": 3553, "wood": 2369, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "épico", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/guardiao-de-pedra-viva.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "stone_golem_lv20", "typeKey": "stone_golem", "name": "Guardião Ancião de Seixo", "level": 20, "hp": 31457, "attack": 1573, "defense": 786, "energyCost": 35, "respawnSeconds": 720, "rewards": {"food": 5872, "wood": 3880, "stone": 2097, "gems": 26, "heroFragments": 5, "monsterEssence": 1}, "rarity": "épico", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/guardiao-anciao-de-seixo.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "stone_golem_lv22", "typeKey": "stone_golem", "name": "Guardião Ancião de Rocha", "level": 22, "hp": 50663, "attack": 2533, "defense": 1267, "energyCost": 38, "respawnSeconds": 840, "rewards": {"food": 8995, "wood": 5997, "stone": 3619, "gems": 41, "heroFragments": 16, "monsterEssence": 2}, "rarity": "épico", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/guardiao-anciao-de-rocha.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "stone_golem_lv24", "typeKey": "stone_golem", "name": "Guardião Ancião de Granito", "level": 24, "hp": 82698, "attack": 4135, "defense": 2067, "energyCost": 42, "respawnSeconds": 960, "rewards": {"food": 13783, "wood": 9189, "stone": 6126, "gems": 61, "heroFragments": 15, "monsterEssence": 3}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/guardiao-anciao-de-granito.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "stone_golem_lv26", "typeKey": "stone_golem", "name": "Guardião Ancião das Runas de Pedra", "level": 26, "hp": 135294, "attack": 6765, "defense": 3382, "energyCost": 46, "respawnSeconds": 1080, "rewards": {"food": 21203, "wood": 14135, "stone": 10097, "gems": 91, "heroFragments": 40, "monsterEssence": 4}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/guardiao-anciao-das-runas-de-pedra.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "stone_golem_lv28", "typeKey": "stone_golem", "name": "Guardião Ancião de Pedra", "level": 28, "hp": 221000, "attack": 11050, "defense": 5525, "energyCost": 50, "respawnSeconds": 1200, "rewards": {"food": 32500, "wood": 21700, "stone": 17000, "gems": 130, "heroFragments": 40, "monsterEssence": 5}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": true, "art": "/assets/art/monsters/guardiao-anciao-de-pedra.webp", "artStatus": "planejada", "spawn": {"spawnKey": "golem_elder_north", "x": -38, "z": 28}
},
   {"id": "stone_golem_lv30", "typeKey": "stone_golem", "name": "Guardião Ancião da Montanha Eterna", "level": 30, "hp": 357120, "attack": 17856, "defense": 8928, "energyCost": 55, "respawnSeconds": 1440, "rewards": {"food": 49600, "wood": 33232, "stone": 27776, "gems": 198, "heroFragments": 64, "monsterEssence": 6}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/guardiao-anciao-da-montanha-eterna.webp", "artStatus": "planejada", "spawn": null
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
  "baseSpawn": {"spawnKey":"drake_east","x":42,"z":6},
  "elderSpawn": {"spawnKey":"drake_elder_east","x":12,"z":40},
  "stages": [
   {"id": "ember_drake_lv1", "typeKey": "ember_drake", "name": "Draco de Faísca", "level": 1, "hp": 264, "attack": 13, "defense": 7, "energyCost": 10, "respawnSeconds": 120, "rewards": {"food": 198, "wood": 132, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/draco-de-faisca.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "ember_drake_lv3", "typeKey": "ember_drake", "name": "Draco de Brasa Jovem", "level": 3, "hp": 775, "attack": 39, "defense": 19, "energyCost": 12, "respawnSeconds": 180, "rewards": {"food": 452, "wood": 301, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/draco-de-brasa-jovem.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "ember_drake_lv5", "typeKey": "ember_drake", "name": "Draco de Asas de Fumaça", "level": 5, "hp": 1583, "attack": 79, "defense": 40, "energyCost": 15, "respawnSeconds": 240, "rewards": {"food": 791, "wood": 528, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/draco-de-asas-de-fumaca.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "ember_drake_lv8", "typeKey": "ember_drake", "name": "Draco de Escamas em Brasa", "level": 8, "hp": 3309, "attack": 165, "defense": 83, "energyCost": 20, "respawnSeconds": 300, "rewards": {"food": 1241, "wood": 827, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "raro", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/draco-de-escamas-em-brasa.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "ember_drake_lv12", "typeKey": "ember_drake", "name": "Draco do Fogo Crescente", "level": 12, "hp": 7311, "attack": 366, "defense": 183, "energyCost": 25, "respawnSeconds": 420, "rewards": {"food": 2132, "wood": 1422, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "raro", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/draco-do-fogo-crescente.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "ember_drake_lv18", "typeKey": "ember_drake", "name": "Draco das Brasas", "level": 18, "hp": 18000, "attack": 900, "defense": 450, "energyCost": 30, "respawnSeconds": 600, "rewards": {"food": 3600, "wood": 2400, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "épico", "stage": "base", "status": "real", "canonical": true, "art": "/assets/art/monsters/draco-das-brasas.webp", "artStatus": "em_producao", "spawn": {"spawnKey": "drake_east", "x": 42, "z": 6}
},
   {"id": "ember_drake_lv20", "typeKey": "ember_drake", "name": "Draco Ancião de Faísca", "level": 20, "hp": 31821, "attack": 1591, "defense": 796, "energyCost": 35, "respawnSeconds": 720, "rewards": {"food": 5940, "wood": 3925, "stone": 2121, "gems": 27, "heroFragments": 5, "monsterEssence": 1}, "rarity": "épico", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/draco-anciao-de-faisca.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "ember_drake_lv22", "typeKey": "ember_drake", "name": "Draco Ancião de Brasa Jovem", "level": 22, "hp": 51217, "attack": 2561, "defense": 1280, "energyCost": 38, "respawnSeconds": 840, "rewards": {"food": 9094, "wood": 6062, "stone": 3658, "gems": 42, "heroFragments": 16, "monsterEssence": 2}, "rarity": "épico", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/draco-anciao-de-brasa-jovem.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "ember_drake_lv24", "typeKey": "ember_drake", "name": "Draco Ancião de Asas de Fumaça", "level": 24, "hp": 83547, "attack": 4177, "defense": 2089, "energyCost": 42, "respawnSeconds": 960, "rewards": {"food": 13925, "wood": 9283, "stone": 6189, "gems": 62, "heroFragments": 15, "monsterEssence": 3}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/draco-anciao-de-asas-de-fumaca.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "ember_drake_lv26", "typeKey": "ember_drake", "name": "Draco Ancião do Fogo Crescente", "level": 26, "hp": 136588, "attack": 6829, "defense": 3415, "energyCost": 46, "respawnSeconds": 1080, "rewards": {"food": 21406, "wood": 14270, "stone": 10193, "gems": 92, "heroFragments": 41, "monsterEssence": 4}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/draco-anciao-do-fogo-crescente.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "ember_drake_lv28", "typeKey": "ember_drake", "name": "Draco Ancião da Caldeira", "level": 28, "hp": 222951, "attack": 11148, "defense": 5574, "energyCost": 50, "respawnSeconds": 1200, "rewards": {"food": 32787, "wood": 21892, "stone": 17150, "gems": 131, "heroFragments": 40, "monsterEssence": 5}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/draco-anciao-da-caldeira.webp", "artStatus": "planejada", "spawn": null
},
   {"id": "ember_drake_lv30", "typeKey": "ember_drake", "name": "Draco Ancião das Brasas", "level": 30, "hp": 360000, "attack": 18000, "defense": 9000, "energyCost": 55, "respawnSeconds": 1440, "rewards": {"food": 50000, "wood": 33500, "stone": 28000, "gems": 200, "heroFragments": 65, "monsterEssence": 6}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": true, "art": "/assets/art/monsters/draco-anciao-das-brasas.webp", "artStatus": "em_producao", "spawn": {"spawnKey": "drake_elder_east", "x": 12, "z": 40}
}
  ]
 }
]);

export const MONSTER_ENTRIES = Object.freeze([
 {"id": "ash_wolf_lv1", "typeKey": "ash_wolf", "name": "Lobo das Cinzas", "level": 1, "hp": 240, "attack": 12, "defense": 6, "energyCost": 10, "respawnSeconds": 120, "rewards": {"food": 180, "wood": 120, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "real", "canonical": true, "art": "/assets/art/monsters/lobo-das-cinzas.webp", "artStatus": "em_producao", "spawn": {"spawnKey": "wolf_north", "x": -12, "z": 24}
},
 {"id": "ash_wolf_lv3", "typeKey": "ash_wolf", "name": "Lobo de Brasa Fria", "level": 3, "hp": 706, "attack": 35, "defense": 18, "energyCost": 12, "respawnSeconds": 180, "rewards": {"food": 412, "wood": 275, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/lobo-de-brasa-fria.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "ash_wolf_lv5", "typeKey": "ash_wolf", "name": "Lobo da Névoa Cinzenta", "level": 5, "hp": 1445, "attack": 72, "defense": 36, "energyCost": 15, "respawnSeconds": 240, "rewards": {"food": 722, "wood": 482, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/lobo-da-nevoa-cinzenta.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "ash_wolf_lv8", "typeKey": "ash_wolf", "name": "Lobo Uivante das Brasas", "level": 8, "hp": 3036, "attack": 152, "defense": 76, "energyCost": 20, "respawnSeconds": 300, "rewards": {"food": 1138, "wood": 759, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "raro", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/lobo-uivante-das-brasas.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "ash_wolf_lv12", "typeKey": "ash_wolf", "name": "Lobo de Presas de Carvão", "level": 12, "hp": 6755, "attack": 338, "defense": 169, "energyCost": 25, "respawnSeconds": 420, "rewards": {"food": 1970, "wood": 1313, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "raro", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/lobo-de-presas-de-carvao.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "ash_wolf_lv18", "typeKey": "ash_wolf", "name": "Lobo Alfa das Cinzas", "level": 18, "hp": 16833, "attack": 842, "defense": 421, "energyCost": 30, "respawnSeconds": 600, "rewards": {"food": 3367, "wood": 2244, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "épico", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/lobo-alfa-das-cinzas.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "ash_wolf_lv20", "typeKey": "ash_wolf", "name": "Lobo Ancião das Cinzas", "level": 20, "hp": 30000, "attack": 1500, "defense": 750, "energyCost": 35, "respawnSeconds": 720, "rewards": {"food": 5600, "wood": 3700, "stone": 2000, "gems": 25, "heroFragments": 5, "monsterEssence": 1}, "rarity": "épico", "stage": "anciao", "status": "proposta", "canonical": true, "art": "/assets/art/monsters/lobo-anciao-das-cinzas.webp", "artStatus": "em_producao", "spawn": {"spawnKey": "wolf_elder_north", "x": -30, "z": -20}
},
 {"id": "ash_wolf_lv22", "typeKey": "ash_wolf", "name": "Lobo Ancião da Fuligem", "level": 22, "hp": 48446, "attack": 2422, "defense": 1211, "energyCost": 38, "respawnSeconds": 840, "rewards": {"food": 8602, "wood": 5734, "stone": 3460, "gems": 40, "heroFragments": 15, "monsterEssence": 2}, "rarity": "épico", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/lobo-anciao-da-fuligem.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "ash_wolf_lv24", "typeKey": "ash_wolf", "name": "Lobo Ancião do Véu Cinzento", "level": 24, "hp": 79302, "attack": 3965, "defense": 1983, "energyCost": 42, "respawnSeconds": 960, "rewards": {"food": 13217, "wood": 8811, "stone": 5874, "gems": 59, "heroFragments": 15, "monsterEssence": 3}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/lobo-anciao-do-veu-cinzento.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "ash_wolf_lv26", "typeKey": "ash_wolf", "name": "Lobo Ancião das Brasas Eternas", "level": 26, "hp": 130119, "attack": 6506, "defense": 3253, "energyCost": 46, "respawnSeconds": 1080, "rewards": {"food": 20392, "wood": 13594, "stone": 9710, "gems": 87, "heroFragments": 39, "monsterEssence": 4}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/lobo-anciao-das-brasas-eternas.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "ash_wolf_lv28", "typeKey": "ash_wolf", "name": "Lobo Ancião da Matilha Cinzenta", "level": 28, "hp": 213196, "attack": 10660, "defense": 5330, "energyCost": 50, "respawnSeconds": 1200, "rewards": {"food": 31352, "wood": 20934, "stone": 16400, "gems": 125, "heroFragments": 39, "monsterEssence": 5}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/lobo-anciao-da-matilha-cinzenta.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "ash_wolf_lv30", "typeKey": "ash_wolf", "name": "Lobo Ancião do Fim das Cinzas", "level": 30, "hp": 345600, "attack": 17280, "defense": 8640, "energyCost": 55, "respawnSeconds": 1440, "rewards": {"food": 48000, "wood": 32160, "stone": 26880, "gems": 192, "heroFragments": 62, "monsterEssence": 6}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/lobo-anciao-do-fim-das-cinzas.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "iron_boar_lv1", "typeKey": "iron_boar", "name": "Javali de Ferrugem", "level": 1, "hp": 245, "attack": 12, "defense": 6, "energyCost": 10, "respawnSeconds": 120, "rewards": {"food": 184, "wood": 122, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/javali-de-ferrugem.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "iron_boar_lv3", "typeKey": "iron_boar", "name": "Javali de Ferro", "level": 3, "hp": 720, "attack": 36, "defense": 18, "energyCost": 12, "respawnSeconds": 180, "rewards": {"food": 420, "wood": 280, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "real", "canonical": true, "art": "/assets/art/monsters/javali-de-ferro.webp", "artStatus": "em_producao", "spawn": {"spawnKey": "boar_east", "x": 22, "z": -8}
},
 {"id": "iron_boar_lv5", "typeKey": "iron_boar", "name": "Javali de Couraça Negra", "level": 5, "hp": 1472, "attack": 74, "defense": 37, "energyCost": 15, "respawnSeconds": 240, "rewards": {"food": 736, "wood": 491, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/javali-de-couraca-negra.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "iron_boar_lv8", "typeKey": "iron_boar", "name": "Javali de Presas em Brasa", "level": 8, "hp": 3091, "attack": 155, "defense": 77, "energyCost": 20, "respawnSeconds": 300, "rewards": {"food": 1159, "wood": 773, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "raro", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/javali-de-presas-em-brasa.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "iron_boar_lv12", "typeKey": "iron_boar", "name": "Javali de Ferro Ardente", "level": 12, "hp": 6866, "attack": 343, "defense": 172, "energyCost": 25, "respawnSeconds": 420, "rewards": {"food": 2003, "wood": 1335, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "raro", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/javali-de-ferro-ardente.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "iron_boar_lv18", "typeKey": "iron_boar", "name": "Javali Senhor da Planície", "level": 18, "hp": 17066, "attack": 853, "defense": 427, "energyCost": 30, "respawnSeconds": 600, "rewards": {"food": 3413, "wood": 2276, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "épico", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/javali-senhor-da-planicie.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "iron_boar_lv20", "typeKey": "iron_boar", "name": "Javali Ancião da Ferrugem", "level": 20, "hp": 30364, "attack": 1518, "defense": 759, "energyCost": 35, "respawnSeconds": 720, "rewards": {"food": 5668, "wood": 3745, "stone": 2024, "gems": 25, "heroFragments": 5, "monsterEssence": 1}, "rarity": "épico", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/javali-anciao-da-ferrugem.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "iron_boar_lv22", "typeKey": "iron_boar", "name": "Javali Ancião de Ferro", "level": 22, "hp": 49000, "attack": 2450, "defense": 1225, "energyCost": 38, "respawnSeconds": 840, "rewards": {"food": 8700, "wood": 5800, "stone": 3500, "gems": 40, "heroFragments": 15, "monsterEssence": 2}, "rarity": "épico", "stage": "anciao", "status": "proposta", "canonical": true, "art": "/assets/art/monsters/javali-anciao-de-ferro.webp", "artStatus": "planejada", "spawn": {"spawnKey": "boar_elder_east", "x": 30, "z": 18}
},
 {"id": "iron_boar_lv24", "typeKey": "iron_boar", "name": "Javali Ancião de Couraça Negra", "level": 24, "hp": 80151, "attack": 4008, "defense": 2004, "energyCost": 42, "respawnSeconds": 960, "rewards": {"food": 13358, "wood": 8906, "stone": 5937, "gems": 59, "heroFragments": 15, "monsterEssence": 3}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/javali-anciao-de-couraca-negra.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "iron_boar_lv26", "typeKey": "iron_boar", "name": "Javali Ancião das Presas de Aço", "level": 26, "hp": 131412, "attack": 6571, "defense": 3285, "energyCost": 46, "respawnSeconds": 1080, "rewards": {"food": 20594, "wood": 13730, "stone": 9807, "gems": 88, "heroFragments": 39, "monsterEssence": 4}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/javali-anciao-das-presas-de-aco.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "iron_boar_lv28", "typeKey": "iron_boar", "name": "Javali Ancião do Trovão de Ferro", "level": 28, "hp": 215147, "attack": 10757, "defense": 5379, "energyCost": 50, "respawnSeconds": 1200, "rewards": {"food": 31639, "wood": 21125, "stone": 16550, "gems": 127, "heroFragments": 39, "monsterEssence": 5}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/javali-anciao-do-trovao-de-ferro.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "iron_boar_lv30", "typeKey": "iron_boar", "name": "Javali Ancião da Forja Eterna", "level": 30, "hp": 348480, "attack": 17424, "defense": 8712, "energyCost": 55, "respawnSeconds": 1440, "rewards": {"food": 48400, "wood": 32428, "stone": 27104, "gems": 194, "heroFragments": 63, "monsterEssence": 6}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/javali-anciao-da-forja-eterna.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "frost_bear_lv1", "typeKey": "frost_bear", "name": "Urso da Neve", "level": 1, "hp": 250, "attack": 13, "defense": 6, "energyCost": 10, "respawnSeconds": 120, "rewards": {"food": 187, "wood": 125, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/urso-da-neve.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "frost_bear_lv3", "typeKey": "frost_bear", "name": "Urso de Gelo Partido", "level": 3, "hp": 734, "attack": 37, "defense": 18, "energyCost": 12, "respawnSeconds": 180, "rewards": {"food": 428, "wood": 285, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/urso-de-gelo-partido.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "frost_bear_lv5", "typeKey": "frost_bear", "name": "Urso da Geada", "level": 5, "hp": 1500, "attack": 75, "defense": 38, "energyCost": 15, "respawnSeconds": 240, "rewards": {"food": 750, "wood": 500, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "real", "canonical": true, "art": "/assets/art/monsters/urso-da-geada.webp", "artStatus": "em_producao", "spawn": {"spawnKey": "bear_west", "x": -28, "z": 2}
},
 {"id": "frost_bear_lv8", "typeKey": "frost_bear", "name": "Urso de Cristal de Gelo", "level": 8, "hp": 3145, "attack": 157, "defense": 79, "energyCost": 20, "respawnSeconds": 300, "rewards": {"food": 1179, "wood": 786, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "raro", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/urso-de-cristal-de-gelo.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "frost_bear_lv12", "typeKey": "frost_bear", "name": "Urso da Tempestade de Neve", "level": 12, "hp": 6978, "attack": 349, "defense": 174, "energyCost": 25, "respawnSeconds": 420, "rewards": {"food": 2035, "wood": 1357, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "raro", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/urso-da-tempestade-de-neve.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "frost_bear_lv18", "typeKey": "frost_bear", "name": "Urso Rei do Gelo", "level": 18, "hp": 17300, "attack": 865, "defense": 433, "energyCost": 30, "respawnSeconds": 600, "rewards": {"food": 3460, "wood": 2307, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "épico", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/urso-rei-do-gelo.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "frost_bear_lv20", "typeKey": "frost_bear", "name": "Urso Ancião da Nevasca", "level": 20, "hp": 30728, "attack": 1536, "defense": 768, "energyCost": 35, "respawnSeconds": 720, "rewards": {"food": 5736, "wood": 3790, "stone": 2049, "gems": 26, "heroFragments": 5, "monsterEssence": 1}, "rarity": "épico", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/urso-anciao-da-nevasca.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "frost_bear_lv22", "typeKey": "frost_bear", "name": "Urso Ancião do Gelo Partido", "level": 22, "hp": 49554, "attack": 2478, "defense": 1239, "energyCost": 38, "respawnSeconds": 840, "rewards": {"food": 8798, "wood": 5866, "stone": 3540, "gems": 40, "heroFragments": 15, "monsterEssence": 2}, "rarity": "épico", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/urso-anciao-do-gelo-partido.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "frost_bear_lv24", "typeKey": "frost_bear", "name": "Urso Ancião da Geada", "level": 24, "hp": 81000, "attack": 4050, "defense": 2025, "energyCost": 42, "respawnSeconds": 960, "rewards": {"food": 13500, "wood": 9000, "stone": 6000, "gems": 60, "heroFragments": 15, "monsterEssence": 3}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": true, "art": "/assets/art/monsters/urso-anciao-da-geada.webp", "artStatus": "planejada", "spawn": {"spawnKey": "bear_elder_west", "x": -8, "z": -38}
},
 {"id": "frost_bear_lv26", "typeKey": "frost_bear", "name": "Urso Ancião de Cristal Eterno", "level": 26, "hp": 132706, "attack": 6635, "defense": 3318, "energyCost": 46, "respawnSeconds": 1080, "rewards": {"food": 20797, "wood": 13865, "stone": 9903, "gems": 89, "heroFragments": 40, "monsterEssence": 4}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/urso-anciao-de-cristal-eterno.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "frost_bear_lv28", "typeKey": "frost_bear", "name": "Urso Ancião da Aurora Gélida", "level": 28, "hp": 217098, "attack": 10855, "defense": 5427, "energyCost": 50, "respawnSeconds": 1200, "rewards": {"food": 31926, "wood": 21317, "stone": 16700, "gems": 128, "heroFragments": 39, "monsterEssence": 5}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/urso-anciao-da-aurora-gelida.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "frost_bear_lv30", "typeKey": "frost_bear", "name": "Urso Ancião do Inverno Sem Fim", "level": 30, "hp": 351360, "attack": 17568, "defense": 8784, "energyCost": 55, "respawnSeconds": 1440, "rewards": {"food": 48800, "wood": 32696, "stone": 27328, "gems": 195, "heroFragments": 63, "monsterEssence": 6}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/urso-anciao-do-inverno-sem-fim.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "marsh_wyrm_lv1", "typeKey": "marsh_wyrm", "name": "Serpe do Lodo", "level": 1, "hp": 254, "attack": 13, "defense": 6, "energyCost": 10, "respawnSeconds": 120, "rewards": {"food": 191, "wood": 127, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/serpe-do-lodo.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "marsh_wyrm_lv3", "typeKey": "marsh_wyrm", "name": "Serpe do Brejo", "level": 3, "hp": 748, "attack": 37, "defense": 19, "energyCost": 12, "respawnSeconds": 180, "rewards": {"food": 436, "wood": 291, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/serpe-do-brejo.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "marsh_wyrm_lv5", "typeKey": "marsh_wyrm", "name": "Serpe Venenosa do Pântano", "level": 5, "hp": 1528, "attack": 76, "defense": 38, "energyCost": 15, "respawnSeconds": 240, "rewards": {"food": 764, "wood": 509, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/serpe-venenosa-do-pantano.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "marsh_wyrm_lv8", "typeKey": "marsh_wyrm", "name": "Serpe do Pântano", "level": 8, "hp": 3200, "attack": 160, "defense": 80, "energyCost": 20, "respawnSeconds": 300, "rewards": {"food": 1200, "wood": 800, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "raro", "stage": "base", "status": "real", "canonical": true, "art": "/assets/art/monsters/serpe-do-pantano.webp", "artStatus": "em_producao", "spawn": {"spawnKey": "wyrm_south", "x": 8, "z": -34}
},
 {"id": "marsh_wyrm_lv12", "typeKey": "marsh_wyrm", "name": "Serpe de Escamas Musgosas", "level": 12, "hp": 7089, "attack": 354, "defense": 177, "energyCost": 25, "respawnSeconds": 420, "rewards": {"food": 2068, "wood": 1378, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "raro", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/serpe-de-escamas-musgosas.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "marsh_wyrm_lv18", "typeKey": "marsh_wyrm", "name": "Serpe Rainha do Pântano", "level": 18, "hp": 17533, "attack": 877, "defense": 438, "energyCost": 30, "respawnSeconds": 600, "rewards": {"food": 3507, "wood": 2338, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "épico", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/serpe-rainha-do-pantano.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "marsh_wyrm_lv20", "typeKey": "marsh_wyrm", "name": "Serpe Anciã do Lodo", "level": 20, "hp": 31092, "attack": 1555, "defense": 777, "energyCost": 35, "respawnSeconds": 720, "rewards": {"food": 5804, "wood": 3835, "stone": 2073, "gems": 26, "heroFragments": 5, "monsterEssence": 1}, "rarity": "épico", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/serpe-ancia-do-lodo.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "marsh_wyrm_lv22", "typeKey": "marsh_wyrm", "name": "Serpe Anciã do Brejo Profundo", "level": 22, "hp": 50108, "attack": 2505, "defense": 1253, "energyCost": 38, "respawnSeconds": 840, "rewards": {"food": 8897, "wood": 5931, "stone": 3579, "gems": 41, "heroFragments": 15, "monsterEssence": 2}, "rarity": "épico", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/serpe-ancia-do-brejo-profundo.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "marsh_wyrm_lv24", "typeKey": "marsh_wyrm", "name": "Serpe Anciã Venenosa", "level": 24, "hp": 81849, "attack": 4092, "defense": 2046, "energyCost": 42, "respawnSeconds": 960, "rewards": {"food": 13642, "wood": 9094, "stone": 6063, "gems": 61, "heroFragments": 15, "monsterEssence": 3}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/serpe-ancia-venenosa.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "marsh_wyrm_lv26", "typeKey": "marsh_wyrm", "name": "Serpe Anciã do Pântano", "level": 26, "hp": 134000, "attack": 6700, "defense": 3350, "energyCost": 46, "respawnSeconds": 1080, "rewards": {"food": 21000, "wood": 14000, "stone": 10000, "gems": 90, "heroFragments": 40, "monsterEssence": 4}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": true, "art": "/assets/art/monsters/serpe-ancia-do-pantano.webp", "artStatus": "planejada", "spawn": {"spawnKey": "wyrm_elder_south", "x": 40, "z": -22}
},
 {"id": "marsh_wyrm_lv28", "typeKey": "marsh_wyrm", "name": "Serpe Anciã de Escamas de Jade", "level": 28, "hp": 219049, "attack": 10952, "defense": 5476, "energyCost": 50, "respawnSeconds": 1200, "rewards": {"food": 32213, "wood": 21508, "stone": 16850, "gems": 129, "heroFragments": 40, "monsterEssence": 5}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/serpe-ancia-de-escamas-de-jade.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "marsh_wyrm_lv30", "typeKey": "marsh_wyrm", "name": "Serpe Anciã da Maré Venenosa", "level": 30, "hp": 354240, "attack": 17712, "defense": 8856, "energyCost": 55, "respawnSeconds": 1440, "rewards": {"food": 49200, "wood": 32964, "stone": 27552, "gems": 197, "heroFragments": 64, "monsterEssence": 6}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/serpe-ancia-da-mare-venenosa.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "stone_golem_lv1", "typeKey": "stone_golem", "name": "Guardião de Seixo", "level": 1, "hp": 259, "attack": 13, "defense": 6, "energyCost": 10, "respawnSeconds": 120, "rewards": {"food": 194, "wood": 130, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/guardiao-de-seixo.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "stone_golem_lv3", "typeKey": "stone_golem", "name": "Guardião de Rocha", "level": 3, "hp": 761, "attack": 38, "defense": 19, "energyCost": 12, "respawnSeconds": 180, "rewards": {"food": 444, "wood": 296, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/guardiao-de-rocha.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "stone_golem_lv5", "typeKey": "stone_golem", "name": "Guardião de Granito", "level": 5, "hp": 1555, "attack": 78, "defense": 39, "energyCost": 15, "respawnSeconds": 240, "rewards": {"food": 778, "wood": 518, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/guardiao-de-granito.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "stone_golem_lv8", "typeKey": "stone_golem", "name": "Guardião de Pedra Rachada", "level": 8, "hp": 3255, "attack": 163, "defense": 81, "energyCost": 20, "respawnSeconds": 300, "rewards": {"food": 1221, "wood": 814, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "raro", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/guardiao-de-pedra-rachada.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "stone_golem_lv12", "typeKey": "stone_golem", "name": "Guardião de Pedra", "level": 12, "hp": 7200, "attack": 360, "defense": 180, "energyCost": 25, "respawnSeconds": 420, "rewards": {"food": 2100, "wood": 1400, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "raro", "stage": "base", "status": "real", "canonical": true, "art": "/assets/art/monsters/guardiao-de-pedra.webp", "artStatus": "em_producao", "spawn": {"spawnKey": "golem_north", "x": 3, "z": 35}
},
 {"id": "stone_golem_lv18", "typeKey": "stone_golem", "name": "Guardião de Pedra Viva", "level": 18, "hp": 17767, "attack": 888, "defense": 444, "energyCost": 30, "respawnSeconds": 600, "rewards": {"food": 3553, "wood": 2369, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "épico", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/guardiao-de-pedra-viva.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "stone_golem_lv20", "typeKey": "stone_golem", "name": "Guardião Ancião de Seixo", "level": 20, "hp": 31457, "attack": 1573, "defense": 786, "energyCost": 35, "respawnSeconds": 720, "rewards": {"food": 5872, "wood": 3880, "stone": 2097, "gems": 26, "heroFragments": 5, "monsterEssence": 1}, "rarity": "épico", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/guardiao-anciao-de-seixo.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "stone_golem_lv22", "typeKey": "stone_golem", "name": "Guardião Ancião de Rocha", "level": 22, "hp": 50663, "attack": 2533, "defense": 1267, "energyCost": 38, "respawnSeconds": 840, "rewards": {"food": 8995, "wood": 5997, "stone": 3619, "gems": 41, "heroFragments": 16, "monsterEssence": 2}, "rarity": "épico", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/guardiao-anciao-de-rocha.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "stone_golem_lv24", "typeKey": "stone_golem", "name": "Guardião Ancião de Granito", "level": 24, "hp": 82698, "attack": 4135, "defense": 2067, "energyCost": 42, "respawnSeconds": 960, "rewards": {"food": 13783, "wood": 9189, "stone": 6126, "gems": 61, "heroFragments": 15, "monsterEssence": 3}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/guardiao-anciao-de-granito.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "stone_golem_lv26", "typeKey": "stone_golem", "name": "Guardião Ancião das Runas de Pedra", "level": 26, "hp": 135294, "attack": 6765, "defense": 3382, "energyCost": 46, "respawnSeconds": 1080, "rewards": {"food": 21203, "wood": 14135, "stone": 10097, "gems": 91, "heroFragments": 40, "monsterEssence": 4}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/guardiao-anciao-das-runas-de-pedra.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "stone_golem_lv28", "typeKey": "stone_golem", "name": "Guardião Ancião de Pedra", "level": 28, "hp": 221000, "attack": 11050, "defense": 5525, "energyCost": 50, "respawnSeconds": 1200, "rewards": {"food": 32500, "wood": 21700, "stone": 17000, "gems": 130, "heroFragments": 40, "monsterEssence": 5}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": true, "art": "/assets/art/monsters/guardiao-anciao-de-pedra.webp", "artStatus": "planejada", "spawn": {"spawnKey": "golem_elder_north", "x": -38, "z": 28}
},
 {"id": "stone_golem_lv30", "typeKey": "stone_golem", "name": "Guardião Ancião da Montanha Eterna", "level": 30, "hp": 357120, "attack": 17856, "defense": 8928, "energyCost": 55, "respawnSeconds": 1440, "rewards": {"food": 49600, "wood": 33232, "stone": 27776, "gems": 198, "heroFragments": 64, "monsterEssence": 6}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/guardiao-anciao-da-montanha-eterna.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "ember_drake_lv1", "typeKey": "ember_drake", "name": "Draco de Faísca", "level": 1, "hp": 264, "attack": 13, "defense": 7, "energyCost": 10, "respawnSeconds": 120, "rewards": {"food": 198, "wood": 132, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/draco-de-faisca.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "ember_drake_lv3", "typeKey": "ember_drake", "name": "Draco de Brasa Jovem", "level": 3, "hp": 775, "attack": 39, "defense": 19, "energyCost": 12, "respawnSeconds": 180, "rewards": {"food": 452, "wood": 301, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/draco-de-brasa-jovem.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "ember_drake_lv5", "typeKey": "ember_drake", "name": "Draco de Asas de Fumaça", "level": 5, "hp": 1583, "attack": 79, "defense": 40, "energyCost": 15, "respawnSeconds": 240, "rewards": {"food": 791, "wood": 528, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "comum", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/draco-de-asas-de-fumaca.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "ember_drake_lv8", "typeKey": "ember_drake", "name": "Draco de Escamas em Brasa", "level": 8, "hp": 3309, "attack": 165, "defense": 83, "energyCost": 20, "respawnSeconds": 300, "rewards": {"food": 1241, "wood": 827, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "raro", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/draco-de-escamas-em-brasa.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "ember_drake_lv12", "typeKey": "ember_drake", "name": "Draco do Fogo Crescente", "level": 12, "hp": 7311, "attack": 366, "defense": 183, "energyCost": 25, "respawnSeconds": 420, "rewards": {"food": 2132, "wood": 1422, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "raro", "stage": "base", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/draco-do-fogo-crescente.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "ember_drake_lv18", "typeKey": "ember_drake", "name": "Draco das Brasas", "level": 18, "hp": 18000, "attack": 900, "defense": 450, "energyCost": 30, "respawnSeconds": 600, "rewards": {"food": 3600, "wood": 2400, "stone": 0, "gems": 0, "heroFragments": 0, "monsterEssence": 0}, "rarity": "épico", "stage": "base", "status": "real", "canonical": true, "art": "/assets/art/monsters/draco-das-brasas.webp", "artStatus": "em_producao", "spawn": {"spawnKey": "drake_east", "x": 42, "z": 6}
},
 {"id": "ember_drake_lv20", "typeKey": "ember_drake", "name": "Draco Ancião de Faísca", "level": 20, "hp": 31821, "attack": 1591, "defense": 796, "energyCost": 35, "respawnSeconds": 720, "rewards": {"food": 5940, "wood": 3925, "stone": 2121, "gems": 27, "heroFragments": 5, "monsterEssence": 1}, "rarity": "épico", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/draco-anciao-de-faisca.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "ember_drake_lv22", "typeKey": "ember_drake", "name": "Draco Ancião de Brasa Jovem", "level": 22, "hp": 51217, "attack": 2561, "defense": 1280, "energyCost": 38, "respawnSeconds": 840, "rewards": {"food": 9094, "wood": 6062, "stone": 3658, "gems": 42, "heroFragments": 16, "monsterEssence": 2}, "rarity": "épico", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/draco-anciao-de-brasa-jovem.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "ember_drake_lv24", "typeKey": "ember_drake", "name": "Draco Ancião de Asas de Fumaça", "level": 24, "hp": 83547, "attack": 4177, "defense": 2089, "energyCost": 42, "respawnSeconds": 960, "rewards": {"food": 13925, "wood": 9283, "stone": 6189, "gems": 62, "heroFragments": 15, "monsterEssence": 3}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/draco-anciao-de-asas-de-fumaca.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "ember_drake_lv26", "typeKey": "ember_drake", "name": "Draco Ancião do Fogo Crescente", "level": 26, "hp": 136588, "attack": 6829, "defense": 3415, "energyCost": 46, "respawnSeconds": 1080, "rewards": {"food": 21406, "wood": 14270, "stone": 10193, "gems": 92, "heroFragments": 41, "monsterEssence": 4}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/draco-anciao-do-fogo-crescente.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "ember_drake_lv28", "typeKey": "ember_drake", "name": "Draco Ancião da Caldeira", "level": 28, "hp": 222951, "attack": 11148, "defense": 5574, "energyCost": 50, "respawnSeconds": 1200, "rewards": {"food": 32787, "wood": 21892, "stone": 17150, "gems": 131, "heroFragments": 40, "monsterEssence": 5}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": false, "art": "/assets/art/monsters/draco-anciao-da-caldeira.webp", "artStatus": "planejada", "spawn": null
},
 {"id": "ember_drake_lv30", "typeKey": "ember_drake", "name": "Draco Ancião das Brasas", "level": 30, "hp": 360000, "attack": 18000, "defense": 9000, "energyCost": 55, "respawnSeconds": 1440, "rewards": {"food": 50000, "wood": 33500, "stone": 28000, "gems": 200, "heroFragments": 65, "monsterEssence": 6}, "rarity": "lendário", "stage": "anciao", "status": "proposta", "canonical": true, "art": "/assets/art/monsters/draco-anciao-das-brasas.webp", "artStatus": "em_producao", "spawn": {"spawnKey": "drake_elder_east", "x": 12, "z": 40}
}
]);

export const MONSTER_BY_ID = Object.freeze(Object.fromEntries(MONSTER_ENTRIES.map((e) => [e.id, e])));

export const MONSTER_BY_LEVEL = Object.freeze(Object.fromEntries(MONSTER_LADDER.map((level) => [level, Object.freeze(MONSTER_ENTRIES.filter((e) => e.level === level))])));

// As 8 artes sem arquivo no worktree (auditoria 08/12/2026, seção 3):
// os 6 retratos base + os 2 retratos Anciãos que existem no pacote.
// Diretório assets/art/monsters/ inexistente; 0 dos 8 arquivos no worktree.
export const MONSTER_ART_IN_PRODUCTION = Object.freeze(["/assets/art/monsters/lobo-das-cinzas.webp", "/assets/art/monsters/lobo-anciao-das-cinzas.webp", "/assets/art/monsters/javali-de-ferro.webp", "/assets/art/monsters/urso-da-geada.webp", "/assets/art/monsters/serpe-do-pantano.webp", "/assets/art/monsters/guardiao-de-pedra.webp", "/assets/art/monsters/draco-das-brasas.webp", "/assets/art/monsters/draco-anciao-das-brasas.webp"]);

export const MONSTER_ART_PLAN = Object.freeze({
 // Passo 1 — ligar as 8 (arte original pronta em staging, fora do worktree):
 // copiar monstros-nivel-30/art/individual/*.webp para assets/art/monsters/
 // e conferir com o teste tests/monster-catalog-evolution.test.js. Nada de
 // renomear: os nomes já são izzy/monstro, sem COK/mod e sem texto na imagem.
 inProduction: Object.freeze([{"art":"/assets/art/monsters/lobo-das-cinzas.webp","monster":"Lobo das Cinzas","staging":"monstros-nivel-30/art/individual/lobo-das-cinzas.webp"}, {"art":"/assets/art/monsters/lobo-anciao-das-cinzas.webp","monster":"Lobo Ancião das Cinzas","staging":"monstros-nivel-30/art/individual/lobo-anciao-das-cinzas.webp"}, {"art":"/assets/art/monsters/javali-de-ferro.webp","monster":"Javali de Ferro","staging":"monstros-nivel-30/art/individual/javali-de-ferro.webp"}, {"art":"/assets/art/monsters/urso-da-geada.webp","monster":"Urso da Geada","staging":"monstros-nivel-30/art/individual/urso-da-geada.webp"}, {"art":"/assets/art/monsters/serpe-do-pantano.webp","monster":"Serpe do Pântano","staging":"monstros-nivel-30/art/individual/serpe-do-pantano.webp"}, {"art":"/assets/art/monsters/guardiao-de-pedra.webp","monster":"Guardião de Pedra","staging":"monstros-nivel-30/art/individual/guardiao-de-pedra.webp"}, {"art":"/assets/art/monsters/draco-das-brasas.webp","monster":"Draco das Brasas","staging":"monstros-nivel-30/art/individual/draco-das-brasas.webp"}, {"art":"/assets/art/monsters/draco-anciao-das-brasas.webp","monster":"Draco Ancião das Brasas","staging":"monstros-nivel-30/art/individual/draco-anciao-das-brasas.webp"}]),
 // Passo 2 — produzir as 64 planejadas, em arte original no mesmo padrão
 // (retrato WebP q90, criatura inteira no quadro, sem texto, sem COK/mod):
 // 16 folhas 2x2, uma por tipo por faixa de nível. Prioridade: os 4 Anciãos
 // canônicos sem retrato individual (Javali, Urso, Serpe e Guardião Anciãos),
 // depois as evoluções base, depois as evoluções Anciãs restantes.
 plannedSheets: 16,
 plannedCount: 64,
 priority: Object.freeze(["Javali Ancião de Ferro", "Urso Ancião da Geada", "Serpe Anciã do Pântano", "Guardião Ancião de Pedra"]),
});


// ---- Funções puras e autoritativas (sem I/O, sem estado, sem aleatoriedade) ----
export function monsterType(key) {
  return MONSTER_TYPES.find((t) => t.key === key) || null;
}
export function monsterEntry(typeKey, level) {
  if (typeof typeKey !== "string" || !Number.isSafeInteger(level)) return null;
  return MONSTER_BY_ID[typeKey + "_lv" + level] || null;
}
export function monsterEntriesAtLevel(level) {
  if (!Number.isSafeInteger(level) || !Object.hasOwn(MONSTER_BY_LEVEL, level)) return [];
  return MONSTER_BY_LEVEL[level];
}
export function monsterEvolution(typeKey) {
  const type = monsterType(typeKey);
  return type ? type.stages : [];
}
export function monsterApex() {
  return MONSTER_BY_ID[MONSTER_APEX_ID];
}
export function isElderLevel(level) {
  return Number.isSafeInteger(level) && level >= 20 && MONSTER_LADDER.includes(level);
}
export function isElderEntry(entry) {
  return Boolean(entry) && entry.stage === "anciao";
}
export function isApexEntry(entry) {
  return Boolean(entry) && entry.id === MONSTER_APEX_ID;
}
export function monsterHpAtLevel(typeKey, level) {
  const entry = monsterEntry(typeKey, level);
  return entry ? entry.hp : null;
}
export function monsterRewardsAtLevel(typeKey, level) {
  const entry = monsterEntry(typeKey, level);
  return entry ? entry.rewards : null;
}
export function monsterArtForEntry(entry) {
  if (!entry || typeof entry.art !== "string") return null;
  return { path: entry.art, status: entry.artStatus };
}
// Entrada canônica do nível: a única semeada no D1 naquele nível (a diagonal).
// Preserva o comportamento do catálogo anterior (12 entradas, uma por nível).
export function monsterStageAtLevel(level) {
  for (const t of MONSTER_TYPES)
    for (const s of t.stages)
      if (s.level === level && s.canonical) return { type: t, stage: s };
  return null;
}
export function monsterRewardsForLevel(level) {
  const hit = monsterStageAtLevel(level);
  return hit ? hit.stage.rewards : null;
}
// Teto anti-fazenda: abates Anciãos restantes hoje (0..3). Puro: recebe o
// contador do dia (monster_hunt_daily.elder_kills) e devolve o restante.
export function elderKillsRemaining(elderKillsToday) {
  if (!Number.isSafeInteger(elderKillsToday) || elderKillsToday < 0) return null;
  return Math.max(0, MONSTER_ELDER_DAILY_CAP - elderKillsToday);
}
export function elderHuntAllowed(elderKillsToday) {
  const remaining = elderKillsRemaining(elderKillsToday);
  return remaining !== null && remaining > 0;
}
// Totais do dia se um reino abater os 6 Anciãos canônicos (teto de 3/dia
// impede os 6 no mesmo dia; o total é o teto teórico da escada, não do dia).
export function elderLadderTotals() {
  const elders = MONSTER_ENTRIES.filter((e) => e.canonical && e.stage === "anciao");
  const sum = (key) => elders.reduce((total, e) => total + e.rewards[key], 0);
  return Object.freeze({
    gems: sum("gems"), food: sum("food"), wood: sum("wood"), stone: sum("stone"),
    heroFragments: sum("heroFragments"), monsterEssence: sum("monsterEssence"),
    energy: elders.reduce((total, e) => total + e.energyCost, 0),
  });
}
// Dano do exército final de referência contra o Ápice (mesma regra do
// servidor: poder da tropa x4 por unidade, bônus de herói/dragão até +100%).
export function apexReferenceDamage({ knights = 3250, knightPower = 14, bonusPercent = 100 } = {}) {
  if (![knights, knightPower, bonusPercent].every(Number.isFinite)) return null;
  if (knights < 0 || knightPower <= 0 || bonusPercent < 0 || bonusPercent > 100) return null;
  return Math.floor(knights * knightPower * 4 * (1 + bonusPercent / 100));
}
export function apexBeatableByReferenceArmy() {
  return apexReferenceDamage() >= monsterApex().hp;
}
// Autoverificação pura do catálogo (o teste a executa; o servidor pode
// chamá-la no boot e recusar subir com catálogo inconsistente).
export function validateMonsterCatalog() {
  const violations = [];
  if (MONSTER_ENTRIES.length !== 72) violations.push("MONSTER_ENTRIES.length=" + MONSTER_ENTRIES.length + " (esperado 72)");
  const names = new Set(MONSTER_ENTRIES.map((e) => e.name));
  if (names.size !== 72) violations.push("nomes repetidos no catálogo");
  const hps = new Set(MONSTER_ENTRIES.map((e) => e.hp));
  if (hps.size !== 72) violations.push("HPs repetidos no catálogo");
  const arts = new Set(MONSTER_ENTRIES.map((e) => e.art));
  if (arts.size !== 72) violations.push("caminhos de arte repetidos no catálogo");
  for (const type of MONSTER_TYPES) {
    if (type.stages.length !== 12) violations.push(type.key + ": " + type.stages.length + " estágios (esperado 12)");
    for (let i = 1; i < type.stages.length; i++)
      if (type.stages[i].hp <= type.stages[i - 1].hp) violations.push(type.key + ": HP não crescente no nível " + type.stages[i].level);
  }
  for (const level of MONSTER_LADDER) {
    const atLevel = monsterEntriesAtLevel(level);
    if (atLevel.length !== 6) violations.push("nível " + level + ": " + atLevel.length + " entradas (esperado 6)");
    if (atLevel.filter((e) => e.canonical).length !== 1) violations.push("nível " + level + ": sem entrada canônica única");
  }
  const apex = monsterApex();
  if (apex.hp !== 360000) violations.push("Ápice com HP " + apex.hp + " (esperado 360000)");
  if (Math.max(...MONSTER_ENTRIES.map((e) => e.hp)) !== 360000) violations.push("Ápice não é o maior HP do catálogo");
  for (const e of MONSTER_ENTRIES) {
    if (e.attack !== Math.round(e.hp / 20) || e.defense !== Math.round(e.hp / 40)) violations.push(e.id + ": ATQ/DEF fora da regra HP/20 e HP/40");
    if (e.level < 20 && (e.rewards.stone || e.rewards.gems || e.rewards.heroFragments || e.rewards.monsterEssence)) violations.push(e.id + ": estágio base com recompensa Anciã");
    if (e.artStatus !== "em_producao" && e.artStatus !== "planejada" && e.artStatus !== "disponivel") violations.push(e.id + ": artStatus inválido");
  }
  if (MONSTER_ART_IN_PRODUCTION.length !== 8) violations.push("MONSTER_ART_IN_PRODUCTION.length=" + MONSTER_ART_IN_PRODUCTION.length + " (esperado 8)");
  if (!apexBeatableByReferenceArmy()) violations.push("Ápice não vencível pelo exército final de referência");
  return violations;
}

