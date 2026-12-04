import { renderWorldEventCards, loadValhallaEventConfig, eventHp, isIzzyAndroidApp } from "./event-catalog.js";

const API="/api";
const MAX_EVENT_TROOPS=50000;
const $=id=>document.getElementById(id);
const androidArt=isIzzyAndroidApp(navigator.userAgent);
const angelKeyArt=androidArt?$("angelKeyArt"):null;
if(angelKeyArt){
 const reveal=()=>{if(angelKeyArt.naturalWidth>0)angelKeyArt.closest(".boss-art")?.classList.add("has-key-art");};
 angelKeyArt.addEventListener("load",reveal,{once:true});
 angelKeyArt.src=angelKeyArt.dataset.src;
 if(angelKeyArt.complete)reveal();
}
if(androidArt){
 const collection=document.querySelector(".vigilia-collection");
 if(collection){
  collection.hidden=false;
  for(const image of collection.querySelectorAll("img[data-src]"))image.src=image.dataset.src;
  const dialog=$("vigilia-zoom"), fullArt=$("vigilia-zoom-art"), title=$("vigilia-zoom-title");
  const close=$("vigilia-zoom-close");
  if(dialog && fullArt && title && close && typeof dialog.showModal==="function"){
   let opener=null;
   collection.addEventListener("click",event=>{
    const button=event.target.closest(".vigilia-open");
    const card=button?.closest("figure");
    const image=button?.querySelector("img[data-src]");
    if(!card||!image?.dataset.src||dialog.open)return;
    opener=button;
    title.textContent=button.getAttribute("aria-label").replace(/^Ampliar /,"");
    fullArt.alt=image.alt;
    fullArt.src=image.dataset.src;
    dialog.showModal();
    close.focus();
   });
   close.addEventListener("click",()=>dialog.close());
   dialog.addEventListener("close",()=>{
    fullArt.removeAttribute("src");
    opener?.focus({preventScroll:true});
    opener=null;
   });
  }
 }
}

