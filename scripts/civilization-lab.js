import {CIVILIZATIONS,civilizationSciencePreview} from "../civilization-catalog.js";
import {simulateBattle} from "../game-adapter.js";
const root=document.getElementById("civilizationChoices"),result=document.getElementById("civilizationResult");
if(root&&result){
 const buttons=[],selectionButtons=[];
 for(const civ of CIVILIZATIONS){
  const card=document.createElement("div");card.className="event";card.style.borderLeft="4px solid "+civ.color;
  const title=document.createElement("strong");title.textContent=civ.name+" · "+civ.role;
  const stats=document.createElement("p");stats.textContent="Ataque +"+civ.attackPercent+"% · Defesa +"+civ.defensePercent+"%";
  const detail=document.createElement("p");detail.className="muted";detail.textContent=civ.description;
  const button=document.createElement("button");button.type="button";button.className="secondary";button.textContent="Simular "+civ.role.toLowerCase();button.setAttribute("aria-pressed","false");
  button.addEventListener("click",()=>{
   for(const other of buttons)other.setAttribute("aria-pressed",String(other===button));
   const sim=simulateBattle({civilizationId:civ.id,army:[{unit_type:"swordsman",tier:2,quantity:80},{unit_type:"archer",tier:2,quantity:60}],castleLevel:8,defenderLevel:8,criticalSeed:1,roll:1});
   result.textContent=civ.name+" · demonstração fixa (80 espadachins e 60 arqueiros, ambos T2): "+(sim.won?"vitória":"sem vitória")+" · poder ofensivo "+sim.attackerPower.toLocaleString("pt-BR")+" · sobreviventes "+sim.survivors+"/140. Nenhuma alteração no reino.";
  });
  const science=document.createElement("p");science.className="muted";science.textContent="Ciências propostas (Academia Nv. 5, 10 níveis): "+civilizationSciencePreview(civ.id).map(s=>s.name+" (ATQ +"+s.attackMax+"%, DEF +"+s.defenseMax+"%)").join(" · ");
  const select=document.createElement("button");select.type="button";select.disabled=true;select.textContent="Selecionar civilização";
  select.addEventListener("click",()=>{
   const state=window.__coiCivilizationState;if(!state||select.disabled)return;
   if(!window.confirm(state.selected?"Trocar para "+civ.name+"? Consome 1 decreto. Nova troca em 7 dias.":"Escolher "+civ.name+" gratuitamente? Nova troca em 7 dias."))return;
   window.dispatchEvent(new CustomEvent("coi:civilization-select",{detail:{civilizationId:civ.id,expectedRevision:state.revision,confirm:true}}));
  });
  selectionButtons.push({civ,select});buttons.push(button);card.append(title,stats,detail,science,button,select);root.append(card);
 }
 function refreshSelection(){
  const state=window.__coiCivilizationState,status=document.getElementById("civilizationSelectionStatus");
  for(const {civ,select} of selectionButtons){select.disabled=!state||!state.idle||state.selected===civ.id||Boolean(state.selected&&(state.decrees<1||state.serverTime<state.nextChangeAt));select.textContent=state?.selected===civ.id?"Civilização atual":state?.selected?"Trocar · 1 decreto":"Primeira escolha gratuita";}
  if(status)status.textContent=state?"Decretos: "+state.decrees+" · "+(state.selected?"Próxima troca: "+new Date(state.nextChangeAt*1000).toLocaleString("pt-BR"):"Primeira escolha gratuita")+" · "+(state.idle?"Sem marchas ou comícios ativos.":"Operação militar ativa.")+" Bônus reais desativados.":"Seleção permanente ainda indisponível.";
 }
 window.addEventListener("coi:kingdom-render",refreshSelection);refreshSelection();
}
