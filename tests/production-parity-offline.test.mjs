import test from 'node:test';
import assert from 'node:assert/strict';
import {auditParity,LIVE_FLAGS} from '../scripts/production-parity-offline.mjs';
const flags={...Object.fromEntries(LIVE_FLAGS.map(k=>[k,'true'])),COMMERCIAL_SALES_ENABLED:'false',MP_PAYMENTS_ENABLED:'false',NUBANK_PIX_ENABLED:'false'};
const history=['0040_support_packages.sql','0042_level_packs_p1_p8.sql','0043_fix_vip_catalog.sql','0044_reconcile_level_packs.sql','0061_vip_promotion_50.sql','0065_march_scheduler_retry.sql'];
const ok={currentSha:'a'.repeat(40),candidateSha:'b'.repeat(40),activeVars:flags,candidateVars:{...flags,ENVIRONMENT:'production'},history,files:[...history]};
test('matching local metadata is not launch approval',()=>{
 const r=auditParity(ok);
 assert.equal(r.status,'NO_DIVERGENCE_IN_SUPPLIED_METADATA'); assert.equal(r.launchAuthorized,false);
});
test('refuses removal of all thirteen active gameplay flags and a payment change',()=>{
 const candidateVars={...ok.candidateVars,...Object.fromEntries(LIVE_FLAGS.map(k=>[k,'false'])),NUBANK_PIX_ENABLED:'true'};
 const r=auditParity({...ok,candidateVars});
 assert.equal(r.status,'BLOCKED'); assert.deepEqual(r.gameplayWouldBeDisabled,LIVE_FLAGS);
 assert.deepEqual(r.paymentUnverified,['NUBANK_PIX_ENABLED']);
});
test('separates unknown history, missing 0061 and duplicates',()=>{
 const h=history.filter(x=>!x.startsWith('0061')); h.push('0066_not_in_checkout.sql',h[0]);
 const r=auditParity({...ok,history:h});
 assert.deepEqual(r.outsideRepository,['0066_not_in_checkout.sql']);
 assert.deepEqual(r.protectedPending,['0061_vip_promotion_50.sql']);
 assert.deepEqual(r.duplicateHistory,['0040_support_packages.sql']);
 assert.equal(r.status,'BLOCKED');
});
test('refuses incomplete exports and non-production profiles',()=>{
 const r=auditParity({...ok,activeVars:{},history:[],candidateVars:{ENVIRONMENT:'preview'},candidateSha:'short'});
 assert(r.blockers.includes('migration_inventory_not_verified'));
 assert(r.blockers.includes('versions_not_pinned'));
 assert(r.blockers.includes('incorrect_candidate_profile'));
 assert.equal(r.activeUnknown.length,13);
});
test('does not approve silent activation of a disabled feature',()=>{
 const activeVars={...flags,[LIVE_FLAGS[0]]:'false'};
 const r=auditParity({...ok,activeVars});
 assert.equal(r.status,'BLOCKED');
 assert.deepEqual(r.gameplayWouldBeNewlyEnabled,[LIVE_FLAGS[0]]);
});
test('refuses an omitted civilization flag even if the twelve legacy switches match',()=>{
 const candidateVars={...ok.candidateVars}; delete candidateVars.CIVILIZATION_ENABLED;
 const r=auditParity({...ok,candidateVars});
 assert.equal(r.status,'BLOCKED');
 assert.deepEqual(r.gameplayWouldBeDisabled,['CIVILIZATION_ENABLED']);
 assert.equal(r.launchAuthorized,false);
});
