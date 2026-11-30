// Original, preview-only cosmetic palettes. No unlocks, purchase or combat data.
export const DRAGON_COSMETIC_PREVIEWS=Object.freeze([
 ["imperial_gold","Imperial Dourada",0xb48a39,0xf3ce73,0xffe6a1],
 ["royal_sapphire","Safira Real",0x234c9b,0x519ddd,0xd7eaff],
 ["celestial","Celestial",0xd4ddec,0x8cb8ed,0xffe8b7],
 ["shadow","Sombria",0x27233d,0x6d438e,0xbf93f7],
 ["infernal","Infernal",0x642823,0xd6502f,0xffbc65],
 ["frozen","Congelada",0x5894b4,0xa2e3ee,0xe8fbff],
 ["ancestral","Dracônica Ancestral",0x413b35,0x9a6644,0xe7b878]
].map(([id,name,...colors])=>Object.freeze({id,name,colors:Object.freeze(colors)})));
export function getDragonCosmeticPreview(id){
 return DRAGON_COSMETIC_PREVIEWS.find(s=>s.id===id)||null;
}
export function resolveDragonPreviewId(request,dragonKey){
 return request?.dragonKey===dragonKey&&getDragonCosmeticPreview(request.id)?request.id:null;
}
