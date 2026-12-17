import { expeditionVisualRows, worldRenderMarches, expeditionVisualCue } from "./scripts/resource-expedition-visuals.js";
import { castleCityArtId } from "./scripts/castle-skin-visuals.js";
import { createEntityArtElement, worldResourceArt } from "./scripts/kingdom-2d-art-atlas.js";
import { throneVisualState, worldCastleTier, worldHomePosition, territoryRelation, worldTerritoryPoint, worldAbsolutePoint } from "./scripts/world-map-visual-state.js";
import { clampMapViewport, mapViewportTransform, nextMapZoom, tacticalWorldBounds, tacticalWorldPoint, anchoredMapZoom, tacticalWorldCoordinate, layoutTacticalMarkers, WORLD_MAP_ZOOM_LEVELS } from "./world-map-viewport.js";
import { canonicalMarchTarget, createServerClock, marchVisualPoint, marchVisualProgress, marchTimestamp, readMarchComposition, marchCountdown, prioritizeMarches } from "./scripts/march-visual-path.js";
import { createWorldRefreshGate, createWorldInvalidationScheduler, worldPollInterval } from "./scripts/world-state-refresh.js";
import { startRealtimePresence } from "./scripts/realtime-client.js";
import { createOverflowPanel } from "./scripts/expedition-overflow-panel.js";
import { monsterPresentation } from "./scripts/monster-dragon-visual.js";
import { marchDragonArt, marchDragonRarity, marchCompanionLabel, marchDragonTitle } from "./scripts/march-dragon-visual.js";
import { marchFormationSummary, marchRouteGeometry, marchRouteProgress } from "./scripts/march-presentation.js";
import { ICE_THRONE_CENTER, isIceThroneCenter } from "./scripts/ice-throne-center.js";

const API = "/api";
const $ = id => document.getElementById(id);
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
let selectedUnits = {};
let busy = false;
let mapCoordinateSyncFailed = false;
const worldRefreshGate=createWorldRefreshGate();
const realmRefreshGate=createWorldRefreshGate();
const sectorRefreshGate=createWorldRefreshGate();
const worldClock=createServerClock();
let mapSector=null;
let mapViewport = { zoom: 1, panX: 0, panY: 0 };
const mapMaxZoom = 5;
let tacticalBounds=tacticalWorldBounds(null);
const activeMapPointers = new Map();
let mapPanStart = null;
let mapPinchStart = null;
const requestedTerritorySearch = new URLSearchParams(location.search).get("search") || "";
let requestedTerritoryApplied = false;
const normalizeTerritorySearch = value => String(value || "").normalize("NFKD").replace(/[\p{M}]/gu, "").toLocaleLowerCase("pt-BR").trim();

function setStatus(message, error = false) {
  if($("status").textContent !== message)$("status").textContent = message;
  $("status").classList.toggle("error", error);
}
function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}
// Trono de Gelo pintado no centro do mapa (X 0 · Z 0): arte própria sobre o
// marcador central existente, sem sistema novo. Proposta visual aguardando
// homologação — a Guerra do Trono real segue as regras do servidor.
function iceThroneArt() {
  const art = make("img", "territory-throne-art territory-throne-art--gelo");
  art.src = ICE_THRONE_CENTER.art;
  art.alt = "";
  art.loading = "lazy";
  art.decoding = "async";
  art.setAttribute("aria-hidden", "true");
  const marker = make("span", "territory-throne-illustration");
  marker.append(art);
  return marker;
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
function territoryOwner(territory) {
  if (!territory.owner_kingdom_id) return "Território neutro";
  return Number(territory.owner_kingdom_id) === Number(state?.kingdom?.id)
    ? "Seu reino"
    : territoryRelation(territory,state?.kingdom?.id,state?.alliance?.tag)==="ally" ? "Reino aliado" : "Outro reino";
}
// Níveis em algarismos romanos no mapa, padrão CoK MOD (XX, XXX, XLVII).
// Só apresentação: o nível canônico continua arábico no aria-label e no servidor.
function toRoman(value) {
  if (!Number.isSafeInteger(value) || value < 1 || value > 3999) return "";
  const table = [[1000,"M"],[900,"CM"],[500,"D"],[400,"CD"],[100,"C"],[90,"XC"],[50,"L"],[40,"XL"],[10,"X"],[9,"IX"],[5,"V"],[4,"IV"],[1,"I"]];
  let rest = value, out = "";
  for (const [num, sym] of table) while (rest >= num) { out += sym; rest -= num; }
  return out;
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
  const left = marker.offsetLeft + (parseFloat(marker.style.getPropertyValue("--pin-x")) || 0) - width / 2;
  const top = marker.offsetTop + (parseFloat(marker.style.getPropertyValue("--pin-y")) || 0) - height / 2;
  applyMapViewport({ zoom, panX: -left * zoom, panY: -top * zoom });
  map.scrollIntoView({ block: "nearest" });
  marker.focus({ preventScroll: true });
}
export function setResourceExpedition(node) {
  selectedResourceNode = node;
  if (node) {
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
    maxZoom: mapMaxZoom,
    width: map.clientWidth,
    height: map.clientHeight,
  });
  content.style.transform = mapViewportTransform({ ...mapViewport, maxZoom: mapMaxZoom });
  $("mapScale").textContent = Math.round(mapViewport.zoom * 100) + "%";
  const preset = $("mapZoomPreset");
  if (preset) preset.value = WORLD_MAP_ZOOM_LEVELS.includes(mapViewport.zoom) ? String(mapViewport.zoom) : "";
  renderTacticalHud();
  window.dispatchEvent(new Event("coi:map-viewport-changed"));
}
// A schematic overview of the loaded data, not a second 3D renderer.
let hudSnapshot = "";
function renderTacticalHud() {
  const canvas = $("mapMiniMap"), readout = $("mapCoordinateReadout"), summary = $("mapMiniMapSummary");
  if (!canvas || !readout || !summary || !state?.kingdom) return;
  const absolute = state.worldCoordinateSpace === "absolute-v1";
  const home = tacticalHome(), rows = mapTerritories();
  const center = mapSector ? {x:mapSector.x,z:mapSector.z} : home;
  canvas.style.cursor = absolute ? "crosshair" : "default";
  const coordinateText = absolute && Number.isFinite(center?.x) && Number.isFinite(center?.z)
    ? "X " + Math.round(center.x) + " · Z " + Math.round(center.z) + (mapSector ? " · setor" : " · castelo")
    : "Coordenadas locais";
  if (readout.textContent !== coordinateText) readout.textContent = coordinateText;
  const filter = $("mapMiniMapFilter")?.value || "all";
  const visible = rows.filter(row => filter === "all" || (filter === "castle" ? row.territory_kind === "castle" : filter === "throne" ? row.territory_kind === "throne" : row.territory_kind !== "castle" && row.territory_kind !== "throne" && Boolean(RESOURCE[row.resource_type])));
  const snapshot = JSON.stringify([absolute,tacticalBounds,home,visible.map(row=>[row.id,worldTerritoryPoint(state,row),row.territory_kind,row.resource_type,row.owner_kingdom_id,row.alliance_tag]),filter]);
  if (snapshot === hudSnapshot) return;
  hudSnapshot = snapshot;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0,0,w,h);
  ctx.fillStyle="#192d2a";ctx.fillRect(0,0,w,h);
  ctx.strokeStyle="#385149";
  for (let i=1;i<5;i++){ctx.beginPath();ctx.moveTo(i*w/5,0);ctx.lineTo(i*w/5,h);ctx.moveTo(0,i*h/5);ctx.lineTo(w,i*h/5);ctx.stroke();}
  const point = (x,z) => projectTacticalPoint(Number(x),Number(z));
  function draw(p,color,size) {
    if(!p || p.left<0 || p.left>100 || p.top<0 || p.top>100) return;
    ctx.fillStyle=color;ctx.fillRect(p.left*w/100-size/2,p.top*h/100-size/2,size,size);
  }
  for(const row of visible){
    // Legado: castelos chegam relativos, o resto absoluto — normalizar para
    // o mesmo quadro antes de desenhar, senão o minimapa desloca os nós.
    const at=worldTerritoryPoint(state,row);
    if(!at||!pointInMapSector(at.x,at.z))continue;
    // Minimapa por relação, padrão CoK MOD: ouro do trono, verde do próprio
    // reino, teal do aliado, vermelho do inimigo, azul do neutro.
    const relation=territoryRelation(row,state?.kingdom?.id,state?.alliance?.tag);
    const color=row.territory_kind==="throne"?"#f5ce62":row.territory_kind==="castle"
      ?(relation==="owned"?"#79d49a":relation==="ally"?"#2dd4bf":relation==="enemy"?"#ef4444":"#b8d3ec")
      :relation==="ally"?"#2dd4bf":"#77c5a0";
    draw(point(at.x,at.z),color,row.territory_kind==="throne"?8:4);
  }
  if(home && pointInMapSector(home.x,home.z))draw(point(home.x,home.z),"#ffffff",7);
  summary.textContent = visible.length + " de " + rows.length + " territórios carregados";
}
$("mapMiniMapFilter")?.addEventListener("change",renderTacticalHud);
const miniMap = $("mapMiniMap");
function navigateMiniMap(event) {
  if(state?.worldCoordinateSpace!=="absolute-v1" || !state?.kingdom || !miniMap) return;
  const rect=miniMap.getBoundingClientRect();
  const w=miniMap.clientWidth,h=miniMap.clientHeight;
  if(!(w>0&&h>0))return;
  const target=tacticalWorldCoordinate(
    100*(event.clientX-rect.left-miniMap.clientLeft)/w,
    100*(event.clientY-rect.top-miniMap.clientTop)/h,tacticalBounds);
  if(!target || Math.abs(target.x)>1000000 || Math.abs(target.z)>1000000)return;
  $("mapSectorX").value=String(target.x);
  $("mapSectorZ").value=String(target.z);
  void visitSector(target.x,target.z);
}
miniMap?.addEventListener("click",navigateMiniMap);

