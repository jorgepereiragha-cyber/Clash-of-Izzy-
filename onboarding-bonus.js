// Recompensas do tutorial: reutiliza o recibo único e o batch transacional.
export const WELCOME_BONUS=Object.freeze({gems:500,resources:Object.freeze({food:50000,wood:50000,stone:25000,iron:10000}),items:Object.freeze({acc_1h:10,train_1h:10,res_1h:5,hero_exp:2})});
// Tutorial: comprovação de atividade real no banco; a conclusão visual não concede gemas.
const eligibilitySql=`SELECT p.id,
 EXISTS(SELECT 1 FROM player_nicknames n WHERE n.player_id=p.id) AS name_done,
 EXISTS(SELECT 1 FROM kingdom_queues q WHERE q.kingdom_id=k.id AND q.queue_type='construction' AND q.target_key='farm') AS farm_done,
 EXISTS(SELECT 1 FROM kingdom_queues q WHERE q.kingdom_id=k.id AND q.queue_type='training') AS training_done,
 EXISTS(SELECT 1 FROM onboarding_bonus_claims c WHERE c.player_id=p.id) AS claimed
 FROM players p JOIN kingdoms k ON k.player_id=p.id WHERE p.player_id=?`;
export async function handleOnboarding(request,env,playerId,json,{requireCompleted=false}={}){
  // Manual and automatic claims must use the same completed-queue policy when beta automation is enabled.
  requireCompleted=requireCompleted||(env?.ENVIRONMENT==="beta"&&env?.ONBOARDING_AUTO_GRANT_ENABLED==="true");
  const done=requireCompleted?" AND status='completed'":"";
  const progressSql=requireCompleted?eligibilitySql.replace("q.target_key='farm'","q.target_key='farm' AND q.status='completed'").replace("q.queue_type='training'","q.queue_type='training' AND q.status='completed'"):eligibilitySql;
  if(!["GET","POST"].includes(request.method))return json({error:"Método não permitido."},405);
  const progress=await env.DB.prepare(progressSql).bind(playerId).first();
  if(!progress)return json({error:"Reino não encontrado."},404);
  const name=Boolean(progress.name_done), farm=Boolean(progress.farm_done), training=Boolean(progress.training_done);
  const eligible=name&&farm&&training, claimed=Boolean(progress.claimed);
  if(request.method==="GET")return json({name,farm,training,eligible,claimed,rewardGems:500,reward:WELCOME_BONUS});
  if(claimed)return json({error:"Bônus de tutorial já resgatado.",name,farm,training,eligible,claimed},409);
  if(!eligible)return json({error:"Conclua as três ações do tutorial antes de resgatar.",name,farm,training,eligible,claimed},409);
  const result=await env.DB.batch([
    env.DB.prepare(`INSERT OR IGNORE INTO onboarding_bonus_claims(player_id)
      SELECT p.id FROM players p JOIN kingdoms k ON k.player_id=p.id
      WHERE p.player_id=?
        AND EXISTS(SELECT 1 FROM player_nicknames WHERE player_id=p.id)
        AND EXISTS(SELECT 1 FROM kingdom_queues WHERE kingdom_id=k.id AND queue_type='construction' AND target_key='farm'${done})
        AND EXISTS(SELECT 1 FROM kingdom_queues WHERE kingdom_id=k.id AND queue_type='training'${done})`).bind(playerId),
    env.DB.prepare("UPDATE players SET gems=gems+500 WHERE player_id=? AND changes()=1").bind(playerId),
    // Match recalculateKingdomStats: preserve the complete credited stock even
    // when a starter warehouse is full; future production uses the normal limits.
    env.DB.prepare(`UPDATE kingdoms SET food=food+?,wood=wood+?,stone=stone+?,iron=iron+?,
      food_capacity=MAX(food_capacity,food+?),wood_capacity=MAX(wood_capacity,wood+?),
      stone_capacity=MAX(stone_capacity,stone+?),iron_capacity=MAX(iron_capacity,iron+?)
      WHERE player_id=(SELECT id FROM players WHERE player_id=?) AND changes()=1`)
      .bind(...["food","wood","stone","iron"].map(key=>WELCOME_BONUS.resources[key]),
        ...["food","wood","stone","iron"].map(key=>WELCOME_BONUS.resources[key]),playerId),
    env.DB.prepare(`INSERT INTO shop_inventory(kingdom_id,item_id,quantity)
      SELECT k.id,j.key,CAST(j.value AS INTEGER) FROM kingdoms k JOIN players p ON p.id=k.player_id, json_each(?) j
      WHERE p.player_id=? AND changes()=1
      ON CONFLICT(kingdom_id,item_id) DO UPDATE SET quantity=quantity+excluded.quantity`).bind(JSON.stringify(WELCOME_BONUS.items),playerId)
  ]);
  if(result[0]?.meta?.changes!==1||result[1]?.meta?.changes!==1||result[2]?.meta?.changes!==1||result[3]?.meta?.changes!==Object.keys(WELCOME_BONUS.items).length)
    return json({error:"Bônus já resgatado ou indisponível."},409);
  return json({success:true,claimed:true,rewardGems:500,reward:WELCOME_BONUS,message:"Pacote de boas-vindas recebido: 500 diamantes, recursos, aceleradores e livros de EXP."},201);
}

 
// Bounded, opt-in beta automation. Reuses the exact manual receipt and transaction.
// No second grant key; a manually claimed bonus is excluded from future cron scans.
export async function processAutomaticWelcome(env){
  if(env?.ENVIRONMENT!=="beta"||env?.ONBOARDING_AUTO_GRANT_ENABLED!=="true"||!env.DB)return {attempted:0,granted:0,errors:0};
  const rows=await env.DB.prepare(`SELECT p.player_id FROM players p JOIN kingdoms k ON k.player_id=p.id
    WHERE NOT EXISTS(SELECT 1 FROM onboarding_bonus_claims c WHERE c.player_id=p.id)
    AND EXISTS(SELECT 1 FROM player_nicknames n WHERE n.player_id=p.id)
    AND EXISTS(SELECT 1 FROM kingdom_queues q WHERE q.kingdom_id=k.id AND q.queue_type='construction' AND q.target_key='farm' AND q.status='completed')
    AND EXISTS(SELECT 1 FROM kingdom_queues q WHERE q.kingdom_id=k.id AND q.queue_type='training' AND q.status='completed')
    ORDER BY p.id LIMIT 12`).all();
  const result={attempted:0,granted:0,errors:0};
  for(const row of rows.results||[]){
    // Failed candidates must not consume the entire successful-grant budget.
    if(result.granted>=3||result.attempted>=12)break;
    result.attempted++;
    try{
      const response=await handleOnboarding({method:"POST"},env,row.player_id,(body,status=200)=>({body,status}),{requireCompleted:true});
      if(response.status===201)result.granted++;
      else if(response.status!==409)result.errors++;
    }catch{result.errors++;}
  }
  return result;
}
