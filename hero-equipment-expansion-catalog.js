// Catálogo expandido de design: os 70 heróis e as 25 skins de equipamentos
// do pacote do Jorge (HER_01..70, EQP_01..25) no Clash of Izzy Oficial,
// mapeados contra o catálogo canônico — sem duplicar sistema.
//
// Regras honestas desta entrega:
// - Os 65 heróis invocáveis canônicos (hero-catalog.js) continuam sendo a
//   coleção jogável. Só 4 do pacote têm correspondente direto já renomeado
//   com nome próprio no canônico (Artur->Arthelion, Genghis->Kharzun,
//   Joana->Serah, Merlin->Meridran); os outros 66 são expansão futura
//   rotulada. Nenhum ganha retrato de outro herói: "Retrato em produção".
// - Os % do pacote (até 75% em heróis, 60% em skins) estouram os tetos
//   reais: faixas de combate por raridade de hero-catalog.js (branco 2,5%,
//   azul 6%, roxo 11%, dourado 20%) e SKIN_BONUS_CAPS de skin-catalog.js
//   (ataque/defesa 2,5%, vida 2%, crítico 0,75%). Aqui cada bônus aparece
//   em duas colunas: gddPercent (proposta original) e normalizedPercent
//   (escala proporcional ancorada no maior % do pacote -> teto da
//   raridade/tipo, com teto duro). Nada disso é poder aplicado:
//   habilidades ativa/passiva/suprema e bônus de conjunto de 6 peças são
//   proposta aguardando homologação. O aplicado continua sendo o bônus
//   canônico do herói/equipamento jogável.
// - Estados do pacote: Marchando (configuração de ataque) x Guarnecido
//   (configuração de defesa). Hoje o servidor aplica o herói na marcha
//   (snapshot congelado, Gate B); não existe liquidação de defesa de
//   cidade que consuma a configuração de defesa, então ela é desenho
//   rotulado aguardando servidor — % exibidos, não aplicados.
// - As 25 skins são conjuntos de 6 peças de design; o jogável continua
//   sendo os 21 equipamentos + conjunto lendário + conjuntos de panteão.
//   Nenhuma skin do pacote concede poder nem é vendida.
// - Economia valorizada: fragmentos propostos iguais aos reais por
//   raridade (5/15/40/65); skins com custo proposto em recursos escassos
//   por raridade. Sem ouro ilimitado, sem Pix/VIP/cobrança.
import { HERO_TEMPLATES, HERO_RARITY } from "./hero-catalog.js";
import { SKIN_BONUS_CAPS } from "./skin-catalog.js";

// Âncoras da normalização: maior % do pacote em cada metade.
export const HERO_EXPANSION_GDD_ANCHOR_PERCENT = 75;
export const EQUIPMENT_SKIN_GDD_ANCHOR_PERCENT = 60;

// Teto real de combate por raridade do pacote (faixas de hero-catalog.js;
// Mítico cai na faixa dourada, a maior que existe no servidor).
export const HERO_EXPANSION_RARITY_CAPS = Object.freeze({
  "Comum": Object.freeze({ canonicalRarity: "white", capPercent: 2.5 }),
  "Raro": Object.freeze({ canonicalRarity: "blue", capPercent: 6 }),
  "Épico": Object.freeze({ canonicalRarity: "purple", capPercent: 11 }),
  "Lendário": Object.freeze({ canonicalRarity: "gold", capPercent: 20 }),
  "Mítico": Object.freeze({ canonicalRarity: "gold", capPercent: 20 }),
});

export function normalizeHeroPercent(gddPercent, rarity) {
  const cap = HERO_EXPANSION_RARITY_CAPS[rarity]?.capPercent ?? 2.5;
  const value = Number(gddPercent);
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(cap, Number((value * cap / HERO_EXPANSION_GDD_ANCHOR_PERCENT).toFixed(2)));
}

// Teto real por tipo de bônus de skin (SKIN_BONUS_CAPS); tipos fora dele
// (marcha, produção, monstros) usam o teto de ataque como referência.
export function skinBonusCap(key) {
  const k = String(key || "");
  if (k.includes("critico")) return SKIN_BONUS_CAPS.criticalChancePercent;
  if (k.includes("vida")) return SKIN_BONUS_CAPS.healthPercent;
  if (k.includes("defesa")) return SKIN_BONUS_CAPS.defensePercent;
  return SKIN_BONUS_CAPS.attackPercent;
}
export function normalizeSkinPercent(gddPercent, key) {
  const cap = skinBonusCap(key);
  const value = Number(gddPercent);
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(cap, Number((value * cap / EQUIPMENT_SKIN_GDD_ANCHOR_PERCENT).toFixed(2)));
}

// Custo PROPOSTO das skins em recursos escassos, por raridade, na ordem de
// grandeza da forja atual (lendária ~7 mil de ouro + ferro). Sem cobrança.
export const EQUIPMENT_SKIN_UNLOCK_COSTS = Object.freeze({
  "Comum": Object.freeze({ gold: 1200, iron: 60, castle: 3 }),
  "Raro": Object.freeze({ gold: 2800, iron: 130, castle: 8 }),
  "Épico": Object.freeze({ gold: 5200, iron: 220, castle: 14 }),
  "Lendário": Object.freeze({ gold: 9000, iron: 340, castle: 19 }),
  "Mítico": Object.freeze({ gold: 15000, iron: 520, castle: 25 }),
});

function withHeroBonuses(config, rarity) {
  return Object.freeze({
    ...config,
    bonuses: Object.freeze(config.bonuses.map(bonus => Object.freeze({
      ...bonus,
      normalizedPercent: normalizeHeroPercent(bonus.gddPercent, rarity),
      status: "proposta_aguardando_homologacao",
    }))),
  });
}
function withSkinBonuses(config) {
  return Object.freeze({
    bonuses: Object.freeze(config.bonuses.map(bonus => Object.freeze({
      ...bonus,
      capPercent: skinBonusCap(bonus.key),
      normalizedPercent: normalizeSkinPercent(bonus.gddPercent, bonus.key),
      status: "proposta_aguardando_homologacao",
    }))),
  });
}

