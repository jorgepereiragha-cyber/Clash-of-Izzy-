import { worldRenderMarches, expeditionVisualCue } from "./scripts/resource-expedition-visuals.js";
import {createWorldMonsterLayer} from "./scripts/world-monster-models.js";
import { castleSkinPalettes, castleSkinSilhouette } from "./scripts/castle-skin-visuals.js";
import { applyCastleVisualUpgrades, disposeCastleVisualUpgrades } from "./scripts/castle-visual-upgrades.js";
import { projectDragonVisual, makeDragonFigure, poseDragon } from "./scripts/kingdom-dragon-visual.js";
import { CITY_SCANNED_MATERIALS, neutralizeScanColor } from "./scripts/city-scanned-materials.js";
import {worldTerrainHeight,worldTerrainBlend,worldRiverRibbon,worldGroundUV,createWorldGroundDetail,createWorldArchitectureDetail} from "./scripts/world-map-terrain.js";
import * as THREE from "three";
import { readGraphicsChoice } from "./scripts/kingdom-visual-preferences.js";
import { selectKingdomQualityProfile } from "./scripts/kingdom-quality.js";
import { createAdaptivePixelScaleController, createFrameTimingSampler, createFrameSessionSampler } from "./scripts/kingdom-quality.js";
import { canonicalMarchTarget, marchTimestamp, marchVisualProgress, marchVisualPoint, planMarchFormation, planMarchRepresentatives } from "./scripts/march-visual-path.js";
import {worldSceneBounds,worldSceneFrame,clipWorldRoute,worldPointVisible} from "./world-map-viewport.js";
import { worldVisualKeys, worldCastleTier, worldCastlePrestige, throneVisualState, worldHomePosition, territoryRelation, worldTerritoryPoint, worldAbsolutePoint } from "./scripts/world-map-visual-state.js";

/*
 * Strategic world map for Clash of Izzy.
 * The map is server-state driven: territory ownership and active marches are
 * visualized from the same D1 snapshot used by the tactical controls.
 * Marching formations travel from the home keep to their actual destination;
 * there is no free-roaming hero or random left/right character animation.
 */
