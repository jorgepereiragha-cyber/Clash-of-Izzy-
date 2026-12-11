// Catálogo do castelo do Clash of Izzy — níveis 1–30, Prestígio P1–P7,
// 16 edifícios e muralha. Referência publicada e funções puras de evolução.
//
// Regra de origem: este módulo NÃO cria economia nova. Cada número que já
// existe no servidor é espelhado aqui a partir da mesma fonte —
//   * custos base dos edifícios: BUILDINGS em worker.js (linhas 70–88),
//     fórmula ceil(base * nível) de buildingUpgradeOption;
//   * materiais do castelo: faixas de buildingUpgradeOption + CASTLE_MATERIALS;
//   * Prestígio: CASTLE_VIP_GEM_COSTS e getCastleVipBonuses em castle-vip.js;
//   * teto de ciências imperiais: IMPERIAL_VIP_CAPS em castle-science.js;
//   * duração de obra: calculateQueueDurationSeconds em kingdom-queue-rules.js;
//   * muralha: wall_max_hp = 5000 + nível*5000 e defesa =
//     50 + muralha*40 + torre*50 + castelo*10 (recalculateKingdomStats);
//   * defesas posicionáveis: DEFENSE_CATALOG e defenseLimit
//     em city-defense-rules.js (armadilha nv 3, torre nv 5, portão nv 7);
//   * marcha: base 400 + nível*2000 (march-capacity.js) e filas
//     (march-slots.js: 1 + castelo>=5 + castelo>=15 + pesquisa>=5 + pesquisa>=15);
//   * hospital: capacidade = nível*(100 + 2*Medicina de campanha)
//     (hospitalScienceCapacity em castle-science.js);
//   * dragões: portões de castelo em dragon-catalog.js
//     (Brasa de Arven nv 1; Garra da Névoa e Aurora Glacial nv 5;
//      Fúria Rúnica, Guardião Esmeralda e Asa do Abismo nv 12).
// O Worker continua autoritativo: o cliente nunca decide custo, nível,
// bônus ou saldo. Este módulo só publica a tabela e valida pedidos.
//
// Nomes: os 30 nomes de nível e os 7 nomes de Prestígio são novos e foram
// verificados como únicos em todo o repositório (grep, 0 ocorrências em
// 08/12/2026). Os 16 nomes de edifício são os rótulos canônicos já usados
// em worker.js BUILDINGS e kingdom.html — não são nomes novos.
// Arte: os 4 arquivos de estágio existem em assets/art/castle/ e
// assets/brand/izzy-city.webp e são exibidos na tela do reino por
// scripts/castle-stage-art.js (painel do castelo/Prestígio). Arte dedicada
// por nível ou por Prestígio individual não existe: está marcada como
// "em_producao", nunca como existente.
import {CASTLE_MAX_LEVEL,CASTLE_VIP_MAX_LEVEL,CASTLE_VIP_GEM_COSTS,getCastleVipBonuses} from "./castle-vip.js";
import {IMPERIAL_VIP_CAPS,hospitalScienceCapacity} from "./castle-science.js";
import {calculateQueueDurationSeconds} from "./kingdom-queue-rules.js";
import {marchSlots} from "./march-slots.js";
import {DEFENSE_CATALOG,defenseLimit} from "./city-defense-rules.js";

export const CASTLE_LEVEL_COUNT=CASTLE_MAX_LEVEL;
export const PRESTIGE_MAX_LEVEL=CASTLE_VIP_MAX_LEVEL;
export const TROOP_CAPACITY_PER_BARRACKS_LEVEL=500; // worker.js:306
export const RALLY_MAX_TOTAL_TROOPS=200000; // rally.js:12

export const CASTLE_ART=Object.freeze({
  stageP1:"/assets/art/castle/izzy-castelo-p1.webp",
  stageP3:"/assets/art/castle/izzy-castelo-p3.webp",
  stageP5:"/assets/art/castle/izzy-castelo-p5.webp",
  stageMax:"/assets/brand/izzy-city.webp",
  wallDamaged:"/assets/art/castle/izzy-muralha-danificada.webp"
});

// Estágios visuais do castelo por Prestígio (direção de arte da análise
// castelo/mapa): P1–P2 pedra simples, P3–P4 pedra trabalhada, P5 torres
// douradas, P6–P7 silhueta dourada máxima. A arte do estágio existe; arte
// dedicada a um Prestígio individual só existe para P1, P3 e P5.
export const CASTLE_VISUAL_STAGES=Object.freeze([
  Object.freeze({stage:"Pedra simples",prestigeMin:0,prestigeMax:2,art:CASTLE_ART.stageP1,artStatus:"existe"}),
  Object.freeze({stage:"Pedra trabalhada",prestigeMin:3,prestigeMax:4,art:CASTLE_ART.stageP3,artStatus:"existe"}),
  Object.freeze({stage:"Torres douradas",prestigeMin:5,prestigeMax:5,art:CASTLE_ART.stageP5,artStatus:"existe"}),
  Object.freeze({stage:"Dourado máximo",prestigeMin:6,prestigeMax:7,art:CASTLE_ART.stageMax,artStatus:"existe"})
]);
export function visualStageForPrestige(prestige=0){
  const p=Math.max(0,Math.min(PRESTIGE_MAX_LEVEL,Math.trunc(Number(prestige)||0)));
  return CASTLE_VISUAL_STAGES.find(s=>p>=s.prestigeMin&&p<=s.prestigeMax)||CASTLE_VISUAL_STAGES[0];
}
export function visualStageForCastleLevel(level=1){
  const n=clampCastleLevel(level);
  if(n>=30)return CASTLE_VISUAL_STAGES[3];
  if(n>=20)return CASTLE_VISUAL_STAGES[2];
  if(n>=10)return CASTLE_VISUAL_STAGES[1];
  return CASTLE_VISUAL_STAGES[0];
}

