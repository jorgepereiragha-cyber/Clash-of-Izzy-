// Host-level resource diagnostics only. OS totals do not prove container quota or VM isolation.
import {cpus,totalmem,freemem} from "node:os";
import {performance} from "node:perf_hooks";

export function measureResourceInterval(previous, current) {
  const valid = s => s && Number.isFinite(s.atMs) && Number.isSafeInteger(s.cpuCount) && s.cpuCount > 0 &&
    [s.totalTicks,s.idleTicks,s.totalMemoryBytes,s.freeMemoryBytes,s.rssBytes].every(n=>Number.isFinite(n)&&n>=0) &&
    s.totalTicks>=s.idleTicks && s.totalMemoryBytes>0 && s.freeMemoryBytes<=s.totalMemoryBytes;
  if(!valid(previous)||!valid(current)||current.atMs<=previous.atMs||previous.cpuCount!==current.cpuCount||
     previous.totalMemoryBytes!==current.totalMemoryBytes) throw Error("Invalid host resource snapshot");
  const total=current.totalTicks-previous.totalTicks, idle=current.idleTicks-previous.idleTicks;
  if(total<=0||idle<0||idle>total)throw Error("Invalid host CPU counter delta");
  return {elapsedMs:current.atMs-previous.atMs,cpuPct:100*(total-idle)/total,
    memoryPct:100*(current.totalMemoryBytes-current.freeMemoryBytes)/current.totalMemoryBytes,
    rssBytes:current.rssBytes};
}

export function readHostResources() {
  const cores=cpus();
  return {atMs:performance.now(),cpuCount:cores.length,
    totalTicks:cores.reduce((n,c)=>n+Object.values(c.times).reduce((sum,v)=>sum+v,0),0),
    idleTicks:cores.reduce((n,c)=>n+c.times.idle,0),
    totalMemoryBytes:totalmem(),freeMemoryBytes:freemem(),rssBytes:process.memoryUsage().rss};
}
export function createHostResourceSampler(read=readHostResources) {
  let previous=null, intervals=0, invalidIntervals=0, maxGapMs=0;
  let cpuPeakPct=null,memoryPeakPct=null,rssPeakBytes=null;
  return {
    sample() {
      try {
        const current=read();
        if(previous!==null) {
          const m=measureResourceInterval(previous,current);
          intervals++;
          maxGapMs=Math.max(maxGapMs,m.elapsedMs);
          cpuPeakPct=Math.max(cpuPeakPct??0,m.cpuPct);
          memoryPeakPct=Math.max(memoryPeakPct??0,m.memoryPct);
          rssPeakBytes=Math.max(rssPeakBytes??0,m.rssBytes);
        }
        previous=current;
      } catch {invalidIntervals++;previous=null;}
    },
    result() {return {scope:"os-host-view",intervals,invalidIntervals,maxGapMs,cpuPeakPct,memoryPeakPct,rssPeakBytes,
      quotaVerified:false,continuousPeakVerified:false};},
  };
}