const RAW_EXPANSION_HEROES = [
 {
  "id": "HER_01",
  "name": "Arthur Pendragon, o Rei Imortal",
  "title": "Portador da Excalibur",
  "class": "Infantaria",
  "rarity": "Mítico",
  "role": "Liderança e Defesa de Muralha",
  "lore": "Monarca lendário cuja lâmina irradia coragem inabalável, transformando soldados comuns em uma falange indestrutível.",
  "artDirection": "Armadura completa de placas prateadas e ouro, capa vermelha real, coroa dourada e espada longa brilhante.",
  "canonicalKey": "rei_artur",
  "base": {
   "attack": 190,
   "defense": 210,
   "health": 2200,
   "marchSpeedBonusGddPercent": 10.0
  },
  "scalingPerLevel": {
   "attack": 28,
   "defense": 28,
   "health": 345
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_infantaria_pct",
     "gddPercent": 35.0
    },
    {
     "key": "bonus_vida_infantaria_pct",
     "gddPercent": 30.0
    }
   ],
   "activeSkill": "Golpe Real (3t): Causa 240% de dano e concede escudo de 15% de vida à infantaria."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_infantaria_pct",
     "gddPercent": 45.0
    },
    {
     "key": "bonus_defesa_muralha_pct",
     "gddPercent": 35.0
    }
   ],
   "passiveSkill": "Bastião do Reino: Reduz dano recebido por todas as tropas guarnecidas em 20%."
  },
  "supremeSkill": "Excalibur Ascendente: Nos primeiros 3 turnos, toda a infantaria ganha +40% de defesa e imunidade a medo."
 },
 {
  "id": "HER_02",
  "name": "Leonidas, o Leão de Esparta",
  "title": "Escudo Inquebrável",
  "class": "Infantaria",
  "rarity": "Lendário",
  "role": "Contra-Cavalaria e Linha de Frente",
  "lore": "Comandante supremo da falange espartana, especialista em deter cargas brutais de cavalaria inimiga.",
  "artDirection": "Elmo coríntio de bronze com crista vermelha, escudo redondo gigante com símbolo lambda, lança longa e capa escarlate.",
  "canonicalKey": null,
  "base": {
   "attack": 175,
   "defense": 195,
   "health": 2000,
   "marchSpeedBonusGddPercent": 5.0
  },
  "scalingPerLevel": {
   "attack": 23,
   "defense": 23,
   "health": 285
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_infantaria_pct",
     "gddPercent": 30.0
    },
    {
     "key": "bonus_dano_contra_cavalaria_pct",
     "gddPercent": 45.0
    }
   ],
   "activeSkill": "Muralha de Lanças (3t): Causa 210% de dano e reflete 30% do dano de investida."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_infantaria_pct",
     "gddPercent": 38.0
    },
    {
     "key": "reducao_dano_cavalaria_pct",
     "gddPercent": 30.0
    }
   ],
   "passiveSkill": "Formação Fechada: Aumenta a defesa da infantaria em 25% quando em menor número."
  },
  "supremeSkill": "Nenhum Passo Atrás: Ao cair abaixo de 40% de vida, a infantaria ganha +50% de ataque e +30% de redução de dano."
 },
 {
  "id": "HER_03",
  "name": "Ragnar Lothbrok, o Flagelo Nórdico",
  "title": "Lobo dos Mares Gelados",
  "class": "Infantaria",
  "rarity": "Lendário",
  "role": "Ataque Berserker e Saque",
  "lore": "Guerreiro viking temido em todos os continentes, lidera invasões sangrentas com fúria implacável.",
  "artDirection": "Barba trançada, pintura de guerra azul no rosto, machado duplo de batalha, armadura de couro e peles de lobo.",
  "canonicalKey": null,
  "base": {
   "attack": 205,
   "defense": 140,
   "health": 1750,
   "marchSpeedBonusGddPercent": 20.0
  },
  "scalingPerLevel": {
   "attack": 23,
   "defense": 23,
   "health": 285
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_infantaria_pct",
     "gddPercent": 42.0
    },
    {
     "key": "bonus_saque_recursos_pct",
     "gddPercent": 30.0
    }
   ],
   "activeSkill": "Fúria de Odin (2t): Causa 250% de dano físico e aumenta a velocidade de ataque em 25%."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_guarnicao_pct",
     "gddPercent": 22.0
    },
    {
     "key": "bonus_defesa_infantaria_pct",
     "gddPercent": 18.0
    }
   ],
   "passiveSkill": "Sangue Nórdico: Recupera 8% da vida das tropas ao abater uma unidade inimiga."
  },
  "supremeSkill": "Valhalla Chama: Aumenta o dano crítico da infantaria em 45% durante toda a batalha."
 },
 {
  "id": "HER_04",
  "name": "Baldwin, o Templário de Ferro",
  "title": "Guardião da Cruzada",
  "class": "Infantaria",
  "rarity": "Épico",
  "role": "Defesa e Cura de Tropas",
  "lore": "Cavaleiro devoto que protege seus aliados com orações de ferro e disciplina inabalável.",
  "artDirection": "Tabardo branco com cruz vermelha sobre cota de malha pesada, escudo torre e maça de guerra.",
  "canonicalKey": null,
  "base": {
   "attack": 145,
   "defense": 180,
   "health": 1850,
   "marchSpeedBonusGddPercent": 5.0
  },
  "scalingPerLevel": {
   "attack": 19,
   "defense": 19,
   "health": 232
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_infantaria_pct",
     "gddPercent": 22.0
    },
    {
     "key": "bonus_ataque_todas_tropas_pct",
     "gddPercent": 12.0
    }
   ],
   "activeSkill": "Golpe Consagrado (3t): Causa 180% de dano e cura 10% dos feridos leves."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_infantaria_pct",
     "gddPercent": 32.0
    },
    {
     "key": "bonus_cura_batalha_pct",
     "gddPercent": 20.0
    }
   ],
   "passiveSkill": "Fé Inabalável: Aumenta a resistência contra habilidades mágicas em 25%."
  },
  "supremeSkill": "Milagre do Bastion: Converte 18% das mortes em batalha em tropas feridas no hospital."
 },
 {
  "id": "HER_05",
  "name": "Grommash, o Quebra-Crânios",
  "title": "Senhor da Horda",
  "class": "Infantaria",
  "rarity": "Épico",
  "role": "Quebra de Armadura e Dano Bruto",
  "lore": "Brutamontes colossal que empunha um martelo de guerra capaz de esmagar escudos e armaduras pesadas.",
  "artDirection": "Pele verde-oliva cicatrizada, ombreiras de crânios de feras, martelo gigante de ferro negro.",
  "canonicalKey": null,
  "base": {
   "attack": 195,
   "defense": 130,
   "health": 1700,
   "marchSpeedBonusGddPercent": 10.0
  },
  "scalingPerLevel": {
   "attack": 19,
   "defense": 19,
   "health": 232
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_infantaria_pct",
     "gddPercent": 36.0
    },
    {
     "key": "penetracao_armadura_pct",
     "gddPercent": 25.0
    }
   ],
   "activeSkill": "Esmagamento Sísmico (3t): Causa 230% de dano e reduz a defesa inimiga em 25% por 2 turnos."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_infantaria_pct",
     "gddPercent": 15.0
    },
    {
     "key": "bonus_contra_ataque_pct",
     "gddPercent": 20.0
    }
   ],
   "passiveSkill": "Pele Grossa: Reduz dano físico recebido em 15%."
  },
  "supremeSkill": "Grito de Guerra: Aterroriza a linha de frente inimiga, reduzindo seu ataque em 20%."
 },
 {
  "id": "HER_06",
  "name": "Valeria, a Valquíria Dourada",
  "title": "Anjo da Vingança",
  "class": "Infantaria",
  "rarity": "Lendário",
  "role": "Infantaria Ofensiva e Velocidade",
  "lore": "Guerreira celestial que desce dos céus para liderar vanguardas velozes e letais.",
  "artDirection": "Elmo alado dourado, armadura branca ornamentada com ouro, lança luminosa e escudo brilhante.",
  "canonicalKey": null,
  "base": {
   "attack": 185,
   "defense": 165,
   "health": 1800,
   "marchSpeedBonusGddPercent": 25.0
  },
  "scalingPerLevel": {
   "attack": 23,
   "defense": 23,
   "health": 285
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_infantaria_pct",
     "gddPercent": 38.0
    },
    {
     "key": "velocidade_marcha_infantaria_pct",
     "gddPercent": 30.0
    }
   ],
   "activeSkill": "Descida Celestial (2t): Causa 215% de dano sagrado em área na linha de frente."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_infantaria_pct",
     "gddPercent": 26.0
    },
    {
     "key": "esquiva_tropa_pct",
     "gddPercent": 12.0
    }
   ],
   "passiveSkill": "Aura Valquíria: Aumenta a moral e o ataque das tropas defensoras em 18%."
  },
  "supremeSkill": "Asas da Vitória: Garante ataque duplo à infantaria a cada 3 turnos."
 },
 {
  "id": "HER_07",
  "name": "Marcus Aurelius, o Centurião",
  "title": "Mestre da Legião",
  "class": "Infantaria",
  "rarity": "Raro",
  "role": "Formação Equilibrada e Treinamento",
  "lore": "Veterano de cem campanhas que organiza a infantaria com precisão matemática.",
  "artDirection": "Armadura segmentada romana (Lorica Segmentata), gládio, escudo retangular e elmo com pluma.",
  "canonicalKey": null,
  "base": {
   "attack": 130,
   "defense": 150,
   "health": 1600,
   "marchSpeedBonusGddPercent": 10.0
  },
  "scalingPerLevel": {
   "attack": 15,
   "defense": 15,
   "health": 188
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_infantaria_pct",
     "gddPercent": 20.0
    },
    {
     "key": "capacidade_marcha_bonus_pct",
     "gddPercent": 10.0
    }
   ],
   "activeSkill": "Formação Tartaruga (3t): Aumenta a defesa da infantaria em 35% por 2 turnos."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_infantaria_pct",
     "gddPercent": 25.0
    },
    {
     "key": "velocidade_treinamento_infantaria_pct",
     "gddPercent": 15.0
    }
   ],
   "passiveSkill": "Disciplina Romana: Reduz dano recebido de arqueiros em 20%."
  },
  "supremeSkill": "Glória da Legião: Aumenta todos os atributos da infantaria em 15%."
 },
 {
  "id": "HER_08",
  "name": "Bjornson, o Urso Blindado",
  "title": "Guardião das Montanhas",
  "class": "Infantaria",
  "rarity": "Épico",
  "role": "Tanque de Alta Vida",
  "lore": "Um guerreiro gigantesco vestido com armadura forjada de meteorito e pele de urso polar.",
  "artDirection": "Elmo em formato de cabeça de urso, escudo duplo maciço e machado pesado.",
  "canonicalKey": null,
  "base": {
   "attack": 140,
   "defense": 190,
   "health": 2100,
   "marchSpeedBonusGddPercent": 0.0
  },
  "scalingPerLevel": {
   "attack": 19,
   "defense": 19,
   "health": 232
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_vida_infantaria_pct",
     "gddPercent": 32.0
    },
    {
     "key": "bonus_ataque_infantaria_pct",
     "gddPercent": 18.0
    }
   ],
   "activeSkill": "Rugido Glacial (3t): Provoca inimigos e absorve 20% do dano destinado aos aliados."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_vida_todas_tropas_pct",
     "gddPercent": 25.0
    },
    {
     "key": "bonus_defesa_infantaria_pct",
     "gddPercent": 34.0
    }
   ],
   "passiveSkill": "Hibernação de Ferro: Regenera 5% da vida da infantaria a cada turno."
  },
  "supremeSkill": "Fúria do Urso: Converte 15% da vida máxima em bônus de ataque."
 },
 {
  "id": "HER_09",
  "name": "Kenshin, o Samurai Fantasma",
  "title": "Lâmina do Vento",
  "class": "Infantaria",
  "rarity": "Lendário",
  "role": "Crítico e Contra-Ataque",
  "lore": "Mestre espadachim do oriente cuja katana corta armaduras antes mesmo de ser desembainhada.",
  "artDirection": "Armadura samurai laqueada em preto e vermelho, máscara oni demoníaca e duas katanas.",
  "canonicalKey": null,
  "base": {
   "attack": 210,
   "defense": 145,
   "health": 1680,
   "marchSpeedBonusGddPercent": 22.0
  },
  "scalingPerLevel": {
   "attack": 23,
   "defense": 23,
   "health": 285
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_infantaria_pct",
     "gddPercent": 40.0
    },
    {
     "key": "chance_critico_infantaria_pct",
     "gddPercent": 28.0
    }
   ],
   "activeSkill": "Corte Relâmpago (2t): Causa 260% de dano crítico garantido no alvo de menor vida."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_contra_ataque_pct",
     "gddPercent": 35.0
    },
    {
     "key": "bonus_defesa_infantaria_pct",
     "gddPercent": 22.0
    }
   ],
   "passiveSkill": "Postura da Água: 25% de chance de bloquear ataque corpo a corpo e contra-atacar."
  },
  "supremeSkill": "Bushido Supremo: Ignora 35% da defesa inimiga em ataques críticos."
 },
 {
  "id": "HER_10",
  "name": "Goliath, o Colosso de Pedra",
  "title": "Muralha Ambulante",
  "class": "Infantaria",
  "rarity": "Raro",
  "role": "Defesa Básica de Cidade",
  "lore": "Gigante meio-pedra contratado para proteger os portões de cidadelas fronteiriças.",
  "artDirection": "Corpo musculoso com crostas de granito, clava enorme de pedra e cinturão de ferro.",
  "canonicalKey": null,
  "base": {
   "attack": 120,
   "defense": 165,
   "health": 1800,
   "marchSpeedBonusGddPercent": -5.0
  },
  "scalingPerLevel": {
   "attack": 15,
   "defense": 15,
   "health": 188
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_infantaria_pct",
     "gddPercent": 15.0
    },
    {
     "key": "bonus_dano_muralha_pct",
     "gddPercent": 20.0
    }
   ],
   "activeSkill": "Arremesso de Rocha (3t): Causa 170% de dano em área."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_muralha_pct",
     "gddPercent": 28.0
    },
    {
     "key": "bonus_defesa_infantaria_pct",
     "gddPercent": 24.0
    }
   ],
   "passiveSkill": "Pele de Granito: Reduz dano de cerco recebido em 20%."
  },
  "supremeSkill": "Fortaleza Viva: Aumenta a vida da muralha da cidade em 30%."
 },
 {
  "id": "HER_11",
  "name": "Freya, a Escudeira do Norte",
  "title": "Protetora dos Clãs",
  "class": "Infantaria",
  "rarity": "Raro",
  "role": "Suporte de Infantaria e Coleta",
  "lore": "Guerreira ágil que protege caravanas e mantém a linha de frente firme.",
  "artDirection": "Cota de malha leve, escudo redondo pintado com runas azuis e espada curta.",
  "canonicalKey": null,
  "base": {
   "attack": 135,
   "defense": 145,
   "health": 1550,
   "marchSpeedBonusGddPercent": 18.0
  },
  "scalingPerLevel": {
   "attack": 15,
   "defense": 15,
   "health": 188
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_infantaria_pct",
     "gddPercent": 22.0
    },
    {
     "key": "bonus_carga_tropas_pct",
     "gddPercent": 20.0
    }
   ],
   "activeSkill": "Golpe de Escudo (2t): Causa 150% de dano e atordoa por 1 turno."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_infantaria_pct",
     "gddPercent": 22.0
    },
    {
     "key": "bonus_defesa_coleta_pct",
     "gddPercent": 25.0
    }
   ],
   "passiveSkill": "Vigilância: Aumenta a defesa ao defender pontos de recursos em 30%."
  },
  "supremeSkill": "Bênção de Freya: Cura 12% das tropas ao vencer uma batalha."
 },
 {
  "id": "HER_12",
  "name": "Tiberius, o Gladiador Campeão",
  "title": "Rei da Arena",
  "class": "Infantaria",
  "rarity": "Épico",
  "role": "Duelos 1v1 e PvP",
  "lore": "Invicto no Coliseu Imperial, prospera em combates sangrentos contra outros senhores.",
  "artDirection": "Armadura assimétrica de gladiador, tridente dourado, rede de combate e elmo com viseira.",
  "canonicalKey": null,
  "base": {
   "attack": 188,
   "defense": 152,
   "health": 1720,
   "marchSpeedBonusGddPercent": 15.0
  },
  "scalingPerLevel": {
   "attack": 19,
   "defense": 19,
   "health": 232
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_infantaria_pct",
     "gddPercent": 34.0
    },
    {
     "key": "bonus_dano_pvp_pct",
     "gddPercent": 20.0
    }
   ],
   "activeSkill": "Execução da Arena (3t): Causa 235% de dano (300% se o alvo tiver menos de 50% de vida)."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_infantaria_pct",
     "gddPercent": 24.0
    },
    {
     "key": "reducao_dano_pvp_pct",
     "gddPercent": 15.0
    }
   ],
   "passiveSkill": "Multidão em Delírio: Ganha +5% de ataque a cada turno que sobrevive."
  },
  "supremeSkill": "Campeão Eterno: Aumenta o ataque em +25% em batalhas contra outros jogadores."
 },
 {
  "id": "HER_13",
  "name": "Mordred, o Cavaleiro Negro",
  "title": "Traição de Camelot",
  "class": "Infantaria",
  "rarity": "Lendário",
  "role": "Debuff e Dreno de Vida",
  "lore": "Antigo paladino corrompido pelas sombras, drena a força vital dos exércitos inimigos.",
  "artDirection": "Armadura negra espinhosa com detalhes roxos, espada grande sombria e capa rasgada.",
  "canonicalKey": null,
  "base": {
   "attack": 198,
   "defense": 158,
   "health": 1780,
   "marchSpeedBonusGddPercent": 12.0
  },
  "scalingPerLevel": {
   "attack": 23,
   "defense": 23,
   "health": 285
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_infantaria_pct",
     "gddPercent": 36.0
    },
    {
     "key": "roubo_vida_infantaria_pct",
     "gddPercent": 18.0
    }
   ],
   "activeSkill": "Lâmina Maldita (3t): Causa 225% de dano sombrio e reduz cura inimiga em 50%."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_infantaria_pct",
     "gddPercent": 26.0
    },
    {
     "key": "reducao_ataque_inimigo_pct",
     "gddPercent": 18.0
    }
   ],
   "passiveSkill": "Aura de Terror: Reduz a defesa dos atacantes em 15%."
  },
  "supremeSkill": "Eclipse Negro: Converte 25% do dano causado pela infantaria em cura para o exército."
 },
 {
  "id": "HER_14",
  "name": "Hector, o Príncipe de Troia",
  "title": "Defensor das Muralhas",
  "class": "Infantaria",
  "rarity": "Épico",
  "role": "Defesa de Guarnição",
  "lore": "Herói nobre que resistiu a dez anos de cerco, mestre em defender cidades sitiadas.",
  "artDirection": "Armadura de bronze polido, elmo com crina de cavalo branca, lança e escudo pesado.",
  "canonicalKey": null,
  "base": {
   "attack": 150,
   "defense": 185,
   "health": 1920,
   "marchSpeedBonusGddPercent": 8.0
  },
  "scalingPerLevel": {
   "attack": 19,
   "defense": 19,
   "health": 232
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_infantaria_pct",
     "gddPercent": 24.0
    }
   ],
   "activeSkill": "Contra-Investida Troiana (3t): Causa 190% de dano e aumenta defesa aliada em 20%."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_todas_tropas_pct",
     "gddPercent": 26.0
    },
    {
     "key": "bonus_defesa_infantaria_pct",
     "gddPercent": 35.0
    }
   ],
   "passiveSkill": "Muralha de Troia: Aumenta o ataque das torres de defesa da cidade em 35%."
  },
  "supremeSkill": "Último Bastião: Quando a cidade é atacada, todas as tropas ganham +25% de vida."
 },
 {
  "id": "HER_15",
  "name": "Aldric, o Recruta Veterano",
  "title": "Sargento da Guarda",
  "class": "Infantaria",
  "rarity": "Comum",
  "role": "Início de Jogo e Treinamento",
  "lore": "Um sargento experiente que treina novos recrutas com eficiência.",
  "artDirection": "Cota de malha simples, espada longa de aço e escudo de madeira reforçada.",
  "canonicalKey": null,
  "base": {
   "attack": 105,
   "defense": 115,
   "health": 1300,
   "marchSpeedBonusGddPercent": 10.0
  },
  "scalingPerLevel": {
   "attack": 12,
   "defense": 12,
   "health": 150
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_infantaria_pct",
     "gddPercent": 12.0
    }
   ],
   "activeSkill": "Golpe Firme (3t): Causa 140% de dano físico."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_infantaria_pct",
     "gddPercent": 14.0
    },
    {
     "key": "velocidade_treinamento_geral_pct",
     "gddPercent": 10.0
    }
   ],
   "passiveSkill": "Treinamento Básico: Reduz custo de treinamento da infantaria em 10%."
  },
  "supremeSkill": "Veterano de Guerra: Aumenta a experiência ganha por heróis em 15%."
 },
 {
  "id": "HER_16",
  "name": "Alexandre, o Grande",
  "title": "Conquistador do Mundo",
  "class": "Cavalaria",
  "rarity": "Mítico",
  "role": "Liderança de Cavalaria e Rally",
  "lore": "O maior estrategista militar da história, lidera cargas de cavalaria imparáveis em qualquer terreno.",
  "artDirection": "Armadura dourada helenística, capa púrpura imperial, montado em seu corcel negro Bucéfalo.",
  "canonicalKey": null,
  "base": {
   "attack": 215,
   "defense": 175,
   "health": 1950,
   "marchSpeedBonusGddPercent": 35.0
  },
  "scalingPerLevel": {
   "attack": 28,
   "defense": 28,
   "health": 345
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cavalaria_pct",
     "gddPercent": 45.0
    },
    {
     "key": "bonus_ataque_rally_pct",
     "gddPercent": 25.0
    }
   ],
   "activeSkill": "Falange Companheira (3t): Causa 260% de dano e aumenta o ataque de todo o exército em 20%."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_cavalaria_pct",
     "gddPercent": 30.0
    },
    {
     "key": "bonus_velocidade_marcha_pct",
     "gddPercent": 25.0
    }
   ],
   "passiveSkill": "Genialidade Tática: Reduz o dano recebido de habilidades em 20%."
  },
  "supremeSkill": "Império Sem Fim: Aumenta a capacidade de marcha em 25% e o ataque da cavalaria em 35%."
 },
 {
  "id": "HER_17",
  "name": "Genghis Khan, o Flagelo das Estepes",
  "title": "Senhor dos Cavaleiros",
  "class": "Cavalaria",
  "rarity": "Mítico",
  "role": "Velocidade Extrema e Dano Crítico",
  "lore": "Governante supremo das hordas montadas, ataca com a velocidade do vento e desaparece antes da retaliação.",
  "artDirection": "Armadura lamelar mongol ornamentada, arco composto, sabre curvo e corcel branco.",
  "canonicalKey": "genghis_khan",
  "base": {
   "attack": 225,
   "defense": 145,
   "health": 1750,
   "marchSpeedBonusGddPercent": 45.0
  },
  "scalingPerLevel": {
   "attack": 28,
   "defense": 28,
   "health": 345
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cavalaria_pct",
     "gddPercent": 50.0
    },
    {
     "key": "velocidade_marcha_cavalaria_pct",
     "gddPercent": 45.0
    }
   ],
   "activeSkill": "Tempestade de Flechas Montada (2t): Causa 240% de dano e ataca duas vezes."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_cavalaria_pct",
     "gddPercent": 20.0
    },
    {
     "key": "esquiva_cavalaria_pct",
     "gddPercent": 18.0
    }
   ],
   "passiveSkill": "Tática de Fuga Simulada: 25% de chance de evadir completamente um ataque inimigo."
  },
  "supremeSkill": "Conquista das Estepes: Nos primeiros 2 turnos, a cavalaria causa +60% de dano crítico."
 },
 {
  "id": "HER_18",
  "name": "Lancelot, o Cavaleiro do Lago",
  "title": "Campeão da Távola",
  "class": "Cavalaria",
  "rarity": "Lendário",
  "role": "Duelo de Cavalaria e Perfuração",
  "lore": "O mais habilidoso cavaleiro de Camelot, sua lança perfura até as armaduras mais espessas.",
  "artDirection": "Armadura prateada brilhante com detalhes azuis, lança de justa dourada e cavalo branco blindado.",
  "canonicalKey": null,
  "base": {
   "attack": 200,
   "defense": 160,
   "health": 1820,
   "marchSpeedBonusGddPercent": 30.0
  },
  "scalingPerLevel": {
   "attack": 23,
   "defense": 23,
   "health": 285
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cavalaria_pct",
     "gddPercent": 42.0
    },
    {
     "key": "penetracao_armadura_pct",
     "gddPercent": 30.0
    }
   ],
   "activeSkill": "Investida Perfurante (2t): Causa 245% de dano direto na linha de trás inimiga."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_cavalaria_pct",
     "gddPercent": 26.0
    }
   ],
   "passiveSkill": "Honra Cavalheiresca: Imune a atordoamento e confusão."
  },
  "supremeSkill": "Lança do Destino: Ignora 40% da defesa da infantaria inimiga."
 },
 {
  "id": "HER_19",
  "name": "Saladin, o Sultão do Deserto",
  "title": "Guardião do Oriente",
  "class": "Cavalaria",
  "rarity": "Lendário",
  "role": "Cavalaria Leve e Resistência Mágica",
  "lore": "Líder sábio e invencível que comanda cavaleiros ágeis capazes de anular habilidades inimigas.",
  "artDirection": "Turbante dourado com joia esmeralda, cota de malha fina, cimitarra curva e cavalo árabe.",
  "canonicalKey": null,
  "base": {
   "attack": 185,
   "defense": 175,
   "health": 1880,
   "marchSpeedBonusGddPercent": 32.0
  },
  "scalingPerLevel": {
   "attack": 23,
   "defense": 23,
   "health": 285
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cavalaria_pct",
     "gddPercent": 38.0
    },
    {
     "key": "reducao_dano_habilidade_pct",
     "gddPercent": 25.0
    }
   ],
   "activeSkill": "Cimitarra do Deserto (3t): Causa 220% de dano e silencia habilidades inimigas por 1 turno."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_cavalaria_pct",
     "gddPercent": 34.0
    },
    {
     "key": "bonus_vida_cavalaria_pct",
     "gddPercent": 25.0
    }
   ],
   "passiveSkill": "Sabedoria do Sultão: Reduz o dano de habilidades de heróis inimigos em 30%."
  },
  "supremeSkill": "Miragem das Areias: Aumenta a defesa e vida da cavalaria em 30%."
 },
 {
  "id": "HER_20",
  "name": "Attila, o Flagelo de Deus",
  "title": "Terror das Fronteiras",
  "class": "Cavalaria",
  "rarity": "Lendário",
  "role": "Saque e Destruição de Cidades",
  "lore": "Líder implacável dos hunos que reduz cidades a cinzas e pilha recursos massivos.",
  "artDirection": "Armadura de couro e ferro escuro, capacete com chifres curtos, espada larga e cavalo negro.",
  "canonicalKey": null,
  "base": {
   "attack": 210,
   "defense": 140,
   "health": 1720,
   "marchSpeedBonusGddPercent": 38.0
  },
  "scalingPerLevel": {
   "attack": 23,
   "defense": 23,
   "health": 285
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cavalaria_pct",
     "gddPercent": 44.0
    },
    {
     "key": "bonus_saque_recursos_pct",
     "gddPercent": 45.0
    }
   ],
   "activeSkill": "Pilhagem Brutal (2t): Causa 235% de dano e rouba 15% do ataque do alvo."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_contra_atacantes_pct",
     "gddPercent": 25.0
    }
   ],
   "passiveSkill": "Terror dos Hunos: Reduz a moral e o ataque das tropas inimigas em 18%."
  },
  "supremeSkill": "Cinzas e Ouro: Dobra os recursos saqueados após vencer um cerco."
 },
 {
  "id": "HER_21",
  "name": "Joana d'Arc, a Donzela de Orleans",
  "title": "Porta-Estandarte Sagrada",
  "class": "Cavalaria",
  "rarity": "Épico",
  "role": "Suporte de Exército Misto e Buffs",
  "lore": "Heroína inspiradora que ergue seu estandarte no campo de batalha, fortalecendo todas as tropas.",
  "artDirection": "Armadura prateada completa, cabelos curtos, segurando uma bandeira branca e dourada em um cavalo.",
  "canonicalKey": "joana_darc",
  "base": {
   "attack": 155,
   "defense": 165,
   "health": 1800,
   "marchSpeedBonusGddPercent": 25.0
  },
  "scalingPerLevel": {
   "attack": 19,
   "defense": 19,
   "health": 232
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_todas_tropas_pct",
     "gddPercent": 22.0
    },
    {
     "key": "bonus_ataque_cavalaria_pct",
     "gddPercent": 26.0
    }
   ],
   "activeSkill": "Estandarte da Esperança (3t): Aumenta o ataque e defesa de todas as tropas em 25% por 2 turnos."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_todas_tropas_pct",
     "gddPercent": 24.0
    },
    {
     "key": "regeneracao_furia_pct",
     "gddPercent": 20.0
    }
   ],
   "passiveSkill": "Inspiração Divina: Acelera o carregamento de habilidades de todos os aliados."
  },
  "supremeSkill": "Milagre de Orleans: Cura 15% da vida de todo o exército no turno 3."
 },
 {
  "id": "HER_22",
  "name": "Lu Bu, o Deus da Guerra",
  "title": "Imbatível Sob os Céus",
  "class": "Cavalaria",
  "rarity": "Lendário",
  "role": "Dano Solo Massivo",
  "lore": "O guerreiro mais feroz dos Três Reinos, montado no lendário corcel Lebre Vermelha.",
  "artDirection": "Elmo com duas longas penas de faisão, armadura ornamentada escarlate e alabarda gigante.",
  "canonicalKey": null,
  "base": {
   "attack": 230,
   "defense": 135,
   "health": 1700,
   "marchSpeedBonusGddPercent": 35.0
  },
  "scalingPerLevel": {
   "attack": 23,
   "defense": 23,
   "health": 285
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cavalaria_pct",
     "gddPercent": 48.0
    },
    {
     "key": "dano_critico_pct",
     "gddPercent": 35.0
    }
   ],
   "activeSkill": "Alabarda Celestial (2t): Causa 280% de dano massivo em área frontal."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_guarnicao_pct",
     "gddPercent": 28.0
    }
   ],
   "passiveSkill": "Fúria Incontrolável: Ganha +10% de ataque toda vez que sofre dano."
  },
  "supremeSkill": "Sem Igual: Causa +40% de dano contra heróis inimigos."
 },
 {
  "id": "HER_23",
  "name": "Alaric, o Cavaleiro Gótico",
  "title": "Quebrador de Impérios",
  "class": "Cavalaria",
  "rarity": "Épico",
  "role": "Anti-Arqueiros e Flanqueamento",
  "lore": "Especialista em contornar linhas de frente e dizimar arqueiros e armas de cerco.",
  "artDirection": "Armadura pesada de aço escurecido, capa de pele de urso e espada bastarda.",
  "canonicalKey": null,
  "base": {
   "attack": 180,
   "defense": 150,
   "health": 1700,
   "marchSpeedBonusGddPercent": 28.0
  },
  "scalingPerLevel": {
   "attack": 19,
   "defense": 19,
   "health": 232
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cavalaria_pct",
     "gddPercent": 34.0
    },
    {
     "key": "bonus_dano_contra_arqueiros_pct",
     "gddPercent": 40.0
    }
   ],
   "activeSkill": "Flanco Mortal (2t): Salta sobre a infantaria e causa 220% de dano direto aos arqueiros."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_cavalaria_pct",
     "gddPercent": 22.0
    }
   ],
   "passiveSkill": "Armadura Gótica: Reduz dano recebido de arqueiros em 28%."
  },
  "supremeSkill": "Queda de Roma: Causa +35% de dano contra estruturas e armas de cerco."
 },
 {
  "id": "HER_24",
  "name": "Sora, a Lanceira Celeste",
  "title": "Tempestade Prateada",
  "class": "Cavalaria",
  "rarity": "Épico",
  "role": "Cavalaria Rápida e Esquiva",
  "lore": "Cavaleira ágil montada em um corcel branco veloz como um raio.",
  "artDirection": "Armadura leve prateada e azul-celeste, lança longa com fita branca.",
  "canonicalKey": null,
  "base": {
   "attack": 175,
   "defense": 145,
   "health": 1620,
   "marchSpeedBonusGddPercent": 36.0
  },
  "scalingPerLevel": {
   "attack": 19,
   "defense": 19,
   "health": 232
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cavalaria_pct",
     "gddPercent": 32.0
    },
    {
     "key": "velocidade_marcha_cavalaria_pct",
     "gddPercent": 35.0
    }
   ],
   "activeSkill": "Investida Relâmpago (2t): Causa 200% de dano e aumenta a esquiva em 20%."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "esquiva_tropa_pct",
     "gddPercent": 16.0
    },
    {
     "key": "bonus_defesa_cavalaria_pct",
     "gddPercent": 20.0
    }
   ],
   "passiveSkill": "Vento Cortante: Contra-ataca sempre que esquiva de um golpe."
  },
  "supremeSkill": "Velocidade Supersônica: Garante o primeiro ataque em todos os turnos."
 },
 {
  "id": "HER_25",
  "name": "Vlad Dracul, o Empalador",
  "title": "Senhor da Noite",
  "class": "Cavalaria",
  "rarity": "Lendário",
  "role": "Terror e Dreno de Vida",
  "lore": "Príncipe sombrio da Valáquia que espalha pânico e absorve a vitalidade dos inimigos.",
  "artDirection": "Armadura negra com detalhes em rubi, capa vermelha por dentro e preta por fora, espada longa.",
  "canonicalKey": null,
  "base": {
   "attack": 198,
   "defense": 155,
   "health": 1780,
   "marchSpeedBonusGddPercent": 26.0
  },
  "scalingPerLevel": {
   "attack": 23,
   "defense": 23,
   "health": 285
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cavalaria_pct",
     "gddPercent": 38.0
    },
    {
     "key": "roubo_vida_cavalaria_pct",
     "gddPercent": 22.0
    }
   ],
   "activeSkill": "Banquete Carmesim (3t): Causa 230% de dano e cura o exército em 50% do dano causado."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "reducao_ataque_inimigo_pct",
     "gddPercent": 22.0
    },
    {
     "key": "bonus_defesa_cavalaria_pct",
     "gddPercent": 24.0
    }
   ],
   "passiveSkill": "Floresta de Lanças: Inimigos que atacam sofrem dano perfurante."
  },
  "supremeSkill": "Imortalidade Sombria: Revive 20% das tropas caídas ao final da batalha."
 },
 {
  "id": "HER_26",
  "name": "Boudica, a Rainha Celta",
  "title": "Fúria das Tribos",
  "class": "Cavalaria",
  "rarity": "Épico",
  "role": "Caça a Monstros e Cavalaria",
  "lore": "Rainha guerreira que comanda bigas e cavalaria rápida nas florestas do norte.",
  "artDirection": "Cabelos ruivos longos, pintura azul celta, torque de ouro no pescoço e lança.",
  "canonicalKey": null,
  "base": {
   "attack": 168,
   "defense": 142,
   "health": 1650,
   "marchSpeedBonusGddPercent": 32.0
  },
  "scalingPerLevel": {
   "attack": 19,
   "defense": 19,
   "health": 232
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cavalaria_pct",
     "gddPercent": 30.0
    },
    {
     "key": "bonus_dano_monstros_pct",
     "gddPercent": 45.0
    }
   ],
   "activeSkill": "Carga das Bigas (2t): Causa 195% de dano e reduz a defesa do alvo em 20%."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_cavalaria_pct",
     "gddPercent": 20.0
    }
   ],
   "passiveSkill": "Espírito Livre: Aumenta a velocidade de marcha e recuperação de vigor em 25%."
  },
  "supremeSkill": "Vingança Celta: Aumenta o ataque em 30% contra exércitos maiores."
 },
 {
  "id": "HER_27",
  "name": "Roland, o Paladino Real",
  "title": "Espada Durandal",
  "class": "Cavalaria",
  "rarity": "Raro",
  "role": "Cavalaria Equilibrada",
  "lore": "Nobre cavaleiro franco famoso por sua lealdade e coragem inabalável.",
  "artDirection": "Armadura azul e dourada com flor-de-lis, escudo e espada brilhante.",
  "canonicalKey": null,
  "base": {
   "attack": 142,
   "defense": 148,
   "health": 1580,
   "marchSpeedBonusGddPercent": 24.0
  },
  "scalingPerLevel": {
   "attack": 15,
   "defense": 15,
   "health": 188
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cavalaria_pct",
     "gddPercent": 24.0
    }
   ],
   "activeSkill": "Golpe de Durandal (3t): Causa 175% de dano físico."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_cavalaria_pct",
     "gddPercent": 24.0
    },
    {
     "key": "bonus_vida_cavalaria_pct",
     "gddPercent": 15.0
    }
   ],
   "passiveSkill": "Escudo da Fé: Reduz dano mágico recebido em 18%."
  },
  "supremeSkill": "Bravura de Roland: Aumenta ataque e defesa da cavalaria em 15%."
 },
 {
  "id": "HER_28",
  "name": "Tariq ibn Ziyad, o Conquistador",
  "title": "Lâmina do Estreito",
  "class": "Cavalaria",
  "rarity": "Épico",
  "role": "Ataque Anfíbio e Carga Rápida",
  "lore": "General destemido que queimou seus próprios navios para garantir a vitória total.",
  "artDirection": "Armadura mourisca dourada e branca, escudo redondo e lança longa.",
  "canonicalKey": null,
  "base": {
   "attack": 182,
   "defense": 148,
   "health": 1680,
   "marchSpeedBonusGddPercent": 30.0
  },
  "scalingPerLevel": {
   "attack": 19,
   "defense": 19,
   "health": 232
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cavalaria_pct",
     "gddPercent": 35.0
    },
    {
     "key": "bonus_dano_primeiro_turno_pct",
     "gddPercent": 30.0
    }
   ],
   "activeSkill": "Sem Retorno (3t): Causa 240% de dano, mas reduz a própria defesa em 10% por 1 turno."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_cavalaria_pct",
     "gddPercent": 20.0
    }
   ],
   "passiveSkill": "Determinação Absoluta: Imune a efeitos de recuo e medo."
  },
  "supremeSkill": "Conquista Relâmpago: Aumenta o dano da cavalaria nos 2 primeiros turnos em 40%."
 },
 {
  "id": "HER_29",
  "name": "Kaelen, o Cavaleiro das Sombras",
  "title": "Assassino Montado",
  "class": "Cavalaria",
  "rarity": "Épico",
  "role": "Emboscadas e Eliminação de Alvos",
  "lore": "Batedor letal que lidera ataques noturnos contra tropas desprevenidas.",
  "artDirection": "Capuz negro, armadura de couro reforçado e duas adagas curvas.",
  "canonicalKey": null,
  "base": {
   "attack": 190,
   "defense": 130,
   "health": 1550,
   "marchSpeedBonusGddPercent": 38.0
  },
  "scalingPerLevel": {
   "attack": 19,
   "defense": 19,
   "health": 232
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cavalaria_pct",
     "gddPercent": 36.0
    },
    {
     "key": "chance_critico_pct",
     "gddPercent": 25.0
    }
   ],
   "activeSkill": "Emboscada Noturna (2t): Causa 225% de dano crítico ao alvo com menor defesa."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "esquiva_tropa_pct",
     "gddPercent": 15.0
    }
   ],
   "passiveSkill": "Manto das Trevas: Reduz a chance de ser detectado por torres de vigia."
  },
  "supremeSkill": "Golpe Fatal: +50% de dano contra tropas já enfraquecidas."
 },
 {
  "id": "HER_30",
  "name": "Galahad, o Escudeiro Montado",
  "title": "Patrulheiro Real",
  "class": "Cavalaria",
  "rarity": "Comum",
  "role": "Exploração e Velocidade",
  "lore": "Jovem cavaleiro encarregado de patrulhar as estradas do reino.",
  "artDirection": "Armadura leve de aço, capa azul curta e lança simples.",
  "canonicalKey": null,
  "base": {
   "attack": 110,
   "defense": 105,
   "health": 1250,
   "marchSpeedBonusGddPercent": 25.0
  },
  "scalingPerLevel": {
   "attack": 12,
   "defense": 12,
   "health": 150
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cavalaria_pct",
     "gddPercent": 14.0
    },
    {
     "key": "velocidade_marcha_pct",
     "gddPercent": 15.0
    }
   ],
   "activeSkill": "Investida Rápida (3t): Causa 145% de dano."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_cavalaria_pct",
     "gddPercent": 12.0
    }
   ],
   "passiveSkill": "Patrulha Constante: Aumenta a velocidade de exploração do mapa em 25%."
  },
  "supremeSkill": "Cavaleiro Promissor: Reduz custo de treinamento da cavalaria em 10%."
 },
 {
  "id": "HER_31",
  "name": "Artemis, a Deusa da Caça",
  "title": "Flecha Lunar",
  "class": "Arqueiros",
  "rarity": "Mítico",
  "role": "Arqueiros Supremos e Dano em Área",
  "lore": "Caçadora divina cujas flechas prateadas nunca erram o alvo, iluminando o campo de batalha.",
  "artDirection": "Armadura leve prateada e branca, arco celestial brilhante e tiara lunar.",
  "canonicalKey": null,
  "base": {
   "attack": 220,
   "defense": 145,
   "health": 1680,
   "marchSpeedBonusGddPercent": 25.0
  },
  "scalingPerLevel": {
   "attack": 28,
   "defense": 28,
   "health": 345
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_arqueiros_pct",
     "gddPercent": 48.0
    },
    {
     "key": "precisao_arqueiros_pct",
     "gddPercent": 35.0
    }
   ],
   "activeSkill": "Chuva de Estrelas Lunares (2t): Dispara 5 flechas de 120% de dano cada em alvos aleatórios."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_arqueiros_pct",
     "gddPercent": 28.0
    },
    {
     "key": "bonus_ataque_torres_pct",
     "gddPercent": 30.0
    }
   ],
   "passiveSkill": "Bênção da Lua: Arqueiros ganham +25% de esquiva e alcance aumentado."
  },
  "supremeSkill": "Caçada Divina: Arqueiros ignoram 35% da defesa inimiga e causam +30% de dano crítico."
 },
 {
  "id": "HER_32",
  "name": "Robin Hood, o Príncipe dos Ladrões",
  "title": "Flecha de Sherwood",
  "class": "Arqueiros",
  "rarity": "Lendário",
  "role": "Crítico, Roubo de Recursos e Evasão",
  "lore": "Arqueiro lendário que rouba dos ricos para fortalecer seu próprio exército.",
  "artDirection": "Capuz verde floresta, túnica de couro, arco longo de teixo e aljava cheia.",
  "canonicalKey": null,
  "base": {
   "attack": 195,
   "defense": 140,
   "health": 1620,
   "marchSpeedBonusGddPercent": 28.0
  },
  "scalingPerLevel": {
   "attack": 23,
   "defense": 23,
   "health": 285
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_arqueiros_pct",
     "gddPercent": 40.0
    },
    {
     "key": "bonus_saque_recursos_pct",
     "gddPercent": 35.0
    }
   ],
   "activeSkill": "Flecha Dividida (2t): Causa 220% de dano e rouba 15% da defesa do alvo."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "esquiva_arqueiros_pct",
     "gddPercent": 22.0
    },
    {
     "key": "bonus_defesa_arqueiros_pct",
     "gddPercent": 22.0
    }
   ],
   "passiveSkill": "Emboscada na Floresta: Reduz o dano recebido pela cavalaria inimiga em 25%."
  },
  "supremeSkill": "Tiro Certeiro: 100% de chance de crítico a cada 2 turnos."
 },
 {
  "id": "HER_33",
  "name": "Legolas, o Príncipe Élfico",
  "title": "Olhos de Falcão",
  "class": "Arqueiros",
  "rarity": "Lendário",
  "role": "Cadência de Tiro e Anti-Infantaria",
  "lore": "Arqueiro imortal de agilidade sobre-humana que dispara três flechas por segundo.",
  "artDirection": "Túnica élfica verde e dourada, cabelos loiros longos, arco longo ornamentado.",
  "canonicalKey": null,
  "base": {
   "attack": 205,
   "defense": 138,
   "health": 1600,
   "marchSpeedBonusGddPercent": 30.0
  },
  "scalingPerLevel": {
   "attack": 23,
   "defense": 23,
   "health": 285
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_arqueiros_pct",
     "gddPercent": 42.0
    },
    {
     "key": "velocidade_ataque_arqueiros_pct",
     "gddPercent": 30.0
    }
   ],
   "activeSkill": "Saraivada Élfica (2t): Causa 230% de dano em área e reduz velocidade inimiga."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_arqueiros_pct",
     "gddPercent": 24.0
    }
   ],
   "passiveSkill": "Passos Leves: Imune a armadilhas e terrenos difíceis."
  },
  "supremeSkill": "Mestre do Arco: Arqueiros disparam um ataque extra a cada 2 turnos."
 },
 {
  "id": "HER_34",
  "name": "Yi Sun-sin, o Almirante Arqueiro",
  "title": "Trovão dos Mares",
  "class": "Arqueiros",
  "rarity": "Lendário",
  "role": "Defesa de Cidade e Contra-Cerco",
  "lore": "Estrategista invicto que utiliza formações defensivas de arqueiros e artilharia.",
  "artDirection": "Armadura tradicional coreana azul e dourada, arco composto e espada longa.",
  "canonicalKey": null,
  "base": {
   "attack": 180,
   "defense": 175,
   "health": 1850,
   "marchSpeedBonusGddPercent": 15.0
  },
  "scalingPerLevel": {
   "attack": 23,
   "defense": 23,
   "health": 285
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_arqueiros_pct",
     "gddPercent": 36.0
    },
    {
     "key": "bonus_ataque_cerco_pct",
     "gddPercent": 25.0
    }
   ],
   "activeSkill": "Formação Tartaruga Naval (3t): Causa 210% de dano e aumenta escudo da guarnição em 25%."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_todas_tropas_pct",
     "gddPercent": 28.0
    },
    {
     "key": "bonus_defesa_arqueiros_pct",
     "gddPercent": 35.0
    }
   ],
   "passiveSkill": "Muralha de Flechas: Arqueiros na muralha causam +40% de dano."
  },
  "supremeSkill": "Invicto: Enquanto defender a cidade, arqueiros recebem 35% menos dano."
 },
 {
  "id": "HER_35",
  "name": "Sylvanas Windrunner, a Patrulheira Sombria",
  "title": "Flecha Negra",
  "class": "Arqueiros",
  "rarity": "Lendário",
  "role": "Silenciamento e Veneno",
  "lore": "Arqueira espectral cujas flechas amaldiçoadas silenciam magos e comandantes inimigos.",
  "artDirection": "Capuz roxo escuro, armadura negra com detalhes prateados, olhos brilhantes e arco sombrio.",
  "canonicalKey": null,
  "base": {
   "attack": 210,
   "defense": 135,
   "health": 1580,
   "marchSpeedBonusGddPercent": 26.0
  },
  "scalingPerLevel": {
   "attack": 23,
   "defense": 23,
   "health": 285
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_arqueiros_pct",
     "gddPercent": 44.0
    },
    {
     "key": "dano_veneno_pct",
     "gddPercent": 18.0
    }
   ],
   "activeSkill": "Flecha Silenciadora (3t): Causa 235% de dano e impede o herói inimigo de usar habilidades por 2 turnos."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_arqueiros_pct",
     "gddPercent": 20.0
    }
   ],
   "passiveSkill": "Sussurro Sombrio: Reduz a cura inimiga em 45%."
  },
  "supremeSkill": "Vingança da Banshee: Inimigos abatidos por arqueiros explodem causando dano em área."
 },
 {
  "id": "HER_36",
  "name": "William Tell, o Atirador de Elite",
  "title": "Precisão Absoluta",
  "class": "Arqueiros",
  "rarity": "Épico",
  "role": "Dano em Alvo Único e Penetração",
  "lore": "Mestre da besta pesada capaz de atravessar qualquer escudo a centenas de metros.",
  "artDirection": "Roupas alpinas de couro e lã, besta pesada de aço e virotes com ponta de diamante.",
  "canonicalKey": null,
  "base": {
   "attack": 185,
   "defense": 140,
   "health": 1600,
   "marchSpeedBonusGddPercent": 18.0
  },
  "scalingPerLevel": {
   "attack": 19,
   "defense": 19,
   "health": 232
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_arqueiros_pct",
     "gddPercent": 35.0
    },
    {
     "key": "penetracao_armadura_pct",
     "gddPercent": 30.0
    }
   ],
   "activeSkill": "Virote Perfurante (2t): Causa 250% de dano direto ignorando 50% da armadura."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_arqueiros_pct",
     "gddPercent": 22.0
    }
   ],
   "passiveSkill": "Olho Firme: Imune a efeitos de cegueira e redução de precisão."
  },
  "supremeSkill": "Tiro na Maçã: Dano crítico aumentado em 50%."
 },
 {
  "id": "HER_37",
  "name": "Atalanta, a Caçadora Veloz",
  "title": "Corredora dos Bosques",
  "class": "Arqueiros",
  "rarity": "Épico",
  "role": "Velocidade de Marcha e Caça",
  "lore": "Heroína grega mais rápida que qualquer homem, especialista em perseguir inimigos em fuga.",
  "artDirection": "Túnica curta de caça bronzeada, arco recurvo e botas aladas.",
  "canonicalKey": null,
  "base": {
   "attack": 172,
   "defense": 135,
   "health": 1550,
   "marchSpeedBonusGddPercent": 35.0
  },
  "scalingPerLevel": {
   "attack": 19,
   "defense": 19,
   "health": 232
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_arqueiros_pct",
     "gddPercent": 32.0
    },
    {
     "key": "velocidade_marcha_pct",
     "gddPercent": 30.0
    }
   ],
   "activeSkill": "Perseguição Implacável (2t): Causa 195% de dano (+35% se o inimigo estiver abaixo de 50% HP)."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "esquiva_tropa_pct",
     "gddPercent": 15.0
    }
   ],
   "passiveSkill": "Agilidade Selvagem: Aumenta a velocidade de caça a monstros em 35%."
  },
  "supremeSkill": "Flecha Dourada: Aumenta o ataque dos arqueiros em 28%."
 },
 {
  "id": "HER_38",
  "name": "Hou Yi, o Arqueiro Solar",
  "title": "Matador de Sóis",
  "class": "Arqueiros",
  "rarity": "Lendário",
  "role": "Dano de Fogo e Anti-Tanque",
  "lore": "Lendário arqueiro que derrubou nove sóis incandescentes com seu arco divino.",
  "artDirection": "Armadura imperial dourada e vermelha, arco flamejante e flechas solares.",
  "canonicalKey": null,
  "base": {
   "attack": 215,
   "defense": 142,
   "health": 1650,
   "marchSpeedBonusGddPercent": 20.0
  },
  "scalingPerLevel": {
   "attack": 23,
   "defense": 23,
   "health": 285
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_arqueiros_pct",
     "gddPercent": 45.0
    },
    {
     "key": "bonus_dano_contra_infantaria_pct",
     "gddPercent": 35.0
    }
   ],
   "activeSkill": "Flecha Solar Incandescente (3t): Causa 260% de dano de fogo em linha reta e queima por 2 turnos."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_arqueiros_pct",
     "gddPercent": 22.0
    }
   ],
   "passiveSkill": "Calor Escaldante: Reduz a defesa da infantaria inimiga em 20%."
  },
  "supremeSkill": "Nove Sóis: Cada ataque de arqueiro aplica acúmulos de queimadura."
 },
 {
  "id": "HER_39",
  "name": "Lyra, a Barda Arqueira",
  "title": "Melodia Mortal",
  "class": "Arqueiros",
  "rarity": "Épico",
  "role": "Suporte e Buff de Ataque",
  "lore": "Usa uma harpa-arco mágica que inspira aliados enquanto dispara flechas sônicas.",
  "artDirection": "Vestes elegantes azul-turquesa e prata, arco em formato de harpa dourada.",
  "canonicalKey": null,
  "base": {
   "attack": 150,
   "defense": 155,
   "health": 1680,
   "marchSpeedBonusGddPercent": 22.0
  },
  "scalingPerLevel": {
   "attack": 19,
   "defense": 19,
   "health": 232
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_arqueiros_pct",
     "gddPercent": 28.0
    },
    {
     "key": "bonus_ataque_todas_tropas_pct",
     "gddPercent": 15.0
    }
   ],
   "activeSkill": "Flecha Harmônica (3t): Causa 180% de dano e cura 8% da vida das tropas aliadas."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_arqueiros_pct",
     "gddPercent": 26.0
    },
    {
     "key": "cura_por_turno_pct",
     "gddPercent": 4.0
    }
   ],
   "passiveSkill": "Canção de Coragem: Aumenta o ataque dos arqueiros em 22%."
  },
  "supremeSkill": "Sinfonia da Vitória: Reduz o tempo de recarga de todas as habilidades em 1 turno."
 },
 {
  "id": "HER_40",
  "name": "Vex, o Besteiro Sombrio",
  "title": "Veneno Silencioso",
  "class": "Arqueiros",
  "rarity": "Raro",
  "role": "Dano Contínuo",
  "lore": "Mercenário especializado em emboscadas noturnas e virotes envenenados.",
  "artDirection": "Capa preta esfarrapada, máscara de couro, besta de repetição.",
  "canonicalKey": null,
  "base": {
   "attack": 145,
   "defense": 120,
   "health": 1420,
   "marchSpeedBonusGddPercent": 20.0
  },
  "scalingPerLevel": {
   "attack": 15,
   "defense": 15,
   "health": 188
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_arqueiros_pct",
     "gddPercent": 24.0
    },
    {
     "key": "dano_veneno_pct",
     "gddPercent": 10.0
    }
   ],
   "activeSkill": "Rajada Tóxica (2t): Causa 165% de dano e envenena por 2 turnos."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_arqueiros_pct",
     "gddPercent": 16.0
    }
   ],
   "passiveSkill": "Sombras: Reduz dano recebido à distância em 15%."
  },
  "supremeSkill": "Toxina Letal: Aumenta o dano contra alvos envenenados em 25%."
 },
 {
  "id": "HER_41",
  "name": "Kassandra, a Sentinela Real",
  "title": "Olhos da Muralha",
  "class": "Arqueiros",
  "rarity": "Raro",
  "role": "Defesa de Torres",
  "lore": "Capitã da guarda das torres, treina arqueiros para defender os muros do castelo.",
  "artDirection": "Armadura de couro batido e aço, arco longo e luneta de bronze.",
  "canonicalKey": null,
  "base": {
   "attack": 135,
   "defense": 145,
   "health": 1520,
   "marchSpeedBonusGddPercent": 12.0
  },
  "scalingPerLevel": {
   "attack": 15,
   "defense": 15,
   "health": 188
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_arqueiros_pct",
     "gddPercent": 20.0
    }
   ],
   "activeSkill": "Chuva Defensiva (3t): Causa 170% de dano na linha de frente inimiga."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_arqueiros_pct",
     "gddPercent": 26.0
    },
    {
     "key": "bonus_ataque_torres_pct",
     "gddPercent": 25.0
    }
   ],
   "passiveSkill": "Vantagem de Altura: Arqueiros na cidade ganham +20% de alcance."
  },
  "supremeSkill": "Guardiã do Portão: Aumenta a defesa da guarnição em 18%."
 },
 {
  "id": "HER_42",
  "name": "Orion, o Caçador Estelar",
  "title": "Guia das Constelações",
  "class": "Arqueiros",
  "rarity": "Épico",
  "role": "PvE e Precisão",
  "lore": "Rastreador mítico que utiliza a luz das estrelas para abater bestas colossais.",
  "artDirection": "Manto azul-marinho estrelado, arco de cristal e aljava brilhante.",
  "canonicalKey": null,
  "base": {
   "attack": 178,
   "defense": 142,
   "health": 1620,
   "marchSpeedBonusGddPercent": 28.0
  },
  "scalingPerLevel": {
   "attack": 19,
   "defense": 19,
   "health": 232
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_arqueiros_pct",
     "gddPercent": 34.0
    },
    {
     "key": "bonus_dano_monstros_pct",
     "gddPercent": 50.0
    }
   ],
   "activeSkill": "Flecha Constelação (2t): Causa 210% de dano (300% contra monstros)."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_arqueiros_pct",
     "gddPercent": 20.0
    }
   ],
   "passiveSkill": "Visão Noturna: Nunca erra ataques e ignora esquiva inimiga."
  },
  "supremeSkill": "Caçador Celestial: Aumenta recompensas de caça em 30%."
 },
 {
  "id": "HER_43",
  "name": "Mirella, a Arqueira de Gelo",
  "title": "Sopro Congelante",
  "class": "Arqueiros",
  "rarity": "Épico",
  "role": "Controle e Lentidão",
  "lore": "Arqueira das terras geladas cujas flechas congelam os pés dos inimigos.",
  "artDirection": "Armadura branca com peles árticas, arco de cristal de gelo.",
  "canonicalKey": null,
  "base": {
   "attack": 168,
   "defense": 148,
   "health": 1640,
   "marchSpeedBonusGddPercent": 20.0
  },
  "scalingPerLevel": {
   "attack": 19,
   "defense": 19,
   "health": 232
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_arqueiros_pct",
     "gddPercent": 32.0
    },
    {
     "key": "reducao_velocidade_inimiga_pct",
     "gddPercent": 25.0
    }
   ],
   "activeSkill": "Flecha Glacial (2t): Causa 190% de dano de gelo e reduz o ataque inimigo em 15%."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_arqueiros_pct",
     "gddPercent": 24.0
    }
   ],
   "passiveSkill": "Barreira de Gelo: Reduz o dano de investida da cavalaria em 25%."
  },
  "supremeSkill": "Inverno Rigoroso: 30% de chance de congelar o alvo por 1 turno."
 },
 {
  "id": "HER_44",
  "name": "Toby, o Vigia da Torre",
  "title": "Arqueiro Aprendiz",
  "class": "Arqueiros",
  "rarity": "Comum",
  "role": "Defesa Inicial",
  "lore": "Jovem arqueiro atento que alerta a cidade sobre aproximações inimigas.",
  "artDirection": "Túnica simples de algodão, capuz marrom e arco curto.",
  "canonicalKey": null,
  "base": {
   "attack": 108,
   "defense": 102,
   "health": 1220,
   "marchSpeedBonusGddPercent": 15.0
  },
  "scalingPerLevel": {
   "attack": 12,
   "defense": 12,
   "health": 150
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_arqueiros_pct",
     "gddPercent": 14.0
    }
   ],
   "activeSkill": "Tiro Rápido (3t): Causa 140% de dano."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_arqueiros_pct",
     "gddPercent": 12.0
    },
    {
     "key": "velocidade_treinamento_arqueiros_pct",
     "gddPercent": 10.0
    }
   ],
   "passiveSkill": "Alerta Precoce: Aumenta o tempo de aviso de ataques inimigos."
  },
  "supremeSkill": "Olho Bom: Aumenta precisão dos arqueiros em 10%."
 },
 {
  "id": "HER_45",
  "name": "Arquimedes, o Gênio da Mecânica",
  "title": "Mestre das Máquinas",
  "class": "Armas de Cerco",
  "rarity": "Mítico",
  "role": "Destruição de Muralhas e Engenharia",
  "lore": "O maior inventor da antiguidade, cria catapultas e raios solares que pulverizam fortalezas.",
  "artDirection": "Toga grega branca com detalhes dourados, pergaminhos, compasso e óculos de lente.",
  "canonicalKey": null,
  "base": {
   "attack": 210,
   "defense": 165,
   "health": 1750,
   "marchSpeedBonusGddPercent": 10.0
  },
  "scalingPerLevel": {
   "attack": 28,
   "defense": 28,
   "health": 345
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cerco_pct",
     "gddPercent": 55.0
    },
    {
     "key": "bonus_dano_muralha_pct",
     "gddPercent": 60.0
    }
   ],
   "activeSkill": "Raio Solar de Siracusa (3t): Causa 280% de dano de fogo e destrói 30% das armadilhas inimigas."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_cerco_pct",
     "gddPercent": 35.0
    },
    {
     "key": "bonus_ataque_torres_pct",
     "gddPercent": 45.0
    }
   ],
   "passiveSkill": "Engenharia Defensiva: Aumenta a vida da muralha em 40%."
  },
  "supremeSkill": "Eureka!: Armas de cerco atacam 25% mais rápido e causam dano em área."
 },
 {
  "id": "HER_46",
  "name": "Leonardo da Vinci, o Visionário",
  "title": "Arquiteto Renascentista",
  "class": "Armas de Cerco",
  "rarity": "Lendário",
  "role": "Pesquisa, Construção e Cerco",
  "lore": "Polímata brilhante que projeta tanques de madeira, balistas múltiplas e fortificações.",
  "artDirection": "Barba longa branca, boina renascentista vermelha, manto de veludo e projetos mecânicos.",
  "canonicalKey": null,
  "base": {
   "attack": 185,
   "defense": 175,
   "health": 1820,
   "marchSpeedBonusGddPercent": 12.0
  },
  "scalingPerLevel": {
   "attack": 23,
   "defense": 23,
   "health": 285
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cerco_pct",
     "gddPercent": 45.0
    },
    {
     "key": "velocidade_pesquisa_pct",
     "gddPercent": 20.0
    }
   ],
   "activeSkill": "Bombardeio Renascentista (3t): Causa 240% de dano perfurante em todas as fileiras."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_cerco_pct",
     "gddPercent": 32.0
    },
    {
     "key": "velocidade_construcao_pct",
     "gddPercent": 20.0
    }
   ],
   "passiveSkill": "Fortaleza Estrelada: Reduz dano de cerco recebido pela cidade em 35%."
  },
  "supremeSkill": "Mente Brilhante: Aumenta o ataque e defesa das armas de cerco em 35%."
 },
 {
  "id": "HER_47",
  "name": "Vulcano, o Ferreiro Divino",
  "title": "Senhor da Forja",
  "class": "Armas de Cerco",
  "rarity": "Lendário",
  "role": "Forja de Equipamentos e Dano Explosivo",
  "lore": "Mestre ferreiro que tempera projéteis de catapulta em lava vulcânica.",
  "artDirection": "Avental de couro pesado, braços musculosos com runas incandescentes, martelo de forja.",
  "canonicalKey": null,
  "base": {
   "attack": 195,
   "defense": 170,
   "health": 1850,
   "marchSpeedBonusGddPercent": 8.0
  },
  "scalingPerLevel": {
   "attack": 23,
   "defense": 23,
   "health": 285
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cerco_pct",
     "gddPercent": 48.0
    },
    {
     "key": "velocidade_forja_equipamentos_pct",
     "gddPercent": 30.0
    }
   ],
   "activeSkill": "Projétil de Magma (3t): Causa 250% de dano explosivo e reduz armadura inimiga em 25%."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_cerco_pct",
     "gddPercent": 30.0
    },
    {
     "key": "bonus_dano_armadilhas_pct",
     "gddPercent": 40.0
    }
   ],
   "passiveSkill": "Aço Temperado: Aumenta a defesa de todas as tropas em 18%."
  },
  "supremeSkill": "Mestre da Forja: Reduz o custo de materiais de forja em 20%."
 },
 {
  "id": "HER_48",
  "name": "Zhuge Liang, o Dragão Adormecido",
  "title": "Estrategista Supremo",
  "class": "Armas de Cerco",
  "rarity": "Lendário",
  "role": "Controle Tático e Armadilhas",
  "lore": "O mais brilhante estrategista militar, mestre em emboscadas, vento e bestas de repetição.",
  "artDirection": "Manto de seda azul e branco, chapéu de estrategista e leque de penas brancas.",
  "canonicalKey": null,
  "base": {
   "attack": 190,
   "defense": 180,
   "health": 1800,
   "marchSpeedBonusGddPercent": 15.0
  },
  "scalingPerLevel": {
   "attack": 23,
   "defense": 23,
   "health": 285
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cerco_pct",
     "gddPercent": 42.0
    },
    {
     "key": "bonus_ataque_todas_tropas_pct",
     "gddPercent": 20.0
    }
   ],
   "activeSkill": "Besta Chu-Ko-Nu (2t): Dispara 3 rajadas de 95% de dano cada."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_todas_tropas_pct",
     "gddPercent": 25.0
    },
    {
     "key": "bonus_dano_armadilhas_pct",
     "gddPercent": 45.0
    }
   ],
   "passiveSkill": "Estratégia da Cidade Vazia: Confunde atacantes, reduzindo seu ataque em 25% nos 2 primeiros turnos."
  },
  "supremeSkill": "Vento Leste: Amplifica todo dano elemental e de cerco em 30%."
 },
 {
  "id": "HER_49",
  "name": "Thorgar, o Engenheiro Anão",
  "title": "Mestre da Pólvora",
  "class": "Armas de Cerco",
  "rarity": "Épico",
  "role": "Canhões e Explosivos",
  "lore": "Especialista anão em pólvora negra e canhões pesados de longo alcance.",
  "artDirection": "Barba ruiva longa com anéis de ouro, óculos de proteção e canhão portátil.",
  "canonicalKey": null,
  "base": {
   "attack": 180,
   "defense": 155,
   "health": 1700,
   "marchSpeedBonusGddPercent": 5.0
  },
  "scalingPerLevel": {
   "attack": 19,
   "defense": 19,
   "health": 232
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cerco_pct",
     "gddPercent": 40.0
    },
    {
     "key": "dano_critico_cerco_pct",
     "gddPercent": 30.0
    }
   ],
   "activeSkill": "Bala de Canhão Explosiva (3t): Causa 230% de dano em área."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_cerco_pct",
     "gddPercent": 25.0
    }
   ],
   "passiveSkill": "Mina Terrestre: Causa dano massivo à infantaria que se aproxima da muralha."
  },
  "supremeSkill": "Pólvora Pura: Aumenta o alcance e dano das armas de cerco em 25%."
 },
 {
  "id": "HER_50",
  "name": "Helena, a Arquiteta Imperial",
  "title": "Construtora de Cidadelas",
  "class": "Armas de Cerco",
  "rarity": "Épico",
  "role": "Reparo de Muralhas e Defesa",
  "lore": "Engenheira chefe do império, capaz de reconstruir muralhas sob fogo inimigo.",
  "artDirection": "Armadura leve dourada e branca, plantas arquitetônicas e cetro de medição.",
  "canonicalKey": null,
  "base": {
   "attack": 145,
   "defense": 180,
   "health": 1850,
   "marchSpeedBonusGddPercent": 10.0
  },
  "scalingPerLevel": {
   "attack": 19,
   "defense": 19,
   "health": 232
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cerco_pct",
     "gddPercent": 26.0
    },
    {
     "key": "capacidade_carga_pct",
     "gddPercent": 30.0
    }
   ],
   "activeSkill": "Disparo de Balista (3t): Causa 185% de dano perfurante."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_muralha_pct",
     "gddPercent": 40.0
    },
    {
     "key": "velocidade_reparo_muralha_pct",
     "gddPercent": 45.0
    }
   ],
   "passiveSkill": "Alvenaria Reforçada: Reduz dano contra estruturas em 30%."
  },
  "supremeSkill": "Bastião Eterno: Restaura 15% da integridade da muralha após cada batalha."
 },
 {
  "id": "HER_51",
  "name": "Bram, o Demolidor",
  "title": "Quebra-Portões",
  "class": "Armas de Cerco",
  "rarity": "Raro",
  "role": "Aríetes e Dano em Muralha",
  "lore": "Comandante de aríetes pesados que derruba portões fortificados.",
  "artDirection": "Armadura de couro grosso, martelo de demolição e cicatrizes.",
  "canonicalKey": null,
  "base": {
   "attack": 155,
   "defense": 135,
   "health": 1580,
   "marchSpeedBonusGddPercent": 5.0
  },
  "scalingPerLevel": {
   "attack": 15,
   "defense": 15,
   "health": 188
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cerco_pct",
     "gddPercent": 28.0
    },
    {
     "key": "bonus_dano_muralha_pct",
     "gddPercent": 35.0
    }
   ],
   "activeSkill": "Impacto de Aríete (3t): Causa 200% de dano na muralha ou linha de frente."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_cerco_pct",
     "gddPercent": 18.0
    }
   ],
   "passiveSkill": "Madeira Blindada: Reduz dano de fogo recebido pelo cerco em 20%."
  },
  "supremeSkill": "Portões Abertos: Ignora 25% do bônus defensivo da muralha inimiga."
 },
 {
  "id": "HER_52",
  "name": "Mei, a Alquimista de Fogo",
  "title": "Chama Imperial",
  "class": "Armas de Cerco",
  "rarity": "Épico",
  "role": "Fogo Grego e Dano Contínuo",
  "lore": "Alquimista brilhante que utiliza bombas de fogo líquido que queimam até na água.",
  "artDirection": "Vestes orientais vermelhas e douradas, frascos alquímicos brilhantes na cintura.",
  "canonicalKey": null,
  "base": {
   "attack": 182,
   "defense": 140,
   "health": 1600,
   "marchSpeedBonusGddPercent": 12.0
  },
  "scalingPerLevel": {
   "attack": 19,
   "defense": 19,
   "health": 232
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cerco_pct",
     "gddPercent": 36.0
    },
    {
     "key": "dano_queimadura_pct",
     "gddPercent": 15.0
    }
   ],
   "activeSkill": "Bomba de Fogo Grego (2t): Causa 205% de dano de fogo e queima por 3 turnos."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_dano_fosso_fogo_pct",
     "gddPercent": 40.0
    }
   ],
   "passiveSkill": "Fosso Flamejante: Aumenta o dano das armadilhas de fogo em 35%."
  },
  "supremeSkill": "Inferno Alquímico: Inimigos queimados recebem +25% de dano de todas as fontes."
 },
 {
  "id": "HER_53",
  "name": "Garrick, o Mestre de Balistas",
  "title": "Sniper de Cerco",
  "class": "Armas de Cerco",
  "rarity": "Raro",
  "role": "Precisão de Cerco",
  "lore": "Veterano que calibra balistas gigantes para abater monstros e tropas pesadas.",
  "artDirection": "Túnica marrom, luvas de couro e ferramentas de calibração.",
  "canonicalKey": null,
  "base": {
   "attack": 148,
   "defense": 132,
   "health": 1500,
   "marchSpeedBonusGddPercent": 10.0
  },
  "scalingPerLevel": {
   "attack": 15,
   "defense": 15,
   "health": 188
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cerco_pct",
     "gddPercent": 25.0
    },
    {
     "key": "precisao_cerco_pct",
     "gddPercent": 20.0
    }
   ],
   "activeSkill": "Virote Gigante (3t): Causa 190% de dano perfurante."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_cerco_pct",
     "gddPercent": 20.0
    }
   ],
   "passiveSkill": "Posição Fortificada: Aumenta defesa do cerco em 22%."
  },
  "supremeSkill": "Calibragem Perfeita: Aumenta chance crítica das armas de cerco em 20%."
 },
 {
  "id": "HER_54",
  "name": "Pip, o Aprendiz de Cerco",
  "title": "Carregador de Catapulta",
  "class": "Armas de Cerco",
  "rarity": "Comum",
  "role": "Capacidade de Carga",
  "lore": "Jovem entusiasta que ajuda a transportar pedras e suprimentos para o exército.",
  "artDirection": "Roupas simples manchadas de fuligem e capacete de couro.",
  "canonicalKey": null,
  "base": {
   "attack": 100,
   "defense": 105,
   "health": 1200,
   "marchSpeedBonusGddPercent": 10.0
  },
  "scalingPerLevel": {
   "attack": 12,
   "defense": 12,
   "health": 150
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cerco_pct",
     "gddPercent": 12.0
    },
    {
     "key": "capacidade_carga_pct",
     "gddPercent": 20.0
    }
   ],
   "activeSkill": "Pedregulho (3t): Causa 135% de dano."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_cerco_pct",
     "gddPercent": 10.0
    }
   ],
   "passiveSkill": "Logística Simples: Aumenta capacidade de transporte de recursos em 15%."
  },
  "supremeSkill": "Treino de Engenharia: Reduz custo de treinamento de cerco em 10%."
 },
 {
  "id": "HER_55",
  "name": "Cleópatra, a Rainha do Nilo",
  "title": "Soberana da Abundância",
  "class": "Economia",
  "rarity": "Lendário",
  "role": "Coleta Suprema no Mapa",
  "lore": "Rainha carismática cuja presença multiplica as colheitas e a extração de recursos no mapa.",
  "artDirection": "Coroa dourada egípcia, vestido branco e ouro, joias de lápis-lazúli e cetro real.",
  "canonicalKey": null,
  "base": {
   "attack": 130,
   "defense": 150,
   "health": 1650,
   "marchSpeedBonusGddPercent": 30.0
  },
  "scalingPerLevel": {
   "attack": 23,
   "defense": 23,
   "health": 285
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "velocidade_coleta_mapa_pct",
     "gddPercent": 45.0
    },
    {
     "key": "capacidade_carga_pct",
     "gddPercent": 50.0
    }
   ],
   "activeSkill": "Bênção do Nilo (3t): Causa 160% de dano e reduz ataque inimigo em 15%."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_pontos_coleta_pct",
     "gddPercent": 35.0
    },
    {
     "key": "producao_recursos_cidade_pct",
     "gddPercent": 20.0
    }
   ],
   "passiveSkill": "Proteção Real: Tropas coletando recursos ganham +35% de defesa e vida."
  },
  "supremeSkill": "Tesouro do Faraó: Ganha +25% de recursos extras bônus ao finalizar qualquer coleta."
 },
 {
  "id": "HER_56",
  "name": "Mansa Musa, o Rei Dourado",
  "title": "Senhor das Riquezas",
  "class": "Economia",
  "rarity": "Lendário",
  "role": "Produção de Ouro e Comércio",
  "lore": "O governante mais rico do mundo, capaz de financiar impérios inteiros com suas caravanas.",
  "artDirection": "Manto real dourado ornamentado, coroa de ouro maciço e cetro incrustado de joias.",
  "canonicalKey": null,
  "base": {
   "attack": 125,
   "defense": 155,
   "health": 1700,
   "marchSpeedBonusGddPercent": 25.0
  },
  "scalingPerLevel": {
   "attack": 23,
   "defense": 23,
   "health": 285
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_saque_ouro_pct",
     "gddPercent": 50.0
    },
    {
     "key": "capacidade_carga_pct",
     "gddPercent": 45.0
    }
   ],
   "activeSkill": "Chuva de Moedas (3t): Causa 155% de dano e confunde inimigos por 1 turno."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "producao_ouro_cidade_pct",
     "gddPercent": 40.0
    },
    {
     "key": "protecao_armazem_pct",
     "gddPercent": 45.0
    }
   ],
   "passiveSkill": "Caravana Blindada: Aumenta a capacidade de proteção do armazém em 50%."
  },
  "supremeSkill": "Prosperidade Eterna: Aumenta a produção de todos os recursos da cidade em 25%."
 },
 {
  "id": "HER_57",
  "name": "Ceres, a Deusa da Colheita",
  "title": "Mãe da Terra Fértil",
  "class": "Economia",
  "rarity": "Épico",
  "role": "Produção de Comida e Madeira",
  "lore": "Divindade agrária que faz campos estéreis florescerem com alimentos para exércitos gigantes.",
  "artDirection": "Vestes verdes e douradas, coroa de espigas de trigo e foice dourada.",
  "canonicalKey": null,
  "base": {
   "attack": 115,
   "defense": 145,
   "health": 1600,
   "marchSpeedBonusGddPercent": 20.0
  },
  "scalingPerLevel": {
   "attack": 19,
   "defense": 19,
   "health": 232
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "velocidade_coleta_comida_madeira_pct",
     "gddPercent": 40.0
    }
   ],
   "activeSkill": "Vinhas Enredantes (3t): Causa 150% de dano e imobiliza por 1 turno."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "producao_comida_pct",
     "gddPercent": 35.0
    },
    {
     "key": "producao_madeira_pct",
     "gddPercent": 35.0
    }
   ],
   "passiveSkill": "Celeiro Cheio: Reduz o consumo de comida das tropas na cidade em 30%."
  },
  "supremeSkill": "Colheita Abundante: Aumenta a velocidade de coleta de comida e madeira em 45%."
 },
 {
  "id": "HER_58",
  "name": "Darius, o Mestre Minerador",
  "title": "Senhor das Profundezas",
  "class": "Economia",
  "rarity": "Épico",
  "role": "Coleta de Ferro e Mitril",
  "lore": "Especialista em mineração profunda que extrai metais raros para forjar armas lendárias.",
  "artDirection": "Armadura de ferro polido, picareta rúnica dourada e lanterna brilhante.",
  "canonicalKey": null,
  "base": {
   "attack": 135,
   "defense": 150,
   "health": 1620,
   "marchSpeedBonusGddPercent": 20.0
  },
  "scalingPerLevel": {
   "attack": 19,
   "defense": 19,
   "health": 232
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "velocidade_coleta_ferro_pct",
     "gddPercent": 40.0
    },
    {
     "key": "capacidade_carga_pct",
     "gddPercent": 30.0
    }
   ],
   "activeSkill": "Golpe de Picareta (3t): Causa 170% de dano perfurante."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "producao_ferro_pct",
     "gddPercent": 35.0
    },
    {
     "key": "bonus_defesa_pontos_coleta_pct",
     "gddPercent": 25.0
    }
   ],
   "passiveSkill": "Veio Rico: Aumenta a defesa das tropas em minas de ferro em 30%."
  },
  "supremeSkill": "Mestre Metalúrgico: Garante +20% de ferro extra em todas as coletas."
 },
 {
  "id": "HER_59",
  "name": "Aurelia, a Chanceler Real",
  "title": "Mestre da Administração",
  "class": "Economia",
  "rarity": "Épico",
  "role": "Velocidade de Construção e Pesquisa",
  "lore": "Administradora brilhante que otimiza os recursos e acelera o desenvolvimento do castelo.",
  "artDirection": "Vestido nobre azul e ouro, livro de leis e selo imperial.",
  "canonicalKey": null,
  "base": {
   "attack": 110,
   "defense": 140,
   "health": 1500,
   "marchSpeedBonusGddPercent": 15.0
  },
  "scalingPerLevel": {
   "attack": 19,
   "defense": 19,
   "health": 232
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "capacidade_carga_pct",
     "gddPercent": 25.0
    }
   ],
   "activeSkill": "Decreto Real (3t): Aumenta a defesa aliada em 20%."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "velocidade_construcao_pct",
     "gddPercent": 25.0
    },
    {
     "key": "velocidade_pesquisa_pct",
     "gddPercent": 25.0
    }
   ],
   "passiveSkill": "Gestão Eficiente: Reduz o custo de recursos para construir edifícios em 15%."
  },
  "supremeSkill": "Era de Ouro: Acelera construção, pesquisa e treinamento em 15% quando guarnecida."
 },
 {
  "id": "HER_60",
  "name": "Bartholomew, o Mercador",
  "title": "Príncipe do Comércio",
  "class": "Economia",
  "rarity": "Raro",
  "role": "Transporte e Carga",
  "lore": "Comerciante experiente que conhece todas as rotas seguras do continente.",
  "artDirection": "Casaco de veludo marrom e dourado, chapéu emplumado e bolsa de moedas.",
  "canonicalKey": null,
  "base": {
   "attack": 105,
   "defense": 125,
   "health": 1400,
   "marchSpeedBonusGddPercent": 28.0
  },
  "scalingPerLevel": {
   "attack": 15,
   "defense": 15,
   "health": 188
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "capacidade_carga_pct",
     "gddPercent": 40.0
    },
    {
     "key": "velocidade_marcha_pct",
     "gddPercent": 20.0
    }
   ],
   "activeSkill": "Suborno Tático (3t): Reduz o ataque inimigo em 15% por 2 turnos."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "reducao_taxa_mercado_pct",
     "gddPercent": 30.0
    }
   ],
   "passiveSkill": "Rotas Secretas: Aumenta a velocidade de transporte de recursos entre aliados em 50%."
  },
  "supremeSkill": "Lucro Máximo: Aumenta a capacidade de carga de todas as tropas em 45%."
 },
 {
  "id": "HER_61",
  "name": "Gilda, a Lenhadora Forte",
  "title": "Guardiã dos Bosques",
  "class": "Economia",
  "rarity": "Comum",
  "role": "Coleta de Madeira",
  "lore": "Trabalhadora incansável que lidera equipes de extração florestal.",
  "artDirection": "Camisa de flanela, calças de couro e machado de lenhador afiado.",
  "canonicalKey": null,
  "base": {
   "attack": 112,
   "defense": 110,
   "health": 1300,
   "marchSpeedBonusGddPercent": 18.0
  },
  "scalingPerLevel": {
   "attack": 12,
   "defense": 12,
   "health": 150
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "velocidade_coleta_madeira_pct",
     "gddPercent": 25.0
    }
   ],
   "activeSkill": "Corte Pesado (3t): Causa 145% de dano."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "producao_madeira_pct",
     "gddPercent": 20.0
    }
   ],
   "passiveSkill": "Madeira de Lei: Aumenta a produção de serrarias em 20%."
  },
  "supremeSkill": "Equipe Ágil: Aumenta a carga de madeira em 30%."
 },
 {
  "id": "HER_62",
  "name": "Barnaby, o Fazendeiro",
  "title": "Mestre dos Campos",
  "class": "Economia",
  "rarity": "Comum",
  "role": "Coleta de Comida",
  "lore": "Agricultor experiente que garante o abastecimento básico das tropas.",
  "artDirection": "Chapéu de palha, túnica rústica e forcado de ferro.",
  "canonicalKey": null,
  "base": {
   "attack": 102,
   "defense": 108,
   "health": 1280,
   "marchSpeedBonusGddPercent": 18.0
  },
  "scalingPerLevel": {
   "attack": 12,
   "defense": 12,
   "health": 150
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "velocidade_coleta_comida_pct",
     "gddPercent": 25.0
    }
   ],
   "activeSkill": "Investida Rústica (3t): Causa 135% de dano."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "producao_comida_pct",
     "gddPercent": 20.0
    }
   ],
   "passiveSkill": "Colheita Segura: Aumenta a produção de fazendas em 20%."
  },
  "supremeSkill": "Celeiro Farto: Aumenta a carga de comida em 30%."
 },
 {
  "id": "HER_63",
  "name": "Merlin, o Arquimago",
  "title": "Conselheiro dos Reis",
  "class": "Suporte / Arcano",
  "rarity": "Mítico",
  "role": "Liderança de Rally e Magia em Área",
  "lore": "O feiticeiro mais poderoso do reino, manipula os elementos para aniquilar exércitos inteiros.",
  "artDirection": "Manto azul-profundo com estrelas douradas, barba branca longa e cajado de cristal.",
  "canonicalKey": "merlin_arquimago",
  "base": {
   "attack": 225,
   "defense": 160,
   "health": 1750,
   "marchSpeedBonusGddPercent": 20.0
  },
  "scalingPerLevel": {
   "attack": 28,
   "defense": 28,
   "health": 345
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_todas_tropas_pct",
     "gddPercent": 32.0
    },
    {
     "key": "bonus_dano_habilidade_pct",
     "gddPercent": 40.0
    }
   ],
   "activeSkill": "Tempestade Arcana (3t): Causa 270% de dano mágico em todo o exército inimigo."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_todas_tropas_pct",
     "gddPercent": 28.0
    },
    {
     "key": "reducao_dano_habilidade_inimiga_pct",
     "gddPercent": 30.0
    }
   ],
   "passiveSkill": "Barreira Mística: Concede escudo mágico de 20% da vida máxima no início do combate."
  },
  "supremeSkill": "Sabedoria Milenar: Aumenta todos os atributos de um exército de Rally em 20%."
 },
 {
  "id": "HER_64",
  "name": "Morgana, a Feiticeira das Sombras",
  "title": "Rainha de Avalon",
  "class": "Suporte / Sombra",
  "rarity": "Lendário",
  "role": "Anti-Rally e Debuff em Massa",
  "lore": "Mestre das artes arcanas proibidas, especialista em desmantelar grandes ataques coordenados.",
  "artDirection": "Vestido longo preto e púrpura, coroa de chifres delicados e orbe sombrio flutuante.",
  "canonicalKey": null,
  "base": {
   "attack": 205,
   "defense": 165,
   "health": 1780,
   "marchSpeedBonusGddPercent": 20.0
  },
  "scalingPerLevel": {
   "attack": 23,
   "defense": 23,
   "health": 285
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "reducao_defesa_inimiga_pct",
     "gddPercent": 25.0
    },
    {
     "key": "bonus_ataque_todas_tropas_pct",
     "gddPercent": 24.0
    }
   ],
   "activeSkill": "Maldição de Avalon (3t): Causa 220% de dano e reduz ataque e defesa inimigos em 22%."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "reducao_ataque_rally_inimigo_pct",
     "gddPercent": 30.0
    },
    {
     "key": "bonus_defesa_todas_tropas_pct",
     "gddPercent": 26.0
    }
   ],
   "passiveSkill": "Névoa de Avalon: Reduz o dano recebido de ataques de Rally em 30%."
  },
  "supremeSkill": "Domínio Sombrio: Drena 10% dos atributos inimigos e transfere para os aliados."
 },
 {
  "id": "HER_65",
  "name": "Van Helsing, o Caçador de Monstros",
  "title": "Flagelo das Trevas",
  "class": "PvE / Caça",
  "rarity": "Lendário",
  "role": "Caça a Chefes Mundiais e Monstros",
  "lore": "Caçador implacável armado com relíquias sagradas e bestas de prata contra criaturas colossais.",
  "artDirection": "Chapéu de aba larga, sobretudo escuro de couro, besta de prata e estacas sagradas.",
  "canonicalKey": null,
  "base": {
   "attack": 195,
   "defense": 150,
   "health": 1700,
   "marchSpeedBonusGddPercent": 45.0
  },
  "scalingPerLevel": {
   "attack": 23,
   "defense": 23,
   "health": 285
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_dano_monstros_pct",
     "gddPercent": 75.0
    },
    {
     "key": "velocidade_marcha_monstros_pct",
     "gddPercent": 55.0
    }
   ],
   "activeSkill": "Tiro de Prata Sagrada (2t): Causa 240% de dano (380% contra monstros e chefes)."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "reducao_dano_monstros_pct",
     "gddPercent": 40.0
    }
   ],
   "passiveSkill": "Instinto de Caçador: Reduz o custo de vigor (stamina) para caçar monstros em 25%."
  },
  "supremeSkill": "Caçador Supremo: Dobra os baús e recompensas obtidos ao derrotar chefes do mapa."
 },
 {
  "id": "HER_66",
  "name": "Isolde, a Sacerdotisa da Luz",
  "title": "Mão da Misericórdia",
  "class": "Suporte / Cura",
  "rarity": "Épico",
  "role": "Cura em Batalha e Capacidade de Hospital",
  "lore": "Curandeira devota que salva milhares de soldados da morte certa nos campos de batalha.",
  "artDirection": "Vestes sacerdotais brancas e douradas, cajado com símbolo solar luminoso.",
  "canonicalKey": null,
  "base": {
   "attack": 135,
   "defense": 175,
   "health": 1850,
   "marchSpeedBonusGddPercent": 18.0
  },
  "scalingPerLevel": {
   "attack": 19,
   "defense": 19,
   "health": 232
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "cura_em_combate_pct",
     "gddPercent": 25.0
    },
    {
     "key": "bonus_vida_todas_tropas_pct",
     "gddPercent": 20.0
    }
   ],
   "activeSkill": "Luz Purificadora (3t): Cura 18% da vida de todas as tropas aliadas e remove debuffs."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "capacidade_hospital_pct",
     "gddPercent": 30.0
    },
    {
     "key": "velocidade_cura_hospital_pct",
     "gddPercent": 35.0
    }
   ],
   "passiveSkill": "Santuário: Aumenta a capacidade dos hospitais da cidade em 30%."
  },
  "supremeSkill": "Ressurreição Sagrada: 20% das tropas mortas em ataque retornam imediatamente como feridas."
 },
 {
  "id": "HER_67",
  "name": "Sun Tzu, o Mestre da Guerra",
  "title": "Autor da Arte da Guerra",
  "class": "Suporte / Estratégia",
  "rarity": "Épico",
  "role": "Versatilidade Total e Fúria",
  "lore": "O filósofo militar supremo cujos ensinamentos adaptam o exército a qualquer inimigo.",
  "artDirection": "Manto tradicional chinês de seda, rolos de bambu na mão e expressão serena.",
  "canonicalKey": null,
  "base": {
   "attack": 175,
   "defense": 175,
   "health": 1800,
   "marchSpeedBonusGddPercent": 20.0
  },
  "scalingPerLevel": {
   "attack": 19,
   "defense": 19,
   "health": 232
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_todas_tropas_pct",
     "gddPercent": 22.0
    },
    {
     "key": "bonus_dano_habilidade_pct",
     "gddPercent": 25.0
    }
   ],
   "activeSkill": "Arte da Guerra (3t): Causa 200% de dano e gera +150 de fúria para o exército."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_todas_tropas_pct",
     "gddPercent": 22.0
    },
    {
     "key": "reducao_dano_recebido_pct",
     "gddPercent": 15.0
    }
   ],
   "passiveSkill": "Conhece a Ti Mesmo: Reduz em 20% o dano de contra-vantagem das tropas inimigas."
  },
  "supremeSkill": "Vitória Sem Batalha: Aumenta todos os atributos em 18% quando o exército possui 3 ou mais tipos de tropa."
 },
 {
  "id": "HER_68",
  "name": "Geralt de Rívia, o Bruxo",
  "title": "Lobo Branco",
  "class": "PvE / Híbrido",
  "rarity": "Lendário",
  "role": "Caça a Monstros e Combate Tático",
  "lore": "Mutante caçador de monstros que utiliza poções alquímicas, sinais mágicos e duas espadas.",
  "artDirection": "Cabelos brancos presos, cicatriz no olho, armadura de couro escuro e duas espadas nas costas.",
  "canonicalKey": null,
  "base": {
   "attack": 200,
   "defense": 160,
   "health": 1760,
   "marchSpeedBonusGddPercent": 35.0
  },
  "scalingPerLevel": {
   "attack": 23,
   "defense": 23,
   "health": 285
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_dano_monstros_pct",
     "gddPercent": 65.0
    },
    {
     "key": "bonus_ataque_todas_tropas_pct",
     "gddPercent": 22.0
    }
   ],
   "activeSkill": "Sinal de Igni & Prata (2t): Causa 230% de dano (320% em monstros) e aplica queimadura."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_contra_ataque_pct",
     "gddPercent": 25.0
    },
    {
     "key": "reducao_dano_monstros_pct",
     "gddPercent": 30.0
    }
   ],
   "passiveSkill": "Sinal de Quen: Cria um escudo mágico que absorve o próximo golpe crítico."
  },
  "supremeSkill": "Elixir Mutagênico: Aumenta ataque, defesa e velocidade de marcha em 22%."
 },
 {
  "id": "HER_69",
  "name": "Beatrice, a Embaixadora",
  "title": "Voz da Aliança",
  "class": "Suporte / Aliança",
  "rarity": "Raro",
  "role": "Reforços e Ajuda de Aliança",
  "lore": "Diplomata habilidosa que coordena reforços rápidos entre membros da mesma aliança.",
  "artDirection": "Vestido nobre vermelho e creme, pergaminho selado e broche da aliança.",
  "canonicalKey": null,
  "base": {
   "attack": 120,
   "defense": 140,
   "health": 1500,
   "marchSpeedBonusGddPercent": 30.0
  },
  "scalingPerLevel": {
   "attack": 15,
   "defense": 15,
   "health": 188
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "velocidade_marcha_rally_pct",
     "gddPercent": 35.0
    }
   ],
   "activeSkill": "Chamado de Socorro (3t): Aumenta a defesa dos aliados em 18%."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "capacidade_reforco_cidade_pct",
     "gddPercent": 30.0
    },
    {
     "key": "bonus_defesa_reforcos_pct",
     "gddPercent": 25.0
    }
   ],
   "passiveSkill": "Solidariedade: Aumenta a velocidade de marcha ao enviar reforços em 45%."
  },
  "supremeSkill": "União Faz a Força: Aumenta o ataque dos reforços guarnecidos em 25%."
 },
 {
  "id": "HER_70",
  "name": "Cedric, o Escudeiro Aprendiz",
  "title": "Novato Dedicado",
  "class": "Suporte / Iniciante",
  "rarity": "Comum",
  "role": "Experiência e Treinamento",
  "lore": "Um jovem escudeiro ansioso para aprender com os grandes generais do reino.",
  "artDirection": "Túnica simples azul, cinto de couro e espada de treino.",
  "canonicalKey": null,
  "base": {
   "attack": 100,
   "defense": 100,
   "health": 1200,
   "marchSpeedBonusGddPercent": 15.0
  },
  "scalingPerLevel": {
   "attack": 12,
   "defense": 12,
   "health": 150
  },
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_xp_heroi_pct",
     "gddPercent": 25.0
    }
   ],
   "activeSkill": "Golpe Esforçado (3t): Causa 130% de dano."
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "velocidade_treinamento_geral_pct",
     "gddPercent": 12.0
    }
   ],
   "passiveSkill": "Aprendizado Rápido: Aumenta a experiência ganha em batalhas em 25%."
  },
  "supremeSkill": "Potencial Oculto: Aumenta todos os atributos em 10% após o nível 30."
 }
];