function readEventSession(){
 let readable=false;
 try{const saved=localStorage.getItem("coi_game_token");readable=true;if(saved)return {token:saved,readable};}catch{}
 try{const saved=sessionStorage.getItem("coi_game_token");readable=true;if(saved)return {token:saved,readable};}catch{}
 return {token:"",readable};
}
const {token,eventStorageReadable}=(()=>{const session=readEventSession();return {token:session.token,eventStorageReadable:session.readable};})();
const unitNames={militia:"Milícia",swordsman:"Espadachim",spearman:"Lanceiro",archer:"Arqueiro",crossbowman:"Besteiro",cavalry:"Cavalaria",knight:"Cavaleiro",catapult:"Catapulta",ram:"Aríete",trebuchet:"Trabuquete"};
let state=null,eventState=null,valhallaConfig=null,busy=false,selected={},pendingRequestId=null,pendingAttackUnits=null,pendingEventId=null;
let refreshGeneration=0;
let pendingOwner=null, currentOwner=null;
function sessionMatches(){return Boolean(token)&&readEventSession().token===token;}
function ownerOf(game){const id=game?.player?.player_id;return typeof id==="string"&&id.length>0?id:null;}
function pendingMatches(){return Boolean(pendingRequestId&&pendingEventId&&pendingAttackUnits&&currentOwner&&pendingOwner?.playerId===currentOwner&&pendingOwner?.requestId===pendingRequestId);}
function clearPendingOwner(){pendingOwner=null;try{sessionStorage.removeItem("coi_angel_death_owner");}catch{}}
try{
 pendingRequestId=sessionStorage.getItem("coi_angel_death_request")||null;
 try{pendingOwner=JSON.parse(sessionStorage.getItem("coi_angel_death_owner")||"null");}catch{}
 const storedEventId=Number(sessionStorage.getItem("coi_angel_death_event_id"));
 if(pendingRequestId&&Number.isSafeInteger(storedEventId)&&storedEventId>0)pendingEventId=storedEventId;
 const storedUnits=sessionStorage.getItem("coi_angel_death_units");
 if(pendingRequestId&&storedUnits){
  const parsed=JSON.parse(storedUnits);
  if(parsed&&typeof parsed==="object"&&!Array.isArray(parsed)&&Object.keys(parsed).length>0)
   pendingAttackUnits=parsed;
 }
}catch{}
const fmt=value=>Number(value||0).toLocaleString("pt-BR");
function make(tag,className,text){const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=String(text);return node;}
function message(text,error=false){$("message").textContent=text;$("message").style.color=error?"#ffb4a9":"#f3d99f";}
// Bound network and response-body waits; a timeout does not imply a failed server mutation.
const EVENT_REQUEST_TIMEOUT_MS=15000;
async function withEventDeadline(operation){
 const controller=new AbortController();
 let timer;
 try{
  const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{
   reject(new Error("Tempo limite de resposta do servidor. Confira a conexão."));
   controller.abort();
  },EVENT_REQUEST_TIMEOUT_MS);});
  return await Promise.race([deadline,operation(controller.signal)]);
 }finally{clearTimeout(timer);}
}
async function request(path,options={}){
 return withEventDeadline(async signal=>{
  const response=await fetch(API+path,{...options,signal,headers:{...(options.headers||{}),...(token?{Authorization:"Bearer "+token}:{})}});
  const data=await response.json().catch(error=>{if(response.ok||signal.aborted)throw error;return {};});
  if(!response.ok)throw new Error(data.error||"Falha ao comunicar com o servidor.");
  return data;
 });
}
function dateLabel(value){return value?new Date(value).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}):"—";}
function renderCountdown(){const event=eventState?.event;if(!event){$("countdown").textContent="Próximo ciclo será criado automaticamente.";return;}const start=Date.parse(event.starts_at),end=Date.parse(event.ends_at),now=Date.now();const target=event.status==="scheduled"?start:end;const seconds=Math.max(0,Math.floor((target-now)/1000));const days=Math.floor(seconds/86400),hours=Math.floor(seconds%86400/3600),minutes=Math.floor(seconds%3600/60),secs=seconds%60;const left=[days?days+"d":"",hours+"h",minutes+"m",secs+"s"].filter(Boolean).join(" ");$("countdown").textContent=event.status==="scheduled"?"Começa em "+left:event.status==="completed"?"Evento encerrado":"Termina em "+left;}
function renderTroops(){const root=$("troops");root.replaceChildren();const troops=(state?.troops||[]).filter(row=>Number(row.quantity)>0);/* Reconcile editable selection with the latest server state; pendingAttackUnits remains immutable for retries. */selected=Object.fromEntries(troops.map(unit=>{const key=unit.unit_type+"_"+unit.tier;return [key,Math.max(0,Math.min(Number(unit.quantity),Math.floor(Number(selected[key])||0)))];}));if(!troops.length){root.append(make("div","muted","Você não possui tropas disponíveis. Treine tropas no seu reino antes do evento."));return;}for(const unit of troops){const key=unit.unit_type+"_"+unit.tier;const row=make("div","troop");const label=make("label","",(unitNames[unit.unit_type]||unit.unit_type)+" · T"+unit.tier);label.append(make("small","","Disponíveis: "+fmt(unit.quantity)));const input=make("input");input.type="number";input.min="0";input.max=String(unit.quantity);input.step="1";input.inputMode="numeric";input.setAttribute("aria-label","Quantidade de "+(unitNames[unit.unit_type]||unit.unit_type)+" nível "+unit.tier);input.value=String(Math.min(Number(selected[key]||0),Number(unit.quantity)));input.addEventListener("input",()=>{selected[key]=Math.max(0,Math.min(Number(unit.quantity),Math.floor(Number(input.value)||0)));input.value=String(selected[key]);updateAttackButton();});row.append(label,input);root.append(row);}}
function renderLeaderboard(){const root=$("leaderboard");root.replaceChildren();const rows=eventState?.leaderboard||[];if(!rows.length){root.append(make("div","muted","Ainda não há pontuação. Seja o primeiro a enfrentar o Anjo da Morte."));return;}const table=make("table","leaderboard"),head=make("thead"),hr=make("tr");for(const label of ["Pos.","Jogador / Reino","Pontuação"]){hr.append(make("th","",label));}head.append(hr);table.append(head);const body=make("tbody");rows.forEach((player,index)=>{const tr=make("tr"),position=make("td","",index+1+"º"),name=make("td","",player.display_name+" · "+player.kingdom_name),score=make("td","",fmt(player.score));tr.append(position,name,score);body.append(tr);});table.append(body);root.append(table);}
function updateAttackButton(){const event=eventState?.event;const retry=Boolean(pendingRequestId&&pendingAttackUnits);const legacy=Boolean(pendingRequestId&&!pendingMatches());const units=retry?pendingAttackUnits:selected;const selectedCount=Object.values(units).reduce((sum,value)=>sum+Number(value||0),0);$("attack").textContent=legacy?"⚠️ CONFIRA TENTATIVA ANTERIOR":retry?"↻ REENVIAR ATAQUE PENDENTE":"⚔️ ATACAR O ANJO DA MORTE";const hp=eventHp(event?.boss_hp_remaining);const overLimit=selectedCount>MAX_EVENT_TROOPS;
$("attackCapacity").textContent=fmt(selectedCount)+" / "+fmt(MAX_EVENT_TROOPS)+" tropas"+(overLimit?" · Reduza a formação para atacar.":"");
$("attack").disabled=busy||legacy||!currentOwner||!sessionMatches()||!event||event.status!=="active"||hp===null||hp===0||!Number.isSafeInteger(selectedCount)||selectedCount<1||overLimit;$("discardPendingAttack").hidden=!pendingRequestId;$("discardPendingAttack").disabled=busy;}
const DAILY_OBJECTIVE_LABELS=Object.freeze({
 training_completed:"Concluir treinamentos de tropas",
 monster_defeated:"Derrotar monstros",
 expedition_completed:"Concluir expedições de coleta",
 research_completed:"Concluir pesquisas na Academia",
 hero_or_equipment_progress:"Evoluir heróis ou equipamentos",
 alliance_contribution:"Fazer uma doação individual de pelo menos 100 recursos à aliança",
 pve_boss_defeated:"Contribua para derrotar o Anjo da Morte da edição atual"
});
let dailyCalendarRenderKey=null, dailyCalendarStale=false;
function renderDailyCalendar(){
 const calendar=eventState?.dailyCalendar;
 let root=$("dailyEventCalendar");
 if(!calendar||!calendar.current||!Array.isArray(calendar.upcoming)){
  if(root){root.hidden=true;root.replaceChildren();}
  dailyCalendarRenderKey=null;
  return;
 }
 const entries=[calendar.current,...calendar.upcoming].slice(0,7).filter(event=>
  typeof event?.name==="string"&&Number.isFinite(Date.parse(event.startsAt))&&
  Number.isFinite(Date.parse(event.endsAt))&&Date.parse(event.endsAt)>Date.parse(event.startsAt)&&
  [3,5].includes(event.attackBonusPercent));
 const progress=typeof calendar.current.instanceKey==="string"&&calendar.progress?.instanceKey===calendar.current.instanceKey?calendar.progress:null;
 const key=JSON.stringify([entries.map(event=>[event.name,event.objective,event.startsAt,event.endsAt,event.attackBonusPercent]),progress?.status,dailyCalendarStale]);
 if(root&&!root.hidden&&dailyCalendarRenderKey===key)return;
 if(!root){
  root=make("section","panel");
  root.id="dailyEventCalendar";
  root.setAttribute("aria-labelledby","dailyCalendarTitle");
  $("world-events").before(root);
 }
 root.hidden=false;
 const title=make("h2","","Calendário de atividades diárias");
 title.id="dailyCalendarTitle";
 root.replaceChildren(title,make("p","muted","Rotação automática do servidor · virada às 00h UTC (21h em Brasília, UTC−3). Prévia: bônus e recompensas ainda não estão ativos."));
 if(dailyCalendarStale){
  const warning=make("p","muted","Calendário desatualizado: aguardando confirmação do servidor. Não considere o evento ou progresso anterior como atual.");
  warning.setAttribute("role","status");
  root.append(warning);
 }
 for(const [index,event] of entries.entries()){
  const card=make("div","stat");
  const objective=Object.hasOwn(DAILY_OBJECTIVE_LABELS,event.objective)?DAILY_OBJECTIVE_LABELS[event.objective]:"Objetivo em preparação";
  card.append(make("span","",index===0&&event===calendar.current?(dailyCalendarStale?"Último evento confirmado":"Evento atual"):(dailyCalendarStale?"Previsão · ":"Próximo · ")+dateLabel(event.startsAt)),
   make("b","",event.name),make("span","","Objetivo: "+objective),
   make("span","","Bônus de ataque PvE previsto: +"+event.attackBonusPercent+"% · até "+dateLabel(event.endsAt)));
  if(event===calendar.current&&progress&&!dailyCalendarStale){
   const label=progress.status==="completed"?"Objetivo concluído no servidor."
    :progress.status==="pending"?"Objetivo em andamento."
    :progress.status==="unavailable"?"Progresso temporariamente indisponível.":null;
   if(label)card.append(make("span","",label));
  }
  root.append(card);
 }
 dailyCalendarRenderKey=key;
}
function render(){renderDailyCalendar();renderWorldEventCards({eventState,valhallaConfig,androidArt});const event=eventState?.event;if(!event){$("eventStatus").textContent="Evento aguardando calendário";$("bossHpText").textContent="O calendário mundial será sincronizado em instantes.";updateAttackButton();return;}const hp=eventHp(event.boss_hp_remaining),max=eventHp(event.boss_hp_total);
const status=event.status==="scheduled"?"AGENDADO":event.status==="completed"?"ENCERRADO":event.status!=="active"||hp===null?"AGUARDANDO SINCRONIZAÇÃO":hp===0?"CHEFE DERROTADO":"EM ANDAMENTO";
$("eventStatus").textContent=status;$("schedule").textContent=dateLabel(event.starts_at)+" até "+dateLabel(event.ends_at)+" · Horário de Brasília";
const percent=hp!==null&&max>0&&hp<=max?hp/max*100:null;
$("bossHpBar").style.width=(percent??0)+"%";
$("bossHpText").textContent=percent===null?"Vida do chefe indisponível. Atualize para conferir.":fmt(hp)+" / "+fmt(max)+" pontos de vida · "+percent.toFixed(4).replace(".",",")+"% restantes";const p=eventState.participant||{};$("myScore").textContent=fmt(p.score);$("myRank").textContent=p.rank?fmt(p.rank)+"º":"—";$("myAttacks").textContent=fmt(p.attacks);$("myLosses").textContent=fmt(p.troops_lost);const essence=(state?.inventoryItems||[]).find(item=>item.item_key==="death_essence");$("myEssence").textContent=fmt(essence?.quantity);renderLeaderboard();renderCountdown();renderTroops();updateAttackButton();if(hp===0&&event.status==="active")message("O chefe foi derrotado. A classificação permanece aberta até o encerramento do fim de semana.");}
async function refresh(force=false){if(busy&&!force)return;if(!sessionMatches()){currentOwner=null;updateAttackButton();message("Sessão alterada. Reabra os eventos com sua conta atual.",true);return false;}const generation=++refreshGeneration;try{const [game,event,seasonConfig]=await Promise.all([request("/game/state"),request("/game/event"),withEventDeadline(signal=>loadValhallaEventConfig({signal})).catch(()=>valhallaConfig)]);if(generation!==refreshGeneration)return;state=game.state||game;if(!sessionMatches()){currentOwner=null;updateAttackButton();return false;}currentOwner=ownerOf(state);eventState=event;valhallaConfig=seasonConfig;dailyCalendarStale=false;
 const currentEventId=Number(eventState?.event?.id);
 if(pendingMatches()&&Number.isSafeInteger(currentEventId)&&currentEventId>0&&currentEventId!==pendingEventId){
  // A completed weekend's idempotency key must never be reused in a new event.
  pendingRequestId=null;pendingAttackUnits=null;pendingEventId=null;clearPendingOwner();
  try{sessionStorage.removeItem("coi_angel_death_request");sessionStorage.removeItem("coi_angel_death_units");sessionStorage.removeItem("coi_angel_death_event_id");}catch{}
  message("Tentativa pendente de outro ciclo descartada. Consulte o resultado anterior antes de enviar novas tropas.");
 }
 render();if(pendingRequestId&&!pendingMatches())message("Existe uma tentativa anterior sem vínculo confirmado com esta conta. Não será reenviada. Confira o resultado na conta original ou descarte apenas o registro local.",true);return true;}catch(error){if(generation===refreshGeneration){currentOwner=null;updateAttackButton();dailyCalendarStale=true;renderDailyCalendar();message(error.message,true);}return false;}}
