const $=id=>document.getElementById(id);
let data=null,busy=false,recoveryPending=false;
let zoom=1,focus=null,pins=[];
const names={food:"Comida",wood:"Madeira",stone:"Pedra",iron:"Ferro",gold:"Ouro",farm:"Fazenda",sawmill:"Serraria",quarry:"Pedreira",mine:"Mina",mint:"Casa da moeda",barracks:"Quartel",academy:"Academia",wall:"Muralha",dragon_nest:"Ninho de dragões",summon_altar:"Altar de heróis",warehouse:"Armazém",attack:"Ataque",defense:"Defesa",production:"Produção"};
async function api(path,payload){const r=await fetch("/api/"+path,payload===undefined?{cache:"no-store"}:{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});const j=await r.json();if(!r.ok){const e=Error(j.error||"Falha no servidor");e.status=r.status;throw e;}return j;}
function status(t){$("status").textContent=t;}
function showAccess(){$("game").hidden=true;$("access").hidden=false;}
function fill(id,items,selected){const el=$(id),old=selected??el.value;el.replaceChildren(...items.map(([v,t])=>{const o=document.createElement("option");o.value=v;o.textContent=t;return o;}));if(items.some(([v])=>v===old))el.value=old;}
function tags(id,items){$(id).replaceChildren(...items.map(t=>{const e=document.createElement("span");e.textContent=t;return e;}));}
function render(){
 const s=data.state;$("access").hidden=true;$("game").hidden=false;
 $("kingdom").textContent=data.name+" · Castelo "+s.castle;
 $("castleProgress").textContent=s.castleQueue?"Evoluindo para nível "+s.castleQueue.level+" — "+Math.max(0,Math.ceil((s.castleQueue.ends-Date.now())/1000))+" s":"Armazém por recurso: "+(data.warehouseCapacity??(1000000+(s.castle-1)*200000)).toLocaleString("pt-BR");$("castle").disabled=!!s.castleQueue||s.castle>=30;
 tags("resources",Object.entries(s.resources).map(([k,v])=>names[k]+": "+v.toLocaleString("pt-BR")));
 tags("army",Object.entries(s.troops).map(([k,v])=>data.troops[k]+": "+v));
 $("buildings").replaceChildren(...Object.entries(s.buildings).map(([k,v])=>{const b=document.createElement("button");b.textContent=names[k]+" "+v+" +";b.onclick=()=>act({type:"build",key:k});return b;}));
 fill("unit",Object.entries(data.troops));fill("marchunit",Object.entries(data.troops));
 fill("heroes",data.heroes.map(h=>[h.key,h.name+" · "+h.rarity]),s.hero);
 fill("dragons",data.dragons.map(d=>[d.key,d.name+" · "+d.rarity]),s.dragon);
 fill("nodes",data.nodes.map(n=>[n.id,n.name+" · "+names[n.res]]));
 $("march").textContent=s.march?((s.march.arrives&&Date.now()<s.march.arrives)?"Indo ao destino":(s.march.leaves&&Date.now()<s.march.leaves)?"Coletando":"Retornando")+" · Carga "+s.march.yield+" · retorno em "+Math.max(0,Math.ceil((s.march.ends-Date.now())/1000))+" s":"Nenhuma marcha ativa";
 renderAdvanced();drawMap(); updateDestination();
}
async function refresh(){try{data=await api("state");if(!recoveryPending)render();}catch(e){if(e.status===401){data=null;focus=null;showAccess();}else status(e.message);}}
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

