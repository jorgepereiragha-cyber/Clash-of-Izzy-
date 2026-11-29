// Original Eldoria civilizations. Simulation only until persistence and all combat modes are homologated.
export const CIVILIZATIONS=Object.freeze([
 {id:"aurendal",name:"Império de Aurendal",role:"Ofensiva",attackPercent:5,defensePercent:1,color:"#e3ac58",description:"Legiões de conquista e arquitetura imperial."},
 {id:"valeforte",name:"Bastião de Valeforte",role:"Defensiva",attackPercent:1,defensePercent:5,color:"#78aad5",description:"Fortificações, disciplina e resistência das tropas."},
 {id:"celestia",name:"Confederação de Celestia",role:"Equilibrada",attackPercent:3,defensePercent:3,color:"#9dcf9b",description:"Estratégia flexível e equilíbrio entre ataque e proteção."}
].map(Object.freeze));
export function civilizationBonuses(id){
 const row=CIVILIZATIONS.find(c=>c.id===id);
 return row?{attackPercent:row.attackPercent,defensePercent:row.defensePercent}:{attackPercent:0,defensePercent:0};
}
