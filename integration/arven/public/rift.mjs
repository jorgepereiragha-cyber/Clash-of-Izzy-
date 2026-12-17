import {Run,create,zones} from './engine.mjs'
import {heroes} from './heroes.mjs'
import {icon} from './icons.mjs'
const by=id=>document.getElementById(id)
const portrait={0:'brasa-de-arven',4:'aurora-glacial',5:'asa-do-abismo'}
const clock=ms=>{const t=Math.max(0,Math.ceil(ms/1000));return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')}
export function encounter(hero,state){
 const p=create(hero.id)
 p.level=450;p.gear=[40,40,0]
 const fight=new Run(p)
 fight.travel(state.zone,0)
 p.kills=fight.goal;fight.enemies=[];fight.fill()
 const boss=fight.enemies[0]
 boss.hp=state.hp;boss.max=state.max;boss.face=0
 fight.x=boss.x;fight.z=boss.z+4.25;fight.face=Math.PI;fight.raid=true
 return fight
}
export async function fetchState(attack,signal){
 const req=attack?{method:'POST',headers:{'Content-Type':'application/json','X-Arven':'raid'},body:JSON.stringify(attack)}:{}
 const response=await fetch('/api/raid',{...req,signal,cache:'no-store',credentials:'same-origin',redirect:'error'})
 if(!response.ok)throw Error(String(response.status))
 const data=await response.json()
 if(![0,4,5].includes(data.zone)||!Array.isArray(data.leaders)||!Number.isInteger(data.turn))throw Error('state')
 return data
}
export function launch({scene,hero,initial,leave,tone}){
 const root=by('raid'),game=by('game')
 let state,run,clockStart,previous,frame,timer,busy=false,finished=false,offline=false,request,expanded=false
 game.classList.add('cooperative');game.hidden=false;by('atlas').hidden=true;root.hidden=false
 root.innerHTML='<div class="raidTop"><img id="bossArt" alt=""><section><p class="micro">Fenda online <span id="riftTime"></span></p><h2 id="riftTitle"></h2><div class="meter red"><i id="riftBar"></i><span id="riftHP"></span></div></section><button id="leaveRaid" class="close" aria-label="Sair da fenda">'+icon('close')+'</button></div><button id="scores" class="outlined" aria-expanded="false"></button><div id="leaders" hidden></div><section class="raidActions"><p id="raidMessage" role="status"></p><div class="turnMeter"><i></i></div><div class="commands"><button class="outlined" id="strike">'+icon('swords')+'Golpe<small>36</small></button><button class="outlined" id="specialHit">'+icon(['shield','bow','fire','orb','wing'][hero.role])+'Especial<small></small></button><button class="outlined" id="parry">'+icon('shield')+'Rebater<small>132</small></button></div></section>'
 const turnBar=root.querySelector('.turnMeter i')
 const update=(id,value)=>{if(by(id).textContent!==value)by(id).textContent=value}
 const now=()=>state.now+performance.now()-clockStart
 const buttons=[by('strike'),by('specialHit'),by('parry')]
 function sync(){
  const stop=offline||busy||!state.hp||state.played||now()>=state.next
  buttons[0].disabled=stop;buttons[1].disabled=stop||!!state.specialIn;buttons[2].disabled=stop||!state.parry
  buttons[1].querySelector('small').textContent=state.specialIn?state.specialIn+' t':'96'
  buttons[2].classList.toggle('counter',state.parry&&!stop)
  turnBar.style.background=state.parry?'#ff945a':'#72ffe3'
  update('raidMessage',offline?'Reconectando à fenda…':!state.hp?'Vitória! O próximo dragão chega em '+clock(state.ends-now()):state.played?'Golpe confirmado • Aguarde o próximo turno':busy?'Sincronizando…':state.parry?'O dragão atacou! Rebata agora.':'Escolha seu golpe • Um ataque por turno')
 }
 function received(data,attack){
  if(!run||state.cycle!==data.cycle){
   run=encounter(hero,data)
   by('bossArt').src='./art/izzy-dragao-'+portrait[data.zone]+'.webp'
   update('riftTitle',zones[data.zone].boss)
  }
  const boss=run.enemies[0],diff=boss.hp-data.hp
  boss.hp=data.hp
  if(diff>0){
   boss.hit=.14
   if(data.hit){
    run.cd.attack=run.s.rate
    run.fx('ray',run,{tx:boss.x,tz:boss.z,color:run.r.color})
    run.fx('sigil',boss,{color:run.r.color,role:hero.role})
    tone(attack==='strike'?140:410,.33,'triangle')
   }
   run.fx('text',boss,{color:'#ffe893',text:'−'+diff})
   if(!data.hp){run.fx('burst',boss,{color:'#ffd36c',big:true});tone(723,.6)}
  }
  state=data;clockStart=performance.now()
  by('riftBar').style.width=100*data.hp/data.max+'%'
  update('riftHP',data.hp+' / '+data.max)
  update('scores',data.players+' '+(data.players===1?'participante':'participantes')+'  •  Seu dano '+data.scored+'  •  Placar')
  by('leaders').innerHTML='<p class="micro">Maiores danos</p>'+data.leaders.map((l,i)=>'<p>'+(i+1)+'. '+heroes[l.hero].name+(l.you?' (você)':'')+' <b>'+l.score+'</b></p>').join('')+(data.players?'':'<p>Seja o primeiro a atacar.</p>')
 }
 function schedule(ms){
  clearTimeout(timer);timer=setTimeout(()=>poll(),ms)
 }
 async function poll(action){
  if(finished||busy)return
  if(document.hidden){schedule(1500);return}
  busy=true;clearTimeout(timer);sync()
  request=new AbortController()
  const timeout=setTimeout(()=>request.abort(),6000)
  try{
   const data=await fetchState(action?{action,turn:state.turn,cycle:state.cycle,hero:heroes.indexOf(hero)}:null,request.signal)
   if(finished)return
   offline=false;received(data,action)
  }catch(error){
   if(finished)return
   if(error.message==='401'){stop(true);return}
   offline=true
  }finally{
   clearTimeout(timeout);busy=false
   if(!finished){
    sync()
    schedule(offline?1500:!state.hp?Math.max(300,state.ends-now()+35):Math.min(1300,Math.max(110,state.next-now()+35)))
   }
  }
 }
 function draw(t){
  const d=Math.min(.09,(t-(previous??t))/1000);previous=t
  run.time+=d;run.events=run.events.filter(e=>run.time-e.t<1.1)
  const boss=run.enemies[0]
  boss.hit=Math.max(0,boss.hit-d)
  boss.swing=state.parry&&state.hp?Math.max(0,.34-(now()-(state.next-3000))/1000):0
  run.cd.attack=Math.max(0,run.cd.attack-d)
  if(!state.hp)boss.face=Math.PI
  scene.render(run,t)
  const left=state.next-now()
  update('riftTime',clock(state.ends-now()))
  if(!state.hp)sync()
  turnBar.style.transform='scaleX('+Math.max(0,Math.min(1,left/3000))+')'
  if(left<=0)for(const b of buttons)b.disabled=true
  frame=requestAnimationFrame(draw)
 }
 function stop(login=false){
  finished=true;request?.abort();clearTimeout(timer);cancelAnimationFrame(frame)
  document.removeEventListener('keydown',escape);document.removeEventListener('visibilitychange',resume)
  game.classList.remove('cooperative');root.hidden=true;root.replaceChildren();leave(login)
 }
 function escape(e){if(e.key==='Escape')stop()}
 function resume(){if(!document.hidden&&!busy)poll()}
 document.addEventListener('keydown',escape);document.addEventListener('visibilitychange',resume)
 by('scores').onclick=()=>{expanded=!expanded;by('leaders').hidden=!expanded;by('scores').setAttribute('aria-expanded',expanded)}
 by('leaveRaid').onclick=()=>stop()
 buttons.forEach((b,i)=>b.onclick=()=>poll(['strike','special','parry'][i]))
 received(initial);sync();schedule(600);frame=requestAnimationFrame(draw)
}
