import { canonicalTroopFormation } from "./game-adapter.js";

// Existing persisted training uses to_level=0. Preserve it as T1. Write paths
// must still independently authorize advanced tiers; the Worker passes no cap.
export function trainingQueueTroop(queue,{maxTier=1}={}){
 if(queue?.queue_type!=="training")throw new TypeError("Ordem de treino inválida.");
 return canonicalTroopFormation([{
  unit_type:queue.target_key,
  tier:queue.to_level===0?1:queue.to_level,
  quantity:queue.quantity
 }],{maxTier})[0];
}

// Recheck the queued owner, reward, and due time in the same D1 batch as the
// credit. An older scheduler snapshot must not finish an edited order.
export function prepareTrainingQueueCompletion(db,queue,{now,completedAt,completionToken},options){
 trainingQueueTroop(queue,options);
 return db.prepare(`UPDATE kingdom_queues SET status='completed',completed_at=?,completion_token=?
 WHERE id=? AND kingdom_id=? AND queue_type='training' AND status='running'
   AND target_key=? AND quantity=? AND to_level=? AND reward_item IS ?
   AND completes_at=? AND completes_at<=?`)
 .bind(completedAt,completionToken,queue.id,queue.kingdom_id,queue.target_key,queue.quantity,
  queue.to_level,queue.reward_item,queue.completes_at,now);
}

export function prepareTrainingQueueCredit(db,queue,completionToken,options){
 const troop=trainingQueueTroop(queue,options);
 // Must immediately follow the guarded running -> completed UPDATE in the same batch.
 // changes() also rejects a replay of the very same completion token.
 return db.prepare(`INSERT INTO army_units(kingdom_id,unit_type,tier,quantity)
 SELECT ?,?,?,? WHERE changes()=1 AND EXISTS(SELECT 1 FROM kingdom_queues
 WHERE id=? AND kingdom_id=? AND queue_type='training' AND status='completed' AND completion_token=?
   AND target_key=? AND quantity=? AND to_level=?)
 ON CONFLICT(kingdom_id,unit_type,tier) DO UPDATE SET quantity=quantity+excluded.quantity`)
 .bind(queue.kingdom_id,troop.unit_type,troop.tier,troop.quantity,queue.id,queue.kingdom_id,completionToken,
  troop.unit_type,troop.quantity,queue.to_level);
}
