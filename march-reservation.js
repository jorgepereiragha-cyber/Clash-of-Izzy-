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


// Count reservations without enabling advanced tiers. Malformed/unknown records
// reserve capacity conservatively until repaired; never treat them as empty.
export const INVALID_MARCH_CAPACITY = 1000000000;
export function reservedMarchTroopCount(raw){
  try{return decodeMarchReservation(raw,{maxTier:19}).troops.reduce((sum,row)=>sum+row.quantity,0);}
  catch{return INVALID_MARCH_CAPACITY;}
}

// SQL counterpart for the existing marches alias m. Both the preliminary
// capacity check and the atomic training debit must use this same expression.
export const MARCH_RESERVED_TROOPS_SQL = `CASE
  WHEN COALESCE(json_valid(m.units_json),0)=0 THEN ${INVALID_MARCH_CAPACITY}
  WHEN json_type(m.units_json)<>'object' THEN ${INVALID_MARCH_CAPACITY}
  WHEN json_type(m.units_json,'$.version') IS NULL THEN
    (SELECT COALESCE(SUM(CASE WHEN j.type='integer' AND j.value>0 THEN j.value ELSE ${INVALID_MARCH_CAPACITY} END),${INVALID_MARCH_CAPACITY}) FROM json_each(m.units_json) j)
  WHEN json_type(m.units_json,'$.version')='integer' AND json_extract(m.units_json,'$.version')=2
       AND json_type(m.units_json,'$.troops')='array' THEN
    (SELECT COALESCE(SUM(CASE WHEN j.type<>'object' THEN ${INVALID_MARCH_CAPACITY}
      WHEN json_type(j.value,'$.quantity')='integer' AND json_extract(j.value,'$.quantity')>0
      THEN json_extract(j.value,'$.quantity') ELSE ${INVALID_MARCH_CAPACITY} END),${INVALID_MARCH_CAPACITY})
     FROM json_each(m.units_json,'$.troops') j)
  ELSE ${INVALID_MARCH_CAPACITY} END`;
