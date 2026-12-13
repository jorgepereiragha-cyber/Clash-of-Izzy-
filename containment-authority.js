// Internal control-plane core. No public HTTP routes, no production binding,
// no automatic provisioning. Callers must be trusted internal adapters.
// This is NOT a distributed transaction with D1 or the realtime rooms.
const LEASE_MS = 15000;
const CHECK_INTERVAL_MS = 10000;
const MAX_ROOMS = 4096;
const integer = n => Number.isSafeInteger(n) && n >= 0;
const identifier = s => typeof s === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(s);
const hash = s => typeof s === "string" && /^[a-f0-9]{64}$/.test(s);
const validRooms = a => Array.isArray(a) && a.length > 0 && a.length <= MAX_ROOMS && a.every(identifier) && new Set(a).size === a.length;
const unknown = reason => ({status:"UNKNOWN",admitted:false,reason});
const closed = (state, reason) => ({status:"CLOSED",admitted:false,epoch:state.epoch,reason});
const healthy = proof => proof?.status === "PASS" && proof.health === true && proof.integrity === true && proof.supervision === true;

function validState(s) {
  return !!s && s.schema === 1 && integer(s.epoch) && s.epoch > 0 &&
    ["CLOSED","OPEN"].includes(s.mode) && integer(s.lastTime) && integer(s.expiresAt) &&
    integer(s.counter) && integer(s.streak) && s.streak <= 3 &&
    integer(s.lastCheckAt) && integer(s.proofUntil) && integer(s.cycleUntil) &&
    (s.session === null || identifier(s.session)) &&
    (s.cycle === null || identifier(s.cycle)) && validRooms(s.rooms) &&
    identifier(s.incidentId) && (s.lastApprovalId === null || identifier(s.lastApprovalId)) && (s.mode !== "OPEN" || s.session !== null);
}
function invalidate(s, reason) {
  if(s.mode==="OPEN"){
    if(s.epoch<Number.MAX_SAFE_INTEGER)s.epoch++;
    s.session=null;s.counter=0;
  }
  s.mode="CLOSED";s.expiresAt=0;s.streak=0;s.lastCheckAt=0;s.proofUntil=0;s.cycle=null;s.cycleUntil=0;
  return closed(s,reason);
}

