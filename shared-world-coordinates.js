// All player castles belong to one shared world (Clash of Izzy).
// Coordinates expand in 20 columns; map_region stays at 1 and is retained
// only for compatibility with the existing D1 schema.
export function getSharedWorldCoordinates(kingdomId) {
  const id = Number(kingdomId);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new RangeError("kingdomId must be a positive safe integer");
  }

  const slot = id - 1;
  return {
    mapX: ((slot % 20) - 10) * 5,
    mapZ: (Math.floor(slot / 20) - 10) * 5,
    mapRegion: 1,
  };
}

// Preview opt-in is independent of invite access. Production requires separate coordinate audit.
// Keep disabled until the isolated schema and existing coordinates are audited.
export function canonicalWorldEnabled(env) {
  return env?.ENVIRONMENT === "beta" || (env?.ENVIRONMENT === "preview" && env.PREVIEW_CANONICAL_WORLD_ENABLED === "true") ||
    (env?.ENVIRONMENT === "production" && env.PRODUCTION_CANONICAL_WORLD_ENABLED === "true" && env.PRODUCTION_WORLD_COORDINATES_VERIFIED === "true");
}
