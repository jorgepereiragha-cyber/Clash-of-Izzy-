const by=id=>document.getElementById(id)
const path='/api/coop/valen', strike=by('strike'),reward=by('reward')
let known=null, busy=false, offline=true, cooldown=0
function buttons(){
 strike.disabled=busy||offline||!known||known.hp<=0||Date.now()<cooldown
 reward.disabled=busy||offline||!known?.eligible||known?.rewarded
}
function render(state){
 known=state
 by('hp').max=state.maxHp;by('hp').value=state.hp
 by('count').textContent=state.hp+' / '+state.maxHp
 by('metrics').textContent=state.contributors+' participante(s) na caçada · '+state.localHits+' golpe(s) seu(s)'
 by('status').textContent=state.rewarded?'Medalha de Valen conquistada e salva na sua conta.'
  :state.eligible?'A sentinela caiu. Sua recompensa está disponível.'
  :state.hp===0?'A sentinela caiu. Sua conta não participou deste combate.'
  :state.accepted===false?'Golpe não aplicado. Confira a vida atual e tente novamente.':'Vida do inimigo sincronizada com o servidor.'
}
async function refresh(action=''){
 if(busy)return
 busy=true;buttons()
 try {
  const opts={cache:'no-store',signal:AbortSignal.timeout(6500)}
  if(action){
   opts.method='POST';opts.headers={'Content-Type':'application/json'}
   if(action==='/strike')opts.headers['X-Arven-Strike']=String(known.localHits+1)
  }
  const reply=await fetch(path+action,opts)
  by('signin').hidden=reply.status!==401
  if(reply.status===401){offline=true;by('status').textContent='Entre com sua conta para participar.';return}
  if(!reply.ok)throw new Error()
  const data=await reply.json()
  offline=false; render(data)
  if(action==='/strike')cooldown=Date.now()+900
 }catch{
  offline=true
  by('status').textContent='Sem conexão com a caçada. Seu progresso solo não foi alterado.'
 }finally{busy=false;buttons()}
}
strike.addEventListener('click',()=>{if(!strike.disabled)refresh('/strike')})
reward.addEventListener('click',()=>{if(!reward.disabled)refresh('/reward')})
setInterval(()=>{if(!document.hidden)refresh()},2000)
setInterval(()=>{if(!document.hidden)buttons()},250)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
refresh()