export function clampCastleLevel(value){
  const n=Math.trunc(Number(value));
  return Number.isFinite(n)?Math.max(1,Math.min(CASTLE_MAX_LEVEL,n)):1;
}
export function clampPrestige(value){
  const n=Math.trunc(Number(value));
  return Number.isFinite(n)?Math.max(0,Math.min(PRESTIGE_MAX_LEVEL,n)):0;
}

// Materiais do castelo por faixa de nível atual — espelho exato de
// buildingUpgradeOption("castle", nível). Nenhum material abaixo do nível 5.
export const CASTLE_MATERIAL_INFO=Object.freeze({
  royal_blueprint:Object.freeze({name:"Projeto Real",description:"Projeto especial para ampliar o Castelo."}),
  imperial_seal:Object.freeze({name:"Brasão Imperial",description:"Selo raro exigido nas grandes evoluções."}),
  power_crystal:Object.freeze({name:"Cristal de Poder",description:"Cristal usado para fortalecer o Castelo."}),
  imperial_crest:Object.freeze({name:"Brasão de Prestígio",description:"Material raro das evoluções avançadas."})
});
export function castleMaterialsForUpgrade(fromLevel){
  const n=Math.trunc(Number(fromLevel));
  if(!Number.isSafeInteger(n)||n<1||n>=CASTLE_MAX_LEVEL)return Object.freeze({});
  if(n>=25)return Object.freeze({imperial_crest:2,power_crystal:2});
  if(n>=20)return Object.freeze({imperial_crest:1,power_crystal:2});
  if(n>=15)return Object.freeze({power_crystal:2,imperial_seal:1});
  if(n>=10)return Object.freeze({imperial_seal:2,royal_blueprint:1});
  if(n>=5)return Object.freeze({royal_blueprint:2});
  return Object.freeze({});
}
// Custo para subir o castelo do nível `fromLevel` para `fromLevel + 1`.
// Espelho de buildingUpgradeOption("castle", fromLevel): recursos =
// ceil(base * nível), com base madeira 300 e pedra 200.
export function castleUpgradeCost(fromLevel){
  const n=Math.trunc(Number(fromLevel));
  if(!Number.isSafeInteger(n)||n<1||n>=CASTLE_MAX_LEVEL)return null;
  return Object.freeze({
    building:"castle",fromLevel:n,toLevel:n+1,
    cost:Object.freeze({wood:Math.ceil(300*n),stone:Math.ceil(200*n),food:0,iron:0}),
    materials:castleMaterialsForUpgrade(n)
  });
}
// Custo para subir um edifício do nível `fromLevel` para `fromLevel + 1`.
// Espelho de buildingUpgradeOption: recursos = ceil(base * nível); só o
// castelo exige materiais. Devolve null para edifício desconhecido ou nível 30.
export function buildingUpgradeCost(type,fromLevel){
  const def=BUILDING_CATALOG[type];
  const n=Math.trunc(Number(fromLevel));
  if(!def||!Number.isSafeInteger(n)||n<1||n>=CASTLE_MAX_LEVEL)return null;
  const cost={};
  for(const resource of ["wood","stone","food","iron"])cost[resource]=Math.ceil(def.baseCost[resource]*n);
  return Object.freeze({
    building:type,fromLevel:n,toLevel:n+1,cost:Object.freeze(cost),
    materials:type==="castle"?castleMaterialsForUpgrade(n):Object.freeze({})
  });
}
export function buildingBaseCost(type){
  const def=BUILDING_CATALOG[type];
  return def?Object.freeze({...def.baseCost}):null;
}

