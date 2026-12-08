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

// Shared silhouette parameters for the playable city and world, not just gallery art.
// Radius/height factors are deliberately bounded to preserve the existing footprint.
const silhouetteProfiles = Object.freeze(Object.fromEntries([
    [1,4,1.00,8,1.00], [2,4,.72,4,.75], [3,4,.55,6,.72],
    [4,12,.88,12,.88], [5,6,.80,8,1.22], [6,6,.62,6,.82],
    [7,5,1.30,5,1.30], [8,8,.66,8,.98], [9,7,1.08,7,1.12],
    [12,3,1.22,3,1.25]
].map(([id,roofSides,roofHeight,spireSides,spireHeight])=>[id,Object.freeze({roofSides,roofHeight,spireSides,spireHeight})])));
const defaultSilhouette=Object.freeze({roofSides:4,roofHeight:1,spireSides:null,spireHeight:1});
export function castleSkinSilhouette(skinId){
    return silhouetteProfiles[Number(skinId)] || defaultSilhouette;
}
