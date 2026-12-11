// Catálogo de equipamentos do Clash of Izzy — fonte única (servidor e vitrine VIP).
// Raridades padronizadas por cor: Verde=comum, Azul=raro, Roxo=épico, Dourado=lendário.
export const EQUIPMENT_RARITY_META=Object.freeze({
 comum:{label:"Comum",colorLabel:"Verde",color:"#3fae5a",rank:1},
 raro:{label:"Raro",colorLabel:"Azul",color:"#3f8cff",rank:2},
 epico:{label:"Épico",colorLabel:"Roxo",color:"#9b4dff",rank:3},
 lendario:{label:"Lendário",colorLabel:"Dourado",color:"#f5b301",rank:4}});
export const EQUIPMENT_CATALOG={
 // ARMA: Comum → Raro → Épico → Lendário
 iron_sword:{name:"Lâmina de Ferro",slot:"weapon",rarity:"comum",tierRank:1,tierLabel:"Comum",maxLevel:20,icon:"⚔️",description:"Primeira arma da trilha de forja.",base:{attack:12,critical:0.2},growth:{attack:3.5,critical:0.05}},
 espada_guerreiro:{name:"Espada do Guerreiro",slot:"weapon",rarity:"raro",tierRank:2,tierLabel:"Raro",requiresItem:"iron_sword",maxLevel:30,icon:"🗡️",description:"Lâmina reforçada, evolução direta da Lâmina de Ferro.",base:{attack:24,health:35},growth:{attack:2.3,health:4},craft:{gold:1400,iron:65},requiredResearch:{gear_forging:1}},
 rune_spear:{name:"Lança das Runas",slot:"weapon",rarity:"epico",tierRank:3,tierLabel:"Épico",requiresItem:"espada_guerreiro",maxLevel:20,icon:"🔱",description:"Arma rúnica de ataque e acerto crítico.",base:{attack:21,critical:0.4},growth:{attack:4.5,critical:0.08},craft:{gold:3400,iron:140},requiredResearch:{gear_forging:3,gear_ward:1}},
 mjolnir_fragment:{name:"Mjölnir — Martelo do Trovão",slot:"weapon",rarity:"lendario",tierRank:4,tierLabel:"Lendário",requiresItem:"rune_spear",maxLevel:20,icon:"⚡",description:"Relíquia suprema de ataque e acerto crítico.",base:{attack:32,defense:5,critical:0.8},growth:{attack:6,defense:1,critical:0.12},craft:{gold:7200,iron:280},requiredResearch:{gear_forging:5,gear_ward:3}},
 // ELMO: Comum → Raro → Épico → Lendário
 iron_helm:{name:"Elmo do Recruta",slot:"helmet",rarity:"comum",tierRank:1,tierLabel:"Comum",maxLevel:20,icon:"⛑️",description:"Proteção básica para o comandante.",base:{defense:10,health:10},growth:{defense:2.5,health:2}},
 raven_helm:{name:"Elmo dos Corvos",slot:"helmet",rarity:"raro",tierRank:2,tierLabel:"Raro",requiresItem:"iron_helm",maxLevel:20,icon:"🪶",description:"Elmo de Odin com proteção e precisão.",base:{defense:13,critical:0.25},growth:{defense:3,critical:0.05},craft:{gold:1250,iron:60},requiredResearch:{gear_ward:1}},
 runic_helm:{name:"Elmo Rúnico de Asgard",slot:"helmet",rarity:"epico",tierRank:3,tierLabel:"Épico",requiresItem:"raven_helm",maxLevel:20,icon:"🛡️",description:"Runas antigas ampliam defesa e vitalidade.",base:{defense:22,health:35,critical:0.2},growth:{defense:4.2,health:4,critical:0.04},craft:{gold:3600,iron:150},requiredResearch:{gear_ward:3,gear_vitality:1}},
 coroa_izzy:{name:"Coroa Real",slot:"helmet",rarity:"lendario",tierRank:4,tierLabel:"Lendário",requiresItem:"runic_helm",maxLevel:20,icon:"👑",description:"Relíquia real: equilíbrio de ataque, defesa e produção.",base:{attack:8,defense:24,health:25,resourceBonus:5},growth:{attack:1.5,defense:4.2,health:3,resourceBonus:2},craft:{gold:7000,iron:260},requiredResearch:{gear_ward:5,gear_vitality:3}},
 // ARMADURA: Comum → Raro → Épico → Lendário
 leather_armor:{name:"Gibão de Couro",slot:"armor",rarity:"comum",tierRank:1,tierLabel:"Comum",maxLevel:20,icon:"🥋",description:"Armadura inicial, leve e resistente.",base:{defense:12,health:20},growth:{defense:2,health:3}},
 warden_plate:{name:"Couraça do Guardião",slot:"armor",rarity:"raro",tierRank:2,tierLabel:"Raro",requiresItem:"leather_armor",maxLevel:20,icon:"🛡️",description:"Placas reforçadas para a linha de frente.",base:{defense:20,health:25},growth:{defense:4,health:6},craft:{gold:1600,iron:80},requiredResearch:{gear_ward:2}},
 manto_real:{name:"Manto Real",slot:"armor",rarity:"epico",tierRank:3,tierLabel:"Épico",requiresItem:"warden_plate",maxLevel:15,icon:"🧥",description:"Manto real encantado que aumenta a vitalidade.",base:{defense:8,health:50},growth:{defense:1.5,health:25},craft:{gold:3800,iron:160},requiredResearch:{gear_ward:3,gear_vitality:2}},
 aegis_asgard:{name:"Égide de Asgard",slot:"armor",rarity:"lendario",tierRank:4,tierLabel:"Lendário",requiresItem:"manto_real",maxLevel:20,icon:"🛡️",description:"Armadura lendária de proteção e vigor.",base:{attack:5,defense:26,health:50},growth:{attack:1,defense:4.0,health:8},craft:{gold:7600,iron:300},requiredResearch:{gear_ward:5,gear_vitality:4}},
 // BOTAS: Comum → Raro → Épico → Lendário
 scout_boots:{name:"Botas do Batedor",slot:"boots",rarity:"comum",tierRank:1,tierLabel:"Comum",maxLevel:20,icon:"🥾",description:"Calçado simples para as primeiras marchas.",base:{march:0.4,health:10},growth:{march:0.1,health:2}},
 wolf_boots:{name:"Botas do Lobo Cinzento",slot:"boots",rarity:"raro",tierRank:2,tierLabel:"Raro",requiresItem:"scout_boots",maxLevel:20,icon:"🐺",description:"Couro nórdico reforçado para marchas velozes.",base:{march:0.8,defense:5,health:15},growth:{march:0.2,defense:1,health:2},craft:{gold:1450,iron:65},requiredResearch:{gear_logistics:2}},
 storm_boots:{name:"Botas da Tempestade",slot:"boots",rarity:"epico",tierRank:3,tierLabel:"Épico",requiresItem:"wolf_boots",maxLevel:20,icon:"🌩️",description:"Botas encantadas que aceleram as marchas.",base:{march:1.4,defense:4,health:20},growth:{march:0.3,defense:0.8,health:3},craft:{gold:3600,iron:150},requiredResearch:{gear_logistics:3,gear_vitality:1}},
 asgardian_greaves:{name:"Grevas da Valquíria",slot:"boots",rarity:"lendario",tierRank:4,tierLabel:"Lendário",requiresItem:"storm_boots",maxLevel:20,icon:"🪽",description:"Grevas lendárias de ataque, defesa e mobilidade.",base:{attack:4,defense:8,health:30,march:1.5},growth:{attack:0.8,defense:1.2,health:3,march:0.33},craft:{gold:6900,iron:260},requiredResearch:{gear_logistics:5,gear_vitality:3}},
 // ACESSÓRIO: Comum → Raro → Épico → Lendário
 copper_ring:{name:"Anel de Cobre",slot:"accessory",rarity:"comum",tierRank:1,tierLabel:"Comum",maxLevel:20,icon:"💍",description:"Acessório básico com bônus pequeno de ataque.",base:{attack:8,critical:0.1},growth:{attack:1.5,critical:0.02}},
 frost_ring:{name:"Anel do Inverno",slot:"accessory",rarity:"raro",tierRank:2,tierLabel:"Raro",requiresItem:"copper_ring",maxLevel:20,icon:"❄️",description:"Equilibra ataque e defesa com runas de gelo.",base:{attack:6,defense:6},growth:{attack:1.5,defense:1.5},craft:{gold:1350,iron:60},requiredResearch:{gear_ward:1}},
 moon_charm:{name:"Amuleto da Lua Prateada",slot:"accessory",rarity:"epico",tierRank:3,tierLabel:"Épico",requiresItem:"frost_ring",maxLevel:20,icon:"🌙",description:"Amuleto de equilíbrio entre ataque crítico e vida.",base:{attack:12,defense:8,health:25,critical:0.35},growth:{attack:2,defense:1,health:3,critical:0.05},craft:{gold:3500,iron:145},requiredResearch:{gear_forging:2,gear_vitality:2}},
 valkyrie_charm:{name:"Talismã das Valquírias",slot:"accessory",rarity:"lendario",tierRank:4,tierLabel:"Lendário",requiresItem:"moon_charm",maxLevel:20,icon:"✨",description:"Relíquia lendária de ataque, defesa e vitalidade.",base:{attack:12,defense:16,health:45,critical:0.35},growth:{attack:2.2,defense:1.8,health:3.5,critical:0.07},craft:{gold:6500,iron:220},requiredResearch:{gear_vitality:4,gear_forging:3}},
 // Peça alternativa antiga preservada para quem já a possui.
 anel_poder:{name:"Anel do Poder",slot:"accessory",rarity:"raro",tierRank:2,tierLabel:"Raro alternativo",requiresItem:"copper_ring",maxLevel:10,icon:"💍",description:"Anel antigo que fortalece o ataque.",base:{attack:20},growth:{attack:8},craft:{gold:950,iron:45},requiredResearch:{gear_forging:1}}
};
export const EQUIPMENT_PROGRESSION=[
 {slot:"weapon",label:"Arma",items:["iron_sword","espada_guerreiro","rune_spear","mjolnir_fragment"]},
 {slot:"helmet",label:"Elmo",items:["iron_helm","raven_helm","runic_helm","coroa_izzy"]},
 {slot:"armor",label:"Armadura",items:["leather_armor","warden_plate","manto_real","aegis_asgard"]},
 {slot:"boots",label:"Botas",items:["scout_boots","wolf_boots","storm_boots","asgardian_greaves"]},
 {slot:"accessory",label:"Acessório",items:["copper_ring","frost_ring","moon_charm","valkyrie_charm"]}
];
export const STARTER_EQUIPMENT_KEYS=["iron_sword","iron_helm","leather_armor","scout_boots","copper_ring"];
export const EQUIPMENT_RESEARCH={
 gear_forging:{name:"Metalurgia Rúnica",icon:"⚒️",description:"Aumenta o ataque concedido pelos equipamentos.",effect:"Ataque",perLevel:0.75,maxLevel:10,cost:{wood:500,stone:300,iron:60}},
 gear_ward:{name:"Runas de Proteção",icon:"ᛉ",description:"Aprimora a defesa concedida pelas peças.",effect:"Defesa",perLevel:0.75,maxLevel:10,cost:{wood:450,stone:400,iron:70}},
 gear_vitality:{name:"Forja Vital",icon:"❤️",description:"Amplia a vida concedida pelos equipamentos.",effect:"Vida",perLevel:0.5,maxLevel:10,cost:{wood:500,stone:350,iron:60}},
 gear_logistics:{name:"Passos de Asgard",icon:"🌬️",description:"Aumenta a velocidade das marchas do reino.",effect:"Marcha",perLevel:0.5,maxLevel:10,cost:{wood:600,stone:350,iron:100}}
};
export const LEGENDARY_SET_KEYS=Object.freeze(["mjolnir_fragment","coroa_izzy","aegis_asgard","asgardian_greaves","valkyrie_charm"]);
export const LEGENDARY_SET_BONUS=Object.freeze({attackPercent:1,defensePercent:1,healthPercent:0.5});
// Percentuais reais da peça (mesma conversão do servidor): ataque/defesa /10, vida /25.
export function equipmentPercentStats(def={}){
 const base=def.base||{},out={};
 const conv={attack:v=>v/10,defense:v=>v/10,health:v=>v/25,critical:v=>v,march:v=>v,resourceBonus:v=>v};
 for(const [k,v] of Object.entries(base))if(conv[k])out[k]=Number(conv[k](Number(v)||0).toFixed(2));
 return out;
}
