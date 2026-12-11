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
// Absolute kingdom position, when the server sent it (homeX/homeZ in the
// visual state, kingdom.map_x/map_z in the raw state). Used only to convert
// absolute rows into the legacy home-relative frame — never drawn as-is.
function mapFrameHome(state){
 const x=Number(state?.homeX??state?.kingdom?.map_x),z=Number(state?.homeZ??state?.kingdom?.map_z);
 return canonicalCoordinate(x)&&canonicalCoordinate(z)?{x,z}:null;
}
export function worldHomePosition(state) {
 if(state?.worldCoordinateSpace==="absolute-v1"){
  return canonicalCoordinate(state.homeX)&&canonicalCoordinate(state.homeZ)?{x:state.homeX,z:state.homeZ}:null;
 }
 // Legacy: the map is drawn in the home-relative frame, so home IS the origin
 // (0,0). The server sends neighbor castles relative to home, so returning
 // the absolute kingdom position here would displace the home marker, the
 // march origins and the roads by (map_x, map_z). No world position invented:
 // (0,0) is the frame origin, not a coordinate. Only when the kingdom sits
 // exactly on the throne (world 0,0) is there no home marker to draw.
 const throne=rows(state?.territories).find(r=>r.territory_kind==="throne");
 const throneAt=worldTerritoryPoint(state,throne);
 if(throneAt?.x===0&&throneAt.z===0)return null;
 return {x:0,z:0};
}
// One territory row in the map frame. Absolute-v1 passes rows through. In
// legacy mode neighbor castles already arrive relative to home, while every
// other row arrives absolute — world_x/world_z are always absolute, so they
// are the bridge. Without home coordinates the row passes through unchanged
// (same as today) instead of disappearing.
export function worldTerritoryPoint(state,row){
 const rawZ=row?.z??(state?.worldCoordinateSpace==="absolute-v1"?null:row?.y);
 if(!row||row.x==null||rawZ==null)return null;
 const x=Number(row.x),z=Number(rawZ);
 if(!Number.isFinite(x)||!Number.isFinite(z))return null;
 if(state?.worldCoordinateSpace==="absolute-v1")return {x,z};
 if(row.territory_kind==="castle")return {x,z};
 const home=mapFrameHome(state);
 if(!home)return {x,z};
 const wx=Number(row.world_x??row.x),wz=Number(row.world_z??rawZ);
 if(!Number.isFinite(wx)||!Number.isFinite(wz))return null;
 return {x:wx-home.x,z:wz-home.z};
}
// One absolute world point (ex.: a monster target) in the map frame.
export function worldAbsolutePoint(state,x,z){
 if(x==null||z==null||x===""||z==="")return null;
 const px=Number(x),pz=Number(z);
 if(!Number.isFinite(px)||!Number.isFinite(pz))return null;
 if(state?.worldCoordinateSpace==="absolute-v1")return {x:px,z:pz};
 const home=mapFrameHome(state);
 if(!home)return {x:px,z:pz};
 return {x:px-home.x,z:pz-home.z};
}
export function worldVisualKeys(state) {
 const territories=rows(state?.territories), throne=territories.some(r=>r.territory_kind==="throne");
 const anchor=worldHomePosition(state);
 if(!anchor&&state?.worldCoordinateSpace==="absolute-v1")return null;
 const home=JSON.stringify([anchor,number(state?.castleSkinId),worldCastleTier(state?.castleLevel),worldCastlePrestige(state?.castlePrestige),state?.dragon?.dragon_key||"",number(state?.dragon?.level)]);
 const positions=territories.map(r=>worldTerritoryPoint(state,r));
 const coordinates=territories.map((r,i)=>[number(r.id),positions[i]]);
 const landmarks=territories.map((r,i)=>[number(r.id),positions[i],number(r.owner_kingdom_id),r.territory_kind,r.terrain,r.resource_type,number(r.castle_skin_id),r.territory_kind==="castle"?worldCastleTier(r.castle_level??r.level):0,r.alliance_tag||""]);
 const routes=JSON.stringify([throne,anchor,coordinates,state?.sectorBounds??null]);
 const features=JSON.stringify([number(state?.kingdomId),throneVisualState(state),landmarks]);
 const marches=JSON.stringify([anchor,state?.worldCoordinateSpace,mapFrameHome(state),worldRenderMarches(state).filter(r=>(r.status==="marching"||r.expeditionPhase==="gathering")&&Number.isFinite(marchTimestamp(r.arrives_at))).slice(0,8)
   .map(r=>[r.expeditionId||number(r.id),r.march_type,r.started_at,r.arrives_at,number(r.target_territory_id),canonicalMarchTarget(r,state?.worldCoordinateSpace),r.monster_id,r.monster_x,r.monster_z,readMarchComposition(r.units_json),r.expeditionPhase,r.expeditionOrigin,r.expeditionTarget,expeditionVisualCue(r)?.loaded??false,r.companion?.dragon?.key||"",r.companion?.dragon?.level||0])]);
 return {home,routes,features,marches};
}
