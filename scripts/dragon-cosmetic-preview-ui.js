import {DRAGON_COSMETIC_PREVIEWS,getDragonCosmeticPreview,resolveDragonPreviewId} from "./dragon-cosmetic-preview.js";
const select=document.getElementById("dragonCosmeticSelect"),status=document.getElementById("dragonCosmeticStatus"),swatches=document.getElementById("dragonCosmeticSwatches");
if(select&&status&&swatches){
 for(const skin of DRAGON_COSMETIC_PREVIEWS){
  const option=document.createElement("option");option.value=skin.id;option.textContent=skin.name;select.append(option);
 }
 let key=null;
 function refresh(){
  const next=window.__coiKingdomDragon?.dragon_key||null;
  if(next!==key){key=next;window.__coiDragonCosmeticPreview=null;}
  select.disabled=!key;
  select.value=resolveDragonPreviewId(window.__coiDragonCosmeticPreview,key)||"";
  const skin=getDragonCosmeticPreview(select.value);
  swatches.replaceChildren();
  if(skin)for(const color of skin.colors){
   const swatch=document.createElement("span");
   swatch.style.cssText="width:28px;height:20px;border:1px solid currentColor;border-radius:3px;background:#"+color.toString(16).padStart(6,"0");
   swatches.append(swatch);
  }
  status.textContent=!key?"Equipe um dragão para visualizar.":skin?skin.name+" · prévia temporária na cidade 3D; em 2D, apenas a paleta.":"Aparência original do dragão equipado.";
 }
 select.addEventListener("change",()=>{
  if(!key)return;
  const skin=getDragonCosmeticPreview(select.value);
  window.__coiDragonCosmeticPreview=skin?{dragonKey:key,id:skin.id}:null;
  refresh();window.dispatchEvent(new CustomEvent("coi:dragon-cosmetic-preview"));
 });
 window.addEventListener("coi:kingdom-render",refresh);
 refresh();
}
