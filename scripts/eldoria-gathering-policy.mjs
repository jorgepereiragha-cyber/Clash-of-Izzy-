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

// Pure server-side arithmetic only; persist with atomic revision guards before use.
export function regenerateNode({stock,capacity,ratePerHour,lastAt,remainder=0,now}={}) {
  if(![stock,capacity,ratePerHour,lastAt,remainder,now].every(Number.isSafeInteger)||
    stock<0||capacity<1||stock>capacity||ratePerHour<0||lastAt<0||now<lastAt||remainder<0||remainder>=3600)return null;
  if(stock===capacity)return Object.freeze({stock,capacity,ratePerHour,lastAt:now,remainder:0});
  const accumulated=BigInt(now-lastAt)*BigInt(ratePerHour)+BigInt(remainder);
  const room=BigInt(capacity-stock);
  const produced=accumulated/3600n;
  const actual=produced>=room?room:produced;
  return Object.freeze({stock:stock+Number(actual),capacity,ratePerHour,lastAt:now,remainder:produced>=room?0:Number(accumulated%3600n)});
}

export function splitGatheringCredit({amount,balance,capacity,reserve=0}={}) {
  if(![amount,balance,capacity,reserve].every(Number.isSafeInteger)||amount<1||amount>5000000||balance<0||capacity<0||balance>capacity||reserve<0)return null;
  const warehouseCredit=Math.min(amount,capacity-balance);
  const reserveCredit=amount-warehouseCredit;
  if(reserveCredit>Number.MAX_SAFE_INTEGER-reserve)return null;
  return Object.freeze({warehouseCredit,reserveCredit,warehouseAfter:balance+warehouseCredit,reserveAfter:reserve+reserveCredit});
}

export function planReserveTransfer({balance,capacity,reserve}={}) {
  if(![balance,capacity,reserve].every(Number.isSafeInteger)||balance<0||capacity<0||balance>capacity||reserve<0)return null;
  const moved=Math.min(capacity-balance,reserve);
  return Object.freeze({moved,warehouseAfter:balance+moved,reserveAfter:reserve-moved});
}
