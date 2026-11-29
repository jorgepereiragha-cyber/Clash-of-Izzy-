import {CIVILIZATIONS} from "../civilization-catalog.js";
import {simulateBattle} from "../game-adapter.js";
const root=document.getElementById("civilizationChoices"),result=document.getElementById("civilizationResult");
if(root&&result){
 const buttons=[];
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
  buttons.push(button);card.append(title,stats,detail,button);root.append(card);
 }
}
