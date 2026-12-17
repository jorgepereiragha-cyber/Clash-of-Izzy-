import {DatabaseSync} from 'node:sqlite'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {raid} from '../server/raid.mjs'
const db=new DatabaseSync(':memory:')
db.exec(fs.readFileSync('drizzle/0001_rift.sql','utf8'))
const env={DB:{
 prepare(sql){return {bind(...args){return ()=>{
  const stmt=db.prepare(sql),values=Object.fromEntries(args.map((v,i)=>['?'+(i+1),v]))
  return sql.startsWith('SELECT')?{results:stmt.all(values)}:{meta:stmt.run(values)}
 }}}},
 batch(list){db.exec('BEGIN');try{const rows=list.map(q=>q());db.exec('COMMIT');return rows}catch(e){db.exec('ROLLBACK');throw e}}
}}
const origin='https://example.test'
const time=3000000
async function call(id,turn=0,action,extra={},headers={}){
 const method=action?'POST':'GET'
 const request=new Request(origin+'/api/raid',{method,headers:{
  'oai-authenticated-user-id':id,'oai-authenticated-user-email':'sample@example.test',Origin:origin,
  'Content-Type':'application/json','X-Arven':'raid',...headers},
  body:action?JSON.stringify({cycle:10,turn,hero:1,action,...extra}):undefined})
 const resp=await raid(request,env,time+turn*3000)
 const data=await resp.json()
 assert(!JSON.stringify(data).includes('sample@example'))
 assert(!data.leaders?.some(r=>'player' in r))
 return {status:resp.status,...data}
}
assert.equal((await call('')).status,401)
assert.equal((await call('',0,'strike')).status,401)
assert.equal((await call('p1',0,'strike',{},{Origin:'https://invalid.test'})).status,403)
assert.equal((await call('p1',0,'special',{hero:82})).status,400)
assert.equal((await call('p1',0,'strike',{turn:1})).status,409)
assert.equal((await call('p1',0,'parry')).status,409)
assert.equal((await call('p1',0,'strike',{damage:2000})).hit,36)
assert.equal((await call('p1',0,'strike')).hit,0)
assert.equal((await call('p2',0,'special')).hit,96)
const x=await call('p1')
assert.equal(x.hp,1868);assert.equal(x.players,2);assert.equal(x.scored,36)
assert.equal(x.leaders[1].you,true)
assert.equal((await call('p2',1,'special')).hit,0)
assert.equal((await call('p2',1,'strike')).hit,36)
assert.equal((await call('p1',3,'parry')).hit,132)
assert.equal((await call('p2',4,'special')).hit,96)
const duplicate=await Promise.all(Array.from({length:8},()=>call('p1',5,'strike')))
assert.equal(duplicate.reduce((sum,r)=>sum+r.hit,0),36)
for(let t=6;t<66;t++)await call('p1',t,t%4===3?'parry':'strike')
const done=await call('p2',67,'strike')
assert.equal(done.hp,0);assert.equal(done.hit,0)
assert.equal(done.leaders.reduce((s,r)=>s+r.score,0),2000)
assert.equal((await call('p1',100)).hp,2000)
assert.equal((await call('p1',100,'strike')).status,409)
console.log('Fenda • autenticação, origem, turno, golpe repetido, recarga, 2 participantes, vitória e renovação')
