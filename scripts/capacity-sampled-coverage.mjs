// Offline sampled coverage only; no claim of continuous connectivity between observations.
export function sampledCoverage(parts, fromMs, toMs) {
  const integer = n => Number.isSafeInteger(n) && n >= 0;
  if (!Array.isArray(parts) || parts.length < 2 || parts.length > 3 || !integer(fromMs) || !integer(toMs) || toMs <= fromMs) throw Error("Invalid sample window");
  const maxGapMs = 5000;
  const intervals = parts.map(part => {
    if (!integer(part.accounts) || part.accounts < 1 || !Array.isArray(part.samples) || part.samples.length < 2) throw Error("Missing partition samples");
    let prev = null;
    const spans = [];
    for (const s of part.samples) {
      if (!s || !integer(s.atMs) || s.atMs < part.startedAt || s.atMs > part.endedAt ||
          !integer(s.active) || s.active > part.accounts || !integer(s.openSockets) || s.openSockets > part.accounts ||
          s.openSockets > s.active || (prev && s.atMs <= prev.atMs)) throw Error("Invalid or unordered partition sample");
      if (prev && s.atMs-prev.atMs <= maxGapMs && prev.active === part.accounts && s.active === part.accounts &&
          prev.openSockets === part.accounts && s.openSockets === part.accounts) {
        const start=Math.max(prev.atMs,fromMs), end=Math.min(s.atMs,toMs);
        if (end>start) {
          const last=spans.at(-1);
          if (last && last[1]===start) last[1]=end; else spans.push([start,end]);
        }
      }
      prev=s;
    }
    return spans;
  });
  let common=intervals[0];
  for (const next of intervals.slice(1)) {
    const joined=[]; let i=0,j=0;
    while(i<common.length && j<next.length) {
      const a=common[i],b=next[j],start=Math.max(a[0],b[0]),end=Math.min(a[1],b[1]);
      if(end>start)joined.push([start,end]);
      if(a[1]<b[1])i++;else j++;
    }
    common=joined;
  }
  return {maxSampleGapMs:maxGapMs, commonSampledFullCoverageMs:common.reduce((n,[a,b])=>n+b-a,0),
    longestSampledFullCoverageMs:common.reduce((n,[a,b])=>Math.max(n,b-a),0),
    continuousConnectivityVerified:false};
}
