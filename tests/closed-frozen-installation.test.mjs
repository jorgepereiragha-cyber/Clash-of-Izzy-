import assert from 'node:assert/strict';
import test from 'node:test';
import {GAMEPLAY_KEYS,COMMERCIAL_KEYS,verifyClosedFrozenInstallation as verify} from '../scripts/closed-route-baseline.mjs';
const account='a'.repeat(32), target='b'.repeat(40), room='c'.repeat(32);
const prev='11111111-1111-1111-1111-111111111111', version='22222222-2222-2222-2222-222222222222';
const previousSha='9'.repeat(40);
const deployment='33333333-3333-3333-3333-333333333333';
const db='7e63af59-d9ff-4159-a9cf-b02e35b92605';
function fixture(opts={}) {
  const row=(name,text)=>({type:'plain_text',name,text});
  const bindings=[...GAMEPLAY_KEYS.map(k=>row(k,'true')),...COMMERCIAL_KEYS.map(k=>row(k,opts.commercial&&k==='MP_PAYMENTS_ENABLED'?'true':'false')),
    row('ELDORIA_RELEASE_SHA',opts.sha??target),row('CIVILIZATION_ENABLED','true'),row('PRODUCTION_MAINTENANCE_MODE',opts.mode??'true'),
    {type:'d1',name:'DB',database_id:opts.db??db,...opts.dbExtra},
    {type:'durable_object_namespace',name:'ELDORIA_ROOM',class_name:'EldoriaRoom',namespace_id:opts.room??room,...opts.doExtra}];
  if(opts.extraBinding) bindings.push(opts.extraBinding);
  let deploymentsRead=0;
  const paged=(rows)=>[rows,{total_pages:1,total_count:rows.length,page:1,count:rows.length,per_page:50}];
  const call=new Set();
  async function fetchImpl(url, request) {
    assert.equal(request.method,'GET'); assert.equal(request.redirect,'error');
    assert.equal(request.headers.Authorization,'Bearer mock');
    const {hostname,pathname}=new URL(url); assert.equal(hostname,'api.cloudflare.com'); call.add(pathname);
    let a;
    if(pathname.endsWith('/deployments')) {
      deploymentsRead++;
      a=[{deployments:[{id:opts.noDeploymentId ? undefined : deploymentsRead===2 && opts.race ? prev : deployment,created_on:'2026-12-13T22:00:00Z',versions:[{percentage:opts.percent??100,version_id:opts.version??version}]}]}];
    }
    else if(pathname.endsWith('/versions/'+prev)) a=[{resources:{bindings:[
      row('ELDORIA_RELEASE_SHA',opts.oldSha??previousSha),
      {type:'d1',name:'DB',database_id:opts.oldD1??db},
      {type:'durable_object_namespace',name:'ELDORIA_ROOM',class_name:'EldoriaRoom',namespace_id:opts.oldRoom??room}
    ]}}];
    else if(pathname.includes('/versions/')) a=[{resources:{bindings}}];
    else if(pathname.endsWith('/subdomain')) a=[{enabled:opts.public??false,previews_enabled:opts.preview??false}];
    else if(pathname.endsWith('/workers/domains')) a=paged(opts.domain?[{id:'custom',service:'clash-of-izzy',hostname:'example.test'}]:[]);
    else if(pathname.endsWith('/zones')) a=paged([{id:'d'.repeat(32),account:{id:account}}]);
    else if(pathname.endsWith('/workers/routes')) a=[opts.route?[{id:'custom',script:'clash-of-izzy',pattern:'example.test/*'}]:[]];
    else if(pathname.endsWith('/schedules')) a=[{schedules:opts.cron?[{cron:'* * * * *'}]:[]}];
    else throw Error('unexpected endpoint');
    return new Response(JSON.stringify({success:true,result:a[0],...(a[1]?{result_info:a[1]}:{})}));
  }
  return {args:{fetchImpl,accountId:account,token:'mock',expectedTargetSha:target,
    expectedVersionId:version,previousVersionId:prev,expectedPreviousSha:previousSha,expectedRoomId:room},call,deploymentRequests:()=>deploymentsRead};
}
test('confirms only authenticated inventory at exact replacement SHA and version; never probes public 404',async()=>{
  const {args,call,deploymentRequests}=fixture();
  const proof=await verify(args);
  assert.deepEqual(proof,{proven:true,activeVersionId:version,releaseSha:target,criticalBindings:{d1Id:db,roomId:room}});
  assert.equal(call.size,8);
  assert.equal(deploymentRequests(),2);
});
for(const [label,opts] of Object.entries({
  'route opened':{public:true}, 'preview opened':{preview:true}, 'cron written':{cron:true},
  'old deployment':{version:prev}, 'wrong release':{sha:'f'.repeat(40)}, 'not 100%':{percent:99},
  'maintenance off':{mode:'false'}, 'payments active':{commercial:true},
  'D1 changed':{db:prev}, 'D1 fields disagree':{dbExtra:{id:prev}},
  'DO changed':{room:'d'.repeat(32)}, 'DO cross-environment':{doExtra:{environment:'preview'}},
  'DO cross-worker':{doExtra:{script_name:'preview'}}, 'DO namespace missing':{doExtra:{namespace_id:undefined}},
  'deployment replaced with same version during inventory':{race:true}, 'deployment id absent':{noDeploymentId:true},
  'D1 previous target different':{oldD1:prev}, 'DO previous target different':{oldRoom:'5'.repeat(32)},
  'previous SHA different':{oldSha:'6'.repeat(40)}, 'custom domain':{domain:true}, 'zone route':{route:true},
  'flag with ambiguous binding type':{extraBinding:{type:'secret_text',name:'COMMERCIAL_SALES_ENABLED'}},
})) test('fails closed: '+label,async()=>await assert.rejects(verify(fixture(opts).args)));
test('cannot attest when previous and replacement version are identical', async()=>{
  const {args,call}=fixture(); await assert.rejects(verify({...args,previousVersionId:version})); assert.equal(call.size,0);
});
