// Only invoked after the Worker's existing invite, player session and rate-limit gates.
// Neither kingdom ownership, speed, slot count nor troop capacity comes from the client.
import {expeditionAccountingEnabled} from "./resource-expedition-accounting.js";
import {dispatchResourceExpedition,harvestResourceExpedition,recallEmptyResourceExpedition,reconcileKingdomResourceExpeditions,listKingdomResourceExpeditions} from "./resource-expeditions.js";
import {marchCapacityForKingdom} from "./march-capacity.js";
import {marchSlots} from "./march-slots.js";
import {getPetBonuses} from "./pets.js";
import {notifyWorldChanged} from "./scripts/eldoria-world-notify.js";

const reply=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
export function expeditionDispatchEnabled(env){
 return expeditionAccountingEnabled(env)&&env.GAME_4X_SYSTEMS_ENABLED==="true"&&env.BETA_GATHERING_5M_ENABLED==="true"&&env.BETA_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED==="true";
}
export async function handleResourceExpedition(request,env,publicPlayerId,path,body={}){
 if(!expeditionAccountingEnabled(env))return reply({error:"Expedições indisponíveis."},404);
 if(!["list","dispatch","harvest","recall"].includes(path))return reply({error:"Rota inválida."},404);
 if(request.method!==(path==="list"?"GET":"POST"))return reply({error:"Método não permitido."},405);
 if(typeof publicPlayerId!=="string"||!publicPlayerId)return reply({error:"Sessão inválida."},401);
 if(path==="dispatch"&&!expeditionDispatchEnabled(env))return reply({error:"Novas expedições indisponíveis."},409);
 const kingdom=await env.DB.prepare("SELECT k.id,k.castle_level FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?").bind(publicPlayerId).first();
 const kingdomId=Number(kingdom?.id);
 if(!Number.isSafeInteger(kingdomId)||kingdomId<1)return reply({error:"Reino não encontrado."},404);
 const now=Math.floor(Date.now()/1000);
 const reconciliation=await reconcileKingdomResourceExpeditions(env.DB,{kingdomId,now,limit:5});
 if(reconciliation.arrivals||reconciliation.completed)await notifyWorldChanged(env);
 if(path==="list")return reply({expeditions:await listKingdomResourceExpeditions(env.DB,{kingdomId}),dispatchEnabled:expeditionDispatchEnabled(env),serverTime:now});
 if(!body||typeof body!=="object"||Array.isArray(body))return reply({error:"Solicitação inválida."},400);
 let result;
 const pet=await getPetBonuses(env,kingdomId);
 const marchSpeedPercent=pet.marchSpeedPercent;
 if(path==="dispatch"){
  const [capacity,research]=await Promise.all([marchCapacityForKingdom(env.DB,kingdomId),env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key='military'").bind(kingdomId).first()]);
  const slots=marchSlots({castleLevel:kingdom.castle_level,militaryLevel:research?.level});
  result=await dispatchResourceExpedition(env.DB,{kingdomId,nodeId:body.nodeId,requestId:body.requestId,units:body.units,capacity:capacity.maximum,maxSlots:slots.max,marchSpeedPercent,now});
 }else{
  if(typeof body.id!=="string"||body.id.length>80||!body.id.startsWith(kingdomId+":"))return reply({error:"Expedição não encontrada."},404);
  const args={kingdomId,id:body.id,marchSpeedPercent,now};
  result=path==="harvest"?await harvestResourceExpedition(env,args):await recallEmptyResourceExpedition(env.DB,args);
 }
 if(!result.ok)return reply({error:"Operação de expedição indisponível.",code:result.code},result.code==="NOT_FOUND"?404:result.code.startsWith("INVALID_")?400:409);
 if(!result.replayed)await notifyWorldChanged(env);
 return reply(result,path==="dispatch"&&!result.replayed?201:200);
}
