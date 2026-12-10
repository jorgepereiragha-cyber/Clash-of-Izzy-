import test from "node:test";
import assert from "node:assert/strict";
import {
  assertPreviewTarget, runRecoveryProof,
  PREVIEW_DATABASE_ID, PRODUCTION_DATABASE_ID, CONFIRM_PHRASE,
} from "../scripts/d1-preview-recovery-proof.mjs";

const base = {
  accountId: "a".repeat(32), token: "token-de-teste",
  databaseId: PREVIEW_DATABASE_ID, confirmPhrase: CONFIRM_PHRASE,
};

test("travas recusam produção, UUID divergente e sem frase", () => {
  assert.throws(() => assertPreviewTarget({ ...base, databaseId: PRODUCTION_DATABASE_ID }), /produção/);
  assert.throws(() => assertPreviewTarget({ ...base, databaseId: randomUuid() }), /Preview descartável/);
  assert.throws(() => assertPreviewTarget({ ...base, confirmPhrase: "" }), /confirmação/);
  assert.doesNotThrow(() => assertPreviewTarget(base));
});
function randomUuid() { return "11111111-2222-4333-8444-555555555555"; }

// D1 simulado: estado em memória + snapshot no bookmark + restore.
function fakeD1() {
  let markers = new Set();
  let snapshot = null;
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push(url);
    const ok = (result) => ({ ok: true, status: 200, json: async () => ({ success: true, result }) });
    if (url.endsWith("/time_travel/bookmark")) { snapshot = new Set(markers); return ok({ bookmark: "bm-secreto" }); }
    if (url.endsWith("/time_travel/restore")) {
      assert.equal(JSON.parse(init.body).bookmark, "bm-secreto");
      markers = new Set(snapshot); return ok({});
    }
    const { sql, params = [] } = JSON.parse(init.body);
    if (sql.startsWith("CREATE TABLE")) return ok([{ success: true, results: [] }]);
    if (sql.startsWith("INSERT")) { markers.add(params[0]); return ok([{ success: true, results: [] }]); }
    if (sql.startsWith("DELETE")) { markers.delete(params[0]); return ok([{ success: true, results: [] }]); }
    if (sql.includes("marching_snapshots"))
      return ok([{ success: true, results: [{ marching_snapshots: 7, marker_rows: markers.has(params[0]) ? 1 : 0 }] }]);
    throw new Error("SQL inesperado: " + sql);
  };
  return { fetchImpl, calls, markers: () => markers };
}

test("ensaio completo: marcador, dano, restore, verificação e limpeza", async () => {
  const fake = fakeD1();
  const evidence = await runRecoveryProof({ ...base, fetchImpl: fake.fetchImpl, runId: "run-1" });
  assert.equal(evidence.status, "recovery_proved");
  assert.equal(evidence.marker_restored_exactly_once, true);
  assert.equal(evidence.counts_preserved, true);
  assert.equal(evidence.cleanup_verified, true);
  assert.equal(fake.markers().size, 0);
  assert.ok(!JSON.stringify(evidence).includes("bm-secreto"), "bookmark nunca vai para a evidência");
  assert.ok(fake.calls.every(u => u.includes(PREVIEW_DATABASE_ID)));
});

test("produção é recusada antes de qualquer chamada de rede", async () => {
  const fake = fakeD1();
  await assert.rejects(
    runRecoveryProof({ ...base, databaseId: PRODUCTION_DATABASE_ID, fetchImpl: fake.fetchImpl }),
    /produção/);
  assert.equal(fake.calls.length, 0);
});
