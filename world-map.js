import { expeditionVisualRows, worldRenderMarches, expeditionVisualCue } from "./scripts/resource-expedition-visuals.js";
import { castleCityArtId } from "./scripts/castle-skin-visuals.js";
import { createEntityArtElement, worldResourceArt, worldLandmarkArt } from "./scripts/kingdom-2d-art-atlas.js";
import { throneVisualState, worldCastleTier, worldHomePosition } from "./scripts/world-map-visual-state.js";
import { clampMapViewport, mapViewportTransform, nextMapZoom, mapPresentation, tacticalWorldBounds, tacticalWorldPoint, anchoredMapZoom } from "./world-map-viewport.js";
import { canonicalMarchTarget, createServerClock, marchVisualPoint, marchVisualProgress, marchTimestamp, readMarchComposition, marchCountdown, prioritizeMarches } from "./scripts/march-visual-path.js";
import { createWorldRefreshGate, createWorldInvalidationScheduler, worldPollInterval } from "./scripts/world-state-refresh.js";
import { startRealtimePresence } from "./scripts/eldoria-realtime-client.js";
import { createOverflowPanel } from "./scripts/expedition-overflow-panel.js";

const API = "/api";
const $ = id => document.getElementById(id);
$("worldToolsShortcut")?.addEventListener("click",()=>{const tools=$("worldExplore");if(tools)tools.open=true;});
function readWorldSession() {
  let readable = false;
  // Accessing a browser storage property may throw before getItem can run.
  for (const storage of [() => window.localStorage, () => window.sessionStorage]) {
    try {
      const value = storage().getItem("coi_game_token");
      readable = true;
      if (value) return { token: value, blocked: false };
    } catch {}
  }
  return { token: "", blocked: !readable };
}
let token = readWorldSession().token;
// The world map, rallies and monster panels share authenticated state. A
// session replacement must discard all three, including pending formations.
function worldSessionChanged(event){
  return (event.key==="coi_game_token"||event.key===null)&&readWorldSession().token!==token;
}
window.addEventListener("storage",event=>{
  if(worldSessionChanged(event)){
    worldRefreshGate.invalidate();
    realmRefreshGate.invalidate();
    sectorRefreshGate.invalidate();
    window.location.reload();
  }
});
const RESOURCE = {
  food: { icon: "🌾", label: "Comida" },
  wood: { icon: "🪵", label: "Madeira" },
  stone: { icon: "🪨", label: "Pedra" },
  iron: { icon: "⛓️", label: "Ferro" },
  gold: { icon: "🪙", label: "Ouro" },
};
const TERRAIN = {
  forest: { icon: "🪵", label: "Floresta" },
  plains: { icon: "🌾", label: "Planície" },
  mountain: { icon: "⛰️", label: "Montanha" },
};
const UNIT_NAMES = {
  militia: "Milícia", swordsman: "Espadachim", spearman: "Lanceiro",
  archer: "Arqueiro", crossbowman: "Besteiro", cavalry: "Cavalaria",
  knight: "Cavaleiro", mage: "Mago", catapult: "Catapulta",
  ram: "Aríete", trebuchet: "Trabuquete",
};
let state = null;
let selectedTerritoryId = null;
let selectedHunt = null;
let selectedResourceNode = null;
let pendingHunt = null;
let pendingCastleAttack = null;
let selectedUnits = {};
let busy = false;
const worldRefreshGate=createWorldRefreshGate();
const realmRefreshGate=createWorldRefreshGate();
const sectorRefreshGate=createWorldRefreshGate();
const worldClock=createServerClock();
let mapSector=null;
let mapViewport = { zoom: 1, panX: 0, panY: 0 };
let tacticalBounds=tacticalWorldBounds(null);
const activeMapPointers = new Map();
let mapPanStart = null;
let mapPinchStart = null;
const requestedTerritorySearch = new URLSearchParams(location.search).get("search") || "";
let requestedTerritoryApplied = false;
let playerChoseMapTarget = false;
const normalizeTerritorySearch = value => String(value || "").normalize("NFKD").replace(/[\p{M}]/gu, "").toLocaleLowerCase("pt-BR").trim();

