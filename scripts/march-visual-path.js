// Original presentation-only interpolation. Does not alter authoritative arrival or combat.
export function marchTimestamp(value){
 if(typeof value!=="string")return NaN;
 // Interpret D1 UTC timestamps consistently, including fractional seconds.
 const input=value.trim().replace(" ","T");
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?$/i.test(input))return NaN;
 // Date.parse normalizes impossible days (e.g. 30 February) in some engines.
 const [year,month,day]=input.slice(0,10).split("-").map(Number);
 const leap=year%4===0&&(year%100!==0||year%400===0);
 const monthDays=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];
 if(month<1||month>12||day<1||day>monthDays[month-1]||Number(input.slice(11,13))>23)return NaN;
 const timestamp=Date.parse(/(?:Z|[+-]\d{2}:\d{2})$/i.test(input)?input:input+"Z");
 return timestamp>0?timestamp:NaN;
}

export function createServerClock(monotonicNow = () => performance.now(), localNow = Date.now){
 let serverTime=null;
 let receivedAt=0;
 return {
  sync(serverTimeMs){
   if(!Number.isSafeInteger(serverTimeMs)||serverTimeMs<=0||serverTimeMs>8.64e15)return;
   serverTime=serverTimeMs;
   receivedAt=monotonicNow();
  },
  now(){
   return serverTime===null?localNow():serverTime+Math.max(0,monotonicNow()-receivedAt);
  }
 };
}
export function marchVisualProgress(now,start,end){
 if(![now,start,end].every(Number.isFinite)||end<=start)return 0;
 return Math.max(0,Math.min(1,(now-start)/(end-start)));
}
export function marchVisualPoint(origin,target,progress){
 const t=Number.isFinite(progress)?Math.max(0,Math.min(1,progress)):0;
 const dx=target.x-origin.x,dz=target.z-origin.z;
 return {x:origin.x+dx*t,z:origin.z+dz*t,heading:Math.atan2(dx,dz)};
}

export function canonicalMarchTarget(march, coordinateSpace){
 if(coordinateSpace!=="absolute-v1"||!Number.isSafeInteger(march.target_x)||!Number.isSafeInteger(march.target_z))return null;
 return {x:march.target_x,z:march.target_z};
}

// Visual formations inspired by RTS conventions, not combat or speed modifiers.
// The existing maximum of three soldiers per march is preserved on all tiers.
export function planMarchFormation(type,quality="balanced"){
 const low=quality==="low";
 if(type==="attack")return {color:"red",positions:low?[[0,.48],[0,-.45]]:[[0,.55],[-.48,-.28],[.48,-.28]]};
 if(type==="hunt")return {color:"gold",positions:low?[[0,.48],[0,-.45]]:[[0,.55],[-.48,-.28],[.48,-.28]]};
 if(type==="gather")return {color:"green",positions:low?[[0,.42],[0,-.42]]:[[0,.78],[0,0],[0,-.78]]};
 if(type==="scout")return {color:"gold",positions:low?[[0,.15]]:[[-.42,.20],[.42,-.20]]};
 return {color:"blue",positions:low?[[-.4,0],[.4,0]]:[[-.42,-.28],[.42,-.28],[0,.48]]};
}

const UNIT_TYPES=Object.freeze(["militia","swordsman","spearman","archer","crossbowman","cavalry","knight","mage","catapult","ram","trebuchet"]);
// Only the authenticated server snapshot feeds this presentation; unknown or
// malformed content is ignored, and representative count is strictly bounded.
export function readMarchComposition(value){
 let row=value;
 if(typeof row==="string"){if(row.length>4096)return [];try{row=JSON.parse(row);}catch{return [];}}
 if(!row||typeof row!=="object"||Array.isArray(row))return [];
 return UNIT_TYPES.flatMap(type=>{const count=Object.hasOwn(row,type)?row[type]:0;return Number.isSafeInteger(count)&&count>0?[{type,count}]:[];});
}
export function planMarchRepresentatives(value,budget){
 const limit=Math.max(0,Math.min(3,Math.floor(Number(budget)||0)));
 const units=readMarchComposition(value).sort((a,b)=>b.count-a.count||UNIT_TYPES.indexOf(a.type)-UNIT_TYPES.indexOf(b.type));
 const result=[];
 for(let round=0;round<limit&&result.length<limit;round++){
  for(const u of units){if(result.length>=limit)break;if(u.count>round)result.push(u.type);}
 }
 return result;
}

// Presentation guard for movement only, not shields, construction or research.
// Deliberately larger than supported routes; never clamp an implausible value
// to a fake countdown or use this helper to settle server actions.
export function travelTimeRemaining(endMs, nowMs){
 if(!Number.isSafeInteger(endMs)||endMs<=0||!Number.isFinite(nowMs)||nowMs<=0)return null;
 const delta=endMs-nowMs;
 if(delta>7*24*60*60*1000)return null;
 return Math.max(0,Math.ceil(delta/1000));
}

/** Presentation only: a deadline never settles an expedition on the client. */
export function marchCountdown(march, now = Date.now()){
 if(march?.status !== "marching" || !Number.isFinite(now))return null;
 const start=marchTimestamp(march.started_at),end=marchTimestamp(march.arrives_at);
 if(!Number.isFinite(end)||(Number.isFinite(start)&&end<=start))return null;
 const seconds=travelTimeRemaining(end,now);
 if(seconds===null)return null;
 const hours=Math.floor(seconds/3600),minutes=Math.floor(seconds/60)%60;
 const label=[hours,minutes,seconds%60].map(n=>String(n).padStart(2,"0")).join(":");
 return {seconds,label,progress:Number.isFinite(start)&&end>start?marchVisualProgress(now,start,end):null};
}
export function prioritizeMarches(marches){
 if(!Array.isArray(marches))return [];
 const active=m=>m?.status==="marching"||m?.status==="returning";
 const eta=m=>{const n=marchTimestamp(m?.arrives_at);return Number.isFinite(n)?n:Infinity;};
 return marches.filter(Boolean).slice().sort((a,b)=>{
  if(active(a)!==active(b))return active(a)?-1:1;
  if(!active(a))return 0;
  const x=eta(a),y=eta(b);
  return x===y?0:x<y?-1:1;
 });
}
