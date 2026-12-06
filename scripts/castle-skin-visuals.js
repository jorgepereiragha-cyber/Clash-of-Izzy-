export const castleSkinPalettes = Object.freeze({
    1:Object.freeze({wall:"#c7a86f",roof:"#9b6627",stone:"#ead5a3",accent:"#f1d078",banner:"#8d401f",seal:"#f6dc92"}),
    2:Object.freeze({wall:"#d2d0c5",roof:"#264d77",stone:"#f1ead4",accent:"#e4bd68",banner:"#17385f",seal:"#dcecf5"}),
    3:Object.freeze({wall:"#887767",roof:"#5a3828",stone:"#b69b75",accent:"#c6a15d",banner:"#5a2724",seal:"#d8b776"}),
    4:Object.freeze({wall:"#aaa2c8",roof:"#5a4b8c",stone:"#d8cbed",accent:"#e2caef",banner:"#342d6f",seal:"#e8d7f4"}),
    5:Object.freeze({wall:"#9fb8ca",roof:"#3e6b91",stone:"#d9e8ee",accent:"#c2e1ec",banner:"#264869",seal:"#edf8ff"}),
    6:Object.freeze({wall:"#d29b65",roof:"#9e3d27",stone:"#f2c68a",accent:"#f5cf63",banner:"#7c241f",seal:"#ffe3a1"}),
    7:Object.freeze({wall:"#b4e1ec",roof:"#38819b",stone:"#e8fbff",accent:"#a0f3ff",banner:"#174e68",seal:"#d7fbff"}),
    8:Object.freeze({wall:"#523d37",roof:"#922f1a",stone:"#867266",accent:"#ffb456",banner:"#501911",seal:"#ffe39b"}),
    9:Object.freeze({wall:"#38384d",roof:"#3a235b",stone:"#838199",accent:"#cc99f7",banner:"#21142e",seal:"#e2c9fa"}),
    12:Object.freeze({wall:"#d6e2f3",roof:"#5570a1",stone:"#fff7df",accent:"#f7d993",banner:"#354c78",seal:"#fff2c4"})
});

export function castleCityArtId(skinId) {
  const id = Number(skinId);
  return Object.hasOwn(castleSkinPalettes, id) ? "castle-" + id : "castle";
}

// Silhouettes follow the approved 2D atlas. These dimensions affect only
// render meshes; the city's plot, map location and server data stay unchanged.
const baseSilhouette = Object.freeze({keep:1, tower:1, rise:1, roof:"gable", towerSides:0});
const profiles = Object.freeze(Object.fromEntries([
  [1, 1.03, .99, 1.03, "gable", 10],
  [2, .93, 1.17, .89, "gable", 4],
  [3, .91, .93, .40, "terrace", 4],
  [4, 1.00, 1.04, .96, "dome", 8],
  [5, .97, 1.10, .62, "terrace", 8],
  [6, .94, .96, .76, "terrace", 6],
  [7, 1.02, 1.05, 1.23, "spire", 6],
  [8, .88, 1.20, .89, "dome", 10],
  [9, .96, .91, .96, "gable", 6],
  [12, 1.12, 1.09, 1.34, "spire", 4],
].map(([id,keep,tower,rise,roof,towerSides])=>[id,Object.freeze({keep,tower,rise,roof,towerSides})])));

export function castleVisualProfile(skinId) {
  const id=Number(skinId);
  return Object.hasOwn(profiles,id) ? profiles[id] : baseSilhouette;
}

// Shared by the city and world map so an equipped skin keeps its silhouette.
export function castleRoofGeometry(THREE, profile, radius, height, compact) {
  if (profile.roof==="dome") {
    const shape=new THREE.SphereGeometry(1,compact?8:12,compact?4:6,0,Math.PI*2,0,Math.PI/2);
    shape.scale(radius,height,radius);
    shape.translate(0,-height/2,0);
    return shape;
  }
  if (profile.roof==="terrace") return new THREE.CylinderGeometry(radius*.61,radius,height,4);
  return new THREE.ConeGeometry(radius,height,profile.roof==="spire"?6:4);
}
