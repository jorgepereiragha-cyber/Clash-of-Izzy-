import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("interface de alianças usa sessão persistida e estado real do Worker", async () => {
  const html = await readFile(new URL("../alliance.html", import.meta.url), "utf8");
  for (const snippet of [
    'localStorage.getItem("coi_game_token")',
    'request("/game/state")',
    "state.alliance",
    "state.pendingInvites",
    "alliance_create",
    "alliance_join",
    "alliance_accept_invite",
    "alliance_chat",
    "alliance_donate",
    "alliance_war_declare",
    "alliance_leave",
    "esc(m.message)"
  ]) assert.ok(html.includes(snippet), `interface de alianças deve conter: ${snippet}`);
});

test("reconexão de alianças mostra ação de retry e link de conta sem apagar o token", async () => {
  const html = await readFile(new URL("../alliance.html", import.meta.url), "utf8");
  assert.ok(html.includes('error.status=res.status'), "preserve HTTP status for session recovery");
  assert.ok(html.includes('retryAllianceConnection'), "retry button available after API errors");
  assert.ok(html.includes('const synchronized=await load(false);if(synchronized)status("Aliança sincronizada.");'), "do not show success after failed state refresh");
  assert.ok(html.includes('status("● Conectado ao reino");return true;'));
  assert.ok(html.includes('retry.addEventListener("click",()=>{retry.disabled=true;void load(false)})'));
  assert.ok(html.includes('if(e.status===401||e.status===403)'), "account link only for authentication errors");
  assert.ok(html.includes('link.href="/account.html"'));
  assert.ok(html.includes('loading.classList.remove("hidden")'));
  assert.ok(!html.includes('localStorage.removeItem("coi_game_token")'));
});

test("central do reino oferece acesso à gestão de alianças", async () => {
  const nav = await readFile(new URL("../navigation.js", import.meta.url), "utf8");
  assert.ok(nav.includes('href:"/alliance.html"'));
});

test("estado do reino entrega os saldos do depósito da aliança", async () => {
  const worker = await readFile(new URL("../worker.js", import.meta.url), "utf8");
  assert.ok(worker.includes("a.shared_food,a.shared_wood,a.shared_stone,a.shared_iron,a.shared_gold"));
});

test("entrada por sigla respeita o limite de membros da aliança", async () => {
  const worker = await readFile(new URL("../worker.js", import.meta.url), "utf8");
  assert.ok(worker.includes("INSERT INTO alliance_members(alliance_id,kingdom_id,role) SELECT ?,?,'member' WHERE (SELECT COUNT(*) FROM alliance_members WHERE alliance_id=?) < ?"));
  assert.ok(worker.includes("A aliança atingiu o limite de membros."));
});

test("chat da arena usa feed autenticado compacto em vez de consultar o estado inteiro do reino", async () => {
  const arena = await readFile(new URL("../arena.html", import.meta.url), "utf8");
  const worker = await readFile(new URL("../worker.js", import.meta.url), "utf8");
  const refreshStart = arena.indexOf("async function refreshAllianceChat");
  const refreshEnd = arena.indexOf("document.getElementById('openChat')", refreshStart);
  const refresh = arena.slice(refreshStart, refreshEnd);

  assert.ok(arena.includes("function chatToken(){try{return readArenaGameToken()}catch{return ''}}"),
    "arena chat must use the guarded token reader instead of direct storage access");
  assert.ok(refresh.includes("chatApi('/game/alliance/chat')"));
  assert.ok(refresh.includes("chat:data.chat||[]"));
  assert.ok(!refresh.includes("chatApi('/game/state')"));
  assert.ok(arena.includes("setInterval(refreshAllianceChat,15000)"));
  assert.ok(worker.includes('url.pathname==="/api/game/alliance/chat"'));
  assert.ok(worker.includes("LEFT JOIN alliance_chat c ON c.alliance_id=a.id"));
  assert.ok(worker.includes('rateLimitDecision(env,"alliance-chat-read-player",playerId,60,60)'));
});

test("arena chat opts in to external translation and clears inaccessible history", async () => {
  const arena = await readFile(new URL("../arena.html", import.meta.url), "utf8");
  const toggle = arena.match(/<input id="chatAutoTranslate"[^>]*>/)?.[0];
  assert.ok(toggle);
  assert.doesNotMatch(toggle,/\bchecked\b/);
  assert.match(toggle,/serviço externo Google Tradutor/);
  assert.ok(arena.includes("if(chatAllianceId!==alliance.id){clearAllianceChat();chatAllianceId=alliance.id}"));
  assert.ok(arena.includes("if(token!==chatToken()||!chatPanel.classList.contains('open')){clearAllianceChat();return}"));
  assert.ok(arena.includes("catch(error){clearAllianceChat(error.message)}"));
  assert.ok(arena.includes("clearAllianceChat();chatAuto.checked=false"));
  assert.ok(arena.includes("if(chatAuto.checked&&translated.isConnected)"));
  assert.ok(arena.includes("if(translatedCache.size>=100)translatedCache.clear()"));
});

