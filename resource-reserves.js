// Internal prototype. Not imported by Worker; never call before schema gate and authorization.
const settlementSQL=`WITH candidate AS (
 SELECT e.*,k.balance,k.capacity,COALESCE(r.amount,0) AS reserved,
 MIN(e.cargo_amount,MAX(0,k.capacity-k.balance)) AS credit
 FROM resource_expeditions e JOIN kingdom_resource_capacity k ON k.kingdom_id=e.kingdom_id AND k.resource=e.cargo_resource
 LEFT JOIN kingdom_resource_reserves r ON r.kingdom_id=k.kingdom_id AND r.resource=k.resource
 WHERE e.id=?2 AND e.kingdom_id=?1 AND e.phase='returning' AND e.phase_due_at<=?3 AND e.cargo_amount>0
)
INSERT INTO resource_reserve_operations(kingdom_id,kind,request_id,resource,expedition_id,revision,at_seconds,amount,warehouse_credit,reserve_delta,warehouse_before,reserve_before,capacity)
SELECT kingdom_id,'settlement',id,cargo_resource,id,revision,?3,cargo_amount,credit,cargo_amount-credit,balance,reserved,capacity FROM candidate WHERE 1
ON CONFLICT(kingdom_id,kind,request_id) DO NOTHING`;
const transferSQL=`WITH candidate AS (
 SELECT k.*,COALESCE(r.amount,0) AS reserved,MIN(COALESCE(r.amount,0),MAX(0,k.capacity-k.balance)) AS credit
 FROM kingdom_resource_capacity k LEFT JOIN kingdom_resource_reserves r ON r.kingdom_id=k.kingdom_id AND r.resource=k.resource
 WHERE k.kingdom_id=?1 AND k.resource=?2
)
INSERT INTO resource_reserve_operations(kingdom_id,kind,request_id,resource,expedition_id,revision,at_seconds,amount,warehouse_credit,reserve_delta,warehouse_before,reserve_before,capacity)
SELECT kingdom_id,'transfer',?3,resource,NULL,NULL,?4,credit,credit,-credit,balance,reserved,capacity FROM candidate WHERE 1
ON CONFLICT(kingdom_id,kind,request_id) DO NOTHING`;
const receiptSQL="SELECT resource,amount,warehouse_credit,reserve_delta FROM resource_reserve_operations WHERE kingdom_id=? AND kind=? AND request_id=?";
const valid=(kingdomId,id,now)=>Number.isSafeInteger(kingdomId)&&kingdomId>0&&typeof id==="string"&&id.length>0&&id.length<=128&&Number.isSafeInteger(now)&&now>=0;
async function operate(db,write,kingdomId,kind,id,resource){
 const [insert,read]=await db.batch([write,db.prepare(receiptSQL).bind(kingdomId,kind,id)]);
 const receipt=read?.results?.[0];
 if(!receipt)return {ok:false,code:kind==="settlement"?"RETURN_BLOCKED":"TRANSFER_BLOCKED"};
 if(resource!==null&&receipt.resource!==resource)return {ok:false,code:"REQUEST_CONFLICT"};
 return {ok:true,replayed:Number(insert?.meta?.changes)!==1,resource:receipt.resource,amount:receipt.amount,warehouseCredit:receipt.warehouse_credit,reserveDelta:receipt.reserve_delta};
}
export async function settleOverflowExpedition(db,{kingdomId,id,now}={}){
 if(!valid(kingdomId,id,now))return {ok:false,code:"INVALID_RETURN"};
 return operate(db,db.prepare(settlementSQL).bind(kingdomId,id,now),kingdomId,"settlement",id,null);
}
export async function transferResourceReserve(db,{kingdomId,resource,requestId,now}={}){
 if(!valid(kingdomId,requestId,now)||!["food","wood","stone","iron","gold"].includes(resource))return {ok:false,code:"INVALID_TRANSFER"};
 return operate(db,db.prepare(transferSQL).bind(kingdomId,resource,requestId,now),kingdomId,"transfer",requestId,resource);
}
