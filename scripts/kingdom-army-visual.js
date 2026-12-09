// Visual-only formation: never changes army counts or combat. No remote art.
export const UNIT_STYLES = Object.freeze({
  militia:"infantry", swordsman:"infantry", spearman:"spear", archer:"bow",
  crossbowman:"crossbow", cavalry:"horse", knight:"horse", mage:"mage",
  catapult:"siege", ram:"ram", trebuchet:"siege"
});
// The military tier is independent of the graphics quality profile.
export function troopVisualRank(value) {
  const n = value === undefined ? 1 : Number(value);
  if (!Number.isSafeInteger(n) || n < 1 || n > 19) return null;
  const band = n <= 5 ? 0 : n <= 10 ? 1 : n <= 15 ? 2 : 3;
  return {tier:n,band,color:[0x93775c,0xc4cdd6,0xd2a947,0xa982ed][band]};
}
export function planArmyFigures(troops, quality = "balanced") {
  const budget = quality === "low" ? 4 : quality === "high" ? 12 : 8;
  const counts = new Map();
  for (const row of Array.isArray(troops) ? troops : []) {
    const type = row?.unit_type;
    if (!Object.hasOwn(UNIT_STYLES, type)) continue;
    const rank = troopVisualRank(row.tier);
    const n = Number(row.quantity);
    if (!rank || !Number.isSafeInteger(n) || n <= 0) continue;
    if (!counts.has(type)) counts.set(type,new Map());
    const stacks=counts.get(type);
    stacks.set(rank.tier,Math.min(Number.MAX_SAFE_INTEGER,(stacks.get(rank.tier)||0)+n));
  }
  const types = Object.keys(UNIT_STYLES).filter(type => counts.has(type));
  const stacksByType=new Map(types.map(type=>[type,[...counts.get(type)].sort((a,b)=>b[0]-a[0])]));
  const figures = [];
  // Preserve class coverage first; represent distinct tiers before repeating
  // a stack, with a stable order and the original mobile figure budget.
  for (let round = 0; round < 5 && figures.length < budget; round++) {
    for (const type of types) {
      if (figures.length >= budget) break;
      const stacks=stacksByType.get(type);
      const total=stacks.reduce((sum,[,n])=>Math.min(Number.MAX_SAFE_INTEGER,sum+n),0);
      const cap=Math.min(quality === "low" ? 2 : quality === "high" ? 5 : 3,
        Math.max(stacks.length,Math.ceil(Math.log2(total+1))));
      if (round < cap) {
        const [militaryTier]=stacks[round%stacks.length];
        figures.push({type,militaryTier});
      }
    }
  }
  return figures.map(({type,militaryTier},index) => ({
    type, style:UNIT_STYLES[type], militaryTier,
    x:(index % 6 - (Math.min(6, figures.length - Math.floor(index/6)*6)-1)/2)*.86,
    z:4.25 + Math.floor(index/6)*1.05
  }));
}

// One bounded, privately owned ring per visible figure. It is a rank cue,
// not a substitute for the final individually authored troop models.
export function createTroopRankMarker(THREE,militaryTier) {
  const rank=troopVisualRank(militaryTier);
  if (!rank) return null;
  const marker=new THREE.Mesh(
    new THREE.RingGeometry(.23,.29,16),
    new THREE.MeshBasicMaterial({color:rank.color,side:THREE.DoubleSide})
  );
  marker.rotation.x=-Math.PI/2;
  marker.position.y=.035;
  marker.name="coi-troop-rank-marker";
  marker.userData.coIMilitaryTier=rank.tier;
  return marker;
}

