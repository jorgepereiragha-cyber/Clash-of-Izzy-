// A background map refresh must never overwrite a newer action snapshot.
export function createWorldRefreshGate(){
 let revision=0, pending=0;
 return {
  invalidate(){revision++;},
  async run(load,apply,{background=false}={}){
   if(background&&pending>0)return false;
   const current=++revision;
   pending++;
   try{
    const result=await load();
    if(current!==revision)return false;
    apply(result);
    return true;
   }catch(error){
    if(current!==revision)return false;
    throw error;
   }finally{pending--;}
  }
 };
}


// Coalesce invalidation bursts and spread client refreshes across time.
// The authoritative periodic poll remains available when a refresh is skipped.
export function createWorldInvalidationScheduler({
 now=Date.now, random=Math.random, schedule=setTimeout, cancel=clearTimeout,
 minIntervalMs=5000, jitterMs=1500, onRefresh
}={}){
 let timer=null,lastStart=-Infinity;
 return {
  notify(){
   if(timer!==null)return false;
   const sample=Number(random());
   const jitter=Math.floor(Math.max(0,Math.min(1,Number.isFinite(sample)?sample:0.5))*jitterMs);
   const wait=Math.max(0,lastStart+minIntervalMs-now())+250+jitter;
   timer=schedule(()=>{
    timer=null;
    lastStart=now();
    onRefresh();
   },wait);
   return true;
  },
  cancel(){if(timer!==null){cancel(timer);timer=null;}}
 };
}

// Select a bounded per-page polling period to avoid synchronized fallback
// requests after a mass login or reload. Never poll faster than before.
export function worldPollInterval(baseMs, jitterMs, random=Math.random){
 if(!Number.isSafeInteger(baseMs)||baseMs<=0||!Number.isSafeInteger(jitterMs)||jitterMs<0||baseMs+jitterMs>2147483647)throw new RangeError("invalid world poll interval");
 const sample=Number(random());
 return baseMs+Math.floor(Math.max(0,Math.min(1,Number.isFinite(sample)?sample:0.5))*jitterMs);
}
