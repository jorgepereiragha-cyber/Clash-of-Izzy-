// Offline comparison only. Takes metadata exports, never connects to D1 or Cloudflare.
import {readFileSync,readdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export const LIVE_FLAGS = Object.freeze([
 'CITY_SPECIAL_BUILDINGS_ENABLED','CIVILIZATION_ENABLED','GAME_4X_SYSTEMS_ENABLED','PRODUCTION_CANONICAL_WORLD_ENABLED',
 'PRODUCTION_EXPEDITION_OVERFLOW_ACCESS_ENABLED','PRODUCTION_EXPEDITION_OVERFLOW_SETTLEMENT_ENABLED',
 'PRODUCTION_GATHERING_5M_ENABLED','PRODUCTION_MONSTER_HUNT_ACCOUNTING_ENABLED','PRODUCTION_MONSTER_HUNTS_ENABLED',
 'PRODUCTION_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED','PRODUCTION_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED',
 'PRODUCTION_WORLD_COORDINATES_VERIFIED','WORLD_REALTIME_INVALIDATION_ENABLED',
]);
const PAYMENT_FLAGS=['COMMERCIAL_SALES_ENABLED','MP_PAYMENTS_ENABLED','NUBANK_PIX_ENABLED'];
const PROTECTED=new Set([
 '0040_support_packages.sql','0042_level_packs_p1_p8.sql','0043_fix_vip_catalog.sql',
 '0044_reconcile_level_packs.sql','0061_vip_promotion_50.sql',
]);
const sha=s=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s);
const list=l=>Array.isArray(l)&&l.length>0&&l.every(x=>typeof x==='string'&&x.length>0);
const duplicates=l=>[...new Set(l.filter((x,i)=>l.indexOf(x)!==i))].sort();
export function auditParity({currentSha,candidateSha,candidateVars,activeVars,history,files}) {
 const blockers=[];
 if(!sha(currentSha)||!sha(candidateSha)) blockers.push('versions_not_pinned');
 if(candidateVars?.ENVIRONMENT!=='production') blockers.push('incorrect_candidate_profile');
 const activeUnknown=LIVE_FLAGS.filter(k=>!['true','false'].includes(activeVars?.[k]));
 const unplannedEnable=LIVE_FLAGS.filter(k=>activeVars?.[k]==='false'&&candidateVars?.[k]==='true');
 const changes=LIVE_FLAGS.filter(k=>activeVars?.[k]==='true'&&candidateVars?.[k]!=='true');
 const paymentUnverified=PAYMENT_FLAGS.filter(k=>activeVars?.[k]!=='false'||candidateVars?.[k]!=='false');
 if(activeUnknown.length) blockers.push('active_flags_not_verified');
 if(changes.length) blockers.push('active_gameplay_would_be_disabled');
 if(unplannedEnable.length) blockers.push('gameplay_would_be_newly_enabled');
 if(paymentUnverified.length) blockers.push('payments_not_confirmed_off');
 let outsideRepository=[],pending=[],duplicateHistory=[],duplicateFiles=[],protectedPending=[];
 if(!list(history)||!list(files)) blockers.push('migration_inventory_not_verified');
 else {
   const h=new Set(history),f=new Set(files);
   outsideRepository=[...h].filter(x=>!f.has(x)).sort();
   pending=[...f].filter(x=>!h.has(x)).sort();
   duplicateHistory=duplicates(history); duplicateFiles=duplicates(files);
   protectedPending=[...PROTECTED].filter(x=>!h.has(x)).sort();
   if(outsideRepository.length) blockers.push('remote_history_outside_repository');
   if(duplicateHistory.length||duplicateFiles.length) blockers.push('duplicate_migration');
   if(pending.length) blockers.push('unreconciled_pending_migrations');
   if(protectedPending.length) blockers.push('protected_migration_pending');
 }
 return {status:blockers.length?'BLOCKED':'NO_DIVERGENCE_IN_SUPPLIED_METADATA',launchAuthorized:false,blockers,
   activeUnknown,gameplayWouldBeDisabled:changes,gameplayWouldBeNewlyEnabled:unplannedEnable,paymentUnverified,outsideRepository,pending,duplicateHistory,duplicateFiles,protectedPending};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 try{
   const [candidateConfig,baseline,migrations,candidateSha]=process.argv.slice(2);
   const read=path=>JSON.parse(readFileSync(path,'utf8'));
   const b=read(baseline);
   const files=readdirSync(migrations,{withFileTypes:true}).filter(x=>x.isFile()&&x.name.endsWith('.sql')).map(x=>x.name);
   const result=auditParity({currentSha:b.releaseSha,candidateSha,candidateVars:read(candidateConfig).vars,activeVars:b.flags,history:b.migrationNames,files});
   console.log(JSON.stringify(result,null,2));
   process.exitCode=result.status==='BLOCKED'?1:0;
 }catch(error){console.error('BLOCKED: invalid or missing input metadata:',error.message);process.exitCode=2}
}
