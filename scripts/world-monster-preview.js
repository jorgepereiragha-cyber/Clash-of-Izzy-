import {createEntityArtElement} from "./kingdom-2d-art-atlas.js";
import {focusMapMarker,tacticalHome,projectTacticalPoint,pointInMapSector} from "../world-map.js";
// A seleção do bestiário usa o mesmo painel de formação das demais marchas.
const root=document.getElementById("worldMonsterPreview");
const list=document.getElementById("worldMonsterList");
const status=document.getElementById("worldMonsterStatus");
const search=document.getElementById("worldHuntSearch");
const levelFilter=document.getElementById("worldMonsterLevel");
const locate=document.getElementById("worldMonsterLocate");
const readinessFilter=document.getElementById("worldMonsterReadiness");
const MONSTER_KEYS=Object.freeze(["ash_wolf","iron_boar","frost_bear","marsh_wyrm","stone_golem","ember_drake"]);
const MONSTER_ART=Object.freeze({ash_wolf:["/assets/art/monstros/lobo-das-cinzas-nv1.webp","Lobo das Cinzas"],iron_boar:["/assets/art/monstros/javali-de-ferro-nv3.webp","Javali de Ferro"],frost_bear:["/assets/art/monstros/urso-da-geada-nv5.webp","Urso da Geada"],marsh_wyrm:["/assets/art/monstros/serpe-do-pantano-nv8.webp","Serpe do Pântano"],stone_golem:["/assets/art/monstros/guardiao-de-pedra-nv12.webp","Guardião de Pedra"],ember_drake:["/assets/art/folha-final/draco-das-brasas.webp","Draco das Brasas"]});
function monsterArt(key){
 const arte=MONSTER_ART[key];
 if(arte){const img=document.createElement("img");img.src=arte[0];img.alt=arte[1];img.loading="lazy";img.className="monster-portrait";img.style.objectFit="cover";img.style.objectPosition="center 30%";img.style.borderRadius="8px";img.addEventListener("error",()=>{const svg=createEntityArtElement({kind:"symbol",src:"/assets/art/eldoria/monsters.svg#"+key,viewBox:"0 0 64 64"},document);svg.classList.add("monster-portrait");img.replaceWith(svg);},{once:true});return img;}
 if(!MONSTER_KEYS.includes(key))return element("span","◆");
 const svg=createEntityArtElement({kind:"symbol",src:"/assets/art/eldoria/monsters.svg#"+key,viewBox:"0 0 64 64"},document);
 svg.classList.add("monster-portrait");return svg;
}
function token(){
 for(const key of ["localStorage","sessionStorage"]){
  try{const value=window[key]?.getItem("coi_game_token");if(value)return value;}catch{}
 }
 return "";
}
function element(tag,text){const el=document.createElement(tag);if(text!==undefined)el.textContent=String(text);return el;}
const map=document.getElementById("mapContent");
const mapHost=document.getElementById("worldMap");
const pins=new Map(),cards=new Map();
let selected=null,monsterRows=[],progress=null,combatEnabled=false,lastSnapshot="",snapshotBearer="";
function monsterReadiness(monster,progress,combatEnabled){
 if(Number(monster.hp)<=0)return "respawning";
 if(!combatEnabled||!progress)return "unknown";
 if(Number(monster.level)>Number(progress.unlockedLevel))return "locked";
 const cost=progress.energyCosts?.[monster.level];
 if(!Number.isFinite(cost)||!Number.isFinite(progress.energy))return "unknown";
 return progress.energy>=cost?"ready":"energy";
}
const READINESS_LABEL=Object.freeze({ready:"Disponível",energy:"Sem energia",locked:"Bloqueado",respawning:"Reaparecendo",unknown:"Não sincronizado"});
function visibleMonsters(){
 return monsterRows.filter(monster=>
  (levelFilter.value==="all"||levelFilter.value===String(monster.level))&&
  (!readinessFilter||readinessFilter.value==="all"||readinessFilter.value===monsterReadiness(monster,progress,combatEnabled)));
}
function syncMonsterModels(){window.__coiWorldMap3D?.setMonsters?.(visibleMonsters());}
function applyLevelFilter(){
 const visible=visibleMonsters();
 const ids=new Set(visible.map(monster=>String(monster.id)));
 for(const [id,{button,monster}] of pins){
  button.hidden=!ids.has(id);
  const readiness=monsterReadiness(monster,progress,combatEnabled);
  button.dataset.readiness=readiness;
  const badge=button.querySelector(".monster-readiness");
  if(badge)badge.textContent=READINESS_LABEL[readiness];
  button.setAttribute("aria-label",button.title+" · "+READINESS_LABEL[readiness]);
 }
 for(const [id,card] of cards){
  card.hidden=!ids.has(id);
  const monster=monsterRows.find(row=>String(row.id)===id);
  if(!monster)continue;
  const readiness=monsterReadiness(monster,progress,combatEnabled);
  card.dataset.readiness=readiness;
  const badge=card.querySelector(".monster-card-readiness");
  if(badge)badge.textContent=READINESS_LABEL[readiness];
 }
 locate.disabled=!visible.length;
 document.getElementById("worldMonsterSearchStatus").textContent=visible.length===1?"1 criatura":visible.length+" criaturas";
 if(selected&&!ids.has(selected))selectMonster(null);
 syncMonsterModels();
}
function projectPins(){
 for(const {button,monster} of pins.values()){
  const x=Number(monster.x),z=Number(monster.z);
  button.toggleAttribute("data-outside-sector",!pointInMapSector(x,z));
  const point=!mapHost?.classList.contains("map-3d-fallback")?window.__coiWorldMap3D?.projectPoint?.(x,z):null;
  const tactical=point?null:projectTacticalPoint(x,z);
  if(point||tactical){button.style.left=point?point.left+"px":tactical.left+"%";button.style.top=point?point.top+"px":tactical.top+"%";}
 }
}
function clearPins(){for(const {button} of pins.values())button.remove();pins.clear();cards.clear();}
function selectMonster(id,openFormation=false,emit=true){
 selected=id;
 for(const [key,{button}] of pins){button.classList.toggle("selected",key===id);button.setAttribute("aria-pressed",String(key===id));}
 for(const [key,card] of cards)card.classList.toggle("monster-selected",key===id);
 if(emit){
  const monster=monsterRows.find(row=>String(row.id)===id);
  window.dispatchEvent(new CustomEvent("coi:monster-selected",{detail:{monster,progress,combatEnabled,openFormation}}));
 }
}
function addPin(monster,id,hp){
 if(!map||!Number.isFinite(Number(monster.x))||!Number.isFinite(Number(monster.z)))return;
 const button=element("button");button.type="button";button.className="world-monster-pin"+(hp===0?" defeated":"");
 button.dataset.monsterId=id;
 const badge=element("small");badge.className="monster-readiness";
 button.append(monsterArt(monster.monster_key),element("small","Nv. "+monster.level),badge);
 button.title=monster.name+" · Nv. "+monster.level+" · "+hp+" PV";
 button.setAttribute("aria-label",button.title);button.setAttribute("aria-pressed","false");
 button.addEventListener("pointerdown",event=>event.stopPropagation());
 button.addEventListener("click",()=>selectMonster(id,true));
 map.append(button);pins.set(id,{button,monster});
}
for(const event of ["coi:world-map-3d-ready","coi:world-map-projection-changed","coi:world-map-2d-fallback"])window.addEventListener(event,projectPins);
window.addEventListener("coi:world-map-3d-ready",syncMonsterModels);
window.addEventListener("coi:territory-selected",()=>selectMonster(null,false,false));
window.addEventListener("coi:resource-node-selected",()=>selectMonster(null,false,false));
levelFilter.addEventListener("change",applyLevelFilter);
readinessFilter?.addEventListener("change",applyLevelFilter);
function monsterSearchRank(monster,progress,combatEnabled){
 const ranks={ready:0,energy:1,locked:2,unknown:2,respawning:3};
 return ranks[monsterReadiness(monster,progress,combatEnabled)];
}
locate.addEventListener("click",()=>{
 const available=visibleMonsters();
 const home=tacticalHome();
 const [monster]=available.sort((a,b)=>monsterSearchRank(a,progress,combatEnabled)-monsterSearchRank(b,progress,combatEnabled)||Math.hypot(a.x-home.x,a.z-home.z)-Math.hypot(b.x-home.x,b.z-home.z));
 if(!monster)return;
 const id=String(monster.id);
 selectMonster(id);
 focusMapMarker(pins.get(id)?.button);
});
let activeRefresh=null,refreshQueued=false,timer=null,suspended=false,enabled=null;
function stopRefresh(){
 if(timer!==null)clearTimeout(timer);
 timer=null;
}
function clearSnapshot(){
 lastSnapshot="";snapshotBearer="";monsterRows=[];progress=null;combatEnabled=false;
 if(selected)selectMonster(null);
 clearPins();list.replaceChildren();syncMonsterModels();
 search.hidden=true;
 document.getElementById("worldMonsterProgress")?.replaceChildren();
}
function scheduleRefresh(){
 stopRefresh();
 if(!document.hidden&&!suspended&&enabled!==false&&token())timer=setTimeout(refresh,30000);
}
async function refresh(){
 if(document.hidden||suspended)return;
 if(activeRefresh){refreshQueued=true;return;}
 stopRefresh();
 const bearer=token();
 if(snapshotBearer&&snapshotBearer!==bearer)clearSnapshot();
 if(!bearer){root.hidden=true;search.hidden=true;return;}
 const controller=new AbortController();
 activeRefresh=controller;
 const isCurrent=()=>token()===bearer&&!suspended&&!controller.signal.aborted;
 try{
  const response=await fetch("/api/game/world-monsters",{headers:{Authorization:"Bearer "+bearer},cache:"no-store",redirect:"error",signal:controller.signal});
  if(!isCurrent())return;
  if(response.status===401||response.status===403){clearSnapshot();root.hidden=true;enabled=false;return;}
  if(!response.ok)throw Error("Consulta indisponível");
  const data=await response.json();
  if(!isCurrent())return;
  enabled=data.enabled===true;
  if(!enabled){clearSnapshot();root.hidden=true;return;}
  snapshotBearer=bearer;
  root.hidden=false;
  search.hidden=false;
  const snapshot=JSON.stringify(data);
  if(snapshot===lastSnapshot)return;
  progress=data.progress;
  combatEnabled=data.combatEnabled===true;
  const progressBox=document.getElementById("worldMonsterProgress");
  if(progressBox){
   progressBox.replaceChildren();
   if(progress){
    const meter=element("progress");meter.max=progress.maxEnergy;meter.value=progress.energy;meter.setAttribute("aria-label","Energia de caça");
    progressBox.append(element("b","Energia de caça: "+progress.energy+" / "+progress.maxEnergy),meter,element("span","Maior nível liberado: "+progress.unlockedLevel+" · +1 energia a cada "+Math.floor(progress.recoverySeconds/60)+" min"));
   }else progressBox.append(element("span","Progresso de caça indisponível."));
  }
  const rows=Array.isArray(data.monsters)?data.monsters:[];
  const focused=document.activeElement?.dataset.monsterId;
  const focusedCard=list.contains(document.activeElement);
  clearPins();list.replaceChildren();
  for(const monster of rows){
   const id=String(monster.id);
   const item=element("article");item.className="stat";
   const max=Math.max(1,Number(monster.max_hp)||1);
   const hp=Math.max(0,Math.min(max,Number(monster.hp)||0));
   const heading=element("b");heading.className="monster-heading";heading.append(monsterArt(monster.monster_key),element("span",monster.name+" · Nv. "+monster.level));item.append(heading);
   const readiness=element("span");readiness.className="monster-card-readiness";item.append(readiness);
   const meter=element("progress");meter.max=max;meter.value=hp;meter.setAttribute("aria-label","Vida de "+monster.name);
   item.append(meter,element("span",hp+" / "+max+" PV · X "+monster.x+" / Z "+monster.z));
   item.append(element("span",hp>0?"Criatura ativa":"Reaparece às "+new Date(monster.respawn_at*1000).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})));
   if(progress){
    const cost=progress.energyCosts?.[monster.level];
    const locked=Number(monster.level)>Number(progress.unlockedLevel);
    const costLabel=Number.isFinite(cost)?"Custo previsto: "+cost+" energia":"Custo indisponível";
    item.append(element("span",locked?"Nível bloqueado · derrote o anterior":costLabel+(hp>0&&Number.isFinite(cost)&&progress.energy<cost?" · Energia insuficiente":"")));
   }
   const button=element("button","Ver expedição");button.type="button";button.className="secondary";
   button.dataset.monsterId=id;
   button.addEventListener("click",()=>selectMonster(id,true));
   item.append(button);list.append(item);cards.set(id,item);addPin(monster,id,hp);
  }
  const previousLevel=levelFilter.value;
  const levels=[...new Set(rows.map(monster=>monster.level))].sort((a,b)=>a-b);
  if(levels.join(",")!==levelFilter.dataset.levels){
   const all=element("option","Todos os níveis");all.value="all";
   const options=levels.map(level=>{const option=element("option","Nível "+level);option.value=String(level);return option;});
   levelFilter.replaceChildren(all,...options);
   levelFilter.value=levels.includes(Number(previousLevel))?previousLevel:"all";
   levelFilter.dataset.levels=levels.join(",");
  }
  monsterRows=rows;
  applyLevelFilter();
  if(selected)selectMonster(pins.has(selected)?selected:null);
  projectPins();
  if(focused)(focusedCard?cards.get(focused)?.querySelector("button"):pins.get(focused)?.button)?.focus({preventScroll:true});
  status.textContent=rows.length+" criaturas neste mundo.";
  lastSnapshot=snapshot;
 }catch{
  if(!isCurrent())return;
  root.hidden=false;lastSnapshot="";combatEnabled=false;
  applyLevelFilter();
  if(selected)selectMonster(selected);
  status.textContent="Não foi possível sincronizar as criaturas. Tente atualizar.";
 }
 finally{
  activeRefresh=null;
  if(refreshQueued){refreshQueued=false;void refresh();}
  else scheduleRefresh();
 }
}
document.getElementById("worldMonsterRefresh")?.addEventListener("click",refresh);
window.addEventListener("coi:refresh-monsters",refresh);
document.addEventListener("visibilitychange",()=>{if(document.hidden)stopRefresh();else if(enabled!==false)void refresh();});
window.addEventListener("pagehide",()=>{suspended=true;stopRefresh();activeRefresh?.abort();});
window.addEventListener("pageshow",event=>{suspended=false;if(event.persisted)void refresh();});
window.addEventListener("storage",event=>{
 if(event.key!=="coi_game_token"&&event.key!==null)return;
 activeRefresh?.abort();clearSnapshot();root.hidden=true;enabled=null;void refresh();
});
void refresh();

window.addEventListener("coi:tactical-bounds-changed",projectPins);