// ---------------------------------------------------------------------------
// Níveis do castelo 1–30. Cada nível tem nome próprio, função própria,
// desbloqueios próprios e detalhe visual próprio. Custo, materiais, base de
// marcha (400 + nível*2000) e teto de edifícios (nível do castelo) são
// derivados das fórmulas do servidor, nunca inventados.
// ---------------------------------------------------------------------------
const CASTLE_LEVEL_DEFS=[
  {level:1,name:"Paliçada do Fundador",role:"Fundação do reino: o castelo nasce e trava o nível de todos os edifícios em 1.",visualDetail:"Paliçada de madeira ao redor de um torreão simples.",extraUnlocks:["Fundação do reino","Dragão Brasa de Arven liberado","1 fila de marcha"]},
  {level:2,name:"Posto de Madeira",role:"Primeira ampliação: madeira e pedra passam a sustentar obras maiores.",visualDetail:"Posto de madeira com cerca reforçada e bandeira do reino.",extraUnlocks:[]},
  {level:3,name:"Muralha de Estacas",role:"A muralha de estacas permite posicionar a primeira defesa, a Armadilha.",visualDetail:"Estacas afiadas cercam o pátio; primeira armadilha visível no portão.",extraUnlocks:["Defesa posicionável: Armadilha"]},
  {level:4,name:"Torreão de Vigia",role:"O torreão de vigia organiza a defesa e prepara o salto para a pedra.",visualDetail:"Torreão de vigia de madeira sobre a paliçada.",extraUnlocks:[]},
  {level:5,name:"Fortim de Pedra",role:"A pedra substitui a madeira: o castelo ganha a Torre de vigia e os dois primeiros dragões azuis.",visualDetail:"Pedra cinza substitui a madeira; torre de vigia de pedra no portão.",extraUnlocks:["Defesa posicionável: Torre de vigia","Dragões Garra da Névoa e Aurora Glacial liberados","2ª fila de marcha"]},
  {level:6,name:"Portão Reforçado",role:"O portão reforçado consolida a entrada da cidade.",visualDetail:"Portão de madeira grossa com ferragens e duas torres baixas.",extraUnlocks:[]},
  {level:7,name:"Muralha de Pedra",role:"A muralha de pedra permite o Portão fortificado.",visualDetail:"Muralha de pedra fecha o perímetro; portão fortificado de ferro.",extraUnlocks:["Defesa posicionável: Portão fortificado"]},
  {level:8,name:"Torre do Sino",role:"A torre do sino marca o ritmo da cidade e das marchas.",visualDetail:"Torre do sino de pedra no centro do pátio.",extraUnlocks:[]},
  {level:9,name:"Pátio de Armas",role:"O pátio de armas amplia o treino e a prontidão do exército.",visualDetail:"Pátio de armas com estandartes e área de treino visível.",extraUnlocks:[]},
  {level:10,name:"Castelo de Pedra",role:"O castelo de pedra fecha a primeira década de evolução com muralhas plenas.",visualDetail:"Castelo de pedra com torres quadradas e telhados escuros.",extraUnlocks:[]},
  {level:11,name:"Torreão do Senhor",role:"O torreão do senhor eleva a autoridade do reino sobre os edifícios.",visualDetail:"Torreão alto do senhor domina o pátio.",extraUnlocks:[]},
  {level:12,name:"Muralha Dupla",role:"A muralha dupla protege a cidade e libera os três dragões roxos.",visualDetail:"Muralha dupla de pedra com caminho de ronda.",extraUnlocks:["Dragões Fúria Rúnica, Guardião Esmeralda e Asa do Abismo liberados"]},
  {level:13,name:"Salão do Trono",role:"O salão do trono dá ao reino o centro de comando das guerras.",visualDetail:"Salão do trono com vitrais e bandeiras do reino.",extraUnlocks:[]},
  {level:14,name:"Fortaleza de Pedra",role:"A fortaleza de pedra consolida o poder militar do reino.",visualDetail:"Fortaleza de pedra com torres redondas e ameias.",extraUnlocks:[]},
  {level:15,name:"Torre da Sentinela",role:"A torre da sentinela abre a terceira fila de marcha.",visualDetail:"Torre da sentinela com mirante sobre o portão principal.",extraUnlocks:["3ª fila de marcha"]},
  {level:16,name:"Cidadela de Pedra",role:"A cidadela de pedra marca o meio do caminho até o topo.",visualDetail:"Cidadela de pedra com pátio interno e muralha espessa.",extraUnlocks:[]},
  {level:17,name:"Muralha de Ferro",role:"A muralha de ferro torna o cerco inimigo uma tarefa longa.",visualDetail:"Muralha de ferro com portão reforçado e torres gêmeas.",extraUnlocks:[]},
  {level:18,name:"Torre do Falcão",role:"A torre do falcão vigia o mapa e as rotas de coleta.",visualDetail:"Torre do falcão com poleiro e vista do mapa.",extraUnlocks:[]},
  {level:19,name:"Palácio de Pedra",role:"O palácio de pedra abriga o comando e a corte do reino.",visualDetail:"Palácio de pedra com pátio nobre e jardim interno.",extraUnlocks:[]},
  {level:20,name:"Fortaleza Imperial",role:"A fortaleza imperial impõe respeito a qualquer atacante.",visualDetail:"Fortaleza imperial com estandartes dourados e torres altas.",extraUnlocks:[]},
  {level:21,name:"Torre do Dragão",role:"A torre do dragão honra os dragões do reino.",visualDetail:"Torre do dragão com ninho visível no alto.",extraUnlocks:[]},
  {level:22,name:"Muralha de Aço",role:"A muralha de aço é o penúltimo passo da defesa de pedra.",visualDetail:"Muralha de aço com detalhes dourados nos portões.",extraUnlocks:[]},
  {level:23,name:"Cidadela Imperial",role:"A cidadela imperial prepara o reino para o Prestígio.",visualDetail:"Cidadela imperial com torres douradas nascendo na silhueta.",extraUnlocks:[]},
  {level:24,name:"Palácio do Soberano",role:"O palácio do soberano governa o reino com autoridade plena.",visualDetail:"Palácio do soberano com cúpula e bandeiras imperiais.",extraUnlocks:[]},
  {level:25,name:"Torre da Aurora",role:"A torre da aurora anuncia o reino que se aproxima do topo.",visualDetail:"Torre da aurora com luz dourada no topo.",extraUnlocks:[]},
  {level:26,name:"Fortaleza Dourada",role:"A fortaleza dourada brilha sobre o mapa e atrai aliados.",visualDetail:"Fortaleza dourada com ameias e portões de ouro.",extraUnlocks:[]},
  {level:27,name:"Cidadela da Aurora",role:"A cidadela da aurora é a antecâmara do Prestígio.",visualDetail:"Cidadela da aurora com torres douradas e luz da manhã.",extraUnlocks:[]},
  {level:28,name:"Palácio Dourado",role:"O palácio dourado coroa a evolução do castelo.",visualDetail:"Palácio dourado com cúpulas e vitrais dourados.",extraUnlocks:[]},
  {level:29,name:"Torre do Trono",role:"A torre do trono é o último degrau antes da ascensão.",visualDetail:"Torre do trono com a bandeira de Izzy no topo.",extraUnlocks:[]},
  {level:30,name:"Cidadela de Izzy",role:"Cidadela de Izzy: nível máximo do castelo; abre o Prestígio P1–P7 e as ciências imperiais.",visualDetail:"Cidadela de Izzy: silhueta dourada máxima sobre a cidade.",extraUnlocks:["Prestígio P1–P7 liberado","Ciências imperiais liberadas"]}
];
export function marchBaseCapacity(castleLevel){
  return 400+clampCastleLevel(castleLevel)*2000;
}
export function unlocksForCastleLevel(level){
  const n=clampCastleLevel(level);
  const def=CASTLE_LEVEL_DEFS[n-1];
  const unlocks=[
    "Edifícios até o nível "+n,
    "Base de marcha: "+marchBaseCapacity(n)+" tropas",
    "Defesa do reino: +10 de poder"
  ];
  for(const extra of def.extraUnlocks)unlocks.push(extra);
  return Object.freeze(unlocks);
}
export function castleLevelEntry(level){
  const n=clampCastleLevel(level);
  const def=CASTLE_LEVEL_DEFS[n-1];
  const stage=visualStageForCastleLevel(n);
  return Object.freeze({
    level:n,name:def.name,role:def.role,visualDetail:def.visualDetail,
    visualStage:stage.stage,art:stage.art,artStatus:stage.artStatus,
    dedicatedArt:"em_producao",
    costToReach:n===1?null:castleUpgradeCost(n-1),
    marchBase:marchBaseCapacity(n),buildingCap:n,
    unlocks:unlocksForCastleLevel(n)
  });
}
export const CASTLE_LEVELS=Object.freeze(Array.from({length:CASTLE_MAX_LEVEL},(_,i)=>castleLevelEntry(i+1)));
export function getCastleLevel(level){
  const n=Math.trunc(Number(level));
  return Number.isSafeInteger(n)&&n>=1&&n<=CASTLE_MAX_LEVEL?CASTLE_LEVELS[n-1]:null;
}
export function nextCastleUnlocks(castleLevel){
  const n=clampCastleLevel(castleLevel);
  return n>=CASTLE_MAX_LEVEL?Object.freeze([]):unlocksForCastleLevel(n+1);
}