test("chat da aliança preserva rascunhos e usa feed visível sem duplicar renderização",async()=>{
 const {default:vm}=await import("node:vm");
 const html=await readFile(new URL("../alliance.html",import.meta.url),"utf8");
 const nodes=new Map(),requests=[];
 function el(){
  const handlers=new Map();
  return {handlers,classList:{toggle(){},add(){},remove(){}},value:"",textContent:"",disabled:false,sets:0,
   get innerHTML(){return this.markup||""},set innerHTML(x){this.markup=x;this.sets++},
   addEventListener(k,f){handlers.set(k,f)},replaceChildren(){},append(){}}
 }
 function get(id){if(!nodes.has(id))nodes.set(id,el());return nodes.get(id)}
 const document={getElementById:get,querySelectorAll:()=>[],hidden:false,createTextNode:x=>x,createElement:el};
 const state={alliance:{id:1,name:"Aliados",tag:"QA",chat:[]},player:{name:"QA"},pendingInvites:[]};
 let actionCode=429,stateCode=200,feedCode=200,ticks=0,holdAction=null,hangPath=null;
 const deadlines=new Map(); let timerId=0;
 function expireRequest(){assert.equal(deadlines.size,1);const callback=[...deadlines.values()][0];callback();}
 const response=(code,data)=>({ok:code<400,status:code,json:async()=>data});
 const ctx=vm.createContext({URLSearchParams,AbortController,
  setTimeout(fn,ms){if(ms!==12000)return setTimeout(fn,ms);const id=++timerId;deadlines.set(id,fn);return id;},
  clearTimeout(id){if(typeof id==="number")deadlines.delete(id);else clearTimeout(id);},
  setInterval(fn,ms){assert.equal(typeof fn,"function");assert.ok(ms>=15000&&ms<17500);ticks++},
  document,window:{addEventListener(){}},navigator:{onLine:true},location:{search:""},
  localStorage:{getItem:()=>"demo-token"},sessionStorage:{getItem:()=>null},
  fetch:async(path,opts)=>{
   requests.push([path,opts]);
   if(path===hangPath){assert.ok(opts.signal);await new Promise((_,reject)=>opts.signal.addEventListener("abort",()=>reject(new Error("aborted")),{once:true}));}
   if(path==="/api/game/state")return response(stateCode,{state,error:"Sincronização indisponível"});
   if(path==="/api/game/action"){
    if(holdAction)await holdAction;
    if(actionCode===0)throw new Error("Conexão interrompida");
    return response(actionCode,{error:"Limite temporário"});
   }
   assert.equal(path,"/api/game/alliance/chat");
   return response(feedCode,{alliance:{id:1},chat:[{id:7,kingdom_name:"QA",message:"<aliado>",created_at:"hoje"}]});
  }});
 vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1]+"\nthis.refreshChat=refreshAllianceChat;",ctx);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(ticks,1);
 const input=get("message"),send=get("chatForm").handlers.get("submit");
 input.value="  Olá, aliados!  ";
 await send({preventDefault(){}});
 assert.equal(input.value,"  Olá, aliados!  ");
 assert.equal(get("chatSend").disabled,false);
 assert.match(get("status").textContent,/Limite temporário/);
 for(const uncertain of [0,503]){
  actionCode=uncertain;
  const sends=()=>requests.filter(([path])=>path==="/api/game/action").length;
  const before=sends();
  await send({preventDefault(){}});
  assert.equal(input.value,"  Olá, aliados!  ");
  assert.match(get("status").textContent,/Confira o histórico/);
  assert.equal(sends(),before+1,"uncertain delivery must not be automatically retried");
 }
 actionCode=200;stateCode=503;
 await send({preventDefault(){}});
 assert.equal(input.value,"","accepted POST clears the draft even if a subsequent refresh fails");
 await ctx.refreshChat();
 assert.match(get("chat").innerHTML,/&lt;aliado&gt;/);
 assert.equal(requests.at(-1)[1].headers.Authorization,"Bearer demo-token");
 const previous=get("chat").sets,reads=requests.length;
 await ctx.refreshChat();
 assert.equal(get("chat").sets,previous);
 document.hidden=true;
 await ctx.refreshChat();
 assert.equal(requests.length,reads+1);
 document.hidden=false;feedCode=403;
 await ctx.refreshChat();
 assert.doesNotMatch(get("chat").innerHTML,/&lt;aliado&gt;/);
 let complete;
 holdAction=new Promise(resolve=>{complete=resolve});
 actionCode=200;stateCode=200;
 input.value="Mensagem original";
 const sent=requests.filter(([path])=>path==="/api/game/action").length;
 const pending=send({preventDefault(){}});
 assert.equal(get("chatSend").disabled,true);
 input.value="Rascunho novo";
 await send({preventDefault(){}});
 complete();
 await pending;
 assert.equal(input.value,"Rascunho novo");
 assert.equal(requests.filter(([path])=>path==="/api/game/action").length,sent+1);
 holdAction=null;
 hangPath="/api/game/action";
 input.value="Envio sem resposta";
 const beforeTimeout=requests.filter(([path])=>path==="/api/game/action").length;
 const timedOut=send({preventDefault(){}});
 assert.equal(get("chatSend").disabled,true);
 expireRequest();
 await timedOut;
 assert.equal(input.value,"Envio sem resposta");
 assert.equal(get("chatSend").disabled,false);
 assert.match(get("status").textContent,/Confira o histórico/);
 assert.equal(requests.filter(([path])=>path==="/api/game/action").length,beforeTimeout+1);
 assert.equal(deadlines.size,0);
 hangPath="/api/game/state";
 const accepted=send({preventDefault(){}});
 await new Promise(resolve=>setImmediate(resolve));
 expireRequest();
 await accepted;
 assert.equal(input.value,"","confirmed send survives a timed-out state refresh");
 assert.equal(get("chatSend").disabled,false);
 assert.equal(deadlines.size,0);
 hangPath=null;
});
