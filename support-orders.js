const cents=v=>{const n=Number(v);return Number.isFinite(n)&&n>=0?Math.round(n*100):0;};

export async function finalizeSupportOrder(env,orderId,providerOrder,ctx){
  const order=await env.DB.prepare(`SELECT * FROM support_orders WHERE mp_order_id=? AND external_reference=?`)
    .bind(orderId,String(providerOrder.external_reference||"")).first();
  if(!order)return ctx.json({received:true,ignored:true});
  if(order.status==="approved")return ctx.json({received:true,processed:true,reused:true});
  const payments=Array.isArray(providerOrder.transactions?.payments)?providerOrder.transactions.payments:[];
  const approved=payments.filter(p=>["processed","approved"].includes(String(p.status||"").toLowerCase())&&cents(p.paid_amount??p.amount)>0);
  const received=approved.reduce((total,p)=>total+cents(p.paid_amount??p.amount),0);
  const valid=String(providerOrder.status||"").toLowerCase()==="processed" &&
    String(providerOrder.currency||providerOrder.currency_id||"")==="BRL" &&
    Number(order.amount_cents)>0 && cents(providerOrder.total_amount)===order.amount_cents &&
    cents(providerOrder.total_paid_amount)===order.amount_cents &&
    approved.length>0 && received===order.amount_cents;
  if(!valid){
    await env.DB.prepare("UPDATE support_orders SET mp_payment_status=? WHERE id=? AND status='pending'")
      .bind(String(providerOrder.status||"unknown").slice(0,80),order.id).run();
    return ctx.json({received:true,pending:true});
  }
  const done=await env.DB.prepare(`UPDATE support_orders
    SET status='approved',mp_payment_status='processed',confirmed_at=CURRENT_TIMESTAMP
    WHERE id=? AND status='pending' AND mp_order_id=? AND external_reference=?`)
    .bind(order.id,orderId,order.external_reference).run();
  return ctx.json({received:true,processed:true,reused:done.meta?.changes!==1});
}