const RAW_EQUIPMENT_SKINS = [
 {
  "id": "EQP_01",
  "name": "Armadura do Dragão Imperial",
  "rarity": "Lendário",
  "minHeroLevel": 40,
  "focus": "Infantaria e Liderança",
  "lore": "Forjada com escamas de dragão ancião e ouro celestial, símbolo máximo de poder militar.",
  "artDirection": "Elmo com asas de dragão douradas, peitoral negro com veias de fogo, espada flamejante e escudo dracônico.",
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_infantaria_pct",
     "gddPercent": 38.0
    },
    {
     "key": "bonus_ataque_todas_tropas_pct",
     "gddPercent": 18.0
    },
    {
     "key": "dano_critico_pct",
     "gddPercent": 15.0
    }
   ]
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_infantaria_pct",
     "gddPercent": 35.0
    },
    {
     "key": "bonus_vida_todas_tropas_pct",
     "gddPercent": 20.0
    }
   ]
  },
  "setBonus6Pieces": "Ira do Dragão: +20% de dano de habilidade para o herói equipado."
 },
 {
  "id": "EQP_02",
  "name": "Traje do Cavaleiro Tempestuoso",
  "rarity": "Lendário",
  "minHeroLevel": 40,
  "focus": "Cavalaria e Velocidade",
  "lore": "Armadura leve encantada com raios que transforma cargas de cavalaria em trovões imparáveis.",
  "artDirection": "Armadura azul-elétrico e prata com detalhes de relâmpagos, capa esvoaçante e lança energética.",
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cavalaria_pct",
     "gddPercent": 42.0
    },
    {
     "key": "velocidade_marcha_cavalaria_pct",
     "gddPercent": 35.0
    },
    {
     "key": "penetracao_armadura_pct",
     "gddPercent": 18.0
    }
   ]
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_cavalaria_pct",
     "gddPercent": 25.0
    },
    {
     "key": "esquiva_tropa_pct",
     "gddPercent": 12.0
    }
   ]
  },
  "setBonus6Pieces": "Carga Supersônica: Aumenta o ataque da cavalaria nos 2 primeiros turnos em 30%."
 },
 {
  "id": "EQP_03",
  "name": "Manto do Caçador Élfico",
  "rarity": "Lendário",
  "minHeroLevel": 40,
  "focus": "Arqueiros e Precisão",
  "lore": "Tecido com seda lunar e folhas de prata, permite disparos letais a distâncias impossíveis.",
  "artDirection": "Capuz verde-esmeralda com bordados dourados, peitoral de couro élfico e arco longo luminoso.",
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_arqueiros_pct",
     "gddPercent": 42.0
    },
    {
     "key": "precisao_arqueiros_pct",
     "gddPercent": 25.0
    },
    {
     "key": "velocidade_ataque_arqueiros_pct",
     "gddPercent": 20.0
    }
   ]
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_arqueiros_pct",
     "gddPercent": 28.0
    },
    {
     "key": "esquiva_contra_distancia_pct",
     "gddPercent": 22.0
    }
   ]
  },
  "setBonus6Pieces": "Chuva Mortal: Arqueiros têm 25% de chance de disparar uma flecha dupla."
 },
 {
  "id": "EQP_04",
  "name": "Conjunto do Cerco Titânico",
  "rarity": "Lendário",
  "minHeroLevel": 40,
  "focus": "Armas de Cerco e Demolição",
  "lore": "Equipamento pesado de engenharia arcana capaz de pulverizar muralhas de nível máximo.",
  "artDirection": "Armadura de bronze e aço reforçado com engrenagens rúnicas, manoplas pesadas e martelo.",
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cerco_pct",
     "gddPercent": 48.0
    },
    {
     "key": "bonus_dano_muralha_pct",
     "gddPercent": 45.0
    },
    {
     "key": "capacidade_carga_pct",
     "gddPercent": 30.0
    }
   ]
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_cerco_pct",
     "gddPercent": 32.0
    },
    {
     "key": "bonus_ataque_torres_pct",
     "gddPercent": 35.0
    }
   ]
  },
  "setBonus6Pieces": "Demolição Total: Ignora 30% da defesa da muralha inimiga."
 },
 {
  "id": "EQP_05",
  "name": "Regalia do Arquimago Cósmico",
  "rarity": "Mítico",
  "minHeroLevel": 50,
  "focus": "Exército Misto e Habilidades",
  "lore": "Vestes tecidas com poeira estelar que amplificam exponencialmente o poder mágico do herói.",
  "artDirection": "Manto índigo brilhante com constelações animadas, coroa flutuante e cajado astral.",
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_todas_tropas_pct",
     "gddPercent": 32.0
    },
    {
     "key": "bonus_dano_habilidade_pct",
     "gddPercent": 35.0
    },
    {
     "key": "reducao_cooldown_pct",
     "gddPercent": 15.0
    }
   ]
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_todas_tropas_pct",
     "gddPercent": 32.0
    },
    {
     "key": "reducao_dano_habilidade_inimiga_pct",
     "gddPercent": 25.0
    }
   ]
  },
  "setBonus6Pieces": "Supremacia Arcana: Aumenta todos os atributos do exército em +15%."
 },
 {
  "id": "EQP_06",
  "name": "Égide do Bastião Glacial",
  "rarity": "Lendário",
  "minHeroLevel": 40,
  "focus": "Defesa Suprema de Cidade",
  "lore": "Armadura forjada no gelo eterno que torna a cidadela praticamente invulnerável a cercos.",
  "artDirection": "Placas espessas de gelo azul-safira e aço branco, escudo torre cristalino.",
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_infantaria_pct",
     "gddPercent": 18.0
    },
    {
     "key": "reducao_velocidade_inimiga_pct",
     "gddPercent": 20.0
    }
   ]
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_todas_tropas_pct",
     "gddPercent": 38.0
    },
    {
     "key": "bonus_vida_todas_tropas_pct",
     "gddPercent": 35.0
    },
    {
     "key": "bonus_defesa_muralha_pct",
     "gddPercent": 40.0
    }
   ]
  },
  "setBonus6Pieces": "Fortaleza Congelada: Reduz o dano recebido pela guarnição em 22%."
 },
 {
  "id": "EQP_07",
  "name": "Armadura do Carniceiro Carmesim",
  "rarity": "Épico",
  "minHeroLevel": 30,
  "focus": "PvP em Campo Aberto",
  "lore": "Banhada no sangue de mil batalhas, aumenta a sede de destruição do comandante.",
  "artDirection": "Armadura vermelho-sangue com espinhos negros, elmo demoníaco e machado duplo.",
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_campo_aberto_pct",
     "gddPercent": 34.0
    },
    {
     "key": "bonus_ataque_infantaria_pct",
     "gddPercent": 26.0
    },
    {
     "key": "roubo_vida_pct",
     "gddPercent": 12.0
    }
   ]
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_contra_ataque_pct",
     "gddPercent": 22.0
    },
    {
     "key": "bonus_defesa_infantaria_pct",
     "gddPercent": 18.0
    }
   ]
  },
  "setBonus6Pieces": "Sede de Sangue: Recupera 10% dos feridos após vencer uma batalha PvP."
 },
 {
  "id": "EQP_08",
  "name": "Traje do Caçador de Feras",
  "rarity": "Épico",
  "minHeroLevel": 25,
  "focus": "PvE (Monstros e Chefes)",
  "lore": "Feito com peles e presas de monstros colossais, ideal para caçadas no mapa mundial.",
  "artDirection": "Casaco de pele de lobo gigante, ombreiras de ossos de dragão e besta de prata.",
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_dano_monstros_pct",
     "gddPercent": 60.0
    },
    {
     "key": "velocidade_marcha_monstros_pct",
     "gddPercent": 45.0
    },
    {
     "key": "reducao_custo_vigor_pct",
     "gddPercent": 20.0
    }
   ]
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "reducao_dano_monstros_pct",
     "gddPercent": 30.0
    },
    {
     "key": "bonus_defesa_cavalaria_pct",
     "gddPercent": 15.0
    }
   ]
  },
  "setBonus6Pieces": "Troféu do Caçador: +35% de chance de drop duplo contra monstros."
 },
 {
  "id": "EQP_09",
  "name": "Vestimenta do Rei Mercador",
  "rarity": "Épico",
  "minHeroLevel": 25,
  "focus": "Coleta e Economia",
  "lore": "Traje luxuoso incrustado de ouro e esmeraldas que multiplica a extração de recursos.",
  "artDirection": "Manto dourado e púrpura, coroa de topázio, anéis mágicos e cetro da prosperidade.",
  "attackConfig": {
   "bonuses": [
    {
     "key": "velocidade_coleta_mapa_pct",
     "gddPercent": 40.0
    },
    {
     "key": "capacidade_carga_pct",
     "gddPercent": 50.0
    },
    {
     "key": "bonus_saque_recursos_pct",
     "gddPercent": 25.0
    }
   ]
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "producao_recursos_cidade_pct",
     "gddPercent": 25.0
    },
    {
     "key": "protecao_armazem_pct",
     "gddPercent": 40.0
    }
   ]
  },
  "setBonus6Pieces": "Toque Dourado: +20% de recursos bônus ao concluir qualquer coleta."
 },
 {
  "id": "EQP_10",
  "name": "Armadura do Paladino Sagrado",
  "rarity": "Épico",
  "minHeroLevel": 30,
  "focus": "Suporte, Cura e Hospital",
  "lore": "Armadura abençoada que protege os soldados e converte ferimentos fatais em recuperáveis.",
  "artDirection": "Armadura branca e dourada com asas esculpidas nas ombreiras e auréola luminosa.",
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_todas_tropas_pct",
     "gddPercent": 20.0
    },
    {
     "key": "cura_em_combate_pct",
     "gddPercent": 15.0
    }
   ]
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_todas_tropas_pct",
     "gddPercent": 24.0
    },
    {
     "key": "conversao_mortos_em_feridos_pct",
     "gddPercent": 18.0
    },
    {
     "key": "capacidade_hospital_pct",
     "gddPercent": 20.0
    }
   ]
  },
  "setBonus6Pieces": "Graça Divina: Cura 5% da vida das tropas aliadas ao final de cada turno."
 },
 {
  "id": "EQP_11",
  "name": "Manto do Assassino das Sombras",
  "rarity": "Épico",
  "minHeroLevel": 30,
  "focus": "Cavalaria Furtiva e Crítico",
  "lore": "Equipamento leve e silencioso feito para ataques surpresa devastadores.",
  "artDirection": "Capuz negro, armadura de couro sombrio com detalhes violeta e adagas gêmeas.",
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cavalaria_pct",
     "gddPercent": 32.0
    },
    {
     "key": "chance_critico_pct",
     "gddPercent": 24.0
    },
    {
     "key": "velocidade_marcha_pct",
     "gddPercent": 25.0
    }
   ]
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "esquiva_tropa_pct",
     "gddPercent": 16.0
    },
    {
     "key": "bloqueio_espionagem_pct",
     "gddPercent": 50.0
    }
   ]
  },
  "setBonus6Pieces": "Golpe nas Sombras: +40% de dano crítico nos primeiros 2 turnos."
 },
 {
  "id": "EQP_12",
  "name": "Armadura do Colosso de Obsidiana",
  "rarity": "Épico",
  "minHeroLevel": 30,
  "focus": "Infantaria Pesada e Tanque",
  "lore": "Forjada de rocha vulcânica negra, praticamente impenetrável por flechas e espadas.",
  "artDirection": "Placas maciças pretas com brilho âmbar nas fendas e escudo gigantesco.",
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_vida_infantaria_pct",
     "gddPercent": 28.0
    },
    {
     "key": "bonus_ataque_infantaria_pct",
     "gddPercent": 20.0
    }
   ]
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_infantaria_pct",
     "gddPercent": 36.0
    },
    {
     "key": "reducao_dano_arqueiros_pct",
     "gddPercent": 28.0
    }
   ]
  },
  "setBonus6Pieces": "Rocha Viva: Reduz todo dano físico recebido pela infantaria em 18%."
 },
 {
  "id": "EQP_13",
  "name": "Conjunto do Imperador Solar",
  "rarity": "Mítico",
  "minHeroLevel": 50,
  "focus": "Liderança de Rally (Reunião)",
  "lore": "A armadura suprema dos grandes líderes de aliança que comandam exércitos massivos.",
  "artDirection": "Armadura dourada radiante com capa solar flamejante e coroa imperial.",
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_rally_pct",
     "gddPercent": 35.0
    },
    {
     "key": "capacidade_marcha_pct",
     "gddPercent": 25.0
    },
    {
     "key": "bonus_ataque_todas_tropas_pct",
     "gddPercent": 28.0
    }
   ]
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_reforcos_pct",
     "gddPercent": 35.0
    },
    {
     "key": "bonus_vida_todas_tropas_pct",
     "gddPercent": 25.0
    }
   ]
  },
  "setBonus6Pieces": "Glória do Império: Aumenta ataque, defesa e vida de todos os aliados no Rally em 12%."
 },
 {
  "id": "EQP_14",
  "name": "Traje da Víbora Peçonhenta",
  "rarity": "Épico",
  "minHeroLevel": 30,
  "focus": "Veneno e Desgaste",
  "lore": "Armadura revestida com escamas de serpente venenosa que corrói os inimigos.",
  "artDirection": "Armadura verde-ácido e preta com detalhes de presas e névoa tóxica.",
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_arqueiros_pct",
     "gddPercent": 28.0
    },
    {
     "key": "dano_veneno_por_turno_pct",
     "gddPercent": 14.0
    },
    {
     "key": "reducao_cura_inimiga_pct",
     "gddPercent": 45.0
    }
   ]
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_dano_armadilhas_pct",
     "gddPercent": 30.0
    },
    {
     "key": "bonus_defesa_arqueiros_pct",
     "gddPercent": 20.0
    }
   ]
  },
  "setBonus6Pieces": "Toxina Corrosiva: Reduz a defesa dos inimigos envenenados em 20%."
 },
 {
  "id": "EQP_15",
  "name": "Armadura do Senhor do Abismo",
  "rarity": "Mítico",
  "minHeroLevel": 50,
  "focus": "Destruição Total e Debuff",
  "lore": "Forjada nas profundezas do submundo, espalha terror e fraqueza nas fileiras inimigas.",
  "artDirection": "Armadura negra demoníaca com chifres, olhos vermelhos nas ombreiras e aura sombria.",
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_todas_tropas_pct",
     "gddPercent": 36.0
    },
    {
     "key": "reducao_ataque_inimigo_pct",
     "gddPercent": 22.0
    },
    {
     "key": "roubo_vida_pct",
     "gddPercent": 16.0
    }
   ]
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_todas_tropas_pct",
     "gddPercent": 28.0
    },
    {
     "key": "reducao_vida_inimiga_pct",
     "gddPercent": 15.0
    }
   ]
  },
  "setBonus6Pieces": "Pesadelo Eterno: Inimigos perdem 5% de ataque e defesa a cada turno."
 },
 {
  "id": "EQP_16",
  "name": "Conjunto do Arquiteto Real",
  "rarity": "Raro",
  "minHeroLevel": 15,
  "focus": "Construção e Pesquisa",
  "lore": "Equipamento prático usado por governadores para acelerar obras no castelo.",
  "artDirection": "Túnica azul e prata com ferramentas douradas e pergaminhos.",
  "attackConfig": {
   "bonuses": [
    {
     "key": "capacidade_carga_pct",
     "gddPercent": 20.0
    }
   ]
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "velocidade_construcao_pct",
     "gddPercent": 22.0
    },
    {
     "key": "velocidade_pesquisa_pct",
     "gddPercent": 22.0
    }
   ]
  },
  "setBonus6Pieces": "Obra Acelerada: Reduz tempo de construção e pesquisa em 10% adicionais."
 },
 {
  "id": "EQP_17",
  "name": "Armadura do Recruta de Ferro",
  "rarity": "Comum",
  "minHeroLevel": 1,
  "focus": "Início de Jogo (Infantaria)",
  "lore": "Armadura padrão de aço forjado entregue aos novos comandantes do reino.",
  "artDirection": "Elmo aberto de aço, peitoral simples, luvas de couro e espada longa.",
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_infantaria_pct",
     "gddPercent": 10.0
    },
    {
     "key": "bonus_vida_infantaria_pct",
     "gddPercent": 8.0
    }
   ]
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_infantaria_pct",
     "gddPercent": 12.0
    }
   ]
  },
  "setBonus6Pieces": "Disciplina Inicial: Aumenta velocidade de treinamento em 8%."
 },
 {
  "id": "EQP_18",
  "name": "Traje do Cavaleiro Batedor",
  "rarity": "Comum",
  "minHeroLevel": 1,
  "focus": "Início de Jogo (Cavalaria)",
  "lore": "Equipamento leve que facilita a movimentação rápida pelo mapa.",
  "artDirection": "Jaqueta de couro reforçado, botas de montaria e lança leve.",
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cavalaria_pct",
     "gddPercent": 10.0
    },
    {
     "key": "velocidade_marcha_pct",
     "gddPercent": 15.0
    }
   ]
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_cavalaria_pct",
     "gddPercent": 10.0
    }
   ]
  },
  "setBonus6Pieces": "Galope Rápido: Aumenta velocidade de marcha contra monstros em 15%."
 },
 {
  "id": "EQP_19",
  "name": "Túnica do Arqueiro da Guarda",
  "rarity": "Comum",
  "minHeroLevel": 1,
  "focus": "Início de Jogo (Arqueiros)",
  "lore": "Vestimenta leve que oferece mobilidade para os arqueiros.",
  "artDirection": "Capuz verde escuro, braçadeiras de couro e arco curto.",
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_arqueiros_pct",
     "gddPercent": 12.0
    }
   ]
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_arqueiros_pct",
     "gddPercent": 10.0
    },
    {
     "key": "bonus_ataque_torres_pct",
     "gddPercent": 10.0
    }
   ]
  },
  "setBonus6Pieces": "Mira Firme: Aumenta precisão dos arqueiros em 10%."
 },
 {
  "id": "EQP_20",
  "name": "Uniforme do Coletor Real",
  "rarity": "Comum",
  "minHeroLevel": 1,
  "focus": "Início de Jogo (Coleta)",
  "lore": "Equipamento funcional com bolsas reforçadas para transporte de recursos.",
  "artDirection": "Túnica marrom resistente, cinto com ferramentas e mochila grande.",
  "attackConfig": {
   "bonuses": [
    {
     "key": "velocidade_coleta_mapa_pct",
     "gddPercent": 18.0
    },
    {
     "key": "capacidade_carga_pct",
     "gddPercent": 25.0
    }
   ]
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "producao_recursos_cidade_pct",
     "gddPercent": 10.0
    }
   ]
  },
  "setBonus6Pieces": "Carga Extra: Aumenta a capacidade de carga das tropas em 15%."
 },
 {
  "id": "EQP_21",
  "name": "Armadura do Legionário de Bronze",
  "rarity": "Raro",
  "minHeroLevel": 15,
  "focus": "Infantaria Intermediária",
  "lore": "Armadura clássica de bronze polido que oferece boa proteção na linha de frente.",
  "artDirection": "Elmo com crista, peitoral musculado de bronze e escudo redondo.",
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_infantaria_pct",
     "gddPercent": 18.0
    },
    {
     "key": "bonus_dano_contra_cavalaria_pct",
     "gddPercent": 20.0
    }
   ]
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_infantaria_pct",
     "gddPercent": 22.0
    }
   ]
  },
  "setBonus6Pieces": "Falange de Bronze: Reduz dano de investida recebido em 15%."
 },
 {
  "id": "EQP_22",
  "name": "Traje do Hussardo Alado",
  "rarity": "Raro",
  "minHeroLevel": 15,
  "focus": "Cavalaria Intermediária",
  "lore": "Armadura ornamentada com asas de penas nas costas que intimida inimigos.",
  "artDirection": "Peitoral de aço brilhante, asas brancas nas costas e sabre.",
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_cavalaria_pct",
     "gddPercent": 22.0
    },
    {
     "key": "velocidade_marcha_cavalaria_pct",
     "gddPercent": 20.0
    }
   ]
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_cavalaria_pct",
     "gddPercent": 16.0
    }
   ]
  },
  "setBonus6Pieces": "Carga Alada: Aumenta dano crítico da cavalaria em 15%."
 },
 {
  "id": "EQP_23",
  "name": "Conjunto do Besteiro Imperial",
  "rarity": "Raro",
  "minHeroLevel": 15,
  "focus": "Arqueiros e Cerco",
  "lore": "Equipamento reforçado para unidades de disparo pesado.",
  "artDirection": "Cota de malha sob tabardo vermelho e besta mecânica.",
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_arqueiros_pct",
     "gddPercent": 20.0
    },
    {
     "key": "bonus_ataque_cerco_pct",
     "gddPercent": 18.0
    }
   ]
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_arqueiros_pct",
     "gddPercent": 18.0
    },
    {
     "key": "bonus_defesa_cerco_pct",
     "gddPercent": 18.0
    }
   ]
  },
  "setBonus6Pieces": "Disparo Perfurante: Ignora 15% da armadura inimiga."
 },
 {
  "id": "EQP_24",
  "name": "Armadura da Fênix Renascida",
  "rarity": "Lendário",
  "minHeroLevel": 40,
  "focus": "Regeneração e Ressurreição",
  "lore": "Forjada com cinzas da fênix imortal, permite que o exército se recupere de perdas severas.",
  "artDirection": "Armadura dourada e vermelho-fogo com penas incandescentes e escudo flamejante.",
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_todas_tropas_pct",
     "gddPercent": 26.0
    },
    {
     "key": "dano_fogo_pct",
     "gddPercent": 20.0
    }
   ]
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "conversao_mortos_em_feridos_pct",
     "gddPercent": 25.0
    },
    {
     "key": "bonus_vida_todas_tropas_pct",
     "gddPercent": 28.0
    }
   ]
  },
  "setBonus6Pieces": "Renascimento das Cinzas: 20% das tropas mortas revivem após a batalha."
 },
 {
  "id": "EQP_25",
  "name": "Regalia do Soberano do Trono",
  "rarity": "Mítico",
  "minHeroLevel": 60,
  "focus": "Guerra de Tronos e Conquista Suprema",
  "lore": "A relíquia máxima reservada apenas aos imperadores que conquistaram a Capital Real.",
  "artDirection": "Armadura divina de platina, ouro e cristal celestial com coroa imperial suprema.",
  "attackConfig": {
   "bonuses": [
    {
     "key": "bonus_ataque_todas_tropas_pct",
     "gddPercent": 40.0
    },
    {
     "key": "bonus_dano_jogadores_pct",
     "gddPercent": 25.0
    },
    {
     "key": "penetracao_armadura_pct",
     "gddPercent": 25.0
    }
   ]
  },
  "defenseConfig": {
   "bonuses": [
    {
     "key": "bonus_defesa_todas_tropas_pct",
     "gddPercent": 40.0
    },
    {
     "key": "bonus_vida_todas_tropas_pct",
     "gddPercent": 35.0
    },
    {
     "key": "bonus_defesa_maravilhas_pct",
     "gddPercent": 35.0
    }
   ]
  },
  "setBonus6Pieces": "Decreto do Imperador: Aumenta todos os atributos (ATK/DEF/HP) em +20% em qualquer batalha."
 }
];

