import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import worker, {EldoriaRoom} from "../worker.js";
import { createHmac } from "node:crypto";
import { createPasswordRecord } from "../player-accounts.js";

const original = "test-only-pass-before";
const replacement = "test-only-pass-after";

async function fixture(t) {
  const sql = new DatabaseSync(":memory:");
  t.after(() => sql.close());
  sql.exec(`
    CREATE TABLE api_rate_limits(rate_key TEXT PRIMARY KEY,window_started_at INTEGER,request_count INTEGER,expires_at INTEGER);
    CREATE TABLE players(id INTEGER PRIMARY KEY,player_id TEXT UNIQUE,name TEXT);
    CREATE TABLE kingdoms(id INTEGER PRIMARY KEY,player_id INTEGER UNIQUE,castle_level INTEGER,power INTEGER);
    CREATE TABLE player_nicknames(player_id INTEGER PRIMARY KEY,nickname TEXT);
    CREATE TABLE google_account_links(player_id INTEGER PRIMARY KEY,session_version INTEGER,linked_at TEXT);
  `);
  const migration = readFileSync(new URL("../migrations/0024_player_accounts_mercadopago_orders.sql",import.meta.url),"utf8");
  sql.exec(migration.split("ALTER TABLE purchase_requests")[0]);
  sql.exec(readFileSync(new URL("../migrations/0017_verified_transactional_email.sql",import.meta.url),"utf8").split("CREATE TABLE IF NOT EXISTS email_queue")[0]);
  for(let i=1;i<=23;i++) {
    sql.prepare("INSERT INTO players VALUES(?,?,?)").run(i,"qa-id-"+i,"Private "+i);
    sql.prepare("INSERT INTO kingdoms VALUES(?,?,?,?)").run(i,i,2,i===23?8000:500);
    if(i<23)sql.prepare("INSERT INTO player_nicknames VALUES(?,?)").run(i,"Jogador"+i);
  }
  const record=await createPasswordRecord(original,100000);
  sql.prepare("INSERT INTO player_accounts(player_id,username,username_key,password_salt,password_hash,password_iterations) VALUES(1,'PlayerQA','playerqa',?,?,?)")
    .run(record.salt,record.hash,record.iterations);
  const env={SESSION_SECRET:"local-fixture-secret-only",DB:{prepare(query){
    const statement=sql.prepare(query);
    return {bind(...args){return {
      first:async()=>statement.get(...args)??null,
      run:async()=>({meta:statement.run(...args)}),
      all:async()=>({results:statement.all(...args)}),
    }}};
  }}};
  async function api(path,token,body) {
    const headers={"Content-Type":"application/json"};
    if(token)headers.Authorization="Bearer "+token;
    const response=await worker.fetch(new Request("https://qa.test/api/"+path,{
      method:body?"POST":"GET",headers,body:JSON.stringify(body)
    }),env);
    assert.equal(response.headers.get("Cache-Control"),"no-store");
    return {status:response.status,data:await response.json()};
  }
  const roomDb=new DatabaseSync(":memory:");
  t.after(()=>roomDb.close());
  const room=new EldoriaRoom({storage:{
    sql:{exec(query,...args){
      const rows=roomDb.prepare(query).all(...args);
      return {toArray:()=>rows};
    }},
    transactionSync(fn){
      roomDb.exec("BEGIN");
      try{const result=fn();roomDb.exec("COMMIT");return result;}
      catch(error){roomDb.exec("ROLLBACK");throw error;}
    },
  }},env);
  env.ELDORIA_ROOM={idFromName:key=>key,get:key=>{assert.equal(key,"izzy-world-chat-v1");return room;}};
  const sign=claims=>{
    const payload=Buffer.from(JSON.stringify({...claims,exp:Math.floor(Date.now()/1000)+300})).toString("base64url");
    return payload+"."+createHmac("sha256",env.SESSION_SECRET).update(payload).digest("base64url");
  };
  const login=password=>api("account/login",null,{identifier:"PlayerQA",password});
  const auth=await login(original);
  assert.equal(auth.status,200);
  return {sql,api,login,token:auth.data.token,room,roomDb,sign,env};
}

