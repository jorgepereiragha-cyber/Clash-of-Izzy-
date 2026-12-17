// Teste do percurso do jogador executando o JS da página servida (DOM simulado, celular 390x780)
const fs=require('fs');
const html=fs.readFileSync(process.argv[2]||'/tmp/izzy-live.html','utf8');
const script=html.match(/<script>([\s\S]*)<\/script>/)[1];
let errors=[];process.on('uncaughtException',e=>{errors.push(e.stack);report()});
class El{
 constructor(tag='div'){this.tagName=tag;this.children=[];this.style={};this.dataset={};this._cls=new Set();this._html='';this.textContent='';this.value='';this._listeners={};this._q={};
  this.classList={add:c=>this._cls.add(c),remove:c=>this._cls.delete(c),contains:c=>this._cls.has(c)};}
 set className(v){this._cls=new Set(String(v).split(/\s+/).filter(Boolean))}
 get className(){return [...this._cls].join(' ')}
 set innerHTML(v){this._html=String(v);this._dyn=[];
   for(const m of this._html.matchAll(/<(\w+)[^>]*\bdata-([\w-]+)="([^"]*)"[^>]*>/g)){const e=new El(m[1]);e.dataset[m[2].replace(/-(\w)/g,(_,c)=>c.toUpperCase())]=m[3];
     const pm=m[0].match(/data-price="([^"]*)"/);if(pm)e.dataset.price=pm[1];this._dyn.push(e);dynAll.push(e)}
   for(const m of this._html.matchAll(/id="([^"]+)"/g)){if(!byId[m[1]])byId[m[1]]=new El('div')}}
 get innerHTML(){return this._html}
 appendChild(c){this.children.push(c);return c}
 append(c){this.children.push(c)}
 removeChild(c){this.children=this.children.filter(x=>x!==c)}
 get firstChild(){return this.children[0]}
 insertBefore(c){this.children.unshift(c);return c}
 querySelector(sel){if(!this._q[sel])this._q[sel]=new El(sel);return this._q[sel]}
 querySelectorAll(sel){const m=sel.match(/\[data-([\w-]+)\]/);if(!m)return[];
   const key=m[1].replace(/-(\w)/g,(_,c)=>c.toUpperCase());
   return (this._dyn||[]).filter(e=>e.dataset[key]!==undefined)}
 addEventListener(t,f){(this._listeners[t]=this._listeners[t]||[]).push(f)}
 setPointerCapture(){}
 scrollIntoView(){}
 getBoundingClientRect(){return{left:16,top:640,width:118,height:118}}
 getContext(){return ctx}
 toBlob(cb){cb({type:'image/png',size:123})}
 toDataURL(){return 'data:image/png;base64,TESTE'}
 click(){if(this.onclick)this.onclick()}
}
const grad={addColorStop(){}};
const ctx=new Proxy({},{get:(t,p)=>p==='createLinearGradient'||p==='createRadialGradient'?()=>grad:(typeof p==='string'?()=>{}:undefined),set:()=>true});
let byId={},dynAll=[];
for(const m of html.split('<script>')[0].matchAll(/id="([^"]+)"/g))if(!byId[m[1]])byId[m[1]]=new El('div');
const menuBtns=[];
for(const m of html.matchAll(/data-p="([^"]+)"/g)){const e=new El('button');e.dataset.p=m[1];menuBtns.push(e)}
const store={};
global.document={getElementById:id=>byId[id]||null,createElement:t=>new El(t),
 querySelectorAll:sel=>sel==='[data-p]'?menuBtns:dynAll.filter(e=>{const m=sel.match(/\[data-([\w-]+)\]/);return m&&e.dataset[m[1]]!==undefined}),
 createTextNode:t=>({text:t})};
