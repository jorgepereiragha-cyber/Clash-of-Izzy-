// Preview-only proof of REST batch atomicity. Never targets production or gameplay tables.
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
export const PREVIEW='6674c0ac-3636-4e57-bff8-23cf60ab9637';
export const PRODUCTION='7e63af59-d9ff-4159-a9cf-b02e35b92605';
export async function prove({request,name='eldoria_atomicity_probe_'+randomUUID().replaceAll('-',''),recordBookmark=()=>{}}){
 if(!/^eldoria_atomicity_probe_[a-f0-9]{32}$/.test(name))throw Error('Invalid scratch identifier');
 const meta=await request('',undefined);
 if(!meta.ok||meta.data?.success!==true||meta.data?.result?.uuid!==PREVIEW||PREVIEW===PRODUCTION)throw Error('Preview identity mismatch');
 const mark=await request('/time_travel/bookmark',undefined);
 const bookmark=mark.data?.result?.bookmark;
 if(!mark.ok||mark.data?.success!==true||typeof bookmark!=='string'||!bookmark)throw Error('Preview bookmark unavailable');
 recordBookmark(bookmark);
 const one=async(sql,params=[])=>{
  const r=await request('/query',{sql,params});
  if(!r.ok||r.data?.success!==true||r.data?.result?.length!==1||r.data.result[0]?.success!==true)throw Error('Preview query failed');
  return r.data.result[0].results;
 };
 const absent=async()=>{const rows=await one("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name=?",[name]);if(rows?.length!==1||rows[0].n!==0)throw Error('Scratch table exists: '+name);};
 await absent();
 const create={sql:'CREATE TABLE '+name+' (id INTEGER PRIMARY KEY, value INTEGER NOT NULL)',params:[]};
 const insert={sql:'INSERT INTO '+name+' VALUES (1, CAST(? AS INTEGER))',params:['17']};
 const read={sql:'SELECT value FROM '+name+' WHERE id=1',params:[]};
 const drop={sql:'DROP TABLE '+name,params:[]};
 const fail={sql:'SELECT abs(-9223372036854775808)',params:[]};
 const positive=await request('/query',{batch:[create,insert,read,drop]});
 const rr=positive.data?.result;
 if(!positive.ok||positive.data?.success!==true||!Array.isArray(rr)||rr.length!==4||rr.some(x=>x.success!==true)||rr[2]?.results?.[0]?.value!==17)throw Error('REST success batch unproven: '+name);
 await absent();
 // No retry on timeout or ambiguous response: a write can commit even after timeout.
 const negative=await request('/query',{batch:[create,insert,fail]});
 const explicitFailure=negative.data?.success===false||negative.data?.result?.some(x=>x.success===false);
 const errorText=JSON.stringify({errors:negative.data?.errors,result:negative.data?.result?.map(x=>x.error)});
 if(!explicitFailure||!/overflow/i.test(errorText))throw Error('Expected overflow not demonstrated: '+name);
 await absent();
 return {target:'preview-only',atomicCommit:true,atomicRollback:true,restStringBind:true,scratchTableAbsent:true,productionWrites:0};
}
async function main(){
 const token=(process.env.CLOUDFLARE_API_TOKEN||'').trim().replace(/^Bearer\s+/i,'').replace(/^(['"])(.*)\1$/,'$2').trim();
 const account=(process.env.CLOUDFLARE_ACCOUNT_ID||'').trim();
 if(!token||/\s/.test(token)||!/^[a-f0-9]{32}$/i.test(account))throw Error('Credentials unavailable');
 const base='https://api.cloudflare.com/client/v4/accounts/'+account+'/d1/database/'+PREVIEW;
 const request=async(path,body)=>{
  const response=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(30000)});
  return {ok:response.ok,data:await response.json()};
 };
 const result=await prove({request,recordBookmark:b=>console.log('PREVIEW_BOOKMARK='+b)});
 console.log(JSON.stringify(result));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error('Preview atomicity proof failed: '+e.message);process.exitCode=1;});
