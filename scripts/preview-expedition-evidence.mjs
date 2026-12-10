import assert from "node:assert/strict";

export function assertBothPreviewExpeditions(proofs) {
  assert.equal(proofs?.length, 2, "Preview evidence requires two completed expeditions");
  for (const proof of proofs) {
    assert.ok(Number.isSafeInteger(proof?.kingdomId) && proof.kingdomId > 0);
    assert.ok(typeof proof.expeditionId === "string" && proof.expeditionId.startsWith(proof.kingdomId + ":"));
    assert.match(proof.nodeId, /^node_\d{3}$/);
    for (const count of [proof.credited, proof.remaining]) assert.ok(Number.isSafeInteger(count) && count >= 0);
    assert.equal(proof.credited, 500, "One withdrawal must settle exactly 500");
    assert.equal(proof.credited + proof.remaining, 5_000_000, "Each account must reconcile its own 5M");
  }
  assert.notEqual(proofs[0].kingdomId, proofs[1].kingdomId, "Accounts must own independent kingdoms");
  assert.notEqual(proofs[0].nodeId, proofs[1].nodeId, "Collectors must use separate nodes");
}