function setStatus(message, error = false) {
  $("status").textContent = message;
  $("status").classList.toggle("error", error);
}
function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}
function fmt(value) {
  return Number(value || 0).toLocaleString("pt-BR");
}
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
async function request(path, options = {}) {
  const response = await fetch(API + path, {
    ...options,
    headers: {
      ...(options.headers || {}),
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || "Falha ao comunicar com o reino.");
    error.status = response.status;
    error.code = data.code;
    throw error;
  }
  return data;
}
const overflowPanel=createOverflowPanel({
 document,
 storage:()=>window.localStorage,
 request,
 session:()=>readWorldSession().token,
 onClaim:()=>{if(!busy)void refreshState().catch(()=>{});}
});
function visibleTerritoryName(territory){
  // Keep the stored throne row/key untouched; correct only its legacy display name.
  return territory?.territory_kind==="throne"&&territory.name==="Trono Imperial de Eldoria"
    ? "Trono Imperial de Izzy" : territory?.name;
}
function territoryOwner(territory) {
  if (!territory.owner_kingdom_id) return "Território neutro";
  return Number(territory.owner_kingdom_id) === Number(state?.kingdom?.id)
    ? "Seu reino"
    : "Outro reino";
}
function getSelectedTerritory() {
  return mapTerritories().find(item => Number(item.id) === Number(selectedTerritoryId)) || null;
}
function mapTerritories() {
  return mapSector?.territories || state?.territories || [];
}
export function getMarchFormation(){
  return Object.fromEntries(Object.entries(selectedUnits).filter(([,quantity])=>quantity>0));
}
export function clearMarchFormation(){
  selectedUnits={};
  if(state)renderTroops();
}
export function focusMarchFormation(){
  $("worldTargetPanel").scrollIntoView({block:"nearest"});
  ($("troops").querySelector("input")||$("worldTargetHeading")).focus({preventScroll:true});
}
export function focusMapMarker(marker) {
  if (!marker) return;
  if (marker.hasAttribute("data-outside-sector")) returnToCastleMap({ preserveTarget: true });
  const map = $("worldMap");
  const { clientWidth:width, clientHeight:height } = map;
  const zoom = Math.max(mapViewport.zoom, 1.75);
  const left = marker.offsetLeft - width / 2;
  const top = marker.offsetTop - height / 2;
  applyMapViewport({ zoom, panX: -left * zoom, panY: -top * zoom });
  map.scrollIntoView({ block: "nearest" });
  marker.focus({ preventScroll: true });
}
export function setResourceExpedition(node) {
  selectedResourceNode = node;
  if (node) {
    playerChoseMapTarget = true;
    selectedTerritoryId = null;
    selectedHunt = null;
    window.dispatchEvent(new Event("coi:resource-node-selected"));
    for (const button of window.__coiWorldMapButtons?.values() || []) {
      button.classList.remove("selected");
      button.setAttribute("aria-pressed", "false");
    }
  }
  if (state) renderDetails();
}
function renderResources() {
  const root = $("resources");
  root.replaceChildren();
  for (const [key, meta] of Object.entries(RESOURCE)) {
    const item = make("div", "resource");
    item.append(worldResourceArt(key,document)||make("span","",meta.icon),document.createTextNode(meta.label));
    item.append(make("b", "", fmt(state.kingdom[key])));
    root.append(item);
  }
}
function applyMapViewport(patch = {}) {
  const map = $("worldMap");
  const content = $("mapContent");
  if (!map || !content) return;
  mapViewport = clampMapViewport({
    ...mapViewport,
    ...patch,
    width: map.clientWidth,
    height: map.clientHeight,
  });
  content.style.transform = mapViewportTransform(mapViewport);
  const scale = Math.round(mapViewport.zoom * 100) + "%";
  if ($("mapScale").textContent !== scale) $("mapScale").textContent = scale;
  const presentation = mapPresentation(mapViewport.zoom, map.dataset.presentation);
  if (map.dataset.presentation !== presentation) {
    map.dataset.presentation = presentation;
    $("mapViewMode").textContent = presentation === "detail" ? "Detalhe" : "Visão geral";
    window.dispatchEvent(new Event("coi:map-presentation-changed"));
  }
  window.dispatchEvent(new Event("coi:map-viewport-changed"));
}
function mapGestureAnchor(x, y) {
  const map = $("worldMap");
  const rect = map.getBoundingClientRect();
  return { x: x - rect.left - map.clientLeft - map.clientWidth / 2,
    y: y - rect.top - map.clientTop - map.clientHeight / 2 };
}
function applyAnchoredMapZoom(viewport, zoom, from, to = from) {
  const map = $("worldMap");
  applyMapViewport(anchoredMapZoom({
    viewport, zoom, from, to, width: map.clientWidth, height: map.clientHeight,
  }));
}
function changeMapZoom(delta) {
  const map = $("worldMap");
  const selected = $("mapContent").querySelector(".territory-pin.selected,.world-monster-pin.selected,.resource-node-pin.selected");
  const selectedRect = selected?.getBoundingClientRect();
  const mapRect = map.getBoundingClientRect();
  const anchor = selectedRect && selectedRect.width && selectedRect.height &&
    selectedRect.right > mapRect.left && selectedRect.left < mapRect.right &&
    selectedRect.bottom > mapRect.top && selectedRect.top < mapRect.bottom
    ? mapGestureAnchor(selectedRect.left + selectedRect.width / 2, selectedRect.top + selectedRect.height / 2)
    : { x: 0, y: 0 };
  applyAnchoredMapZoom(mapViewport, nextMapZoom(mapViewport.zoom, delta), anchor);
}
function resetMapViewport() {
  mapViewport = { zoom: 1, panX: 0, panY: 0 };
  applyMapViewport();
}
export function tacticalHome(){
  return worldHomePosition({worldCoordinateSpace:state?.worldCoordinateSpace,homeX:state?.kingdom?.map_x,homeZ:state?.kingdom?.map_z,territories:state?.territories});
}
export function projectTacticalPoint(x,z){
  if(state?.worldCoordinateSpace!=="absolute-v1")return {left:Math.max(9,Math.min(91,50+x*.9)),top:Math.max(10,Math.min(90,50-z*.9))};
  return tacticalWorldPoint(x,z,tacticalBounds);
}
export function pointInMapSector(x,z) {
  const bounds=mapSector?.bounds;
  return !bounds||(x>=bounds.minX&&x<=bounds.maxX&&z>=bounds.minZ&&z<=bounds.maxZ);
}
function tacticalMarches(now=worldClock.now()) {
  if (!$('worldMap').classList.contains('map-3d-fallback')) return;
  const home=tacticalHome();
  for (const marker of $('mapContent').querySelectorAll('.tactical-march')) {
    const { x, z, start, end, originX, originZ } = marker.dataset;
    const origin=originX===undefined?home:{x:Number(originX),z:Number(originZ)};
    const point=marchVisualPoint(origin,{x:Number(x),z:Number(z)},marchVisualProgress(now,Number(start),Number(end)));
    const projected=projectTacticalPoint(point.x,point.z);
    marker.toggleAttribute("data-outside-sector",!pointInMapSector(point.x,point.z));
    setMarkerPosition(marker,projected);
  }
}
// Retain only markers in the current sector. Detached nodes are never reused.
let territoryMarkerPool = new Map();
let tacticalMarchPool = new Map();
let homeMarker = null;
function setMarkerPosition(node, projected) {
  if (!projected) return;
  const left = projected.left + "%", top = projected.top + "%";
  if (node.style.left !== left) node.style.left = left;
  if (node.style.top !== top) node.style.top = top;
}
function removeStaleMarkers(previous, next) {
  for (const [id, entry] of previous) {
    if (next.get(id)?.node !== entry.node) entry.node.remove();
  }
}
function renderMap() {
  tacticalBounds=tacticalWorldBounds(tacticalHome(),mapTerritories(),mapSector?.bounds);
  const root = $("mapContent");
  const focusedTerritory = document.activeElement?.dataset.territoryId;
  const nextTerritoryPool = new Map(), nextMarchPool = new Map();
  const newMarkers = document.createDocumentFragment();
  const ready3D = $("worldMap").classList.contains("map-3d-ready");
  const visualState = {
    territories: mapTerritories(),
    sectorBounds:mapSector?.bounds,
    marches: state.marches || [],
    marchNow: worldClock.now,
    resourceExpeditions:state.resourceExpeditions||[],
    kingdomId: state.kingdom?.id || 0,
    worldCoordinateSpace:state.worldCoordinateSpace,
    homeX:state.kingdom?.map_x,homeZ:state.kingdom?.map_z,
    castleSkinId: Number(state.kingdom?.equipped_skin_id || 0),
    castleLevel: Number(state.kingdom?.castle_level || 1),
    throneShielded:state.throne?.shielded===true,
    thronePhase:state.throne?.phase,
    throneClaimed:Boolean(state.throne?.kingAllianceId || state.throne?.occupantAllianceId)
  };
  const buttonRefs = new Map();
  const homeLocation=tacticalHome();
  const projectedHome=projectTacticalPoint(homeLocation.x,homeLocation.z);
  const homeName=state.kingdom.kingdom_name||"Seu castelo";
  const homeLevel=Number.isSafeInteger(visualState.castleLevel)&&visualState.castleLevel>0?visualState.castleLevel:1;
  const homeKey=JSON.stringify([visualState.castleSkinId,homeName,homeLevel]);
  const homeSummary=$("mapHomeSummary");
  const hasCanonicalHomeMarker=visualState.territories.some(row=>row.territory_kind==="castle"&&
    Number(row.owner_kingdom_id)>0&&Number(row.owner_kingdom_id)===Number(visualState.kingdomId)&&
    Number(row.x)===homeLocation.x&&Number(row.z)===homeLocation.z);
  const canonicalHomeTag=String(hasCanonicalHomeMarker);
  if(root.dataset.canonicalHome!==canonicalHomeTag)root.dataset.canonicalHome=canonicalHomeTag;
  if(pointInMapSector(homeLocation.x,homeLocation.z)&&projectedHome){
    if(!homeMarker||homeMarker.key!==homeKey||homeMarker.node.parentNode!==root){
      homeMarker?.node.remove();
      const home=make("div","map-center");
      const skinArt=castleCityArtId(visualState.castleSkinId);
      const homeTier=worldCastleTier(homeLevel);
      const homeArtId=skinArt==="castle"&&homeTier>1?"castle-stage-"+homeTier:skinArt;
      const homeArt=createEntityArtElement({kind:"symbol",src:"/assets/art/buildings/icons.svg#"+homeArtId,viewBox:"0 0 100 90"},document);
      const homeCaption=make("small","",homeName+" · ");
      homeCaption.append(make("span","home-castle-level","Nv. "+fmt(homeLevel)));
      home.setAttribute("role","img");
      home.setAttribute("aria-label",homeName+", castelo nível "+fmt(homeLevel));
      home.append(homeArt,homeCaption);
      homeMarker={key:homeKey,node:home};
      newMarkers.append(home);
    }
    setMarkerPosition(homeMarker.node,projectedHome);
    if(homeSummary){
      const caption="Seu castelo: "+homeName+" · Nv. "+fmt(homeLevel);
      if(homeSummary.textContent!==caption)homeSummary.textContent=caption;
      homeSummary.hidden=false;
    }
  }else{
    homeMarker?.node.remove();
    homeMarker=null;
    if(homeSummary)homeSummary.hidden=true;
  }
  const territoryById=new Map(visualState.territories.map(row=>[Number(row.id),row]));
  for (const territory of visualState.territories) {
    const isCastle = territory.territory_kind === "castle";
    const isThrone = territory.territory_kind === "throne";
    const resource = isThrone?{icon:"👑",label:"Trono Imperial"}:
      isCastle?{icon:"🏰",label:"Castelo de jogador"}:
      (RESOURCE[territory.resource_type]||{icon:"📍",label:"Território"});
    const terrain = TERRAIN[territory.terrain] || { icon: "🗺️", label: "Terreno" };
    const owner = territoryOwner(territory);
    const id=Number(territory.id);
    if(nextTerritoryPool.has(id))continue;
    const projected=projectTacticalPoint(Number(territory.x||0),Number(territory.z||0));
    if(!projected)continue;
    const selected=id===Number(selectedTerritoryId);
    const className="territory-pin" +
      (owner === "Seu reino" ? " owned" : owner === "Outro reino" ? " enemy" : "") +
      (isCastle ? " castle" : "") + (isThrone ? " throne" : "") +
      (selected ? " selected" : "");
    const contentKey=JSON.stringify([territory.territory_kind,territory.resource_type,territory.terrain,owner,territory.name,territory.commander_name,territory.power,territory.alliance_tag,territory.castle_skin_id,territory.castle_level??territory.level]);
    const previous=territoryMarkerPool.get(id);
    const reused=previous?.node.parentNode===root;
    const button=reused?previous.node:make("button",className);
    if(button.className!==className)button.className=className;
    button.type="button";
    button.dataset.territoryId=String(territory.id);
    if(button.getAttribute("aria-pressed")!==String(selected))button.setAttribute("aria-pressed",String(selected));
    if(isThrone)button.dataset.throneState=throneVisualState(visualState);
    else if(button.dataset.throneState!==undefined)delete button.dataset.throneState;
    // Preserve pixel coordinates owned by WebGL, but restore percentages on fallback.
    if(!ready3D||!reused)setMarkerPosition(button,projected);
    if(!reused||previous.key!==contentKey){
    button.replaceChildren();
    const territoryName=visibleTerritoryName(territory);
    button.setAttribute("aria-label", territoryName + ", " + (isCastle ? "castelo de " + (territory.commander_name || "outro comandante") : terrain.label) + ", " + owner);
    button.title = isCastle
      ? territoryName + " · " + (territory.commander_name || "Comandante") + " · poder " + fmt(territory.power)
      : territoryName + " · " + resource.label + " · " + owner;
    if (isCastle) {
      const skinArt=castleCityArtId(territory.castle_skin_id);
      const tier=worldCastleTier(territory.castle_level??territory.level);
      const artId=skinArt==="castle"&&tier>1?"castle-stage-"+tier:skinArt;
      const portrait = createEntityArtElement({
        kind:"symbol",src:"/assets/art/buildings/icons.svg#"+artId,viewBox:"0 0 100 90"
      }, document);
      portrait.classList.add("territory-castle-art");
      const crest = make("span", "territory-castle-crest", "♜");
      crest.setAttribute("aria-hidden", "true");
      button.append(crest, portrait);
      const level = Number(territory.castle_level ?? territory.level);
      if (Number.isSafeInteger(level) && level > 0) {
        const levelBadge = make("span", "territory-castle-level", fmt(level));
        levelBadge.setAttribute("aria-hidden", "true");
        button.setAttribute("aria-label", button.getAttribute("aria-label") + ", nível " + fmt(level));
        button.append(levelBadge);
      }
    } else {
      button.append((isThrone?imperialThroneArt():worldLandmarkArt(territory.resource_type,document))||make("span", "", resource.icon));
    }
    const mapLabel = isCastle && territory.alliance_tag ? "["+territory.alliance_tag+"] "+territoryName : territoryName;
    button.append(make("small", "", mapLabel));
    }
    if(!reused){
      button.addEventListener("click", () => {
        playerChoseMapTarget = true;
        selectedTerritoryId = id;
        selectedHunt = null;
        selectedResourceNode = null;
        window.dispatchEvent(new Event("coi:territory-selected"));
        renderMap();
        renderDetails();
      });
      newMarkers.append(button);
    }
    nextTerritoryPool.set(id,{key:contentKey,node:button});
    buttonRefs.set(id,button);
  }
  removeStaleMarkers(territoryMarkerPool,nextTerritoryPool);
  territoryMarkerPool=nextTerritoryPool;
  window.__coiWorldMapButtons = buttonRefs;
  window.__coiWorldMapState = visualState;
  for (const [index,march] of worldRenderMarches(visualState).entries()) {
    if(march.status!=="marching"&&march.expeditionPhase!=="gathering")continue;
    const target=march.expeditionTarget||(march.march_type==="hunt"?{x:march.monster_x,z:march.monster_z}:
      canonicalMarchTarget(march,visualState.worldCoordinateSpace)||territoryById.get(Number(march.target_territory_id)));
    if(!target||target.x==null||target.z==null)continue;
    const cue=expeditionVisualCue(march);
    const baseId=JSON.stringify([march.expeditionId?"expedition":"legacy",march.id??null]);
    const id=march.id==null||nextMarchPool.has(baseId)?JSON.stringify([baseId,index]):baseId;
    const previous=tacticalMarchPool.get(id);
    const reused=previous?.node.parentNode===root;
    const marker=reused?previous.node:make("span","tactical-march");
    const glyph=cue?.glyph||(march.march_type==="gather"?"◆":"⚑");
    if(marker.textContent!==glyph)marker.textContent=glyph;
    marker.dataset.type=march.march_type;
    if(cue){marker.dataset.phase=cue.phase;marker.dataset.loaded=String(cue.loaded);}
    else{delete marker.dataset.phase;delete marker.dataset.loaded;}
    marker.dataset.x=target.x;marker.dataset.z=target.z;
    if(march.expeditionOrigin){marker.dataset.originX=march.expeditionOrigin.x;marker.dataset.originZ=march.expeditionOrigin.z;}
    else{delete marker.dataset.originX;delete marker.dataset.originZ;}
    marker.dataset.start=marchTimestamp(march.started_at);marker.dataset.end=marchTimestamp(march.arrives_at);
    marker.setAttribute("aria-hidden","true");
    nextMarchPool.set(id,{node:marker});
    if(!reused)newMarkers.append(marker);
  }
  removeStaleMarkers(tacticalMarchPool,nextMarchPool);
  tacticalMarchPool=nextMarchPool;
  root.append(newMarkers);
  window.dispatchEvent(new Event("coi:tactical-bounds-changed"));
  if (window.__coiWorldMap3D) {
    window.__coiWorldMap3D.setProjectionButtons(buttonRefs);
    window.__coiWorldMap3D.update(visualState);
  }
  tacticalMarches();
  applyMapViewport();
  if (focusedTerritory && document.activeElement!==buttonRefs.get(Number(focusedTerritory))) buttonRefs.get(Number(focusedTerritory))?.focus({ preventScroll: true });
}
// Rebuild tactical positions immediately when the 3D renderer is lost.
window.addEventListener("coi:world-map-2d-fallback", () => {
  if (state?.kingdom) renderMap();
});
window.setInterval(()=>{if(!document.hidden){tacticalMarches();updateMarchCountdowns();}},1000);
window.addEventListener("coi:monster-selected",({detail})=>{
  selectedHunt=detail.monster?detail:null;
  if(!state)return;
  if(selectedHunt){
    playerChoseMapTarget=true;
    selectedTerritoryId=null;
    selectedResourceNode=null;
  }
  renderMap();renderDetails();
  if(detail.openFormation){
    $("worldTargetPanel").scrollIntoView({block:"nearest"});
    $("worldTargetHeading").focus({preventScroll:true});
  }
});
function addStat(root, label, value) {
  const stat = make("div", "stat");
  stat.append(make("span", "", label), make("b", "", value));
  root.append(stat);
}
function updateMarchCapacityLabel(){
 const label=$("marchCapacity");
 if(!label)return;
 const cap=Math.max(0,Number(state?.marchCapacity?.maximum)||0);
 const total=Object.values(selectedUnits).reduce((sum,value)=>sum+Math.max(0,Math.floor(Number(value)||0)),0);
 const slots=state?.marchSlots||{active:0,max:1,available:1};
 label.textContent="Formação: "+fmt(total)+" / "+fmt(cap)+" tropas. "+fmt(slots.active)+" / "+fmt(slots.max)+" marchas em andamento. "+
   "Castelo, academia, herói "+(state?.marchCapacity?.heroRarity||"")+
   " e pesquisa militar aumentam esse limite.";
 label.style.color=total>cap?"#ffc1ac":"#d6e2f0";
}
function applyMarchPreset(mode){
  if(busy||!state)return;
  if(mode==="clear"){clearMarchFormation();return;}
  const troops=(state.troops||[]).filter(x=>Number(x.tier)===1&&Number(x.quantity)>0)
    .map(x=>({...x,usable:Math.min(10000,Math.floor(Number(x.quantity)))}));
  const cap=Math.max(0,Math.floor(Number(state?.marchCapacity?.maximum)||0));
  let remaining=mode==="gather"?Math.min(cap,50):cap;
  const preference=["militia","spearman","swordsman","archer","crossbowman","cavalry","knight","catapult","ram","trebuchet","mage"];
  troops.sort((a,b)=>(preference.indexOf(a.unit_type)+1||99)-(preference.indexOf(b.unit_type)+1||99));
  const chosen={};
  if(mode==="balanced"&&troops.length){
    const share=Math.floor(remaining/troops.length);
    for(const troop of troops){
      const qty=Math.min(share,troop.usable);
      if(qty>0){chosen[troop.unit_type]=qty;remaining-=qty;}
    }
  }
  for(const troop of troops){
    if(remaining<1)break;
    const used=chosen[troop.unit_type]||0;
    const qty=Math.min(remaining,troop.usable-used);
    if(qty>0){chosen[troop.unit_type]=used+qty;remaining-=qty;}
  }
  selectedUnits=chosen;
  renderTroops();
}
for(const [id,mode] of [["presetGather","gather"],["presetBalanced","balanced"],
  ["presetFill","fill"],["presetClear","clear"]]){
  $(id).addEventListener("click",()=>applyMarchPreset(mode));
}
function renderTroops() {
  const root = $("troops");
  const available = (state.troops || []).filter(unit => Number(unit.tier) === 1 && Number(unit.quantity) > 0);
  const availableTypes = new Set(available.map(unit => unit.unit_type));
  for (const unitType of Object.keys(selectedUnits)) {
    if (!availableTypes.has(unitType)) delete selectedUnits[unitType];
  }
  if (!available.length) {
    root.replaceChildren(make("div", "muted", "Você ainda não possui tropas disponíveis para marchar."));
    updateActionButtons();
    updateMarchCapacityLabel();
    return;
  }
  const rows = new Map(Array.from(root.children, row => [row.dataset.unitType, row]));
  for (const [type, row] of rows) {
    if (!availableTypes.has(type)) row.remove();
  }
  for (const unit of available) {
    const type = unit.unit_type;
    const name = UNIT_NAMES[type] || type;
    let row = rows.get(type);
    if (!row) {
      row = make("div", "troop-row");
      row.dataset.unitType = type;
      const label = make("label", "");
      const input = make("input");
      input.type = "number";
      input.id = "march-unit-" + type;
      input.min = "0";
      input.step = "1";
      input.inputMode = "numeric";
      input.setAttribute("aria-label", "Quantidade de " + name);
      label.htmlFor = input.id;
      input.addEventListener("input", () => {
        selectedUnits[type] = clamp(Math.floor(Number(input.value) || 0), 0, Number(input.max));
        if (input.value && Number(input.value) !== selectedUnits[type]) input.value = String(selectedUnits[type]);
        updateActionButtons();
        updateMarchCapacityLabel();
      });
      input.addEventListener("blur", () => { input.value = String(selectedUnits[type] || 0); });
      row.append(label, input);
      root.append(row);
    }
    const [label, input] = row.children;
    label.textContent = name + " · " + fmt(unit.quantity);
    input.max = String(Math.min(10000, Number(unit.quantity)));
    selectedUnits[type] = clamp(selectedUnits[type] || 0, 0, Number(input.max));
    const quantity = String(selectedUnits[type]);
    if (input.value !== quantity && (document.activeElement !== input || input.value !== "")) {
      input.value = quantity;
    }
  }
  updateActionButtons();
  updateMarchCapacityLabel();
}
function legacyWorldGatherEnabled(){return state?.legacyWorldGatherEnabled!==false;}
function updateActionButtons() {
  const territory = getSelectedTerritory();
  const total=Object.values(selectedUnits).reduce((sum,value)=>sum+Math.max(0,Math.floor(Number(value)||0)),0);
  const hasTroops=total>0&&total<=Number(state?.marchCapacity?.maximum||0);
  const marchAvailable=Number(state?.marchSlots?.available??1)>0;
  const isCastle = territory?.territory_kind === "castle";
  const isThrone = territory?.territory_kind === "throne";
  const canVisit = Boolean(territory && !isCastle && !isThrone && territoryOwner(territory) !== "Outro reino");
  const hunting=Boolean(selectedHunt);
  const targetShortcut=$("worldTargetShortcut");
  if(targetShortcut){
    const targetName=territory?.name||selectedHunt?.monster?.name||selectedResourceNode?.label;
    const targetLabel=targetName?"Ações do alvo":"Selecionar alvo";
    if(targetShortcut.textContent!==targetLabel)targetShortcut.textContent=targetLabel;
    targetShortcut.dataset.selected=String(Boolean(targetName));
    if(targetName)targetShortcut.setAttribute("aria-label","Ações do alvo: "+targetName);
    else targetShortcut.removeAttribute("aria-label");
  }
  const castleAttack=Boolean(isCastle&&state?.castlePvpEnabled===true&&territoryOwner(territory)==="Outro reino");
  const hideRegular=!territory||hunting||Boolean(selectedResourceNode)||isThrone||isCastle;
  $("gather").hidden=hideRegular||!legacyWorldGatherEnabled()||!["food","wood","stone","iron"].includes(territory?.resource_type);
  $("scout").hidden=hideRegular;
  $("attack").hidden=castleAttack?false:hideRegular||Boolean(territory?.owner_kingdom_id);
  $("attack").textContent=castleAttack?"⚔ Atacar castelo":"⚔ Conquistar território";
  $("hunt").hidden=!hunting;
  $("hunt").disabled=busy||!hasTroops||!marchAvailable||!hunting||Boolean(huntRestriction());
  if(hunting){
    const baseDamage=Object.entries(selectedUnits).reduce((sum,[type,count])=>sum+(selectedHunt.progress?.unitDamage?.[type]||0)*count,0);
    const attackBonus=Number(selectedHunt.progress?.attackBonusPercent)||0;
    const damage=Math.floor(baseDamage*(1+attackBonus/100));
    $("marchHint").textContent=huntRestriction()||
      (damage?"Dano previsto: "+fmt(Math.min(damage,selectedHunt.monster.hp))+" PV. ":"Escolha a formação. ")+"As tropas retornam após a expedição.";
  }
  $("gather").disabled = !legacyWorldGatherEnabled() || busy || !canVisit || !["food","wood","stone","iron"].includes(territory?.resource_type) || !hasTroops || !marchAvailable;
  $("scout").disabled = busy || !canVisit || !hasTroops || !marchAvailable;
  $("attack").disabled = busy || !territory || (isCastle&&!castleAttack) || isThrone || (Boolean(territory.owner_kingdom_id)&&!castleAttack) || !hasTroops || !marchAvailable;
  const siegeTotal=Object.values(selectedUnits).reduce((n,q)=>n+Number(q||0),0);
  $("throneAssault").hidden=!isThrone;
  for(const id of ["presetGather","presetBalanced","presetFill","presetClear"])$(id).disabled=busy;
  $("throneAssault").disabled=busy||!isThrone||state?.throne?.phase!=="contest"||
    Boolean(state?.throne?.kingAllianceId)||
    !state?.alliance?.id||Number(state?.kingdom?.castle_level||0)<10||
    siegeTotal<200||siegeTotal>10000;
}
function huntRestriction(){
  const {monster,progress,combatEnabled}=selectedHunt||{};
  if(!combatEnabled||!progress)return "Aguardando sincronização da energia de caça.";
  if(monster.hp<=0)return "A criatura está reaparecendo.";
  if(monster.level>progress.unlockedLevel)return "Derrote uma criatura do nível anterior para liberar este alvo.";
  if(progress.energy<progress.energyCosts[monster.level])return "Energia de caça insuficiente.";
  if(state.marches?.some(march=>march.status==="marching"&&march.march_type==="hunt"&&march.monster_id===monster.id))
    return "Uma expedição sua já está a caminho desta criatura.";
  return "";
}
// The server owns the duration; do not display a guessed rule.
function imperialThroneArt(){
  const image=make("img","imperial-throne-art");
  image.alt="";
  image.width=384;
  image.height=384;
  image.decoding="async";
  image.addEventListener("error",()=>image.replaceWith(make("span","","👑")),{once:true});
  image.src="/assets/art/landmarks/trono-coroa-partida.webp";
  return image;
}

function throneHoldLabel(minutes) {
  return Number.isSafeInteger(minutes) && minutes>0 ? fmt(minutes)+" minutos" : "tempo definido pelo servidor";
}
function renderMapTargetPreview() {
  const preview=$("worldTargetPreview");
  if(!preview)return;
  const territory=getSelectedTerritory();
  const monster=selectedHunt?.monster;
  const node=selectedResourceNode;
  const target=monster||node||territory;
  const name=target===territory?visibleTerritoryName(territory):target?.name||target?.label;
  preview.hidden=!playerChoseMapTarget||!name;
  if(preview.hidden)return;
  const isCastle=territory?.territory_kind==="castle";
  const rival=Boolean(isCastle&&territoryOwner(territory)==="Outro reino");
  const label=monster?"Criatura":node?"Ponto de coleta":rival?"Castelo rival":isCastle?"Castelo":territory?.territory_kind==="throne"?"Trono Imperial":"Território";
  const level=Number(target.level??target.castle_level);
  const x=target.x??target.map_x,z=target.z??target.map_y;
  const meta=[label,Number.isSafeInteger(level)&&level>0?"Nível "+fmt(level):null,
    Number.isSafeInteger(x)&&Number.isSafeInteger(z)?"X "+fmt(x)+" · Z "+fmt(z):null].filter(Boolean).join(" · ");
  const action=rival&&state?.castlePvpEnabled===true?"Preparar ataque":monster?"Ver caçada":"Ver ações";
  for(const [id,value] of [["worldTargetPreviewName",name],["worldTargetPreviewMeta",meta],["worldTargetPreviewAction",action]]){
    const element=$(id);
    if(element.textContent!==value)element.textContent=value;
  }
}
$("worldTargetPreviewAction")?.addEventListener("click",()=>{
  $("worldTargetHeading").scrollIntoView({block:"start"});
  $("worldTargetHeading").focus({preventScroll:true});
});

function renderDetails() {
  renderMapTargetPreview();
  const root = $("territoryDetails");
  root.replaceChildren();
  const territory = getSelectedTerritory();
  if (selectedResourceNode) {
    const { label, availability, harvest } = selectedResourceNode;
    root.append(make("div", "territory-title", label), make("p", "muted", availability));
    if(harvest){
      const grid=make("div","detail-grid");
      addStat(grid,"Estoque do nó",fmt(harvest.stock)+" / "+fmt(harvest.capacity));
      addStat(grid,"Coleta estimada",harvest.blocked?"Indisponível":fmt(harvest.amount)+" "+harvest.resource.toLowerCase());
      root.append(grid);
      if(!harvest.blocked)root.append(make("p","muted",harvest.readyLabel));
    }
    const nodeActions = make("a", "", "Abrir ações do nó");
    nodeActions.href = "#selected-node-title";
    root.append(nodeActions);
    $("marchHint").textContent = "Escolha a formação e abra as ações do nó para ocupar ou convocar um rally.";
    renderTroops();
    return;
  }
  if(selectedHunt){
    const {monster,progress}=selectedHunt;
    root.append(make("div","territory-title",monster.name));
    const grid=make("div","detail-grid");
    addStat(grid,"Nível e vida","Nv. "+monster.level+" · "+fmt(monster.hp)+" / "+fmt(monster.max_hp)+" PV");
    if(progress)addStat(grid,"Energia da expedição",fmt(progress.energyCosts[monster.level])+" de "+fmt(progress.energy)+" disponível");
    root.append(grid);
    renderTroops();
    return;
  }
  if (!territory) {
    root.append(make("div", "muted", "Escolha um ponto no mapa."));
    $("troops").replaceChildren();
    $("marchHint").textContent="";
    updateActionButtons();
    return;
  }
  const resource = territory.territory_kind==="throne"?{icon:"👑",label:"Trono Imperial"}:(RESOURCE[territory.resource_type] || { icon: "📍", label: "Recurso" });
  const terrain = TERRAIN[territory.terrain] || { icon: "🗺️", label: "Terreno" };
  const title=make("div","territory-title");
  const resourceArt=territory.territory_kind!=="throne"&&territory.territory_kind!=="castle"?worldResourceArt(territory.resource_type,document):null;
  title.append(territory.territory_kind==="throne"?imperialThroneArt():(resourceArt||make("span","",resource.icon)),document.createTextNode(visibleTerritoryName(territory)));
  root.append(title);
  root.append(make("p", "muted", territoryOwner(territory)));
  if(territory.territory_kind==="castle"){
    const inspect = make("button","secondary castle-inspect","Aproximar no mapa");
    inspect.type = "button";
    inspect.addEventListener("click", () => {
      if (Number(getSelectedTerritory()?.id) === Number(territory.id))
        focusMapMarker(territoryMarkerPool.get(Number(territory.id))?.node);
    });
    root.append(inspect);
    if(Number(territory.owner_kingdom_id)===Number(state?.kingdom?.id)){
      const home=make("a","secondary","Entrar no meu castelo");
      home.href="/kingdom.html";
      root.append(home);
    }else{
      root.append(make("p","muted",state?.castlePvpEnabled===true?
        "Combate em teste. O servidor confere escudos e aliança no envio e na chegada. Não há saque nem tomada de castelo.":
        "Este painel permite consultar o castelo. Ataques a jogadores não estão disponíveis por aqui."));
    }
  }
  const grid = make("div", "detail-grid");
  const isCastle = territory.territory_kind === "castle";
  const isThrone = territory.territory_kind === "throne";
  if(isThrone){
    const throne=state.throne;
    const phases={shield:"Escudo de proteção",preparation:"Preparação",contest:"Guerra do Trono",recovery:"Recuperação"};
    addStat(grid,"Situação",phases[throne?.phase]||"Consultando o servidor");
    if(Number.isSafeInteger(throne?.shieldDays))addStat(grid,"Proteção inicial",throne.shieldDays+" dias");
    addStat(grid,"Escudo até",throne?.shieldUntil?new Date(throne.shieldUntil).toLocaleString("pt-BR"):"—");
    addStat(grid,"Aliança ocupante",throne?.occupantAllianceTag||"Nenhuma");
    addStat(grid,"Reino coroado",throne?.reigningKingdom||"Nenhum");
    addStat(grid,"Requisito","Aliança · Castelo 10 · 200 tropas");
    if(throne?.phase==="contest")addStat(grid,"Ocupação para vencer",throneHoldLabel(throne.holdRequiredMinutes)+" de ocupação contínua");
  }else if (isCastle) {
    addStat(grid, "Comandante", territory.commander_name || "Comandante");
    addStat(grid, "Poder", fmt(territory.power));
    addStat(grid, "Nível do castelo", fmt(territory.castle_level || territory.level || 1));
    if (territory.alliance_tag) addStat(grid, "Aliança", "[" + territory.alliance_tag + "]");
  } else {
    addStat(grid, "Terreno", terrain.label);
    addStat(grid, "Recurso", resource.label);
    addStat(grid, "Produção", fmt(territory.resource_rate) + " / hora");
    if(legacyWorldGatherEnabled()&&["food","wood","stone","iron"].includes(territory.resource_type)&&territoryOwner(territory)!=="Outro reino")
      addStat(grid,"Coleta por marcha",fmt(state.worldGatherFixedAmount??Math.max(1,Number(territory.resource_rate)||90))+" "+resource.label.toLocaleLowerCase("pt-BR"));
    addStat(grid, "Nível", fmt(territory.level || 1));
    if (territory.alliance_id != null) addStat(grid, "Aliança controladora", territory.controlling_alliance_tag ? "[" + territory.controlling_alliance_tag + "]" : "Território reivindicado");
  }
  root.append(grid);
  $("marchHint").textContent = isThrone
    ? "Guerra do Trono: alianças rivais, cerco de tropas e "+throneHoldLabel(state?.throne?.holdRequiredMinutes)+" de ocupação para coroação."
    : isCastle
    ? territoryOwner(territory) === "Seu reino"
      ? "Seu castelo é o ponto de partida das marchas."
      : state?.castlePvpEnabled === true && territoryOwner(territory) === "Outro reino"
        ? "Escolha as tropas para atacar. O servidor confere os escudos e a aliança."
        : "Castelo disponível para consulta. Nenhum ataque será enviado."
    : territory.owner_kingdom_id && territoryOwner(territory) === "Outro reino"
      ? "Este território pertence a outro jogador e não está disponível para coleta."
      : !legacyWorldGatherEnabled() && state?.resourceExpeditionDispatchEnabled === true && ["food","wood","stone","iron"].includes(territory.resource_type)
        ? "Para coletar, selecione um nó de recursos no mapa e escolha Enviar coleta."
        : "Escolha as tropas e uma ação. O servidor confirma custos, disponibilidade e resultado.";
  renderTroops();
}
const marchCountdownRows = [];
function updateMarchCountdowns(now = worldClock.now()){
  for(const {march,label,bar} of marchCountdownRows){
    const countdown=marchCountdown(march,now);
    if(!countdown){
      if(label.textContent!=="Horário indisponível. Aguarde a sincronização.")label.textContent="Horário indisponível. Aguarde a sincronização.";
      bar.hidden=true;
      continue;
    }
    bar.hidden=false;
    const message=countdown.seconds>0?"Chegada em "+countdown.label:"Aguardando confirmação do servidor";
    if(label.textContent!==message)label.textContent=message;
    if(countdown.progress!==null)bar.value=countdown.progress;
    else bar.removeAttribute("value");
  }
}
function renderMarches() {
  marchCountdownRows.length=0;
  const root = $("marches");
  root.replaceChildren();
  const marches = [...expeditionVisualRows(state),...prioritizeMarches(state.marches)];
  if (!marches.length) {
    root.append(make("div", "muted", "Nenhuma marcha registrada."));
    return;
  }
  const territories = new Map((state.territories || []).map(item => [Number(item.id), visibleTerritoryName(item)]));
  const scoutReports=new Map();
  const gatherReports=new Map();
  for(const event of state.recentEvents||[]){
    const reports=event.event_type==="territory_scouted"?scoutReports:event.event_type==="territory_gathered"?gatherReports:null;
    if(!reports)continue;
    try{const report=JSON.parse(event.payload_json);if(Number.isSafeInteger(report.marchId)&&!reports.has(report.marchId))reports.set(report.marchId,report);}catch{}
  }
  for (const march of marches.slice(0, 10)) {
    const card = make("div", "march");
    const types={hunt:"Caça",gather:"Coleta",scout:"Exploração",attack:"Conquista",reinforce:"Reforço",return:"Retorno"};
    const statuses={marching:"Em marcha",completed:"Concluída",arrived:"Chegou",returning:"Retornando",cancelled:"Cancelada"};
    const title = make("strong", "", (types[march.march_type] || "Marcha") + " · " + (march.expeditionId?march.nodeId: march.monster_name || territories.get(Number(march.target_territory_id)) || "Território"));
    const date = march.arrives_at ? new Date(marchTimestamp(march.arrives_at)).toLocaleString("pt-BR") : "—";
    card.append(title, make("div", "muted", march.expeditionPhase?({outbound:"A caminho da coleta",gathering:"No ponto de coleta",returning:"Retornando ao castelo"})[march.expeditionPhase]:statuses[march.status]||"Situação indisponível"));
    if(march.expeditionPhase==="returning")card.append(make("div","muted",march.cargoAmount>0?"Carga em transporte: "+fmt(march.cargoAmount)+" "+(RESOURCE[march.cargoResource]?.label||""):"Retorno sem carga"));
    if(march.status==="marching"){
      if(marchCountdown(march,worldClock.now())){
        card.append(make("div","muted","Chegada prevista: "+date));
        const label=make("div","muted");
        const bar=make("progress");
        bar.max=1;
        bar.style.width="100%";
        bar.setAttribute("aria-label","Progresso previsto da marcha");
        card.append(label,bar);
        marchCountdownRows.push({march,label,bar});
      }else{
        card.append(make("div","muted","Horário indisponível. Aguarde a sincronização."));
      }
    }
    const composition=readMarchComposition(march.units_json);
    if(composition.length)card.append(make("div","muted","Formação: "+composition.map(u=>UNIT_NAMES[u.type]+" × "+fmt(u.count)).join(" · ")));
    const report=scoutReports.get(Number(march.id));
    if(march.march_type==="scout"&&report){
      const label=RESOURCE[report.resourceType]?.label||"Sem recurso";
      card.append(make("div","muted","Reconhecimento: "+String(report.name||"Território")+" · Nv. "+fmt(report.level)+" · "+label+" · Taxa "+fmt(report.resourceRate)));
    }
    const haul=gatherReports.get(Number(march.id));
    if(haul)card.append(make("div","muted",haul.amount>0?"Entregue ao reino: "+fmt(haul.amount)+" "+(RESOURCE[haul.resource]?.label||""):"Tropas retornaram sem carga. O ponto de coleta ficou indisponível."));
    if(march.hunt_outcome){
      const outcomes={victory:"Criatura derrotada. Recompensas entregues ao reino.",wounded:"Criatura ferida. As tropas retornaram.",unavailable:"Alvo indisponível. As tropas retornaram e a energia foi devolvida."};
      card.append(make("div","muted",outcomes[march.hunt_outcome]));
      if(march.hunt_damage>0)card.append(make("div","muted",fmt(march.hunt_damage)+" PV de dano"));
    }
    if(march.expeditionId&&["outbound","gathering"].includes(march.expeditionPhase)){
      if(march.expeditionPhase==="gathering"){
        const collect=make("button","secondary","Coletar e iniciar retorno");collect.type="button";collect.disabled=busy;
        collect.addEventListener("click",()=>void sendExpeditionAction("harvest",march.expeditionId));card.append(collect);
      }
      const recall=make("button","secondary","Recolher tropas");recall.type="button";recall.disabled=busy;
      recall.addEventListener("click",()=>void sendExpeditionAction("recall",march.expeditionId));card.append(recall);
    }
    root.append(card);
  }
  updateMarchCountdowns();
}
async function updateRealmCards({background=false}={}){
  const grid=$("realmGrid"),label=$("realmStatus");
  if(!grid||!label||!state?.kingdom)return;
  const realmId=Number(state.kingdom.map_region||1);
  try{
    await realmRefreshGate.run(async()=>{
      const data=await request("/realms/status");
      if(!Array.isArray(data.realms)||data.realms.length!==3)throw new Error("resposta inválida");
      let throne=null;
      try{throne=await request("/throne/status?realm="+encodeURIComponent(realmId));}catch{/* Disable throne actions until the next successful refresh. */}
      return {data,throne};
    },({data,throne})=>{
    if(!state?.kingdom||Number(state.kingdom.map_region||1)!==realmId)return;
    grid.replaceChildren();
    label.textContent="Reinos cadastrados: "+fmt(data.registeredPlayers)+" · Mapa atual: "+fmt(state?.kingdom?.map_region||1);
    for(const realm of data.realms){
      const current=Number(realm.id)===Number(state?.kingdom?.map_region||1);
      const card=make("div","realm-tile"+(realm.open?"":" is-locked")+(current?" is-current":""));
      card.setAttribute("role","listitem");
      card.append(make("strong","",realm.name));
      const status=realm.open?(current?"Seu mapa · aberto":"Aberto para novos reinos")
        :"Bloqueado · faltam "+fmt(realm.playersRemaining)+" jogadores";
      card.append(make("span","",status));
      card.append(make("span","","Castelos neste mapa: "+fmt(realm.inhabitants)));
      if(!realm.open){
        const progress=make("progress");
        progress.max=Number(realm.unlockAtPlayers)||1;
        progress.value=Math.min(progress.max,Number(data.registeredPlayers)||0);
        progress.setAttribute("aria-label","Progresso para abrir "+realm.name);
        card.append(progress);
      }
      grid.append(card);
    }
    state.throne=throne&&Number(throne.realmId)===realmId?throne:null;
    renderMap();
    renderDetails();
    },{background});
  }catch{
    if(!state?.kingdom||Number(state.kingdom.map_region||1)!==realmId)return;
    state.throne=null;
    updateActionButtons();
    label.textContent="Não foi possível consultar o desbloqueio dos mapas.";
  }
}
function render() {
  renderResources();
  renderMap();
  renderDetails();
  renderMarches();
}
function renderSectorControls() {
  const enabled=state.worldCoordinateSpace==="absolute-v1";
  $("mapSector").hidden=!enabled;
  if(!enabled)return;
  $("realmNotice").textContent="Novos castelos entram no mundo principal de Clash of Izzy.";
  if(!$("mapSectorX").value)$("mapSectorX").value=Math.round(state.kingdom.map_x);
  if(!$("mapSectorZ").value)$("mapSectorZ").value=Math.round(state.kingdom.map_z);
  $("mapSectorHome").hidden=!mapSector;
  $("mapSectorFirst").hidden=!mapSector?.after;
  $("mapSectorNext").hidden=mapSector?.nextCursor==null;
}
function returnToCastleMap({ preserveTarget = false } = {}) {
  sectorRefreshGate.invalidate();
  mapSector=null;
  if(!preserveTarget){
    playerChoseMapTarget=false;
    selectedTerritoryId=null;
    selectedHunt=null;
    selectedResourceNode=null;
    window.dispatchEvent(new Event("coi:territory-selected"));
  }
  $("mapSectorX").value=String(Math.round(state.kingdom.map_x));
  $("mapSectorZ").value=String(Math.round(state.kingdom.map_z));
  $("mapSectorStatus").textContent="";
  renderSectorControls();
  resetMapViewport();
  renderMap();
  renderDetails();
}
async function visitSector(x,z,after=0,{background=false}={}) {
  if(state?.worldCoordinateSpace!=="absolute-v1")return;
  const status=$("mapSectorStatus");
  if(!background)status.textContent="Carregando setor…";
  try{
    const query=new URLSearchParams({x,z,after});
    await sectorRefreshGate.run(()=>request("/game/world-sector?"+query),sector=>{
      if(sector.region!==state.kingdom.map_region)return;
      mapSector={...sector,after};
      if(!background){
        playerChoseMapTarget=false;
        selectedTerritoryId=null;
        selectedHunt=null;
        selectedResourceNode=null;
        window.dispatchEvent(new Event("coi:territory-selected"));
        resetMapViewport();
      }
      const castles=sector.territories.filter(row=>row.territory_kind==="castle").length;
      status.textContent="X "+fmt(sector.x)+" · Z "+fmt(sector.z)+" · "+
        (castles===1?"1 castelo":fmt(castles)+" castelos")+(sector.nextCursor!=null?" nesta página":"");
      renderSectorControls();
      renderMap();
      renderDetails();
    },{background});
  }catch(error){
    if(!background)status.textContent=error.message;
  }
}
$("mapSectorForm").addEventListener("submit",event=>{
  event.preventDefault();
  void visitSector($("mapSectorX").value,$("mapSectorZ").value);
});
$("mapSectorHome").addEventListener("click",()=>returnToCastleMap());
$("mapSectorFirst").addEventListener("click",()=>{if(mapSector)void visitSector(mapSector.x,mapSector.z);});
$("mapSectorNext").addEventListener("click",()=>{
  if(mapSector?.nextCursor!=null)void visitSector(mapSector.x,mapSector.z,mapSector.nextCursor);
});
async function refreshState({background=false}={}) {
  const applied=await worldRefreshGate.run(()=>request("/game/state"),applyWorldState,{background});
  if(applied&&mapSector)void visitSector(mapSector.x,mapSector.z,mapSector.after,{background:true});
  return applied;
}
function applyWorldState(response){
  const nextState=response.state || response;
  if (!nextState.kingdom) throw new Error("O servidor não retornou o reino.");
  const oldThrone=state?.throne||null;
  const previousRealm=Number(state?.kingdom?.map_region||1);
  worldClock.sync(nextState.serverTimeMs);
  state = nextState;
  overflowPanel.configure({enabled:state.resourceExpeditionOverflowEnabled===true,kingdomId:Number(state.kingdom.id),token});
  if(previousRealm!==Number(state.kingdom.map_region||1)){
    realmRefreshGate.invalidate();
    sectorRefreshGate.invalidate();
    mapSector=null;
    playerChoseMapTarget=false;
  }
  if(oldThrone&&Number(oldThrone.realmId)===Number(state?.kingdom?.map_region||1))
    state.throne=oldThrone;
  if (!requestedTerritoryApplied && requestedTerritorySearch) {
    const query = normalizeTerritorySearch(requestedTerritorySearch);
    const territories = state.territories || [];
    const match = territories.find(item => normalizeTerritorySearch(item.name) === query)
      || territories.find(item => normalizeTerritorySearch(item.name).startsWith(query))
      || territories.find(item => normalizeTerritorySearch(item.name).includes(query));
    if (match){ selectedTerritoryId = match.id; playerChoseMapTarget=true; }
    requestedTerritoryApplied = true;
  }
  if (!mapSector&&!selectedHunt&&!selectedResourceNode&&!getSelectedTerritory()&&state.territories?.length) selectedTerritoryId = state.territories[0].id;
  renderSectorControls();
  render();
}
async function sendExpeditionAction(action,id){
 if(busy||!token||readWorldSession().token!==token||!["harvest","recall"].includes(action))return;
 const row=expeditionVisualRows(state).find(item=>item.expeditionId===id);
 if(!row||!["outbound","gathering"].includes(row.expeditionPhase)||(action==="harvest"&&row.expeditionPhase!=="gathering"))return;
 busy=true;worldRefreshGate.invalidate();updateActionButtons();renderMarches();
 try{
  const data=await request("/game/resource-expeditions/"+action,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id})});
  if(data.ok!==true)throw Error("Operação não confirmada pelo servidor.");
  if(readWorldSession().token!==token)return;
  await refreshState();
  window.dispatchEvent(new Event("coi:refresh-resource-nodes"));
  $("marchNotice").textContent=action==="harvest"?"Carga recolhida. Recursos serão entregues na chegada ao castelo.":"Retorno das tropas iniciado.";
 }catch(error){if(readWorldSession().token===token){$("marchNotice").textContent=error.message;setStatus(error.message,true);try{await refreshState();}catch{}}}
 finally{busy=false;if(readWorldSession().token===token){updateActionButtons();renderMarches();}}
}
async function sendThroneAssault(){
  if(busy||getSelectedTerritory()?.territory_kind!=="throne"||state?.throne?.phase!=="contest")return;
  const units=Object.fromEntries(Object.entries(selectedUnits).filter(([,qty])=>Number(qty)>0));
  const count=Object.values(units).reduce((n,q)=>n+Number(q),0);
  if(count<200||count>10000)return;
  if(!window.confirm("Confirmar cerco ao Trono Imperial? O resultado pode causar perdas permanentes de tropas."))return;
  worldRefreshGate.invalidate();
  realmRefreshGate.invalidate();
  busy=true;updateActionButtons();
  $("marchNotice").textContent="Realizando cerco ao Trono Imperial…";
  try{
    const outcome=await request("/game/action",{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({type:"throne_assault",units,requestId:crypto.randomUUID()})
    });
    selectedUnits={};
    await refreshState();
    await updateRealmCards();
    $("marchNotice").textContent=outcome.battle?.won?
      "Cerco vitorioso! Sua aliança deve manter o trono por "+throneHoldLabel(outcome.battle.holdMinutes??state?.throne?.holdRequiredMinutes)+".":
      "O cerco não superou as defesas. Confira as baixas no relatório.";
  }catch(e){$("marchNotice").textContent=e.message;setStatus(e.message,true)}
  finally{busy=false;updateActionButtons()}
}
$("throneAssault").addEventListener("click",sendThroneAssault);

