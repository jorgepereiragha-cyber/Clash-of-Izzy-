const VERSION='1.1.0-faseA';
let cache=null,apkCache=null,landCache=null;
const SEC={'x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin',
 'x-frame-options':'SAMEORIGIN','permissions-policy':'camera=(),microphone=(),geolocation=()',
 'content-security-policy':"default-src 'self'; img-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; media-src 'self' data: blob:"};
async function kvChunks(env,prefix,countKey){const n=parseInt(await env.GAME.get(countKey));let h='';for(let i=0;i<n;i++)h+=await env.GAME.get(prefix+i);return h}
function json(o,st=200){return Response.json(o,{status:st,headers:{...SEC,'cache-control':'no-store'}})}
async function hmac(secret,msg){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const sig=await crypto.subtle.sign('HMAC',k,new TextEncoder().encode(msg));
 return [...new Uint8Array(sig)].map(b=>b.toString(16).padStart(2,'0')).join('').slice(0,10).toUpperCase()}
export default {async fetch(req,env){const u=new URL(req.url);
 if(u.pathname==='/api/health'){try{const n=await env.GAME.get('count');const c0=await env.GAME.get('chunk0');
   const ok=!!n&&!!c0;return json({ok,status:ok?'ready':'degraded',game:'Izzy',version:VERSION,prototype:true,classes:10,monsters:8,zones:12,store:20,pets:5,kvChunks:parseInt(n||'0'),kvChunk0Bytes:c0?c0.length:0},ok?200:503)}
  catch(e){return json({ok:false,status:'error',game:'Izzy',version:VERSION},503)}}
 if(u.pathname.startsWith('/art/')&&u.pathname.endsWith('.webp')){
  const h=u.pathname.slice(5,-5);if(!/^[a-f0-9]{16}$/.test(h))return new Response('not found',{status:404,headers:SEC});
  let v=await env.GAME.get('art:'+h,'arrayBuffer');
  if(!v){const n=parseInt(await env.GAME.get('art:'+h+':count')||'0');if(!n)return new Response('not found',{status:404,headers:SEC});
   let b='';for(let i=0;i<n;i++)b+=await env.GAME.get('art:'+h+':'+i);
   const bin=atob(b);v=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)v[i]=bin.charCodeAt(i)}
  return new Response(v,{headers:{...SEC,'content-type':'image/webp','cache-control':'public, max-age=31536000, immutable',etag:'"'+h+'"'}})}
 if(u.pathname==='/api/pix')return json({error:'Pix só dentro do pedido'},410);
 if(u.pathname==='/api/order'&&req.method==='POST'){
  const b=await req.json().catch(()=>({}));
  if(!b.itemId||!b.item||!b.price)return json({error:'pedido incompleto'},400);
  const code='LIZ-'+[...crypto.getRandomValues(new Uint8Array(4))].map(x=>x.toString(36).padStart(2,'0')).join('').toUpperCase().slice(0,6);
  const order={code,itemId:String(b.itemId).slice(0,40),item:String(b.item).slice(0,80),price:String(b.price).slice(0,30),
   player:String(b.player||'').slice(0,60),status:'pendente',createdAt:new Date().toISOString()};
  await env.GAME.put('order:'+code,JSON.stringify(order));
  return json({ok:true,code,pixKey:env.MP_PIX_KEY||null,receiver:'Mercado Pago'})}
 if(u.pathname==='/api/order/approve'&&req.method==='POST'){
  if(!env.ACTIVATION_SECRET||req.headers.get('x-admin')!==env.ACTIVATION_SECRET)return json({error:'não autorizado'},401);
  const b=await req.json().catch(()=>({}));const raw=await env.GAME.get('order:'+String(b.code||''));
  if(!raw)return json({error:'pedido não encontrado'},404);const o=JSON.parse(raw);
  if(o.status==='entregue')return json({error:'pedido já entregue'},409);
  o.status='aprovado';await env.GAME.put('order:'+o.code,JSON.stringify(o));
  return json({ok:true,code:o.code,item:o.item,price:o.price,activation:await hmac(env.ACTIVATION_SECRET,o.code+'|'+o.itemId)})}
 if(u.pathname==='/api/order/redeem'&&req.method==='POST'){
  const b=await req.json().catch(()=>({}));const raw=await env.GAME.get('order:'+String(b.code||''));
  if(!raw)return json({error:'pedido não encontrado no servidor'},404);const o=JSON.parse(raw);
  if(o.status==='entregue')return json({error:'entrega já ativada'},409);
  if(o.status!=='aprovado')return json({error:'pagamento ainda não conferido pelo Jorge'},403);
  const expected=await hmac(env.ACTIVATION_SECRET,o.code+'|'+o.itemId);
  if(String(b.activation||'').trim().toUpperCase()!==expected)return json({error:'código de ativação inválido'},403);
  o.status='entregue';o.deliveredAt=new Date().toISOString();
  await env.GAME.put('order:'+o.code,JSON.stringify(o));
  return json({ok:true,itemId:o.itemId,item:o.item})}
 if(u.pathname==='/api/err'&&req.method==='POST'){
  try{const b=await req.json().catch(()=>({}));
   const raw=await env.GAME.get('errlog');const log=raw?JSON.parse(raw):[];
   log.push({msg:String(b.msg||'').slice(0,200),build:String(b.build||'').slice(0,30),at:new Date().toISOString()});
   await env.GAME.put('errlog',JSON.stringify(log.slice(-50)))}catch(e){}
  return json({ok:true})}
 if(u.pathname==='/favicon.ico')return new Response(null,{status:204,headers:SEC});
 if(u.pathname==='/izzy.apk'){if(!apkCache){const b=await kvChunks(env,'apk','apkcount');const bin=atob(b);const bytes=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);apkCache=bytes;}
  return new Response(apkCache,{headers:{...SEC,'content-type':'application/vnd.android.package-archive','content-disposition':'attachment; filename="izzy.apk"','cache-control':'no-cache'}});}
 if(u.pathname==='/'&&(u.search.includes('convite=')||u.search.includes('recompensa=')||u.search.includes('guilda=')||u.search.includes('party=')))return Response.redirect(u.origin+'/jogar'+u.search,302);
 if(u.pathname==='/jogar'||u.pathname==='/jogar/'){if(!cache)cache=await kvChunks(env,'chunk','count');
  return new Response(cache,{headers:{...SEC,'content-type':'text/html; charset=utf-8','cache-control':'no-cache'}});}
 if(u.pathname==='/'){if(!landCache)landCache=await kvChunks(env,'land','landcount');
  return new Response(landCache,{headers:{...SEC,'content-type':'text/html; charset=utf-8','cache-control':'no-cache'}});}
 return Response.redirect(u.origin+'/',302);}};