// ---------------------------------------------------------------------------
// Prestígio P1–P7. Custo em gemas e bônus vêm de castle-vip.js; teto de
// ciências imperiais, de IMPERIAL_VIP_CAPS em castle-science.js. Cada
// Prestígio tem nome, função e desbloqueio próprios; o castelo permanece
// nível 30 — nenhuma ascensão zera ou reinicia o castelo.
// ---------------------------------------------------------------------------
const PRESTIGE_DEFS=[
  {prestige:1,name:"Ascensão de Pedra",role:"Primeira ascensão: o castelo de pedra ganha fundações imperiais e abre as ciências imperiais até o nível 5.",unlocks:["Ciências imperiais até o nível 5"]},
  {prestige:2,name:"Ascensão de Bronze",role:"Segunda ascensão: o bronze reforça as muralhas e amplia as ciências imperiais até o nível 10.",unlocks:["Ciências imperiais até o nível 10"]},
  {prestige:3,name:"Ascensão de Prata",role:"Terceira ascensão: a prata marca o meio do caminho; as ciências imperiais chegam ao nível 15.",unlocks:["Ciências imperiais até o nível 15"]},
  {prestige:4,name:"Ascensão de Ouro",role:"Quarta ascensão: o ouro cobre as torres e as ciências imperiais chegam ao nível 20.",unlocks:["Ciências imperiais até o nível 20"]},
  {prestige:5,name:"Ascensão de Safira",role:"Quinta ascensão: a safira coroa as torres douradas; as ciências imperiais chegam ao nível 24.",unlocks:["Ciências imperiais até o nível 24"]},
  {prestige:6,name:"Ascensão de Rubi",role:"Sexta ascensão: o rubi sela a silhueta dourada máxima; as ciências imperiais chegam ao nível 27.",unlocks:["Ciências imperiais até o nível 27"]},
  {prestige:7,name:"Ascensão Soberana de Izzy",role:"Ascensão máxima: o castelo atinge a forma soberana; as ciências imperiais chegam ao nível 30, o teto.",unlocks:["Ciências imperiais até o nível 30 (teto)","P7 é a evolução máxima do castelo"]}
];
export function prestigeEntry(prestige){
  const p=clampPrestige(prestige);
  const def=PRESTIGE_DEFS[p-1]||null;
  if(p===0||!def)return null;
  const stage=visualStageForPrestige(p);
  return Object.freeze({
    prestige:p,name:def.name,role:def.role,
    gemCost:CASTLE_VIP_GEM_COSTS[p-1],
    bonuses:getCastleVipBonuses(p),
    imperialScienceCap:IMPERIAL_VIP_CAPS[p],
    visualStage:stage.stage,art:stage.art,artStatus:stage.artStatus,
    dedicatedArt:[1,3,5].includes(p)?"existe":"em_producao",
    unlocks:Object.freeze(def.unlocks)
  });
}
export const PRESTIGE_LEVELS=Object.freeze([1,2,3,4,5,6,7].map(p=>prestigeEntry(p)));
export function getPrestigeLevel(prestige){
  const p=Math.trunc(Number(prestige));
  return Number.isSafeInteger(p)&&p>=1&&p<=PRESTIGE_MAX_LEVEL?PRESTIGE_LEVELS[p-1]:null;
}