function clearCastleAttackDraft(){
  pendingCastleAttack=null;
  try{window.sessionStorage.removeItem("coi_castle_march_"+Number(state?.kingdom?.id));}catch{}
}

async function sendMarch(marchType) {
  if (busy) return;
  const territory = getSelectedTerritory();
  const hunting=marchType==="hunt";
  const target=hunting?selectedHunt?.monster:territory;
  const units = getMarchFormation();
  if (!target || !Object.keys(units).length || (hunting&&huntRestriction())) return;
  if(marchType==="gather"&&(!legacyWorldGatherEnabled()||!["food","wood","stone","iron"].includes(territory.resource_type)))return;
  const total=Object.values(units).reduce((sum,value)=>sum+Number(value||0),0);
  const max=Number(state?.marchCapacity?.maximum||0);
  if(Number(state?.marchSlots?.available??1)<1){
    $("marchNotice").textContent="Todas as filas de marcha estão ocupadas. Aguarde a conclusão das expedições.";
    return;
  }
  if(total>max){
    $("marchNotice").textContent="Capacidade excedida: "+fmt(total)+"/"+fmt(max)+
      ". Evolua heróis, castelo, academia e pesquisa militar.";
    return;
  }
  worldRefreshGate.invalidate();
  busy = true;
  updateActionButtons();
  $("marchNotice").textContent = "Enviando ordem de marcha ao servidor…";
  const draft={type: "march", targetId: target.id, marchType, units};
  const castleAttack=marchType==="attack"&&territory?.territory_kind==="castle";
  if(castleAttack){
    if(state?.castlePvpEnabled!==true||territoryOwner(territory)!=="Outro reino"){
      busy=false;updateActionButtons();return;
    }
    const key=JSON.stringify([target.id,Object.entries(units).sort(([a],[b])=>a.localeCompare(b))]);
    const storageKey="coi_castle_march_"+Number(state?.kingdom?.id);
    if(pendingCastleAttack?.key!==key){
      try{const saved=JSON.parse(window.sessionStorage.getItem(storageKey)||"null");if(saved?.key===key&&typeof saved.id==="string")pendingCastleAttack=saved;}catch{}
    }
    if(pendingCastleAttack?.key!==key){
      if(!window.confirm("Enviar tropas contra este castelo no beta? A batalha pode causar baixas.")){
        $("marchNotice").textContent="Envio cancelado.";busy=false;updateActionButtons();return;
      }
      pendingCastleAttack={key,id:crypto.randomUUID()};
      try{window.sessionStorage.setItem(storageKey,JSON.stringify(pendingCastleAttack));}catch{}
    }
    draft.requestId=pendingCastleAttack.id;
  }
  if(hunting){
    draft.generation=target.generation;
    const key=JSON.stringify(draft);
    if(pendingHunt?.key!==key)pendingHunt={key,id:crypto.randomUUID()};
    draft.requestId=pendingHunt.id;
  }
  try {
    const result = await request("/game/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(draft),
    });
    selectedUnits = {};
    applyWorldState(result);
    if(mapSector)void visitSector(mapSector.x,mapSector.z,mapSector.after,{background:true});
    if(castleAttack)clearCastleAttackDraft();
    if(hunting){pendingHunt=null;window.dispatchEvent(new Event("coi:refresh-monsters"));}
    $("marchNotice").textContent = hunting?"Expedição de caça enviada.":result.message || "Marcha registrada pelo servidor.";
    setStatus("● Reino sincronizado");
  } catch (error) {
    if(castleAttack&&error.status>=400&&error.status<500)clearCastleAttackDraft();
    if(hunting&&error.status>=400&&error.status<500){pendingHunt=null;window.dispatchEvent(new Event("coi:refresh-monsters"));}
    $("marchNotice").textContent = castleAttack && (!error.status||error.status>=500)
      ? "Não foi possível confirmar o ataque. Reconecte e confira as marchas e os relatórios antes de enviar outra ordem."
      : error.message;
    setStatus(error.message, true);
  } finally {
    busy = false;
    updateActionButtons();
  }
}
$("gather").addEventListener("click", () => sendMarch("gather"));
$("scout").addEventListener("click", () => sendMarch("scout"));
$("attack").addEventListener("click", () => sendMarch("attack"));
$("hunt").addEventListener("click", () => sendMarch("hunt"));
$("zoomIn").addEventListener("click", () => changeMapZoom(0.25));
$("zoomOut").addEventListener("click", () => changeMapZoom(-0.25));
$("mapReset").addEventListener("click", resetMapViewport);

