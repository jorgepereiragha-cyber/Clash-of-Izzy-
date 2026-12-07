import {worldResourceArt} from "./scripts/kingdom-2d-art-atlas.js";
import {createServerClock} from "./scripts/march-visual-path.js";
import {worldPollInterval} from "./scripts/world-state-refresh.js";
import {visibleResourceMarkerIds} from "./world-map-viewport.js";
import {clearMarchFormation, focusMapMarker, focusMarchFormation, getMarchFormation, setResourceExpedition, tacticalHome, worldOverlayPoint, projectTacticalPoint, pointInMapSector} from "./world-map.js";
const $=id=>document.getElementById(id);
function readRallySession() {
 let readable=false;
 for(const storage of [()=>window.localStorage,()=>window.sessionStorage]){
  try{const found=storage().getItem("coi_game_token");readable=true;if(found)return {token:found,blocked:false};}catch{}
 }
 return {token:"",blocked:!readable};
}
const rallySession=readRallySession();
const token=rallySession.token;
const rallyClock=createServerClock();
const NODE_TYPES={
 mine:{icon:"⛏️",name:"Mina",resource:"Ferro"},
 forest:{icon:"🪵",name:"Madeireira",resource:"Madeira"},
 farm:{icon:"🌾",name:"Fazenda",resource:"Comida"},
 quarry:{icon:"🪨",name:"Pedreira",resource:"Pedra"}
};
let nodes=[],rallies=[],inAlliance=false,collectReturnEnabled=false,selectedNodeId=null,busy=false,refreshing=null,lastMapNodes="";
let rallySnapshotFresh=false,individualExpeditions=false,expeditionDispatchEnabled=false,legacyGatherClosed=false;
let pendingExpedition=null;
function make(tag,className,text){
 const el=document.createElement(tag);
 if(className)el.className=className;
 if(text!==undefined)el.textContent=String(text);
 return el;
}
function fmt(value){return Number(value||0).toLocaleString("pt-BR");}
async function api(path,options={}){
 const response=await fetch("/api/game/rally/"+path,{
  ...options,
  headers:{...(options.headers||{}),...(token?{Authorization:"Bearer "+token}:{}),...(options.body?{"Content-Type":"application/json"}:{})}
 });
 const data=await response.json().catch(()=>({}));
 if(!response.ok){const error=new Error(data.error||"Falha na operação de guerra.");error.status=response.status;throw error;}
 return data;
}
function notify(message,error=false){
 const status=$("rally-status");
 if(status){status.textContent=message;status.classList.toggle("error",error);}
}
function addAction(parent,label,action,disabled=false){
 const button=make("button","rally-action",label);
 button.type="button";button.disabled=disabled;
 button.addEventListener("click",action);
 parent.append(button);
 return button;
}
function expeditionTroops(){
 const troops=getMarchFormation();
 if(Object.keys(troops).length)return troops;
 notify("Escolha as tropas no painel da expedição.",true);
 focusMarchFormation();
 return null;
}
function nodeAvailability(node){
 return node.is_mine?"Sua ocupação":node.occupied_by?"Ocupado por outro reino":node.reserved_by_rally?"Reservado para rally":"Livre para ocupação";
}
function nodeResourceArt(node){
 const key=Object.hasOwn(NODE_TYPES,node.node_type)?({mine:"iron",forest:"wood",farm:"food",quarry:"stone"})[node.node_type]:null;
 return worldResourceArt(key,document)||make("span","","◆");
}
function nodeLabel(node){
 const type=NODE_TYPES[node.node_type]||{icon:"📍",name:"Nó",resource:"recurso"};
 return type.name+" nível "+node.level+" · "+type.resource;
}
function collectableNodeAmount(node){
 const authoritative=node.collection_amount;
 if(Number.isSafeInteger(authoritative)&&authoritative>=0)return authoritative;
 const available=Number(node.current_resources);
 return Number.isFinite(available)?Math.max(0,Math.floor(available*0.5)):0;
}
function nodeReadyLabel(node){
 if(collectableNodeAmount(node)>0)return "Coleta disponível";
 if(!Number.isFinite(node.collection_ready_at)||!Number.isFinite(node.server_time))return "Aguardando regeneração para coletar";
 const minutes=Math.max(1,Math.ceil((node.collection_ready_at-node.server_time)/60));
 const time=minutes>=60?Math.floor(minutes/60)+" h "+(minutes%60)+" min":minutes+" min";
 return "Aguardando regeneração para coletar · ~"+time;
}
function nodeHarvestPreview(node){
 const amount=collectableNodeAmount(node);
 const type=NODE_TYPES[node.node_type];
 return {amount,resource:type?.resource||"Recursos",stock:Math.max(0,Number(node.current_resources)||0),capacity:Math.max(0,Number(node.max_resources)||0),readyLabel:nodeReadyLabel(node),blocked:!node.is_mine&&Boolean(node.occupied_by||node.reserved_by_rally)};
}
function nodeStockMeter(node){
 const meter=make("progress","resource-node-stock");
 meter.max=Math.max(1,Number(node.max_resources)||0);
 meter.value=Math.max(0,Math.min(meter.max,Number(node.current_resources)||0));
 meter.setAttribute("aria-label","Estoque disponível do ponto de coleta");
 return meter;
}
function selectNode(node){
 const previous=selectedNodeId;
 selectedNodeId=node?.id??null;
 const title=$("selected-node-title"),details=$("selected-node-details");
 if(title)title.textContent=node?nodeLabel(node):"Selecione um nó no mapa";
 if(details){
  details.replaceChildren(...(node?[
   make("span","",node.id),
   make("span","",fmt(node.current_resources)+" / "+fmt(node.max_resources)+" recursos"),
   make("span","",nodeAvailability(node)),
   make("span","",nodeHarvestPreview(node).blocked?"Ponto indisponível para nova expedição":collectableNodeAmount(node)>0?"Coleta estimada: "+fmt(collectableNodeAmount(node)):nodeReadyLabel(node)),
   make("span","",fmt(node.regen_rate)+" recursos/h de regeneração")
  ]:[]));
 }
 document.querySelectorAll(".resource-node-pin").forEach(pin=>{
  const selected=pin.dataset.nodeId===String(selectedNodeId);
  pin.classList.toggle("selected",selected);
  pin.setAttribute("aria-pressed",String(selected));
 });
 scheduleResourceDensity();
 document.querySelectorAll(".resource-node-card").forEach(card=>
  card.classList.toggle("selected",card.dataset.nodeId===String(selectedNodeId)));
 const list=$("resource-node-list");
 const activeCard=list?.querySelector(".resource-node-card.selected");
 if(activeCard&&list.firstElementChild!==activeCard)list.prepend(activeCard);
 if(node||previous)setResourceExpedition(node?{label:nodeLabel(node),availability:nodeAvailability(node),harvest:nodeHarvestPreview(node)}:null);
}
function nodeActionReceipt(action,node,data){
 const resource=(Object.hasOwn(NODE_TYPES,node.node_type)?NODE_TYPES[node.node_type].resource:"Recursos").toLocaleLowerCase("pt-BR");
 if(action==="collect"||action==="collect-return"){
  const collected="Coleta concluída: "+fmt(data.collected)+" "+resource+".";
  if(action==="collect")return collected;
  const returned=Number(data.returned),allies=Number(data.returned_allies);
  const own=Number.isSafeInteger(returned)&&returned>=0?fmt(returned)+" tropas próprias retornaram.":"Tropas retornaram ao reino.";
  return collected+" "+own+(Number.isSafeInteger(allies)&&allies>0?" "+fmt(allies)+" tropas aliadas retornaram.":"");
 }
 if(action==="recall")return "Tropas retornaram ao reino.";
 return "Nó ocupado com sucesso.";
}
async function runNodeAction(action,node){
 const troops=action==="occupy"?expeditionTroops():undefined;
 if(action==="occupy"&&!troops)return;
 await sendRallyAction(action,{node_id:node.id,...(troops?{troops}:{})},data=>nodeActionReceipt(action,node,data));
}
async function runIndividualExpedition(node){
 if(busy||!rallySnapshotFresh||!expeditionDispatchEnabled||node.occupied_by||node.reserved_by_rally||readRallySession().token!==token)return;
 const units=expeditionTroops();if(!units)return;
 const key=JSON.stringify([node.id,Object.entries(units).sort()]);
 if(pendingExpedition?.key!==key){
  if(!globalThis.crypto?.randomUUID){notify("Identificação segura indisponível no navegador.",true);return;}
  pendingExpedition={key,id:crypto.randomUUID()};
 }
 busy=true;renderNodeList();renderRallies();
 try{
  const response=await fetch("/api/game/resource-expeditions/dispatch",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({nodeId:node.id,requestId:pendingExpedition.id,units})});
  const data=await response.json().catch(()=>null);
  if(!response.ok||data?.ok!==true){const error=new Error(data?.error||"Expedição não confirmada.");error.status=response.status;throw error;}
  if(readRallySession().token!==token)return;
  pendingExpedition=null;rallySnapshotFresh=false;clearMarchFormation();
  window.dispatchEvent(new Event("coi:refresh-world"));
  if(refreshing)await refreshing;
  await refresh("Marcha de coleta enviada. Acompanhe a chegada no painel de marchas.");
 }catch(error){
  if(readRallySession().token===token){
   // Retain the request ID after an ambiguous network failure to prevent a second dispatch.
   if(error.status>=400&&error.status<500)pendingExpedition=null;
   rallySnapshotFresh=false;notify(error.message,true);void refresh();
  }
 }finally{busy=false;if(readRallySession().token===token){renderNodeList();renderRallies();}}
}
async function sendRallyAction(action,body,message){
 if(busy||readRallySession().token!==token)return;
 if(!rallySnapshotFresh){notify("Mapa desatualizado. Sincronize antes de enviar tropas ou coletar.",true);void refresh();return;}
 busy=true;
 renderNodeList();renderRallies();
 try{
  const data=await api(action,{method:"POST",body:JSON.stringify(body)});
  if(readRallySession().token!==token)return;
  rallySnapshotFresh=false;
  const receipt=message(data);
  if(body.troops)clearMarchFormation();
  window.dispatchEvent(new Event("coi:refresh-world"));
  if(refreshing)await refreshing;
  if(readRallySession().token!==token)return;
  await refresh(receipt);
 }catch(error){if(readRallySession().token===token){rallySnapshotFresh=false;notify(error.message+" Sincronize antes de repetir a operação.",true);void refresh();}}
 finally{
  busy=false;
  if(readRallySession().token===token){renderNodeList();renderRallies();}
 }
}
function renderNodeList(){
 const root=$("resource-node-list");if(!root)return;
 const focused=document.activeElement?.closest(".resource-node-card");
 const focusedId=focused?.dataset.nodeId;
 const focusedAction=focused?document.activeElement.textContent:null;
 root.replaceChildren();
 const fragment=document.createDocumentFragment();
 const filtered=filteredNodes();
 filtered.sort((a,b)=>Number(b.id===selectedNodeId)-Number(a.id===selectedNodeId));
 if(!filtered.length)fragment.append(make("p","rally-empty","Nenhum nó neste filtro."));
 for(const node of filtered){
  const type=NODE_TYPES[node.node_type]||NODE_TYPES.mine;
  const card=make("article","resource-node-card"+(node.id===selectedNodeId?" selected":""));
  card.dataset.nodeId=node.id;
  const head=make("div","resource-node-heading");
  const name=make("strong","resource-node-name");name.append(nodeResourceArt(node),document.createTextNode(type.name+" · "+node.id));
  head.append(name,make("span","", "Nível "+node.level));
  const info=make("p","",fmt(node.current_resources)+" / "+fmt(node.max_resources)+" "+type.resource.toLowerCase());
  const ownership=make("p","resource-node-owner",nodeAvailability(node));
  card.append(head,info,nodeStockMeter(node),ownership);
  const actions=make("div","resource-node-actions");
  if(node.is_mine){
   const amount=collectableNodeAmount(node);
   card.append(make("p","resource-node-yield",amount>0?"Coleta estimada: "+fmt(amount)+" "+type.resource.toLowerCase():nodeReadyLabel(node)));
   if(!legacyGatherClosed)addAction(actions,"Coletar",()=>runNodeAction("collect",node),busy||!rallySnapshotFresh||amount<1);
   if(collectReturnEnabled)addAction(actions,"Coletar e retornar",()=>runNodeAction("collect-return",node),busy||!rallySnapshotFresh||amount<1||Boolean(node.reserved_by_rally));
   addAction(actions,"Recolher tropas",()=>runNodeAction("recall",node),busy||!rallySnapshotFresh||Boolean(node.reserved_by_rally));
  }else if(node.occupied_by){
   addAction(actions,"Ocupado",()=>selectNode(node),true);
  }else{
   const locked=Boolean(node.reserved_by_rally);
   if(!locked)card.append(make("p","resource-node-yield",collectableNodeAmount(node)>0?"Coleta estimada: "+fmt(collectableNodeAmount(node))+" "+type.resource.toLowerCase():nodeReadyLabel(node)));
   if(individualExpeditions)addAction(actions,"Enviar coleta",()=>runIndividualExpedition(node),locked||busy||!rallySnapshotFresh||!expeditionDispatchEnabled);
   else addAction(actions,"Ocupar nó",()=>runNodeAction("occupy",node),locked||busy||!rallySnapshotFresh);
   if(inAlliance){
    addAction(actions,"Criar rally",()=>{
     const troops=expeditionTroops();if(!troops)return;
     sendRallyAction("create",{target_type:"resource_node",target_id:node.id,troops},data=>
      "Rally criado. Reunião por 5 minutos. Poder: "+fmt(data.power)+".");
    },locked||busy||!rallySnapshotFresh);
   }
  }
  addAction(actions,"Ver no mapa",()=>locateNode(node));
  card.append(actions);
  fragment.append(card);
 }
 root.append(fragment);
 if(focusedId){
  const card=Array.from(root.children).find(item=>item.dataset.nodeId===focusedId);
  Array.from(card?.querySelectorAll("button")||[]).find(button=>button.textContent===focusedAction)?.focus({preventScroll:true});
 }
}
function rallyTimingLabel(rally,now=rallyClock.now()){
 const deadline=rally.status==="gathering"?rally.departure_time:rally.status==="marching"?rally.arrival_time:null;
 if(!Number.isFinite(deadline)||deadline<=0||!Number.isFinite(now))return "Horário indisponível";
 const seconds=Math.max(0,Math.ceil(deadline-now/1000));
 if(seconds===0)return "Aguardando confirmação do servidor";
 const label=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,"0")).join(":");
 return (rally.status==="gathering"?"Partida prevista em ":"Chegada prevista em ")+label;
}
function rallyCanJoin(rally,now=rallyClock.now()){
 const capacity=rally.troop_capacity,total=rally.total_troops;
 return rally.status==="gathering"&&!rally.joined&&Number.isFinite(now)&&Number.isFinite(rally.departure_time)&&rally.departure_time>now/1000&&Number.isSafeInteger(capacity)&&capacity>0&&Number.isSafeInteger(total)&&total>=0&&total<capacity;
}
const rallyTimerRows=[];
function updateRallyTimers(now=rallyClock.now()){
 for(const {rally,label,joinButton} of rallyTimerRows){
  const message=rallyTimingLabel(rally,now);
  if(label.textContent!==message)label.textContent=message;
  if(joinButton)joinButton.disabled=busy||!rallySnapshotFresh||!rallyCanJoin(rally,now);
 }
}
function renderRallies(){
 const root=$("rally-active-list");if(!root)return;
 rallyTimerRows.length=0;
 root.replaceChildren();
 if(!rallies.length){root.append(make("p","rally-empty","Nenhum rally ativo na sua aliança."));return;}
 for(const rally of rallies){
  const card=make("article","rally-card");
  const heading=make("div","rally-heading");
  heading.append(make("strong","",rally.leader_name||"Líder do rally"),make("span","rally-state",rally.status==="gathering"?"Reunindo":"Marchando"));
  const meta=make("p","",nodeLabel({node_type:rally.node_type,level:rally.node_level})+" · "+fmt(rally.total_power)+" poder");
  const members=make("p","",fmt(rally.member_count)+" participantes");
  const timer=make("p","resource-node-yield",rallyTimingLabel(rally));
  const timerRow={rally,label:timer,joinButton:null};
  rallyTimerRows.push(timerRow);
  card.append(heading,meta,members,timer);
  const capacity=Number(rally.troop_capacity),total=Number(rally.total_troops);
  if(Number.isSafeInteger(capacity)&&capacity>0&&Number.isSafeInteger(total)&&total>=0){
   const meter=make("progress","resource-node-stock");
   meter.max=capacity;meter.value=Math.min(total,capacity);
   meter.setAttribute("aria-label","Capacidade de tropas do rally");
   card.append(make("p","",fmt(total)+" / "+fmt(capacity)+" tropas"),meter);
  }
  if(inAlliance&&rally.status==="gathering"&&!rally.joined){
   timerRow.joinButton=addAction(card,"Enviar reforços",()=>{
    if(busy||!rallySnapshotFresh||!rallyCanJoin(rally)){notify("O período de reunião terminou ou a capacidade foi preenchida. Aguarde a atualização.",true);return;}
    const troops=expeditionTroops();if(!troops)return;
    sendRallyAction("join",{rally_id:rally.id,troops},data=>"Reforços enviados. Poder adicionado: "+fmt(data.power_added)+".");
   },busy||!rallySnapshotFresh||!rallyCanJoin(rally));
  }
  root.append(card);
 }
}
// Collection markers share the actual isometric projection used by castles and monsters.
let resourceDensityFrame=0;
function scheduleResourceDensity(){
 if(resourceDensityFrame)return;
 resourceDensityFrame=window.requestAnimationFrame(()=>{
  resourceDensityFrame=0;
  const host=$("worldMap"),map=$("mapContent");
  if(!host||!map)return;
  const box=host.getBoundingClientRect();
  if(!box.width||!box.height)return;
  const pins=[...map.querySelectorAll(".resource-node-pin")];
  const projected=pins.filter(pin=>!pin.hasAttribute("data-outside-sector")).map(pin=>{
   const rect=pin.getBoundingClientRect();
   return {id:pin.dataset.nodeId,x:rect.left+rect.width/2-box.left,y:rect.top+rect.height/2-box.top,priority:pin.classList.contains("selected")||pin===document.activeElement};
  });
  const scale=map.getBoundingClientRect().width/Math.max(1,map.clientWidth);
  const visible=visibleResourceMarkerIds(projected,{width:box.width,height:box.height,separation:Math.max(44,44*scale)});
  for(const pin of pins)pin.toggleAttribute("data-density-hidden",!visible.has(pin.dataset.nodeId));
  const count=$("resourceMapVisibleCount");
  if(count)count.textContent=visible.size+" visíveis no mapa · todos os resultados na lista";
 });
}
for(const event of ["coi:map-viewport-changed","coi:world-map-3d-ready","coi:world-map-projection-changed","coi:world-map-2d-fallback","coi:tactical-bounds-changed","resize"])window.addEventListener(event,scheduleResourceDensity);
$("mapContent")?.addEventListener("transitionend",event=>{if(event.propertyName==="transform")scheduleResourceDensity();});
function projectResourceNodes(){
 const map=$("mapContent"),host=$("worldMap");
 if(!map)return;
 for(const button of map.querySelectorAll(".resource-node-pin")){
  const at=worldOverlayPoint(button.dataset.mapX,button.dataset.mapZ);
  if(!at)continue;
  const {x,z}=at;
  button.toggleAttribute("data-outside-sector",!pointInMapSector(x,z));
  const point=!host?.classList.contains("map-3d-fallback")?window.__coiWorldMap3D?.projectPoint?.(x,z):null;
  const tactical=point?null:projectTacticalPoint(x,z);
  if(point||tactical){button.style.left=point?point.left+"px":tactical.left+"%";button.style.top=point?point.top+"px":tactical.top+"%";}
 }
}
function nodeMatchesMapFilter(node,filter){
 if(filter==="free")return !node.occupied_by&&!node.reserved_by_rally;
 if(filter==="ready")return (node.is_mine===true||(!node.occupied_by&&!node.reserved_by_rally))&&collectableNodeAmount(node)>0;
 if(filter==="mine-owned")return node.is_mine===true;
 if(filter==="foreign")return !node.is_mine&&Boolean(node.occupied_by);
 if(filter==="reserved")return Boolean(node.reserved_by_rally);
 if(filter==="regenerating")return !node.occupied_by&&!node.reserved_by_rally&&collectableNodeAmount(node)<1;
 if(filter==="all"||!filter)return true;
 return node.node_type===filter;
}
function nodeMatchesLevel(node,level){
 if(!level||level==="all")return true;
 const requested=Number(level);
 return Number.isSafeInteger(requested)&&requested>0&&Number(node.level)===requested;
}
for(const event of ["coi:world-map-3d-ready","coi:world-map-projection-changed","coi:world-map-2d-fallback"])window.addEventListener(event,projectResourceNodes);
const resourceFilter=$("resourceMapFilter");
const resourceTypeFilter=$("resourceMapType");
const resourceLevelFilter=$("resourceMapLevel");
if(resourceTypeFilter){
 const target=new URLSearchParams(window.location.search).get("coleta");
 if(Object.hasOwn(NODE_TYPES,target))resourceTypeFilter.value=target;
}
function updateResourceLevels(){
 if(!resourceLevelFilter)return;
 const levels=[...new Set(nodes.map(node=>Number(node.level)).filter(level=>Number.isSafeInteger(level)&&level>0))].sort((a,b)=>a-b);
 const signature=levels.join(",");
 if(resourceLevelFilter.dataset.levels===signature)return;
 const previous=resourceLevelFilter.value;
 const option=(value,label)=>{const el=make("option","",label);el.value=value;return el;};
 resourceLevelFilter.replaceChildren(option("all","Todos os níveis"),...levels.map(level=>option(String(level),"Nível "+level)));
 resourceLevelFilter.value=levels.includes(Number(previous))?previous:"all";
 resourceLevelFilter.dataset.levels=signature;
}
function filteredNodes(){
 return nodes.filter(node=>nodeMatchesMapFilter(node,resourceFilter?.value)&&nodeMatchesMapFilter(node,resourceTypeFilter?.value)&&nodeMatchesLevel(node,resourceLevelFilter?.value));
}
function locateNode(node){
 selectNode(node);
 const pin=Array.from($("mapContent").querySelectorAll(".resource-node-pin"))
  .find(marker=>marker.dataset.nodeId===String(node.id));
 if(pin)pin.removeAttribute("data-density-hidden");
 focusMapMarker(pin);
 scheduleResourceDensity();
}
function applyResourceFilters(){
 if(!filteredNodes().some(node=>node.id===selectedNodeId))selectNode(null);
 renderMapNodes();renderNodeList();
}
resourceFilter?.addEventListener("change",applyResourceFilters);
resourceTypeFilter?.addEventListener("change",applyResourceFilters);
resourceLevelFilter?.addEventListener("change",applyResourceFilters);
function rankResourceNode(node){
 if(!node.is_mine&&(node.occupied_by||node.reserved_by_rally))return 2;
 return collectableNodeAmount(node)>0?0:1;
}
function compareResourceNodes(a,b){
 const home=tacticalHome();
 const distance=node=>{const at=worldOverlayPoint(node.map_x,node.map_y);return at&&home?Math.hypot(at.x-home.x,at.z-home.z):Infinity;};
 return rankResourceNode(a)-rankResourceNode(b)||distance(a)-distance(b);
}
$("resourceMapLocate")?.addEventListener("click",()=>{
 const candidates=filteredNodes().sort(compareResourceNodes);
 if(candidates.length)locateNode(candidates[0]);
});
window.addEventListener("coi:territory-selected",()=>{if(selectedNodeId)selectNode(null);});
window.addEventListener("coi:monster-selected",event=>{if(selectedNodeId&&event.detail.monster)selectNode(null);});
function renderMapNodes(){
 const map=$("mapContent");if(!map)return;
 const filtered=filteredNodes();
 $("resourceMapLocate").disabled=!filtered.length;
 $("resourceMapCount").textContent=filtered.length===1?"1 nó":fmt(filtered.length)+" nós";
 const snapshot=JSON.stringify(filtered.map(node=>[node.id,node.node_type,node.level,node.map_x,node.map_y,nodeAvailability(node),collectableNodeAmount(node)>0]));
 if(snapshot===lastMapNodes)return;
 lastMapNodes=snapshot;
 const focusedId=document.activeElement?.dataset.nodeId;
 map.querySelectorAll(".resource-node-pin").forEach(pin=>pin.remove());
 const fragment=document.createDocumentFragment();
 let replacementFocus;
 for(const node of filtered){
  const button=make("button","resource-node-pin"+(node.occupied_by?" occupied":"")+(node.id===selectedNodeId?" selected":""));
  button.type="button";button.dataset.nodeId=node.id;
  button.dataset.mapX=String(node.map_x);button.dataset.mapZ=String(node.map_y);
  if(node.occupied_by&&!node.is_mine)button.classList.add("foreign");
  button.append(nodeResourceArt(node));
  button.append(make("small","resource-node-level",String(node.level)));
  if(node.reserved_by_rally&&!node.occupied_by)button.style.borderStyle="dashed";
  const condition=node.is_mine?"own":node.occupied_by?"foreign":node.reserved_by_rally?"reserved":collectableNodeAmount(node)>0?"ready":"regenerating";
  button.dataset.condition=condition;
  const mark=make("span","resource-node-condition",({own:"✓",foreign:"×",reserved:"!",ready:"+",regenerating:"…"})[condition]);
  mark.setAttribute("aria-hidden","true");button.append(mark);
  button.title=node.id+" · "+nodeLabel(node)+" · "+nodeAvailability(node)+(collectableNodeAmount(node)<1?" · Aguardando regeneração":"");
  button.setAttribute("aria-label",button.title);
  button.setAttribute("aria-pressed",String(node.id===selectedNodeId));
  button.addEventListener("pointerdown",event=>event.stopPropagation());
  button.addEventListener("click",()=>{
   selectNode(nodes.find(row=>row.id===node.id));
   const title=$("selected-node-title");
   title?.scrollIntoView({block:"nearest"});
   title?.focus({preventScroll:true});
  });
  if(button.dataset.nodeId===focusedId)replacementFocus=button;
  fragment.append(button);
 }
 map.append(fragment);projectResourceNodes();scheduleResourceDensity();
 replacementFocus?.focus({preventScroll:true});
}
// Coalesce invalidations arriving during a read into a trailing read.
let refreshQueued=false;
function refresh(successMessage){
 if(!token||readRallySession().token!==token)return refreshing;
 if(refreshing){refreshQueued=true;return refreshing;}
 refreshing=(async()=>{
  try{
   await loadRallyState(successMessage);
   while(refreshQueued&&readRallySession().token===token){
    refreshQueued=false;
    await loadRallyState(successMessage);
   }
  }finally{refreshQueued=false;refreshing=null;}
 })();
 return refreshing;
}
async function loadRallyState(successMessage){
 try{
  const data=await api("world");
  if(readRallySession().token!==token)return;
  rallyClock.sync(data.serverTimeMs);
  nodes=Array.isArray(data.nodes)?data.nodes:[];
  updateResourceLevels();
  rallies=Array.isArray(data.rallies)?data.rallies:[];
  inAlliance=data.in_alliance===true;
  collectReturnEnabled=data.collect_return_enabled===true;
  individualExpeditions=data.individual_expeditions===true;
  expeditionDispatchEnabled=data.expedition_dispatch_enabled===true;
  legacyGatherClosed=data.legacy_gather_closed===true;
  rallySnapshotFresh=true;
  if(selectedNodeId&&!filteredNodes().some(node=>node.id===selectedNodeId))selectNode(null);
  renderMapNodes();renderNodeList();renderRallies();
  const selected=nodes.find(node=>node.id===selectedNodeId);
  if(selected||selectedNodeId)selectNode(selected);
  notify(successMessage||nodes.length+" nós de recursos sincronizados.");
 }catch(error){
  if(readRallySession().token!==token)return;
  rallySnapshotFresh=false;
  if(error.status===401||error.status===403){
   nodes=[];rallies=[];inAlliance=false;collectReturnEnabled=false;individualExpeditions=false;expeditionDispatchEnabled=false;legacyGatherClosed=false;pendingExpedition=null;
   updateResourceLevels();
   if(selectedNodeId)selectNode(null);
   renderMapNodes();
  }
  renderNodeList();renderRallies();
  notify(successMessage?successMessage+" Não foi possível atualizar o mapa; aguarde a próxima sincronização.":error.message,true);
 }
}
function init(){
 if(!token){notify(rallySession.blocked
  ?"O navegador bloqueou o armazenamento da sessão. Ative o acesso deste site e abra o reino para recuperar a guerra."
  :"Entre no seu reino para acessar a guerra.",true);return;}
 $("rallyFormation")?.addEventListener("click",focusMarchFormation);
 refresh();
 window.setInterval(()=>{if(!document.hidden&&!busy&&navigator.onLine!==false)refresh();},worldPollInterval(12000,3000));
 window.setInterval(()=>{if(!document.hidden)updateRallyTimers();},1000);
 document.addEventListener("visibilitychange",()=>{if(!document.hidden&&!busy)refresh();});
 window.addEventListener("coi:refresh-resource-nodes",()=>{if(!document.hidden&&!busy)refresh();});
}
init();

window.addEventListener("coi:tactical-bounds-changed",projectResourceNodes);
