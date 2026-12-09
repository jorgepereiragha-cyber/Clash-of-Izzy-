import test from "node:test";
import assert from "node:assert/strict";
import {assertBothPreviewExpeditions} from "../scripts/preview-expedition-evidence.mjs";

const proof = (kingdomId, nodeId, changes = {}) => ({
  kingdomId, nodeId, expeditionId: kingdomId + ":fixture",
  credited: 500, remaining: 4_999_500, ...changes,
});
const first = proof(1, "node_101");
const second = proof(2, "node_102");

test("two Preview collectors each reconcile exactly 5M", () => {
  assert.doesNotThrow(() => assertBothPreviewExpeditions([first, second]));
});
test("an observer or a repeated collector cannot stand in for the second expedition", () => {
  assert.throws(() => assertBothPreviewExpeditions([first]), /two completed expeditions/);
  assert.throws(() => assertBothPreviewExpeditions([first, proof(1, "node_102")]), /independent kingdoms/);
  assert.throws(() => assertBothPreviewExpeditions([first, proof(2, "node_101")]), /separate nodes/);
});
test("a combined total cannot hide loss or duplication on one account", () => {
  assert.throws(() => assertBothPreviewExpeditions([
    proof(1, "node_101", {remaining: 4_999_499}),
    proof(2, "node_102", {remaining: 4_999_501}),
  ]), /Each account/);
  assert.throws(() => assertBothPreviewExpeditions([first, proof(2,"node_102",{credited:1000,remaining:4_999_000})]), /withdrawal/);
});
