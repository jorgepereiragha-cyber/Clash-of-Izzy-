import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { ensureKingdom } from "../worker.js";

const migrationsDir=new URL("../migrations/",import.meta.url);
const migrationFiles=readdirSync(migrationsDir).filter(file=>/^\d{4}_.+\.sql$/.test(file)&&Number(file.slice(0,4))<=53).sort();
function fixture(t){
 const db=new DatabaseSync(":memory:");
 t.after(()=>db.close());
 for(const name of migrationFiles)db.exec(readFileSync(new URL(name,migrationsDir),"utf8"));
 function statement(sql,args=[]){
  return {
   bind(...values){return statement(sql,values);},
   async first(){return db.prepare(sql).get(...args)||null;},
   async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}};},
   execute(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}};}
  };
 }
 const DB={
  prepare:statement,
  async batch(statements){
   db.exec("BEGIN");
   try{const results=statements.map(query=>query.execute());db.exec("COMMIT");return results;}
   catch(error){db.exec("ROLLBACK");throw error;}
  }
 };
 const balance=id=>({...db.prepare("SELECT food,wood FROM kingdoms WHERE id=?").get(id)});
 const mail=id=>db.prepare("SELECT source_key,title,body,reward_key,claimed_at,read_at FROM kingdom_mailbox WHERE kingdom_id=?").all(id);
 return {db,DB,balance,mail};
}

for(const environment of ["production","beta"])test("welcome is credited and receipted exactly once in "+environment,async t=>{
 const {db,DB,balance,mail}=fixture(t);
 const env={DB,ENVIRONMENT:environment};
 const same=await Promise.all(Array.from({length:8},()=>ensureKingdom(env,"new-kingdom")));
 assert.equal(new Set(same).size,1);
 const id=same[0];
 assert.deepEqual(balance(id),{food:6000,wood:5500});
 const rows=mail(id);
 assert.equal(rows.length,1);
 assert.equal(rows[0].source_key,"welcome:v1");
 assert.equal(rows[0].reward_key,"welcome_v1");
 assert.equal(rows[0].title,"Boas-vindas ao Clash of Izzy");
 assert.match(rows[0].body,/entregues automaticamente/);
 assert.ok(rows[0].claimed_at);
 assert.equal(rows[0].read_at,rows[0].claimed_at);
 assert.equal(db.prepare("SELECT gems FROM players WHERE player_id='new-kingdom'").get().gems,50);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM onboarding_bonus_claims").get().n,0);
 db.prepare("UPDATE kingdoms SET food=17,wood=23 WHERE id=?").run(id);
 assert.equal(await ensureKingdom(env,"new-kingdom"),id);
 assert.deepEqual(balance(id),{food:17,wood:23});
 assert.deepEqual(mail(id),rows);
});

test("old unclaimed envelopes and balances stay untouched on re-entry",async t=>{
 const {db,DB,balance,mail}=fixture(t);
 const env={DB,ENVIRONMENT:"production"};
 const who=db.prepare("INSERT INTO players(player_id,name,gems) VALUES('legacy-welcome','Legado',12)").run().lastInsertRowid;
 const id=Number(db.prepare("INSERT INTO kingdoms(player_id,kingdom_name,food,wood,map_region,map_slot,map_x,map_z) VALUES(?,'Legado',5000,5000,1,0,-50,-50)").run(who).lastInsertRowid);
 db.prepare("INSERT INTO kingdom_mailbox(kingdom_id,source_key,title,body,reward_key) VALUES(?,'welcome:v1','Boas-vindas a Eldoria','Carta antiga','welcome_v1')").run(id);
 const previous=mail(id);
 assert.equal(await ensureKingdom(env,"legacy-welcome"),id);
 assert.deepEqual(balance(id),{food:5000,wood:5000});
 assert.deepEqual(mail(id),previous);
 assert.equal(previous[0].title,"Boas-vindas a Eldoria");
 assert.equal(previous[0].claimed_at,null);
 assert.equal(previous[0].read_at,null);
});

test("mail insert failure rolls back the signup and its credited resources before replay",async t=>{
 const {db,DB,balance,mail}=fixture(t);
 const env={DB,ENVIRONMENT:"production"};
 db.exec("CREATE TRIGGER fail_welcome BEFORE INSERT ON kingdom_mailbox WHEN NEW.source_key='welcome:v1' BEGIN SELECT RAISE(ABORT,'injected welcome failure'); END;");
 await assert.rejects(ensureKingdom(env,"retry-welcome"),/injected welcome failure/);
 for(const name of ["players","kingdoms","kingdom_mailbox","kingdom_buildings","kingdom_events"]){
  assert.equal(db.prepare("SELECT COUNT(*) n FROM "+name).get().n,0,name);
 }
 db.exec("DROP TRIGGER fail_welcome;");
 const id=await ensureKingdom(env,"retry-welcome");
 assert.deepEqual(balance(id),{food:6000,wood:5500});
 assert.equal(mail(id).length,1);
 assert.ok(mail(id)[0].claimed_at);
});
