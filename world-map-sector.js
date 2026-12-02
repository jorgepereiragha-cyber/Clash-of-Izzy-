const CASTLES_PER_PAGE = 40;
const HALF_WIDTH = 24;
const HALF_HEIGHT = 20;

export function parseWorldSector(params) {
  function integer(name, min, max, fallback) {
    const [value, duplicate] = params.getAll(name);
    if (duplicate !== undefined) return null;
    if (value === undefined) return fallback;
    if (!/^-?\d{1,16}$/.test(value)) return null;
    const number = Number(value);
    return Number.isSafeInteger(number) && number >= min && number <= max ? number : null;
  }
  const x = integer("x", -1000000, 1000000, null);
  const z = integer("z", -1000000, 1000000, null);
  const after = integer("after", 0, Number.MAX_SAFE_INTEGER, 0);
  if (x === null || z === null || after === null) return null;
  return {x, z, after};
}

export async function readWorldSector(db, kingdom, {x, z, after}) {
  const bounds = {minX:x-HALF_WIDTH, maxX:x+HALF_WIDTH, minZ:z-HALF_HEIGHT, maxZ:z+HALF_HEIGHT};
  const region = kingdom.map_region;
  const range = [bounds.minX, bounds.maxX, bounds.minZ, bounds.maxZ];
  const [castles, landmarks] = await db.batch([
    db.prepare(
      "SELECT t.id,t.name,t.x,t.z,t.terrain,t.territory_kind,t.owner_kingdom_id,t.level,"+
      " k.id AS kingdom_id,k.kingdom_name,k.castle_level,k.power,k.equipped_skin_id AS castle_skin_id,"+
      " COALESCE(n.nickname,p.name) AS commander_name,"+
      " COALESCE(a.tag,'') AS alliance_tag"+
      " FROM world_territories t JOIN kingdoms k ON k.id=t.owner_kingdom_id AND k.map_region=t.map_region"+
      " JOIN players p ON p.id=k.player_id LEFT JOIN player_nicknames n ON n.player_id=p.id"+
      " LEFT JOIN alliance_members am ON am.kingdom_id=k.id LEFT JOIN alliances a ON a.id=am.alliance_id"+
      " WHERE t.map_region=? AND t.territory_kind='castle' AND t.id>? AND k.id<>?"+
      " AND t.x BETWEEN ? AND ? AND t.z BETWEEN ? AND ? ORDER BY t.id LIMIT ?"
    ).bind(region, after, kingdom.id, ...range, CASTLES_PER_PAGE + 1),
    db.prepare(
      "SELECT t.id,t.name,t.x,t.z,t.terrain,t.resource_type,t.resource_rate,t.owner_kingdom_id,t.level,t.alliance_id,"+
      " t.shield_until,COALESCE(a.tag,'') AS controlling_alliance_tag,"+
      " CASE WHEN t.territory_key LIKE 'royal_throne_%' THEN 'throne' ELSE t.territory_kind END AS territory_kind"+
      " FROM world_territories t LEFT JOIN alliances a ON a.id=t.alliance_id"+
      " WHERE t.map_region=? AND t.territory_kind='resource' AND t.x BETWEEN ? AND ? AND t.z BETWEEN ? AND ? ORDER BY t.id"
    ).bind(region, ...range)
  ]);
  const page = castles.results.slice(0, CASTLES_PER_PAGE);
  return {region, x, z, bounds, territories:[...landmarks.results, ...page],
    nextCursor:castles.results.length > CASTLES_PER_PAGE ? page.at(-1).id : null};
}