export const HERO_EXPANSION_CATALOG = Object.freeze(RAW_EXPANSION_HEROES.map(hero => {
  const rarity = HERO_EXPANSION_RARITY_CAPS[hero.rarity];
  return Object.freeze({
    ...hero,
    status: hero.canonicalKey ? "correspondente_jogavel" : "expansao_futura",
    canonicalName: hero.canonicalKey ? HERO_TEMPLATES[hero.canonicalKey].name : null,
    canonicalRarity: rarity.canonicalRarity,
    capPercent: rarity.capPercent,
    portrait: "em_producao",
    base: Object.freeze({
      ...hero.base,
      marchSpeedBonusNormalizedPercent: normalizeHeroPercent(hero.base.marchSpeedBonusGddPercent, hero.rarity),
    }),
    scalingPerLevel: Object.freeze(hero.scalingPerLevel),
    attackConfig: withHeroBonuses(hero.attackConfig, hero.rarity),
    defenseConfig: withHeroBonuses(hero.defenseConfig, hero.rarity),
    supremeSkillStatus: "proposta_aguardando_homologacao",
    // Fragmentos reais da raridade canônica; expansão futura ainda não
    // liberada, sem cobrança.
    fragmentsProposal: HERO_RARITY[rarity.canonicalRarity].fragments,
  });
}));

export const EQUIPMENT_SKIN_CATALOG = Object.freeze(RAW_EQUIPMENT_SKINS.map(skin => Object.freeze({
  ...skin,
  status: "expansao_futura",
  portrait: "em_producao",
  attackConfig: withSkinBonuses(skin.attackConfig),
  defenseConfig: withSkinBonuses(skin.defenseConfig),
  setBonusStatus: "proposta_aguardando_homologacao",
  unlockCostProposal: EQUIPMENT_SKIN_UNLOCK_COSTS[skin.rarity],
})));

export function getHeroEquipmentExpansionView() {
  return {
    title: "Pacote de expansão: 70 heróis e 25 skins de equipamentos · Clash of Izzy Oficial",
    heroGddAnchorPercent: HERO_EXPANSION_GDD_ANCHOR_PERCENT,
    skinGddAnchorPercent: EQUIPMENT_SKIN_GDD_ANCHOR_PERCENT,
    skinBonusCaps: SKIN_BONUS_CAPS,
    heroes: HERO_EXPANSION_CATALOG,
    equipmentSkins: EQUIPMENT_SKIN_CATALOG,
  };
}