// ---------------------------------------------------------------------------
// Edifícios. Rótulos canônicos de worker.js BUILDINGS / kingdom.html.
// Efeitos por nível espelham fórmulas do servidor (recalculateKingdomStats,
// hospitalScienceCapacity, rally.js, march-capacity.js). Produção contínua
// de recursos passa pelo relógio de produção e pela cadeia intermediária;
// por isso os edifícios de recurso declaram aqui só a capacidade de estoque
// por nível, que é o número que o servidor garante.
// ---------------------------------------------------------------------------
export const BUILDING_CATALOG=Object.freeze({
  castle:Object.freeze({type:"castle",name:"Castelo",icon:"🏰",role:"Nível do reino: trava o nível máximo de todos os edifícios, define a base da marcha e libera o Prestígio no nível 30.",baseCost:Object.freeze({wood:300,stone:200,food:0,iron:0}),effect:Object.freeze({marchBasePerLevel:2000,defensePerLevel:10,buildingCap:"nível do castelo"})}),
  barracks:Object.freeze({type:"barracks",name:"Quartel",icon:"⚔️",role:"Treina infantaria e amplia a capacidade do exército em 500 tropas por nível.",baseCost:Object.freeze({wood:180,stone:90,food:0,iron:0}),effect:Object.freeze({troopCapacityPerLevel:500,trains:["militia","swordsman","spearman"]})}),
  farm:Object.freeze({type:"farm",name:"Fazenda",icon:"🌾",role:"Produz comida continuamente e amplia o estoque máximo de comida em 1.500 por nível.",baseCost:Object.freeze({wood:120,stone:50,food:0,iron:0}),effect:Object.freeze({foodCapacityPerLevel:1500})}),
  quarry:Object.freeze({type:"quarry",name:"Pedreira",icon:"🪨",role:"Produz pedra continuamente e amplia o estoque máximo de pedra em 1.000 por nível.",baseCost:Object.freeze({wood:150,stone:60,food:0,iron:0}),effect:Object.freeze({stoneCapacityPerLevel:1000})}),
  lumber_mill:Object.freeze({type:"lumber_mill",name:"Serraria",icon:"🪵",role:"Produz madeira continuamente e amplia o estoque máximo de madeira em 1.500 por nível.",baseCost:Object.freeze({wood:150,stone:60,food:0,iron:0}),effect:Object.freeze({woodCapacityPerLevel:1500})}),
  iron_mine:Object.freeze({type:"iron_mine",name:"Mina de ferro",icon:"⛓️",role:"Produz ferro continuamente e amplia o estoque máximo de ferro em 750 por nível.",baseCost:Object.freeze({wood:180,stone:100,food:0,iron:0}),effect:Object.freeze({ironCapacityPerLevel:750})}),
  market:Object.freeze({type:"market",name:"Mercado",icon:"🏪",role:"Comércio do reino; amplia o estoque máximo de ouro em 500 por nível.",baseCost:Object.freeze({wood:160,stone:80,food:0,iron:0}),effect:Object.freeze({goldCapacityPerLevel:500})}),
  academy:Object.freeze({type:"academy",name:"Academia",icon:"📚",role:"Centro de Pesquisa Militar: libera pesquisas e ciências; o nível da Academia limita a pesquisa de defesa e de equipamentos a 3 vezes o seu nível.",baseCost:Object.freeze({wood:220,stone:160,food:0,iron:0}),effect:Object.freeze({researchGate:"defesa e equipamentos até 3x o nível da Academia"})}),
  wall:Object.freeze({type:"wall",name:"Muralha",icon:"🧱",role:"Muralha: cada nível soma 5.000 de vida máxima e 40 de poder de defesa.",baseCost:Object.freeze({wood:250,stone:250,food:0,iron:0}),effect:Object.freeze({wallMaxHpPerLevel:5000,defensePerLevel:40})}),
  hospital:Object.freeze({type:"hospital",name:"Hospital",icon:"🏥",role:"Acolhe feridos de batalha antes de virarem perda; capacidade de 100 feridos por nível, mais 2 por nível de Medicina de campanha.",baseCost:Object.freeze({wood:200,stone:120,food:0,iron:0}),effect:Object.freeze({woundedCapacityPerLevel:100,medicineBonusPerLevel:2})}),
  watchtower:Object.freeze({type:"watchtower",name:"Torre de vigia",icon:"🔭",role:"Vigília do reino: cada nível soma 50 de poder de defesa.",baseCost:Object.freeze({wood:180,stone:140,food:0,iron:0}),effect:Object.freeze({defensePerLevel:50})}),
  stable:Object.freeze({type:"stable",name:"Estábulo",icon:"🐎",role:"Treina cavalaria, a tropa mais rápida, primeira escolha para coleta.",baseCost:Object.freeze({wood:220,stone:130,food:0,iron:0}),effect:Object.freeze({trains:["cavalry","knight"]})}),
  archery_range:Object.freeze({type:"archery_range",name:"Campo de arqueiros",icon:"🏹",role:"Treina arqueiros e besteiros, dano à distância.",baseCost:Object.freeze({wood:190,stone:110,food:0,iron:0}),effect:Object.freeze({trains:["archer","crossbowman"]})}),
  siege_workshop:Object.freeze({type:"siege_workshop",name:"Oficina de cerco",icon:"🛠️",role:"Treina máquinas de cerco: catapulta, aríete e trabuco, dano contra muralha e edifícios.",baseCost:Object.freeze({wood:300,stone:220,food:0,iron:20}),effect:Object.freeze({trains:["catapult","ram","trebuchet"]})}),
  embassy:Object.freeze({type:"embassy",name:"Embaixada",icon:"🏳️",role:"Ajuda da aliança e rally: cada nível soma 10.000 à capacidade do rally.",baseCost:Object.freeze({wood:220,stone:180,food:0,iron:0}),effect:Object.freeze({rallyCapacityPerLevel:10000})}),
  warehouse:Object.freeze({type:"warehouse",name:"Armazém",icon:"📦",role:"Protege o estoque: cada nível soma 20.000 de capacidade de comida e madeira, 12.000 de pedra e ferro e 8.000 de ouro.",baseCost:Object.freeze({wood:170,stone:100,food:0,iron:0}),effect:Object.freeze({capacityPerLevel:Object.freeze({food:20000,wood:20000,stone:12000,iron:12000,gold:8000})})})
});
export const BUILDING_TYPES=Object.freeze(Object.keys(BUILDING_CATALOG));
export function getBuilding(type){
  return Object.hasOwn(BUILDING_CATALOG,type)?BUILDING_CATALOG[type]:null;
}
// Teto de um edifício: nunca supera o nível do castelo nem o nível 30.
// Espelho da guarda do Worker na ação "upgrade".
export function buildingCap(castleLevel){
  return clampCastleLevel(castleLevel);
}
export function buildingUpgradeCheck({type="",buildingLevel=0,castleLevel=1}={}){
  const def=getBuilding(type);
  if(!def)return {ok:false,reason:"unknown",message:"Edifício inválido."};
  const level=Math.trunc(Number(buildingLevel));
  if(!Number.isSafeInteger(level)||level<1)return {ok:false,reason:"unknown",message:"Edifício não encontrado."};
  if(level>=CASTLE_MAX_LEVEL)return {ok:false,reason:"max",message:"Edifício já está no nível máximo."};
  if(level>=clampCastleLevel(castleLevel))return {ok:false,reason:"castle_cap",message:"O nível do edifício não pode superar o castelo."};
  return {ok:true,...buildingUpgradeCost(type,level)};
}
// Repetição da mesma evolução: nada é cobrado duas vezes. Se o nível atual
// já alcançou (ou passou) o alvo, o pedido é duplicata — não um erro novo.
export function isDuplicateUpgrade({currentLevel=0,targetLevel=0}={}){
  return Math.trunc(Number(currentLevel)||0)>=Math.trunc(Number(targetLevel)||0);
}
// Duração da obra de construção — espelho de calculateQueueDurationSeconds
// ("construction"), com a redução do castelo (facilityLevel) e da pesquisa
// de construção. O Worker aplica ainda os multiplicadores de Valhalla.
export function castleUpgradeDurationSeconds({fromLevel=1,castleLevel=1,constructionResearchLevel=0}={}){
  return calculateQueueDurationSeconds("construction",{
    level:Math.trunc(Number(fromLevel))||1,
    facilityLevel:clampCastleLevel(castleLevel),
    researchLevel:Math.max(0,Math.min(30,Math.trunc(Number(constructionResearchLevel))||0))
  });
}

