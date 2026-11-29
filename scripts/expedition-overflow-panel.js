const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const positive=n=>Number.isSafeInteger(n)&&n>0;
export function validOverflowClaim(value,kingdomId){
 return Boolean(value&&positive(kingdomId)&&typeof value.id==="string"&&value.id.startsWith(kingdomId+":")&&value.id.length<=80&&positive(value.amount)&&typeof value.requestId==="string"&&UUID.test(value.requestId));
}
export function overflowClaimKey(kingdomId){if(!positive(kingdomId))throw RangeError("Invalid kingdom");return "coi_overflow_pending_v1:"+kingdomId;}
export function readPendingOverflow(storage,kingdomId){
 const raw=storage.getItem(overflowClaimKey(kingdomId));
 if(raw===null)return null;
 const value=JSON.parse(raw);
 if(!validOverflowClaim(value,kingdomId))throw Error("Registro de resgate inválido.");
 return {id:value.id,amount:value.amount,requestId:value.requestId};
}
// Persist before sending. A lost response, reload or server overload must reuse
// the same operation ID, never silently create a second resource transfer.
export function prepareOverflowClaim(storage,kingdomId,id,amount,makeId=()=>crypto.randomUUID()){
 const existing=readPendingOverflow(storage,kingdomId);
 if(existing){
  if(existing.id!==id||existing.amount!==amount)throw Error("Conclua o resgate pendente antes de iniciar outro.");
  return existing;
 }
 const value={id,amount,requestId:makeId()};
 if(!validOverflowClaim(value,kingdomId))throw Error("Resgate inválido.");
 storage.setItem(overflowClaimKey(kingdomId),JSON.stringify(value));
 return value;
}
export function finishOverflowClaim(storage,kingdomId,value){
 const current=readPendingOverflow(storage,kingdomId);
 if(current&&current.id===value.id&&current.amount===value.amount&&current.requestId===value.requestId)storage.removeItem(overflowClaimKey(kingdomId));
}
export function createOverflowPanel({document,storage,request,session,onClaim=()=>{}}){
 const $=id=>document.getElementById(id), panel=$("expedition-overflow-panel");
 if(!panel)return {configure(){}};
 const labels={food:"Comida",wood:"Madeira",stone:"Pedra",iron:"Ferro"};
 const fmt=n=>Number(n).toLocaleString("pt-BR");
 let scope=null,loading=false,cursor=null,version=0,pending=null;
 const status=text=>{$("overflowStatus").textContent=text;};
 const same=s=>scope===s&&session()===s.token;
 const make=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
 function controls(){
  $("overflowRefresh").disabled=loading;
  $("overflowNext").hidden=!cursor;$("overflowNext").disabled=loading||Boolean(pending);
  $("overflowRetry").hidden=!pending;$("overflowRetry").disabled=loading;
  for(const button of $("overflowEntries").querySelectorAll("button"))button.disabled=loading||Boolean(pending);
 }
 function loadPending(){
  pending=null;
  try{pending=readPendingOverflow(storage(),scope.kingdomId);}
  catch{status("Armazenamento local indisponível ou inválido. Resgates bloqueados até a recuperação.");return false;}
  return true;
 }
 async function list(after=""){
  const s=scope;if(!s||!same(s)||loading)return;
  loading=true;const seq=++version;controls();
  try{
   const data=await request("/game/resource-expeditions/overflow-list"+(after?"?after="+encodeURIComponent(after):""),{cache:"no-store"});
   if(!same(s)||seq!==version)return;
   if(!Array.isArray(data.entries))throw Error("Resposta do depósito inválida.");
   const list=$("overflowEntries");list.replaceChildren();
   for(const entry of data.entries){
    if(!Object.hasOwn(labels,entry.resource)||typeof entry.id!=="string"||!entry.id.startsWith(s.kingdomId+":")||!positive(entry.remaining))continue;
    const card=make("article");card.className="march";
    card.append(make("strong",labels[entry.resource]+" · "+fmt(entry.remaining)));
    const label=make("label","Quantidade a resgatar ");
    const input=make("input");input.type="number";input.min="1";input.max=String(entry.remaining);input.step="1";input.inputMode="numeric";input.value="1";
    label.append(input);
    const button=make("button","Resgatar");button.type="button";
    button.addEventListener("click",()=>{const amount=Number(input.value);if(!positive(amount)||amount>entry.remaining){status("Informe uma quantidade válida.");return;}void claim(entry.id,amount);});
    card.append(label,button);list.append(card);
   }
   cursor=typeof data.nextCursor==="string"&&data.nextCursor.startsWith(s.kingdomId+":")?data.nextCursor:null;
   if(loadPending())status(pending?"Resgate pendente. Repita a mesma operação para confirmar.":list.childElementCount?"Selecione uma quantidade que caiba no armazém.":"Nenhum recurso protegido nesta página.");
  }catch(e){if(same(s))status(e.message||"Falha ao consultar depósito.");}
  finally{if(same(s)&&seq===version){loading=false;controls();}}
 }
 async function claim(id,amount){
  const s=scope;if(!s||!same(s)||loading)return;
  let value;
  try{value=prepareOverflowClaim(storage(),s.kingdomId,id,amount);pending=value;}
  catch(e){status(e.message||"Não foi possível registrar o resgate.");controls();return;}
  loading=true;controls();
  try{
   const data=await request("/game/resource-expeditions/overflow-claim",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(value)});
   if(!same(s))return;
   if(data.ok!==true||data.amount!==value.amount)throw Error("Resultado do resgate não confirmado.");
   finishOverflowClaim(storage(),s.kingdomId,value);pending=null;
   $("overflowEntries").replaceChildren();cursor=null;
   status("Resgate confirmado: "+fmt(value.amount)+". Consulte novamente para atualizar o depósito.");
   onClaim();
  }catch(e){
   if(!same(s))return;
   // CLAIM_BLOCKED means the server proved this exact request was not committed.
   // Other failures, including network errors and 429/503, retain the ID.
   if(e.code==="CLAIM_BLOCKED"){
    try{finishOverflowClaim(storage(),s.kingdomId,value);pending=null;status("Resgate não efetuado. Confira o espaço no armazém ou escolha uma quantidade menor.");}
    catch{status("Não foi possível limpar o registro pendente. Repita a operação.");}
   }else status("Resgate não confirmado. Repita a mesma operação; nenhum novo pedido será criado.");
  }finally{if(same(s)){loading=false;controls();}}
 }
 $("overflowRefresh").addEventListener("click",()=>void list());
 $("overflowNext").addEventListener("click",()=>{if(cursor)void list(cursor);});
 $("overflowRetry").addEventListener("click",()=>{if(pending)void claim(pending.id,pending.amount);});
 return {configure({enabled,kingdomId,token}){
  if(enabled!==true||!positive(kingdomId)||!token||session()!==token){
   scope=null;loading=false;pending=null;cursor=null;version++;panel.hidden=true;$("overflowEntries").replaceChildren();return;
  }
  panel.hidden=false;
  if(scope&&scope.kingdomId===kingdomId&&scope.token===token)return;
  scope={kingdomId,token};loading=false;cursor=null;version++;$("overflowEntries").replaceChildren();
  if(loadPending())status(pending?"Resgate pendente. Repita para confirmar.":"Consulte o depósito para ver as cargas.");
  controls();
 }};
}
