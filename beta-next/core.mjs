import {HERO_TEMPLATES} from "../hero-catalog.js";
import {DRAGON_CATALOG} from "../dragon-catalog.js";
import {getSharedWorldCoordinates} from "../shared-world-coordinates.js";
import {EXTRA,RESEARCH,PACKS,MONSTERS,UNIT_STATS,normalize,day,packViews,dragonInfo,heroInfo,vipInfo,bonuses,battle} from "./progression.mjs";
export {RESEARCH,MONSTERS,UNIT_STATS,packViews,dragonInfo,heroInfo,vipInfo,bonuses};
export const HEROES=Object.entries(HERO_TEMPLATES).map(([key,h])=>({key,name:h.name,rarity:h.rarity,portrait:h.portrait}));
export const DRAGONS=DRAGON_CATALOG.map(d=>({key:d.key,name:d.name,rarity:d.rarity,element:d.element}));
export const TROOPS=Object.freeze({militia:"Milícia",swordsman:"Espadachim",spearman:"Lanceiro",archer:"Arqueiro",crossbowman:"Besteiro",cavalry:"Cavalaria",knight:"Cavaleiro",mage:"Mago",catapult:"Catapulta",ram:"Aríete",trebuchet:"Trabuquete"});
export const RES=["food","wood","stone","iron","gold"];
export const BUILDINGS=["farm","sawmill","quarry","mine","mint","barracks",...EXTRA];
export const NODES=[{id:"forest",name:"Floresta de Eldoria",x:-13,z:2,res:"wood"},{id:"plains",name:"Campos de Arven",x:2,z:-13,res:"food"},{id:"mountain",name:"Montanha de Ferro",x:13,z:2,res:"iron"},{id:"quarry",name:"Pedreira Imperial",x:2,z:13,res:"stone"},{id:"gold",name:"Vale Dourado",x:22,z:13,res:"gold"}];
for(let tier=2;tier<=5;tier++)for(let i=0;i<5;i++){const n=NODES[i];NODES.push({id:n.id+"-"+tier,name:n.name+" · Nível "+tier,x:n.x+(tier-1)*9,z:n.z-(tier-1)*7,res:n.res,tier});}
export const coords=getSharedWorldCoordinates;
export const capacity=s=>1000000+Math.max(0,s.castle-1)*200000+Math.max(0,(s.buildings.warehouse||1)-1)*100000;
export function expeditionQuote(s,node,count,position){const tier=node.tier||1;const distance=Math.hypot(position.mapX-node.x,position.mapZ-node.z);const travel=Math.max(5,Math.min(60,Math.ceil(distance/4)))*1000;const gather=10000*tier;const amount=Math.min(5000000,count*500*tier*s.castle);return {travel,gather,amount};}
export function initial(now){return normalize({revision:0,updated:now,castle:1,resources:Object.fromEntries(RES.map(k=>[k,1000])),buildings:Object.fromEntries(BUILDINGS.map(k=>[k,1])),troops:Object.fromEntries(Object.keys(TROOPS).map(k=>[k,k==="militia"?20:0])),hero:HEROES[0].key,dragon:DRAGONS[0].key,march:null});}
export function accrue(s,now){
 normalize(s);
 const minutes=Math.max(0,Math.min(1440,Math.floor((now-s.updated)/60000)));
 if(minutes){for(let i=0;i<RES.length;i++){let k=RES[i];s.resources[k]+=Math.max(0,Math.min(Math.floor(minutes*5*s.buildings[BUILDINGS[i]]*(1+(s.research.production*2+s.vip*10)/100)),capacity(s)-(s.march?.res===k?s.march.yield:0)-s.resources[k]));}s.updated+=minutes*60000;if(now-s.updated>=86400000)s.updated=now;}
 if(s.castleQueue&&now>=s.castleQueue.ends){s.castle=s.castleQueue.level;s.castleQueue=null;}
 if(s.march&&now>=s.march.ends){const m=s.march;for(const [k,v] of Object.entries(m.troops))s.troops[k]+=v-(m.battle?.unit===k?m.battle.losses:0);s.resources[m.res]+=m.yield;if(m.battle)s.lastBattle={...m.battle,finished:m.ends};s.march=null;}
 return s;
}
function need(v,msg){if(!v)throw Error(msg);}
function pay(s,c){need(Object.entries(c).every(([k,v])=>s.resources[k]>=v),"Recursos insuficientes");for(const [k,v] of Object.entries(c))s.resources[k]-=v;}
export function apply(state,a,now,position={mapX:0,mapZ:0}){
 const s=accrue(structuredClone(state),now);
 need(Number.isSafeInteger(a.revision)&&a.revision===s.revision,"Versão desatualizada; atualize o reino");
 if(a.type==="castle"){need(s.castle<30&&!s.castleQueue,"Castelo ocupado ou nível máximo");const l=s.castle;pay(s,{wood:100*l*l,stone:100*l*l,...(l>=5?{iron:25*l*l}: {})});if(l===1)s.castle++;else s.castleQueue={level:l+1,ends:now+Math.min(3600000,l*15000)};}
 else if(a.type==="build"){need(BUILDINGS.includes(a.key),"Construção inválida");const l=s.buildings[a.key];need(l<s.castle,"Melhore o castelo primeiro");pay(s,{wood:60*l,stone:50*l});s.buildings[a.key]++;}
 else if(a.type==="train"){need(Object.hasOwn(TROOPS,a.key),"Tropa inválida");const n=a.count;need(Number.isSafeInteger(n)&&n>=1&&n<=100,"Quantidade inválida");need(Object.values(s.troops).reduce((a,b)=>a+b,0)+Object.values(s.march?.troops||{}).reduce((a,b)=>a+b,0)+n<=1000*s.buildings.barracks,"Limite do quartel");pay(s,{food:10*n,wood:5*n});s.troops[a.key]+=n;}
 else if(a.type==="hero"){need(HEROES.some(h=>h.key===a.key),"Herói inválido");s.hero=a.key;}
 else if(a.type==="dragon"){need(DRAGONS.some(d=>d.key===a.key),"Dragão inválido");s.dragon=a.key;}
 else if(a.type==="pack"){const p=PACKS.find(p=>p.key===a.key);need(p&&s.castle>=p.castle,"Pacote bloqueado");need(p.daily?s.claimedPacks[p.key]!==day(now):s.claimedPacks[p.key]!==true,"Pacote já resgatado");need(RES.every(k=>s.resources[k]+p.amount+(s.march?.res===k?s.march.yield:0)<=capacity(s)),"Libere espaço no armazém");for(const k of RES)s.resources[k]+=p.amount;s.diamonds+=p.diamonds;s.claimedPacks[p.key]=p.daily?day(now):true;}
 else if(a.type==="vip"){const v=vipInfo(s);need(v.eligible&&v.next&&s.diamonds>=v.next.gemCost,"VIP exige castelo 30 e diamantes");s.diamonds-=v.next.gemCost;s.vip++;}
 else if(a.type==="research"){need(RESEARCH.includes(a.key),"Pesquisa inválida");const l=s.research[a.key];need(l<s.buildings.academy,"Evolua a academia");pay(s,{wood:100*(l+1),gold:50*(l+1)});s.research[a.key]++;}
 else if(a.type==="dragonLevel"||a.type==="dragonBond"){const d=dragonInfo(s);need(d,"Dragão inválido");const p=s.dragonProgress[d.key]||{level:1,bond:1};if(a.type==="dragonLevel"){need(p.level<d.levelCap,"Evolua o ninho");pay(s,d.upgradeCost);p.level++;}else{need(p.bond<d.levelCap,"Evolua o ninho");pay(s,d.bondCost);p.bond++;}s.dragonProgress[d.key]=p;}
 else if(a.type==="heroLevel"){const h=heroInfo(s);need(h&&h.level<h.levelCap,"Evolua o altar");pay(s,h.upgradeCost);s.heroProgress[h.key]={level:h.level+1,stars:h.stars};}
 else if(a.type==="hunt"){need(!s.march,"Já existe uma marcha");const m=MONSTERS.find(m=>m.id===a.key);need(m&&s.castle>=m.castle,"Destino ou nível inválido");const n=a.count;need(Object.hasOwn(UNIT_STATS,a.unit)&&Number.isSafeInteger(n)&&n>=10&&n<=s.troops[a.unit],"Tropas insuficientes");const report=battle(s,a.unit,n,m);need(s.resources.gold+report.reward<=capacity(s),"Sem espaço para a recompensa");const q=expeditionQuote(s,m,n,position);s.troops[a.unit]-=n;s.march={node:m.id,res:"gold",troops:{[a.unit]:n},yield:report.reward,started:now,arrives:now+q.travel,leaves:now+q.travel+5000,ends:now+2*q.travel+5000,battle:report};}
 else if(a.type==="expedition"){need(!s.march,"Já existe uma marcha");const node=NODES.find(n=>n.id===a.key);need(node,"Destino inválido");need(s.castle>=((node.tier||1)-1)*5+1,"Castelo insuficiente para o destino");const n=a.count;need(Object.hasOwn(TROOPS,a.unit)&&Number.isSafeInteger(n)&&n>=10&&n<=s.troops[a.unit],"Tropas insuficientes");const q=expeditionQuote(s,node,n,position);q.amount=Math.min(q.amount,capacity(s)-s.resources[node.res]);need(q.amount>0,"Sem espaço para a carga");s.troops[a.unit]-=n;s.march={node:node.id,res:node.res,troops:{[a.unit]:n},yield:q.amount,started:now,arrives:now+q.travel,leaves:now+q.travel+q.gather,ends:now+2*q.travel+q.gather};}
 else if(a.type==="gather"){need(!s.march,"Já existe uma marcha");const node=NODES.find(n=>n.id===a.key);need(node,"Destino inválido");need(Object.hasOwn(TROOPS,a.unit)&&s.troops[a.unit]>=10,"São necessárias 10 tropas");need(s.resources[node.res]+100<=capacity(s),"Sem espaço para a carga");s.troops[a.unit]-=10;s.march={node:node.id,res:node.res,troops:{[a.unit]:10},yield:100,ends:now+30000};}
 else throw Error("Ação inválida");
 s.revision++;return s;
}
