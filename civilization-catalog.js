// Original Eldoria civilizations. Simulation only until persistence and all combat modes are homologated.
export const CIVILIZATIONS=Object.freeze([
 {id:"aurendal",name:"Império de Aurendal",role:"Ofensiva",attackPercent:5,defensePercent:1,color:"#e3ac58",description:"Legiões de conquista e arquitetura imperial."},
 {id:"valeforte",name:"Bastião de Valeforte",role:"Defensiva",attackPercent:1,defensePercent:5,color:"#78aad5",description:"Fortificações, disciplina e resistência das tropas."},
 {id:"celestia",name:"Confederação de Celestia",role:"Equilibrada",attackPercent:3,defensePercent:3,color:"#9dcf9b",description:"Estratégia flexível e equilíbrio entre ataque e proteção."},
 {id:"drakoria",name:"Domínio de Drakoria",role:"Dracônica",attackPercent:4,defensePercent:2,color:"#cf8b7e",description:"Tradição dracônica e iniciativa militar."},
 {id:"saharim",name:"Liga de Saharim",role:"Resiliente",attackPercent:2,defensePercent:4,color:"#d6c18b",description:"Rotas de comércio e resistência das guarnições."}
].map(Object.freeze));
export function civilizationBonuses(id){
 const row=CIVILIZATIONS.find(c=>c.id===id);
 return row?{attackPercent:row.attackPercent,defensePercent:row.defensePercent}:{attackPercent:0,defensePercent:0};
}

export const CIVILIZATION_CHANGE_ITEM="civilization_decree";
export const CIVILIZATION_COOLDOWN_SECONDS=7*86400;
// Research design preview: equal maximum combined bonus for each civilization.
// Only the active civilization's research may be applied in a future live ruleset.
export const CIVILIZATION_SCIENCES=Object.freeze({
 aurendal:Object.freeze([{id:"imperial_legions",name:"Legiões Imperiais",attackPerLevel:.2,defensePerLevel:0},{id:"campaign_discipline",name:"Disciplina de Campanha",attackPerLevel:0,defensePerLevel:.1}].map(Object.freeze)),
 valeforte:Object.freeze([{id:"fortified_doctrine",name:"Doutrina da Fortaleza",attackPerLevel:0,defensePerLevel:.2},{id:"shield_counterattack",name:"Contra-ataque dos Escudos",attackPerLevel:.1,defensePerLevel:0}].map(Object.freeze)),
 celestia:Object.freeze([{id:"harmonic_strategy",name:"Estratégia Harmônica",attackPerLevel:.15,defensePerLevel:0},{id:"unified_guard",name:"Guarda Unificada",attackPerLevel:0,defensePerLevel:.15}].map(Object.freeze)),
 drakoria:Object.freeze([{id:"dragon_vanguard",name:"Vanguarda Dracônica",attackPerLevel:.2,defensePerLevel:0},{id:"ember_guard",name:"Guarda das Brasas",attackPerLevel:0,defensePerLevel:.1}].map(Object.freeze)),
 saharim:Object.freeze([{id:"caravan_guard",name:"Guarda das Caravanas",attackPerLevel:0,defensePerLevel:.2},{id:"dune_tactics",name:"Táticas das Dunas",attackPerLevel:.1,defensePerLevel:0}].map(Object.freeze))
});
export function civilizationSciencePreview(id){
 return (Object.hasOwn(CIVILIZATION_SCIENCES,id)?CIVILIZATION_SCIENCES[id]:[]).map(s=>({...s,maxLevel:10,academyLevel:5,attackMax:Math.round(s.attackPerLevel*1000)/100,defenseMax:Math.round(s.defensePerLevel*1000)/100}));
}

// Browser-safe illustration of the base bonuses, not a simulated battle or authoritative outcome.
export function civilizationStatPreview(id){
 const {attackPercent,defensePercent}=civilizationBonuses(id);
 return {baseAttack:1000,baseIncomingDamage:1000,attack:1000+10*attackPercent,incomingDamage:1000-10*defensePercent};
}
