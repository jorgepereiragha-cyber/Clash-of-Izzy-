import {canonicalWorldEnabled} from "./shared-world-coordinates.js";

// Accounting remains independent of new dispatch permission.
// Once real expeditions exist, accounting must remain enabled until they settle.
// Disabled environments never reference migration 0051, preserving legacy schemas.
export function expeditionAccountingEnabled(env){
 return (env?.ENVIRONMENT==="beta"&&env.BETA_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED==="true") ||
  (env?.ENVIRONMENT==="preview"&&env.PREVIEW_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED==="true") ||
  (env?.ENVIRONMENT==="production"&&env.PRODUCTION_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED==="true");
}
const ACTIVE="('outbound','gathering','returning')";
function column(name){
 if(!["kingdoms.id","army_units.kingdom_id","?"].includes(name))throw new RangeError("Invalid expedition accounting correlation");
 return name;
}
export function expeditionSlotSuffix(env,kingdomColumn){
 if(!expeditionAccountingEnabled(env))return "";
 return "+(SELECT COUNT(*) FROM resource_expeditions e WHERE e.kingdom_id="+column(kingdomColumn)+" AND e.phase IN "+ACTIVE+")";
}
export function expeditionTroopSuffix(env,kingdomColumn){
 if(!expeditionAccountingEnabled(env))return "";
 return "+(SELECT COALESCE(SUM(CAST(j.value AS INTEGER)),0) FROM resource_expeditions e,json_each(e.units_json) j WHERE e.kingdom_id="+column(kingdomColumn)+" AND e.phase IN "+ACTIVE+")";
}

// Preserve the legacy debit SQL unless accounting is enabled.
export function withExpeditionSlotGuard(sql,env,kingdomColumn){
 if(!expeditionAccountingEnabled(env))return sql;
 const predicate="(SELECT COUNT(*) FROM marches WHERE kingdom_id=? AND status='marching')<?";
 if(sql.split(predicate).length!==2)throw new Error("Missing or ambiguous legacy march slot guard");
 return sql.replace(predicate,"("+predicate.slice(0,-2)+expeditionSlotSuffix(env,kingdomColumn)+")<?");
}

// Harvesting existing departures must remain available during a dispatch pause.
export function expeditionHarvestEnabled(env){
 return (env?.ENVIRONMENT==="beta"&&env.BETA_GATHERING_5M_ENABLED==="true") ||
  (env?.ENVIRONMENT==="preview"&&expeditionAccountingEnabled(env)&&env.PREVIEW_GATHERING_5M_ENABLED==="true") ||
  (env?.ENVIRONMENT==="production"&&expeditionAccountingEnabled(env)&&env.PRODUCTION_GATHERING_5M_ENABLED==="true");
}
export function expeditionDispatchEnabled(env){
 if(!expeditionAccountingEnabled(env)||env.GAME_4X_SYSTEMS_ENABLED!=="true"||!expeditionHarvestEnabled(env))return false;
 return (env.ENVIRONMENT==="beta"&&env.BETA_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED==="true") ||
  (env.ENVIRONMENT==="preview"&&env.PREVIEW_CANONICAL_WORLD_ENABLED==="true"&&env.PREVIEW_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED==="true") ||
  (env.ENVIRONMENT==="production"&&canonicalWorldEnabled(env)&&expeditionOverflowSettlementEnabled(env)&&env.PRODUCTION_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED==="true");
}

// Read/claim access is opt-in. Keep this enabled for any existing
// protected deposits even if new expedition dispatch is paused.
export function expeditionOverflowAccessEnabled(env){
 if(!expeditionAccountingEnabled(env))return false;
 return (env.ENVIRONMENT==="beta"&&env.BETA_EXPEDITION_OVERFLOW_ACCESS_ENABLED==="true") ||
 (env.ENVIRONMENT==="preview"&&env.PREVIEW_EXPEDITION_OVERFLOW_ACCESS_ENABLED==="true") ||
 (env.ENVIRONMENT==="production"&&env.PRODUCTION_EXPEDITION_OVERFLOW_ACCESS_ENABLED==="true");
}

// New deposits are independently paused without disabling withdrawal access.
// Requires the migration and claim access. Production activation is not authorized by this module.
export function expeditionOverflowSettlementEnabled(env){
 if(!expeditionOverflowAccessEnabled(env))return false;
 return (env.ENVIRONMENT==="beta"&&env.BETA_EXPEDITION_OVERFLOW_SETTLEMENT_ENABLED==="true") ||
 (env.ENVIRONMENT==="preview"&&env.PREVIEW_EXPEDITION_OVERFLOW_SETTLEMENT_ENABLED==="true") ||
 (env.ENVIRONMENT==="production"&&env.PRODUCTION_EXPEDITION_OVERFLOW_SETTLEMENT_ENABLED==="true");
}

// In the official expedition profile, legacy gather admission must not bypass protected settlement.
// Existing legacy marches still settle under their original contract.
export function legacyGatherAdmissionBlocked(env){
 return env?.ENVIRONMENT==="production"&&expeditionAccountingEnabled(env);
}