$("worldMap").addEventListener("pointerdown", event => {
  if (event.button !== 0 || activeMapPointers.size >= 2 || event.target.closest(".territory-pin,.resource-node-pin,.world-monster-pin")) return;
  activeMapPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  $("worldMap").classList.add("is-dragging");
  try {
    $("worldMap").setPointerCapture(event.pointerId);
  } catch {
    activeMapPointers.delete(event.pointerId);
    $("worldMap").classList.toggle("is-dragging", activeMapPointers.size > 0);
    return;
  }

  if (activeMapPointers.size === 1) {
    mapPanStart = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      panX: mapViewport.panX,
      panY: mapViewport.panY,
    };
    mapPinchStart = null;
  } else if (activeMapPointers.size === 2) {
    const points = [...activeMapPointers.values()];
    const dx = points[1].x - points[0].x;
    const dy = points[1].y - points[0].y;
    mapPinchStart = {
      distance: Math.max(1, Math.hypot(dx, dy)),
      viewport: { ...mapViewport },
      anchor: mapGestureAnchor((points[0].x + points[1].x) / 2, (points[0].y + points[1].y) / 2),
    };
    mapPanStart = null;
  }
});

$("worldMap").addEventListener("pointermove", event => {
  if (!activeMapPointers.has(event.pointerId)) return;
  activeMapPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

  if (activeMapPointers.size >= 2 && mapPinchStart) {
    const points = [...activeMapPointers.values()];
    const dx = points[1].x - points[0].x;
    const dy = points[1].y - points[0].y;
    const distance = Math.max(1, Math.hypot(dx, dy));
    const anchor = mapGestureAnchor((points[0].x + points[1].x) / 2, (points[0].y + points[1].y) / 2);
    applyAnchoredMapZoom(mapPinchStart.viewport,
      mapPinchStart.viewport.zoom * (distance / mapPinchStart.distance), mapPinchStart.anchor, anchor);
    return;
  }

  if (!mapPanStart || event.pointerId !== mapPanStart.pointerId) return;
  const dx = event.clientX - mapPanStart.startX;
  const dy = event.clientY - mapPanStart.startY;
  if (Math.abs(dx) + Math.abs(dy) < 2) return;
  applyMapViewport({ panX: mapPanStart.panX + dx, panY: mapPanStart.panY + dy });
});

