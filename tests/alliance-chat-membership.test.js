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
const read=worker.match(/prepare\("(SELECT [^"]+ FROM alliance_chat[^"]+)"\)/)?.[1];
test("alliance chat rejects stale membership in SQL and never prunes on failed send",()=>{
 assert.ok(insert&&prune&&read);
 for(const col of ["c.kingdom_id","k.castle_level","k.prestige","k.power","am2.rank"])assert.ok(read.includes(col),"leitura do chat inclui "+col);
 const db=new DatabaseSync(":memory:");
 try{
  db.exec("CREATE TABLE alliance_members(alliance_id INTEGER,kingdom_id INTEGER,rank TEXT); CREATE TABLE kingdoms(id INTEGER PRIMARY KEY,kingdom_name TEXT,castle_level INTEGER,prestige INTEGER,power INTEGER); CREATE TABLE alliance_chat(id INTEGER PRIMARY KEY,alliance_id INTEGER,kingdom_id INTEGER,message TEXT,created_at TEXT); CREATE TABLE alliance_chat_reports(alliance_id INTEGER,message_id INTEGER); INSERT INTO kingdoms VALUES(1,'A',30,3,1000),(2,'B',25,0,500); INSERT INTO alliance_members VALUES(10,1,'lider'),(10,2,'membro');");
  for(let i=0;i<51;i++)db.prepare(insert).run(10,2,"message "+i,10,2);
  assert.equal(db.prepare(read).all(10,1).length,50);
  db.exec("DELETE FROM alliance_members WHERE kingdom_id=1; INSERT INTO alliance_members VALUES(20,1,'lider')");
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
