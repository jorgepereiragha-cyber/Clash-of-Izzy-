import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("../worker.js",import.meta.url),"utf8");
const start=worker.indexOf('}else if(type==="alliance_chat"){');
const end=worker.indexOf('}else if(type==="alliance_war_declare"){',start);
const action=worker.slice(start,end);
const insert=action.match(/prepare\("(INSERT INTO alliance_chat[^"]+)"\)/)?.[1];
const prune=action.match(/prepare\("(DELETE FROM alliance_chat[^"]+)"\)/)?.[1];
const read=worker.match(/prepare\("(SELECT c.id,c.kingdom_id,c.message,c.created_at,k.kingdom_name FROM alliance_chat[^"]+)"\)/)?.[1];
test("alliance chat rejects stale membership in SQL and never prunes on failed send",()=>{
 assert.ok(insert&&prune&&read);
 const db=new DatabaseSync(":memory:");
 try{
  db.exec("CREATE TABLE alliance_members(alliance_id INTEGER,kingdom_id INTEGER); CREATE TABLE kingdoms(id INTEGER PRIMARY KEY,kingdom_name TEXT); CREATE TABLE alliance_chat(id INTEGER PRIMARY KEY,alliance_id INTEGER,kingdom_id INTEGER,message TEXT,created_at TEXT); INSERT INTO kingdoms VALUES(1,'A'),(2,'B'); INSERT INTO alliance_members VALUES(10,1),(10,2);");
  for(let i=0;i<51;i++)db.prepare(insert).run(10,2,"message "+i,10,2);
  assert.equal(db.prepare(read).all(10,1).length,50);
  db.exec("DELETE FROM alliance_members WHERE kingdom_id=1; INSERT INTO alliance_members VALUES(20,1)");
  assert.equal(Number(db.prepare(insert).run(10,1,"stale",10,1).changes),0);
  assert.equal(Number(db.prepare(prune).run(10,10).changes),0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM alliance_chat").get().n,51);
  assert.equal(db.prepare(read).all(10,1).length,0);
  assert.equal(Number(db.prepare(insert).run(10,2,"valid",10,2).changes),1);
  assert.equal(Number(db.prepare(prune).run(10,10).changes),2);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM alliance_chat").get().n,50);
 }finally{db.close();}
});
test("chat action applies independent send rate limit and validates message length",()=>{
 assert.ok(action.includes('rateLimitDecision(env,"alliance-chat-write-player",playerId,12,60)'));
 assert.ok(action.includes('Array.from(message).length>300'));
 assert.ok(action.includes('if(sent[0]?.meta?.changes!==1)'));
});


test("chat moderation rechecks membership and rank atomically at mutation",()=>{
 const report=action.match(/prepare\("(INSERT OR IGNORE INTO alliance_chat_reports[^"]+)"\)/)?.[1];
 const remove=action.match(/prepare\("(DELETE FROM alliance_chat WHERE id=\?[^"]+)"\)/)?.[1];
 const cleanup=action.match(/prepare\("(DELETE FROM alliance_chat_reports[^"]+)"\)/)?.[1];
 assert.ok(report&&remove&&cleanup);
 assert.ok(action.includes("if(deleted[0]?.meta?.changes!==1)"));
 const fixture=()=>{
  const db=new DatabaseSync(":memory:");
  db.exec("CREATE TABLE alliance_members(alliance_id INTEGER,kingdom_id INTEGER,rank TEXT); CREATE TABLE alliance_chat(id INTEGER PRIMARY KEY,alliance_id INTEGER,kingdom_id INTEGER); CREATE TABLE alliance_chat_reports(alliance_id INTEGER,message_id INTEGER,reporter_kingdom_id INTEGER,UNIQUE(message_id,reporter_kingdom_id)); INSERT INTO alliance_chat VALUES(7,10,2);");
  return db;
 };
 for(const [rank,alliance,actor,expected] of [["lider",10,1,1],["membro",10,1,0],["lider",20,1,0],["membro",10,2,1]]){
  const db=fixture();
  try{
   db.prepare("INSERT INTO alliance_members VALUES(?,?,?)").run(alliance,actor,rank);
   db.exec("INSERT INTO alliance_chat_reports VALUES(10,7,3); INSERT INTO alliance_chat_reports VALUES(20,8,3); BEGIN;");
   assert.equal(Number(db.prepare(remove).run(7,10,actor).changes),expected);
   assert.equal(Number(db.prepare(cleanup).run(7,10).changes),expected);
   db.exec("COMMIT;");
   assert.equal(db.prepare("SELECT COUNT(*) AS n FROM alliance_chat_reports WHERE alliance_id=10").get().n,1-expected);
   assert.equal(db.prepare("SELECT COUNT(*) AS n FROM alliance_chat_reports WHERE alliance_id=20").get().n,1);
  }finally{db.close();}
 }
 for(const [alliance,actor,expected] of [[10,1,1],[20,1,0],[10,2,0]]){
  const db=fixture();
  try{
   db.prepare("INSERT INTO alliance_members VALUES(?,?,?)").run(alliance,actor,"membro");
   const args=[10,actor,7,10,actor,actor];
   assert.equal(Number(db.prepare(report).run(...args).changes),expected);
   assert.equal(Number(db.prepare(report).run(...args).changes),0);
  }finally{db.close();}
 }
});


test("chat moderation uses independent rate limits before mutations",()=>{
 const reportAction=action.slice(action.indexOf('}else if(type==="alliance_chat_report"){'),action.indexOf('}else if(type==="alliance_chat_delete"){'));
 const deleteAction=action.slice(action.indexOf('}else if(type==="alliance_chat_delete"){'));
 for(const [section,scope,mutation] of [[reportAction,"report","INSERT OR IGNORE INTO alliance_chat_reports"],[deleteAction,"delete","DELETE FROM alliance_chat WHERE"]]){
  const guard=section.indexOf('rateLimitDecision(env,"alliance-chat-'+scope+'-player",playerId,12,60)');
  const early=section.indexOf("if(moderationLimit)return moderationLimit;");
  const write=section.indexOf(mutation);
  assert.ok(guard>=0&&early>guard&&write>early);
 }
});
