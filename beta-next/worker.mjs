import {DurableObject} from "cloudflare:workers";
import {HEROES,DRAGONS,TROOPS,NODES,BUILDINGS,coords,initial,accrue,apply} from "./core.mjs";
const cookieName="__Host-eldoria_next";
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,"0")).join("");
const valid=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const json=(body,status=200,headers={})=>Response.json(body,{status,headers:{"Cache-Control":"no-store",...headers}});
const sessionCookie=t=>cookieName+"="+t+"; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800";
const clearCookie=cookieName+"=; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=0";
function getCookie(req){return (req.headers.get("Cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith(cookieName+"="))?.slice(cookieName.length+1)||"";}
async function body(req){
 if(!req.headers.get("Content-Type")?.startsWith("application/json"))throw Error("JSON obrigatório");
 const reader=req.body?.getReader();if(!reader)throw Error("Corpo obrigatório");const decoder=new TextDecoder();let text="",length=0;
 while(true){const {value,done}=await reader.read();if(done)break;length+=value.byteLength;if(length>4096){await reader.cancel();throw Error("Corpo muito grande");}text+=decoder.decode(value,{stream:true});}
 text+=decoder.decode();const value=JSON.parse(text);if(!value||typeof value!=="object"||Array.isArray(value))throw Error("JSON inválido");return value;
}
export default {async fetch(req,env){
 const url=new URL(req.url);
 if(url.pathname.startsWith("/api/")){
  if(req.method==="POST"&&req.headers.get("Origin")!==url.origin)return json({error:"Origem inválida"},403);
  return env.WORLD.getByName("eldoria-next-world-v1").fetch(req);
 }
 const response=await env.ASSETS.fetch(req);
 const headers=new Headers(response.headers);headers.set("X-Content-Type-Options","nosniff");headers.set("Referrer-Policy","no-referrer");headers.set("Content-Security-Policy","default-src 'self'; img-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
 if(response.headers.get("Content-Type")?.includes("text/html"))headers.set("Cache-Control","no-store");
 return new Response(response.body,{status:response.status,headers});
}};
export class BetaWorld extends DurableObject{
 constructor(ctx,env){super(ctx,env);this.ctx=ctx;this.env=env;this.sql=ctx.storage.sql;
 this.sql.exec("CREATE TABLE IF NOT EXISTS accounts(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL,recovery TEXT NOT NULL UNIQUE,state TEXT NOT NULL)");
 this.sql.exec("CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,account INTEGER NOT NULL,expires INTEGER NOT NULL)");
 this.sql.exec("CREATE INDEX IF NOT EXISTS session_account ON sessions(account)");
 }
 one(q,...args){return this.sql.exec(q,...args).toArray()[0];}
 async fetch(req){
 const path=new URL(req.url).pathname,method=req.method,now=Date.now();
 if(method==="GET"&&path==="/api/health")return json({ok:true,service:"eldoria-beta-next",storage:"sqlite",database:this.one("SELECT 1 AS ok")?.ok===1,releaseSha:this.env.RELEASE_SHA||null,registrationConfigured:typeof this.env.BETA_INVITE==="string"&&this.env.BETA_INVITE.length>=16});
 try{
 if(method==="POST"&&(path==="/api/register"||path==="/api/login")){
  const a=await body(req);const session=token(),sessionHash=await hash(session);
  let recovery=null,recoveryHash=null,name=null;
  if(path==="/api/register"){
   if(typeof this.env.BETA_INVITE!=="string"||this.env.BETA_INVITE.length<16)return json({error:"Convites ainda não configurados"},503);
   if(typeof a.invite!=="string"||await hash(a.invite)!==await hash(this.env.BETA_INVITE))return json({error:"Convite inválido"},403);
   name=typeof a.name==="string"?a.name.trim():"";if(name.length<3||name.length>32||/[\u0000-\u001f\u007f]/.test(name))return json({error:"Nome deve ter 3 a 32 caracteres"},400);
   recovery=token();recoveryHash=await hash(recovery);
  }else{if(!valid(a.code))return json({error:"Código inválido"},401);recoveryHash=await hash(a.code);}
  const id=this.ctx.storage.transactionSync(()=>{
   this.sql.exec("DELETE FROM sessions WHERE expires<=?",now);
   let row=this.one("SELECT id FROM accounts WHERE recovery=?",recoveryHash);
   if(name!==null){if(this.one("SELECT COUNT(*) AS n FROM accounts").n>=300)return null;
    row=this.one("INSERT INTO accounts(name,recovery,state) VALUES(?,?,?) RETURNING id",name,recoveryHash,JSON.stringify(initial(now)));}
   if(!row)return null;
   this.sql.exec("DELETE FROM sessions WHERE account=?",row.id);
   this.sql.exec("INSERT INTO sessions(hash,account,expires) VALUES(?,?,?)",sessionHash,row.id,now+604800000);return row.id;
  });
  if(!id)return json({error:name!==null?"Beta lotado":"Código inválido"},name!==null?409:401);
  return json({ok:true,...(recovery?{recovery}:{}),id},200,{"Set-Cookie":sessionCookie(session)});
 }
 const raw=getCookie(req);if(!valid(raw))return json({error:"Entre no jogo"},401);const sessionHash=await hash(raw);
 const row=this.one("SELECT a.id,a.name,a.state FROM sessions s JOIN accounts a ON a.id=s.account WHERE s.hash=? AND s.expires>?",sessionHash,now);
 if(!row)return json({error:"Sessão expirada"},401);
 if(method==="POST"&&path==="/api/logout"){this.sql.exec("DELETE FROM sessions WHERE hash=?",sessionHash);return json({ok:true},200,{"Set-Cookie":clearCookie});}
 if(method==="GET"&&path==="/api/state"){
 const players=this.sql.exec("SELECT id,name FROM accounts ORDER BY id LIMIT 300").toArray().map(p=>({...p,...coords(p.id)}));
 return json({id:row.id,name:row.name,state:accrue(JSON.parse(row.state),now),players,nodes:NODES,heroes:HEROES,dragons:DRAGONS,troops:TROOPS,buildings:BUILDINGS});
 }
 if(method==="POST"&&path==="/api/action"){
 const a=await body(req);
 const result=this.ctx.storage.transactionSync(()=>{
  const current=this.one("SELECT a.id,a.state FROM sessions s JOIN accounts a ON a.id=s.account WHERE s.hash=? AND s.expires>?",sessionHash,Date.now());
  if(!current)return null;const next=apply(JSON.parse(current.state),a,Date.now());this.sql.exec("UPDATE accounts SET state=? WHERE id=?",JSON.stringify(next),current.id);return next;
 });return result?json({ok:true,state:result}):json({error:"Sessão expirada"},401);
 }
 return json({error:"Rota inexistente"},404);
 }catch(e){if(path==="/api/action")return json({error:"Ação rejeitada. Confira recursos, limites e versão do reino."},409);return json({error:"Solicitação inválida ou indisponível"},400);}
 }
}