test("power ranking is private, paginated, stable on ties and omits account data",async t=>{
  const {api,token}=await fixture(t);
  const path="game/players/ranking";
  assert.equal((await api(path)).status,401);
  for(const value of ["0","-1","1.5","100000","1e2"])assert.equal((await api(path+"?page="+value,token)).status,400);
  const {data}=await api(path,token);
  assert.equal(data.entries.length,20);
  assert.deepEqual(data.entries[0],{rank:1,nickname:"Comandante",castleLevel:2,power:8000,isSelf:false});
  assert.deepEqual(data.entries[1],{rank:2,nickname:"Jogador1",castleLevel:2,power:500,isSelf:true});
  assert.equal(data.hasNext,true);
  assert.doesNotMatch(JSON.stringify(data),/qa-id|Private|PlayerQA/);
  const next=await api(path+"?page=2",token);
  assert.equal(next.data.hasNext,false);
  assert.deepEqual(next.data.entries.map(e=>[e.rank,e.nickname]),[[21,"Jogador20"],[22,"Jogador21"],[23,"Jogador22"]]);
});

test("changing passwords requires current credentials and revokes previous sessions without changing the kingdom",async t=>{
  const {sql,api,login,token}=await fixture(t);
  const path="account/change-password",body={currentPassword:original,newPassword:replacement};
  assert.equal((await api(path,null,body)).status,401);
  assert.equal((await api(path,token,{...body,newPassword:original})).status,400);
  assert.equal((await api(path,token,{...body,newPassword:"short"})).status,400);
  assert.equal((await api(path,token,{...body,currentPassword:"wrong-current-password"})).status,403);
  const before=sql.prepare("SELECT * FROM kingdoms").all();
  assert.deepEqual(await api(path,token,body),{status:200,data:{success:true}});
  assert.equal((await api("account/status",token)).status,401);
  assert.equal((await api(path,token,body)).status,401);
  assert.equal((await login(original)).status,401);
  const fresh=await login(replacement);
  assert.equal(fresh.status,200);
  assert.equal((await api("account/status",fresh.data.token)).data.account.username,"PlayerQA");
  assert.equal(sql.prepare("SELECT session_version FROM player_accounts").get().session_version,2);
  assert.deepEqual(sql.prepare("SELECT * FROM kingdoms").all(),before);
});

test("simultaneous password changes cannot both commit and wrong attempts are throttled",async t=>{
  const {api,token,login}=await fixture(t);
  const path="account/change-password",body={currentPassword:original,newPassword:replacement};
  const requests=await Promise.all([api(path,token,body),api(path,token,body)]);
  assert.deepEqual(requests.map(r=>r.status).sort(),[200,409]);
  const next=(await login(replacement)).data.token;
  for(let i=0;i<4;i++){
    const reply=await api(path,next,{...body,newPassword:"different-password"});
    assert.equal(reply.status,i===3?429:403);
  }
});

test("world chat authenticates authors, deduplicates retries, hides reports and confines moderation to admin",async t=>{
  const {api,token,sign,env}=await fixture(t);
  const other=sign({scope:"game",sub:"qa-id-2"});
  const admin=sign({scope:"admin",sub:"admin"});
  const route="game/world-chat",master="admin/world-chat";
  const send={action:"post",message:"Cheguei! https://example.org/",requestId:crypto.randomUUID(),admin:true,nickname:"admin",playerId:"qa-id-2"};
  assert.equal((await api(route,null)).status,401);
  assert.equal((await api(route,token,{...send,message:" "})).status,400);
  assert.equal((await api(route,token,{...send,message:"a".repeat(181)})).status,400);
  assert.equal((await api(route,sign({scope:"game",sub:"qa-id-23"}),send)).status,403);
  const posted=await api(route,token,send);
  assert.equal(posted.status,200);
  const id=posted.data.id;
  assert.deepEqual(await api(route,token,send),posted);
  assert.equal((await api(route,token,{...send,message:"Diferente"})).status,409);
  const {messages}=(await api(route,other)).data;
  assert.equal(messages.length,1);
  assert.equal(messages[0].message,"Cheguei! [link removido]");
  assert.equal(messages[0].nickname,"Jogador1");
  assert.equal(messages[0].mine,false);
  assert.doesNotMatch(JSON.stringify(messages),/qa-id|nonce|author/);
  assert.equal((await api(route,other,{action:"remove",id,admin:true})).status,403);
  assert.equal((await api(route,token,{action:"report",id})).status,403);
  for(let i=0;i<2;i++)assert.equal((await api(route,other,{action:"report",id})).status,200);
  assert.deepEqual((await api(route,other)).data.messages,[]);
  assert.equal((await api(route,token)).data.messages[0].mine,true);
  assert.equal((await api(master,other,{action:"reports"})).status,401);
  const reports=await api(master,admin,{action:"reports"});
  assert.equal(reports.data.reports[0].total,1);
  assert.equal((await api(master,admin,{action:"remove",id})).status,200);
  assert.deepEqual((await api(route,token)).data.messages,[]);
  assert.deepEqual((await api(master,admin,{action:"reports"})).data.reports,[]);
  assert.equal((await api(route,token,send)).status,409);
  env.ENVIRONMENT="production";
  env.PRODUCTION_MAINTENANCE_MODE="true";
  assert.equal((await api(route,token,send)).status,503);
});

