const HUNT='valen-pilot-1'
const STRIKE=15
const COOLDOWN=900
const response=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
async function actorKey(identity){
 const arr=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('arven-valen-v1:'+identity)))
 return Array.from(arr,b=>b.toString(16).padStart(2,'0')).join('')
}
async function snapshot(db,actor){
 const path='$.'+actor
 const row=await db.prepare(`SELECT hp,
  coalesce(json_extract(participants, ? || '.hits'), 0) AS local_hits,
  (SELECT count(*) FROM json_each(participants)) AS contributors,
  EXISTS(SELECT 1 FROM valen_reward WHERE hunt_id = valen_hunt.id AND actor = ?) AS rewarded
  FROM valen_hunt WHERE id = ?`).bind(path,actor,HUNT).first()
 if(!row) return {id:HUNT,enemy:'Sentinela de Valen',hp:120,maxHp:120,contributors:0,localHits:0,rewarded:false,eligible:false}
 return {id:HUNT,enemy:'Sentinela de Valen',hp:row.hp,maxHp:120,
  contributors:row.contributors,localHits:row.local_hits,rewarded:!!row.rewarded,
  eligible:row.hp===0&&row.local_hits>0}
}
export async function valen(request,env,now=Date.now()){
 const url=new URL(request.url),endpoint=url.pathname
 if(!['/api/coop/valen','/api/coop/valen/strike','/api/coop/valen/reward'].includes(endpoint))return response({error:'Rota inexistente.'},404)
 // This trusted server-side header must come from the hosted Sites dispatch, not a standalone public Worker.
 const identity=request.headers.get('oai-authenticated-user-id')?.trim()
 if(!identity)return response({error:'Entre com sua conta para jogar.'},401)
 if(!env?.DB)return response({error:'Caçada indisponível.'},503)
 const actor=await actorKey(identity),path='$.'+actor
 if(endpoint==='/api/coop/valen'&&request.method==='GET'){
  const state=await snapshot(env.DB,actor)
  return state?response(state):response({error:'Caçada indisponível.'},503)
 }
 if(request.method!=='POST'||endpoint==='/api/coop/valen')return response({error:'Método inválido.'},405)
 if(request.headers.get('origin')!==url.origin
   ||request.headers.get('sec-fetch-site')==='cross-site'
   ||request.headers.get('content-type')?.split(';')[0]!=='application/json'){
  return response({error:'Ação deve vir da página do Arven.'},403)
 }
 if(endpoint.endsWith('/strike')){
  // No client-controlled damage, target, actor or time. Each participant sends
  // the next sequential number. Retries, simultaneous tabs and stale requests do no extra damage.
  const header=request.headers.get('x-arven-strike')
  const seq=Number(header)
  if(!header||!Number.isSafeInteger(seq)||seq<1||seq>10000)return response({error:'Ataque inválido.'},400)
  await env.DB.prepare('INSERT INTO valen_hunt (id,hp) VALUES (?,120) ON CONFLICT(id) DO NOTHING').bind(HUNT).run()
  const row=await env.DB.prepare(`UPDATE valen_hunt
   SET hp = max(0, hp - ?),
   participants = json_set(participants, ?, json_object('hits', ?,'at',?))
   WHERE id = ? AND hp > 0
     AND coalesce(json_extract(participants, ? || '.hits'),0) = ? - 1
     AND coalesce(json_extract(participants, ? || '.at'),0) <= ?
   RETURNING hp`).bind(STRIKE,path,seq,now,HUNT,path,seq,path,now-COOLDOWN).first()
  const state=await snapshot(env.DB,actor)
  return state?response({...state,accepted:!!row}):response({error:'Caçada indisponível.'},503)
 }
 await env.DB.prepare(`INSERT INTO valen_reward(hunt_id, actor, awarded_at)
  SELECT id, ?, ? FROM valen_hunt WHERE id = ? AND hp = 0
   AND coalesce(json_extract(participants, ? || '.hits'),0) > 0
  ON CONFLICT(hunt_id,actor) DO NOTHING`).bind(actor,now,HUNT,path).run()
 const result=await snapshot(env.DB,actor)
 return result?response(result):response({error:'Caçada indisponível.'},503)
}
