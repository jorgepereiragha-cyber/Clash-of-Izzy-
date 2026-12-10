// Ensaio de recuperação D1 SOMENTE no Preview descartável.
//
// Prova: marcador sintético -> bookmark Time Travel -> apagar marcador ->
// restore do bookmark -> marcador de volta exatamente uma vez -> limpeza.
// Nunca roda contra produção: o UUID é fixo no código e qualquer outro
// alvo é recusado antes de qualquer chamada de rede.
import { createHash, randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";

export const PREVIEW_DATABASE_ID = "6674c0ac-3636-4e57-bff8-23cf60ab9637";
export const PRODUCTION_DATABASE_ID = "7e63af59-d9ff-4159-a9cf-b02e35b92605";
export const CONFIRM_PHRASE = "RESTAURAR SOMENTE PREVIEW DESCARTAVEL";

export function assertPreviewTarget({ databaseId, confirmPhrase, accountId, token }) {
  if (databaseId === PRODUCTION_DATABASE_ID)
    throw new Error("RECUSADO: alvo é o D1 de produção.");
  if (databaseId !== PREVIEW_DATABASE_ID)
    throw new Error("RECUSADO: UUID não é o Preview descartável exato.");
  if (confirmPhrase !== CONFIRM_PHRASE)
    throw new Error("RECUSADO: frase de confirmação ausente ou divergente.");
  if (!/^[a-fA-F0-9]{32}$/.test(accountId || ""))
    throw new Error("RECUSADO: account id inválido.");
  if (!token || /\s/.test(token))
    throw new Error("RECUSADO: token ausente ou inválido.");
}

const COUNTS_SQL = `SELECT
  (SELECT COUNT(*) FROM marches WHERE status='marching' AND hero_snapshot_json IS NOT NULL) AS marching_snapshots,
  (SELECT COUNT(*) FROM d1_recovery_proof WHERE run_id=?) AS marker_rows`;

export async function runRecoveryProof({
  fetchImpl = fetch,
  accountId,
  token,
  databaseId,
  confirmPhrase,
  runId = randomUUID(),
}) {
  assertPreviewTarget({ databaseId, confirmPhrase, accountId, token });
  const base = `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}`;
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

  async function api(path, init = {}) {
    const res = await fetchImpl(base + path, { ...init, headers, redirect: "manual" });
    const payload = await res.json().catch(() => null);
    if (!res.ok || payload?.success !== true)
      throw new Error(`D1 API falhou em ${path} (HTTP ${res.status})`);
    return payload.result;
  }
  async function query(sql, params = []) {
    const result = await api("/query", { method: "POST", body: JSON.stringify({ sql, params }) });
    if (!Array.isArray(result) || result[0]?.success !== true)
      throw new Error("Query D1 não confirmada.");
    return result[0].results || [];
  }

  await query(`CREATE TABLE IF NOT EXISTS d1_recovery_proof(
    run_id TEXT PRIMARY KEY, marker TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
  await query("INSERT INTO d1_recovery_proof(run_id, marker) VALUES(?, ?)", [runId, "clash-of-izzy-recovery-proof"]);
  const before = (await query(COUNTS_SQL, [runId]))[0];
  if (before?.marker_rows !== 1) throw new Error("Marcador sintético não foi criado exatamente uma vez.");

  const { bookmark } = await api("/time_travel/bookmark");
  if (typeof bookmark !== "string" || !bookmark) throw new Error("Bookmark Time Travel indisponível.");

  // Dano sintético e descartável: só a linha deste ensaio.
  await query("DELETE FROM d1_recovery_proof WHERE run_id=?", [runId]);
  const damaged = (await query(COUNTS_SQL, [runId]))[0];
  if (damaged?.marker_rows !== 0) throw new Error("Dano sintético não confirmado; restore não disparado.");

  await api("/time_travel/restore", { method: "POST", body: JSON.stringify({ bookmark }) });

  const after = (await query(COUNTS_SQL, [runId]))[0];
  const restored = after?.marker_rows === 1;
  const countsPreserved = after?.marching_snapshots === before.marching_snapshots;
  // Limpeza sempre, mesmo se a verificação falhar.
  await query("DELETE FROM d1_recovery_proof WHERE run_id=?", [runId]).catch(() => {});
  const cleaned = (await query(COUNTS_SQL, [runId]).catch(() => [{}]))[0]?.marker_rows === 0;

  const evidence = {
    environment: "preview",
    database_id: databaseId,
    run_id: runId,
    bookmark_sha256: createHash("sha256").update(bookmark).digest("hex"),
    marker_restored_exactly_once: restored,
    marching_snapshots_before: before.marching_snapshots,
    marching_snapshots_after: after?.marching_snapshots ?? null,
    counts_preserved: countsPreserved,
    cleanup_verified: cleaned,
    status: restored && countsPreserved && cleaned ? "recovery_proved" : "failed",
  };
  if (evidence.status !== "recovery_proved")
    throw new Error("Prova de recuperação reprovada: " + JSON.stringify(evidence));
  return evidence;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const evidence = await runRecoveryProof({
    accountId: process.env.CLOUDFLARE_ACCOUNT_ID || "",
    token: process.env.CLOUDFLARE_D1_TOKEN || "",
    databaseId: process.env.D1_PREVIEW_DATABASE_ID || "",
    confirmPhrase: process.env.D1_RECOVERY_CONFIRM || "",
  });
  console.log("D1_PREVIEW_RECOVERY_PROOF=" + JSON.stringify(evidence));
}
