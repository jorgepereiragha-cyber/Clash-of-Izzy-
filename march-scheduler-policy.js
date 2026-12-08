// Bounded fair-ish scheduled march progression for the isolated beta.
// Sort realms by their oldest outstanding due march; keep the D1/CPU budget small.
// The combat settlement remains in worker.js and retains its atomic D1.batch guards.
export const MAX_DUE_KINGDOMS_PER_TICK = 4;
export const MAX_DUE_MARCHES_PER_KINGDOM = 2;

export const DUE_MARCH_KINGDOMS_SQL =
  "SELECT kingdom_id FROM marches WHERE status='marching' AND arrives_at<=? " +
  "GROUP BY kingdom_id ORDER BY MIN(arrives_at), kingdom_id LIMIT ?";

// Explicit preview opt-in: cooldowns persist between scheduled invocations.
export const MARCH_RETRY_DELAY_MS = 5 * 60 * 1000;
export const DUE_MARCH_KINGDOMS_WITH_RETRY_SQL =
  "SELECT m.kingdom_id,r.retry_after_ms FROM marches m LEFT JOIN march_scheduler_retry r ON r.kingdom_id=m.kingdom_id " +
  "WHERE m.status='marching' AND m.arrives_at<=? AND (r.retry_after_ms IS NULL OR r.retry_after_ms<=?) " +
  "GROUP BY m.kingdom_id,r.retry_after_ms ORDER BY MIN(m.arrives_at),m.kingdom_id LIMIT ?";
const DEFER_SQL = "INSERT INTO march_scheduler_retry(kingdom_id,retry_after_ms) VALUES(?,?) ON CONFLICT(kingdom_id) DO UPDATE SET retry_after_ms=MAX(march_scheduler_retry.retry_after_ms,excluded.retry_after_ms)";
const CLEAR_SQL = "DELETE FROM march_scheduler_retry WHERE kingdom_id=? AND retry_after_ms=?";

export async function resolveDueMarchKingdoms({
  db, now, resolveKingdom, onFailure = () => {}, persistentRetry = false,
  realmLimit = MAX_DUE_KINGDOMS_PER_TICK,
  marchLimit = MAX_DUE_MARCHES_PER_KINGDOM,
} = {}) {
  if (!db || typeof resolveKingdom !== "function") {
    throw new Error("Missing scheduler database or settlement handler");
  }
  const maxRealms = Math.max(1, Math.min(MAX_DUE_KINGDOMS_PER_TICK,
    Math.floor(Number(realmLimit) || 1)));
  const maxMarches = Math.max(1, Math.min(MAX_DUE_MARCHES_PER_KINGDOM,
    Math.floor(Number(marchLimit) || 1)));
  const queryAt = typeof now === "string" && Number.isFinite(Date.parse(now))
    ? now : new Date().toISOString();
  const queryMs = Date.parse(queryAt);
  const due = persistentRetry
    ? await db.prepare(DUE_MARCH_KINGDOMS_WITH_RETRY_SQL).bind(queryAt, queryMs, maxRealms).all()
    : await db.prepare(DUE_MARCH_KINGDOMS_SQL).bind(queryAt, maxRealms).all();
  let completed = 0, failed = 0;
  // Diagnostic failures must never prevent other due kingdoms from settling.
  const reportFailure = async (id, error) => {
    try { await onFailure(id, error); }
    catch { console.warn("Beta march failure reporter failed; continuing tick"); }
  };
  for (const row of (due.results || []).slice(0, maxRealms)) {
    const id = Number(row.kingdom_id);
    if (!Number.isSafeInteger(id) || id <= 0) {
      failed++;
      await reportFailure(row.kingdom_id, new Error("Invalid realm identifier"));
      continue;
    }
    try {
      await resolveKingdom(id, maxMarches);
      completed++;
    } catch (error) {
      failed++;
      if (persistentRetry) {
        try { await db.prepare(DEFER_SQL).bind(id,queryMs+MARCH_RETRY_DELAY_MS).run(); }
        catch (retryError) { await reportFailure(id,retryError); }
      }
      await reportFailure(id, error);
      continue;
    }
    if (persistentRetry && row.retry_after_ms != null) {
      try { await db.prepare(CLEAR_SQL).bind(id,row.retry_after_ms).run(); }
      catch (retryError) { await reportFailure(id,retryError); }
    }
  }
  return { selected: completed + failed, completed, failed };
}
