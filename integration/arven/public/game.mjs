import {stickVector,nextTarget} from './input.mjs'
import {settings,modes,levels} from './graphics.mjs'
import {heroes} from './heroes.mjs'
import {icon} from './icons.mjs'
import {zones,create,valid,stats,roles,Run,best,attributes,cost,tier,need,clamp} from './engine.mjs'
import {points,chart,extent} from './terrain.mjs'
const $=q=>document.querySelector(q),el=id=>document.getElementById(id),set=(id,v)=>{if(el(id).textContent!==String(v))el(id).textContent=v}
const saveKey='arven-1/',pos=[[50,67],[16,77],[67,51],[86,35],[38,87],[43,23],[16,38]]
let online=false,current,r=null,scene,selected=0,loading=false,dialog='',mode=0,chosen=0,timer,muted=true,ac,entered=false,preview,raf,last=0,lastHud=-1
const axis={x:0,z:0},keys=new Set()
let stickPointer=null
function message(s){if(!s)return;set('toast',s);el('toast').classList.add('show');clearTimeout(timer);timer=setTimeout(()=>el('toast').classList.remove('show'),2400)}
function read(k){try{return localStorage.getItem(saveKey+k)}catch{return null}}
function write(k,v){try{localStorage.setItem(saveKey+k,v)}catch{message('Sem armazenamento local. O progresso fica só nesta sessão.')}}
let visual=settings()
try{visual=settings(JSON.parse(read('graphics')))}catch{}
function save(){if(r)write(r.h.id,JSON.stringify(r.p))}
function load(h){
 const raw=read(h.id)
 if(raw)try{const p=JSON.parse(raw);if(valid(p,h.id))return p;throw Error()}catch{write('reserva-'+h.id,raw);message('Save inválido. Mantive uma cópia de reserva.')}
 return create(h.id)
}
function tone(f,d=.13,type='sine'){
 if(muted||!window.AudioContext)return
 try{
 ac??=new AudioContext();if(ac.state==='suspended')ac.resume()
 const o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.value=f;o.frequency.exponentialRampToValueAtTime(f*.57,ac.currentTime+d)
 o.connect(g);g.connect(ac.destination);g.gain.value=.044;g.gain.exponentialRampToValueAtTime(.0001,ac.currentTime+d);o.start();o.stop(ac.currentTime+d)
 }catch{}
}
function signal(t,v){
 if(t==='note')message(v)
 else if(t==='save')save()
 else if(t==='level')tone(890,.4)
 else if(t==='skill')tone(300,.4,'triangle')
 else if(t==='strike')tone(103,.14,'triangle')
 else if(t==='won'||t==='down'){tone(t==='won'?715:100,.8);outcome()}
}
const action=(op,s,klass='mini',disabled=false)=>'<button class="'+klass+'" data-op="'+op+'" '+(disabled?'disabled':'')+'>'+s+'</button>'
const btn=(op,s,disabled=false)=>action(op,s,'primary',disabled)
const cmds=(...a)=>'<div class="commands">'+a.join('')+'</div>'
const row=(left,right)=>'<div class="row"><div>'+left+'</div>'+right+'</div>'
const range=i=>i===6?'Treino solo':'Nv. '+zones[i].min+' – '+zones[i].max
const image=(h,extra='')=>'<img '+extra+' src="./art/'+h.art+'" alt="'+h.name+'">'
const metrics=(p)=>'<div class="metrics"><span>'+icon('coin')+p.coins+' ouro</span><span>'+icon('gem')+p.shards+' joias</span><span>'+icon('pot')+p.potions+' poções</span></div>'
function choose(h){
 save();current=h;r=new Run(load(h),signal);write('hero',h.id)
 $('.heroChip').innerHTML=image(h)+'<div>'+h.name.split(' ')[0]+' • Nv. '+r.p.level+'<small>Trocar herói</small></div>'
 el('avatar').src='./art/'+h.art
 set('heroName',h.name.split(' ')[0]);el('special').innerHTML=icon(r.r.icon)
}
function atlas(i){
 selected=i;const z=zones[i],p=r.p,lock=p.level<z.min
 $('.heroChip div').innerHTML=current.name.split(' ')[0]+' • Nv. '+p.level+'<small>Trocar herói</small>'
 set('preset',modes[visual.quality])
 for(const id of ['markers','mobileList'])el(id).innerHTML=zones.map((m,j)=>'<button data-op="area-'+j+'" aria-label="'+m.name+' • '+range(j)+'" aria-pressed="'+(i===j)+'" class="'+(id==='markers'?'mark ':'')+(p.level<m.min?'locked ':'')+(i===j?'active':'')+'" style="left:'+pos[j][0]+'%;top:'+pos[j][1]+'%"><b>'+(j===6?'♜':j+1)+'</b><span class="plate">'+(p.level<m.min?icon('padlock'):'')+m.name+'<small>'+range(j)+'</small></span></button>').join('')
 set('area',range(i)+'   /   '+z.biome);set('regionName',z.name)
 set('subtitle',lock?'Requer nível '+z.min+' • '+current.name+' está no nível '+p.level:i===6?'Muralhas, pátio e sala do trono contra a IA':i===0?'Praça segura, comerciantes e seis áreas de caça':z.boss+' • '+z.loot)
 el('play').disabled=lock&&!p.won&&!p.down
 el('play').innerHTML=icon('swords')+(p.won?'Ver vitória':p.down?'Retornar':i===p.zone&&p.total?'Continuar':i===6?'Treinar cerco':'Entrar no mapa')
}
function home(){save();entered=false;cancelAnimationFrame(raf);el('game').hidden=true;el('atlas').hidden=false;close();atlas(r.p.zone)}
function resetStick(){axis.x=axis.z=0;el('knob').style.transform=''}
function clearMove(){
 keys.clear()
 const stick=el('stick'),id=stickPointer;stickPointer=null;resetStick()
 if(id!==null&&stick.hasPointerCapture(id))stick.releasePointerCapture(id)
}
function close(){el('atlas').inert=el('game').inert=false;clearMove();el('mask').hidden=true;dialog='';scene?.meter.reset();last=performance.now();lastHud=-1}
function modal(id,title,body,wide=false,canClose=true){
 clearMove();el('atlas').inert=el('game').inert=true;dialog=id;const panel=el('panel')
 panel.className=wide?'wide':''
 panel.innerHTML='<div class="bar"><h2 id="dialogTitle">'+title+'</h2>'+(canClose?'<button class="close" data-op="close" aria-label="Fechar">'+icon('close')+'</button>':'')+'</div>'+body
 el('mask').hidden=false;panel.scrollTop=0;panel.focus({preventScroll:true})
}
function guide(){
 modal('help','Como jogar','<p>Escolha um herói e entre em Valen. Toque em <strong>Iniciar caça</strong> para ir ao campo recomendado, ou explore a pé a partir da fonte.</p><p>Toque no chão para andar ou use o direcional. Toque em uma criatura para atacá-la. <strong>Auto</strong> caça no ponto atual e usa poções abaixo de 37% de vida. Use a esquiva quando aparecer o círculo vermelho.</p><p>Abra o mapa local para encontrar portais, comerciantes e caçadas. A praça de Valen cura e protege. A bolsa guarda 12 peças e vende a de menor ganho ao encher. A forja mantém o reforço ao trocar uma peça.</p><p>Teclado • WASD ou setas, espaço para atacar, Q para especial, E para esquiva, R para poção, F para automático, T para alternar o alvo, M para mapa e Esc para pausa.</p><small>Campanha solo até o nível 450. Progresso salvo por herói neste navegador. Sair de uma caçada reinicia a contagem local. A arena e o cerco são treinos contra a IA.</small>'+cmds(btn('close','Entendi')))
}
function roster(){
 preview=current
 modal('roster','Escolha seu herói','<div class="split roster"><div id="heroInfo"></div><div><div class="bar"><input type="search" aria-label="Buscar herói" id="find" placeholder="Buscar entre 82 heróis"><select id="role" aria-label="Filtrar por classe"><option value="-1">Classes</option>'+roles.map((a,i)=>'<option value="'+i+'">'+a.name+'</option>').join('')+'</select></div><div id="deck"></div><p id="amount"></p></div></div>',true)
 const plain=v=>v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
 function filter(){
  const list=heroes.filter(h=>(+el('role').value<0||h.role===+el('role').value)&&plain(h.name+' '+h.faction+' '+h.edition).includes(plain(el('find').value.trim())))
  el('deck').innerHTML=list.map(h=>action('pick-'+heroes.indexOf(h),image(h,'loading="lazy"')+'<small>'+h.name.split(' ')[0]+'</small>','card')).join('')
  set('amount',list.length+' de 82 • '+(list.length?'Toque no retrato para ver a ficha.':'Tente outro nome.'))
  card(preview)
 }
 el('find').oninput=el('role').onchange=filter;filter()
}
function card(h){
 preview=h
 const a=roles[h.role],p=h===current?r.p:load(h),s=stats(p,h)
 el('heroInfo').innerHTML='<div class="portrait">'+image(h)+'<div><p class="micro">'+a.name+' • Nv. '+p.level+' • '+h.edition+'</p><h2>'+h.name+'</h2><small>'+h.title+'</small></div></div><div class="metrics"><span>'+icon('heart')+s.hp+'</span><span>'+icon('sword')+s.atk+'</span><span>'+icon('shield')+s.def+'</span></div><p>'+icon(a.icon)+' <strong>'+h.skill+'</strong><br>'+a.skill+'</p>'+cmds(btn('confirmHero','Selecionar '+h.name.split(' ')[0]))
 const im=$('.portrait img');im.onload=()=>im.classList.toggle('square',im.naturalWidth===im.naturalHeight)
 document.querySelectorAll('.card').forEach(c=>c.classList.toggle('current',c.dataset.op==='pick-'+heroes.indexOf(h)))
}
function localMap(cat=0,idx=0){
 const m=zones[selected],onMap=r.p.zone===selected
 mode=cat;chosen=idx
 if(!m.npcs.length&&cat===1)return
 const list=points(m).filter(p=>p.cat===cat),q=list[idx]||list[0]
 const hint=p=>cat===0?(selected===6?'Fase '+(p.i+1):'Nv. '+(p.level+(selected===3?(r.p.floor-1)*11:0)))+' • '+p.count+(p.monster_id==='wall'?' muralhas':' criaturas')+' • '+p.respawn_sec+' s':cat===1?'Serviço local':'A partir do nível '+p.level
 const locked=r.p.level<m.min||cat===2&&r.p.level<q.level||selected===6&&!cat&&idx>r.p.clears
 modal('quest',m.name+(selected===3?' • '+r.p.floor+'º andar':''),'<div class="split local"><div><canvas id="chart" width="740" height="740" aria-label="Mapa local de '+m.name+'"></canvas><small>'+m.size.width+' × '+m.size.height+' • '+(selected===0?'Verde indica a praça segura de 40 × 40. ':'')+(onMap?'Branco indica sua posição.':'')+'</small></div><div><div class="tabs">'+['Caça','Serviços','Portais'].map((t,i)=>i===1&&!m.npcs.length?'':action('cat-'+i,t,'tab '+(i===cat?'active':''))).join('')+'</div><p>'+m.intro+'</p><div id="pois">'+list.map(p=>action('pin-'+p.i,'<b>'+ (p.i+1)+'</b><span>'+p.name+'<small>'+hint(p)+'</small></span><small>'+p.x+', '+p.y+'</small>','point '+(p.i===idx?'highlight':''))).join('')+'</div>'+cmds(action('home','Continente','outlined'),btn('go',locked?'Bloqueado':cat===0?(selected===6?'Treinar':'Caçar aqui'):cat===1?'Visitar':'Atravessar',locked))+'</div></div>',true)
 const c=el('chart');chart(c,selected,cat,idx,r)
 const panel=el('pois'),item=$('.highlight')
 if(item)panel.scrollTop=item.offsetTop-panel.offsetTop-panel.clientHeight/2
 c.onclick=e=>{
  const b=c.getBoundingClientRect(),v=extent(selected,cat),x=v.x+(e.clientX-b.left)/b.width*v.size,y=v.y+(e.clientY-b.top)/b.height*v.size
  const d=p=>Math.hypot(p.x-x,p.y-y);const p=list.sort((a,b)=>d(a)-d(b))[0]
  if(d(p)<v.size*.082)localMap(cat,p.i)
 }
}
function graphics(){
 const tabs=(op,names,selected)=>'<div class="tabs choices">'+names.map((name,i)=>'<button class="tab '+(i===selected?'active':'')+'" aria-pressed="'+(i===selected)+'" data-op="'+op+'-'+i+'">'+name+'</button>').join('')+'</div>'
 const info=['Maior nitidez, texturas detalhadas e todos os efeitos de luz.','Ajusta a resolução durante a partida conforme o desempenho.','Menos partículas e resolução reduzida para economizar bateria.'][visual.quality]
 modal('graphics','Gráficos e câmera','<p class="micro">Qualidade</p>'+tabs('quality',modes,visual.quality)+'<p>'+info+'</p><p class="micro">Distância da câmera</p>'+tabs('zoom',levels,visual.zoom)+row('Contador de FPS'+(scene?'<small>'+(scene.webgl?'WebGL 2':'Projeção 2D')+'</small>':''),action('fps',visual.showFPS?'Ligado':'Desligado'))+cmds(btn('close',entered?'Voltar ao jogo':'Pronto')))
}
function pause(){
 modal('pause','Jogo pausado','<p>'+current.name+' • Nível '+r.p.level+'<br>'+r.zone.name+' • '+Math.round(r.x)+', '+Math.round(r.z)+'</p>'+metrics(r.p)+cmds(btn('close','Continuar'),action('quest','Mapa local'))+cmds(action('graphics',icon('settings')+' Gráficos • '+modes[visual.quality]))+cmds(action('home','Continente'),action('town','Voltar a Valen'))+cmds(action('help','Guia'),action('audio',muted?'Ativar som':'Desativar som'),action('full','Tela cheia'))+'<p>Progresso salvo neste navegador. Cada herói tem sua própria jornada.</p>')
}
function attributesUI(){
 const p=r.p,s=r.s
 modal('stats',current.name,'<p class="micro">'+r.r.name+' • Nv. '+p.level+' • '+(p.level===450?'Máximo':p.xp+' / '+need(p.level)+' XP')+'</p><p>'+current.faction+' • “'+current.motto+'”</p><div class="metrics"><span>'+icon('heart')+s.hp+'</span><span>'+icon('sword')+s.atk+'</span><span>'+icon('shield')+s.def+'</span><span>Crítico '+Math.round(s.crit*100)+'%</span></div><h3>'+s.points+' pontos disponíveis</h3>'+attributes.map((a,i)=>row(a+' • '+(p.talent[i]+current.trait[i])+'<small>'+['Ataque físico','Crítico e velocidade','Vida máxima','Mana e dano especial'][i]+'</small>',action('spend-'+i,'+1','mini',!s.points))).join('')+'<p><strong>'+current.skill+'</strong> • 20 MP<br>'+r.r.skill+'</p><small>'+p.total+' vitórias • '+p.resets+' renascimentos • '+p.master+' grandes renascimentos</small>'+cmds(action('even','Distribuir pontos','outlined',!s.points),p.level===450?btn('reset','Renascer'):btn('close','Pronto')))
}
function items(){
 const p=r.p,names=[r.r.weapon,'Armadura','Asas']
 const a=p.gear.map((n,i)=>{
  const f=p.forge[i],[g,j]=cost(f)
  return row(names[i]+' +'+f+'<small>'+(n?'Poder base '+n:'Complete o 7º andar da torre')+'</small>',!n?'':f>=9?'Máx.':action('upgrade-'+i,icon('gem')+j+' · '+g+' ouro','mini',p.coins<g||p.shards<j))
 }).join('')
 const b=[...p.bag].reverse().map(o=>row(names[o.slot]+' • '+tier[o.rarity]+'<small>Poder '+o.power+' • '+zones[o.zone].name+'</small>',action('equip-'+o.id,'Equipar','mini',o.power<=p.gear[o.slot])+action('sell-'+o.id,'Vender'))).join('')
 modal('items','Bolsa e forja',metrics(p)+'<p>Use joias e ouro para reforçar cada posição até +9. O reforço continua quando você troca de peça.</p>'+a+cmds(action('buy','Poção • 18 ouro','mini',p.coins<18||p.potions>=99),action('bestgear','Equipar melhores','mini',!p.bag.some(o=>o.power>p.gear[o.slot])))+'<h3>Itens • '+p.bag.length+' / 12</h3>'+(b||'<p>Derrote monstros para obter novas peças.</p>'))
}
function service(n){
 const p=r.p
 if(n.id==='duel'){r.travel(0,zones[0].spots.length);close();return}
 if(['blacksmith','alchemist','artisan'].includes(n.id)){items();return}
 modal('shop',n.name,metrics(p)+(n.id==='vault'?'<p>Saldo guardado • '+p.bank+' ouro</p>'+cmds(action('deposit','Guardar tudo','outlined',!p.coins),action('withdraw','Retirar tudo','outlined',!p.bank)):n.id==='stable'?'<p>O cavalo aumenta sua velocidade de deslocamento.</p>'+cmds(btn('mount',p.mount?'Montaria equipada':'Adquirir • 100 ouro',p.mount||p.coins<100)):'<p>Pergaminho arcano • Aumenta o multiplicador da habilidade especial em 0,35.</p>'+cmds(btn('magic',p.magic?'Aprendido':'Aprender • 80 ouro',p.magic||p.coins<80))))
}
function outcome(){
 const p=r.p
 if(p.down)modal('down','Você caiu','<p>Seu ouro e seus equipamentos estão seguros. Retorne ao ponto de caça com vida e mana cheias.</p>'+cmds(btn('revive','Tentar de novo'),action('town','Praça segura')),false,false)
 else{
 const art=['brasa-de-arven',null,null,null,'aurora-glacial','asa-do-abismo'][p.zone]
 modal('won','Vitória em '+r.zone.name,(art&&!r.site.duel?'<img style="width:120px;display:block;margin:auto;border-radius:50%" src="./art/izzy-dragao-'+art+'.webp" alt="">':'')+'<h3>'+r.bossName+' foi derrotado.</h3><p>Você ganhou 3 joias e uma peça de equipamento.'+(p.zone===3&&p.floor===7?' As asas de névoa foram equipadas.':'')+'</p>'+metrics(p)+cmds(btn('next',p.zone===3&&p.floor<7?'Subir ao '+(p.floor+1)+'º andar':p.zone===6&&p.spot<2?'Avançar no cerco':'Continuar'),action('town','Voltar a Valen')),false,false)
 }
}