function endMapPan(event) {
  if (!event || !activeMapPointers.has(event.pointerId)) return;
  const pointerId = event.pointerId;
  activeMapPointers.delete(pointerId);
  try {
    if ($("worldMap").hasPointerCapture(pointerId)) $("worldMap").releasePointerCapture(pointerId);
  } catch {
    // Pointer capture may already have been released by the browser.
  }

  mapPinchStart = null;
  if (activeMapPointers.size === 1) {
    const [remainingId, point] = activeMapPointers.entries().next().value;
    mapPanStart = {
      pointerId: remainingId,
      startX: point.x,
      startY: point.y,
      panX: mapViewport.panX,
      panY: mapViewport.panY,
    };
  } else {
    mapPanStart = null;
  }
  $("worldMap").classList.toggle("is-dragging", activeMapPointers.size > 0);
}
$("worldMap").addEventListener("pointerup", endMapPan);
$("worldMap").addEventListener("pointercancel", endMapPan);
$("worldMap").addEventListener("lostpointercapture", endMapPan);
$("worldMap").addEventListener("wheel", event => {
  event.preventDefault();
  if (!event.deltaY) return;
  applyAnchoredMapZoom(mapViewport, nextMapZoom(mapViewport.zoom, event.deltaY < 0 ? 0.1 : -0.1),
    mapGestureAnchor(event.clientX, event.clientY));
}, { passive: false });
window.addEventListener("resize", () => applyMapViewport());
window.addEventListener("coi:refresh-world",()=>{
  if(state&&!busy)void refreshState().catch(error=>setStatus(error.message,true));
});

