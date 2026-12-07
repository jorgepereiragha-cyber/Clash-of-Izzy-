export function clampMapViewport({ zoom = 1, panX = 0, panY = 0, width = 0, height = 0, maxZoom = 3 } = {}) {
  const finite = (value, fallback = 0) => {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  };
  const safeZoom = Math.max(1, Math.min(Math.max(1, finite(maxZoom, 3)), finite(zoom, 1)));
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

export function nextMapZoom(currentZoom, delta, maxZoom = 3) {
  const current = Number.isFinite(Number(currentZoom)) ? Number(currentZoom) : 1;
  const change = Number.isFinite(Number(delta)) ? Number(delta) : 0;
  return Math.max(1, Math.min(Number.isFinite(maxZoom) ? Math.max(1, maxZoom) : 3, current + change));
}

function normalizeZero(value) {
  return Object.is(value, -0) ? 0 : value;
}
export function mapViewportTransform({ zoom = 1, panX = 0, panY = 0, maxZoom = 3 } = {}) {
  const safeCoordinate = value => {
    const number = Number(value);
    return normalizeZero(Number.isFinite(number) ? Math.round(number * 100) / 100 : 0);
  };
  const rawZoom = Number(zoom);
  const safeZoom = Number.isFinite(rawZoom) ? Math.max(1, Math.min(Number.isFinite(maxZoom) ? Math.max(1, maxZoom) : 3, rawZoom)) : 1;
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
export function anchoredMapZoom({ viewport = {}, zoom = 1, from = {}, to = from, width = 0, height = 0, maxZoom = 3 } = {}) {
  const current = clampMapViewport({ ...viewport, width, height, maxZoom });
  const target = clampMapViewport({ zoom, width, height, maxZoom }).zoom;
  const finite = value => Number.isFinite(value) ? value : 0;
  const ratio = target / current.zoom;
  return clampMapViewport({
    zoom: target, width, height, maxZoom,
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
export function visibleResourceMarkerIds(markers, {width, height, separation=44}={}){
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

/** Explicit tactical zoom presets; legacy callers retain their 3x limit. */
export const WORLD_MAP_ZOOM_LEVELS = Object.freeze([1, 1.5, 2, 3, 5]);
export function tacticalWorldCoordinate(left, top, bounds) {
  if (![left, top, bounds?.minX, bounds?.maxX, bounds?.minZ, bounds?.maxZ].every(Number.isFinite)) return null;
  if (left < 0 || left > 100 || top < 0 || top > 100 || bounds.maxX <= bounds.minX || bounds.maxZ <= bounds.minZ) return null;
  return { x: Math.round(bounds.minX + left / 100 * (bounds.maxX - bounds.minX)), z: Math.round(bounds.maxZ - top / 100 * (bounds.maxZ - bounds.minZ)) };
}

// Screen-space decluttering only: the coordinates used by marches, targeting
// and the minimap are never modified. Search nearest positions first, with a
// fixed maximum displacement so a marker never appears across another sector.
const markerOffsets = [];
for (let y=-64; y<=64; y+=8) {
  for (let x=-64; x<=64; x+=8) {
    const distance=x*x+y*y;
    if(distance<=64*64) markerOffsets.push([x,y,distance]);
  }
}
markerOffsets.sort((a,b)=>a[2]-b[2] || a[1]-b[1] || a[0]-b[0]);

export function layoutTacticalMarkers(markers, width, height) {
  const occupied = new Map(), cell = 64, gap = 6;
  const cells = rect => {
    const keys = [];
    for (let y = Math.floor(rect.top/cell); y <= Math.floor(rect.bottom/cell); y++) {
      for (let x = Math.floor(rect.left/cell); x <= Math.floor(rect.right/cell); x++) keys.push(x+":"+y);
    }
    return keys;
  };
  const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  return markers.map(({ x, y, left, right, top, bottom, fixed }) => {
    const box = (dx, dy) => ({
      left:x+dx-left-gap/2, right:x+dx+right+gap/2,
      top:y+dy-top-gap/2, bottom:y+dy+bottom+gap/2,
    });
    let chosen = { dx:0, dy:0 }, rect = box(0, 0);
    if (!fixed) {
      for (const [dx, dy] of markerOffsets) {
        const candidate = box(dx, dy);
        if (candidate.left < 0 || candidate.top < 0 || candidate.right > width || candidate.bottom > height) continue;
        if (cells(candidate).some(key => occupied.get(key)?.some(other => overlaps(candidate, other)))) continue;
        chosen = { dx, dy }; rect = candidate; break;
      }
    }
    // If a very dense cluster cannot fit, keep the original marker reachable
    // rather than hiding a target or suggesting it lies farther away.
    for (const key of cells(rect)) {
      const bucket = occupied.get(key);
      if (bucket) bucket.push(rect); else occupied.set(key, [rect]);
    }
    return chosen;
  });
}
