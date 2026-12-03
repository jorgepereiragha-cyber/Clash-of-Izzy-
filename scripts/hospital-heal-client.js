// Client safety state for the candidate hospital only. This is not an intent-token implementation.
globalThis.createHospitalHealClient = function createHospitalHealClient({
 storage, locks, uuid, send, refresh, isCurrent, changed, wait = ms => new Promise(resolve => setTimeout(resolve, ms)),
 now = Date.now
}) {
 const LIMIT=3, prefix="izzy.hospital.pending.v1:";
 const key=scope=>prefix+JSON.stringify([scope.player,scope.realm]);
 const validScope=scope=>Boolean(scope?.player&&Number.isSafeInteger(scope.realm)&&scope.realm>0);
 const validBody=body=>body?.type==="hospital_heal"&&typeof body.unit==="string"&&
  Number.isSafeInteger(body.tier)&&Number.isSafeInteger(body.quantity)&&Number.isSafeInteger(body.expectedWounded)&&
  body.tier>0&&body.quantity>0&&body.expectedWounded>=body.quantity;
 const blockedStorage={phase:"storage"};
 const active=new Set(), notices=new Map();
 function read(scope){
  const raw=storage.getItem(key(scope));
  if(raw===null)return null;
  const row=JSON.parse(raw);
  if(!validBody(row?.payload)||typeof row.payload.requestId!=="string"||
    !Number.isSafeInteger(row.attempts)||row.attempts<0||row.attempts>LIMIT||
    !["retry","verify","upgrade","session","rate","hold"].includes(row.phase)||
    (row.phase==="rate"&&!Number.isFinite(row.retryAt)))throw Error("invalid hospital storage");
  return row;
 }
 const write=(scope,row)=>{
  const value=JSON.stringify(row);
  storage.setItem(key(scope),value);
  if(storage.getItem(key(scope))!==value)throw Error("hospital storage read-back failed");
 };
 function status(scope){
  if(!validScope(scope)||!locks?.request)return blockedStorage;
  try{
   const row=read(scope);
   if(active.has(key(scope)))return {phase:row?.phase==="verify"?"verify":"sending"};
   if(row)return {...row,phase:row.attempts>=LIMIT&&row.phase==="retry"?"hold":row.phase};
   return notices.get(key(scope))||{phase:"idle"};
  }catch{return blockedStorage;}
 }
 async function process(scope,fresh,{resume=false}={}){
  if(!validScope(scope)||!isCurrent(scope))return;
  const id=key(scope);
  if(active.has(id))return;
  if(!locks?.request){notices.set(id,blockedStorage);changed();return;}
  active.add(id);changed();
  try{
   await locks.request(id,{ifAvailable:true},async lock=>{
    if(!lock||!isCurrent(scope))return;
    let row=read(scope);
    if(fresh){
     if(row||!validBody(fresh))return;
     const requestId=uuid();
     if(typeof requestId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId))throw Error("hospital UUID unavailable");
     row={phase:"retry",attempts:0,createdAt:now(),payload:{type:"hospital_heal",unit:fresh.unit,tier:fresh.tier,quantity:fresh.quantity,expectedWounded:fresh.expectedWounded,requestId}};
     write(scope,row);
    }
    if(!row||row.phase==="upgrade"||row.phase==="hold")return;
    if(row.phase==="session"&&!resume)return;
    if(row.phase==="rate"&&now()<row.retryAt)return;
    const finish=async()=>{
     if(!isCurrent(scope)||!(await refresh(scope))||!isCurrent(scope))return;
     storage.removeItem(id);
     notices.set(id,{phase:"done",outcome:row.outcome});
    };
    if(row.phase==="verify"){await finish();return;}
    while(row.attempts<LIMIT&&isCurrent(scope)){
     row={...row,phase:"retry",attempts:row.attempts+1};
     write(scope,row);changed();
     let outcome;
     try{
      const ack=await send(scope,row.payload);
      if(ack?.success===true&&typeof ack.replay==="boolean"&&
       ack.receipt?.unit===row.payload.unit&&ack.receipt.tier===row.payload.tier&&ack.receipt.quantity===row.payload.quantity&&
       Number.isSafeInteger(ack.receipt.food)&&ack.receipt.food>0)outcome="success";
     }catch(error){
      const {status:code}=error||{};
      if([400,409,410].includes(code))outcome=code;
      else if(code===426)row.phase="upgrade";
      else if(code===401)row.phase="session";
      else if(code===429){
       row.phase="rate";
       const retryAfter=Number(error.retryAfterMs);
       row.retryAt=now()+Math.max(30000,Number.isFinite(retryAfter)?retryAfter:0);
      }else if(Number.isInteger(code)&&!([408,503].includes(code)||code>=500))row.phase="hold";
     }
     if(outcome)row={...row,phase:"verify",outcome};
     write(scope,row);
     if(outcome){await finish();return;}
     if(row.phase!=="retry"||row.attempts>=LIMIT||!isCurrent(scope))return;
     await wait(row.attempts*800);
    }
   });
  }catch{notices.set(id,blockedStorage);}
  finally{active.delete(id);changed();}
 }
 return {status,start:(scope,payload)=>process(scope,payload),resume:scope=>process(scope,null,{resume:true}),retry:scope=>process(scope)};
};
