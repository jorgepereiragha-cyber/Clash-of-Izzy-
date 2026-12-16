// Offline evidence classifier only. No RPC, storage provisioning or release authorization.
import {createHash} from "node:crypto";

const digest = b => createHash("sha256").update(b).digest("hex");
const hex = (s,n) => typeof s==="string" && s.length===n && /^[0-9a-f]+$/.test(s);
const id = v => typeof v==="string" && /^[A-Za-z0-9_-]{1,128}$/.test(v);
const natural = v => Number.isSafeInteger(v) && v>=0;
const unique = a => new Set(a).size===a.length;
const own = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
const keys = (o,required) => o!==null && typeof o==="object" && !Array.isArray(o) &&
  Object.keys(o).length===required.length && required.every(k=>own(o,k));
const require = (condition,message) => {if(!condition)throw new Error(message);};

function sortedJSON(value){
  if(Array.isArray(value))return value.map(sortedJSON);
  if(value!==null&&typeof value==="object")return Object.fromEntries(Object.keys(value).sort().map(k=>[k,sortedJSON(value[k])]));
  return value;
}
export const canonicalBytes = value => Buffer.from(JSON.stringify(sortedJSON(value))+"\n","utf8");
export const evidenceSha256 = digest;

// All times are receipt offsets from one collector's monotonic run clock.
// A receipt digest is a reference to a separately preserved source record,
// NOT proof that an RPC entered a room. Independent provenance is mandatory.
export function sealContainmentEvidence({manifestBytes,expectedManifestSha256,observation}={}){
  require(Buffer.isBuffer(manifestBytes)&&manifestBytes.length>0&&manifestBytes.length<=1024*1024,"Invalid manifest bytes");
  require(hex(expectedManifestSha256,64)&&digest(manifestBytes)===expectedManifestSha256,"Manifest anchor mismatch");
  const m=JSON.parse(manifestBytes.toString("utf8"));
  require(canonicalBytes(m).equals(manifestBytes),"Manifest must be canonical JSON");
  require(keys(m,["schema","sha","runId","environment","namespace","epoch","deadlineMs","rooms","cases"]),"Invalid manifest fields");
  require(m.schema===1&&hex(m.sha,40)&&id(m.runId)&&m.environment==="isolated-preview"&&id(m.namespace)&&natural(m.epoch)&&m.epoch>0&&natural(m.deadlineMs)&&m.deadlineMs>0,"Invalid manifest identity/deadline");
  require(Array.isArray(m.rooms)&&m.rooms.length>0&&m.rooms.length<=4096&&m.rooms.every(id)&&unique(m.rooms),"Invalid room inventory");
  const roomSet=new Set(m.rooms);
  require(Array.isArray(m.cases)&&m.cases.length>0&&m.cases.length<=8192,"Missing cases");
  require(m.cases.every(c=>keys(c,["caseId","room","causalId","expected"])&&id(c.caseId)&&roomSet.has(c.room)&&id(c.causalId)&&["closed","timeout"].includes(c.expected)),"Invalid case");
  require(unique(m.cases.map(c=>c.caseId))&&unique(m.cases.map(c=>c.causalId)),"Duplicate case or causal ID");
  require(m.rooms.every(room=>m.cases.some(c=>c.room===room)),"Uncovered room");
  require(m.cases.some(c=>c.expected==="closed")&&m.cases.some(c=>c.expected==="timeout"),"Both positive and negative cases required");
  require(keys(observation,["inventory","inventoryReceiptSha256","collectionReceiptSha256","collectedThroughMs","collectionComplete","admissionsFrozen","events"]),"Invalid observation fields");
  require(Array.isArray(observation.inventory)&&observation.inventory.length<=4096&&observation.inventory.every(id)&&unique(observation.inventory),"Invalid observed inventory");
  require(hex(observation.inventoryReceiptSha256,64)&&hex(observation.collectionReceiptSha256,64),"Missing source receipt digest");
  require(natural(observation.collectedThroughMs)&&observation.collectedThroughMs>=m.deadlineMs,"Collection deadline not reached");
  require(typeof observation.collectionComplete==="boolean"&&typeof observation.admissionsFrozen==="boolean","Missing coverage evidence");
  require(Array.isArray(observation.events)&&observation.events.length<=100000,"Invalid event list");
  const byCase=new Map(m.cases.map(c=>[c.caseId,c]));
  const accepted=new Map(m.cases.map(c=>[c.caseId,[]]));
  const late=[];
  const invalid=[];
  const lateInvalid=[];
  for(const e of observation.events){
    const c=byCase.get(e?.caseId);
    const isLate=natural(e?.observedMs)&&e.observedMs>m.deadlineMs;
    const destination=isLate?lateInvalid:invalid;
    if(!keys(e,["caseId","room","causalId","kind","observedMs","receiptSha256","remainingSockets"])||
       !c||e.room!==c.room||e.causalId!==c.causalId||
       !["dispatch","rpc_entry","closed","rejected"].includes(e.kind)||
       !natural(e.observedMs)||e.observedMs>observation.collectedThroughMs||
       !hex(e.receiptSha256,64)||
       (e.kind==="closed"?!natural(e.remainingSockets):e.remainingSockets!==null)){
      destination.push({reason:"invalid_or_unmatched_event"});
      continue;
    }
    if(isLate)late.push(e);
    else accepted.get(c.caseId).push(e);
  }
  const seenRooms=new Set(observation.inventory);
  const missing=m.rooms.filter(r=>!seenRooms.has(r)).sort();
  const unlisted=observation.inventory.filter(r=>!roomSet.has(r)).sort();
  const cases=m.cases.map(c=>{
    const events=accepted.get(c.caseId);
    const of=k=>events.filter(e=>e.kind===k);
    const dispatch=of("dispatch"),entry=of("rpc_entry");
    const responses=events.filter(e=>e.kind==="closed"||e.kind==="rejected");
    let actual;
    if(!dispatch.length)actual="not_attempted";
    else if(!entry.length||entry.some(e=>!dispatch.some(d=>d.receiptSha256!==e.receiptSha256)))actual="entry_unproven";
    else if(responses.length===0)actual="no_response";
    else if(responses.length===1&&responses[0].kind==="closed"&&responses[0].remainingSockets===0&&entry.every(e=>e.receiptSha256!==responses[0].receiptSha256))actual="closed";
    else actual="unexpected_response";
    const pass=(c.expected==="closed"&&actual==="closed")||(c.expected==="timeout"&&actual==="no_response");
    return {...c,actual,pass,receipts:events.slice().sort((a,b)=>a.observedMs-b.observedMs||a.kind.localeCompare(b.kind)||a.receiptSha256.localeCompare(b.receiptSha256))};
  });
  // The result depends on the cutoff only; later arrivals never rewrite it.
  const sealed={schema:1,manifestSha256:expectedManifestSha256,sha:m.sha,runId:m.runId,environment:m.environment,namespace:m.namespace,epoch:m.epoch,deadlineMs:m.deadlineMs,
    inventoryReceiptSha256:observation.inventoryReceiptSha256,collectionReceiptSha256:observation.collectionReceiptSha256,
    missingRooms:missing,unlistedRooms:unlisted,collectionComplete:observation.collectionComplete,admissionsFrozen:observation.admissionsFrozen,
    invalidEventCount:invalid.length,cases,
    structuralStatus:!missing.length&&!unlisted.length&&!invalid.length&&observation.collectionComplete&&observation.admissionsFrozen&&cases.every(c=>c.pass)?"PASS":"FAIL",
    provenanceVerified:false,launchAuthorized:false};
  const sealedBytes=canonicalBytes(sealed),sealedSha256=digest(sealedBytes);
  // The caller appends diagnostic entries to independent durable storage;
  // this pure function cannot establish immutability, retention or provenance.
  const diagnostics=late.map(event=>({type:"late_response_or_event",sealedSha256,manifestSha256:expectedManifestSha256,event}));
  diagnostics.push(...lateInvalid.map(e=>({type:"late_invalid_event",sealedSha256,manifestSha256:expectedManifestSha256,...e})));
  return {sealed,sealedBytes,sealedSha256,diagnostics};
}
