// GOAT 23 — Mapa do mundo: viewport melhorado.
//
// Substituição direta (drop-in) de `world-map-viewport.js` da main 5111b34.
// Tudo o que já existia continua com o mesmo nome e o mesmo comportamento;
// o que muda está marcado com "MELHORIA" e é só apresentação/navegação:
// nenhuma coordenada do servidor muda, nenhuma marcha muda de tempo e
// nenhum território muda de dono por causa deste arquivo.
//
// MELHORIAS:
//  1. Zoom em 5 níveis discretos [1, 1.5, 2, 3, 5] em vez de contínuo 1–3.
//     Nível 5 é para ler o nível do nó de recurso e o nome do castelo sem
//     abrir o painel; nível 1 é a visão de reino/zona (rótulos de zona).
//  2. `jumpToWorldPoint`: centralizar o mapa numa coordenada X:Z (o campo
//     "Ir para X:Z" do HUD). Só calcula a viewport; o carregamento do setor
//     continua sendo do servidor (`parseWorldSector` valida o pedido).
//  3. `minimapPoint` / `minimapViewportRect`: projeção do minimapa — o mesmo
//     espaço tático de `tacticalWorldBounds`, sem um segundo sistema de
//     coordenadas. Clique no minimapa -> `jumpToWorldPoint`.
//  4. `zoomLevelFor` / `mapZoomLabel`: o HUD mostra "Reino / Zona / Tático /
//     Detalhe" em vez de só "100%", e o mapa sabe quando mostrar rótulos
//     (zona em zoom 1, coordenadas em zoom >= 3).
//  5. `visibleResourceMarkerIds`: separação mínima de 44 px mantida; em
//     zoom 1 os nós sem prioridade são agrupados pelo chamador (o pin passa
//     a mostrar a contagem do grupo) em vez de sumirem sem aviso.
//
// Regra de segurança: este arquivo nunca decide nada — servidor (D1/Worker)
// continua autoritativo para posição, dono, marcha, caça e teletransporte.
// Teletransporte do jogador NÃO existe ainda; o salto por coordenada aqui é
// só navegação da câmera, não move o castelo.

export function clampMapViewport({ zoom = 1, panX = 0, panY = 0, width = 0, height = 0 } = {}) {
  const finite = (value, fallback = 0) => {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  };
  // MELHORIA: teto de zoom 3 -> 5 (níveis discretos abaixo).
  const safeZoom = Math.max(1, Math.min(5, finite(zoom, 1)));
  const safeWidth = Math.max(0, finite(width));
  const safeHeight = Math.max(0, finite(height));
  const maxX = safeWidth * (safeZoom - 1) / 2;
  const maxY = safeHeight * (safeZoom - 1) / 2;
  return {
    zoom: safeZoom,
    panX: normalizeZero(Math.max(-maxX, Math.min(maxX, finite(panX)))),
    panY: normalizeZero(Math.max(-maxY, Math.min(maxY, finite(panY)))),
  };
}

// MELHORIA: níveis discretos de zoom. O botão + / - e o gesto de pinça
// passam por aqui: cada toque muda exatamente um nível, sem parar em
// valores intermediários que deixam o texto borrado.
export const MAP_ZOOM_LEVELS = Object.freeze([1, 1.5, 2, 3, 5]);
export const MAP_ZOOM_MAX = 5;

export function zoomLevelFor(zoom) {
  const value = Number(zoom);
  if (!Number.isFinite(value)) return MAP_ZOOM_LEVELS[0];
  let best = MAP_ZOOM_LEVELS[0];
  for (const level of MAP_ZOOM_LEVELS) {
    if (value >= level) best = level;
    else break;
  }
  return best;
}

// Rótulo do nível para o HUD. Em pt-BR, como o jogador vê.
export function mapZoomLabel(zoom) {
  const level = zoomLevelFor(zoom);
  if (level >= 5) return "Detalhe";
  if (level >= 3) return "Tático";
  if (level >= 2) return "Zona";
  if (level >= 1.5) return "Região";
  return "Reino";
}

// O que o mapa mostra em cada nível (o chamador usa isto para ligar e
// desligar camadas sem recriar marcadores).
export function mapZoomLayers(zoom) {
  const level = zoomLevelFor(zoom);
  return {
    zoneLabels: level < 2, // "Zona de Recursos Nv. 3" só na visão aberta
    coordinateLabels: level >= 3, // "X: 12 · Z: -8" junto ao pin
    resourceLevels: level >= 3, // nível do nó de recurso no pin
    castleNames: level >= 2, // nome do castelo sob o pin
    monsterHp: level >= 2, // barra de HP do monstro no pin
  };
}

