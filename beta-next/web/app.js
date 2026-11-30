const $=id=>document.getElementById(id);
let data=null,busy=false,recoveryPending=false;
const names={food:"Comida",wood:"Madeira",stone:"Pedra",iron:"Ferro",gold:"Ouro",farm:"Fazenda",sawmill:"Serraria",quarry:"Pedreira",mine:"Mina",mint:"Casa da moeda",barracks:"Quartel"};
async function api(path,payload){const r=await fetch("/api/"+path,payload===undefined?{cache:"no-store"}:{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});const j=await r.json();if(!r.ok){const e=Error(j.error||"Falha no servidor");e.status=r.status;throw e;}return j;}
function status(t){$("status").textContent=t;}
function showAccess(){$("game").hidden=true;$("access").hidden=false;}
function fill(id,items,selected){const el=$(id),old=selected??el.value;el.replaceChildren(...items.map(([v,t])=>{const o=document.createElement("option");o.value=v;o.textContent=t;return o;}));if(items.some(([v])=>v===old))el.value=old;}
function tags(id,items){$(id).replaceChildren(...items.map(t=>{const e=document.createElement("span");e.textContent=t;return e;}));}
function render(){
 const s=data.state;$("access").hidden=true;$("game").hidden=false;
 $("kingdom").textContent=data.name+" · Castelo "+s.castle;
 $("castleProgress").textContent=s.castleQueue?"Evoluindo para nível "+s.castleQueue.level+" — "+Math.max(0,Math.ceil((s.castleQueue.ends-Date.now())/1000))+" s":"Armazém por recurso: "+(1000000+(s.castle-1)*200000).toLocaleString("pt-BR");$("castle").disabled=!!s.castleQueue||s.castle>=30;
 tags("resources",Object.entries(s.resources).map(([k,v])=>names[k]+": "+v.toLocaleString("pt-BR")));
 tags("army",Object.entries(s.troops).map(([k,v])=>data.troops[k]+": "+v));
 $("buildings").replaceChildren(...Object.entries(s.buildings).map(([k,v])=>{const b=document.createElement("button");b.textContent=names[k]+" "+v+" +";b.onclick=()=>act({type:"build",key:k});return b;}));
 fill("unit",Object.entries(data.troops));fill("marchunit",Object.entries(data.troops));
 fill("heroes",data.heroes.map(h=>[h.key,h.name+" · "+h.rarity]),s.hero);
 fill("dragons",data.dragons.map(d=>[d.key,d.name+" · "+d.rarity]),s.dragon);
 fill("nodes",data.nodes.map(n=>[n.id,n.name+" · "+names[n.res]]));
 $("march").textContent=s.march?((s.march.arrives&&Date.now()<s.march.arrives)?"Indo ao destino":(s.march.leaves&&Date.now()<s.march.leaves)?"Coletando":"Retornando")+" · Carga "+s.march.yield+" · retorno em "+Math.max(0,Math.ceil((s.march.ends-Date.now())/1000))+" s":"Nenhuma marcha ativa";
 const c=$("map").getContext("2d");c.clearRect(0,0,640,400);c.fillStyle="#304939";c.fillRect(0,0,640,400);
 const pts=[...data.players.map(p=>({x:p.mapX,z:p.mapZ,label:p.name,own:p.id===data.id,castle:true})),...data.nodes.map(n=>({...n,label:n.name}))];
 const minX=Math.min(-55,...pts.map(p=>p.x))-5,maxX=Math.max(55,...pts.map(p=>p.x))+5,minZ=Math.min(-55,...pts.map(p=>p.z))-5,maxZ=Math.max(55,...pts.map(p=>p.z))+5;
 c.font="12px system-ui";for(const p of pts){const x=20+(p.x-minX)/(maxX-minX)*600,y=20+(p.z-minZ)/(maxZ-minZ)*350;c.fillStyle=p.own?"#f5cd6d":p.castle?"#d3b69a":"#91c9a1";c.fillRect(x-4,y-4,8,8);if(p.own||!p.castle){c.fillStyle="#fff";c.fillText(p.label,x+6,y);}}
}
async function refresh(){try{data=await api("state");if(!recoveryPending)render();}catch(e){if(e.status===401)showAccess();else status(e.message);}}
async function run(fn){if(busy)return;busy=true;try{await fn();}catch(e){status(e.message);}finally{busy=false;}}
function act(a){return run(async()=>{try{await api("action",{...a,revision:data.state.revision});status("Ação concluída");}finally{await refresh();}});}
$("register").onsubmit=e=>{e.preventDefault();run(async()=>{const a=Object.fromEntries(new FormData(e.target));const r=await api("register",a);recoveryPending=true;$("access").hidden=true;$("recovery").hidden=false;$("code").value=r.recovery;e.target.reset();});};
$("saved").onclick=()=>{recoveryPending=false;$("code").value="";$("recovery").hidden=true;refresh();};
$("login").onsubmit=e=>{e.preventDefault();run(async()=>{await api("login",Object.fromEntries(new FormData(e.target)));e.target.reset();await refresh();});};
$("logout").onclick=()=>run(async()=>{await api("logout",{});data=null;showAccess();});
$("castle").onclick=()=>act({type:"castle"});
for(const type of ["train","hero","dragon","gather"])$(type).onsubmit=e=>{e.preventDefault();const a=Object.fromEntries(new FormData(e.target));if(type==="train"||type==="gather")a.count=Number(a.count);act({...a,type:type==="gather"?"expedition":type});};
$("refresh").onclick=()=>run(refresh);
setInterval(()=>{if(!document.hidden&&!busy&&!recoveryPending&&data)run(refresh);},10000);
refresh();

fetch("/api/health",{cache:"no-store"}).then(r=>r.json()).then(h=>{$("invite-label").hidden=!h.inviteRequired;$("invite-label").querySelector("input").required=!!h.inviteRequired;}).catch(()=>{});