test("chat keeps 100 submissions and pages by message id as new posts arrive",async t=>{
  const {api,token,room,roomDb}=await fixture(t);
  const route="game/world-chat";
  const submit=async i=>room.fetch(new Request("https://eldoria.internal/world-chat",{
    method:"POST",body:JSON.stringify({action:"post",requestId:crypto.randomUUID(),nickname:"QA",playerId:"qa-id-2",text:"Envio "+i})
  }));
  await submit(1);
  await api(route,token,{action:"report",id:1});
  for(let i=2;i<=101;i++)await submit(i);
  const first=(await api(route,token)).data;
  assert.equal(first.messages.length,20);
  assert.equal(first.before,82);
  await submit(102);
  const next=await api(route+"?before="+first.before,token);
  assert.equal(next.data.messages[0].id,81);
  assert.equal(roomDb.prepare("SELECT COUNT(*) AS n FROM messages").get().n,100);
  assert.equal(roomDb.prepare("SELECT COUNT(*) AS n FROM reports").get().n,0);
  assert.equal((await api(route+"?before=-5",token)).status,400);
});

test("recovery uses only the matching verified contact, consumes the grant once and rejects session tokens",async t=>{
  const {api,token,login,sql,env}=await fixture(t);
  const outbox=[];
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    assert.equal(url,"https://api.resend.com/emails");
    outbox.push(JSON.parse(options.body));
    return Response.json({id:"mock-only"});
  });
  const email="account@example.test",base="account/recovery/";
  sql.prepare("UPDATE player_accounts SET email=?,email_key=? WHERE player_id=1").run(email,email);
  assert.equal((await api(base+"config")).data.enabled,false);
  assert.equal((await api(base+"request",null,{email})).status,503);
  Object.assign(env,{ENVIRONMENT:"development",FRONTEND_URL:"https://qa.test/",RESEND_API_KEY:"mock",EMAIL_FROM:"no-reply@example.test"});
  assert.equal((await api(base+"config")).data.enabled,true);
  const unknown=await api(base+"request",null,{email:"unregistered@example.test"});
  assert.deepEqual(unknown,await api(base+"request",null,{email}));
  assert.equal(outbox.length,0);
  assert.equal((await api(base+"verify",null,{})).status,401);
  assert.equal((await api(base+"verify",token,{})).status,202);
  const verification=outbox[0].text.match(/https:\/\/qa\.test\/api\/email\/verify\?token=[A-Za-z0-9_-]+/)[0];
  assert.equal((await worker.fetch(new Request(verification),env)).status,200);
  assert.deepEqual(unknown,await api(base+"request",null,{email}));
  assert.equal(outbox.length,2);
  const resetToken=outbox[1].text.split("#redefinir=")[1];
  assert.ok(resetToken);
  const finish=grant=>api(base+"complete",null,{newPassword:replacement,resetToken:grant});
  assert.equal((await finish(token)).status,400);
  assert.equal((await finish("invalid"+resetToken)).status,400);
  assert.equal((await api("account/status",resetToken)).status,401);
  sql.exec("UPDATE player_email_contacts SET email='changed@example.test'");
  assert.equal((await finish(resetToken)).status,400);
  sql.prepare("UPDATE player_email_contacts SET email=?").run(email);
  assert.deepEqual((await Promise.all([finish(resetToken),finish(resetToken)])).map(r=>r.status).sort(),[200,400]);
  assert.equal((await finish(resetToken)).status,400);
  assert.equal((await api("account/status",token)).status,401);
  assert.equal((await login(original)).status,401);
  assert.equal((await login(replacement)).status,200);
});