export function nextMapZoom(currentZoom, delta) {
  const current = Number.isFinite(Number(currentZoom)) ? Number(currentZoom) : 1;
  const change = Number.isFinite(Number(delta)) ? Number(delta) : 0;
  if (change === 0) return zoomLevelFor(current);
  const index = MAP_ZOOM_LEVELS.indexOf(zoomLevelFor(current));
  const next = Math.max(0, Math.min(MAP_ZOOM_LEVELS.length - 1, index + Math.sign(change)));
  return MAP_ZOOM_LEVELS[next];
}

function normalizeZero(value) {
  return Object.is(value, -0) ? 0 : value;
}
export function mapViewportTransform({ zoom = 1, panX = 0, panY = 0 } = {}) {
  const safeCoordinate = value => {
    const number = Number(value);
    return normalizeZero(Number.isFinite(number) ? Math.round(number * 100) / 100 : 0);
  };
  const rawZoom = Number(zoom);
  const safeZoom = Number.isFinite(rawZoom) ? Math.max(1, Math.min(5, rawZoom)) : 1;
  return "translate3d(" + safeCoordinate(panX) + "px, " + safeCoordinate(panY) + "px, 0) scale(" + safeZoom + ")";
}

/** A single tactical coordinate space for all loaded landmarks; no edge clamping. */
export function tacticalWorldBounds(home,territories=[],sector){
 if(sector)return {minX:sector.minX-8,maxX:sector.maxX+8,minZ:sector.minZ-8,maxZ:sector.maxZ+8};
 const bounds={minX:-56,maxX:56,minZ:-56,maxZ:56};
 for(const p of [home,...(Array.isArray(territories)?territories:[])]){
  if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.z))continue;
  bounds.minX=Math.min(bounds.minX,p.x-8);bounds.maxX=Math.max(bounds.maxX,p.x+8);
  bounds.minZ=Math.min(bounds.minZ,p.z-8);bounds.maxZ=Math.max(bounds.maxZ,p.z+8);
 }
 return bounds;
}
export function tacticalWorldPoint(x,z,bounds){
 if(!Number.isFinite(x)||!Number.isFinite(z))return null;
 const width=bounds.maxX-bounds.minX,height=bounds.maxZ-bounds.minZ;
 if(!(width>0&&height>0))return null;
 return {left:100*(x-bounds.minX)/width,top:100*(bounds.maxZ-z)/height};
}

// MELHORIA: centralizar a câmera num ponto do mundo (X:Z).
// Devolve a viewport nova; não toca no servidor nem no setor carregado.
// Se o ponto está fora do setor carregado, o chamador pede o setor ao
// servidor e só depois aplica esta viewport.
export function jumpToWorldPoint(viewport, point, bounds, width, height) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.z)) return null;
  if (!bounds) return null;
  const projected = tacticalWorldPoint(point.x, point.z, bounds);
  if (!projected) return null;
  const zoom = Math.max(Number(viewport?.zoom) || 1, 2);
  const centerX = (projected.left / 100 - 0.5) * width;
  const centerY = (projected.top / 100 - 0.5) * height;
  return clampMapViewport({
    zoom, width, height,
    panX: -centerX * zoom,
    panY: -centerY * zoom,
  });
}

// MELHORIA: minimapa. Mesma projeção tática, em fração 0–1, para desenhar
// num canvas/SVG pequeno. O retângulo da viewport mostra o que está na tela.
export function minimapPoint(x, z, bounds) {
  const projected = tacticalWorldPoint(x, z, bounds);
  if (!projected) return null;
  return { x: projected.left / 100, y: projected.top / 100 };
}
export function minimapViewportRect(viewport, width, height) {
  if (!(width > 0 && height > 0)) return null;
  const zoom = Math.max(1, Number(viewport?.zoom) || 1);
  const visibleW = Math.min(1, 1 / zoom);
  const visibleH = Math.min(1, 1 / zoom);
  const centerX = 0.5 - (Number(viewport?.panX) || 0) / (width * zoom);
  const centerY = 0.5 - (Number(viewport?.panY) || 0) / (height * zoom);
  return {
    x: Math.max(0, Math.min(1 - visibleW, centerX - visibleW / 2)),
    y: Math.max(0, Math.min(1 - visibleH, centerY - visibleH / 2)),
    width: visibleW,
    height: visibleH,
  };
}

