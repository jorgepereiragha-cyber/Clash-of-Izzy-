// Offline SQL batch preparation. No network, credentials, or D1 writes.
// Normalize numeric storage representation without changing coordinate values: REAL 5.0 and INTEGER 5 serialize identically.
// Non-integral and invalid values remain visible to the spatial audit.
const coord=c=>`CASE WHEN typeof(${c}) IN ('integer','real') AND ${c}=CAST(${c} AS INTEGER) THEN CAST(${c} AS INTEGER) ELSE ${c} END`;
const tables={kingdoms:`id,map_region,map_slot,${coord('map_x')},${coord('map_z')}`,resource_nodes:`${coord('map_x')},${coord('map_y')},reserved_by_rally IS NOT NULL,occupied_by IS NOT NULL`,world_territories:`map_region,${coord('x')},${coord('z')},territory_kind,owner_kingdom_id,territory_key`,world_monsters:`map_region,${coord('x')},${coord('z')}`};
const active={marches:"status='marching'",rallies:"status IN ('gathering','marching')",resource_expeditions:"phase IN ('outbound','gathering','returning')"};
const cap=10000;
const fields=Object.entries(tables).flatMap(([name,cols])=>[
 `(SELECT COUNT(*) FROM ${name}) AS ${name}_count`,
 `(SELECT CASE WHEN COUNT(*)<=${cap} THEN json_group_array(json(row_json)) END FROM (SELECT json_array(${cols}) AS row_json FROM ${name} ORDER BY row_json LIMIT ${cap+1})) AS ${name}`
]);
for(const [name,where] of Object.entries(active))fields.push(`(SELECT COUNT(*) FROM ${name} WHERE ${where}) AS ${name}_active`);
export const orderedSnapshotSql='SELECT '+fields.join(',');
const keys=[...Object.keys(tables).flatMap(k=>[k+'_count',k]),...Object.keys(active).map(k=>k+'_active')];
const moveCte=`m AS (SELECT json_extract(value,'$.kingdomId') AS id,json_extract(value,'$.from.slot') AS oldSlot,json_extract(value,'$.from.x') AS oldX,json_extract(value,'$.from.z') AS oldZ,json_extract(value,'$.to.slot') AS slot,json_extract(value,'$.to.x') AS x,json_extract(value,'$.to.z') AS z,json_extract(value,'$.mirrorKey') AS mirror FROM json_each(?))`;
const guard=(clauses)=>`SELECT CASE WHEN ${clauses.join(' AND ')} THEN 1 ELSE abs(-9223372036854775808) END AS relocation_guard FROM actual`;
const int=n=>Number.isSafeInteger(n);
// D1 REST transports bind values as strings; counts are validated safe integers above the SQL boundary.
const snapshotEquality=k=>`actual.${k} IS ${k.endsWith('_count')||k.endsWith('_active')?'CAST(? AS INTEGER)':'?'}`;
export function buildGuardedRelocationBatch(before,plan){
 if(!plan||plan.scope!=='offline-plan-only'||!Array.isArray(plan.moves)||plan.castles!==before.kingdoms_count||plan.unchanged+plan.moves.length!==plan.castles)throw Error('Invalid relocation plan');
 for(const k of Object.keys(tables))if(!int(before[k+'_count'])||before[k+'_count']<0||before[k+'_count']>cap||typeof before[k]!=='string'||Buffer.byteLength(before[k])>1000000)throw Error('Invalid snapshot');
 for(const k of Object.keys(active))if(before[k+'_active']!==0)throw Error('Active operations');
 const ids=new Set(),slots=new Set();
 for(const m of plan.moves){
  if(!int(m.kingdomId)||m.kingdomId<1||ids.has(m.kingdomId)||!m.from||!m.to||![m.from.slot,m.from.x,m.from.z,m.to.slot,m.to.x,m.to.z].every(int)||m.from.slot<0||m.to.slot<0||slots.has(m.to.slot)||(m.mirrorKey!==null&&m.mirrorKey!=='kingdom_castle_'+m.kingdomId))throw Error('Invalid relocation move');
  ids.add(m.kingdomId);slots.add(m.to.slot);
 }
 const moves=JSON.stringify(plan.moves);
 if(Buffer.byteLength(moves)>1000000)throw Error('Plan exceeds batch bound');
 const prior={sql:`WITH actual AS (${orderedSnapshotSql}) `+guard(keys.map(snapshotEquality)),params:keys.map(k=>before[k])};
 const castles={sql:`WITH ${moveCte} UPDATE kingdoms SET map_slot=m.slot,map_x=m.x,map_z=m.z FROM m WHERE kingdoms.id=m.id AND kingdoms.map_region=1 AND kingdoms.map_slot=m.oldSlot AND kingdoms.map_x=m.oldX AND kingdoms.map_z=m.oldZ`,params:[moves]};
 const mirrors={sql:`WITH ${moveCte} UPDATE world_territories SET x=m.x,z=m.z FROM m WHERE world_territories.territory_key=m.mirror AND world_territories.territory_kind='castle' AND world_territories.map_region=1 AND world_territories.owner_kingdom_id=m.id AND world_territories.x=m.oldX AND world_territories.z=m.oldZ`,params:[moves]};
 const expected=(table,match,change)=>`${table}_expected AS (SELECT json_group_array(json(row_json)) AS rows FROM (SELECT CASE WHEN m.id IS NULL THEN j.value ELSE ${change} END AS row_json FROM json_each(?) j LEFT JOIN m ON ${match} ORDER BY row_json))`;
 const afterKeys=keys.filter(k=>k!=='kingdoms'&&k!=='world_territories');
 const after={sql:`WITH ${moveCte}, actual AS (${orderedSnapshotSql}), ${expected('kingdoms',"json_extract(j.value,'$[0]')=m.id","json_set(j.value,'$[2]',m.slot,'$[3]',m.x,'$[4]',m.z)")}, ${expected('world_territories',"json_extract(j.value,'$[5]')=m.mirror AND json_extract(j.value,'$[4]')=m.id AND json_extract(j.value,'$[0]')=1 AND json_extract(j.value,'$[3]')='castle'","json_set(j.value,'$[1]',m.x,'$[2]',m.z)")} `+guard([...afterKeys.map(snapshotEquality),'actual.kingdoms IS (SELECT rows FROM kingdoms_expected)','actual.world_territories IS (SELECT rows FROM world_territories_expected)']),params:[moves,before.kingdoms,before.world_territories,...afterKeys.map(k=>before[k])]};
 return [prior,castles,mirrors,after];
}