function mapGestureAnchor(x, y) {
  const map = $("worldMap");
  const rect = map.getBoundingClientRect();
  return { x: x - rect.left - map.clientLeft - map.clientWidth / 2,
    y: y - rect.top - map.clientTop - map.clientHeight / 2 };
}
function applyAnchoredMapZoom(viewport, zoom, from, to = from) {
  const map = $("worldMap");
  applyMapViewport(anchoredMapZoom({
    viewport, zoom, from, to, width: map.clientWidth, height: map.clientHeight, maxZoom: mapMaxZoom,
  }));
}
function changeMapZoom(delta) {
  applyAnchoredMapZoom(mapViewport, (delta > 0 ? WORLD_MAP_ZOOM_LEVELS.find(level => level > mapViewport.zoom) ?? mapMaxZoom : [...WORLD_MAP_ZOOM_LEVELS].reverse().find(level => level < mapViewport.zoom) ?? 1), { x: 0, y: 0 });
}
function resetMapViewport() {
  mapViewport = { zoom: 1, panX: 0, panY: 0 };
  applyMapViewport();
}
export function tacticalHome(){
  return worldHomePosition({worldCoordinateSpace:state?.worldCoordinateSpace,homeX:state?.kingdom?.map_x,homeZ:state?.kingdom?.map_z,territories:state?.territories});
}
export function worldOverlayPoint(x,z){return worldAbsolutePoint(state,x,z);}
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
  const content=$('mapContent');
  for (const {node:marker,route} of tacticalMarchPool.values()) {
    const { x, z, start, end, originX, originZ } = marker.dataset;
    const origin=originX===undefined?home:{x:Number(originX),z:Number(originZ)};
    if(!origin)continue;
    const target={x:Number(x),z:Number(z)};
    const point=marchVisualPoint(origin,target,marchVisualProgress(now,Number(start),Number(end)));
    const projected=projectTacticalPoint(point.x,point.z);
    marker.toggleAttribute("data-outside-sector",!pointInMapSector(point.x,point.z));
    setMarkerPosition(marker,projected);
    if(route){
      const geometry=marchRouteGeometry(projectTacticalPoint(origin.x,origin.z),projectTacticalPoint(target.x,target.z),content.clientWidth,content.clientHeight);
      route.hidden=!geometry;
      if(geometry){
        route.style.left=geometry.left+"%";route.style.top=geometry.top+"%";
        route.style.width=geometry.length+"px";
        route.style.transform="translateY(-50%) rotate("+geometry.angle+"rad)";
        route.style.setProperty("--march-progress",String(marchRouteProgress(now,Number(start),Number(end))));
      }
      route.toggleAttribute("data-outside-sector",!pointInMapSector(point.x,point.z));
    }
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
    if (next.get(id)?.node !== entry.node) { entry.node.remove(); entry.route?.remove(); }
  }
}
const markerSelector = ".map-center,.territory-pin,.resource-node-pin,.world-monster-pin";
let tacticalLayoutFrame = null;
function scheduleTacticalMarkerLayout() {
  if (tacticalLayoutFrame !== null) return;
  tacticalLayoutFrame = requestAnimationFrame(() => {
    tacticalLayoutFrame = null;
    const map = $("worldMap"), content = $("mapContent");
    if (!map || !content) return;
    const markers = [...content.querySelectorAll(markerSelector)];
    const fallback = map.classList.contains("map-3d-fallback");
    const candidates = fallback ? markers.filter(node => !node.hidden &&
      !node.hasAttribute("data-outside-sector") && node.style.left.endsWith("%") &&
      node.style.top.endsWith("%") && node.offsetWidth > 0 && node.offsetHeight > 0 &&
      getComputedStyle(node).visibility!=="hidden") : [];
    const priority = node => node.matches(".map-center") ? 0 : node.matches(".throne") ? 1 :
      node.matches(".selected") ? 2 : node.matches(".castle") ? 3 : node.matches(".world-monster-pin") ? 4 : 5;
    candidates.sort((a,b) => priority(a)-priority(b));
    const footprints = candidates.map(node => {
      const halfWidth = node.offsetWidth/2, halfHeight = node.offsetHeight/2;
      const label = node.matches(".territory-pin,.map-center") ? node.querySelector(":scope > small") : null;
      const labelWidth = label?.offsetWidth || 0;
      const labelBottom = labelWidth ? label.offsetTop + label.offsetHeight - halfHeight : 0;
      return {x:node.offsetLeft,y:node.offsetTop,left:Math.max(halfWidth,labelWidth/2),
        right:Math.max(halfWidth,labelWidth/2),top:halfHeight,bottom:Math.max(halfHeight,labelBottom),
        halfWidth,halfHeight,fixed:node.matches(".map-center")};
    });
    const offsets = layoutTacticalMarkers(footprints,content.clientWidth,content.clientHeight);
    const positions = new Map(candidates.map((node,index)=>[node,{...offsets[index],...footprints[index]}]));
    for (const node of markers) {
      const {dx=0,dy=0,halfWidth=0,halfHeight=0} = positions.get(node) || {};
      if (!dx && !dy) {
        if (node.hasAttribute("data-tactical-offset")) {
          node.removeAttribute("data-tactical-offset");
          for (const property of ["--pin-x","--pin-y","--pin-line","--pin-inset","--pin-angle"]) node.style.removeProperty(property);
        }
        continue;
      }
      const distance = Math.hypot(dx,dy);
      const inset = Math.min(dx ? halfWidth*distance/Math.abs(dx) : Infinity,
        dy ? halfHeight*distance/Math.abs(dy) : Infinity);
      const props = {"--pin-x":dx+"px","--pin-y":dy+"px","--pin-line":Math.max(0,distance-inset)+"px",
        "--pin-inset":inset+"px","--pin-angle":Math.atan2(-dy,-dx)+"rad"};
      for (const [property,value] of Object.entries(props)) {
        if (node.style.getPropertyValue(property)!==value) node.style.setProperty(property,value);
      }
      node.setAttribute("data-tactical-offset","");
    }
  });
}
const tacticalMap = $("worldMap"), tacticalContent = $("mapContent");
if (tacticalMap && tacticalContent) {
  if (typeof ResizeObserver === "function") new ResizeObserver(scheduleTacticalMarkerLayout).observe(tacticalMap);
  const observer = new MutationObserver(records => {
    if (records.some(({target,addedNodes,removedNodes}) => target===tacticalMap ||
      (target===tacticalContent && [...addedNodes,...removedNodes].some(node=>node.matches?.(markerSelector))) ||
      target.closest?.(markerSelector))) scheduleTacticalMarkerLayout();
  });
  observer.observe(tacticalMap,{childList:true,subtree:true,attributes:true,attributeFilter:["class","hidden","data-outside-sector","data-density-hidden"]});
  for(const name of ["coi:tactical-bounds-changed","coi:world-map-2d-fallback","coi:world-map-3d-ready"])
    window.addEventListener(name,scheduleTacticalMarkerLayout);
  tacticalContent.addEventListener("focusin",scheduleTacticalMarkerLayout);
  tacticalContent.addEventListener("focusout",scheduleTacticalMarkerLayout);
  document.fonts?.ready.then(scheduleTacticalMarkerLayout);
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
    allianceTag: state.alliance?.tag || "",
    worldCoordinateSpace:state.worldCoordinateSpace,
    homeX:state.kingdom?.map_x,homeZ:state.kingdom?.map_z,
    castleSkinId: Number(state.kingdom?.equipped_skin_id || 0),
    castleLevel: Number(state.kingdom?.castle_level || 1),
    dragon: state.dragon || null,
    throneShielded:state.throne?.shielded===true,
    thronePhase:state.throne?.phase,
    throneClaimed:Boolean(state.throne?.kingAllianceId || state.throne?.occupantAllianceId)
  };
  const buttonRefs = new Map();
  const homeLocation=tacticalHome();
  const projectedHome=homeLocation?projectTacticalPoint(homeLocation.x,homeLocation.z):null;
  const homeName=state.kingdom.kingdom_name||"Seu castelo";
  const homeLevel=Number.isSafeInteger(visualState.castleLevel)&&visualState.castleLevel>0?visualState.castleLevel:1;
  const persistedPrestige=Number(state.castleVip?.level ?? state.kingdom?.prestige ?? 0);
  const homePrestige=Number.isInteger(persistedPrestige)&&persistedPrestige>=1&&persistedPrestige<=7?persistedPrestige:0;
  visualState.castlePrestige=homePrestige;
  const prestigeSuffix=homePrestige?" · P"+fmt(homePrestige):"";
  const homeKey=JSON.stringify([visualState.castleSkinId,homeName,homeLevel,homePrestige]);
  const homeSummary=$("mapHomeSummary");
  if(homeLocation&&pointInMapSector(homeLocation.x,homeLocation.z)&&projectedHome){
    if(!homeMarker||homeMarker.key!==homeKey||homeMarker.node.parentNode!==root){
      homeMarker?.node.remove();
      const home=make("div","map-center");
      const skinArt=castleCityArtId(visualState.castleSkinId);
      const homeTier=worldCastleTier(homeLevel);
      const homeArtId=skinArt==="castle"&&homeTier>1?"castle-stage-"+homeTier:skinArt;
      const homeArt=createEntityArtElement({kind:"symbol",src:"/assets/art/buildings/icons.svg#"+homeArtId,viewBox:"0 0 100 90"},document);
      const homeCaption=make("small","",homeName+" · ");
      homeCaption.append(make("span","home-castle-level","Nv. "+fmt(homeLevel)));
      if(homePrestige)homeCaption.append(make("span","home-castle-prestige",prestigeSuffix));
      home.setAttribute("role","img");
      home.setAttribute("aria-label",homeName+", castelo nível "+fmt(homeLevel)+(homePrestige?", Prestígio P"+fmt(homePrestige):""));
      home.append(homeArt,homeCaption);
      homeMarker={key:homeKey,node:home};
      newMarkers.append(home);
    }
    setMarkerPosition(homeMarker.node,projectedHome);
    if(homeSummary){
      const caption="Seu castelo: "+homeName+" · Nv. "+fmt(homeLevel)+prestigeSuffix;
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
    const resource = isThrone?{label:"Trono Imperial"}:
      isCastle?{icon:"🏰",label:"Castelo de jogador"}:
      (RESOURCE[territory.resource_type]||{icon:"📍",label:"Território"});
    const terrain = TERRAIN[territory.terrain] || { icon: "🗺️", label: "Terreno" };
    const owner = territoryOwner(territory);
    const id=Number(territory.id);
    // Castelo em chamas: a própria marcha de ataque do jogador a caminho do
    // castelo. Marchas inimigas não chegam ao cliente (state.marches só traz
    // as do próprio reino) — ver o README da melhoria 3.
    const underAttack = isCastle && (state.marches || []).some(march =>
      march.status === "marching" && march.march_type === "attack" &&
      Number(march.target_territory_id) === id);
    if(nextTerritoryPool.has(id))continue;
    // Mesmo quadro para todas as linhas: no legado, castelos vizinhos chegam
    // relativos ao castelo e o resto absoluto (ver worldTerritoryPoint).
    const at=worldTerritoryPoint(visualState,territory);
    if(!at)continue;
    const projected=projectTacticalPoint(at.x,at.z);
    if(!projected)continue;
    const selected=id===Number(selectedTerritoryId);
    const relation = territoryRelation(territory, state?.kingdom?.id, state?.alliance?.tag);
    const className="territory-pin" +
      (relation === "owned" ? " owned" : relation === "ally" ? " ally" : relation === "enemy" ? " enemy" : "") +
      (isCastle ? " castle" : "") + (isThrone ? " throne" : "") +
      (selected ? " selected" : "") +
      (underAttack ? " under-attack" : "");
    const contentKey=JSON.stringify([territory.territory_kind,territory.resource_type,territory.terrain,owner,territory.name,territory.commander_name,territory.power,territory.castle_skin_id,territory.castle_level??territory.level,underAttack]);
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
    button.setAttribute("aria-label", isThrone
      ? ICE_THRONE_CENTER.name + ", " + ICE_THRONE_CENTER.coordsLabel + ", centro do mapa, " + resource.label + ", " + owner + ". " + ICE_THRONE_CENTER.note
      : territory.name + ", " + (isCastle ? "castelo de " + (territory.commander_name || "outro comandante") : terrain.label) + ", " + owner);
    button.title = isThrone
      ? ICE_THRONE_CENTER.name + " · " + ICE_THRONE_CENTER.coordsLabel + " · centro do mapa · " + owner
      : isCastle
      ? territory.name + " · " + (territory.commander_name || "Comandante") + " · poder " + fmt(territory.power)
      : territory.name + " · " + resource.label + " · " + owner;
    if (isCastle) {
      const skinArt = castleCityArtId(territory.castle_skin_id);
      const tier = worldCastleTier(territory.castle_level ?? territory.level);
      const artId = skinArt === "castle" && tier > 1 ? "castle-stage-" + tier : skinArt;
      const portrait = createEntityArtElement({
        kind:"symbol",src:"/assets/art/buildings/icons.svg#"+artId,viewBox:"0 0 100 90"
      }, document);
      portrait.classList.add("territory-castle-art");
      button.append(portrait);
      const level = Number(territory.castle_level ?? territory.level);
      if (Number.isSafeInteger(level) && level > 0) {
        const levelBadge = make("span", "territory-castle-level", toRoman(level));
        levelBadge.setAttribute("aria-hidden", "true");
        button.setAttribute("aria-label", button.getAttribute("aria-label") + ", nível " + fmt(level));
        button.append(levelBadge);
      }
      if (underAttack) {
        const fire = make("span", "territory-castle-fire", "🔥");
        fire.setAttribute("aria-hidden", "true");
        button.append(fire);
        button.setAttribute("aria-label", button.getAttribute("aria-label") + ", ataque a caminho");
      }
    } else {
      button.append(isThrone ? iceThroneArt() : (worldResourceArt(territory.resource_type,document)||make("span", "", resource.icon)));
    }
    button.append(make("small", "", isThrone ? ICE_THRONE_CENTER.shortName : territory.name));
    }
    if(!reused){
      button.addEventListener("click", () => {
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
    // Alvo no mesmo quadro da origem: expedição e alvo canônico só existem
    // no absoluto; no legado, a linha do território é normalizada e o
    // monstro (absoluto) é convertido — senão a marcha desloca.
    const rowTarget=(march.expeditionTarget||march.march_type==="hunt")?null:territoryById.get(Number(march.target_territory_id));
    const target=march.expeditionTarget||(march.march_type==="hunt"?worldAbsolutePoint(visualState,march.monster_x,march.monster_z):
      canonicalMarchTarget(march,visualState.worldCoordinateSpace)||(rowTarget?worldTerritoryPoint(visualState,rowTarget):null));
    if(!target||target.x==null||target.z==null)continue;
    if(!homeLocation&&!march.expeditionOrigin)continue;
    const cue=expeditionVisualCue(march);
    const baseId=JSON.stringify([march.expeditionId?"expedition":"legacy",march.id??null]);
    const id=march.id==null||nextMarchPool.has(baseId)?JSON.stringify([baseId,index]):baseId;
    const previous=tacticalMarchPool.get(id);
    const reused=previous?.node.parentNode===root;
    const marker=reused?previous.node:make("span","tactical-march");
    const route=reused&&previous.route?previous.route:make("span","march-route");
    route.dataset.type=march.march_type;route.setAttribute("aria-hidden","true");
    const formation=marchFormationSummary(march.units_json);
    if(formation.total>0)marker.dataset.troops=fmt(formation.total);else delete marker.dataset.troops;
    const glyph=cue?.glyph||(march.march_type==="gather"?"◆":"⚑");
    const dragonArt=marchDragonArt(march.companion?.dragon);
    if(dragonArt){
      // Dragão acompanhante: arte pintada oficial voando com a marcha,
      // moldura por raridade; sem arte válida, volta ao glifo.
      marker.classList.add("has-dragon");
      marker.dataset.rarity=marchDragonRarity(march.companion.dragon);
      marker.title=marchDragonTitle(march.companion);
      let img=marker.querySelector("img");
      if(!img){img=document.createElement("img");img.alt="";img.loading="lazy";marker.replaceChildren(img);}
      if(img.getAttribute("src")!==dragonArt)img.src=dragonArt;
    }else{
      marker.classList.remove("has-dragon");delete marker.dataset.rarity;marker.removeAttribute("title");
      if(marker.textContent!==glyph)marker.textContent=glyph;
    }
    marker.dataset.type=march.march_type;
    if(cue){marker.dataset.phase=cue.phase;marker.dataset.loaded=String(cue.loaded);}
    else{delete marker.dataset.phase;delete marker.dataset.loaded;}
    marker.dataset.x=target.x;marker.dataset.z=target.z;
    if(march.expeditionOrigin){marker.dataset.originX=march.expeditionOrigin.x;marker.dataset.originZ=march.expeditionOrigin.z;}
    else{delete marker.dataset.originX;delete marker.dataset.originZ;}
    marker.dataset.start=marchTimestamp(march.started_at);marker.dataset.end=marchTimestamp(march.arrives_at);
    marker.setAttribute("aria-hidden","true");
    nextMarchPool.set(id,{node:marker,route});
    if(!reused)newMarkers.append(route,marker);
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
// The slider edits only the pending formation. Keep each unit and tier separate.
function marchStacks(){
  return (state?.troops || []).filter(unit => Object.hasOwn(UNIT_NAMES,unit.unit_type)
    && Number.isSafeInteger(Number(unit.tier)) && Number(unit.tier) >= 1 && Number(unit.tier) <= 19
    && Number.isSafeInteger(Number(unit.quantity)) && Number(unit.quantity)>0);
}
function formationLimit(){
  const capacity=Number(state?.marchCapacity?.maximum);
  if(!Number.isSafeInteger(capacity)||capacity<1)return 0;
  return Math.min(capacity,marchStacks().reduce((n,row)=>n+Math.min(10000,Number(row.quantity)),0));
}
function updateMarchCapacityLabel(){
 const label=$("marchCapacity");
 if(!label)return;
 const cap=Math.max(0,Number(state?.marchCapacity?.maximum)||0);
 const total=Object.values(selectedUnits).reduce((sum,value)=>sum+Math.max(0,Math.floor(Number(value)||0)),0);
 const range=$("troopSlider");
 const limit=formationLimit();
 range.max=String(limit);
 range.value=String(Math.min(total,limit));
 range.disabled=busy||mapCoordinateSyncFailed||!limit;
 range.setAttribute("aria-valuetext",fmt(Math.min(total,limit))+" de "+fmt(limit)+" tropas");
 $("troopSliderCount").textContent=fmt(total)+" / "+fmt(limit);
 $("troopSliderHint").textContent=total>limit?"Reduza a formação para enviar a marcha.":
   !limit?"Sem tropas ou capacidade disponível.":"Ajuste o total ou escolha cada tropa abaixo.";
 const slots=state?.marchSlots||{active:0,max:1,available:1};
 label.textContent="Formação: "+fmt(total)+" / "+fmt(cap)+" tropas. "+fmt(slots.active)+" / "+fmt(slots.max)+" marchas em andamento. "+
   "Castelo, academia, herói "+(state?.marchCapacity?.heroRarity||"")+
   " e pesquisa militar aumentam esse limite.";
 label.style.color=total>cap?"#ffc1ac":"#d6e2f0";
}
$("troopSlider").addEventListener("input",event=>{
  if(!event.target.disabled)applyMarchPreset("slider");
});
function applyMarchPreset(mode){
  const requested=$("troopSlider").valueAsNumber;
  if(busy||!state||mapCoordinateSyncFailed)return;
  if(mode==="clear"){clearMarchFormation();return;}
  const troops=marchStacks()
    .map(x=>({...x,key:x.unit_type+":"+Number(x.tier),usable:Math.min(10000,Math.floor(Number(x.quantity)))}));
  const cap=Math.max(0,Math.floor(Number(state?.marchCapacity?.maximum)||0));
  let remaining=mode==="slider"?clamp(Math.floor(requested)||0,0,formationLimit()):mode==="gather"?Math.min(cap,50):cap;
  const preference=["militia","spearman","swordsman","archer","crossbowman","cavalry","knight","catapult","ram","trebuchet","mage"];
  troops.sort((a,b)=>(preference.indexOf(a.unit_type)+1||99)-(preference.indexOf(b.unit_type)+1||99)||Number(a.tier)-Number(b.tier));
  const chosen={};
  // Preserve manual choices while growing the formation. Decrease from the
  // least preferred stacks first, without silently substituting other tiers.
  if(mode==="slider"){
    for(const troop of troops){
      const qty=Math.min(remaining,troop.usable,selectedUnits[troop.key]||0);
      if(qty>0){chosen[troop.key]=qty;remaining-=qty;}
    }
  }
  if(mode==="balanced"&&troops.length){
    const share=Math.floor(remaining/troops.length);
    for(const troop of troops){
      const qty=Math.min(share,troop.usable);
      if(qty>0){chosen[troop.key]=qty;remaining-=qty;}
    }
  }
  for(const troop of troops){
    if(remaining<1)break;
    const used=chosen[troop.key]||0;
    const qty=Math.min(remaining,troop.usable-used);
    if(qty>0){chosen[troop.key]=used+qty;remaining-=qty;}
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
  const available = marchStacks();
  const availableStacks = new Set(available.map(unit => unit.unit_type + ":" + Number(unit.tier)));
  for (const stackKey of Object.keys(selectedUnits)) {
    if (!availableStacks.has(stackKey)) delete selectedUnits[stackKey];
  }
  if (!available.length) {
    root.replaceChildren(make("div", "muted", "Você ainda não possui tropas disponíveis para marchar."));
    updateActionButtons();
    updateMarchCapacityLabel();
    return;
  }
  const rows = new Map(Array.from(root.children, row => [row.dataset.unitType, row]));
  for (const [stackKey, row] of rows) {
    if (!availableStacks.has(stackKey)) row.remove();
  }
  for (const unit of available) {
    const type = unit.unit_type;
    const tier = Number(unit.tier);
    const key = type + ":" + tier;
    const name = UNIT_NAMES[type] || type;
    let row = rows.get(key);
    if (!row) {
      row = make("div", "troop-row");
      row.dataset.unitType = key;
      const label = make("label", "");
      const input = make("input");
      input.type = "number";
      input.id = "march-unit-" + type + "-" + tier;
      input.min = "0";
      input.step = "1";
      input.inputMode = "numeric";
      input.setAttribute("aria-label", "Quantidade de " + name + " T" + tier);
      label.htmlFor = input.id;
      input.addEventListener("input", () => {
        selectedUnits[key] = clamp(Math.floor(Number(input.value) || 0), 0, Number(input.max));
        if (input.value && Number(input.value) !== selectedUnits[key]) input.value = String(selectedUnits[key]);
        updateActionButtons();
        updateMarchCapacityLabel();
      });
      input.addEventListener("blur", () => { input.value = String(selectedUnits[key] || 0); });
      row.append(label, input);
      root.append(row);
    }
    const [label, input] = row.children;
    label.textContent = name + " T" + tier + " · " + fmt(unit.quantity);
    input.max = String(Math.min(10000, Number(unit.quantity)));
    selectedUnits[key] = clamp(selectedUnits[key] || 0, 0, Number(input.max));
    const quantity = String(selectedUnits[key]);
    if (input.value !== quantity && (document.activeElement !== input || input.value !== "")) {
      input.value = quantity;
    }
  }
  updateActionButtons();
  updateMarchCapacityLabel();
}
function legacyWorldGatherEnabled(){return state?.legacyWorldGatherEnabled!==false;}
function updateActionButtons() {
  const unavailable=busy||mapCoordinateSyncFailed;
  updateMarchDragonButtons();
  $("troopSlider").disabled=unavailable||!formationLimit();
  for(const field of $("troops").querySelectorAll("input"))field.disabled=unavailable;
  const territory = getSelectedTerritory();
  const total=Object.values(selectedUnits).reduce((sum,value)=>sum+Math.max(0,Math.floor(Number(value)||0)),0);
  const hasTroops=total>0&&total<=Number(state?.marchCapacity?.maximum||0);
  const marchAvailable=Number(state?.marchSlots?.available??1)>0;
  const isCastle = territory?.territory_kind === "castle";
  const isThrone = territory?.territory_kind === "throne";
  const canVisit = Boolean(territory && !isCastle && !isThrone && territoryOwner(territory) !== "Outro reino");
  const hunting=Boolean(selectedHunt);
  for(const id of ["gather","scout","attack"])$(id).hidden=hunting||Boolean(selectedResourceNode)||(id==="gather"&&!legacyWorldGatherEnabled());
  $("hunt").hidden=!hunting;
  $("hunt").disabled=unavailable||!hasTroops||!marchAvailable||!hunting||Boolean(huntRestriction());
  if(hunting){
    const baseDamage=Object.entries(selectedUnits).reduce((sum,[stack,count])=>sum+(selectedHunt.progress?.unitDamage?.[stack]||0)*count,0);
    const attackBonus=Number(selectedHunt.progress?.attackBonusPercent)||0;
    const damage=Math.floor(baseDamage*(1+attackBonus/100));
    $("marchHint").textContent=huntRestriction()||
      (damage?"Dano previsto: "+fmt(Math.min(damage,selectedHunt.monster.hp))+" PV. ":"Escolha a formação. ")+"As tropas retornam após a expedição.";
  }
  $("gather").disabled = !legacyWorldGatherEnabled() || unavailable || !canVisit || !["food","wood","stone","iron"].includes(territory?.resource_type) || !hasTroops || !marchAvailable;
  $("scout").disabled = unavailable || !canVisit || !hasTroops || !marchAvailable;
  $("attack").disabled = unavailable || !territory || isCastle || isThrone || Boolean(territory.owner_kingdom_id) || !hasTroops || !marchAvailable;
  const siegeTotal=Object.values(selectedUnits).reduce((n,q)=>n+Number(q||0),0);
  $("throneAssault").hidden=!isThrone;
  for(const id of ["presetGather","presetBalanced","presetFill","presetClear"])$(id).disabled=unavailable;
  $("throneAssault").disabled=unavailable||!isThrone||state?.throne?.phase!=="contest"||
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
function throneHoldLabel(minutes) {
  return Number.isSafeInteger(minutes) && minutes>0 ? fmt(minutes)+" minutos" : "tempo definido pelo servidor";
}
function renderDetails() {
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
    const view=monsterPresentation(monster);
    root.append(make("div","territory-title",view.name+(view.seal?" · "+view.seal:"")));
    const grid=make("div","detail-grid");
    addStat(grid,"Nível e raridade","Nv. "+view.level+" · "+view.rarity+(view.element?" · "+view.element:""));
    addStat(grid,"Vida",view.hpPercentLabel+" · "+fmt(monster.hp)+" / "+fmt(monster.max_hp)+" PV");
    addStat(grid,"Coordenadas",view.coordsLabel+(view.habitat?" · "+view.habitat:""));
    if(view.rewardLines.length)addStat(grid,view.rewardNote,view.rewardLines.map(line=>line.text).join(" · "));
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
  const resource = RESOURCE[territory.resource_type] || { icon: "📍", label: "Recurso" };
  const terrain = TERRAIN[territory.terrain] || { icon: "🗺️", label: "Terreno" };
  const title=make("div",territory.territory_kind === "throne" ? "territory-title goat23-scene goat23-scene--throne" : "territory-title");
  const resourceArt=isIceThroneCenter(territory)?iceThroneArt():territory.territory_kind!=="castle"?worldResourceArt(territory.resource_type,document):null;
  title.append(resourceArt||make("span","",resource.icon),document.createTextNode(territory.name));
  root.append(title);
  root.append(make("p", "muted", territoryOwner(territory)));
  const grid = make("div", "detail-grid");
  const isCastle = territory.territory_kind === "castle";
  const isThrone = territory.territory_kind === "throne";
  if(isThrone){
    const imperialArt = make("figure", "imperial-throne-reference");
    const imperialImage = make("img", "imperial-throne-image");
    imperialImage.src = "/assets/art/castle/izzy-trono-imperial.webp";
    imperialImage.alt = "Arte oficial do Trono Imperial";
    imperialImage.width = 1024;
    imperialImage.height = 1024;
    imperialImage.loading = "lazy";
    imperialImage.decoding = "async";
    imperialArt.append(imperialImage, make("figcaption", "", "Arte oficial do Trono Imperial · referência visual do território central; não altera as regras do Trono de Gelo."));
    root.append(imperialArt);
    const throne=state.throne;
    const phases={shield:"Escudo de proteção",preparation:"Preparação",contest:"Guerra do Trono",recovery:"Recuperação"};
    addStat(grid,"Situação",phases[throne?.phase]||"Consultando o servidor");
    addStat(grid,"Escudo até",throne?.shieldUntil?new Date(throne.shieldUntil).toLocaleString("pt-BR"):"—");
    addStat(grid,"Aliança ocupante",throne?.occupantAllianceTag||"Nenhuma");
    addStat(grid,"Reino coroado",throne?.reigningKingdom||"Nenhum");
    addStat(grid,"Marco central",ICE_THRONE_CENTER.name+" · "+ICE_THRONE_CENTER.coordsLabel);
    addStat(grid,"Apresentação",ICE_THRONE_CENTER.note);
    addStat(grid,"Requisito","Aliança com no mínimo "+ICE_THRONE_CENTER.minimumAllianceMembers+" membros · Castelo 10 · cerco de 200 a 10.000 tropas");
    addStat(grid,"Regras de participação",ICE_THRONE_CENTER.participationRules.join(" "));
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
    ? "Castelo de outro comandante detectado. Você pode consultar comandante, poder e aliança; o envio de ataques PvP será ativado na Fase 10."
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
    if(!countdown)continue;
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
  const territories = new Map((state.territories || []).map(item => [Number(item.id), item.name]));
  const scoutReports=new Map();
  const gatherReports=new Map();
  for(const event of state.recentEvents||[]){
    const reports=event.event_type==="territory_scouted"?scoutReports:event.event_type==="territory_gathered"?gatherReports:null;
    if(!reports)continue;
    try{const report=JSON.parse(event.payload_json);if(Number.isSafeInteger(report.marchId)&&!reports.has(report.marchId))reports.set(report.marchId,report);}catch{}
  }
  for (const march of marches.slice(0, 10)) {
    const card = make("div", "march");card.dataset.type=march.march_type||"";
    const types={hunt:"Caça",gather:"Coleta",scout:"Exploração",attack:"Conquista",reinforce:"Reforço",return:"Retorno"};
    const statuses={marching:"Em marcha",completed:"Concluída",arrived:"Chegou",returning:"Retornando",cancelled:"Cancelada"};
    const title = make("strong", "", (types[march.march_type] || "Marcha") + " · " + (march.expeditionId?march.nodeId: march.monster_name || territories.get(Number(march.target_territory_id)) || "Território"));
    const date = march.arrives_at ? new Date(marchTimestamp(march.arrives_at)).toLocaleString("pt-BR") : "—";
    const head=make("div","march-head");
    head.append(make("span","march-type",types[march.march_type]||"Marcha"),title,
      make("span","march-status",march.expeditionPhase?({outbound:"A caminho da coleta",gathering:"No ponto de coleta",returning:"Retornando ao castelo"})[march.expeditionPhase]:statuses[march.status]||"Situação indisponível"));
    card.append(head);
    const targetPoint=canonicalMarchTarget(march,state.worldCoordinateSpace);
    if(targetPoint)card.append(make("div","muted","Destino X "+fmt(targetPoint.x)+" · Z "+fmt(targetPoint.z)+" · Clash of Izzy Oficial"));
    const formation=marchFormationSummary(march.units_json);
    if(formation.total>0){
      const troops=make("div","march-troops");
      troops.append(make("b","",fmt(formation.total)),make("span","","tropas em marcha"+(formation.highestTier>1?" · até T"+formation.highestTier:"")));
      card.append(troops);
      if(formation.categories.length){
        const categories=make("div","march-categories");
        for(const category of formation.categories){const chip=make("span","march-category-chip");if(category.art){const img=document.createElement("img");img.src=category.art;img.alt=category.artCaption||"";img.width=40;img.height=30;img.loading="lazy";img.decoding="async";chip.append(img);}chip.append(document.createTextNode(category.label+" "+fmt(category.count)));categories.append(chip);}
        card.append(categories);
      }
    }
    if(march.expeditionPhase==="returning")card.append(make("div","muted",march.cargoAmount>0?"Carga em transporte: "+fmt(march.cargoAmount)+" "+(RESOURCE[march.cargoResource]?.label||""):"Retorno sem carga"));
    if(march.status==="marching"){
      card.append(make("div","muted","Chegada prevista: "+(date==="Invalid Date"?"—":date)));
      if(marchCountdown(march)){
        const label=make("div","march-countdown");
        const bar=make("progress");
        bar.max=1;
        bar.style.width="100%";
        bar.setAttribute("aria-label","Progresso previsto da marcha");
        card.append(label,bar);
        marchCountdownRows.push({march,label,bar});
      }
    }
    const companionLabel=marchCompanionLabel(march.companion);
    if(companionLabel){
      const row=make("div","march-companion");
      const art=marchDragonArt(march.companion?.dragon);
      if(art){row.dataset.rarity=marchDragonRarity(march.companion.dragon);const img=document.createElement("img");img.src=art;img.alt=march.companion.dragon.name;img.loading="lazy";row.append(img);}
      row.append(make("span","companion-text",companionLabel));
      card.append(row);
    }
    const composition=readMarchComposition(march.units_json);
    if(composition.length)card.append(make("div","muted","Formação: "+composition.map(u=>UNIT_NAMES[u.type]+" T"+u.tier+" × "+fmt(u.count)).join(" · ")));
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
        const collect=make("button","secondary","Coletar e iniciar retorno");collect.type="button";collect.disabled=busy||mapCoordinateSyncFailed;
        collect.addEventListener("click",()=>void sendExpeditionAction("harvest",march.expeditionId));card.append(collect);
      }
      const recall=make("button","secondary","Recolher tropas");recall.type="button";recall.disabled=busy||mapCoordinateSyncFailed;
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
function updateMarchDragonButtons(){
  const options=$("marchDragonOptions")?.querySelectorAll("button.march-dragon-option");
  for(const option of options||[]){
    option.disabled=busy||mapCoordinateSyncFailed||option.getAttribute("aria-pressed")==="true";
  }
}
function renderMarchDragonSelect(){
  const root=$("marchDragonOptions");if(!root||!state)return;
  const owned=(Array.isArray(state.dragonCollection)?state.dragonCollection:[]).filter(d=>d.owned);
  root.replaceChildren();
  if(!owned.length){root.append(make("span","muted","Nenhum dragão na coleção ainda."));return;}
  for(const dragon of owned){
    const option=make("button","march-dragon-option");option.type="button";
    option.dataset.rarity=marchDragonRarity(dragon);
    option.setAttribute("aria-pressed",String(Boolean(dragon.equipped)));
    option.title=dragon.equipped?"Dragão que acompanha a próxima marcha":"Equipar para acompanhar a próxima marcha";
    const art=marchDragonArt(dragon);
    if(art){const img=document.createElement("img");img.src=art;img.alt="";img.loading="lazy";option.append(img);}
    const atk=Number(dragon.attackPercent),def=Number(dragon.defensePercent);
    option.append(make("span","",dragon.name+" · Nv. "+(dragon.level||1)+(Number.isFinite(atk)&&Number.isFinite(def)?" · ATQ +"+atk.toFixed(2).replace(".",",")+"% · DEF +"+def.toFixed(2).replace(".",",")+"%":"")+(dragon.equipped?" · na marcha":"")));
    option.addEventListener("click",()=>void equipMarchDragon(dragon.key));
    root.append(option);
  }
  updateMarchDragonButtons();
}
async function equipMarchDragon(dragonKey){
  const requestToken=token;
  if(busy||mapCoordinateSyncFailed||!requestToken||readWorldSession().token!==requestToken)return;
  busy=true;worldRefreshGate.invalidate();updateActionButtons();
  try{
    const result=await request("/game/action",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({type:"dragon_equip",dragonKey})});
    if(readWorldSession().token!==requestToken)return;
    worldRefreshGate.invalidate();
    applyWorldState(result);
    if(!state.dragonCollection?.some(dragon=>dragon.key===dragonKey&&dragon.equipped===true)){
      throw new Error("O servidor não confirmou o dragão selecionado.");
    }
    $("marchNotice").textContent="Dragão equipado: a nova seleção vale para as próximas marchas compatíveis.";
    setStatus("● Reino sincronizado");
  }catch(error){
    if(readWorldSession().token===requestToken){$("marchNotice").textContent=error.message;setStatus(error.message,true);}
  }finally{
    busy=false;if(readWorldSession().token===requestToken)updateActionButtons();
  }
}
function render() {
  renderMarchDragonSelect();
  renderResources();
  renderMap();
  renderDetails();
  renderMarches();
}
function renderSectorControls() {
  const enabled=state.worldCoordinateSpace==="absolute-v1";
  $("mapSector").hidden=!enabled;
  if(!enabled)return;
  $("realmNotice").textContent="Novos castelos entram no mundo principal do Clash of Izzy.";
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
  if(nextState.worldCoordinateSpace==="absolute-v1"&&!worldHomePosition({
    worldCoordinateSpace:nextState.worldCoordinateSpace,
    homeX:nextState.kingdom.map_x,homeZ:nextState.kingdom.map_z
  })){
    if(!mapCoordinateSyncFailed){
      mapCoordinateSyncFailed=true;
      if(state){updateActionButtons();renderMarches();}
      setStatus("Posição do castelo ainda não confirmada. Aguardando sincronização do mapa.",true);
    }
    throw new Error("Posição do castelo ainda não confirmada. Aguardando sincronização do mapa.");
  }
  const recoveringMap=mapCoordinateSyncFailed;
  mapCoordinateSyncFailed=false;
  const oldThrone=state?.throne||null;
  const previousRealm=Number(state?.kingdom?.map_region||1);
  worldClock.sync(nextState.serverTimeMs);
  state = nextState;
  overflowPanel.configure({enabled:state.resourceExpeditionOverflowEnabled===true,kingdomId:Number(state.kingdom.id),token});
  if(previousRealm!==Number(state.kingdom.map_region||1)){
    realmRefreshGate.invalidate();
    sectorRefreshGate.invalidate();
    mapSector=null;
  }
  if(oldThrone&&Number(oldThrone.realmId)===Number(state?.kingdom?.map_region||1))
    state.throne=oldThrone;
  if (!requestedTerritoryApplied && requestedTerritorySearch) {
    const query = normalizeTerritorySearch(requestedTerritorySearch);
    const territories = state.territories || [];
    const match = territories.find(item => normalizeTerritorySearch(item.name) === query)
      || territories.find(item => normalizeTerritorySearch(item.name).startsWith(query))
      || territories.find(item => normalizeTerritorySearch(item.name).includes(query));
    if (match) selectedTerritoryId = match.id;
    requestedTerritoryApplied = true;
  }
  if (!mapSector&&!selectedHunt&&!selectedResourceNode&&!getSelectedTerritory()&&state.territories?.length) selectedTerritoryId = state.territories[0].id;
  renderSectorControls();
  render();
  if(recoveringMap)setStatus("● Reino sincronizado");
}
async function sendExpeditionAction(action,id){
 if(busy||!token||readWorldSession().token!==token||!["harvest","recall"].includes(action))return;
 if(mapCoordinateSyncFailed)return;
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
  if(mapCoordinateSyncFailed||busy||getSelectedTerritory()?.territory_kind!=="throne"||state?.throne?.phase!=="contest")return;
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

async function sendMarch(marchType) {
  if (busy||mapCoordinateSyncFailed) return;
  const territory = getSelectedTerritory();
  const hunting=marchType==="hunt";
  if(!["gather","scout","attack","hunt"].includes(marchType)||$(marchType).disabled||$(marchType).hidden)return;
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
    if(hunting){pendingHunt=null;window.dispatchEvent(new Event("coi:refresh-monsters"));}
    window.dispatchEvent(new Event("coi:order-confirmed"));
    $("marchNotice").textContent = hunting?"Expedição de caça enviada.":result.message || "Marcha registrada pelo servidor.";
    setStatus("● Reino sincronizado");
  } catch (error) {
    if(hunting&&error.status>=400&&error.status<500){pendingHunt=null;window.dispatchEvent(new Event("coi:refresh-monsters"));}
    $("marchNotice").textContent = error.message;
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
$("mapZoomPreset").addEventListener("change", event => {
  const zoom = Number(event.target.value);
  if (WORLD_MAP_ZOOM_LEVELS.includes(zoom)) applyAnchoredMapZoom(mapViewport, zoom, { x: 0, y: 0 });
});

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
  applyAnchoredMapZoom(mapViewport, nextMapZoom(mapViewport.zoom, event.deltaY < 0 ? 0.1 : -0.1, mapMaxZoom),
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