// Rótulo de coordenada no padrão que o jogador digita e lê: "X: 12 · Z: -8".
export function coordinateLabel(x, z) {
  if (!Number.isFinite(Number(x)) || !Number.isFinite(Number(z))) return "";
  return "X: " + Math.trunc(Number(x)) + " · Z: " + Math.trunc(Number(z));
}

/** Quantized loaded-map footprint: avoids recreating ground for tiny changes. */
export function worldSceneBounds(home,territories,sector){
 const b=tacticalWorldBounds(home,territories,sector);
 return {minX:Math.floor(b.minX/16)*16,maxX:Math.ceil(b.maxX/16)*16,
  minZ:Math.floor(b.minZ/16)*16,maxZ:Math.ceil(b.maxZ/16)*16};
}
export function worldSceneFrame(bounds,aspect=1,sector=false){
 const a=Number.isFinite(aspect)&&aspect>0?aspect:1;
 const width=bounds.maxX-bounds.minX,depth=bounds.maxZ-bounds.minZ;
 const diagonal=Math.hypot(width,depth);
 const viewWidth=Math.max(sector?66:140,diagonal*1.10,sector?0:94*a,diagonal*.9*a);
 const distanceScale=Math.max(1,diagonal/140);
 return {x:(bounds.minX+bounds.maxX)/2,z:(bounds.minZ+bounds.maxZ)/2,
  width,depth,viewWidth,viewHeight:viewWidth/a,distanceScale,
  segmentsX:Math.max(1,Math.min(96,Math.ceil(width/2))),segmentsZ:Math.max(1,Math.min(96,Math.ceil(depth/2)))};
}

/** Keep the world point below the previous gesture anchor below the new anchor.
 * Anchors are CSS pixels relative to the viewport center (transform-origin 50%).
 * Clamp after applying the zoom ratio so no empty map edge is exposed.
 */
export function anchoredMapZoom({ viewport = {}, zoom = 1, from = {}, to = from, width = 0, height = 0 } = {}) {
  const current = clampMapViewport({ ...viewport, width, height });
  const target = clampMapViewport({ zoom, width, height }).zoom;
  const finite = value => Number.isFinite(value) ? value : 0;
  const ratio = target / current.zoom;
  return clampMapViewport({
    zoom: target, width, height,
    panX: finite(to.x) - (finite(from.x) - current.panX) * ratio,
    panY: finite(to.y) - (finite(from.y) - current.panY) * ratio,
  });
}

/** Clip a visual route to the loaded sector without changing server coordinates. */
export function clipWorldRoute(origin,target,bounds){
 if(![origin?.x,origin?.z,target?.x,target?.z].every(Number.isFinite))return null;
 if(!bounds)return {start:origin,end:target};
 if(![bounds.minX,bounds.maxX,bounds.minZ,bounds.maxZ].every(Number.isFinite)||bounds.minX>bounds.maxX||bounds.minZ>bounds.maxZ)return null;
 let lo=0,hi=1;
 const dx=target.x-origin.x,dz=target.z-origin.z;
 for(const [p,q] of [[-dx,origin.x-bounds.minX],[dx,bounds.maxX-origin.x],[-dz,origin.z-bounds.minZ],[dz,bounds.maxZ-origin.z]]){
  if(p===0){if(q<0)return null;continue;}
  const r=q/p;
  if(p<0)lo=Math.max(lo,r);else hi=Math.min(hi,r);
  if(lo>hi)return null;
 }
 if(hi===lo)return null;
 const at=t=>({x:origin.x+dx*t,z:origin.z+dz*t});
 return {start:at(lo),end:at(hi)};
}
export function worldPointVisible(point,bounds){
 if(!Number.isFinite(point?.x)||!Number.isFinite(point?.z))return false;
 return !bounds||(point.x>=bounds.minX&&point.x<=bounds.maxX&&point.z>=bounds.minZ&&point.z<=bounds.maxZ);
}

/** Keep selectable resource markers separated in screen space; never move world coordinates. */
export function visibleResourceMarkerIds(markers, {width, height, separation=44}={}) {
  if(!(width>0&&height>0&&separation>0))return new Set();
  const visible=new Set(), accepted=[];
  const sorted=markers.slice().sort((a,b)=>Number(Boolean(b.priority))-Number(Boolean(a.priority)));
  for(const m of sorted){
    if(!Number.isFinite(m.x)||!Number.isFinite(m.y)||m.x<0||m.y<0||m.x>width||m.y>height)continue;
    if(!m.priority&&accepted.some(p=>Math.abs(p.x-m.x)<separation&&Math.abs(p.y-m.y)<separation))continue;
    visible.add(m.id);accepted.push(m);
  }
  return visible;
}
