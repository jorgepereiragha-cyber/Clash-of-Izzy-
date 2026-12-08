import core from "../../worker.js";
import { EldoriaRoom as CoreRoom } from "../../realtime-room.js";

// ONLY the dedicated, authenticated Preview service uses this entry point.
// The instrumentation table is deliberately separate from all game tables.
const PHASE = "SELECT frozen FROM qa_maintenance_control WHERE id=1";
async function mode(env) {
  const value = await env.DB.prepare(PHASE).first();
  if (![0,1].includes(value?.frozen) || env.ENVIRONMENT!=="preview") throw Error("Preview QA mode unavailable");
  return {...env, PREVIEW_DEPLOYMENT_MAINTENANCE_MODE:String(value.frozen===1)};
}
function active(env){
  const expiry=Date.parse(env.QA_STOP_AT??"");
  return env.ENVIRONMENT==="preview"&&Number.isFinite(expiry)&&Date.now()<expiry;
}
function guarded(headers,key) {
  if(typeof key!=="string"||!/^[a-f0-9]{64}$/.test(key))return false;
  const provided=headers.get("x-goat-preview-key")||String(headers.get("sec-websocket-protocol")||"").split(",").map(v=>v.trim()).find(v=>v.startsWith("qa."))?.slice(3);
  return provided===key;
}
export class EldoriaRoom extends CoreRoom {
  async fetch(request) {
    if(!active(this.env))return new Response("Not found",{status:404});
    if(new URL(request.url).pathname==="/__preview-ticket-count"){
      const stored=await this.ctx.storage.list();
      const data=JSON.stringify([...stored.entries()].sort(([a],[b])=>a<b?-1:a>b?1:0));
      const bytes=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(data)));
      const digest=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
      const tickets=[...stored.keys()].filter(k=>k.startsWith("realtime-ticket:")).length;
      return Response.json({tickets,digest},{headers:{"Cache-Control":"no-store"}});
    }
    this.env=await mode(this.env);
    return super.fetch(request);
  }
  async alarm() {
    if(!active(this.env))return;
    this.env=await mode(this.env);
    await super.alarm();
    // QA instrumentation only: do not add writes to the game Durable Object.
    await this.env.DB.prepare("INSERT INTO qa_maintenance_alarms(observed_at,frozen) VALUES(?,?)")
      .bind(Date.now(),Number(this.env.PREVIEW_DEPLOYMENT_MAINTENANCE_MODE==="true")).run();
  }
}
export default {
  async fetch(request,env) {
    if(!active(env)||!guarded(request.headers,env.QA_KEY))return new Response("Not found",{status:404});
    const url=new URL(request.url);
    const current=await mode(env);
    if(url.pathname==="/__preview-ticket-count"&&request.method==="GET") {
      const room=env.ELDORIA_ROOM.get(env.ELDORIA_ROOM.idFromName("eldoria"));
      return room.fetch(new Request("https://eldoria.internal/__preview-ticket-count"));
    }
    return core.fetch(request,current);
  },
  async scheduled(controller,env) {
    const now=controller.scheduledTime;
    if(!active(env)||!Number.isFinite(now)||now>Date.parse(env.QA_STOP_AT))return; // no game/marker updates after the timebox
    const current=await mode(env);
    await core.scheduled(controller,current);
    await env.DB.prepare("INSERT OR IGNORE INTO qa_maintenance_ticks(tick,frozen) VALUES(?,?)")
      .bind(now,Number(current.PREVIEW_DEPLOYMENT_MAINTENANCE_MODE==="true")).run();
  }
};