const resourceColors={food:"#d6bd6f",wood:"#9cc283",stone:"#c5bcae",iron:"#9db9c9",gold:"#efc35d"};
function updateDestination(){if(!data)return;const n=data.nodes.find(n=>n.id===$("nodes").value);const s=data.state;const own=data.players.find(p=>p.id===data.id);const count=Number($("gather").elements.count.value)||0;if(!n||!own)return;const tier=n.tier||1,required=(tier-1)*5+1;const travel=Math.max(5,Math.min(60,Math.ceil(Math.hypot(own.mapX-n.x,own.mapZ-n.z)/4)));const amount=Math.max(0,Math.min(5000000,count*500*tier*s.castle,(data.warehouseCapacity??1000000)-s.resources[n.res]));$("destination").textContent=n.name+" · Castelo "+required+"+ · Carga estimada "+amount.toLocaleString("pt-BR")+" · Duração "+(travel*2+tier*10)+" s";}
function drawMap(){
 if(!data||$("game").hidden)return;
 const canvas=$("map"),c=canvas.getContext("2d");const W=canvas.width,H=canvas.height;
 const own=data.players.find(p=>p.id===data.id);
 if(!focus)focus=own?{x:own.mapX,z:own.mapZ}:{x:0,z:0};
 const scale=3.1*zoom,point=(x,z)=>[W/2+(x-focus.x)*scale,H/2+(z-focus.z)*scale];
 const bg=c.createLinearGradient(0,0,W,H);bg.addColorStop(0,"#243d32");bg.addColorStop(1,"#506047");c.fillStyle=bg;c.fillRect(0,0,W,H);
 c.strokeStyle="#869e7b28";c.lineWidth=1;for(let x=Math.floor((focus.x-W/scale/2)/5)*5;x<focus.x+W/scale/2;x+=5){let [px]=point(x,0);c.beginPath();c.moveTo(px,0);c.lineTo(px,H);c.stroke();}for(let z=Math.floor((focus.z-H/scale/2)/5)*5;z<focus.z+H/scale/2;z+=5){let [,py]=point(0,z);c.beginPath();c.moveTo(0,py);c.lineTo(W,py);c.stroke();}
 pins=[];c.font="12px system-ui";c.textBaseline="middle";
 for(const n of data.nodes){const [x,y]=point(n.x,n.z);if(x<0||x>W||y<0||y>H)continue;const selected=n.id===$("nodes").value;c.beginPath();c.arc(x,y,selected?10:6,0,Math.PI*2);c.fillStyle=resourceColors[n.res]||"#b9cead";c.fill();c.strokeStyle=selected?"#fff4c8":"#15251c";c.lineWidth=selected?3:1;c.stroke();pins.push({x,y,node:n.id});if(selected){c.fillStyle="#101a14";c.fillRect(Math.max(0,Math.min(W-150,x+12)),Math.max(0,y-13),150,24);c.fillStyle="#fff4d4";c.fillText(n.name.slice(0,24),Math.max(4,Math.min(W-146,x+16)),y);}}
 for(const m of data.monsters||[]){const [x,y]=point(m.x,m.z);if(x<0||x>W||y<0||y>H)continue;c.fillStyle="#d98272";c.beginPath();c.moveTo(x,y-9);c.lineTo(x+8,y);c.lineTo(x,y+9);c.lineTo(x-8,y);c.closePath();c.fill();pins.push({x,y,monster:m.id});}
 for(const p of data.players){const [x,y]=point(p.mapX,p.mapZ);if(x<0||x>W||y<0||y>H)continue;c.fillStyle=p.id===data.id?"#f5cd6d":"#c3ad92";c.beginPath();c.moveTo(x-7,y+5);c.lineTo(x-7,y-3);c.lineTo(x-4,y-3);c.lineTo(x-4,y-9);c.lineTo(x+4,y-9);c.lineTo(x+4,y-3);c.lineTo(x+7,y-3);c.lineTo(x+7,y+5);c.closePath();c.fill();if(p.id===data.id){c.fillStyle="#fff4d4";c.fillText("Seu castelo",x+11,y);}}
 const m=data.state.march,n=[...data.nodes,...(data.monsters||[])].find(n=>n.id===m?.node);
 if(m&&n&&own){const [x1,y1]=point(own.mapX,own.mapZ),[x2,y2]=point(n.x,n.z);c.setLineDash([5,5]);c.strokeStyle="#e9bf68";c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();c.setLineDash([]);const now=Date.now();let p=m.arrives?now<m.arrives?(now-m.started)/(m.arrives-m.started):now<m.leaves?1:1-(now-m.leaves)/(m.ends-m.leaves):.5;p=Math.max(0,Math.min(1,p));c.beginPath();c.arc(x1+(x2-x1)*p,y1+(y2-y1)*p,5,0,Math.PI*2);c.fillStyle="#fff4d4";c.fill();}
 $("mapzoom").textContent=Math.round(zoom*100)+"%";
}
$("zoomin").onclick=()=>{zoom=Math.min(4,zoom*1.25);drawMap();};
$("zoomout").onclick=()=>{zoom=Math.max(.5,zoom/1.25);drawMap();};
$("centerMap").onclick=()=>{focus=null;zoom=1;drawMap();};
$("nodes").onchange=()=>{const n=data?.nodes.find(n=>n.id===$("nodes").value);if(n)focus={x:n.x,z:n.z};drawMap();updateDestination();};
$("gather").elements.count.oninput=updateDestination;
let pointer=null;
$("map").addEventListener("pointerdown",e=>{if(!focus)return;pointer={x:e.clientX,y:e.clientY,fx:focus.x,fz:focus.z};e.currentTarget.setPointerCapture(e.pointerId);});
$("map").addEventListener("pointermove",e=>{if(!pointer)return;const rect=e.currentTarget.getBoundingClientRect();focus={x:pointer.fx-(e.clientX-pointer.x)*640/rect.width/(3.1*zoom),z:pointer.fz-(e.clientY-pointer.y)*400/rect.height/(3.1*zoom)};drawMap();});
$("map").addEventListener("pointerup",e=>{if(!pointer)return;const rect=e.currentTarget.getBoundingClientRect(),moved=Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y);pointer=null;if(moved>8)return;const x=(e.clientX-rect.left)*640/rect.width,y=(e.clientY-rect.top)*400/rect.height;const pin=pins.find(p=>Math.hypot(p.x-x,p.y-y)<14);if(pin){if(pin.monster){$("monster").value=pin.monster;}else{$("nodes").value=pin.node;updateDestination();}drawMap();}});
$("map").addEventListener("pointercancel",()=>{pointer=null;});
setInterval(()=>{if(!document.hidden&&data?.state?.march)drawMap();},250);