// ---------------------------------------------------------------------------
// Muralha com número. Vida máxima e poder de defesa espelham
// recalculateKingdomStats; as faixas de integridade seguem a direção de arte
// (100–75% íntegra, 75–50% danificada, 50–25% em ruínas, abaixo de 25%
// brechas visíveis). A arte de muralha danificada existe e só aparece
// abaixo de 50% de integridade.
// ---------------------------------------------------------------------------
export function wallMaxHp(wallLevel){
  const n=Math.max(1,Math.min(CASTLE_MAX_LEVEL,Math.trunc(Number(wallLevel))||1));
  return 5000+n*5000;
}
export function wallDefensePower({wallLevel=1,watchtowerLevel=0,castleLevel=1}={}){
  const wall=Math.max(0,Math.trunc(Number(wallLevel))||0);
  const tower=Math.max(0,Math.trunc(Number(watchtowerLevel))||0);
  return 50+wall*40+tower*50+clampCastleLevel(castleLevel)*10;
}
export function wallIntegrityPercent(wallHp,wallMaxHpValue){
  const hp=Math.max(0,Number(wallHp)||0),max=Math.max(1,Number(wallMaxHpValue)||1);
  return Math.max(0,Math.min(100,Math.floor(hp/max*100)));
}
export function wallIntegrityBand(integrityPercent){
  const p=Math.max(0,Math.min(100,Math.trunc(Number(integrityPercent))||0));
  if(p>=75)return Object.freeze({band:"integra",label:"Íntegra",damagedArt:null,artStatus:"em_producao"});
  if(p>=50)return Object.freeze({band:"danificada",label:"Danificada",damagedArt:null,artStatus:"em_producao"});
  if(p>=25)return Object.freeze({band:"em_ruinas",label:"Em ruínas",damagedArt:CASTLE_ART.wallDamaged,artStatus:"existe"});
  return Object.freeze({band:"brechas",label:"Com brechas",damagedArt:CASTLE_ART.wallDamaged,artStatus:"existe"});
}
export function wallState({wallLevel=1,watchtowerLevel=0,castleLevel=1,wallHp=null,wallMaxHpValue=null}={}){
  const level=Math.max(1,Math.min(CASTLE_MAX_LEVEL,Math.trunc(Number(wallLevel))||1));
  const maxHp=wallMaxHpValue!=null?Math.max(1,Math.trunc(Number(wallMaxHpValue))||1):wallMaxHp(level);
  const hp=wallHp!=null?Math.max(0,Math.min(maxHp,Math.trunc(Number(wallHp))||0)):maxHp;
  const integrity=wallIntegrityPercent(hp,maxHp);
  const band=wallIntegrityBand(integrity);
  return Object.freeze({
    level,hp,maxHp,integrityPercent:integrity,
    band:band.band,bandLabel:band.label,
    defensePower:wallDefensePower({wallLevel:level,watchtowerLevel,castleLevel}),
    damagedArt:band.damagedArt,artStatus:band.artStatus,
    defenseLimit:Object.freeze({
      tower:defenseLimit("tower",castleLevel),
      trap:defenseLimit("trap",castleLevel),
      gate:defenseLimit("gate",castleLevel)
    }),
    defenseCatalog:Object.freeze({
      tower:Object.freeze({name:DEFENSE_CATALOG.tower.name,minCastleLevel:DEFENSE_CATALOG.tower.minCastleLevel}),
      trap:Object.freeze({name:DEFENSE_CATALOG.trap.name,minCastleLevel:DEFENSE_CATALOG.trap.minCastleLevel}),
      gate:Object.freeze({name:DEFENSE_CATALOG.gate.name,minCastleLevel:DEFENSE_CATALOG.gate.minCastleLevel})
    })
  });
}
export function hospitalCapacity(hospitalLevel,medicineLevel=0){
  return hospitalScienceCapacity(hospitalLevel,medicineLevel);
}
export function troopCapacity(barracksLevel){
  return Math.max(1,Math.trunc(Number(barracksLevel))||1)*TROOP_CAPACITY_PER_BARRACKS_LEVEL;
}
export function rallyCapacity(embassyLevel){
  const n=Math.max(1,Math.min(CASTLE_MAX_LEVEL,Math.trunc(Number(embassyLevel))||1));
  return Math.min(RALLY_MAX_TOTAL_TROOPS,10000+10000*n);
}
export function warehouseCapacities({warehouseLevel=1,farmLevel=1,lumberMillLevel=1,quarryLevel=1,ironMineLevel=1,marketLevel=1}={}){
  const w=Math.max(1,Math.trunc(Number(warehouseLevel))||1);
  const n=v=>Math.max(1,Math.trunc(Number(v))||1);
  return Object.freeze({
    food:50000+w*20000+n(farmLevel)*1500,
    wood:50000+w*20000+n(lumberMillLevel)*1500,
    stone:30000+w*12000+n(quarryLevel)*1000,
    iron:25000+w*12000+n(ironMineLevel)*750,
    gold:20000+w*8000+n(marketLevel)*500
  });
}
export function marchSlotsFor(castleLevel,militaryResearchLevel=0){
  return marchSlots({castleLevel:clampCastleLevel(castleLevel),militaryLevel:Math.max(0,Math.min(30,Math.trunc(Number(militaryResearchLevel))||0)),active:0});
}

