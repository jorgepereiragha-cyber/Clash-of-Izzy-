const PERIOD=300000,TURN=3000,MAX=2000
const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
const insert=`INSERT INTO rift_hits(cycle,turn,player,hero,action,damage)
 SELECT ?1,?2,?3,?4,?5,MIN(?6,?7-spent)
 FROM (SELECT COALESCE(SUM(damage),0) AS spent FROM rift_hits WHERE cycle=?1)
 WHERE spent<?7
 AND (?5!='special' OR NOT EXISTS(
   SELECT 1 FROM rift_hits WHERE cycle=?1 AND player=?3 AND action='special' AND turn>?2-4))
 AND NOT EXISTS(SELECT 1 FROM rift_hits WHERE cycle=?1 AND player=?3 AND turn>=?2)
 ON CONFLICT(cycle,player,turn) DO NOTHING`
const board=`SELECT player, SUM(damage) AS score, MAX(turn) AS recent,
 MAX(CASE WHEN action='special' THEN turn ELSE -9 END) AS special,
 (SELECT hero FROM rift_hits h WHERE h.cycle=?1 AND h.player=s.player ORDER BY turn DESC LIMIT 1) AS hero,
 SUM(CASE WHEN turn=?2 THEN damage ELSE 0 END) AS hit
 FROM rift_hits s WHERE cycle=?1 GROUP BY player ORDER BY score DESC, recent ASC, player ASC`
async function participant(id,cycle){
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('arven-rift/'+cycle+'/'+id))
 return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
}
export async function raid(request,env,now=Date.now()){
 const id=request.headers.get('oai-authenticated-user-id')
 if(!id||!request.headers.get('oai-authenticated-user-email'))return json({error:'login'},401)
 const method=request.method
 if(!['GET','POST'].includes(method))return json({error:'method'},405)
 const cycle=Math.floor(now/PERIOD),turn=Math.floor((now%PERIOD)/TURN)
 const player=await participant(id,cycle)
 const strike=turn%4===3
 const queries=[]
 const q=(sql,...args)=>env.DB.prepare(sql).bind(...args)
 if(method==='POST'){
  const site=request.headers.get('Sec-Fetch-Site'),origin=request.headers.get('Origin')
  if((site&&site!=='same-origin')||!origin||origin!==new URL(request.url).origin||
    request.headers.get('X-Arven')!=='raid'||request.headers.get('Content-Type')?.split(';')[0]!=='application/json')return json({error:'origin'},403)
  if(Number(request.headers.get('Content-Length'))>512)return json({error:'length'},413)
  let input
  try{
   const reader=request.body.getReader(),decoder=new TextDecoder()
   let body='',size=0
   for(;;){
    const {value,done}=await reader.read()
    if(done)break
    size+=value.byteLength
    if(size>512){await reader.cancel();return json({error:'length'},413)}
    body+=decoder.decode(value,{stream:true})
   }
   input=JSON.parse(body+decoder.decode())
  }catch{return json({error:'data'},400)}
  if(!input||!Number.isInteger(input.hero)||input.hero<0||input.hero>81||!['strike','special','parry'].includes(input.action))
   return json({error:'action'},400)
  const {hero,action}=input
  if(input.cycle!==cycle||input.turn!==turn)return json({error:'expired'},409)
  if(action==='parry'&&!strike)return json({error:'timing'},409)
  const power=action==='parry'?132:action==='special'?96:36
  queries.push(q('DELETE FROM rift_hits WHERE cycle<?1',cycle-1),q(insert,cycle,turn,player,hero,action,power,MAX))
 }
 queries.push(q(board,cycle,turn))
 const batch=await env.DB.batch(queries)
 const rows=batch.at(-1).results
 const me=rows.find(row=>row.player===player)
 const remaining=MAX-rows.reduce((a,row)=>a+row.score,0)
 return json({cycle,turn,now,ends:(cycle+1)*PERIOD,next:cycle*PERIOD+(turn+1)*TURN,zone:[0,4,5][cycle%3],
  max:MAX,hp:remaining,parry:strike,scored:me?.score||0,played:me?.recent===turn,
  specialIn:Math.max(0,(me?.special??-9)+4-turn),
  hit:method==='POST'&&batch[1].meta.changes===1?me?.hit||0:0,
  players:rows.length,leaders:rows.slice(0,5).map(row=>({hero:row.hero,score:row.score,you:row.player===player}))})
}
