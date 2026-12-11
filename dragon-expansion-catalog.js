// Catálogo expandido de design: os 20 dragões do pacote do Jorge (DRG_01..20)
// no Clash of Izzy Oficial, mapeados contra os 9 dragões canônicos jogáveis
// de dragon-catalog.js — sem duplicar sistema.
//
// Regras honestas desta entrega:
// - Os 9 canônicos continuam sendo a coleção jogável (arte pintada, bônus
//   aplicados, passiva elemental aplicada). Nove dos 20 têm correspondência
//   por elemento/papel com um canônico (canonicalKey); os outros 11 são
//   expansão futura rotulada. Em 10/12/2026 os 11 de expansão ganharam
//   arte pintada própria enviada por Jorge (mapeada por elemento abaixo);
//   os 9 correspondentes exibem a arte do dragão jogável correspondente,
//   rotulada como tal — nenhuma arte é fingida como retrato de outro.
// - Os % do GDD (15-100%, habilidades de 140-320% de dano, suprema) estouram
//   o teto real DRAGON_BONUS_CAP=5,5%. Aqui eles aparecem em duas colunas:
//   gddPercent (proposta original) e normalizedPercent (escala proporcional
//   ancorada em 48% -> 5,5%, com teto duro de 5,5%). Nada disso é poder
//   aplicado: habilidade ativa/passiva/suprema e matriz elemental são
//   proposta aguardando homologação. A passiva aplicada continua sendo a
//   elemental de dragon-catalog.js (marcos 20/50/80).
// - Estados do pacote: Marchando (configuração de ataque) x Guarnecido na
//   Muralha (configuração de defesa), 1 na muralha e 1 por fila de marcha.
//   Hoje o servidor aplica o estado Marchando: o dragão equipado é congelado
//   no snapshot da marcha (march-dragon.js) e os % canônicos valem na
//   liquidação. Não existe liquidação de defesa de cidade que consuma um
//   dragão defensor, então o estado Guarnecido é desenho rotulado
//   "aguardando servidor de defesa de cidade" — % exibidos, não aplicados.
// - Economia valorizada: custo de desbloqueio proposto em recursos escassos
//   coerentes com os atuais (azul ~9-10 mil de comida, roxo ~22-24 mil),
//   sem ouro ilimitado e sem Pix/VIP/cobrança. Upgrade segue a política
//   atual dragonUpgradeCost (recursos por nível).
import { DRAGON_BY_KEY, DRAGON_BONUS_CAP, getDragonCombatBonuses } from "./dragon-catalog.js";

// Âncora da normalização: o maior bônus ofensivo de tropa do GDD
// (Valkor, +48% de ataque da cavalaria) vira o teto real de 5,5%.
export const DRAGON_EXPANSION_GDD_ANCHOR_PERCENT = 48;
export function normalizeGddPercent(gddPercent) {
  const value = Number(gddPercent);
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(DRAGON_BONUS_CAP, Number((value * DRAGON_BONUS_CAP / DRAGON_EXPANSION_GDD_ANCHOR_PERCENT).toFixed(2)));
}

// Custo de desbloqueio PROPOSTO para a expansão futura, por raridade do
// pacote, na mesma ordem de grandeza dos custos canônicos atuais.
export const DRAGON_EXPANSION_UNLOCK_COSTS = Object.freeze({
  "Raro": Object.freeze({ food: 12000, wood: 9000, stone: 7000, gold: 4000, castle: 6 }),
  "Épico": Object.freeze({ food: 28000, wood: 22000, stone: 19000, gold: 11000, castle: 14 }),
  "Lendário": Object.freeze({ food: 48000, wood: 38000, stone: 32000, gold: 19000, castle: 19 }),
  "Mítico": Object.freeze({ food: 85000, wood: 68000, stone: 57000, gold: 34000, castle: 25 }),
});

// Matriz elemental do GDD: proposta aguardando homologação, sem efeito aplicado.
export const DRAGON_ELEMENTAL_MATRIX_PROPOSAL = Object.freeze({
  status: "proposta_aguardando_homologacao",
  damageBonusGddPercent: 15,
  rules: Object.freeze([
    "Fogo forte contra Natureza/Gelo, fraco contra Água",
    "Gelo forte contra Vento/Natureza, fraco contra Fogo",
    "Raio forte contra Água/Metal, fraco contra Terra",
    "Natureza forte contra Terra/Água, fraca contra Fogo/Veneno",
    "Terra forte contra Raio/Fogo, fraca contra Natureza/Água",
    "Água forte contra Fogo/Terra, fraca contra Raio/Natureza",
    "Vento forte contra Terra/Veneno, fraco contra Gelo",
    "Luz e Trevas causam dano mútuo aumentado entre si",
    "Cósmico/Caos neutros contra elementos básicos; bônus contra raridades inferiores",
  ]),
});


// Arte pintada própria dos 11 dragões de expansão futura (pacote de Jorge,
// 10/12/2026), mapeada por elemento/identidade. Os 9 correspondentes usam
// a arte do canônico jogável (DRAGON_BY_KEY[key].art), rotulada na tela.
export const DRAGON_EXPANSION_PORTRAIT_ART = Object.freeze({
  DRG_04: "/assets/art/dragons/izzy-dragao-sylvanus-esmeralda.webp", // Sylvanus · Natureza · floresta verde
  DRG_09: "/assets/art/dragons/izzy-dragao-leviathan-perola.webp", // Leviathan · Água · pérola branco submerso
  DRG_10: "/assets/art/dragons/izzy-dragao-ferrum-bronze.webp", // Ferrum · Metal/Arcano · steampunk bronze
  DRG_11: "/assets/art/dragons/izzy-dragao-vipera-rosa.webp", // Vipera · Veneno · rosa (beleza enganosa)
  DRG_12: "/assets/art/dragons/izzy-dragao-chronos-dourado.webp", // Chronos · Tempo/Cósmico · chinês dourado recortado sem caligrafia
  DRG_13: "/assets/art/dragons/izzy-dragao-drakonis-prata.webp", // Drakonis · Sangue/Fogo · cavaleiro prata em batalha
  DRG_14: "/assets/art/dragons/izzy-dragao-crystallis-prisma.webp", // Crystallis · Cristal/Arcano · arco-íris prismático
  DRG_15: "/assets/art/dragons/izzy-dragao-fenriris-gelo.webp", // Fenriris · Gelo/Fera · gelo azul
  DRG_17: "/assets/art/dragons/izzy-dragao-nyx-sombra.webp", // Nyx · Psíquico/Sombra · sombra negro
  DRG_18: "/assets/art/dragons/izzy-dragao-brimstone-fogo.webp", // Brimstone · Fogo/Veneno · fogo vermelho
  DRG_20: "/assets/art/dragons/izzy-dragao-ragnarok-cosmico.webp", // Ragnarok · Caos · cósmico roxo
});

