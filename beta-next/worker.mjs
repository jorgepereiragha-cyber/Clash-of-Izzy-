import {DurableObject} from "cloudflare:workers";
import {HEROES,DRAGONS,TROOPS,NODES,BUILDINGS,RESEARCH,MONSTERS,UNIT_STATS,packViews,dragonInfo,heroInfo,vipInfo,bonuses,capacity,coords,initial,accrue,apply} from "./core.mjs";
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
  const response=await env.WORLD.getByName("eldoria-next-world-v1").fetch(req);
  if(url.pathname==="/api/health"){const headers=new Headers(response.headers);headers.set("X-Eldoria-Worker-SHA",env.RELEASE_SHA||"local");headers.set("Cache-Control","no-store, max-age=0");return new Response(response.body,{status:response.status,headers});}
  return response;
 }
 if(url.pathname==="/download-android"){const asset="https://github.com/jorgepereiragha-cyber/Clash-of-Izzy-/releases/download/eldoria-next-beta/eldoria-beta.apk";try{const r=await fetch(asset,{method:"HEAD",redirect:"manual",signal:AbortSignal.timeout(5000)});if([200,301,302,303,307,308].includes(r.status))return Response.redirect(asset,302);}catch{}return new Response("APK beta ainda não disponibilizado.",{status:503,headers:{"Cache-Control":"no-store","Content-Type":"text/plain; charset=utf-8"}});}
 const response=await env.ASSETS.fetch(req);
 const headers=new Headers(response.headers);headers.set("X-Content-Type-Options","nosniff");headers.set("Referrer-Policy","no-referrer");headers.set("Content-Security-Policy","default-src 'self'; img-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
 if(response.headers.get("Content-Type")?.includes("text/html")||!/^\/(app|style)\.[a-f0-9]{20}\.(js|css)$/.test(url.pathname)||response.status!==200)headers.set("Cache-Control","no-store, max-age=0, no-transform");
 else headers.set("Cache-Control","public, max-age=31536000, immutable, no-transform");
 return new Response(response.body,{status:response.status,headers});
}};
export class BetaWorld extends DurableObject{
 constructor(ctx,env){super(ctx,env);this.ctx=ctx;this.env=env;this.sql=ctx.storage.sql;
 this.sql.exec("CREATE TABLE IF NOT EXISTS accounts(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL,recovery TEXT NOT NULL UNIQUE,state TEXT NOT NULL)");
 this.sql.exec("CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,account INTEGER NOT NULL,expires INTEGER NOT NULL)");
 this.sql.exec("CREATE INDEX IF NOT EXISTS session_account ON sessions(account)");
 this.sql.exec("CREATE TABLE IF NOT EXISTS registration_quota(day INTEGER NOT NULL,client TEXT NOT NULL,n INTEGER NOT NULL,PRIMARY KEY(day,client))");
 }
 one(q,...args){return this.sql.exec(q,...args).toArray()[0];}
 async fetch(req){
 const path=new URL(req.url).pathname,method=req.method,now=Date.now();
 if(method==="GET"&&path==="/api/health")return json({ok:true,service:"eldoria-beta-next",storage:"sqlite",database:this.one("SELECT 1 AS ok")?.ok===1,releaseSha:this.env.RELEASE_SHA||null,registrationConfigured:this.env.OPEN_BETA==="true"||(typeof this.env.BETA_INVITE==="string"&&this.env.BETA_INVITE.length>=16),inviteRequired:this.env.OPEN_BETA!=="true"});
 try{
 if(method==="POST"&&(path==="/api/register"||path==="/api/login")){
  const a=await body(req);const session=token(),sessionHash=await hash(session);
  let recovery=null,recoveryHash=null,name=null,client=null;
  if(path==="/api/register"){
   if(this.env.OPEN_BETA==="true"){client=await hash("eldoria-registration:"+Math.floor(now/86400000)+":"+(req.headers.get("CF-Connecting-IP")||"local"));}
   else {if(typeof this.env.BETA_INVITE!=="string"||this.env.BETA_INVITE.length<16)return json({error:"Convites ainda não configurados"},503);
   if(typeof a.invite!=="string"||await hash(a.invite)!==await hash(this.env.BETA_INVITE))return json({error:"Convite inválido"},403);}
   name=typeof a.name==="string"?a.name.trim():"";if(name.length<3||name.length>32||/[\u0000-\u001f\u007f]/.test(name))return json({error:"Nome deve ter 3 a 32 caracteres"},400);
   recovery=token();recoveryHash=await hash(recovery);
  }else{if(!valid(a.code))return json({error:"Código inválido"},401);recoveryHash=await hash(a.code);}
  const id=this.ctx.storage.transactionSync(()=>{
   this.sql.exec("DELETE FROM sessions WHERE expires<=?",now);
   let row=this.one("SELECT id FROM accounts WHERE recovery=?",recoveryHash);
   if(name!==null){if(this.one("SELECT COUNT(*) AS n FROM accounts").n>=300)return null;
    if(client){const day=Math.floor(now/86400000);this.sql.exec("DELETE FROM registration_quota WHERE day<?",day);const q=this.one("SELECT n FROM registration_quota WHERE day=? AND client=?",day,client);if((q?.n||0)>=5)return -1;this.sql.exec("INSERT INTO registration_quota(day,client,n) VALUES(?,?,1) ON CONFLICT(day,client) DO UPDATE SET n=n+1",day,client);}
    row=this.one("INSERT INTO accounts(name,recovery,state) VALUES(?,?,?) RETURNING id",name,recoveryHash,JSON.stringify(initial(now)));}
   if(!row)return null;
   this.sql.exec("DELETE FROM sessions WHERE account=?",row.id);
   this.sql.exec("INSERT INTO sessions(hash,account,expires) VALUES(?,?,?)",sessionHash,row.id,now+604800000);return row.id;
  });
  if(id===-1)return json({error:"Limite diário de cadastros; tente amanhã"},429);
  if(!id)return json({error:name!==null?"Beta lotado":"Código inválido"},name!==null?409:401);
  return json({ok:true,...(recovery?{recovery}:{}),id},200,{"Set-Cookie":sessionCookie(session)});
 }
 const raw=getCookie(req);if(!valid(raw))return json({error:"Entre no jogo"},401);const sessionHash=await hash(raw);
 const row=this.one("SELECT a.id,a.name,a.state FROM sessions s JOIN accounts a ON a.id=s.account WHERE s.hash=? AND s.expires>?",sessionHash,now);
 if(!row)return json({error:"Sessão expirada"},401);
 if(method==="POST"&&path==="/api/logout"){this.sql.exec("DELETE FROM sessions WHERE hash=?",sessionHash);return json({ok:true},200,{"Set-Cookie":clearCookie});}
 if(method==="POST"&&path==="/api/delete-account"){const a=await body(req);if(a.confirm!=="EXCLUIR MEU REINO")return json({error:"Confirmação necessária"},400);
 const deleted=this.ctx.storage.transactionSync(()=>{const current=this.one("SELECT account FROM sessions WHERE hash=? AND expires>?",sessionHash,Date.now());if(!current)return false;this.sql.exec("DELETE FROM sessions WHERE account=?",current.account);this.sql.exec("DELETE FROM accounts WHERE id=?",current.account);return true;});return deleted?json({ok:true},200,{"Set-Cookie":clearCookie}):json({error:"Sessão expirada"},401);}
 if(method==="GET"&&path==="/api/state"){
 const players=this.sql.exec("SELECT id,name FROM accounts ORDER BY id LIMIT 300").toArray().map(p=>({...p,...coords(p.id)}));
 const state=accrue(JSON.parse(row.state),now);return json({id:row.id,name:row.name,state,players,nodes:NODES,monsters:MONSTERS,heroes:HEROES,dragons:DRAGONS,troops:TROOPS,unitStats:UNIT_STATS,buildings:BUILDINGS,research:RESEARCH,bonuses:bonuses(state),dragonDetails:DRAGONS.map(d=>dragonInfo(state,d.key)),heroDetails:HEROES.map(h=>heroInfo(state,h.key)),packs:packViews(state,now),vip:vipInfo(state),warehouseCapacity:capacity(state),payments:{pixEnabled:false,commercialEnabled:false}});
 }
 if(method==="POST"&&path==="/api/action"){
 const a=await body(req);
 const result=this.ctx.storage.transactionSync(()=>{
  const current=this.one("SELECT a.id,a.state FROM sessions s JOIN accounts a ON a.id=s.account WHERE s.hash=? AND s.expires>?",sessionHash,Date.now());
  if(!current)return null;const next=apply(JSON.parse(current.state),a,Date.now(),coords(current.id));this.sql.exec("UPDATE accounts SET state=? WHERE id=?",JSON.stringify(next),current.id);return next;
 });return result?json({ok:true,state:result}):json({error:"Sessão expirada"},401);
 }
 return json({error:"Rota inexistente"},404);
 }catch(e){if(path==="/api/action")return json({error:"Ação rejeitada. Confira recursos, limites e versão do reino."},409);return json({error:"Solicitação inválida ou indisponível"},400);}
 }
}