export class ContainmentAuthority {
  // SQL is kept behind the DO's synchronous transaction boundary. An absent
  // or corrupt row never bootstraps OPEN or invents a new epoch.
  constructor(ctx, {now=Date.now}={}) {
    this.ctx=ctx; this.now=now;
  }
  static provisionIsolated(ctx, {epoch,rooms,incidentId,now}) {
    if(!integer(epoch)||epoch<1||!validRooms(rooms)||!identifier(incidentId)||!integer(now))throw Error("invalid explicit provisioning");
    ctx.storage.transactionSync(()=>{
      ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS control_state (id INTEGER PRIMARY KEY CHECK(id=1), state TEXT NOT NULL)");
      if([...ctx.storage.sql.exec("SELECT state FROM control_state WHERE id=1")].length)throw Error("authority already provisioned");
      const state={schema:1,epoch,mode:"CLOSED",lastTime:now,expiresAt:0,counter:0,streak:0,lastCheckAt:0,proofUntil:0,cycleUntil:0,session:null,cycle:null,rooms:[...rooms].sort(),incidentId,lastApprovalId:null};
      ctx.storage.sql.exec("INSERT INTO control_state (id,state) VALUES (1,?)",JSON.stringify(state));
    });
  }
  change(fn) {
    try {
      return this.ctx.storage.transactionSync(()=>{
        const rows=[...this.ctx.storage.sql.exec("SELECT state FROM control_state WHERE id=1")];
        if(rows.length!==1)return unknown("STATE_MISSING");
        const s=JSON.parse(rows[0].state);
        if(!validState(s))return unknown("STATE_INVALID");
        const now=this.now();
        if(!integer(now))return unknown("CLOCK_INVALID");
        let result;
        if(now<s.lastTime)result=invalidate(s,"CLOCK_REGRESSED");
        else {
          s.lastTime=now;
          if(s.mode==="OPEN"&&now>=s.expiresAt){
            invalidate(s,"LEASE_EXPIRED");
            // The requested action must not reopen or renew in the same transaction.
            result=closed(s,"LEASE_EXPIRED");
          } else result=fn(s,now);
        }
        this.ctx.storage.sql.exec("UPDATE control_state SET state=? WHERE id=1",JSON.stringify(s));
        return result;
      });
    } catch {return unknown("STORAGE_UNAVAILABLE");}
  }
  admission() {
    return this.change((s)=>s.mode==="OPEN"?
      {status:"OPEN",admitted:true,epoch:s.epoch,expiresAt:s.expiresAt}:closed(s,"NOT_OPEN"));
  }
  // Called by an authenticated registration adapter only. A new monitor
  // session invalidates any lease; it cannot inherit old observations.
  register({epoch,session}={}) {
    return this.change((s)=>{
      if(epoch!==s.epoch)return { ...closed(s,"EPOCH_MISMATCH"), currentEpoch:s.epoch };
      if(!identifier(session)||session===s.session)return closed(s,"INVALID_NEW_SESSION");
      invalidate(s,"SESSION_REPLACED");s.session=session;s.counter=0;
      return closed(s,"SESSION_REGISTERED");
    });
  }
  // Single-use challenge allocated by the authority, not by the monitor.
  // A retry may obtain the current pending cycle but cannot extend its deadline.
  issueCycle({epoch,session,cycle}={}) {
    return this.change((s,now)=>{
      if(epoch!==s.epoch||session!==s.session||!identifier(session)||!identifier(cycle))return closed(s,"FENCED");
      if(s.cycle!==null&&now<s.cycleUntil)return {status:"CYCLE",admitted:false,epoch:s.epoch,cycle:s.cycle,expiresAt:s.cycleUntil};
      s.cycle=cycle;s.cycleUntil=Math.min(now+LEASE_MS,s.mode==="OPEN"?s.expiresAt:now+LEASE_MS);
      return {status:"CYCLE",admitted:false,epoch:s.epoch,cycle,expiresAt:s.cycleUntil};
    });
  }
  // The external adapter must authenticate and verify fresh source records.
  // This core enforces freshness, causal uniqueness and the CLOSED/OPEN latch;
  // booleans supplied by a test are NOT remote evidence.
  observe({epoch,session,cycle,counter,proof}={}) {
    return this.change((s,now)=>{
      if(epoch!==s.epoch||session!==s.session||!identifier(session))return closed(s,"FENCED");
      if(!identifier(cycle)||cycle!==s.cycle||now>=s.cycleUntil||!integer(counter)||counter<=s.counter)return closed(s,"STALE_OR_REPLAY");
      s.counter=counter;s.cycle=null;s.cycleUntil=0;
      if(!healthy(proof)||!integer(proof.validUntil)||proof.validUntil<=now||proof.validUntil>now+LEASE_MS){
        return invalidate(s,"HEALTH_NOT_VERIFIED");
      }
      if(now>=s.proofUntil){s.streak=0;s.lastCheckAt=0;}
      s.proofUntil=proof.validUntil;
      if(s.streak===0||now-s.lastCheckAt>=CHECK_INTERVAL_MS){
        s.streak=Math.min(3,s.streak+1);s.lastCheckAt=now;
      }
      if(s.mode==="OPEN")s.expiresAt=Math.min(now+LEASE_MS,s.proofUntil);
      return {status:s.mode,admitted:false,epoch:s.epoch,streak:s.streak,expiresAt:s.expiresAt};
    });
  }
  // Trusted explicit operator authorization boundary. No network endpoint
  // exposes this method. The adapter that verifies independent provenance,
  // actual room receipts, D1 and human approval is still required.
  authorizeOpen({epoch,incidentId,approvalId,verified}={}) {
    return this.change((s,now)=>{
      if(s.mode!=="CLOSED"||s.epoch===Number.MAX_SAFE_INTEGER||epoch!==s.epoch||incidentId!==s.incidentId||!identifier(approvalId)||approvalId===s.lastApprovalId)return closed(s,"APPROVAL_FENCED");
      if(s.streak!==3||now>=s.proofUntil)return closed(s,"RECOVERY_UNVERIFIED");
      if(verified?.epoch!==s.epoch||verified?.incidentId!==s.incidentId||verified?.approvalId!==approvalId||verified?.status!=="PASS"||verified.provenanceVerified!==true||verified.integrityVerified!==true||
         verified.quiescenceVerified!==true||verified.humanApprovalVerified!==true||!hash(verified.sealedSha256)||
         !validRooms(verified.rooms)||JSON.stringify([...verified.rooms].sort())!==JSON.stringify(s.rooms))return closed(s,"EVIDENCE_UNVERIFIED");
      s.lastApprovalId=approvalId;s.mode="OPEN";s.expiresAt=Math.min(now+LEASE_MS,s.proofUntil);
      return {status:"OPEN",admitted:false,epoch:s.epoch,expiresAt:s.expiresAt};
    });
  }
  // Incident transition fences every prior session/command. A new generation
  // must be allocated under the same durable transaction, never from a cache.
  contain({epoch,incidentId}={}) {
    return this.change((s)=>{
      if(epoch!==s.epoch||!identifier(incidentId))return closed(s,"FENCED");
      if(s.epoch===Number.MAX_SAFE_INTEGER)return invalidate(s,"EPOCH_EXHAUSTED");
      s.mode="CLOSED";s.epoch++;s.incidentId=incidentId;s.session=null;s.counter=0;
      return invalidate(s,"CONTAINMENT_REQUIRED");
    });
  }
  // Read-side command fencing for a future trusted RPC adapter. The room must
  // still serialize check + side effect with its own reopen barrier.
  commandAllowed({epoch,incidentId,room,causalId,validUntil}={}) {
    return this.change((s,now)=>{
      if(s.mode!=="CLOSED"||epoch!==s.epoch||incidentId!==s.incidentId||!s.rooms.includes(room)||
         !identifier(causalId)||!integer(validUntil)||now>=validUntil||validUntil>now+LEASE_MS)return closed(s,"COMMAND_FENCED");
      return {status:"COMMAND_ELIGIBLE",admitted:false,epoch:s.epoch,room,causalId};
    });
  }
}
