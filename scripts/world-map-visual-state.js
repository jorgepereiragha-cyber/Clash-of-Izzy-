import { worldRenderMarches, expeditionVisualCue } from "./resource-expedition-visuals.js";
import { canonicalMarchTarget, marchTimestamp, readMarchComposition } from "./march-visual-path.js";
// Render-only state keys: server ownership, coordinates, skins and timings remain authoritative.
const rows = value => Array.isArray(value) ? value : [];
const number = value => Number(value) || 0;
export function worldCastleTier(value) {
 const level=Number(value);
 return !Number.isFinite(level)?1:level>=30?4:level>=20?3:level>=10?2:1;
}
// Only persisted, valid ranks influence presentation. Invalid snapshots grant no rank.
export function worldCastlePrestige(value) {
 const rank=Number(value);
 return Number.isInteger(rank)&&rank>=1&&rank<=7?rank:0;
}
// Relação de um território com o reino do jogador, a partir de dados do servidor.
// "ally" = o dono pertence à mesma aliança (alliance_tag do território igual à
// tag da aliança do jogador). Sem inventar dono: tag vazia nunca é aliado.
export function territoryRelation(territory, kingdomId, allianceTag) {
  const owner = Number(territory?.owner_kingdom_id || 0);
  if (!owner) return "neutral";
  if (owner === Number(kingdomId)) return "owned";
  if (allianceTag && territory.alliance_tag === allianceTag) return "ally";
  return "enemy";
}
export function throneVisualState(state) {
 if (state?.throneShielded === true) return "shielded";
 if (state?.throneClaimed === true) return "claimed";
 return state?.thronePhase === "contest" ? "contest" : "idle";
}
// An incomplete canonical snapshot is not a legacy map. Never invent its home.
const canonicalCoordinate = value => Number.isSafeInteger(value) && Math.abs(value) <= 1000000;
export function worldHomePosition(state) {
 if(state?.worldCoordinateSpace==="absolute-v1"){
  return canonicalCoordinate(state.homeX)&&canonicalCoordinate(state.homeZ)?{x:state.homeX,z:state.homeZ}:null;
 }
 const throne=rows(state?.territories).some(r=>r.territory_kind==="throne");
 return {x:throne?13:0,z:throne?-11:0};
}
export function worldVisualKeys(state) {
 const territories=rows(state?.territories), throne=territories.some(r=>r.territory_kind==="throne");
 const anchor=worldHomePosition(state);
 if(!anchor)return null;
 const home=JSON.stringify([anchor.x,anchor.z,number(state?.castleSkinId),worldCastleTier(state?.castleLevel),worldCastlePrestige(state?.castlePrestige),state?.dragon?.dragon_key||"",number(state?.dragon?.level)]);
 const coordinates=territories.map(r=>[number(r.id),number(r.x),number(r.z)]);
 const landmarks=territories.map(r=>[number(r.id),number(r.x),number(r.z),number(r.owner_kingdom_id),r.territory_kind,r.terrain,r.resource_type,number(r.castle_skin_id),r.territory_kind==="castle"?worldCastleTier(r.castle_level??r.level):0,r.alliance_tag||""]);
 const routes=JSON.stringify([throne,anchor.x,anchor.z,coordinates,state?.sectorBounds??null]);
 const features=JSON.stringify([number(state?.kingdomId),throneVisualState(state),landmarks]);
 const marches=JSON.stringify([anchor.x,anchor.z,worldRenderMarches(state).filter(r=>(r.status==="marching"||r.expeditionPhase==="gathering")&&Number.isFinite(marchTimestamp(r.arrives_at))).slice(0,8)
   .map(r=>[r.expeditionId||number(r.id),r.march_type,r.started_at,r.arrives_at,number(r.target_territory_id),canonicalMarchTarget(r,state?.worldCoordinateSpace),r.monster_id,r.monster_x,r.monster_z,readMarchComposition(r.units_json),r.expeditionPhase,r.expeditionOrigin,r.expeditionTarget,expeditionVisualCue(r)?.loaded??false])]);
 return {home,routes,features,marches};
}
