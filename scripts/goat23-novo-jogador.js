// Pacote de Boas-Vindas de Izzy + Aurora dos Fundadores — só exibe o que o
// servidor devolve. Elegibilidade, contador, expiração e crédito são do
// servidor; o cliente nunca decide. Se a API falhar, o cartão some em
// silêncio e o jogo segue — nada aqui é obrigatório para jogar.
(function(){
  const box=document.getElementById("coiNovoJogador");
  if(!box) return;
  function token(){ try{ return localStorage.getItem("coi_game_token")||sessionStorage.getItem("coi_game_token")||""; }catch{ return ""; } }
  async function api(path,body){
    const t=token();
    if(!t) return null; const controller=new AbortController(); const timer=setTimeout(()=>controller.abort(),15000);
    try{
      const r=await fetch(path,{method:body?"POST":"GET",cache:"no-store",
        headers:{"Content-Type":"application/json",Authorization:"Bearer "+t},
        body:body?JSON.stringify(body):undefined,signal:controller.signal});
      if(!r.ok) return {error:true,status:r.status,message:(await r.json().catch(()=>({}))).error||("HTTP "+r.status)};
      const data=await r.json(); clearTimeout(timer); return data;
    }catch{ return null; }
  }
  function el(tag,cls,text){ const n=document.createElement(tag); if(cls) n.className=cls; if(text!=null) n.textContent=text; return n; }
  const STARTERS=[["soldado_basico","Darian Ferrovale — Sentinela do Primeiro Muro"],["arqueiro_comum","Lyria Falcobruma — Batedora de Folhavento"],["cavaleiro_iniciante","Torven Galopardo — Escudeiro da Aurora"],["curandeiro_aldeia","Elara Ervalume — Curadora do Vale Azul"]];
  let picked="soldado_basico";
  async function render(){
    const [welcome,founder]=await Promise.all([api("/api/welcome-package"),api("/api/founder-skin")]);
    if(!welcome&&!founder) return;
    box.innerHTML="";
    const card=el("section","coi-novo-jogador");
    card.appendChild(el("h2",null,"Pacote de Boas-Vindas de Izzy"));
    card.appendChild(el("p","coi-novo-sub","Grátis, para sempre. Nunca vendido — é o começo da sua jornada."));
    if(welcome){
      for(const s of (Array.isArray(welcome.stages)?welcome.stages:[])){
        const row=el("div","coi-novo-etapa");
        row.appendChild(el("strong",null,"Etapa "+s.stage+" — "+s.name));
        const reward=[];
        if(s.resources) reward.push(s.resources.food+" comida, "+s.resources.wood+" madeira, "+s.resources.stone+" pedra");
        if(s.gems) reward.push(s.gems+" gemas");
        if(s.accelerators) reward.push(s.accelerators.map(a=>a.quantity+"× "+a.itemId).join(", "));
        if(s.heroFragments) reward.push(s.heroFragments+" fragmentos do herói inicial");
        if(s.heroChoice) reward.push("escolha 1 herói inicial");
        row.appendChild(el("span","coi-novo-recompensa",reward.join(" · ")||"—"));
        const btn=el("button","coi-novo-btn",s.claimed?"Resgatado ✓":"Resgatar");
        btn.disabled=!!s.claimed;
        btn.addEventListener("click",async()=>{
          btn.disabled=true;
          const body={stage:s.stage};
          if(s.stage===1) body.heroKey=picked;
          const res=await api("/api/welcome-package",body);
          if(res&&res.success){ await render(); }
          else{ btn.disabled=false; btn.textContent=(res&&res.message)||"Tente novamente"; }
        });
        row.appendChild(btn);
        if(s.stage===1&&!s.claimed){
          const pick=el("div","coi-novo-herois");
          for(const [key,label] of STARTERS){
            const lab=el("label","coi-novo-heroi");
            const radio=document.createElement("input");
            radio.type="radio"; radio.name="coiHeroInicial"; radio.value=key; radio.checked=key===picked;
            radio.addEventListener("change",()=>{ picked=key; });
            lab.appendChild(radio); lab.appendChild(document.createTextNode(label));
            pick.appendChild(lab);
          }
          row.appendChild(pick);
        }
        card.appendChild(row);
      }
    }
    if(founder){
      const f=el("div","coi-novo-fundador");
      f.appendChild(el("strong",null,"Aurora dos Fundadores"));
      if(founder.grant){
        f.appendChild(el("span",null,"Selo Pioneiro de Izzy nº "+founder.grant.serial+" — "+(founder.grant.active?("ativa por mais "+founder.grant.daysLeft+" dias"): "expirada; o selo fica para sempre")));
      }else if(typeof founder.remaining==="number"&&founder.remaining>0){
        const btn=el("button","coi-novo-btn","Resgatar a Aurora dos Fundadores");
        btn.addEventListener("click",async()=>{
          btn.disabled=true;
          const res=await api("/api/founder-skin",{});
          if(res&&res.success){ await render(); }
          else{ btn.disabled=false; btn.textContent=(res&&res.message)||"Tente novamente"; }
        });
        f.appendChild(el("span",null,founder.granted+"/300 fundadores — pele premium por 30 dias, selo para sempre."));
        f.appendChild(btn);
      }else{
        f.appendChild(el("span",null,"Os 300 fundadores já foram completados."));
      }
      card.appendChild(f);
    }
    box.appendChild(card);
  }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",render);
  else render();
window.addEventListener("coi:kingdom-render",()=>{if(!box.hasChildNodes())render();});
})();
