import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {valen} from '../server/valen.mjs'
const folder=mkdtempSync(join(tmpdir(),'arven-valen-')),file=join(folder,'pilot.sqlite')
let sqlite=new DatabaseSync(file)
const DB={prepare(sql){return {bind(...args){return{
 first:async()=>sqlite.prepare(sql).get(...args),run:async()=>sqlite.prepare(sql).run(...args)
 }}}}}
sqlite.exec(readFileSync(new URL('../drizzle/0000_valen_pilot.sql',import.meta.url),'utf8'))
const origin='https://example.test', root='/api/coop/valen'
let now=10000
const call=(id,sub='',seq,from=origin)=>{
 const headers={}
 if(id)headers['oai-authenticated-user-id']=id
 if(sub)Object.assign(headers,{origin:from,'content-type':'application/json','x-arven-strike':String(seq??'')})
 return valen(new Request(origin+root+(sub?'/'+sub:''),{headers,method:sub?'POST':'GET'}),{DB},now)
}
const data=async(...args)=>(await call(...args)).json()
try{
 assert.equal((await call(null)).status,401)
 assert.equal((await call('p1','strike',1,'https://other.test')).status,403)
 assert.equal((await data('p1','reward')).rewarded,false)
 assert.equal((await data('p1','strike',2)).accepted,false)
 const dup=await Promise.all([data('p1','strike',1),data('p1','strike',1)])
 assert.equal(dup.filter(x=>x.accepted).length,1)
 assert.equal((await data('p1','strike',2)).accepted,false)
 assert.equal((await data('p2')).hp,105)
 assert.equal((await data('p2','strike',1)).accepted,true)
 for(let seq=2;seq<=4;seq++){
  now+=1000
  const pair=await Promise.all([data('p1','strike',seq),data('p2','strike',seq)])
  assert(pair.every(x=>x.accepted))
 }
 assert.equal((await data('p1')).hp,0)
 assert.equal((await data('p2')).contributors,2)
 assert.equal((await data('p3','reward')).rewarded,false)
 await Promise.all([data('p1','reward'),data('p1','reward'),data('p2','reward')])
 assert.equal(sqlite.prepare('SELECT count(*) AS n FROM valen_reward').get().n,2)
 sqlite.close();sqlite=new DatabaseSync(file)
 assert.equal((await data('p1')).rewarded,true)
 assert.equal((await data('p2')).rewarded,true)
 assert.equal((await data('p3')).rewarded,false)
 console.log('Duas contas, vida compartilhada, ordem de ataques, recarga, isolamento, recompensa única e reconexão: aprovados em SQLite local.')
}finally{sqlite.close();rmSync(folder,{recursive:true,force:true})}