(() => {
  "use strict";

  const host = document.getElementById("worldMap");
  const canvas = document.getElementById("world3d");
  if (!host || !canvas) return;

  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
  const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const memory = Number(navigator.deviceMemory || 0);
  const cores = Number(navigator.hardwareConcurrency || 0);
  const saveData = connection?.saveData === true;
  // Reading the storage property itself may throw in restricted WebViews.
  let preference = "auto";
  try { preference = readGraphicsChoice(window.localStorage); } catch { /* Use automatic quality safely. */ }
  // Same device policy as the city. Re-evaluate with the actual GPU capability
  // after creating the context; the map retains its smaller pixel budget.
  const mobilePerformanceMode = window.matchMedia?.("(pointer: coarse)")?.matches === true;
  const mapProfile = maxTextureSize => selectKingdomQualityProfile({
    deviceMemory:memory,hardwareConcurrency:cores,viewportWidth:host.clientWidth||window.innerWidth,
    maxTextureSize,saveData,prefersReducedMotion:reduceMotion,preferredTier:preference,mobilePerformanceMode
  });
  let quality = mapProfile(8192).tier;
  window.__coiWorldGraphicsQuality = quality;

  let renderer = null;
  let scene = null;
  let camera = null;
  let resizeObserver = null;
  let sceneVisibilityObserver = null;
  let visibilityChangeHandler = null;
  let resizeHandler = null;
  let frame = 0;
  let disposed = false;
  let contextLost = false;
  let sceneInViewport = true;
  let worldState = null;
  const marchNow = () => worldState?.marchNow?.() ?? Date.now();
  let visualKeys = null;
  let territoryLookup = new Map();
  const visualRebuilds = { home:0, features:0, routes:0, marches:0 };
  let staticFramesSkipped = 0;
  let renderCount = 0;
  let hiddenFramesSkipped = 0;
  let projectionWrites = 0;
  let actualAntialias = null;
  const territoryProjectionPoint = new THREE.Vector3();
  const rendererSize = new THREE.Vector2();
  let activeMarches = [];
  let homeCastleGroup = null;
  let worldDragon = null;
  let groundMesh=null,waterMesh=null,loadedBounds=null;
  let projectionButtons = new Map();
  let lastFrameTime = 0;
  let lastFpsCheck = 0;
  let fpsSamples = [];
  const marchFrameTiming = createFrameTimingSampler(120);
  const marchSessionTiming = createFrameSessionSampler();
  let qualityDowngraded = false;
  // Same hysteresis as city; never raise resolution above the hardware budget.
  const adaptivePixelScale = createAdaptivePixelScaleController();
  let valhallaModeActive = window.__COI_VALHALLA_ACTIVE === true;
  let appliedValhallaMode = null;
  let valhallaAuroraLight = null;
  let worldHemisphereLight = null;
  let worldSunLight = null;

  function setValhallaMode(active) {
    valhallaModeActive = Boolean(active);
    if (!scene || appliedValhallaMode === valhallaModeActive) return;
    appliedValhallaMode = valhallaModeActive;
    scene.background = new THREE.Color(valhallaModeActive ? 0x0a0510 : 0x355d69);
    scene.fog = valhallaModeActive
      ? new THREE.FogExp2(0x1a0f25, 0.0025)
      : new THREE.Fog(0x355d69, 78, 155);
    if (worldHemisphereLight) worldHemisphereLight.intensity = valhallaModeActive ? 1.05 : 2.05;
    if (worldSunLight) worldSunLight.intensity = valhallaModeActive ? 1.35 : 2.6;
    if (valhallaAuroraLight) {
      scene.remove(valhallaAuroraLight);
      valhallaAuroraLight = null;
    }
    if (valhallaModeActive) {
      valhallaAuroraLight = new THREE.DirectionalLight(0x9b59b6, 0.75);
      valhallaAuroraLight.position.set(22, 48, -38);
      scene.add(valhallaAuroraLight);
    }
    // A static map still needs repainting when its lighting mode changes.
    // Initialization draws after geometry and camera are ready.
    if (worldState) draw();
  }
  const valhallaModeHandler = event => {
    if (!disposed && !contextLost) setValhallaMode(event.detail?.active === true);
  };
  window.addEventListener("coi:valhalla-mode", valhallaModeHandler);

  const worldRoot = new THREE.Group();
  const terrainRoot = new THREE.Group();
  const routeRoot = new THREE.Group();
  const territoryRoot = new THREE.Group();
  const armyRoot = new THREE.Group();
  const monsterLayer=createWorldMonsterLayer(THREE,worldRoot,terrainHeight);
  const shared = {
    terrainGround: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
    riverBank: new THREE.MeshStandardMaterial({ color: 0x9a9370, roughness: 1 }),
    grass: new THREE.MeshStandardMaterial({ color: 0x668b4f, roughness: 1 }),
    grassLight: new THREE.MeshStandardMaterial({ color: 0x8eaa62, roughness: 1 }),
    forest: new THREE.MeshStandardMaterial({ color: 0x315f43, roughness: 1 }),
    forestLight: new THREE.MeshStandardMaterial({ color: 0x47764e, roughness: 1 }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x735038, roughness: 1 }),
    stone: new THREE.MeshStandardMaterial({ color: 0x89918e, roughness: .94 }),
    stoneLight: new THREE.MeshStandardMaterial({ color: 0xb4b9a8, roughness: .9 }),
    roof: new THREE.MeshStandardMaterial({ color: 0x395d84, roughness: .78 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xe7bd68, metalness: .28, roughness: .5 }),
    banner: new THREE.MeshStandardMaterial({ color: 0x285f9b, roughness: .72 }),
    enemy: new THREE.MeshStandardMaterial({ color: 0x9d3939, roughness: .75 }),
    ally: new THREE.MeshStandardMaterial({ color: 0x2f9e7a, roughness: .75 }),
    neutral: new THREE.MeshStandardMaterial({ color: 0xc28b39, roughness: .75 }),
    road: new THREE.MeshStandardMaterial({ color: 0xb99c6b, roughness: 1 }),
    roadEdge: new THREE.MeshStandardMaterial({ color: 0x5d513d, roughness: 1 }),
    water: new THREE.MeshStandardMaterial({ color: 0x315f78, roughness: .32, metalness: .04 }),
    food: new THREE.MeshStandardMaterial({ color: 0x97ad4c, roughness: .9 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x806044, roughness: 1 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x879da6, metalness: .35, roughness: .65 }),
    blueTroop: new THREE.MeshStandardMaterial({ color: 0x2c70ab, roughness: .7 }),
    redTroop: new THREE.MeshStandardMaterial({ color: 0xa83d3d, roughness: .7 }),
    leather: new THREE.MeshStandardMaterial({ color: 0x57402f, roughness: 1 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xd9ad82, roughness: .9 }),
    spear: new THREE.MeshStandardMaterial({ color: 0x9ca9a5, metalness: .38, roughness: .55 })
  };
  const castleSkinMaterials = Object.fromEntries(
    Object.entries(castleSkinPalettes).map(([id, palette]) => [id, {
      wall: new THREE.MeshStandardMaterial({ color: palette.wall, roughness: .88 }),
      wallLight: new THREE.MeshStandardMaterial({ color: palette.stone, roughness: .82 }),
      roof: new THREE.MeshStandardMaterial({ color: palette.roof, roughness: .7 }),
      banner: new THREE.MeshStandardMaterial({ color: palette.banner, roughness: .78 }),
      accent: new THREE.MeshStandardMaterial({ color: palette.accent, metalness: .25, roughness: .48 })
    }])
  );


  function terrainHeight(x, z) {
    return worldTerrainHeight(x,z);
  }

  function makeMesh(geometry, material, parent, x, y, z) {
    const item = new THREE.Mesh(geometry, material);
    item.position.set(x, y, z);
    item.castShadow = quality !== "low";
    item.receiveShadow = true;
    parent.add(item);
    return item;
  }

  function box(parent, width, height, depth, material, x, y, z) {
    return makeMesh(new THREE.BoxGeometry(width, height, depth), material, parent, x, y, z);
  }

  function cone(parent, radius, height, material, x, y, z, sides = 5) {
    return makeMesh(new THREE.ConeGeometry(radius, height, sides), material, parent, x, y, z);
  }

  function clearGroup(group) {
    const geometries = new Set();
    while (group.children.length) {
      const child = group.children[group.children.length - 1];
      child.traverse(node => {
        if (node.isInstancedMesh) node.dispose();
        if (node.geometry) geometries.add(node.geometry);
      });
      group.remove(child);
    }
    for (const geometry of geometries) geometry.dispose();
  }

  const architectureTextures=new Set();
  function installArchitectureDetail(){
    if(quality==="low"||architectureTextures.size)return;
    const themes=Object.values(castleSkinMaterials);
    for(const [kind,materials] of [
      ["stone",[shared.stone,shared.stoneLight,...themes.flatMap(t=>[t.wall,t.wallLight])]],
      ["roof",[shared.roof,...themes.map(t=>t.roof)]]
    ]){
      const {size,data}=createWorldArchitectureDetail(kind);
      const map=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);
      map.colorSpace=THREE.NoColorSpace;
      map.wrapS=map.wrapT=THREE.RepeatWrapping;
      map.magFilter=THREE.LinearFilter;
      map.minFilter=THREE.LinearMipmapLinearFilter;
      map.generateMipmaps=true;
      map.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
      map.needsUpdate=true;
      architectureTextures.add(map);
      for(const material of materials){
        material.map=map;
        // Reuse the bounded masonry atlas for relief in the highest tier.
        // No additional textures or per-castle allocations.
        if(quality==="high"){material.bumpMap=map;material.bumpScale=kind==="stone"?.085:.045;}
        material.needsUpdate=true;
      }
    }
  }
  // Shared, optional photo-scanned masonry. Keep the neutral color tint so
  // each equipped skin retains its own identity. No downloads in low/balanced.
  async function loadWorldScannedStone(){
    if(quality!=="high"||disposed||contextLost||!renderer)return;
    let map,normalMap;
    try{
      const loader=new THREE.ImageLoader();
      const {color,normal}=CITY_SCANNED_MATERIALS.stone;
      const images=await Promise.all([loader.loadAsync(color),loader.loadAsync(normal)]);
      if(disposed||contextLost||quality!=="high"||!renderer||!architectureTextures.size)return;
      const createMap=(image,isColor)=>{
        const canvas=document.createElement("canvas");
        canvas.width=canvas.height=256;
        const ctx=canvas.getContext("2d");
        if(!ctx)throw Error("Canvas indisponível");
        ctx.drawImage(image,0,0,256,256);
        if(isColor){
          const pixels=ctx.getImageData(0,0,256,256);
          neutralizeScanColor(pixels.data);
          ctx.putImageData(pixels,0,0);
        }
        const texture=new THREE.CanvasTexture(canvas);
        texture.colorSpace=isColor?THREE.SRGBColorSpace:THREE.NoColorSpace;
        texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
        texture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
        texture.needsUpdate=true;
        return texture;
      };
      map=createMap(images[0],true);
      normalMap=createMap(images[1],false);
    }catch{
      map?.dispose();normalMap?.dispose();
      return; // Original bounded procedural masonry remains intact.
    }
    const materials=[shared.stone,shared.stoneLight,...Object.values(castleSkinMaterials).flatMap(t=>[t.wall,t.wallLight])];
    const previous=new Set(materials.map(m=>m.map));
    architectureTextures.add(map);architectureTextures.add(normalMap);
    for(const material of materials){
      material.map=map;material.bumpMap=null;material.normalMap=normalMap;
      material.normalScale.set(.65,.65);material.needsUpdate=true;
    }
    for(const old of previous)if(architectureTextures.delete(old))old.dispose();
    draw();
  }
  function releaseArchitectureDetail(){
    for(const material of [...Object.values(shared),...Object.values(castleSkinMaterials).flatMap(theme=>Object.values(theme))]){
      if(architectureTextures.has(material.normalMap)){material.normalMap=null;material.needsUpdate=true;}
      if(architectureTextures.has(material.bumpMap)){material.bumpMap=null;material.needsUpdate=true;}
      if(architectureTextures.has(material.map)){material.map=null;material.needsUpdate=true;}
    }
    for(const map of architectureTextures)map.dispose();
    architectureTextures.clear();
  }
  function installGroundDetail(){
    if(quality==="low"||shared.terrainGround.map)return;
    const {size,data}=createWorldGroundDetail();
    const texture=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);
    texture.colorSpace=THREE.NoColorSpace;
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
    texture.magFilter=THREE.LinearFilter;
    texture.minFilter=THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps=true;
    texture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
    texture.needsUpdate=true;
    shared.terrainGround.map=texture;
    shared.terrainGround.needsUpdate=true;
  }
  function releaseGroundDetail(){
    const texture=shared.terrainGround.map;
    if(!texture)return;
    shared.terrainGround.map=null;
    shared.terrainGround.needsUpdate=true;
    texture.dispose();
  }
  function updateGround(frame=null) {
    const geometry = frame?new THREE.PlaneGeometry(frame.width,frame.depth,frame.segmentsX,frame.segmentsZ):new THREE.PlaneGeometry(112,92,56,46);
    const positions = geometry.attributes.position;
    const colors = [],uvs=[];
    const greenA = new THREE.Color(0x658950);
    const greenB = new THREE.Color(0x8ca75e);
    const marsh = new THREE.Color(0x526f50);
    const bank = new THREE.Color(0x9a9370),color=new THREE.Color();
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i)+(frame?.x||0);
      const z = -positions.getY(i)+(frame?.z||0);
      uvs.push(...worldGroundUV(x,z));
      const h = terrainHeight(x, z);
      positions.setZ(i, h);
      const blend=worldTerrainBlend(x,z);
      color.copy(greenA).lerp(greenB,blend.meadow).lerp(marsh,blend.edge*.78).lerp(bank,blend.bank*.65);
      color.multiplyScalar(1-blend.edge*.12);
      colors.push(color.r, color.g, color.b);
    }
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uvs,2));
    geometry.rotateX(-Math.PI / 2);
    geometry.computeVertexNormals();
    if(groundMesh){groundMesh.geometry.dispose();groundMesh.geometry=geometry;groundMesh.position.set(frame?.x||0,-.25,frame?.z||0);}
    else groundMesh=makeMesh(geometry,shared.terrainGround,terrainRoot,frame?.x||0,-.25,frame?.z||0);
    groundMesh.receiveShadow=true;
    const waterGeometry=new THREE.PlaneGeometry(frame?frame.width+20:132,frame?frame.depth+20:112);
    if(waterMesh){waterMesh.geometry.dispose();waterMesh.geometry=waterGeometry;waterMesh.position.set(frame?.x||0,-1.2,frame?.z||0);}
    else waterMesh=makeMesh(waterGeometry,shared.water,terrainRoot,frame?.x||0,-1.2,frame?.z||0);
    waterMesh.rotation.x=-Math.PI/2;
    waterMesh.receiveShadow=false;
  }

  function createGround() {
    updateGround();

    // Two terrain-conforming ribbons instead of a buried fixed-height tube.
    // Road surfaces stay above the water; all march coordinates are unchanged.
    const segments=quality==="low"?48:96;
    for(const [width,offset,material] of [[1.45,-.13,shared.riverBank],[.82,-.045,shared.water]]){
      const ribbon=worldRiverRibbon({segments,halfWidth:width,offset});
      const meshGeometry=new THREE.BufferGeometry();
      meshGeometry.setAttribute("position",new THREE.Float32BufferAttribute(ribbon.positions,3));
      meshGeometry.setIndex(ribbon.indices);meshGeometry.computeVertexNormals();
      const surface=makeMesh(meshGeometry,material,terrainRoot,0,0,0);
      surface.castShadow=false;surface.receiveShadow=true;
    }

    // A few ridges make the mountain belt visible even before a territory is selected.
    for (const [x, z, scale] of [[-42, -31, 1.5], [-30, 34, 1.25], [43, 28, 1.65], [47, -36, 1.15], [0, 37, .9]]) {
      const rock = cone(terrainRoot, 4.2 * scale, 7.2 * scale, shared.stone, x, terrainHeight(x, z) + 3.1 * scale, z, 5);
      rock.rotation.y = .35;
      const snow = cone(terrainRoot, 1.45 * scale, 2.4 * scale, shared.stoneLight, x, terrainHeight(x, z) + 6.2 * scale, z, 5);
      snow.rotation.y = .35;
    }
  }

  function makeTower(parent, x, z, height = 3, material = shared.stone) {
    const y = terrainHeight(x, z);
    box(parent, 1.1, height, 1.1, material, x, y + height / 2, z);
    box(parent, 1.35, .22, 1.35, shared.stoneLight, x, y + height, z);
    cone(parent, .92, 1.3, shared.roof, x, y + height + .75, z, 4);
    const pole = box(parent, .08, 1.45, .08, shared.gold, x + .24, y + height + 1.55, z);
    pole.castShadow = false;
    box(parent, .8, .42, .06, shared.banner, x + .61, y + height + 1.82, z);
  }

  // One draw call for repeated stonework per material, even at the highest tier.
  function castleStonework(parent, material, pieces) {
    if(!pieces.length)return;
    const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),material,pieces.length);
    const dummy=new THREE.Object3D();
    for(let i=0;i<pieces.length;i++){
      const [x,y,z,w,h,d]=pieces[i];
      dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate=true;
    mesh.computeBoundingSphere();
    mesh.castShadow=quality!=="low";mesh.receiveShadow=true;
    parent.add(mesh);
  }

  function createCastle(parent, x, z, scale = 1, color = "home", skinId = 0, level = 1, prestige = 0) {
    const group = new THREE.Group();
    group.position.set(x, terrainHeight(x, z), z);
    group.scale.setScalar(scale);
    const theme=castleSkinMaterials[Number(skinId)]||null;
    const silhouette=castleSkinSilhouette(skinId);
    const wall=theme?.wall||(color==="enemy"?shared.enemy:shared.stone);
    const wallLight=theme?.wallLight||shared.stoneLight;
    const roof=theme?.roof||shared.roof;
    const banner=theme?.banner||(color==="enemy"?shared.enemy:shared.banner);
    const accent=theme?.accent||shared.gold;
    const tier=worldCastleTier(level);
    group.userData.coICastleTier=tier;
    const rise=(tier-1)*.48, towerRise=(tier-1)*.25;
    const stone=[],trim=[],slits=[];
    // A stepped foundation, curtain walls, gatehouse and a visibly taller keep.
    box(group,5.9,.32,4.8,wallLight,0,.16,0);
    box(group,5.6,1.45,4.5,wall,0,1.02,0);
    box(group,3.1,2.8+rise,2.7,wallLight,0,2.72+rise/2,-.23);
    box(group,3.35,.22,2.96,wall,0,4.2+rise,-.23);
    box(group,1.52,1.65,.64,wallLight,0,1.12,2.27);
    box(group,1.03,1.26,.15,shared.leather,0,.85,2.64);
    box(group,1.2,.19,.22,accent,0,1.55,2.65);
    for(const [tx,tz] of [[-2.5,-1.9],[2.5,-1.9],[-2.5,1.9],[2.5,1.9]]){
      const tower=new THREE.Group();tower.position.set(tx,0,tz);group.add(tower);
      box(tower,1.28,2.7+towerRise,1.28,wall,0,1.35+towerRise/2,0);
      box(tower,1.48,.23,1.48,wallLight,0,2.72+towerRise,0);
      const spireHeight=(1.45+towerRise*.2)*silhouette.spireHeight;
      cone(tower,1.08,spireHeight,roof,0,3.55+towerRise+(spireHeight-(1.45+towerRise*.2))/2,Math.min(quality==="low"?6:12,silhouette.spireSides??4));
      slits.push([tx,1.96+towerRise,tz+.65,.16,.45,.045]);
      if(quality!=="low"){
        trim.push([tx, .55,tz,1.40,.13,1.40],[tx,1.38,tz,1.33,.10,1.33]);
      }
    }
    // Curtain-wall merlons leave a clear opening over the gatehouse.
    for(const bx of [-1.62,-.95,.95,1.62]){
      stone.push([bx,1.9,2.1,.38,.38,.34],[bx,1.9,-2.1,.38,.38,.34]);
    }
    for(const bz of [-.9,0,.9])stone.push([-2.68,1.9,bz,.34,.38,.38],[2.68,1.9,bz,.34,.38,.38]);
    for(const bx of [-.92,0,.92])slits.push([bx,2.8+rise*.5,1.14,.19,.64,.05]);
    if(tier>=2){
      for(const bx of [-1.24,1.24])stone.push([bx,3.45+rise,1.15,.36,.66,.35]);
      trim.push([0,3.48+rise,1.16,2.7,.13,.16]);
    }
    if(tier>=3){
      // The upper tiers gain a separate raised hall and flanking spires.
      box(group,1.55,.66,1.58,wall,0,4.56+rise,-.23);
      for(const bx of [-1.05,1.05])cone(group,.55,1.18,roof,bx,4.82+rise,.55,4);
    }
    const roofHeight=1.42*silhouette.roofHeight;
    const roofY=4.99+rise+(tier>=3?.52:0)+(roofHeight-1.42)/2;
    cone(group,1.78,roofHeight,roof,0,roofY,-.23,silhouette.roofSides);
    if(tier>=4){
      cone(group,.36,.9,accent,0,roofY+1.05,-.23,6);
      trim.push([0,2.15,2.58,1.7,.13,.15]);
    }
    if(quality==="high"){
      // Portal-inspired gate jambs, cornice and raised stone window surrounds.
      // They join the existing instanced batches and stay inside the footprint.
      for(const bx of [-.71,.71])stone.push([bx,.98,2.62,.18,1.52,.19]);
      trim.push([0,1.9,2.58,1.62,.14,.18]);
      for(const bx of [-.92,0,.92])trim.push([bx,3.2+rise*.5,1.15,.36,.13,.11]);
    }
    castleStonework(group,wallLight,stone);
    castleStonework(group,wall,trim);
    castleStonework(group,shared.leather,slits);
    box(group,.08,1.45,.08,accent,.55,roofY+1.15,0);
    box(group,1.0,.48,.07,banner,1.02,roofY+1.49,0);
    // A single instanced batch depicts the earned Prestige rank without affecting
    // ownership, skin or coordinates. Shared gold is released by renderer disposal.
    const rank=worldCastlePrestige(prestige);
    group.userData.coICastlePrestige=rank;
    if(rank){
      const jewels=new THREE.InstancedMesh(new THREE.OctahedronGeometry(.16,0),shared.gold,rank);
      jewels.name="coi-world-prestige";
      const marker=new THREE.Object3D();
      for(let i=0;i<rank;i++){
        marker.position.set((i-(rank-1)/2)*.31,2.38,2.72);
        marker.updateMatrix();
        jewels.setMatrixAt(i,marker.matrix);
      }
      jewels.instanceMatrix.needsUpdate=true;
      jewels.computeBoundingSphere();
      jewels.castShadow=false;
      jewels.receiveShadow=false;
      group.add(jewels);
    }
    // Keep an independent faction pennant: cosmetic colors never disguise ownership.
    box(group,.56,.24,.08,color==="enemy"?shared.enemy:shared.banner,.82,roofY+.97,0);
    // Reuse the city upgrades on the map: ceremonial throne (Lv 20+), golden
    // wings (Lv 25+), crown (Lv 30) and Prestige jewels. Same call as
    // kingdom-3d.js; nothing is rebuilt. No-op below Lv 20 without Prestige.
    applyCastleVisualUpgrades(group, level, prestige);
    parent.add(group);
    return group;
  }

  function createRoyalThrone(parent,x,z,visualState){
    // Original imperial sanctuary: a raised throne framed by a ceremonial colonnade.
    const group=new THREE.Group();
    group.position.set(x,terrainHeight(x,z)+.2,z);
    group.userData.coIThroneState=visualState;
    makeMesh(new THREE.CylinderGeometry(4.2,4.6,.48,8),shared.stone,group,0,.1,0);
    makeMesh(new THREE.CylinderGeometry(3.65,3.9,.30,8),shared.stoneLight,group,0,.48,0);
    box(group,4.7,.32,3.9,shared.stone,0,.75,0);
    // Axial stairs and the raised imperial dais.
    const steps=[];
    for(let i=0;i<3;i++)steps.push([0,.25+i*.16,2.95-i*.38,2.5,.22,.5]);
    castleStonework(group,shared.stoneLight,steps);
    box(group,2.45,.48,2.1,shared.gold,0,1.13,-.35);
    box(group,1.7,2.6,.45,shared.stone,0,2.45,-.84);
    box(group,1.95,.28,.62,shared.gold,0,3.9,-.84);
    box(group,1.45,.18,1.14,shared.roof,0,1.48,-.12);
    const columns=[],capitals=[],crowns=[];
    for(const dx of [-2.1,2.1])for(const dz of [-1.45,1.45]){
      columns.push([dx,2.1,dz,.48,2.7,.48]);
      capitals.push([dx,3.52,dz,.70,.26,.70],[dx,.99,dz,.76,.22,.76]);
    }
    if(quality==="high"){
      // Secondary pillars and gold bands make the imperial structure distinct.
      for(const dx of [-2.1,2.1]){
        columns.push([dx,2.1,0,.33,2.7,.33]);
        capitals.push([dx,3.52,0,.55,.22,.55],[dx,.99,0,.58,.20,.58]);
      }
    }
    castleStonework(group,shared.stoneLight,columns);
    castleStonework(group,shared.gold,capitals);
    for(const dx of [-1.1,0,1.1])crowns.push([dx,4.15,-.84,.35,.35,.35]);
    castleStonework(group,shared.gold,crowns);
    box(group,5.15,.28,3.75,shared.stoneLight,0,3.82,0);
    cone(group,3.05,1.35,shared.roof,0,4.65,0,4);
    cone(group,.47,.9,shared.gold,0,5.62,0,6);
    // State colors describe only the authoritative throne phase.
    if (visualState !== "idle") {
      const shielded = visualState === "shielded";
      const ringMaterial = shielded ? shared.blueTroop
        : visualState === "contest" ? shared.enemy : shared.gold;
      const halo=makeMesh(new THREE.TorusGeometry(4.6,.13,7,38),
        ringMaterial,group,0,shielded ? 2.0 : .39,0);
      halo.rotation.x=Math.PI/2;
      halo.castShadow=false;
    }
    parent.add(group);
    return group;
  }

  // Resource landmarks use distinct silhouettes rather than recoloring one hut.
  function createResourceSite(parent,x,z,resource){
    const group=new THREE.Group();
    group.position.set(x,terrainHeight(x,z)+.37,z);
    group.userData.coIResourceSite=resource;
    if(resource==="food"){
      box(group,2.55,.13,2.15,shared.wood,0,.07,0);
      const crops=[];
      for(const row of [-.74,0,.74])for(const col of [-.65,0,.65])
        crops.push([col,.24,row,.42,.34,.54]);
      castleStonework(group,shared.food,crops);
      box(group,.72,.65,.65,shared.wood,1.0,.39,-.7);
      cone(group,.58,.44,shared.roof,1.0,.94,-.7,4);
    }else if(resource==="wood"){
      box(group,1.1,.82,.9,shared.wood,-.62,.48,-.42);
      cone(group,.85,.58,shared.roof,-.62,1.18,-.42,4);
      for(const [lx,ly] of [[.55,.21],[1.02,.21],[.78,.53]]){
        const log=makeMesh(new THREE.CylinderGeometry(.22,.24,1.3,6),shared.trunk,group,lx,ly,.28);
        log.rotation.x=Math.PI/2;
      }
      box(group,1.4,.12,1.4,shared.wood,.78,.07,.28);
    }else if(resource==="stone"){
      box(group,2.3,.16,1.9,shared.stone,0,.08,0);
      for(const [rx,rz,scale] of [[-.65,-.48,.83],[.52,-.52,.64],[.1,.46,.52]])
        cone(group,scale,.85+scale,shared.stoneLight,rx,.5,rz,5);
      box(group,.65,.3,.62,shared.stoneLight,.85,.22,.55);
    }else if(resource==="iron"){
      box(group,2.4,1.45,1.8,shared.stone,0,.72,-.15);
      cone(group,1.55,.82,shared.stoneLight,0,1.8,-.15,5);
      box(group,.88,.94,.12,shared.leather,0,.51,.8);
      for(const sx of [-.56,.56])box(group,.18,1.12,.24,shared.wood,sx,.56,.88);
      box(group,1.28,.18,.24,shared.wood,0,1.08,.88);
      box(group,.78,.32,.55,shared.iron,.83,.24,1.08);
    }else{return;}
    parent.add(group);
  }

  function createTerritoryFeature(parent, territory) {
    // Mesmo quadro do castelo inicial: no legado, castelos vizinhos chegam
    // relativos e o resto absoluto (ver worldTerritoryPoint).
    const at = worldTerritoryPoint(worldState, territory);
    if (!at) return;
    const x = at.x;
    const z = at.z;
    const y = terrainHeight(x, z);
    // Uma só fonte de verdade para a relação (a mesma do mapa 2D): aliado
    // nunca mais aparece como inimigo no mapa.
    const ownership = territoryRelation(territory, worldState?.kingdomId, worldState?.allianceTag);
    const padMaterial = ownership === "owned" ? shared.banner : ownership === "ally" ? shared.ally : ownership === "enemy" ? shared.enemy : shared.neutral;
    const pad = makeMesh(new THREE.CylinderGeometry(2.65, 2.9, .32, 6), padMaterial, parent, x, y + .12, z);
    pad.rotation.y = Math.PI / 6;
    const inset = makeMesh(new THREE.CylinderGeometry(2.1, 2.2, .12, 6), shared.stoneLight, parent, x, y + .31, z);
    inset.rotation.y = Math.PI / 6;

    if (territory.territory_kind === "throne") {
      createRoyalThrone(parent,x,z,throneVisualState(worldState));
      return;
    }
    if (territory.territory_kind === "castle") {
      createCastle(parent, x, z, ownership === "enemy" ? .92 : 1.1, ownership === "enemy" ? "enemy" : "home", territory.castle_skin_id, territory.castle_level ?? territory.level);
      return;
    }

    const resource=territory.resource_type;
    if(["food","wood","stone","iron"].includes(resource)){
      createResourceSite(parent,x,z,resource);
    } else if (territory.terrain === "mountain") {
      for (let i = 0; i < 3; i++) {
        const rockX = x - .9 + i * .9;
        const rockZ = z + (i % 2 ? .6 : -.45);
        cone(parent, .72 + i * .09, 1.55 + i * .25, shared.stone, rockX, y + 1.1 + i * .1, rockZ, 5);
      }
    } else if (territory.terrain === "forest") {
      // Preserve terrain classification; keep the tactical tile unobstructed.
      makeMesh(new THREE.CylinderGeometry(1.65, 1.7, .08, 6), shared.forest, parent, x, y + .42, z);
    } else {
      box(parent, 1.25, .58, 1.15, shared.food, x, y + .78, z);
      cone(parent, .9, .55, shared.roof, x, y + 1.32, z, 4);
    }

    if (ownership === "owned" || ownership === "ally" || ownership === "enemy") {
      makeTower(parent, x - 1.35, z - 1.15, 2.4, ownership === "enemy" ? shared.enemy : shared.stone);
    }
  }

  function rebuildTerritories() {
    // The castle upgrades own their materials; clearGroup only frees geometry.
    for (const child of [...territoryRoot.children]) {
      if (child.userData.coICastleTier !== undefined) disposeCastleVisualUpgrades(child);
    }
    clearGroup(territoryRoot);
    const rows = Array.isArray(worldState?.territories) ? worldState.territories : [];
    for (const territory of rows) createTerritoryFeature(territoryRoot, territory);
  }

  function disposeWorldDragon() {
    if (!worldDragon) return;
    terrainRoot.remove(worldDragon.figure.root);
    worldDragon.figure.root.traverse(node => {
      if (node.geometry) node.geometry.dispose();
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
        if (material) material.dispose();
      }
    });
    worldDragon = null;
  }

  // The player's equipped dragon hovers above the home keep. It only exists
  // when a dragon is equipped (projectDragonVisual returns null otherwise).
  // Wings flap while the march animation loop runs; otherwise it holds a
  // static pose, so the map never spins a render loop just for the dragon.
  function syncWorldDragon() {
    const visual = projectDragonVisual(worldState?.dragon);
    const key = visual ? visual.key + ":" + visual.level : "";
    if (worldDragon && worldDragon.key !== key) disposeWorldDragon();
    if (!visual) return;
    const home = worldHomePosition(worldState);
    if (!home) {disposeWorldDragon();return;}
    if (worldDragon) {
      worldDragon.figure.root.position.set(home.x, terrainHeight(home.x, home.z) + 10.5, home.z);
      return;
    }
    const figure = makeDragonFigure(THREE, visual, quality);
    // Larger than in the city so it reads at map zoom.
    figure.root.scale.multiplyScalar(1.8);
    figure.root.position.set(home.x, terrainHeight(home.x, home.z) + 10.5, home.z);
    figure.root.rotation.y = -.7;
    terrainRoot.add(figure.root);
    worldDragon = { key, figure };
    poseDragon(figure, 0, false);
  }

  function visualHome(){return worldHomePosition(worldState);}

  function rebuildRoads() {
    clearGroup(routeRoot);
    const territories = Array.isArray(worldState?.territories) ? worldState.territories : [];
    for (const territory of territories) {
      const at=worldTerritoryPoint(worldState,territory);
      if(!at)continue;
      const x=at.x;
      const z=at.z;
      const origin=visualHome();
      if(!origin)continue;
      const route=clipWorldRoute(origin,{x,z},worldState?.sectorBounds);
      if(!route)continue;
      const points=Array.from({length:19},(_,i)=>{
        const p=marchVisualPoint(route.start,route.end,i/18);
        return new THREE.Vector3(p.x,terrainHeight(p.x,p.z)+.10,p.z);
      });
      const curve=new THREE.CatmullRomCurve3(points);
      makeMesh(new THREE.TubeGeometry(curve, 18, .14, 5, false), shared.roadEdge, routeRoot, 0, 0, 0);
      makeMesh(new THREE.TubeGeometry(curve, 18, .075, 5, false), shared.road, routeRoot, 0, .06, 0);
    }
  }

  function createSoldier(parent, material, x, z, variant = 0, type = "spearman", geometryCache = new Map()) {
    // Cache is scoped to one army rebuild; clearGroup owns its disposal.
    const geo = (kind, ...args) => {
      const key = JSON.stringify([kind, ...args]);
      if (!geometryCache.has(key)) geometryCache.set(key, new THREE[kind](...args));
      return geometryCache.get(key);
    };
    const box = (p,w,h,d,m,px,py,pz) => makeMesh(geo("BoxGeometry",w,h,d),m,p,px,py,pz);
    const cone = (p,r,h,m,px,py,pz,sides=5) => makeMesh(geo("ConeGeometry",r,h,sides),m,p,px,py,pz);
    const soldier = new THREE.Group();
    soldier.position.set(x, .1, z);
    soldier.userData.marchLegs=[];
    const siege=["catapult","ram","trebuchet"].includes(type);
    if(siege){
      box(soldier,.62,.23,.78,shared.wood,0,.22,0);
      for(const sx of [-.35,.35])for(const sz of [-.25,.25]){
        const wheel=makeMesh(geo("CylinderGeometry",.15,.15,.09,6),shared.leather,soldier,sx,.15,sz);
        wheel.rotation.z=Math.PI/2;
      }
      if(type==="ram")box(soldier,.24,.24,1.0,shared.spear,0,.48,.12);
      else {const arm=box(soldier,.12,.86,.12,shared.wood,0,.65,0);arm.rotation.x=-.6;box(soldier,.29,.17,.22,shared.spear,0,1,.28);}
      parent.add(soldier);return soldier;
    }
    const mounted=type==="cavalry"||type==="knight";
    if(mounted){
      box(soldier,.4,.36,.72,shared.leather,0,.31,0);
      box(soldier,.22,.3,.24,shared.leather,0,.55,.34);
      for(const sx of [-.13,.13])for(const sz of [-.24,.24])box(soldier,.09,.25,.09,shared.leather,sx,.13,sz);
    }
    const body = makeMesh(geo("CylinderGeometry",.22, .27, .78, 6), material, soldier, 0, .57, 0);
    body.castShadow = quality !== "low";
    makeMesh(geo("SphereGeometry",.19, 7, 6), shared.skin, soldier, 0, 1.12, 0);
    cone(soldier, .25, .32, shared.gold, 0, 1.34, 0, 5);
    box(soldier, .38, .43, .12, shared.leather, variant % 2 ? -.28 : .28, .6, .04);
    if(type==="archer"||type==="crossbowman"){
      const bow=makeMesh(geo("TorusGeometry",.22,.025,4,10,Math.PI),shared.wood,soldier,.31,.73,.12);
      bow.rotation.z=-Math.PI/2;
      if(type==="crossbowman")box(soldier,.1,.08,.38,shared.wood,.31,.73,.12);
    }else if(type==="mage"){
      box(soldier,.045,.98,.045,shared.wood,.31,.8,0);
      makeMesh(geo("OctahedronGeometry",.11),shared.gold,soldier,.31,1.33,0);
    }else if(type==="swordsman"||type==="militia"||type==="knight"){
      box(soldier,.08,.58,.035,shared.spear,.31,.91,0);
      box(soldier,.19,.045,.065,shared.gold,.31,.65,0);
    }else{
      const spear = makeMesh(geo("CylinderGeometry",.025,.035,1.35,5),shared.wood,soldier,.3,1.14,-.08);
      spear.rotation.z=-.16;
      cone(soldier,.085,.24,shared.spear,.3,1.85,-.08,4);
    }
    // Each soldier has a real parent; previous code allocated invisible meshes.
    const legs=[];
    for(const side of [-1,1]){
      const leg=new THREE.Group();leg.position.set(side*.115,.33,0);soldier.add(leg);
      box(leg,.13,.27,.14,shared.leather,0,-.12,0);
      box(leg,.16,.10,.24,shared.leather,0,-.27,.035);
      legs.push(leg);
    }
    soldier.userData.marchLegs=legs;
    parent.add(soldier);
    return soldier;
  }

  function createMarchFormation(march, geometryCache) {
    const group = new THREE.Group();
    const formation = planMarchFormation(march.march_type, quality);
    const cue=expeditionVisualCue(march);
    const tint=cue?.tint||formation.color;
    const material = tint === "red" ? shared.redTroop :
      tint === "green" ? shared.forest : tint === "gold" ? shared.neutral : shared.blueTroop;
    const representatives=planMarchRepresentatives(march.units_json,formation.positions.length);
    const positions=representatives.length?formation.positions.slice(0,representatives.length):formation.positions;
    const soldiers=positions.map(([x,z],index)=>createSoldier(group,material,x,z,index,representatives[index]||"spearman",geometryCache));
    const flagPole = box(group, .07, 1.45, .07, shared.gold, 0, 1.25, -.72);
    flagPole.castShadow = false;
    box(group, .67, .35, .06, material, .3, 1.73, -.72);
    if(cue?.loaded){
      // A small cargo chest behind the banner, within the existing march mesh budget.
      const chest=box(group,.48,.36,.38,shared.wood,0,.23,-1.08);
      chest.castShadow=false;
      const clasp=box(group,.09,.16,.025,shared.gold,0,.25,-1.275);
      clasp.castShadow=false;
    }
    group.scale.setScalar(.9);
    armyRoot.add(group);
    return {
      id: Number(march.id),
      group,
      soldiers,
      startAt: marchTimestamp(march.started_at),
      endAt: marchTimestamp(march.arrives_at),
      targetId: Number(march.target_territory_id),
      canonicalTarget: canonicalMarchTarget(march, worldState?.worldCoordinateSpace),
      monsterTarget: march.march_type==="hunt"?{x:march.monster_x,z:march.monster_z}:null,
      expeditionOrigin:march.expeditionOrigin||null,expeditionTarget:march.expeditionTarget||null
    };
  }

  function rebuildMarches() {
    clearGroup(armyRoot);
    activeMarches = [];
    const rows = worldRenderMarches(worldState)
      .filter(march => (march.status === "marching"||march.expeditionPhase==="gathering") && Number.isFinite(marchTimestamp(march.arrives_at)));
    const geometryCache = new Map();
    for (const march of rows.slice(0, 8)) activeMarches.push(createMarchFormation(march, geometryCache));
    updateMarchPositions(marchNow());
    animateMarches();
  }

  function updateMarchPositions(now) {
    for (const march of activeMarches) {
      // Alvo no mesmo quadro da origem (visualHome): expedição e alvo
      // canônico só existem no absoluto; no legado, o monstro (absoluto) é
      // convertido e a linha do território é normalizada.
      const rowTarget = territoryLookup.get(march.targetId);
      const target = march.expeditionTarget || (march.monsterTarget ? worldAbsolutePoint(worldState, march.monsterTarget.x, march.monsterTarget.z) : null)
        || march.canonicalTarget || (rowTarget ? worldTerritoryPoint(worldState, rowTarget) : null);
      if (!target || target.x==null || target.z==null || !Number.isFinite(Number(target.x)) || !Number.isFinite(Number(target.z))) {
        march.group.visible=false;
        continue;
      }
      const progress=marchVisualProgress(now,march.startAt,march.endAt);
      const origin=march.expeditionOrigin||visualHome();
      if(!origin){march.group.visible=false;continue;}
      const point=marchVisualPoint(origin,{x:Number(target.x),z:Number(target.z)},progress);
      march.group.visible=worldPointVisible(point,worldState?.sectorBounds);
      if(!march.group.visible)continue;
      march.group.position.set(point.x,terrainHeight(point.x,point.z)+.15,point.z);
      march.group.rotation.y=point.heading;
      const moving=!reduceMotion && quality!=="low" && progress>0 && progress<1;
      for(const [index,soldier] of march.soldiers.entries()){
        const phase=moving?Math.sin(now*.008+index*1.3):0;
        const legs=soldier.userData.marchLegs;
        if(legs.length===2){legs[0].rotation.x=phase*.38;legs[1].rotation.x=-phase*.38;}
      }
    }
  }

  // Read-only projection for independently managed map overlays (creatures).
  function projectMapPoint(x,z) {
    if (disposed || contextLost || !camera || !renderer) return null;
    const point = new THREE.Vector3(x,terrainHeight(x,z)+2.45,z).project(camera);
    if (!Number.isFinite(point.x)||!Number.isFinite(point.y)) return null;
    return {left:(point.x*.5+.5)*host.clientWidth,top:(-point.y*.5+.5)*host.clientHeight};
  }

  function projectTerritories() {
    if (disposed || contextLost || !camera || !renderer || !worldState) return;
    const width = host.clientWidth || 1;
    const height = host.clientHeight || 1;
    const rows = Array.isArray(worldState.territories) ? worldState.territories : [];
    for (const territory of rows) {
      const button = projectionButtons.get(Number(territory.id));
      if (!button) continue;
      const at=worldTerritoryPoint(worldState,territory);
      if(!at)continue;
      const x=at.x,z=at.z;
      const isCastle=territory.territory_kind==="castle";
      const tier=worldCastleTier(territory.castle_level??territory.level);
      const own=Number(territory.owner_kingdom_id||0)===Number(worldState.kingdomId||0);
      // Place the nameplate just above the flag, not over the model.
      const castleScale=Number(territory.owner_kingdom_id||0)>0&&!own ? .92 : 1.1;
      // The throne roof reaches 6.27 world units; anchor its phase label above it.
      const labelHeight=isCastle?(7.05+(tier-1)*.48+(tier>=3?.52:0))*castleScale:territory.territory_kind==="throne"?6.65:2.45;
      const point = territoryProjectionPoint.set(x,terrainHeight(x,z)+labelHeight,z).project(camera);
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
      // Subpixel rounding stabilizes CSS serialization. Avoid repeated DOM writes
      // on inventory-only polls while still positioning newly created buttons.
      const left = `${Number(((point.x * .5 + .5) * width).toFixed(2))}px`;
      const top = `${Number(((-point.y * .5 + .5) * height).toFixed(2))}px`;
      if (button.style.left !== left) { button.style.left = left; projectionWrites++; }
      if (button.style.top !== top) { button.style.top = top; projectionWrites++; }
    }
  }

  function draw() {
    if (disposed || contextLost || !renderer || !scene || !camera) return;
    if (document.hidden || !sceneInViewport) {
      hiddenFramesSkipped++;
      return;
    }
    renderer.render(scene, camera);
    renderCount++;
    projectTerritories();
  }

  function canAnimateMarches() {
    return !disposed && !contextLost && !reduceMotion && !document.hidden && sceneInViewport;
  }

  function stopMarchAnimation() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    lastFrameTime = 0;
    lastFpsCheck = 0;
    fpsSamples = [];
    marchSessionTiming.breakWindow();
    adaptivePixelScale.reset();
  }

  function checkAndDowngradeQuality(timestamp) {
    if (qualityDowngraded || quality === "low" || !renderer) return;
    if (!lastFpsCheck) lastFpsCheck = timestamp;
    // With extremely low FPS, allow the sample window to exceed three seconds.
    // Otherwise a 5-FPS device would never accumulate the minimum 20 samples.
    if (timestamp - lastFpsCheck < 3000 || fpsSamples.length < 20) return;
    lastFpsCheck = timestamp;
    const samples = fpsSamples;
    fpsSamples = [];
    // Use frames / elapsed time, not the mean of instantaneous FPS values.
    // Fast frames must not hide expensive frames in a mixed workload.
    const avg = 1000 * samples.length / samples.reduce((total, deltaMs) => total + deltaMs, 0);
    if (avg >= 22) return;

    // A visual-only update would not improve FPS: actually lower GPU work.
    quality = "low";
    qualityDowngraded = true;
    window.__coiWorldGraphicsQuality = "low";
    renderer.shadowMap.enabled = false;
    releaseGroundDetail();
    releaseArchitectureDetail();
    if (worldSunLight) worldSunLight.castShadow = false;
    worldRoot.traverse(object => { if ("castShadow" in object) object.castShadow = false; });
    resize(); // Reapplies the low-end pixel budget and ratio cap.
    console.warn("GOAT 23: qualidade reduzida para low (FPS médio: " + avg.toFixed(1) + ").");
    window.dispatchEvent(new CustomEvent("coi:quality-downgraded", { detail: { avg } }));
  }

  function syncMarchAnimation() {
    const now = marchNow();
    if (canAnimateMarches() && activeMarches.some(march => now < march.endAt)) animateMarches();
    else stopMarchAnimation();
  }

  // Repaint authoritative route interpolation when a suspended WebView returns.
  function resumeVisibleMarches() {
    if (disposed || contextLost) return;
    if (!document.hidden && sceneInViewport) {
      updateMarchPositions(marchNow());
      draw();
    }
    syncMarchAnimation();
  }

  function animateMarches() {
    if (frame || !canAnimateMarches() || !activeMarches.length) return;
    lastFrameTime = 0;
    marchFrameTiming.reset();
    marchSessionTiming.breakWindow();
    const tick = timestamp => {
      frame = 0;
      if (!canAnimateMarches() || !renderer || !scene) return;
      // Only measure continuous, visible march frames; exclude tab resumption gaps.
      if (lastFrameTime > 0) {
        const delta = timestamp - lastFrameTime;
        marchFrameTiming.record(delta);
        marchSessionTiming.record(delta);
        if (delta >= 8 && delta <= 1000) {
          fpsSamples.push(delta);
          if (fpsSamples.length > 60) fpsSamples.shift();
        }
        if (preference === "auto" && quality !== "low" && !qualityDowngraded && adaptivePixelScale.observe(delta)) {
          applyWorldResolution();
        }
      }
      lastFrameTime = timestamp;
      checkAndDowngradeQuality(timestamp);
      const now = marchNow();
      updateMarchPositions(now);
      if (worldDragon) poseDragon(worldDragon.figure, now / 1000, true);
      renderer.render(scene, camera);
      renderCount++;
      // Territory anchors are static during march animation. draw(), resize()
      // and camera/state updates already project them when their positions change.
      if (activeMarches.some(march => now < march.endAt) && canAnimateMarches()) {
        frame = requestAnimationFrame(tick);
      }
    };
    frame = requestAnimationFrame(tick);
  }

  function setWorldState(nextState) {
    if (disposed || contextLost || !nextState || !Array.isArray(nextState.territories)) return;
    const keys = worldVisualKeys(nextState);
    if(!keys)return; // Retain the last authoritative scene.
    const previous = visualKeys;
    worldState = nextState;
    const nextBounds=nextState.worldCoordinateSpace==="absolute-v1"?worldSceneBounds(worldHomePosition(nextState),nextState.territories,nextState.sectorBounds):null;
    const footprintChanged=JSON.stringify(nextBounds)!==JSON.stringify(loadedBounds);
    if(footprintChanged){loadedBounds=nextBounds;updateGround(loadedBounds?worldSceneFrame(loadedBounds):null);}
    territoryLookup = new Map(nextState.territories.map(item=>[Number(item.id),item]));
    if (keys.home !== previous?.home) {
      if(homeCastleGroup){
        disposeCastleVisualUpgrades(homeCastleGroup);
        terrainRoot.remove(homeCastleGroup);
        homeCastleGroup.traverse(node=>{if(node.isInstancedMesh)node.dispose();if(node.geometry)node.geometry.dispose();});
      }
      const home=worldHomePosition(worldState);
      homeCastleGroup=home?createCastle(terrainRoot,home.x,home.z,1.4,"home",Number(worldState.castleSkinId)||0,worldState.castleLevel,worldState.castlePrestige):null;
      visualRebuilds.home++;
      syncWorldDragon();
    }
    const homeVisibleBefore=homeCastleGroup?.visible;
    if(homeCastleGroup)homeCastleGroup.visible=worldPointVisible(visualHome(),nextState.sectorBounds);
    const homeVisibilityChanged=homeVisibleBefore!==homeCastleGroup?.visible;
    if(keys.features!==previous?.features){rebuildTerritories();visualRebuilds.features++;}
    if(keys.routes!==previous?.routes){rebuildRoads();visualRebuilds.routes++;}
    if(keys.marches!==previous?.marches){rebuildMarches();visualRebuilds.marches++;}
    else {updateMarchPositions(marchNow());syncMarchAnimation();}
    visualKeys=keys;
    const sceneChanged=!previous||homeVisibilityChanged||keys.home!==previous.home||keys.features!==previous.features||keys.routes!==previous.routes||keys.marches!==previous.marches;
    if(footprintChanged)resize();
    else if(sceneChanged||activeMarches.length)draw();
    else {
      // Polls that change only inventory or other nonvisual data need no GPU
      // redraw. HTML anchors may still have been replaced by world-map.js.
      staticFramesSkipped++;
      projectTerritories();
    }
  }

  function resize() {
    if (disposed || contextLost || !renderer || !camera || !host.clientWidth || !host.clientHeight) return;
    const width = host.clientWidth;
    const height = host.clientHeight;
    const aspect = width / height;
    // The diagonal of the playable area must fit even on portrait screens.
    const frame=loadedBounds?worldSceneFrame(loadedBounds,aspect,Boolean(worldState?.sectorBounds)):null;
    const viewWidth=frame?.viewWidth??Math.max(140,94*aspect);
    const viewHeight=viewWidth/aspect;
    const centerX=frame?.x??0,centerZ=frame?.z??0,scale=frame?.distanceScale??1;
    camera.position.set(centerX+58*scale,78*scale,centerZ+62*scale);
    camera.lookAt(centerX,0,centerZ);
    camera.far=220*scale+viewWidth;
    if(!valhallaModeActive&&scene?.fog){scene.fog.near=78*scale;scene.fog.far=155*scale+viewWidth;}
    else if(scene?.fog&&valhallaModeActive)scene.fog.density=.0025/scale;
    camera.left = -viewWidth / 2;
    camera.right = viewWidth / 2;
    camera.top = viewHeight / 2;
    camera.bottom = -viewHeight / 2;
    camera.updateProjectionMatrix();
    applyWorldResolution();
    draw();
    window.dispatchEvent(new CustomEvent("coi:world-map-projection-changed"));
  }

  function applyWorldResolution() {
    if (disposed || contextLost || !renderer || !host.clientWidth || !host.clientHeight) return;
    const width = host.clientWidth, height = host.clientHeight;
    const maxPixelCount = quality === "high" ? 3200000 : quality === "balanced" ? 1800000 : 1000000;
    const pixelBudgetRatio = Math.sqrt(maxPixelCount / (width * height));
    const profileRatioCap = quality === "high" ? 1.5 : quality === "balanced" ? 1.15 : 1;
    const scale = preference === "auto" && quality !== "low" && !qualityDowngraded ? adaptivePixelScale.scale : 1;
    const ratio = Math.min(window.devicePixelRatio || 1, profileRatioCap, pixelBudgetRatio) * scale;
    // Three.js reallocates/resets the drawing buffer on setSize, including
    // the internal setSize called by setPixelRatio. Avoid redundant resets.
    const currentSize = renderer.getSize(rendererSize);
    // setDrawingBufferSize updates width, height and DPR together, without
    // changing CSS layout or allocating the old-size buffer first.
    if (renderer.getPixelRatio() !== ratio || currentSize.x !== width || currentSize.y !== height) {
      renderer.setDrawingBufferSize(width, height, ratio);
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    host.classList.remove("map-3d-ready");
    window.removeEventListener("coi:valhalla-mode", valhallaModeHandler);
    stopMarchAnimation();
    resizeObserver?.disconnect();
    sceneVisibilityObserver?.disconnect();
    if (visibilityChangeHandler) document.removeEventListener("visibilitychange", visibilityChangeHandler);
    if (resizeHandler) window.removeEventListener("resize", resizeHandler);
    monsterLayer.dispose();
    disposeWorldDragon();
    // Release geometry buffers of the scene on page navigation; all batches are
    // shared by the same renderer and must be disposed only once.
    const geometries = new Set();
    worldRoot.traverse(node => { if (node.isInstancedMesh) node.dispose(); if (node.geometry) geometries.add(node.geometry); });
    for (const geometry of geometries) geometry.dispose();
    if (renderer) {
      renderer.setAnimationLoop(null);
      renderer.dispose();
      renderer.domElement.remove();
    }
    releaseArchitectureDetail();
    releaseGroundDetail();
    Object.values(shared).forEach(material => material.dispose());
    Object.values(castleSkinMaterials).forEach(theme => Object.values(theme).forEach(material => material.dispose()));
  }

  function activateMapFallback() {
    contextLost = true;
    host.classList.add("map-3d-fallback");
    canvas.hidden = true;
    delete window.__coiWorldMap3D;
    window.__coiWorldGraphicsQuality = "2d";
    // Disable the dead renderer before redrawing the tactical pins.
    try { dispose(); } finally {
      window.dispatchEvent(new CustomEvent("coi:world-map-2d-fallback"));
    }
  }

  function init() {
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: false,
        antialias: mobilePerformanceMode ? quality === "high" : quality !== "low",
        powerPreference: preference === "high" ? "high-performance" : "default",
        stencil: false,
        depth: true
      });
      actualAntialias = renderer.getContext().getContextAttributes()?.antialias ?? null;
      quality = mapProfile(renderer.capabilities.maxTextureSize).tier;
      window.__coiWorldGraphicsQuality = quality;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.shadowMap.enabled = quality !== "low" && (!mobilePerformanceMode || mapProfile(renderer.capabilities.maxTextureSize).shadows);
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === "high" ? 1.6 : 1.15));
      scene = new THREE.Scene();
      scene.background = new THREE.Color(0x355d69);
      scene.fog = new THREE.Fog(0x355d69, 78, 155);
      camera = new THREE.OrthographicCamera(-56, 56, 47, -47, .1, 220);
      camera.position.set(58, 78, 62);
      camera.lookAt(0, 0, 0);
      worldHemisphereLight = new THREE.HemisphereLight(0xe8f0d7, 0x43513e, 2.05);
      scene.add(worldHemisphereLight);
      worldSunLight = new THREE.DirectionalLight(0xffe0a4, 2.6);
      worldSunLight.position.set(-35, 62, 32);
      worldSunLight.castShadow = renderer.shadowMap.enabled;
      if (worldSunLight.castShadow) worldSunLight.shadow.mapSize.set(quality === "high" ? 1024 : 512, quality === "high" ? 1024 : 512);
      scene.add(worldSunLight);
      setValhallaMode(valhallaModeActive);
      scene.add(worldRoot);
      worldRoot.add(terrainRoot, routeRoot, territoryRoot, armyRoot);
      installGroundDetail();
      installArchitectureDetail();
      void loadWorldScannedStone();
      createGround();
      homeCastleGroup=createCastle(terrainRoot,0,0,1.4,"home",Number(window.__coiWorldMapState?.castleSkinId)||0,window.__coiWorldMapState?.castleLevel,window.__coiWorldMapState?.castlePrestige);
      resizeObserver = typeof ResizeObserver === "function" ? new ResizeObserver(resize) : null;
      resizeObserver?.observe(host);
      resizeHandler = resize;
      window.addEventListener("resize", resizeHandler, { passive: true });
      visibilityChangeHandler = resumeVisibleMarches;
      document.addEventListener("visibilitychange", visibilityChangeHandler);
      if ("IntersectionObserver" in window) {
        sceneVisibilityObserver = new IntersectionObserver(entries => {
          const entry = entries[entries.length - 1];
          const wasVisible = sceneInViewport;
          sceneInViewport = entry?.isIntersecting === true;
          if (sceneInViewport !== wasVisible) resumeVisibleMarches();
        }, { threshold: 0.01 });
        sceneVisibilityObserver.observe(host);
      }
      canvas.addEventListener("webglcontextlost", event => {
        event.preventDefault();
        activateMapFallback();
        console.warn("GOAT 23: WebGL do mapa indisponível; marcadores táticos continuam ativos.");
      }, { once: true });
      resize();
      window.__coiWorldMap3D = {
        update: setWorldState,
        setValhallaMode,
        setProjectionButtons(buttons) {
          projectionButtons = buttons instanceof Map ? buttons : new Map();
          projectTerritories();
        },
        project: projectTerritories,
        projectPoint: projectMapPoint,
        setMonsters(rows){if(!disposed&&!contextLost&&monsterLayer.update(rows))draw();},
        diagnostics: () => ({ rebuilds: {...visualRebuilds}, tier: quality,
          staticFramesSkipped, renderCount, projectionWrites, actualAntialias, hiddenFramesSkipped,
          drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
          geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures,
          pixelRatio: renderer.getPixelRatio(), shadows: renderer.shadowMap.enabled,
          animationLoop: { active: Boolean(frame), ...marchFrameTiming.snapshot(), session: marchSessionTiming.snapshot() }
        })
      };
      host.classList.add("map-3d-ready");
      window.dispatchEvent(new CustomEvent("coi:world-map-3d-ready"));
      if (window.__coiWorldMapState) setWorldState(window.__coiWorldMapState);
      if (window.__coiWorldMapButtons) projectionButtons = window.__coiWorldMapButtons;
      projectTerritories();
      window.addEventListener("pagehide", event => {
        if (!event.persisted) dispose();
        else stopMarchAnimation();
      });
      window.addEventListener("pageshow", event => {
        if (event.persisted && !disposed) {
          resize();
          resumeVisibleMarches();
        }
      });
    } catch (error) {
      activateMapFallback();
      console.warn("GOAT 23: mapa 3D não pôde iniciar; mantendo mapa tático acessível.", error);
    }
  }

  init();
})();