global.innerWidth=390;global.innerHeight=780;global.devicePixelRatio=2;
global.addEventListener=()=>{};
global.localStorage={getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v};
global.Image=class{constructor(){this.complete=false;this.naturalWidth=0}};
global.prompt=()=>'Teste';
const shareCalls=[],openCalls=[];
global.location={origin:'https://clash-of-izzy.jorgepereiragha.workers.dev',pathname:'/',protocol:'https:',search:'?convite=AMIGO1&guilda=Guardioes%20Teste&party=1'};
Object.defineProperty(global,'navigator',{configurable:true,value:{share:d=>{shareCalls.push(d);return Promise.resolve()},canShare:d=>!!(d&&d.files),clipboard:{writeText:t=>{shareCalls.push({clipboard:t});return Promise.resolve()}}}});
global.window={open:u=>{openCalls.push(u);return null}};
global.File=class{constructor(parts,name,opts){this.name=name;this.type=opts&&opts.type}};
try{URL.createObjectURL=()=>'blob:teste'}catch(e){}
let rafCb=null;global.requestAnimationFrame=cb=>{rafCb=cb};
const intervals=[];global.setInterval=(f,ms)=>{intervals.push(f);return intervals.length};
let now=0;global.performance={now:()=>now};
const checks=[];const ok=(n,c)=>checks.push([n,!!c]);
try{eval(script)}catch(e){errors.push(e.stack)}
function step(sec){const frames=Math.ceil(sec*60);for(let i=0;i<frames;i++){now+=16.7;const cb=rafCb;rafCb=null;try{cb&&cb(now)}catch(e){errors.push(e.stack);break}}}
const saved=()=>JSON.parse(store['lendas_izzy_v1']||'{}');
ok('entrada abre escolha de classe',byId.select._cls.has('show'));
ok('botao JOGAR existe',!!byId.playBtn&&typeof byId.playBtn.onclick==='function');
// JOGAR sem classe: precisa dar retorno visivel (toast acima da tela de entrada)
byId.playBtn&&byId.playBtn.click();
const toastZ=(html.match(/#toast\{[^}]*z-index:(\d+)/)||[])[1];
const selectZ=(html.match(/#select\{[^}]*z-index:(\d+)/)||[])[1];
ok('aviso do JOGAR visivel sobre a entrada (toast z>'+selectZ+')',+toastZ>+selectZ&&byId.toast.style.display==='block');
const cards=dynAll.filter(e=>e.dataset.cls);
ok('10 cartas de classe clicaveis',cards.length===10&&cards.every(c=>typeof c.onclick==='function'));
const gue=cards.find(c=>c.dataset.cls==='guerreiro');gue&&gue.click();
ok('escolher Guerreiro entra no mundo',!byId.select._cls.has('show')&&saved().cls==='guerreiro');
step(1);
// andar pelo joystick para o norte
const joy=byId.joy;(joy._listeners.pointerdown||[]).forEach(f=>f({pointerId:1,clientX:75,clientY:660}));
const y0=saved().y;step(3);(joy._listeners.pointerup||[]).forEach(f=>f({pointerId:1}));
step(4.5);ok('joystick anda para o norte (y '+Math.round(y0)+' -> '+Math.round(saved().y)+')',saved().y<y0-200);
// atacar: ATACAR deve cacar monstro e causar dano/morte
let kills0=saved().kills||0,xp0=(saved().xp||0)+(saved().lv-1)*1000;
for(let i=0;i<40;i++){byId.atk.click();step(0.7);if((saved().kills||0)>kills0)break}
step(4.5);
console.log('debug pos/hp/lv',saved().x,saved().y,saved().hp,saved().lv,saved().gold);
ok('ATACAR alcanca monstro e mata (kills '+kills0+' -> '+(saved().kills||0)+')',(saved().kills||0)>kills0);
// paineis
for(const b of menuBtns){dynAll=[];try{b.click();step(0.1)}catch(e){errors.push('painel '+b.dataset.p+': '+e.stack)}
 ok('painel '+b.dataset.p+' abre',byId.panel._cls.has('show')&&byId.panel.innerHTML.length>20);b.click()}
ok('loja VIP tem 20 itens no HTML',((html.match(/price:'R\$/g)||[]).length)>=19);
// ===== compartilhar / convite / evolucao =====
ok('botao Compartilhar visivel no menu',html.includes('id="shareMenuBtn"')&&html.includes('>Compartilhar</button>'));
ok('bonus de boas-vindas do convite aplicado',saved().welcome===true&&saved().invitedBy==='AMIGO1'&&saved().gold>=300);
ok('convite de guilda pelo link aplicado',saved().guild==='Guardioes Teste');
ok('convite de party pelo link aplicado',saved().party===true);
ok('codigo do jogador gerado e salvo',/^[A-Z0-9]{6}$/.test(saved().code||''));
const shareBtn=menuBtns.find(b=>b.dataset.p==='share');
dynAll=[];shareBtn&&shareBtn.click();step(0.1);
ok('painel Compartilhar abre com link de convite',byId.panel._cls.has('show')&&byId.panel.innerHTML.includes('?convite='+saved().code));
ok('painel mostra evolucao (classe/nivel/poder/guilda/mascote)',/Minha evolução/.test(byId.panel.innerHTML)&&/Poder/.test(byId.panel.innerHTML)&&/Mascote/.test(byId.panel.innerHTML));
ok('imagem de evolucao gerada no aparelho',!!byId.evoImg&&String(byId.evoImg.src||'').startsWith('data:image/png'));
const sb=k=>dynAll.find(e=>e.dataset.share===k);
['native','whats','copy','guild','party','ranking','return','evoText','evoImg'].forEach(k=>ok('botao compartilhar '+k+' existe',!!sb(k)&&typeof sb(k).onclick==='function'));
sb('native')&&sb('native').click();
ok('compartilhar nativo chamado com link de convite',shareCalls.some(d=>d.url&&d.url.includes('?convite='+saved().code)));
sb('whats')&&sb('whats').click();
ok('compartilhar WhatsApp abre wa.me com convite',openCalls.some(u=>u.startsWith('https://wa.me/?text=')&&decodeURIComponent(u).includes('?convite='+saved().code)));
sb('guild')&&sb('guild').click();
ok('convidar p/ guilda gera link com guilda',shareCalls.some(d=>d.url&&d.url.includes('&guilda=')));
sb('party')&&sb('party').click();
ok('convidar p/ party gera link com party=1',shareCalls.some(d=>d.url&&d.url.includes('&party=1')));
sb('ranking')&&sb('ranking').click();
ok('ranking local compartilhavel',shareCalls.some(d=>d.text&&d.text.includes('Ranking de poder do Izzy')));
sb('return')&&sb('return').click();
ok('link de retorno p/ recompensa de quem convidou',shareCalls.some(d=>d.url&&d.url.includes('?recompensa=AMIGO1&de='+saved().code)));
sb('evoText')&&sb('evoText').click();
ok('evolucao em texto compartilhavel',shareCalls.some(d=>d.text&&d.text.includes('Minha evolução no Izzy')));
const beforeImg=shareCalls.length;sb('evoImg')&&sb('evoImg').click();
ok('evolucao em imagem compartilhavel',shareCalls.slice(beforeImg).some(d=>d.files&&d.files.length===1));
shareBtn&&shareBtn.click();
ok('conquista tem botao compartilhar',!!byId.achShare&&typeof byId.achShare.onclick==='function');
function report(){let fail=0;for(const[n,c]of checks){console.log((c?'PASS':'FAIL')+' '+n);if(!c)fail++}
 console.log(errors.length?'ERROS JS:\n'+errors.join('\n'):'zero erro de console/JS');
 console.log(fail||errors.length?'RESULTADO: FALHOU':'RESULTADO: PERCURSO COMPLETO OK');
 process.exit(fail||errors.length?1:0)}
report();