const RAW_EXPANSION_DRAGONS = [
 {
  "id": "DRG_01",
  "name": "Ignis, o Soberano das Cinzas",
  "title": "Senhor da Chama Eterna",
  "element": "Fogo",
  "rarity": "Lendário",
  "role": "Ataque de Cerco e Infantaria",
  "canonicalKey": "ember_wyrm",
  "base": {
   "attack": 180,
   "defense": 120,
   "health": 1500,
   "marchSpeedBonusGddPercent": 5.0
  },
  "scalingPerLevel": {
   "attack": 28,
   "defense": 16,
   "health": 210
  },
  "attackConfig": {
   "focus": "Infantaria e Armas de Cerco",
   "bonuses": [
    {
     "key": "bonus_ataque_infantaria_pct",
     "label": "Ataque da infantaria",
     "gddPercent": 35.0
    },
    {
     "key": "bonus_ataque_cerco_pct",
     "label": "Ataque de cerco",
     "gddPercent": 40.0
    },
    {
     "key": "dano_critico_pct",
     "label": "Dano crítico",
     "gddPercent": 18.0
    },
    {
     "key": "penetracao_armadura_pct",
     "label": "Penetração de armadura",
     "gddPercent": 15.0
    }
   ],
   "activeSkill": {
    "name": "Chuva de Meteoros",
    "cooldownTurns": 3,
    "effect": "Causa 240% de dano de fogo em área nas tropas inimigas da retaguarda e reduz a defesa da muralha em 20% por 2 turnos."
   }
  },
  "defenseConfig": {
   "focus": "Defesa de Guarnição e Muralha",
   "bonuses": [
    {
     "key": "bonus_defesa_infantaria_pct",
     "label": "Defesa da infantaria",
     "gddPercent": 15.0
    },
    {
     "key": "bonus_vida_muralha_pct",
     "label": "Vida da muralha",
     "gddPercent": 25.0
    },
    {
     "key": "reducao_dano_recebido_pct",
     "label": "Redução do dano recebido",
     "gddPercent": 10.0
    }
   ],
   "passiveSkill": {
    "name": "Escudo de Brasas",
    "effect": "Reflete 12% do dano corpo a corpo recebido de volta aos atacantes como dano de queimadura."
   }
  },
  "supremeSkill": "Apocalipse Vulcânico: Ao atingir 50% de vida do exército, aumenta o ataque de todas as tropas em 25% até o fim da batalha.",
  "lore": "Nascido no coração do Vulcão Obsidiana, seu rugido derrete muralhas de pedra e inspira fúria implacável nas linhas de frente.",
  "artDirection": "Escamas negro-carvão com veias de magma incandescente; quatro chifres curvados para trás e asas rasgadas por chamas vivas."
 },
 {
  "id": "DRG_02",
  "name": "Glacius, o Bastião Glacial",
  "title": "Guardião do Inverno Eterno",
  "element": "Gelo",
  "rarity": "Lendário",
  "role": "Defesa de Cidade e Controle de Multidão",
  "canonicalKey": "frost_glimmer",
  "base": {
   "attack": 110,
   "defense": 210,
   "health": 2200,
   "marchSpeedBonusGddPercent": 0.0
  },
  "scalingPerLevel": {
   "attack": 14,
   "defense": 34,
   "health": 310
  },
  "attackConfig": {
   "focus": "Infantaria Pesada",
   "bonuses": [
    {
     "key": "bonus_ataque_infantaria_pct",
     "label": "Ataque da infantaria",
     "gddPercent": 15.0
    },
    {
     "key": "reducao_velocidade_inimiga_pct",
     "label": "Redução da velocidade inimiga",
     "gddPercent": 20.0
    }
   ],
   "activeSkill": {
    "name": "Sopro Ártico",
    "cooldownTurns": 3,
    "effect": "Causa 160% de dano de gelo e congela a cavalaria inimiga por 1 turno, impedindo sua investida."
   }
  },
  "defenseConfig": {
   "focus": "Tanque Supremo de Cidade e Fortaleza",
   "bonuses": [
    {
     "key": "bonus_defesa_todas_tropas_pct",
     "label": "Defesa de todas as tropas",
     "gddPercent": 35.0
    },
    {
     "key": "bonus_vida_todas_tropas_pct",
     "label": "Vida de todas as tropas",
     "gddPercent": 30.0
    },
    {
     "key": "bonus_ataque_torres_defesa_pct",
     "label": "Ataque das torres de defesa",
     "gddPercent": 45.0
    }
   ],
   "passiveSkill": {
    "name": "Permafrost Impenetrável",
    "effect": "Reduz a velocidade de ataque dos inimigos em 25% e aumenta a resistência contra dano de cerco em 30%."
   }
  },
  "supremeSkill": "Era do Gelo: No início da defesa da cidade, cria uma barreira que absorve dano equivalente a 20% da vida total do exército defensor.",
  "lore": "Um colosso blindado por gelo ancestral que congela exércitos invasores antes mesmo que alcancem os portões da cidadela.",
  "artDirection": "Corpo massivo coberto por placas de gelo cristalino azul-safira, cauda em forma de maça glacial e hálito de névoa congelante."
 },
 {
  "id": "DRG_03",
  "name": "Valkor, o Relâmpago Carmesim",
  "title": "Flagelo dos Céus",
  "element": "Raio",
  "rarity": "Lendário",
  "role": "Ataque Relâmpago e Cavalaria",
  "canonicalKey": "storm_rune",
  "base": {
   "attack": 200,
   "defense": 100,
   "health": 1350,
   "marchSpeedBonusGddPercent": 35.0
  },
  "scalingPerLevel": {
   "attack": 32,
   "defense": 13,
   "health": 180
  },
  "attackConfig": {
   "focus": "Cavalaria",
   "bonuses": [
    {
     "key": "bonus_ataque_cavalaria_pct",
     "label": "Ataque da cavalaria",
     "gddPercent": 48.0
    },
    {
     "key": "bonus_velocidade_marcha_cavalaria_pct",
     "label": "Velocidade de marcha da cavalaria",
     "gddPercent": 40.0
    },
    {
     "key": "chance_ataque_duplo_pct",
     "label": "Chance de ataque duplo",
     "gddPercent": 22.0
    }
   ],
   "activeSkill": {
    "name": "Juízo Trovejante",
    "cooldownTurns": 2,
    "effect": "Atinge 3 unidades inimigas aleatórias com raios de 190% de dano e atordoa os alvos por 1 turno."
   }
  },
  "defenseConfig": {
   "focus": "Contra-ataque Rápido",
   "bonuses": [
    {
     "key": "bonus_defesa_cavalaria_pct",
     "label": "Defesa da cavalaria",
     "gddPercent": 18.0
    },
    {
     "key": "esquiva_tropa_pct",
     "label": "Esquiva das tropas",
     "gddPercent": 12.0
    }
   ],
   "passiveSkill": {
    "name": "Campo Estático",
    "effect": "Cada vez que uma unidade aliada esquiva, dispara uma descarga elétrica que causa 80% de dano ao atacante."
   }
  },
  "supremeSkill": "Velocidade da Luz: Nos primeiros 2 turnos de combate, a cavalaria aliada ganha +50% de dano crítico e ignora 25% da defesa inimiga.",
  "lore": "Mais rápido que o próprio trovão, Valkor lidera cargas devastadoras de cavalaria para aniquilar alvos antes que reajam.",
  "artDirection": "Corpo esguio e aerodinâmico com escamas vermelho-metálicas que faíscam eletricidade dourada; quatro asas finas."
 },
 {
  "id": "DRG_04",
  "name": "Sylvanus, o Colosso Esmeralda",
  "title": "Coração da Floresta Antiga",
  "element": "Natureza",
  "rarity": "Épico",
  "role": "Sustentação, Cura e Arqueiros",
  "canonicalKey": null,
  "base": {
   "attack": 135,
   "defense": 165,
   "health": 1950,
   "marchSpeedBonusGddPercent": 10.0
  },
  "scalingPerLevel": {
   "attack": 18,
   "defense": 24,
   "health": 280
  },
  "attackConfig": {
   "focus": "Arqueiros",
   "bonuses": [
    {
     "key": "bonus_ataque_arqueiros_pct",
     "label": "Ataque dos arqueiros",
     "gddPercent": 30.0
    }
   ],
   "activeSkill": {
    "name": "Espinhos Venenosos",
    "cooldownTurns": 3,
    "effect": "Enraíza a infantaria inimiga, causando 140% de dano de natureza e reduzindo sua cura recebida em 50% por 2 turnos."
   }
  },
  "defenseConfig": {
   "focus": "Regeneração e Conversão de Mortos em Feridos",
   "bonuses": [
    {
     "key": "bonus_defesa_arqueiros_pct",
     "label": "Defesa dos arqueiros",
     "gddPercent": 28.0
    },
    {
     "key": "conversao_mortos_em_feridos_pct",
     "label": "Conversão de mortos em feridos",
     "gddPercent": 20.0
    },
    {
     "key": "capacidade_hospital_bonus_pct",
     "label": "Capacidade do hospital",
     "gddPercent": 15.0
    }
   ],
   "passiveSkill": {
    "name": "Bênção de Gaia",
    "effect": "Cura 6% da vida máxima das tropas aliadas ao final de cada turno."
   }
  },
  "supremeSkill": "Renascimento Florestal: Ao fim da batalha, 15% das tropas que morreriam retornam imediatamente ao exército ativo.",
  "lore": "Coberto por musgos milenares e raízes vivas, canaliza a energia vital da terra para regenerar tropas feridas em combate.",
  "artDirection": "Escamas verde-jade semelhantes a cascas de árvores antigas, galhada de cristal luminoso na cabeça e asas de folhas translúcidas."
 },
 {
  "id": "DRG_05",
  "name": "Umbra, o Devorador de Almas",
  "title": "Soberano do Abismo",
  "element": "Trevas",
  "rarity": "Lendário",
  "role": "Debuff, Dreno de Vida e Guerra Psicológica",
  "canonicalKey": "abyss_wing",
  "base": {
   "attack": 175,
   "defense": 145,
   "health": 1650,
   "marchSpeedBonusGddPercent": 15.0
  },
  "scalingPerLevel": {
   "attack": 27,
   "defense": 20,
   "health": 230
  },
  "attackConfig": {
   "focus": "Todas as Tropas (Debuff Inimigo)",
   "bonuses": [
    {
     "key": "reducao_ataque_inimigo_pct",
     "label": "Redução do ataque inimigo",
     "gddPercent": 22.0
    },
    {
     "key": "roubo_de_vida_tropas_pct",
     "label": "Roubo de vida das tropas",
     "gddPercent": 15.0
    }
   ],
   "activeSkill": {
    "name": "Eclipse da Desesperança",
    "cooldownTurns": 3,
    "effect": "Causa 210% de dano sombrio e aplica 'Medo', reduzindo o ataque e a defesa do inimigo em 18% por 2 turnos."
   }
  },
  "defenseConfig": {
   "focus": "Enfraquecimento de Invasores",
   "bonuses": [
    {
     "key": "reducao_dano_critico_inimigo_pct",
     "label": "Redução do dano crítico inimigo",
     "gddPercent": 30.0
    },
    {
     "key": "bonus_defesa_todas_tropas_pct",
     "label": "Defesa de todas as tropas",
     "gddPercent": 20.0
    }
   ],
   "passiveSkill": {
    "name": "Aura Necrótica",
    "effect": "Inimigos que atacam a cidade perdem 4% de vida atual por turno devido à corrupção sombria."
   }
  },
  "supremeSkill": "Colheita Sombria: Para cada 10% de tropas inimigas eliminadas, o exército aliado ganha +8% de ataque e +8% de roubo de vida.",
  "lore": "Um dragão espectral que se alimenta do medo dos soldados, enfraquecendo exércitos inteiros enquanto fortalece seus aliados.",
  "artDirection": "Escamas negro-violeta que absorvem luz, olhos vazios brilhando em púrpura e fumaça sombria emanando das asas."
 },
 {
  "id": "DRG_06",
  "name": "Aurelius, o Arauto Solar",
  "title": "Luz da Aurora Dourada",
  "element": "Luz",
  "rarity": "Lendário",
  "role": "Liderança de Rally (Reunião de Aliança)",
  "canonicalKey": "sun_ascendant",
  "base": {
   "attack": 165,
   "defense": 165,
   "health": 1800,
   "marchSpeedBonusGddPercent": 12.0
  },
  "scalingPerLevel": {
   "attack": 25,
   "defense": 25,
   "health": 250
  },
  "attackConfig": {
   "focus": "Exércitos de Reunião (Rally)",
   "bonuses": [
    {
     "key": "bonus_ataque_rally_pct",
     "label": "Ataque em rally",
     "gddPercent": 32.0
    },
    {
     "key": "capacidade_marcha_bonus_pct",
     "label": "Capacidade de marcha",
     "gddPercent": 20.0
    },
    {
     "key": "bonus_ataque_todas_tropas_pct",
     "label": "Ataque de todas as tropas",
     "gddPercent": 22.0
    }
   ],
   "activeSkill": {
    "name": "Julgamento Celestial",
    "cooldownTurns": 3,
    "effect": "Dispara um feixe solar que causa 230% de dano sagrado e purifica todos os debuffs das tropas aliadas."
   }
  },
  "defenseConfig": {
   "focus": "Defesa de Reforços de Aliança",
   "bonuses": [
    {
     "key": "bonus_defesa_reforcos_pct",
     "label": "Defesa dos reforços",
     "gddPercent": 30.0
    },
    {
     "key": "bonus_vida_todas_tropas_pct",
     "label": "Vida de todas as tropas",
     "gddPercent": 22.0
    }
   ],
   "passiveSkill": {
    "name": "Égide Sagrada",
    "effect": "Concede imunidade a atordoamento e congelamento para as tropas da linha de frente nos primeiros 2 turnos."
   }
  },
  "supremeSkill": "Cruzada Divina: Aumenta em 15% todos os atributos (Ataque, Defesa e Vida) de todos os membros participantes de um Rally.",
  "lore": "Símbolo supremo da nobreza e da glória, Aurelius amplifica o poder de exércitos aliados reunidos em grandes campanhas.",
  "artDirection": "Escamas douradas reluzentes como ouro polido, auréola de luz pura entre os chifres brancos e asas radiantes."
 },
 {
  "id": "DRG_07",
  "name": "Terrak, o Titã de Obsidiana",
  "title": "Quebrador de Montanhas",
  "element": "Terra",
  "rarity": "Épico",
  "role": "Linha de Frente e Resistência Física",
  "canonicalKey": "jade_guardian",
  "base": {
   "attack": 125,
   "defense": 195,
   "health": 2050,
   "marchSpeedBonusGddPercent": -5.0
  },
  "scalingPerLevel": {
   "attack": 16,
   "defense": 30,
   "health": 290
  },
  "attackConfig": {
   "focus": "Infantaria e Armas de Cerco",
   "bonuses": [
    {
     "key": "bonus_ataque_infantaria_pct",
     "label": "Ataque da infantaria",
     "gddPercent": 22.0
    },
    {
     "key": "dano_bonus_contra_muralhas_pct",
     "label": "Dano bônus contra muralhas",
     "gddPercent": 35.0
    }
   ],
   "activeSkill": {
    "name": "Terremoto Devastador",
    "cooldownTurns": 3,
    "effect": "Abala o campo de batalha, causando 175% de dano terrestre e derrubando armadilhas inimigas."
   }
  },
  "defenseConfig": {
   "focus": "Defesa de Infantaria e Armadilhas",
   "bonuses": [
    {
     "key": "bonus_defesa_infantaria_pct",
     "label": "Defesa da infantaria",
     "gddPercent": 38.0
    },
    {
     "key": "bonus_ataque_armadilhas_pct",
     "label": "Ataque das armadilhas",
     "gddPercent": 40.0
    },
    {
     "key": "reducao_dano_arqueiros_recebido_pct",
     "label": "Redução do dano recebido dos arqueiros",
     "gddPercent": 25.0
    }
   ],
   "passiveSkill": {
    "name": "Pele Tectônica",
    "effect": "Reduz em 20% todo dano físico recebido pela infantaria."
   }
  },
  "supremeSkill": "Muralha Viva: Enquanto a infantaria aliada estiver acima de 40% de efetivo, os arqueiros e armas de cerco aliados recebem 40% menos dano.",
  "lore": "Forjado nas profundezas tectônicas, sua pele é mais dura que o aço anão e capaz de suportar bombardeios contínuos.",
  "artDirection": "Corpo robusto e pesado coberto por rochas basálticas e cristais de âmbar; asas curtas e patas gigantescas."
 },
 {
  "id": "DRG_08",
  "name": "Zephyra, a Imperatriz dos Vendavais",
  "title": "Senhora das Tempestades",
  "element": "Vento",
  "rarity": "Épico",
  "role": "Arqueiros, Velocidade e Evasão",
  "canonicalKey": "mist_talon",
  "base": {
   "attack": 160,
   "defense": 125,
   "health": 1450,
   "marchSpeedBonusGddPercent": 30.0
  },
  "scalingPerLevel": {
   "attack": 24,
   "defense": 17,
   "health": 195
  },
  "attackConfig": {
   "focus": "Arqueiros",
   "bonuses": [
    {
     "key": "bonus_ataque_arqueiros_pct",
     "label": "Ataque dos arqueiros",
     "gddPercent": 42.0
    },
    {
     "key": "precisao_arqueiros_pct",
     "label": "Precisão dos arqueiros",
     "gddPercent": 25.0
    },
    {
     "key": "velocidade_marcha_geral_pct",
     "label": "Velocidade de marcha geral",
     "gddPercent": 25.0
    }
   ],
   "activeSkill": {
    "name": "Furacão Cortante",
    "cooldownTurns": 2,
    "effect": "Causa 185% de dano de vento na linha de frente inimiga e empurra unidades para trás, desorganizando a formação."
   }
  },
  "defenseConfig": {
   "focus": "Evasão contra Projéteis",
   "bonuses": [
    {
     "key": "bonus_defesa_arqueiros_pct",
     "label": "Defesa dos arqueiros",
     "gddPercent": 22.0
    },
    {
     "key": "esquiva_contra_ataques_distancia_pct",
     "label": "Esquiva contra ataques à distância",
     "gddPercent": 30.0
    }
   ],
   "passiveSkill": {
    "name": "Vórtice Defletor",
    "effect": "Desvia 25% das flechas e projéteis de cerco disparados contra o exército."
   }
  },
  "supremeSkill": "Ventos Favoráveis: Arqueiros aliados atacam duas vezes a cada 3 turnos com 75% de dano no segundo disparo.",
  "lore": "Mestre das correntes aéreas, guia flechas com precisão sobrenatural e envolve suas tropas em redemoinhos protetores.",
  "artDirection": "Escamas azul-celeste e prata com penas longas nas asas e cauda; move-se flutuando graciosamente."
 },
 {
  "id": "DRG_09",
  "name": "Leviathan, o Terror das Profundezas",
  "title": "Monarca dos Mares Revoltos",
  "element": "Água",
  "rarity": "Épico",
  "role": "Contra-Fogo e Sustentação em Batalhas Longas",
  "canonicalKey": null,
  "base": {
   "attack": 145,
   "defense": 160,
   "health": 1850,
   "marchSpeedBonusGddPercent": 12.0
  },
  "scalingPerLevel": {
   "attack": 21,
   "defense": 23,
   "health": 260
  },
  "attackConfig": {
   "focus": "Cavalaria e Infantaria",
   "bonuses": [
    {
     "key": "bonus_ataque_cavalaria_pct",
     "label": "Ataque da cavalaria",
     "gddPercent": 25.0
    },
    {
     "key": "bonus_ataque_infantaria_pct",
     "label": "Ataque da infantaria",
     "gddPercent": 20.0
    }
   ],
   "activeSkill": {
    "name": "Maremoto Abissal",
    "cooldownTurns": 3,
    "effect": "Varre o campo com uma onda gigante, causando 200% de dano de água e removendo buffs positivos dos inimigos."
   }
  },
  "defenseConfig": {
   "focus": "Resistência Elemental e Estabilidade",
   "bonuses": [
    {
     "key": "bonus_defesa_todas_tropas_pct",
     "label": "Defesa de todas as tropas",
     "gddPercent": 24.0
    },
    {
     "key": "resistencia_dano_habilidade_dragao_pct",
     "label": "Resistência a dano de habilidade de dragão",
     "gddPercent": 35.0
    }
   ],
   "passiveSkill": {
    "name": "Maré Calmante",
    "effect": "Reduz o dano causado por habilidades ativas de dragões inimigos em 30%."
   }
  },
  "supremeSkill": "Pressão Oceânica: A cada turno que passa na batalha, o ataque e a defesa das tropas aliadas aumentam em 4% (acumula até 5 vezes).",
  "lore": "Emergindo de fossas oceânicas desconhecidas, apaga a fúria de exércitos ofensivos com marés esmagadoras.",
  "artDirection": "Corpo serpentino com barbatanas dorsais bioluminescentes azul-turquesa, guelras brilhantes e escamas lisas."
 },
 {
  "id": "DRG_10",
  "name": "Ferrum, o Colosso Mecânico",
  "title": "Obra-Prima da Forja Arcana",
  "element": "Metal / Arcano",
  "rarity": "Lendário",
  "role": "Armas de Cerco e Destruição de Estruturas",
  "canonicalKey": null,
  "base": {
   "attack": 190,
   "defense": 175,
   "health": 1700,
   "marchSpeedBonusGddPercent": 5.0
  },
  "scalingPerLevel": {
   "attack": 29,
   "defense": 26,
   "health": 240
  },
  "attackConfig": {
   "focus": "Armas de Cerco (Catapultas/Balistas)",
   "bonuses": [
    {
     "key": "bonus_ataque_cerco_pct",
     "label": "Ataque de cerco",
     "gddPercent": 55.0
    },
    {
     "key": "bonus_dano_contra_torres_e_muralhas_pct",
     "label": "Dano contra torres e muralhas",
     "gddPercent": 50.0
    }
   ],
   "activeSkill": {
    "name": "Canhão de Plasma Rúnico",
    "cooldownTurns": 3,
    "effect": "Dispara um raio concentrado que causa 280% de dano perfurante em linha reta, ignorando 40% da armadura."
   }
  },
  "defenseConfig": {
   "focus": "Fortificação de Engenharia",
   "bonuses": [
    {
     "key": "bonus_defesa_cerco_pct",
     "label": "Defesa de cerco",
     "gddPercent": 35.0
    },
    {
     "key": "bonus_velocidade_reparo_muralha_pct",
     "label": "Velocidade de reparo da muralha",
     "gddPercent": 40.0
    }
   ],
   "passiveSkill": {
    "name": "Blindagem Reativa",
    "effect": "Ao sofrer dano crítico, ativa um escudo metálico que reduz os próximos 3 ataques em 35%."
   }
  },
  "supremeSkill": "Sobrecarga Rúnica: Aumenta a capacidade de carga do exército em 40% e faz armas de cerco causarem dano em área.",
  "lore": "Construído por antigos engenheiros reais e animado por um núcleo rúnico, transforma armas de cerco em máquinas imparáveis.",
  "artDirection": "Placas de bronze, aço e mithril articuladas sobre um núcleo azul pulsante no peito; asas de lâminas metálicas."
 },
 {
  "id": "DRG_11",
  "name": "Vipera, a Rainha Peçonhenta",
  "title": "Sombra dos Pântanos",
  "element": "Veneno",
  "rarity": "Épico",
  "role": "Dano Contínuo (DoT) e Desgaste",
  "canonicalKey": null,
  "base": {
   "attack": 165,
   "defense": 120,
   "health": 1500,
   "marchSpeedBonusGddPercent": 18.0
  },
  "scalingPerLevel": {
   "attack": 25,
   "defense": 16,
   "health": 205
  },
  "attackConfig": {
   "focus": "Arqueiros e Cavalaria Leve",
   "bonuses": [
    {
     "key": "bonus_ataque_arqueiros_pct",
     "label": "Ataque dos arqueiros",
     "gddPercent": 28.0
    },
    {
     "key": "dano_veneno_por_turno_pct",
     "label": "Dano de veneno por turno",
     "gddPercent": 12.0
    }
   ],
   "activeSkill": {
    "name": "Nuvem Tóxica",
    "cooldownTurns": 2,
    "effect": "Envenena todo o exército inimigo por 3 turnos, causando 90% de dano por turno e reduzindo a defesa em 15%."
   }
  },
  "defenseConfig": {
   "focus": "Armadilhas Químicas",
   "bonuses": [
    {
     "key": "bonus_dano_armadilhas_pct",
     "label": "Dano das armadilhas",
     "gddPercent": 35.0
    },
    {
     "key": "reducao_cura_inimiga_pct",
     "label": "Redução da cura inimiga",
     "gddPercent": 40.0
    }
   ],
   "passiveSkill": {
    "name": "Sangue Corrosivo",
    "effect": "Tropas inimigas que eliminam unidades defensoras sofrem 15% de dano corrosivo imediatamente."
   }
  },
  "supremeSkill": "Pandemia Letal: Quando uma unidade envenenada morre, o veneno se espalha para 2 unidades adjacentes com duração renovada.",
  "lore": "Suas presas destilam toxinas alquímicas que corroem armaduras e dizimam exércitos numerosos ao longo dos turnos.",
  "artDirection": "Escamas verde-ácido e roxo-escuro, capuz semelhante ao de uma naja real, presas gotejando veneno luminescente."
 },
 {
  "id": "DRG_12",
  "name": "Chronos, o Tecelão do Tempo",
  "title": "Guardião das Areias Eternas",
  "element": "Tempo / Cósmico",
  "rarity": "Mítico",
  "role": "Manipulação de Turnos e Cooldowns",
  "canonicalKey": null,
  "base": {
   "attack": 185,
   "defense": 185,
   "health": 1950,
   "marchSpeedBonusGddPercent": 25.0
  },
  "scalingPerLevel": {
   "attack": 28,
   "defense": 28,
   "health": 275
  },
  "attackConfig": {
   "focus": "Todas as Tropas (Sinergia de Habilidades)",
   "bonuses": [
    {
     "key": "bonus_ataque_todas_tropas_pct",
     "label": "Ataque de todas as tropas",
     "gddPercent": 26.0
    }
   ],
   "activeSkill": {
    "name": "Paradoxo Temporal",
    "cooldownTurns": 4,
    "effect": "Causa 220% de dano arcano e reinicia o tempo de recarga das habilidades das tropas aliadas."
   }
  },
  "defenseConfig": {
   "focus": "Reversão de Dano",
   "bonuses": [
    {
     "key": "bonus_defesa_todas_tropas_pct",
     "label": "Defesa de todas as tropas",
     "gddPercent": 26.0
    },
    {
     "key": "chance_anular_ataque_inimigo_pct",
     "label": "Chance de anular ataque inimigo",
     "gddPercent": 15.0
    }
   ],
   "passiveSkill": {
    "name": "Rebobinar",
    "effect": "No final do turno 3, restaura 25% das perdas sofridas pelas tropas defensoras durante os primeiros 3 turnos."
   }
  },
  "supremeSkill": "Senhor do Destino: Garante que o exército aliado sempre aja primeiro no turno e aumenta o dano final em 20%.",
  "lore": "Um ser transcendental cujas asas carregam poeira estelar capaz de acelerar aliados e envelhecer inimigos em segundos.",
  "artDirection": "Corpo translúcido azul-índigo repleto de constelações brilhantes, anéis dourados flutuando ao redor do pescoço e cauda."
 },
 {
  "id": "DRG_13",
  "name": "Drakonis, o Carniceiro Carmim",
  "title": "Sede de Batalha",
  "element": "Sangue / Fogo",
  "rarity": "Épico",
  "role": "PvP em Campo Aberto e Coleta de Recursos",
  "canonicalKey": null,
  "base": {
   "attack": 195,
   "defense": 110,
   "health": 1480,
   "marchSpeedBonusGddPercent": 20.0
  },
  "scalingPerLevel": {
   "attack": 31,
   "defense": 14,
   "health": 195
  },
  "attackConfig": {
   "focus": "Cavalaria e Infantaria (PvP Campo Aberto)",
   "bonuses": [
    {
     "key": "bonus_ataque_campo_aberto_pct",
     "label": "Ataque em campo aberto",
     "gddPercent": 40.0
    },
    {
     "key": "bonus_ataque_cavalaria_pct",
     "label": "Ataque da cavalaria",
     "gddPercent": 30.0
    }
   ],
   "activeSkill": {
    "name": "Frenesi Sanguinário",
    "cooldownTurns": 2,
    "effect": "Sacrifica 5% da própria vida atual para causar 260% de dano massivo ao alvo prioritário."
   }
  },
  "defenseConfig": {
   "focus": "Defesa de Acampamentos e Minas",
   "bonuses": [
    {
     "key": "bonus_defesa_pontos_coleta_pct",
     "label": "Defesa nos pontos de coleta",
     "gddPercent": 35.0
    },
    {
     "key": "bonus_ataque_contra_atacantes_pct",
     "label": "Ataque contra atacantes",
     "gddPercent": 20.0
    }
   ],
   "passiveSkill": {
    "name": "Vingança Brutal",
    "effect": "Aumenta o ataque das tropas em 3% para cada 5% de vida perdida."
   }
  },
  "supremeSkill": "Banquete de Guerra: Após vencer uma batalha PvP, recupera 20% das tropas feridas instantaneamente e saqueia +30% de recursos.",
  "lore": "Feroz e implacável em batalhas fora das muralhas, fica mais forte à medida que o derramamento de sangue aumenta.",
  "artDirection": "Escamas vermelho-sangue irregulares, cicatrizes brilhantes, garras enormes e mandíbula dupla."
 },
 {
  "id": "DRG_14",
  "name": "Crystallis, a Matriz Prismática",
  "title": "Espelho de Mana",
  "element": "Cristal / Arcano",
  "rarity": "Épico",
  "role": "Reflexão Mágica e Proteção de Retaguarda",
  "canonicalKey": null,
  "base": {
   "attack": 140,
   "defense": 180,
   "health": 1750,
   "marchSpeedBonusGddPercent": 8.0
  },
  "scalingPerLevel": {
   "attack": 20,
   "defense": 27,
   "health": 245
  },
  "attackConfig": {
   "focus": "Arqueiros e Armas de Cerco",
   "bonuses": [
    {
     "key": "bonus_ataque_arqueiros_pct",
     "label": "Ataque dos arqueiros",
     "gddPercent": 26.0
    },
    {
     "key": "bonus_ataque_cerco_pct",
     "label": "Ataque de cerco",
     "gddPercent": 26.0
    }
   ],
   "activeSkill": {
    "name": "Raio Prismático",
    "cooldownTurns": 3,
    "effect": "Refrata um feixe de luz que atinge todas as fileiras inimigas, causando 150% de dano arcano."
   }
  },
  "defenseConfig": {
   "focus": "Escudos e Reflexão de Habilidades",
   "bonuses": [
    {
     "key": "bonus_defesa_arqueiros_pct",
     "label": "Defesa dos arqueiros",
     "gddPercent": 32.0
    },
    {
     "key": "bonus_defesa_cerco_pct",
     "label": "Defesa de cerco",
     "gddPercent": 32.0
    }
   ],
   "passiveSkill": {
    "name": "Espelho Arcano",
    "effect": "Reflete 35% do dano de habilidades de dragões inimigos de volta ao exército atacante."
   }
  },
  "supremeSkill": "Cúpula de Diamante: Concede a todas as tropas um escudo mágico no turno 1 que bloqueia completamente a primeira habilidade ativa inimiga.",
  "lore": "Seu corpo multifacetado refrata ataques mágicos e cria barreiras prismáticas impenetráveis.",
  "artDirection": "Corpo composto por cristais de quartzo rosa, ametista e diamante que refletem arco-íris quando atingidos pela luz."
 },
 {
  "id": "DRG_15",
  "name": "Fenriris, o Lobo Alado do Norte",
  "title": "Caçador de Monstros e Chefes",
  "element": "Gelo / Fera",
  "rarity": "Raro",
  "role": "PvE (Caça a Monstros e Chefes Mundiais)",
  "canonicalKey": null,
  "base": {
   "attack": 155,
   "defense": 130,
   "health": 1550,
   "marchSpeedBonusGddPercent": 40.0
  },
  "scalingPerLevel": {
   "attack": 22,
   "defense": 18,
   "health": 210
  },
  "attackConfig": {
   "focus": "Caça a Monstros (PvE) e Cavalaria",
   "bonuses": [
    {
     "key": "bonus_dano_contra_monstros_pct",
     "label": "Dano contra monstros",
     "gddPercent": 65.0
    },
    {
     "key": "velocidade_marcha_contra_monstros_pct",
     "label": "Velocidade de marcha contra monstros",
     "gddPercent": 50.0
    },
    {
     "key": "reducao_custo_vigor_pct",
     "label": "Redução do custo de vigor",
     "gddPercent": 20.0
    }
   ],
   "activeSkill": {
    "name": "Presas do Caçador",
    "cooldownTurns": 2,
    "effect": "Causa 200% de dano físico (320% contra monstros) e aplica sangramento por 2 turnos."
   }
  },
  "defenseConfig": {
   "focus": "Sobrevivência contra Chefes",
   "bonuses": [
    {
     "key": "reducao_dano_recebido_monstros_pct",
     "label": "Redução do dano recebido de monstros",
     "gddPercent": 35.0
    },
    {
     "key": "bonus_defesa_cavalaria_pct",
     "label": "Defesa da cavalaria",
     "gddPercent": 18.0
    }
   ],
   "passiveSkill": {
    "name": "Instinto de Sobrevivência",
    "effect": "Reduz em 50% os ferimentos graves sofridos em batalhas contra monstros do mapa."
   }
  },
  "supremeSkill": "Troféu do Alfa: Dobra a chance de obter itens raros e materiais de forja ao derrotar monstros.",
  "lore": "Um dragão híbrido coberto de pelagem branca espessa, especialista em rastrear e abater monstros colossais no mapa.",
  "artDirection": "Focinho lupino, pelagem branca prateada sobre escamas cinza-aço, garras retráteis e asas musculosas."
 },
 {
  "id": "DRG_16",
  "name": "Midas, o Dragão do Tesouro",
  "title": "Guardião da Prosperidade",
  "element": "Terra / Ouro",
  "rarity": "Raro",
  "role": "Economia, Coleta e Saque de Recursos",
  "canonicalKey": "imperial_drake",
  "base": {
   "attack": 120,
   "defense": 140,
   "health": 1600,
   "marchSpeedBonusGddPercent": 22.0
  },
  "scalingPerLevel": {
   "attack": 16,
   "defense": 20,
   "health": 220
  },
  "attackConfig": {
   "focus": "Saque e Capacidade de Carga",
   "bonuses": [
    {
     "key": "bonus_capacidade_carga_tropas_pct",
     "label": "Capacidade de carga das tropas",
     "gddPercent": 60.0
    },
    {
     "key": "bonus_recursos_saqueados_pct",
     "label": "Recursos saqueados",
     "gddPercent": 35.0
    }
   ],
   "activeSkill": {
    "name": "Chuva de Ouro",
    "cooldownTurns": 3,
    "effect": "Causa 150% de dano e desarma inimigos por 1 turno, reduzindo seu ataque em 20%."
   }
  },
  "defenseConfig": {
   "focus": "Proteção de Armazém e Economia",
   "bonuses": [
    {
     "key": "bonus_protecao_armazem_pct",
     "label": "Proteção do armazém",
     "gddPercent": 50.0
    },
    {
     "key": "bonus_velocidade_coleta_mapa_pct",
     "label": "Velocidade de coleta no mapa",
     "gddPercent": 35.0
    }
   ],
   "passiveSkill": {
    "name": "Cofre Impugnável",
    "effect": "Impede que inimigos saquem recursos protegidos e aumenta a defesa das tropas em pontos de coleta em 25%."
   }
  },
  "supremeSkill": "Toque de Midas: Aumenta a produção passiva de Ouro, Madeira, Comida e Ferro da cidade em 20% enquanto estiver guarnecido.",
  "lore": "Obsessivo por riquezas, multiplica a produção de recursos do reino e maximiza o saque de cidades inimigas.",
  "artDirection": "Escamas cobertas por moedas antigas e joias incrustadas, olhos de topázio e cauda terminada em uma chave dourada."
 },
 {
  "id": "DRG_17",
  "name": "Nyx, a Tecelã das Ilusões",
  "title": "Senhora das Miragens",
  "element": "Psíquico / Sombra",
  "rarity": "Épico",
  "role": "Contra-Espionagem e Confusão Tática",
  "canonicalKey": null,
  "base": {
   "attack": 150,
   "defense": 150,
   "health": 1600,
   "marchSpeedBonusGddPercent": 25.0
  },
  "scalingPerLevel": {
   "attack": 22,
   "defense": 22,
   "health": 225
  },
  "attackConfig": {
   "focus": "Guerra Eletrônica / Confusão",
   "bonuses": [
    {
     "key": "bonus_ataque_todas_tropas_pct",
     "label": "Ataque de todas as tropas",
     "gddPercent": 20.0
    },
    {
     "key": "chance_confusao_inimigo_pct",
     "label": "Chance de confusão inimiga",
     "gddPercent": 18.0
    }
   ],
   "activeSkill": {
    "name": "Espelho de Pesadelos",
    "cooldownTurns": 3,
    "effect": "Confunde a fileira central inimiga por 1 turno, fazendo-a atacar seus próprios aliados com 70% de força."
   }
  },
  "defenseConfig": {
   "focus": "Anti-Espionagem e Falsa Contagem",
   "bonuses": [
    {
     "key": "bloqueio_espionagem_inimiga_pct",
     "label": "Bloqueio de espionagem inimiga",
     "gddPercent": 100.0
    },
    {
     "key": "falsificacao_numero_tropas_pct",
     "label": "Falsificação do número de tropas",
     "gddPercent": 50.0
    }
   ],
   "passiveSkill": {
    "name": "Véu Ilusório",
    "effect": "Inimigos que espionam a cidade recebem relatórios falsos ou têm seus batedores eliminados; reduz precisão inimiga em 20%."
   }
  },
  "supremeSkill": "Exército Fantasma: Invoca clones ilusórios no início do combate que absorvem os 2 primeiros ataques em área do inimigo.",
  "lore": "Mestre da enganação, cria exércitos fantasmas que confundem batedores inimigos e fazem tropas adversárias atacarem umas às outras.",
  "artDirection": "Corpo esguio iridescente (roxo, azul e prata), quatro olhos brilhantes e asas que parecem feitas de fumaça estelar."
 },
 {
  "id": "DRG_18",
  "name": "Brimstone, o Flagelo Sulfúrico",
  "title": "Arauto da Pestilência Ígnea",
  "element": "Fogo / Veneno",
  "rarity": "Épico",
  "role": "Anti-Cura e Destruição de Infantaria",
  "canonicalKey": null,
  "base": {
   "attack": 170,
   "defense": 135,
   "health": 1620,
   "marchSpeedBonusGddPercent": 10.0
  },
  "scalingPerLevel": {
   "attack": 26,
   "defense": 19,
   "health": 225
  },
  "attackConfig": {
   "focus": "Arqueiros e Armas de Cerco (Anti-Infantaria)",
   "bonuses": [
    {
     "key": "bonus_dano_contra_infantaria_pct",
     "label": "Dano contra infantaria",
     "gddPercent": 40.0
    },
    {
     "key": "reducao_cura_inimiga_pct",
     "label": "Redução da cura inimiga",
     "gddPercent": 60.0
    }
   ],
   "activeSkill": {
    "name": "Erupção Sulfúrica",
    "cooldownTurns": 3,
    "effect": "Causa 195% de dano em área na linha de frente e aplica 'Queimadura Ácida' (-30% defesa por 2 turnos)."
   }
  },
  "defenseConfig": {
   "focus": "Defesa de Fosso e Muralha",
   "bonuses": [
    {
     "key": "bonus_dano_fosso_fogo_pct",
     "label": "Dano do fosso de fogo",
     "gddPercent": 45.0
    },
    {
     "key": "bonus_defesa_todas_tropas_pct",
     "label": "Defesa de todas as tropas",
     "gddPercent": 18.0
    }
   ],
   "passiveSkill": {
    "name": "Névoa Sufocante",
    "effect": "Reduz o ataque da infantaria inimiga em 22% durante toda a batalha."
   }
  },
  "supremeSkill": "Combustão Tóxica: Sempre que um inimigo recebe dano de queimadura ou veneno, sofre dano adicional equivalente a 3% de sua vida máxima.",
  "lore": "Exala vapores tóxicos e chamas sulfúricas que sufocam formações fechadas de infantaria pesada.",
  "artDirection": "Escamas amarelo-enxofre e cinza-vulcânico, fendas no pescoço que expelem fumaça verde-alaranjada."
 },
 {
  "id": "DRG_19",
  "name": "Aether, o Dragão Celestial",
  "title": "Soberano das Estrelas",
  "element": "Cósmico / Luz",
  "rarity": "Mítico",
  "role": "Híbrido Supremo (Ataque e Defesa Balanceados)",
  "canonicalKey": "astral_aegis",
  "base": {
   "attack": 195,
   "defense": 195,
   "health": 2100,
   "marchSpeedBonusGddPercent": 20.0
  },
  "scalingPerLevel": {
   "attack": 30,
   "defense": 30,
   "health": 300
  },
  "attackConfig": {
   "focus": "Exército Misto (Todas as Classes)",
   "bonuses": [
    {
     "key": "bonus_ataque_todas_tropas_pct",
     "label": "Ataque de todas as tropas",
     "gddPercent": 30.0
    },
    {
     "key": "bonus_dano_habilidade_pct",
     "label": "Dano de habilidade",
     "gddPercent": 25.0
    }
   ],
   "activeSkill": {
    "name": "Supernova Astral",
    "cooldownTurns": 3,
    "effect": "Causa 250% de dano cósmico verdadeiro (ignora defesa) em todo o exército inimigo."
   }
  },
  "defenseConfig": {
   "focus": "Proteção Total do Reino",
   "bonuses": [
    {
     "key": "bonus_defesa_todas_tropas_pct",
     "label": "Defesa de todas as tropas",
     "gddPercent": 30.0
    },
    {
     "key": "bonus_vida_todas_tropas_pct",
     "label": "Vida de todas as tropas",
     "gddPercent": 28.0
    }
   ],
   "passiveSkill": {
    "name": "Constelação Guardiã",
    "effect": "Reduz todo dano recebido em 18% e regenera 4% de vida por turno."
   }
  },
  "supremeSkill": "Harmonia Cósmica: Quando o exército possui pelo menos 20% de cada tipo de tropa (Infantaria, Cavalaria, Arqueiros, Cerco), todos os bônus são aumentados em 50%.",
  "lore": "Um dragão ancestral que habita o plano astral, capaz de equilibrar perfeitamente a ofensiva e a defesa de qualquer império.",
  "artDirection": "Escamas branco-peroladas com bordas douradas e asas que refletem nebulosas coloridas; quatro chifres de cristal estelar."
 },
 {
  "id": "DRG_20",
  "name": "Ragnarok, o Devorador de Mundos",
  "title": "O Fim de Todas as Eras",
  "element": "Caos / Apocalipse",
  "rarity": "Mítico",
  "role": "Destruição Total e Guerra de Tronos",
  "canonicalKey": null,
  "base": {
   "attack": 225,
   "defense": 170,
   "health": 2000,
   "marchSpeedBonusGddPercent": 18.0
  },
  "scalingPerLevel": {
   "attack": 36,
   "defense": 24,
   "health": 285
  },
  "attackConfig": {
   "focus": "Guerra de Tronos / Conquista de Capitais",
   "bonuses": [
    {
     "key": "bonus_ataque_todas_tropas_pct",
     "label": "Ataque de todas as tropas",
     "gddPercent": 38.0
    },
    {
     "key": "bonus_dano_contra_jogadores_pct",
     "label": "Dano contra jogadores",
     "gddPercent": 25.0
    },
    {
     "key": "penetracao_armadura_pct",
     "label": "Penetração de armadura",
     "gddPercent": 25.0
    }
   ],
   "activeSkill": {
    "name": "Cataclismo Triplo",
    "cooldownTurns": 3,
    "effect": "As três cabeças disparam rajadas de Fogo, Raio e Trevas, causando 300% de dano total e aplicando queimadura, atordoamento e redução de defesa."
   }
  },
  "defenseConfig": {
   "focus": "Defesa de Capital e Maravilhas",
   "bonuses": [
    {
     "key": "bonus_defesa_maravilhas_pct",
     "label": "Defesa das maravilhas",
     "gddPercent": 35.0
    },
    {
     "key": "bonus_ataque_guarnicao_pct",
     "label": "Ataque da guarnição",
     "gddPercent": 30.0
    }
   ],
   "passiveSkill": {
    "name": "Terror Primordial",
    "effect": "Reduz o ataque e a vida máxima do exército inimigo em 15% desde o início do combate."
   }
  },
  "supremeSkill": "Crepúsculo dos Deuses: Ao atingir 25% de vida, entra em estado imortal por 1 turno e dobra o dano de todas as tropas aliadas.",
  "lore": "A besta suprema do fim dos tempos. Sua presença no campo de batalha anuncia a ruína absoluta de reinos inteiros.",
  "artDirection": "Colosso de três cabeças (Fogo, Trevas e Raio), escamas negras com rachaduras de lava púrpura e seis asas gigantescas."
 }
];

