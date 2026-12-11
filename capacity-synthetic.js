// Synthetic capacity-run identity (900 CCU qualification), beta only.
//
// The load generator creates hundreds of synthetic accounts from a few
// generator IPs. Two production anti-abuse quotas would otherwise make the
// qualification impossible by construction:
//   - game-start-ip: 20 new kingdoms/hour/IP (900 accounts = 15h+ of ramp);
//   - game-action-network: 600 actions/minute/IP (~44% HTTP 429 at the
//     standard mix with 300 accounts per generator).
//
// This module recognizes an explicitly authorized capacity run and lets
// worker.js swap those two IP quotas for bounded per-run quotas. It never
// disables per-player limits, never grants value and never touches
// payments. Fail closed on every condition:
//   - ENVIRONMENT must be exactly "beta" (production/preview never qualify);
//   - CAPACITY_SYNTHETIC_ENABLED must be "true" (set only for the proof
//     window on the isolated beta Worker, removed afterwards);
//   - commercial sales / Mercado Pago / Nubank Pix must all be disabled;
//   - CAPACITY_RUN_SECRET (Worker secret, >= 32 chars) must match the
//     x-coi-capacity-secret header in constant time;
//   - x-coi-capacity-run must be a well-formed run id, used as the quota
//     identity and recorded on synthetic accounts for the SQL receipt.
export const CAPACITY_SECRET_HEADER = "x-coi-capacity-secret";
export const CAPACITY_RUN_HEADER = "x-coi-capacity-run";
export const CAPACITY_GENERATOR_HEADER = "x-coi-capacity-generator";
export const CAPACITY_SYNTHETIC_EVENT = "capacity_synthetic_account";
// Bounded per-run quotas replacing the per-IP quotas during a proof.
export const CAPACITY_START_LIMIT_PER_HOUR = 5000;
export const CAPACITY_ACTION_LIMIT_PER_MINUTE = 30000;

const RUN_ID_PATTERN = /^[a-z0-9][a-z0-9-]{7,63}$/;
const GENERATOR_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,31}$/;

export function capacitySyntheticConfigured(env) {
  return env?.ENVIRONMENT === "beta"
    && env.CAPACITY_SYNTHETIC_ENABLED === "true"
    && env.COMMERCIAL_SALES_ENABLED !== "true"
    && env.MP_PAYMENTS_ENABLED !== "true"
    && env.NUBANK_PIX_ENABLED !== "true"
    && typeof env.CAPACITY_RUN_SECRET === "string"
    && env.CAPACITY_RUN_SECRET.length >= 32;
}

function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Returns {runId, generatorId} for an authorized synthetic capacity
// request, or null for every ordinary request (including any attempt in
// production, with payments on, or without the exact secret).
export function capacitySyntheticRun(request, env) {
  if (!capacitySyntheticConfigured(env)) return null;
  const runId = request.headers.get(CAPACITY_RUN_HEADER) || "";
  if (!RUN_ID_PATTERN.test(runId)) return null;
  if (!constantTimeEqual(request.headers.get(CAPACITY_SECRET_HEADER) || "", env.CAPACITY_RUN_SECRET)) return null;
  const generatorId = request.headers.get(CAPACITY_GENERATOR_HEADER) || "";
  return {runId, generatorId: GENERATOR_ID_PATTERN.test(generatorId) ? generatorId : null};
}