// ---------------------------------------------------------------------------
// Validação de Prestígio — espelho puro das guardas do Worker em
// "castle_vip_upgrade" (worker.js, ação castle_vip_upgrade). O cliente envia
// o nível que viu (expectedPrestige); repetição ou estado antigo não compra
// outra ascensão. "duplicate" = o pedido já foi aplicado (replay idempotente);
// "stale" = o cliente viu um nível antigo e precisa sincronizar.
// ---------------------------------------------------------------------------
export function prestigeUpgradeCheck({castleLevel=1,buildingCastleLevel=1,prestige=0,gems=0,expectedPrestige=null}={}){
  const current=clampPrestige(prestige);
  const expected=expectedPrestige===null?current:Math.trunc(Number(expectedPrestige));
  if(Number(castleLevel)!==CASTLE_MAX_LEVEL)return {ok:false,reason:"castle_level",message:"Alcance o castelo nível 30 para iniciar ou continuar o Prestígio do castelo."};
  if(Number(buildingCastleLevel)!==CASTLE_MAX_LEVEL)return {ok:false,reason:"building_castle",message:"Alcance o castelo nível 30 para iniciar ou continuar o Prestígio do castelo."};
  if(current>=PRESTIGE_MAX_LEVEL)return {ok:false,reason:"max",message:"P7 já alcançado: evolução máxima do castelo."};
  if(!Number.isSafeInteger(expected))return {ok:false,reason:"stale",message:"Estágio de Prestígio desatualizado. Atualize o castelo antes de confirmar."};
  if(expected<current)return {ok:false,reason:"duplicate",message:"Esta ascensão já foi aplicada. Nenhuma cobrança repetida."};
  if(expected!==current)return {ok:false,reason:"stale",message:"Estágio de Prestígio desatualizado. Atualize o castelo antes de confirmar."};
  const target=current+1,entry=getPrestigeLevel(target);
  if(Number(gems||0)<entry.gemCost)return {ok:false,reason:"gems",message:"Diamantes insuficientes para esta ascensão."};
  return {ok:true,target,gemCost:entry.gemCost,bonuses:entry.bonuses,imperialScienceCap:entry.imperialScienceCap,prestigeName:entry.name};
}