function withNormalizedBonuses(config) {
  return Object.freeze({
    ...config,
    bonuses: Object.freeze(config.bonuses.map(bonus => Object.freeze({
      ...bonus,
      normalizedPercent: normalizeGddPercent(bonus.gddPercent),
      status: "proposta_aguardando_homologacao",
    }))),
  });
}

export const DRAGON_EXPANSION_CATALOG = Object.freeze(RAW_EXPANSION_DRAGONS.map(dragon => Object.freeze({
  ...dragon,
  status: dragon.canonicalKey ? "correspondente_jogavel" : "expansao_futura",
  canonicalName: dragon.canonicalKey ? DRAGON_BY_KEY[dragon.canonicalKey].name : null,
  portrait: dragon.canonicalKey ? DRAGON_BY_KEY[dragon.canonicalKey].art : DRAGON_EXPANSION_PORTRAIT_ART[dragon.id],
  portraitStatus: dragon.canonicalKey ? "correspondente_jogavel" : "pintado_expansao",
  base: Object.freeze({
    ...dragon.base,
    marchSpeedBonusNormalizedPercent: normalizeGddPercent(dragon.base.marchSpeedBonusGddPercent),
  }),
  scalingPerLevel: Object.freeze(dragon.scalingPerLevel),
  attackConfig: withNormalizedBonuses({
    ...dragon.attackConfig,
    activeSkill: Object.freeze({ ...dragon.attackConfig.activeSkill, status: "proposta_aguardando_homologacao" }),
  }),
  defenseConfig: withNormalizedBonuses({
    ...dragon.defenseConfig,
    passiveSkill: Object.freeze({ ...dragon.defenseConfig.passiveSkill, status: "proposta_aguardando_homologacao" }),
  }),
  supremeSkillStatus: "proposta_aguardando_homologacao",
  unlockCostProposal: DRAGON_EXPANSION_UNLOCK_COSTS[dragon.rarity],
})));