function button(label,action,disabled=false){const b=document.createElement("button");b.textContent=label;b.disabled=disabled;b.onclick=()=>act(action);return b;}
function renderAdvanced(){const s=data.state,b=data.bonuses;if(!b)return;
 $("bonuses").textContent="Exército: Ataque +"+b.attackPercent+"% · Defesa +"+b.defensePercent+"% · Produção +"+b.productionPercent+"%";
 const h=b.hero,d=b.dragon;
 if(d){const img=$("dragonPortrait");img.src="/art/dragon-"+d.key+".svg";img.alt="Ilustração 2D de "+d.name;}
 $("heroStats").textContent=h?h.name+" · Nível "+h.level+" · Ataque +"+h.attackPercent+"% · Defesa +"+h.defensePercent+"%":"";
 $("dragonStats").textContent=d?d.name+" · "+d.element+" · Nível "+d.level+" · Vínculo "+d.bond+" · Ataque +"+d.attackPercent+"% · Defesa +"+d.defensePercent+"%":"";
 $("heroLevel").disabled=!h||h.level>=h.levelCap;$("dragonLevel").disabled=!d||d.level>=d.levelCap;$("dragonBond").disabled=!d||d.bond>=d.levelCap;
 $("vipState").textContent="VIP "+data.vip.level+"/7 · "+s.diamonds.toLocaleString("pt-BR")+" diamantes · "+data.vip.note+(data.vip.next?" Próximo: "+data.vip.next.gemCost+" diamantes.":"");
 $("vipUpgrade").disabled=!data.vip.eligible||s.diamonds<(data.vip.next?.gemCost??Infinity);
 $("packs").replaceChildren(...data.packs.map(p=>button(p.name+" · "+p.amount.toLocaleString("pt-BR")+" de cada recurso + "+p.diamonds+" diamantes"+(p.claimed?" · Resgatado":""),{type:"pack",key:p.key},p.claimed||!p.unlocked)));
 $("research").replaceChildren(...data.research.map(k=>button(names[k]+" "+s.research[k]+" +",{type:"research",key:k},s.research[k]>=s.buildings.academy)));
 fill("monster",data.monsters.map(m=>[m.id,m.name+" · Nível "+m.tier+" · Castelo "+m.castle+"+"]));fill("huntunit",Object.entries(data.troops));
 const report=s.lastBattle;$("battleReport").textContent=report?(report.win?"Vitória":"Derrota")+" contra "+report.name+" · Ataque "+report.attack+" · Defesa "+report.defense+" · Perdas "+report.losses+" · Ouro "+report.reward:"Nenhuma batalha concluída.";
}
for(const type of ["heroLevel","dragonLevel","dragonBond"])$(type).onclick=()=>act({type});
$("vipUpgrade").onclick=()=>act({type:"vip"});
$("hunt").onsubmit=e=>{e.preventDefault();const a=Object.fromEntries(new FormData(e.target));act({...a,count:Number(a.count),type:"hunt"});};