// ---------------------------------------------------------------------------
// Ficha do castelo — tudo com número, sem "—". Entrada: linhas já lidas do
// D1 (kingdoms, kingdom_buildings, research). Saída: modelo de exibição puro.
// A defesa de defesas posicionadas (city_defenses) soma por cima no servidor
// (recalculateKingdomStats); aqui vai a base garantida pelo catálogo.
// ---------------------------------------------------------------------------
export function castlePanel({kingdom={},buildings=[],research=[]}={}){
  const castleLevel=clampCastleLevel(kingdom.castle_level);
  const prestige=clampPrestige(kingdom.prestige);
  const levels=new Map((Array.isArray(buildings)?buildings:[]).map(b=>[b.building_type,Math.max(0,Math.trunc(Number(b.level))||0)]));
  const researchLevels=new Map((Array.isArray(research)?research:[]).map(r=>[r.research_key,Math.max(0,Math.trunc(Number(r.level))||0)]));
  const levelOf=type=>Math.max(1,levels.get(type)||1);
  const entry=getCastleLevel(castleLevel);
  const prestigeEntry=prestige>0?getPrestigeLevel(prestige):null;
  const wall=wallState({
    wallLevel:levelOf("wall"),watchtowerLevel:levels.get("watchtower")||0,castleLevel,
    wallHp:kingdom.wall_hp??null,wallMaxHpValue:kingdom.wall_max_hp??null
  });
  // Maior estágio entre nível e Prestígio: virar P1 nunca regride a arte
  // de um castelo nível 30 (Dourado máximo) para Pedra simples.
  const stage=CASTLE_VISUAL_STAGES[Math.max(
    CASTLE_VISUAL_STAGES.indexOf(visualStageForCastleLevel(castleLevel)),
    CASTLE_VISUAL_STAGES.indexOf(visualStageForPrestige(prestige))
  )];
  return Object.freeze({
    castleLevel,name:entry.name,role:entry.role,
    prestige,prestigeName:prestigeEntry?prestigeEntry.name:null,
    prestigeBonuses:getCastleVipBonuses(prestige),
    imperialScienceCap:castleLevel===CASTLE_MAX_LEVEL?IMPERIAL_VIP_CAPS[prestige]:0,
    visualStage:stage.stage,art:stage.art,artStatus:stage.artStatus,
    wall,
    defensePowerBase:wall.defensePower,
    marchBase:marchBaseCapacity(castleLevel),
    marchSlots:marchSlotsFor(castleLevel,researchLevels.get("military")||0),
    troopCapacity:troopCapacity(levelOf("barracks")),
    hospitalCapacity:hospitalCapacity(levelOf("hospital"),researchLevels.get("military_medicine")||0),
    warehouseCapacities:warehouseCapacities({
      warehouseLevel:levelOf("warehouse"),farmLevel:levelOf("farm"),
      lumberMillLevel:levelOf("lumber_mill"),quarryLevel:levelOf("quarry"),
      ironMineLevel:levelOf("iron_mine"),marketLevel:levelOf("market")
    }),
    rallyCapacity:rallyCapacity(levelOf("embassy")),
    buildings:Object.freeze(BUILDING_TYPES.map(type=>Object.freeze({
      type,name:BUILDING_CATALOG[type].name,level:levelOf(type),
      nextCost:levelOf(type)>=CASTLE_MAX_LEVEL?null:buildingUpgradeCost(type,levelOf(type)),
      cappedAtCastle:levelOf(type)>=castleLevel
    }))),
    nextLevel:castleLevel>=CASTLE_MAX_LEVEL?null:castleLevelEntry(castleLevel+1),
    nextUnlocks:nextCastleUnlocks(castleLevel),
    nextPrestige:prestige>=PRESTIGE_MAX_LEVEL?null:getPrestigeLevel(prestige+1)
  });
}

// ---------------------------------------------------------------------------
// Autoverificação do catálogo. Devolve a lista de problemas (vazia = OK).
// ---------------------------------------------------------------------------
export function validateCastleCatalog(){
  const problems=[];
  if(CASTLE_LEVELS.length!==CASTLE_MAX_LEVEL)problems.push("níveis do castelo: "+CASTLE_LEVELS.length+" (esperado "+CASTLE_MAX_LEVEL+")");
  if(PRESTIGE_LEVELS.length!==PRESTIGE_MAX_LEVEL)problems.push("níveis de Prestígio: "+PRESTIGE_LEVELS.length+" (esperado "+PRESTIGE_MAX_LEVEL+")");
  if(BUILDING_TYPES.length!==16)problems.push("edifícios: "+BUILDING_TYPES.length+" (esperado 16)");
  const names=[...CASTLE_LEVELS.map(e=>e.name),...PRESTIGE_LEVELS.map(e=>e.name)];
  const seen=new Set();
  for(const name of names){
    if(seen.has(name))problems.push("nome repetido no catálogo: "+name);
    seen.add(name);
  }
  for(const type of BUILDING_TYPES){
    if(seen.has(BUILDING_CATALOG[type].name))problems.push("nome de edifício colide com nível/Prestígio: "+BUILDING_CATALOG[type].name);
  }
  for(let i=1;i<CASTLE_LEVELS.length;i++){
    const prev=CASTLE_LEVELS[i-1].costToReach,cur=CASTLE_LEVELS[i].costToReach;
    if(cur&&prev&&(cur.cost.wood<=prev.cost.wood||cur.cost.stone<=prev.cost.stone))problems.push("custo não cresce no nível "+cur.toLevel);
  }
  for(const entry of PRESTIGE_LEVELS){
    if(entry.gemCost!==CASTLE_VIP_GEM_COSTS[entry.prestige-1])problems.push("custo de Prestígio divergente em P"+entry.prestige);
    if(entry.imperialScienceCap!==IMPERIAL_VIP_CAPS[entry.prestige])problems.push("teto imperial divergente em P"+entry.prestige);
  }
  for(const level of CASTLE_LEVELS){
    if(level.marchBase!==400+level.level*2000)problems.push("base de marcha divergente no nível "+level.level);
    if(level.buildingCap!==level.level)problems.push("teto de edifício divergente no nível "+level.level);
    if(level.unlocks.length<3)problems.push("desbloqueios curtos no nível "+level.level);
  }
  return problems;
}