// Estados Marchando x Guarnecido na Muralha para o dragão equipado, com os
// % reais do catálogo canônico (antes/depois por estado). Marchando é o
// estado aplicado hoje (snapshot congelado no despacho); Guarnecido mostra
// o % de defesa que valeria na muralha, rotulado aguardando servidor de
// defesa de cidade — nenhum bônus de muralha é aplicado sem essa liquidação.
export function dragonStanceView(row) {
  const key = typeof row?.dragon_key === "string" ? row.dragon_key : "";
  const dragon = Object.hasOwn(DRAGON_BY_KEY, key) ? DRAGON_BY_KEY[key] : null;
  if (!dragon) return null;
  const bonuses = getDragonCombatBonuses(row);
  return {
    equippedKey: dragon.key,
    equippedName: dragon.name,
    rule: "1 dragão guarnece a muralha; 1 dragão acompanha cada fila de marcha",
    marching: {
      label: "Marchando",
      applied: true,
      attackPercent: bonuses.attackPercent,
      defensePercent: bonuses.defensePercent,
      note: "Estado aplicado: o dragão equipado é congelado no snapshot da marcha e os % valem na liquidação.",
    },
    garrisoned: {
      label: "Guarnecido na Muralha",
      applied: false,
      status: "aguardando_servidor_defesa_cidade",
      attackPercent: 0,
      defensePercent: bonuses.defensePercent,
      note: "Desenho aguardando servidor de defesa de cidade: o % de defesa é exibido, mas ainda não é aplicado em batalha.",
    },
  };
}

export function getDragonExpansionView() {
  return {
    title: "Dragões do pacote de expansão · Clash of Izzy Oficial",
    capPercent: DRAGON_BONUS_CAP,
    gddAnchorPercent: DRAGON_EXPANSION_GDD_ANCHOR_PERCENT,
    elementalMatrix: DRAGON_ELEMENTAL_MATRIX_PROPOSAL,
    dragons: DRAGON_EXPANSION_CATALOG,
  };
}
