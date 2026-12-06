// Presentation-only adapter for the authenticated private expedition snapshot.
// The same absolute origin/destination feed 2D, WebGL and the march panel.
import {readMarchComposition} from "./march-visual-path.js";
const phases=new Set(["outbound","gathering","returning"]);
function point(value){return value&&Number.isSafeInteger(value.x)&&Number.isSafeInteger(value.z)?{x:value.x,z:value.z}:null;}
function iso(value){if(!Number.isSafeInteger(value)||value<=0||value>8640000000000)return null;return new Date(value*1000).toISOString();}
export function expeditionVisualRows(state){
 if(state?.worldCoordinateSpace!=="absolute-v1"||!Array.isArray(state.resourceExpeditions))return [];
 const seen=new Set(),result=[];
 for(const row of state.resourceExpeditions.slice(0,20)){
  if(!row||typeof row.id!=="string"||row.id.length>80||seen.has(row.id)||!phases.has(row.phase))continue;
  const origin=point(row.origin),target=point(row.destination),start=iso(row.startedAt);
  const gathering=row.phase==="gathering",end=gathering?start:iso(row.dueAt);
  if(!origin||!target||!start||!end||(!gathering&&row.dueAt<=row.startedAt)||(gathering&&(origin.x!==target.x||origin.z!==target.z)))continue;
  const formation=readMarchComposition(row.units);
  const units=formation.length?Object.fromEntries(formation.map(({type,count})=>[type,count])):null;
  seen.add(row.id);
  result.push({id:"expedition:"+row.id,expeditionId:row.id,expeditionPhase:row.phase,march_type:row.phase==="returning"?"return":"gather",status:gathering?"arrived":"marching",started_at:start,arrives_at:end,units_json:units,expeditionOrigin:origin,expeditionTarget:target,nodeId:typeof row.nodeId==="string"?row.nodeId:"",cargoAmount:Number.isSafeInteger(row.cargoAmount)&&row.cargoAmount>=0?row.cargoAmount:0,cargoResource:["food","wood","stone","iron"].includes(row.cargoResource)?row.cargoResource:null});
 }
 return result;
}
export function worldRenderMarches(state){
 const legacy=Array.isArray(state?.marches)?state.marches:[];
 return [...expeditionVisualRows(state),...legacy];
}

// One visual vocabulary for tactical and WebGL maps. Presentation only;
// cargo and phase always come from the authenticated server snapshot.
export function expeditionVisualCue(march){
 const phase=march?.expeditionPhase;
 if(phase==="outbound")return {phase,glyph:"◇",tint:"green",loaded:false};
 if(phase==="gathering")return {phase,glyph:"◆",tint:"gold",loaded:false};
 if(phase==="returning"){
  const loaded=Number.isSafeInteger(march.cargoAmount)&&march.cargoAmount>0&&["food","wood","stone","iron"].includes(march.cargoResource);
  return {phase,glyph:loaded?"▣":"↩",tint:loaded?"gold":"blue",loaded};
 }
 return null;
}