export function createProceduralUnit(THREE, type, tier) {
  const style=UNIT_STYLES[type];
  if (!Object.hasOwn(UNIT_STYLES,type)) throw new TypeError("Unknown troop");
  const root=new THREE.Group();
  const armor=new THREE.MeshStandardMaterial({color:0x31577d,roughness:.73,metalness:.18});
  const steel=new THREE.MeshStandardMaterial({color:0xaeb6b9,roughness:.48,metalness:.5});
  const wood=new THREE.MeshStandardMaterial({color:0x775039,roughness:.9});
  const gold=new THREE.MeshStandardMaterial({color:0xd5b16b,roughness:.5,metalness:.3});
  const add=(geometry,mat,x,y,z,rz=0)=>{
    const mesh=new THREE.Mesh(geometry,mat);
    mesh.position.set(x,y,z);mesh.rotation.z=rz;
    mesh.castShadow=tier==="high";mesh.receiveShadow=tier==="high";
    root.add(mesh);return mesh;
  };
  const box=(w,h,d,mat,x,y,z,rz=0)=>add(new THREE.BoxGeometry(w,h,d),mat,x,y,z,rz);
  const cylinder=(r,h,mat,x,y,z,rz=0)=>add(new THREE.CylinderGeometry(r,r,h,6),mat,x,y,z,rz);
  if(style==="siege"||style==="ram"){
    box(.64,.22,.65,wood,0,.27,0);
    for(const x of [-.33,.33])for(const z of [-.24,.24]){
      const wheel=cylinder(.15,.08,steel,x,.16,z,Math.PI/2);
    }
    if(style==="ram"){
      box(.56,.22,.78,wood,0,.60,0);
      box(.22,.24,.85,steel,0,.39,.12);
    }else if(type==="trebuchet"){
      box(.12,.96,.14,wood,-.19,.72,0,-.15);
      box(.12,.96,.14,wood,.19,.72,0,.15);
      box(.48,.10,.13,steel,0,1.12,0);
      box(.12,1.24,.13,wood,0,1.14,0,-.68);
      box(.30,.28,.29,steel,-.35,.78,0);
    }else{
      box(.12,.72,.12,wood,0,.58,0,.22);
      box(.13,.80,.14,wood,0,.80,0,-.75);
      box(.24,.12,.22,steel,.24,1.02,0);
    }
  }else{
    const mounted=style==="horse", y=mounted?.48:0;
    if(mounted){
      box(.38,.42,.72,wood,0,.45,0);
      box(.22,.30,.22,wood,0,.69,.32,-.18);
      for(const x of [-.13,.13])for(const z of [-.24,.24])box(.09,.29,.10,wood,x,.18,z);
    }else{
      box(.12,.30,.12,wood,-.10,.15,0);
      box(.12,.30,.12,wood,.10,.15,0);
    }
    box(.31,.40,.20,armor,0,y+.49,0);
    cylinder(.13,.23,steel,0,y+.80,0);
    if(style==="bow"||style==="crossbow"){
      if(type==="crossbowman"){
        box(.08,.07,.43,wood,.23,y+.49,.15);
        box(.43,.05,.07,wood,.23,y+.49,.29);
      }else{
        box(.07,.43,.06,wood,.25,y+.47,0,-.24);
        box(.30,.05,.06,wood,.25,y+.49,0);
      }
    }else if(style==="spear"||style==="mage"){
      cylinder(.035,.83,wood,.25,y+.52,0);
      add(new THREE.ConeGeometry(.075,.18,5),style==="mage"?gold:steel,.25,y+.99,0);
    }else{
      box(.07,.42,.055,steel,.25,y+.50,0,-.34);
      box(.20,.27,.06,type==="militia"?wood:gold,-.23,y+.48,.10);
      if(type==="knight"){
        box(.34,.20,.49,steel,0,.48,.19);
        box(.11,.12,.08,gold,0,y+.94,0);
      }else if(type==="swordsman"){
        box(.20,.06,.20,gold,0,y+.93,0);
      }
    }
  }
  // All materials are private to this figure. Dispose only resources not attached.
  const used=new Set(root.children.map(mesh=>mesh.material));
  for(const mat of [armor,steel,wood,gold])if(!used.has(mat))mat.dispose();
  root.userData.coIUnitType=type;
  return root;
}

// Stable phase per visible representative; no random state or gameplay timing.
export function troopAnimationPhase(index,duration,reducedMotion=false){
  if(reducedMotion||!Number.isSafeInteger(index)||index<0||!Number.isFinite(duration)||duration<=0)return 0;
  return ((index*0.6180339887498949)%1)*duration;
}
