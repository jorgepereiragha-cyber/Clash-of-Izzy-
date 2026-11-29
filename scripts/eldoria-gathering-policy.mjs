// Experimental pure policy. No runtime import, flags or database writes.
// Stock/load/rate are authoritative resource units; never use scaled display values.
export function planGathering({available, troopLoad, ratePerHour, arrivedAt}={}) {
  if (![available,troopLoad,ratePerHour,arrivedAt].every(Number.isSafeInteger) ||
      available < 0 || troopLoad < 1 || ratePerHour < 1 || arrivedAt < 0) return null;
  const amount = Math.min(5000000,available,troopLoad);
  if (amount === 0) return null;
  const duration = (BigInt(amount)*3600n+BigInt(ratePerHour)-1n)/BigInt(ratePerHour);
  const due = BigInt(arrivedAt)+duration;
  if(due>BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Object.freeze({amount,ratePerHour,arrivedAt,dueAt:Number(due)});
}
export function gatheredAt(plan, now) {
  if (!plan || !Number.isSafeInteger(now) || now < 0) return null;
  const {amount,ratePerHour,arrivedAt,dueAt}=plan;
  const checked=planGathering({available:amount,troopLoad:amount,ratePerHour,arrivedAt});
  if(!checked||checked.amount!==amount||checked.dueAt!==dueAt) return null;
  const elapsed=BigInt(Math.max(0,Math.min(now,dueAt)-arrivedAt));
  const quantity=elapsed*BigInt(ratePerHour)/3600n;
  return Number(quantity>BigInt(amount)?BigInt(amount):quantity);
}