async function loadScene(){
 if(!scene){const {makeScene}=await import('./scene.mjs');scene=await makeScene(el('world'),el('labels'),visual,message)}
}
function rift(login=false,error=false){
 const intro='<img class="riftPortrait" src="./art/izzy-dragao-brasa-de-arven.webp" alt=""><p>Enfrente um dragão com outros jogadores. Todos atacam o mesmo chefe e cada rodada dura cinco minutos.</p><p>Escolha um golpe a cada três segundos. O especial recarrega em quatro turnos. Quando o dragão atacar, use <strong>Rebater</strong> para causar 132 de dano.</p><small>O placar mostra o herói e o dano. A batalha usa atributos iguais para todos e preserva sua campanha solo.</small>'
 const valen='<a class="coop-link" href="/valen.html">Caçada cooperativa da Sentinela de Valen</a>'
 const actionBar=login?'<div class="commands"><a class="primary" href="/signin-with-chatgpt?return_to=%2Findex.html%3Frift%3D1" target="_top">Entrar com ChatGPT</a></div>':cmds(btn('raidStart',error?'Tentar de novo':'Entrar com '+current.name.split(' ')[0]))
 modal('rift','Fenda online',intro+(error?'<p>Sem resposta do servidor. Você pode continuar a campanha solo.</p>':'')+actionBar+valen)
}
async function raidStart(){
 if(online||loading)return
 save();loading=true
 const button=$('[data-op="raidStart"]')
 if(button){button.disabled=true;button.textContent='Conectando…'}
 const timeout=new AbortController(),timer=setTimeout(()=>timeout.abort(),9500)
 try{
  const {fetchState,launch}=await import('./rift.mjs')
  const [initial]=await Promise.all([fetchState(null,timeout.signal),loadScene()])
  if(dialog!=='rift')return
  close();online=true
  launch({scene,initial,hero:current,tone,leave(login){online=false;home();if(login)rift(true)}})
 }catch(error){
  online=false
  if(dialog==='rift')rift(error.message==='401',error.message!=='401')
  else if(!dialog){home();rift(false,true)}
 }finally{clearTimeout(timer);loading=false}
}
async function enter(after){
 if(loading)return
 loading=true;el('play').disabled=true;el('play').setAttribute('aria-busy','true');el('play').textContent='Carregando…'
 try{
  await loadScene()
  entered=true;el('game').hidden=false;el('atlas').hidden=true;close();save();clearTimeout(timer);el('toast').classList.remove('show')
  cancelAnimationFrame(raf);lastHud=-1;frame(performance.now())
  if(r.p.down||r.p.won)outcome()
  else if(after)after()
  else if(r.inTown)message('Praça segura • Toque em Iniciar caça para sair')
 }catch(err){console.error(err);home();message('Não foi possível carregar o cenário. Tente novamente.')}
 finally{loading=false;el('play').removeAttribute('aria-busy');if(!entered)atlas(selected)}
}
function visit(z,k=-1){
 if(r.p.down||r.p.won){enter();return false}
 if(!r.travel(z,k)){message('Destino bloqueado por nível ou fase.');return false}
 enter();return true
}
function go(){
 const m=zones[selected]
 if(r.p.down||r.p.won){enter();return}
 if(mode===0)visit(selected,chosen)
 if(mode===1){
  const npc=m.npcs[chosen]
  if(r.travel(0)){r.x=npc.x;r.z=npc.y+1.7;enter(()=>service(npc))}
 }
 if(mode===2){
  const g=m.portals[chosen]
  if(!r.travel(selected))return
  r.x=g.from.x;r.z=g.from.y
  if(r.teleport(g))enter()
 }
}
function sticky(fn){const top=el('panel').scrollTop;fn();el('panel').scrollTop=top}
function runOp(key){
 const [op,id]=key.split('-'),i=Number(id),p=r.p
 if(online||loading&&op!=='close')return
 if(op!=='audio')tone(492,.07)
 switch(op){
 case 'close': if(dialog==='down'||dialog==='won')return;close();break
 case 'audio':muted=!muted;write('muted',String(muted));audioButton();tone(693,.3);if(dialog==='pause')pause();break
 case 'full':try{const s=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();s.catch(()=>message('Tela cheia indisponível neste navegador.'))}catch{message('Tela cheia indisponível neste navegador.')}break
 case 'help':guide();break
 case 'rift':rift();break
 case 'raidStart':raidStart();break
 case 'graphics':graphics();break
 case 'quality':case 'zoom':case 'fps':
  if(op==='fps')visual.showFPS=!visual.showFPS
  else if([0,1,2].includes(i))visual[op]=i
  write('graphics',JSON.stringify(visual));set('preset',modes[visual.quality]);graphics();break
 case 'area':atlas(i);break
 case 'roster':roster();break
 case 'pick':card(heroes[i]);break
 case 'confirmHero':if(preview!==current)choose(preview);home();break
 case 'play':if(selected===p.zone||p.down||p.won)enter();else if(selected===6)visit(6,0);else visit(selected);break
 case 'quest':if(entered)selected=p.zone;localMap(0,selected===p.zone&&p.spot>=0&&p.spot<r.zone.spots.length?p.spot:0);break
 case 'cat':localMap(i);break
 case 'pin':sticky(()=>localMap(mode,i));break
 case 'go':go();break
 case 'home':home();break
 case 'journey':if(r.site){if(r.site.duel||p.zone===6)r.action('auto');else localMapAt()}else if(p.zone===6)visit(6,Math.min(2,p.clears));else if(p.zone===0&&p.level>=50)visit(...best(p));else visit(p.zone,Math.max(0,r.zone.spots.findLastIndex(t=>t.level<=p.level)));break
 case 'pause':pause();break
 case 'stats':attributesUI();break
 case 'spend':r.spend(i);sticky(attributesUI);break
 case 'even':while(r.s.points)r.spend((r.s.points-1)%4);attributesUI();break
 case 'reset':modal('reset','Renascer?','<p>Retorne ao nível 1 com atributos reiniciados. Você mantém as peças, ouro, habilidades adquiridas e recebe um bônus permanente. A cada dez renascimentos, ganhe um grande renascimento.</p>'+cmds(action('stats','Cancelar'),btn('prestige','Confirmar')));break
 case 'prestige':r.prestige();close();break
 case 'items':items();break
 case 'buy':r.buy();sticky(items);break
 case 'equip':case 'sell':r.item(i,op==='sell');sticky(items);break
 case 'bestgear':for(const b of [...p.bag].sort((a,b)=>b.power-a.power))if(p.gear[b.slot]<b.power)r.item(b.id);items();break
 case 'upgrade':r.upgrade(i);sticky(items);break
 case 'deposit':p.bank+=p.coins;p.coins=0;save();service(zones[0].npcs[1]);break
 case 'withdraw':p.coins+=p.bank;p.bank=0;save();service(zones[0].npcs[1]);break
 case 'mount':case 'magic':{let price=op==='mount'?100:80;if(!p[op]&&p.coins>=price){p.coins-=price;p[op]=true;r.refresh();save();close();message(op==='mount'?'Montaria equipada':'Pergaminho aprendido')}break}
 case 'next':r.advance();close();break
 case 'revive':r.revive();close();break
 case 'town':if(p.down)r.revive();r.travel(0);close();break
 case 'target':{
  if(!entered||dialog||r.inTown)break
  const target=nextTarget(r.enemies,r.target,r)
  if(target){r.queue=false;r.lock(target);hud()}else message('Nenhum inimigo próximo.')
  break
 }
 case 'dash':case 'pot':case 'skill':case 'auto':case 'attack':
  if(!r.site&&['auto','attack','skill'].includes(op)){runOp('journey');if(r.site)r.action(op,axis);break}
  if(!r.action(op,direction()))message(op==='pot'?(p.potions?'Vida cheia ou poção em recarga':'Compre poções na bolsa'):op==='skill'&&p.mp<20?'Mana insuficiente':'Em recarga')
  break
 }
}
function localMapAt(){selected=r.p.zone;localMap()}
function audioButton(){const b=$('[data-op="audio"]');b.innerHTML=icon(muted?'mute':'sound');b.setAttribute('aria-label',muted?'Ativar som':'Silenciar')}
function hud(){
 el('fps').hidden=!visual.showFPS
 if(visual.showFPS)set('fps',(scene.meter.fps||'…')+' FPS • '+(scene.webgl?'3D':'2D'))
 const p=r.p,s=r.s
 set('level',p.level);set('health',Math.ceil(p.hp)+' / '+s.hp);set('mana',Math.floor(p.mp)+' / '+s.mp)
 el('hp').style.width=p.hp/s.hp*100+'%';el('mp').style.width=p.mp/s.mp*100+'%';$('#xpbar i').style.width=(p.level===450?1:p.xp/need(p.level))*100+'%'
 set('mapname',r.zone.name+(p.zone===3?' • '+p.floor+'º':''))
 const a=r.site,b=r.enemies.find(e=>e.boss)
 set('goal',r.inTown?'Praça segura':b?'Derrote o chefe':a?a.name+' • '+p.kills+' / '+r.goal+(r.pending.length&&!r.enemies.length?' • '+Math.ceil(r.pending[0]-r.time)+' s':''):'Explorar • Abrir mapa')
 const t=b||r.target
 el('boss').hidden=!t
 if(t){set('bossname',(b?'Chefe • ':'Alvo • ')+t.name);el('bhp').style.width=clamp(t.hp/t.max,0,1)*100+'%'}
 el('target').hidden=r.inTown||!r.enemies.some(e=>e.hp>0)
 el('points').hidden=!s.points;set('points',s.points);el('drops').hidden=!p.bag.length;set('drops',p.bag.length)
 set('count','× '+p.potions)
 for(let k of ['pot','skill','dash'])set(k+'CD',r.cd[k]>0?Math.ceil(r.cd[k])+'s':'')
 el('auto').setAttribute('aria-pressed',r.auto);set('hunt',r.auto?'Auto ON':'Auto')
 el('journey').hidden=!!a;set('journey',p.zone===6?'Iniciar cerco':'Iniciar caça')
 chart(el('radar'),p.zone,0,0,r,true);set('coord',Math.floor(r.x)+' , '+Math.floor(r.z))
}
function direction(){
 if(!keys.size)return axis
 return {x:Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft')),z:Number(keys.has('s')||keys.has('arrowdown'))-Number(keys.has('w')||keys.has('arrowup'))}
}
function frame(now){
 if(!entered)return
 const dt=Math.min(.14,Math.max(0,(now-last)/1000));last=now
 if(!dialog){
  const a=direction()
  let t=dt
  while(t>.0001){const step=Math.min(t,.0333);r.step(step,a);t-=step}
  scene.render(r,now)
  if(now-lastHud>85||lastHud<0){hud();lastHud=now}
 }
 raf=requestAnimationFrame(frame)
}
function tap(e){
 if(!scene||dialog||online||!entered)return
 const x=e.clientX,y=e.clientY
 const loc=scene.world(x,y)
 for(const n of r.zone.npcs){
  const [u,v]=scene.point(n.x,n.y,1.45)
  if(Math.abs(x-u)<48&&Math.abs(y-v)<49){r.x=n.x;r.z=n.y+1.6;r.target=null;r.dest=null;service(n);return}
 }
 const d=t=>{const [u,v]=scene.point(t.x,t.z,1.1);return Math.hypot(x-u,y-v)}
 const near=[...r.enemies].sort((a,b)=>d(a)-d(b))[0]
 if(near&&d(near)<42){r.lock(near);return}
 const wall=r.enemies.find(t=>t.wall&&Math.abs(loc.x-t.x)<3.88&&loc.z>=t.z-3.15&&loc.z<=t.z+.84)
 if(wall){r.lock(wall);return}
 r.move(loc.x,loc.z,true)
}
function handleStick(e){
 const b=stick.getBoundingClientRect()
 const v=stickVector(e.clientX-b.left-b.width/2,e.clientY-b.top-b.height/2,b.width*.33)
 axis.x=v.x;axis.z=v.z
 el('knob').style.transform='translate('+v.knobX+'px,'+v.knobZ+'px)'
}
const stick=el('stick')
stick.onpointerdown=e=>{
 if(stickPointer!==null||e.button!==0||!entered||dialog)return
 stick.setPointerCapture(e.pointerId);stickPointer=e.pointerId;handleStick(e)
}
stick.onpointermove=e=>{if(stickPointer===e.pointerId)handleStick(e)}
stick.onpointerup=stick.onpointercancel=stick.onlostpointercapture=e=>{
 if(stickPointer!==e.pointerId)return
 stickPointer=null;resetStick()
}
el('labels').onpointerdown=tap
document.addEventListener('keydown',e=>{
 const k=e.key.toLowerCase()
 if(k==='escape'){if(dialog)runOp('close');else if(entered)pause();return}
 if(!entered||dialog||e.repeat||k===' '&&e.target.matches('button:focus-visible'))return
 if(['a','s','d','w','arrowup','arrowright','arrowdown','arrowleft'].includes(k)){keys.add(k);e.preventDefault();return}
 const act={' ':'attack',q:'skill',e:'dash',r:'pot',f:'auto',t:'target',c:'stats',b:'items',m:'quest'}[k]
 if(act){e.preventDefault();runOp(act)}
})
document.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
document.addEventListener('click',e=>{const b=e.target.closest('[data-op]');if(b&&!b.disabled)runOp(b.dataset.op);else if(e.target===el('mask'))runOp('close')})
window.addEventListener('blur',clearMove)
document.addEventListener('visibilitychange',()=>{if(document.hidden&&entered){save();if(!dialog)pause()}})
window.addEventListener('pagehide',save)
for(let n of document.querySelectorAll('[data-icon]'))n.insertAdjacentHTML('afterbegin',icon(n.dataset.icon))
muted=read('muted')!=='false';audioButton()
choose(heroes.find(h=>h.id===read('hero'))||heroes[6]);atlas(r.p.zone)


if(new URLSearchParams(location.search).get('rift')==='1'){
 history.replaceState(null,'',location.pathname)
 rift();raidStart()
}
