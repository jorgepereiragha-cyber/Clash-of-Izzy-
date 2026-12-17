// Only the Worker calls the private, dedicated room. Author and moderator
// privileges come from the authenticated routes, never from the submitted JSON.
import { filterAllianceChatMessage } from "./alliance-chat-moderation.js";

const ROOM_NAME = "izzy-world-chat-v1";
const INTERNAL_URL = "https://eldoria.internal/world-chat";
const PAGE_SIZE = 20;
const RETENTION = 100;

export function dispatchWorldChat(env, command, json) {
  if (!env.ELDORIA_ROOM) return json({error:"Chat mundial indisponível."},503);
  const room = env.ELDORIA_ROOM.get(env.ELDORIA_ROOM.idFromName(ROOM_NAME));
  return room.fetch(new Request(INTERNAL_URL,{method:"POST",body:JSON.stringify(command)}));
}

export async function handleWorldChat(request,env,playerId,{json,readBody,rateLimitDecision}) {
  const reading=request.method==="GET";
  if (!reading && request.method!=="POST") return json({error:"Método não permitido."},405);
  const scope=reading?"world-chat-read":"world-chat-write";
  const limit=await rateLimitDecision(env,scope+"-player",playerId,reading?30:10,60)
    || await rateLimitDecision(env,scope+"-ip",request.headers.get("CF-Connecting-IP")||"unknown",reading?300:80,60);
  if (limit) return limit;
  if (reading) {
    const cursor=new URL(request.url).searchParams.get("before");
    if (cursor!==null && (!/^[1-9]\d{0,14}$/.test(cursor))) return json({error:"Página inválida."},400);
    return dispatchWorldChat(env,{action:"read",playerId,before:cursor?Number(cursor):null},json);
  }
  const {action,id,message,requestId}=await readBody(request,4096);
  if (action==="post") {
    if (typeof message!=="string" || message.length>180 || typeof requestId!=="string" ||
        !/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(requestId)) {
      return json({error:"Envie uma mensagem de até 180 caracteres."},400);
    }
    const text=filterAllianceChatMessage(message.normalize("NFKC").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/gu," "));
    if (!text || text.length>180) return json({error:"Confira o texto da mensagem."},400);
    const author=await env.DB.prepare(
      "SELECT n.nickname FROM players p JOIN player_nicknames n ON n.player_id=p.id JOIN kingdoms k ON k.player_id=p.id WHERE p.player_id=?"
    ).bind(playerId).first();
    if (!author?.nickname) return json({error:"Salve um apelido no reino antes de conversar."},403);
    return dispatchWorldChat(env,{action,playerId,nickname:author.nickname,text,requestId},json);
  }
  if (!["remove","report"].includes(action)||!Number.isSafeInteger(id)||id<1) {
    return json({error:"Mensagem inválida."},400);
  }
  return dispatchWorldChat(env,{action,playerId,id},json);
}

// SQLite belongs to the chat room, separate from D1 and socket tickets.
// Keep the last 100 submissions, including tombstones for idempotent retries.
// Reports expire with their message. A report hides the message for its sender
// without allowing a player to delete somebody else's content.
export function runWorldChat(storage,cmd,json) {
  const sql=storage.sql;
  const rows=(query,...params)=>sql.exec(query,...params).toArray();
  const {action,id,playerId}=cmd;
  const result=storage.transactionSync(()=>{
    sql.exec("CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY AUTOINCREMENT,author TEXT NOT NULL,nickname TEXT NOT NULL,body TEXT NOT NULL,sent INTEGER NOT NULL,nonce TEXT NOT NULL,UNIQUE(author,nonce))");
    sql.exec("CREATE TABLE IF NOT EXISTS reports(message_id INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,reporter TEXT NOT NULL,PRIMARY KEY(message_id,reporter))");
    if(action==="read"){
      const entries=rows(
        "SELECT id,nickname,body AS message,sent,author=? AS mine FROM messages m "+
        "WHERE body<>'' AND id<? AND NOT EXISTS(SELECT 1 FROM reports WHERE message_id=m.id AND reporter=?) "+
        "ORDER BY id DESC LIMIT ?",playerId,cmd.before??Number.MAX_SAFE_INTEGER,playerId,PAGE_SIZE+1);
      const messages=entries.slice(0,PAGE_SIZE).map(row=>({...row,mine:row.mine===1}));
      return {messages,before:entries.length>PAGE_SIZE?messages.at(-1).id:null};
    }
    if(action==="post"){
      const [previous]=rows("SELECT id,body FROM messages WHERE author=? AND nonce=?",playerId,cmd.requestId);
      if(previous){
        if(previous.body!==cmd.text)return {error:"Esta ordem já foi utilizada.",status:409};
        return {success:true,id:previous.id};
      }
      const [created]=rows("INSERT INTO messages(author,nickname,body,sent,nonce) VALUES(?,?,?,?,?) RETURNING id",
        playerId,cmd.nickname,cmd.text,Date.now(),cmd.requestId);
      sql.exec("DELETE FROM messages WHERE id<=?",created.id-RETENTION);
      return {success:true,id:created.id};
    }
    if(action==="reports" && cmd.admin===true){
      return {reports:rows("SELECT m.id,m.nickname,m.body AS message,m.sent,COUNT(*) AS total FROM messages m JOIN reports r ON r.message_id=m.id WHERE m.body<>'' GROUP BY m.id ORDER BY m.id DESC")};
    }
    if(!Number.isSafeInteger(id)||id<1)return {error:"Mensagem inválida.",status:400};
    const [item]=rows("SELECT author FROM messages WHERE id=? AND body<>''",id);
    if(!item)return {error:"Mensagem indisponível.",status:404};
    if(action==="report" && playerId && item.author!==playerId){
      sql.exec("INSERT OR IGNORE INTO reports(message_id,reporter) VALUES(?,?)",id,playerId);
    }else if(action==="remove" && (item.author===playerId||cmd.admin===true)){
      sql.exec("UPDATE messages SET body='',nickname='' WHERE id=?",id);
      sql.exec("DELETE FROM reports WHERE message_id=?",id);
    }else if(action==="dismiss" && cmd.admin===true){
      sql.exec("DELETE FROM reports WHERE message_id=?",id);
    }else return {error:"Ação não permitida.",status:403};
    return {success:true};
  });
  return json(result,result.status||200);
}
