// Pure persistence codec; does not activate advanced tiers or change live routes.
// Old unit maps are explicitly T1; new records preserve type AND tier.
import { canonicalTroopFormation } from "./game-adapter.js";

const exactKeys=(obj,keys)=>obj!==null&&typeof obj==="object"&&!Array.isArray(obj)
  && Object.keys(obj).length===keys.length&&keys.every(key=>Object.hasOwn(obj,key));
function validated(rows,maxTier){
  const canonical=canonicalTroopFormation(rows,{maxTier});
  if(!canonical.length)throw new Error("Reserva de marcha vazia.");
  return canonical;
}

export function encodeMarchReservation(rows,{maxTier=10}={}){
  return JSON.stringify({version:2,troops:validated(rows,maxTier)});
}

export function decodeMarchReservation(raw,{maxTier=10}={}){
  if(typeof raw!=="string"||raw.length>65536)throw new Error("Reserva de marcha invalida.");
  const value=JSON.parse(raw);
  if(value===null||typeof value!=="object"||Array.isArray(value))throw new Error("Reserva de marcha invalida.");
  if(Object.hasOwn(value,"version")){
    if(!exactKeys(value,["version","troops"])||value.version!==2||!Array.isArray(value.troops))
      throw new Error("Versao de reserva nao suportada.");
    for(const row of value.troops)if(!exactKeys(row,["unit_type","tier","quantity"]))
      throw new Error("Stack de reserva invalido.");
    const troops=validated(value.troops,maxTier);
    if(troops.length!==value.troops.length)throw new Error("Stack duplicado na reserva persistida.");
    return {version:2,troops};
  }
  const troops=Object.entries(value).map(([unit_type,quantity])=>({unit_type,tier:1,quantity}));
  validated(troops,maxTier);
  // Preserve dispatch order for legacy shared-hospital admission priority.
  return {version:1,troops};
}
