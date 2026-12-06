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

/** Separate 2D tap targets without moving their game or terrain coordinates. */
export function separateTacticalPins(pins, width, height, gap = 6) {
  if (!Array.isArray(pins) || !(width > 0 && height > 0)) return [];
  const placed = [];
  const offsets = [];
  const directions = [[0,-1],[1,0],[0,1],[-1,0],[1,-1],[1,1],[-1,1],[-1,-1]];
  const rings = [16, 28, 40, 52, 64, 80, 96, 120];
  const keepInside = (v, r, size) => Math.min(size - r, Math.max(r, v));
  for (const pin of pins) {
    const { x, y, w, h, locked } = pin;
    if (![x,y,w,h].every(Number.isFinite) || !(w > 0 && h > 0)) {
      offsets.push({ x:0, y:0 });
      continue;
    }
    const collision = (px, py) => placed.some(other =>
      Math.abs(px-other.x) < (w+other.w)/2+gap &&
      Math.abs(py-other.y) < (h+other.h)/2+gap
    );
    let center = {x,y};
    if (!locked && w <= width && h <= height && collision(x,y)) {
      find: for (const dist of rings) {
        for (const [dx,dy] of directions) {
          const scale = dx && dy ? dist / Math.SQRT2 : dist;
          const px = keepInside(x + dx*scale, w/2, width);
          const py = keepInside(y + dy*scale, h/2, height);
          if (!collision(px,py)) { center={x:px,y:py}; break find; }
        }
      }
    }
    placed.push({ ...center, w, h });
    offsets.push({ x:center.x-x, y:center.y-y });
  }
  return offsets;
}