async function attack(){
 if(busy||!currentOwner||!sessionMatches()||(pendingRequestId&&!pendingMatches())||$("attack").disabled)return;
 const pendingReplay=Boolean(pendingRequestId&&pendingAttackUnits);
 const units=pendingReplay?pendingAttackUnits:Object.fromEntries(Object.entries(selected).filter(([,quantity])=>Number(quantity)>0));
 if(!Object.keys(units).length)return;
 const total=Object.values(units).reduce((sum,value)=>sum+Number(value),0);
 if(!Number.isSafeInteger(total)||total<1||total>MAX_EVENT_TROOPS)return;
 const explanation=pendingReplay
  ?"Há uma tentativa anterior de "+fmt(total)+" tropas sem confirmação. Reenviar a MESMA composição? Se o ataque já foi registrado, ele não será duplicado. Caso contrário, poderá ser executado agora e causar perdas permanentes."
  :"Você enviará "+fmt(total)+" tropas. As baixas deste evento são permanentes. Deseja confirmar o ataque?";
 if(!confirm(explanation)||!sessionMatches())return;
 busy=true;++refreshGeneration;updateAttackButton();
 if(!pendingRequestId)pendingRequestId=crypto.randomUUID();
 if(!pendingAttackUnits)pendingAttackUnits={...units};
 if(!pendingEventId)pendingEventId=Number(eventState?.event?.id)||null;
 pendingOwner={playerId:currentOwner,requestId:pendingRequestId};
 try{
  sessionStorage.setItem("coi_angel_death_request",pendingRequestId);
  sessionStorage.setItem("coi_angel_death_units",JSON.stringify(pendingAttackUnits));
  if(!pendingEventId)throw new Error("Ciclo indisponível");
  sessionStorage.setItem("coi_angel_death_event_id",String(pendingEventId));
  sessionStorage.setItem("coi_angel_death_owner",JSON.stringify(pendingOwner));
 }catch{busy=false;updateAttackButton();message("Não foi possível salvar a tentativa com segurança. Nenhuma tropa foi enviada.",true);return;}
 message(pendingReplay?"Reenviando a solicitação original; a primeira execução poderá ocorrer agora…":"O exército está avançando contra o Anjo da Morte…");
 try{
  if(!sessionMatches())throw new Error("Sessão alterada. Nenhuma tropa foi enviada.");
  const result=await request("/game/event/attack",{method:"POST",headers:{"Content-Type":"application/json"},
   body:JSON.stringify({requestId:pendingRequestId,eventId:pendingEventId,units:pendingAttackUnits})});
  try{sessionStorage.removeItem("coi_angel_death_request");sessionStorage.removeItem("coi_angel_death_units");sessionStorage.removeItem("coi_angel_death_event_id");}catch{}
  pendingRequestId=null;pendingAttackUnits=null;pendingEventId=null;clearPendingOwner();selected={};
  const losses=Object.entries(result.losses||{}).filter(([,value])=>Number(value)>0)
   .map(([key,value])=>key.replace("_"," T")+" × "+fmt(value)).join(", ");
  const resultMessage="Dano: "+fmt(result.damage)+" · Tropas perdidas: "+fmt(result.troopsLost)+(losses?" ("+losses+")":"");
  message(resultMessage);
  const refreshed=await refresh(true);
  if(!refreshed)message(resultMessage+" · O ataque foi confirmado, mas o placar não pôde ser atualizado. Use Atualizar.",true);
 }catch(error){message(error.message,true);}
 finally{busy=false;updateAttackButton();}
}
$("attack").addEventListener("click",attack);
$("discardPendingAttack").addEventListener("click",()=>{
 if(!pendingRequestId||busy)return;
 if(!confirm("Descartar a tentativa de reenvio salva neste dispositivo? Um ataque anterior pode ter sido processado. Confira primeiro pontuação e tropas. Descartar NÃO desfaz baixas já aplicadas."))return;
 pendingRequestId=null;pendingAttackUnits=null;pendingEventId=null;clearPendingOwner();
 try{sessionStorage.removeItem("coi_angel_death_request");sessionStorage.removeItem("coi_angel_death_units");sessionStorage.removeItem("coi_angel_death_event_id");}catch{}
 updateAttackButton();
 message("Tentativa de reenvio descartada neste dispositivo. Confira os resultados antes de iniciar outro ataque.");
});
$("refresh").addEventListener("click",refresh);
let countdownTimer = null;
let eventRefreshTimer = null;
function stopEventTimers(){
 if(countdownTimer!==null){clearInterval(countdownTimer);countdownTimer=null;}
 if(eventRefreshTimer!==null){clearInterval(eventRefreshTimer);eventRefreshTimer=null;}
}
function startEventTimers(){
 if(document.hidden)return;
 if(countdownTimer===null)countdownTimer=window.setInterval(renderCountdown,1000);
 if(eventRefreshTimer===null)eventRefreshTimer=window.setInterval(refresh,20000);
}
if(!token){
 const status=$("eventStatus");
 status.replaceChildren(document.createTextNode(eventStorageReadable
  ?"Conecte sua conta para acessar os eventos. "
  :"O navegador bloqueou o armazenamento da sessão. Ative o armazenamento para recuperar seu reino. "));
 const account=make("a","","Acessar minha conta");account.href="/account.html";status.append(account);
 message("Sessão não disponível neste dispositivo. Nenhuma tropa será enviada.",true);
 $("attack").disabled=true;
}else{
 refresh();
 startEventTimers();
 document.addEventListener("visibilitychange",()=>{
  if(document.hidden)stopEventTimers();
  else{renderCountdown();refresh();startEventTimers();}
 });
 window.addEventListener("coi:app-resume",event=>{if(event.detail?.reason==="online")refresh();});
 window.addEventListener("pagehide",stopEventTimers);
 window.addEventListener("pageshow",event=>{if(event.persisted&&!document.hidden){renderCountdown();refresh();startEventTimers();}});
}