function showWorldSessionRecovery() {
  setStatus("O navegador bloqueou o armazenamento da sessão. Nenhum novo reino será criado automaticamente.", true);
  const notice = $("marchNotice");
  notice.replaceChildren(document.createTextNode("Permita o armazenamento do site e "));
  const retry = make("button", "", "Tentar novamente");
  retry.type = "button";
  retry.id = "retryWorldSession";
  retry.addEventListener("click", () => {
    const checked = readWorldSession();
    if (checked.blocked) { setStatus("O armazenamento da sessão continua bloqueado.", true); return; }
    token = checked.token;
    void connect();
  });
  const link = make("a", "", "Acessar minha conta");
  link.href = "/account.html";
  notice.append(retry, document.createTextNode(" ou "), link);
}
async function connect() {
  if (!token) {
    const checked = readWorldSession();
    token = checked.token;
    if (!token && checked.blocked) { showWorldSessionRecovery(); return; }
    if (!token) { location.replace("/kingdom.html"); return; }
  }
  setStatus("Sincronizando territórios…");
  try {
    await refreshState();
    await updateRealmCards();
    setStatus("● Reino sincronizado");
  } catch (error) {
    setStatus(error.message, true);
    const notice = $("marchNotice");
    notice.replaceChildren(document.createTextNode(error.message));
    if (error.status === 401 || error.status === 403) {
      const account = make("a", "", "Acessar minha conta");
      account.href = "/account.html";
      notice.append(document.createTextNode(" "), account);
    }
  }
}
connect();
const realtimeRefresh=createWorldInvalidationScheduler({onRefresh:()=>{
  if(document.hidden||busy||!token)return;
  window.dispatchEvent(new Event("coi:refresh-monsters"));
  window.dispatchEvent(new Event("coi:refresh-resource-nodes"));
  refreshState({background:true}).catch(()=>{/* periodic polling remains available */});
  updateRealmCards({background:true});
}});
if(typeof WebSocket==="function")startRealtimePresence({onWorldChanged:()=>{
  if(!document.hidden&&token)realtimeRefresh.notify();
}});
document.addEventListener("visibilitychange",()=>{if(document.hidden)realtimeRefresh.cancel();});
window.addEventListener("pagehide",()=>realtimeRefresh.cancel());
window.setInterval(() => {
  if (document.hidden || busy || !token) return;
  refreshState({background:true}).catch(error => setStatus(error.message, true));
}, worldPollInterval(15000,3000));
window.setInterval(() => { if(!document.hidden&&!busy&&token) updateRealmCards({background:true}); },worldPollInterval(60000,12000));
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !busy && token) refreshState({background:true}).catch(error => setStatus(error.message, true));
});
window.addEventListener("coi:app-resume", event => {
  if (event.detail?.reason === "online" && !busy && token) {
    refreshState({background:true}).catch(error => setStatus(error.message, true));
  }
});
