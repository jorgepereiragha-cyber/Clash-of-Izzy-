// Equipamentos persistentes: inventário e loadout são validados pelo Worker.
(() => {
  const API="/api";
  let token=null,state=null,selected="iron_sword",selectedHeroId=null,busy=false,searchFocusApplied=false,lastSummonResults=[];
  function readEquipmentToken() {
    // A blocked localStorage must not hide a valid sessionStorage token.
    for (const getStorage of [() => window.localStorage, () => window.sessionStorage]) {
      try { const saved=getStorage().getItem("coi_game_token"); if (saved) return saved; }
      catch {}
    }
    return "";
  }
    const SUMMON_PENDING_KEY="coi_hero_summon_pending";
    const SUMMON_UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const summonPending=new Map();
    function readSummonPending(){
      try{
        const raw=JSON.parse(window.sessionStorage.getItem(SUMMON_PENDING_KEY)||"null");
        if(raw&&typeof raw==="object"){
          // Preserve attempts created by an older build with a single slot.
          const candidates=raw.requestId?{[raw.quantity]:raw.requestId}:raw;
          return new Map([1,10].filter(q=>SUMMON_UUID_RE.test(candidates[q]||"")).map(q=>[q,candidates[q]]));
        }
        return new Map();
      }catch{return new Map(summonPending);}
    }
    function saveSummonPending(pending){
      summonPending.clear();
      for(const [quantity,id] of pending)summonPending.set(quantity,id);
      try{window.sessionStorage.setItem(SUMMON_PENDING_KEY,JSON.stringify(Object.fromEntries(pending)));}catch{}
    }
    function summonRequestId(quantity){
      const pending=readSummonPending();
      if(pending.has(quantity))return pending.get(quantity);
      const id=crypto.randomUUID();
      pending.set(quantity,id);
      saveSummonPending(pending);
      return id;
    }
    function clearSummonPending(action){
      const pending=readSummonPending();
      if(pending.get(action.quantity)!==action.requestId)return;
      pending.delete(action.quantity);
      saveSummonPending(pending);
    }
    function isAmbiguousSummonError(error){
      if(error instanceof TypeError)return true;
      if(error&&error.name==="AbortError")return true;
      const status=Number(error&&error.status);
      if(Number.isFinite(status))return status>=500;
      return true;
    }
    const requestedSkinSearch=new URLSearchParams(location.search).get("search")||"";
  const normalizeSearch=value=>String(value||"").normalize("NFKD").replace(/[\p{M}]/gu,"").toLocaleLowerCase("pt-BR");
  const $=id=>document.getElementById(id);
  const fmt=value=>Number(value||0).toLocaleString("pt-BR");
  const labels={defense:"Defesa",health:"Vida",attack:"Ataque",resourceBonus:"Produção",critical:"Acerto crítico",march:"Velocidade de marcha"};
  function formatGearStat(key,value){
    const number=Number(value)||0;
    if(key==="attack"||key==="defense")return (number/10).toFixed(1)+"%";
    if(key==="health")return (number/25).toFixed(1)+"%";
    return number.toFixed(2).replace(/\.?0+$/,"")+"%";
  }
  const slotLabels={weapon:"Arma",helmet:"Capacete",armor:"Armadura",boots:"Botas",accessory:"Acessório"};
  const legendaryArtIds=new Set(["mjolnir_fragment","coroa_izzy","aegis_asgard","asgardian_greaves","valkyrie_charm"]);
  function legendaryArt(item){
    if(!legendaryArtIds.has(item?.id)||item.rarity!=="lendario")return null;
    const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg"),art=document.createElementNS(ns,"use");
    svg.classList.add("legendary-gear-art");svg.setAttribute("viewBox","0 0 96 96");
    svg.setAttribute("aria-hidden","true");svg.setAttribute("focusable","false");
    art.setAttribute("href","/assets/art/eldoria/legendary-forge.svg#"+item.id);svg.append(art);
    return svg;
  }

  // Arte própria por peça: silhueta do slot na cor da raridade (lendárias usam a arte oficial).
  function gearArt(item){
    const legendary=legendaryArt(item);if(legendary)return legendary;
    const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");
    svg.classList.add("legendary-gear-art","gear-art");svg.setAttribute("viewBox","0 0 96 96");
    svg.setAttribute("aria-hidden","true");svg.setAttribute("focusable","false");
    const color=rarityColors[item?.rarity]||"#c8a56a";
    const shapes={weapon:"M62 8 L76 22 L40 58 L28 50 Z M26 52 L44 70 L36 78 L18 60 Z",
      helmet:"M22 62 C22 34 34 20 48 20 C62 20 74 34 74 62 L66 62 C66 44 58 34 48 34 C38 34 30 44 30 62 Z M20 66 L76 66 L76 74 L20 74 Z",
      armor:"M34 16 L48 24 L62 16 L72 34 L64 42 L64 80 L32 80 L32 42 L24 34 Z",
      boots:"M30 14 L46 14 L46 56 L70 66 L70 80 L30 80 Z M52 14 L64 14 L64 50 L80 60 L80 72 L64 72 L64 62 L52 56 Z",
      accessory:"M48 14 L66 40 L48 82 L30 40 Z M30 40 L66 40 L48 54 Z"};
    const path=document.createElementNS(ns,"path");
    path.setAttribute("d",shapes[item?.slot]||shapes.accessory);
    path.setAttribute("fill",color);path.setAttribute("fill-opacity","0.85");
    path.setAttribute("stroke","#f5d58a");path.setAttribute("stroke-width","2");
    svg.append(path);return svg;
  }
  function gearPercentLine(base){
    return Object.entries(base||{}).map(([key,value])=>(labels[key]||key)+" +"+formatGearStat(key,value)).join(" · ");
  }
  const rarityLabels={comum:"Comum · Verde",raro:"Raro · Azul",epico:"Épico · Roxo",lendario:"Lendário · Dourado"};
  const rarityColors={comum:"#3fae5a",raro:"#3f8cff",epico:"#9b4dff",lendario:"#f5b301"};
  const summonRarityLabels=Object.freeze({white:"Comum",blue:"Raro",purple:"Épico",gold:"Lendário dourado"});
  function setStatus(message,error=false){
    const node=$("equipment-status");
    if(node){node.textContent=message;node.style.color=error?"#ffb4a9":"#f5d58a";}
  }
  async function request(path,options={}){
    const response=await fetch(API+path,{...options,headers:{...(options.headers||{}),...(token?{Authorization:"Bearer "+token}:{})}});
    const data=await response.json().catch(()=>({}));
    if(!response.ok){
      const error=new Error(data.error||"Falha ao sincronizar equipamentos.");
      error.status=response.status;
      throw error;
    }
    return data;
  }
  function renderForge(){
    const research=state?.equipmentResearch||[],levels=new Map(research.map(item=>[item.id,Number(item.level)||0]));
    const academy=Number((state?.buildings||[]).find(item=>item.building_type==="academy")?.level||0);
    const researchGrid=$("forge-research-list");
    if(researchGrid){
      researchGrid.replaceChildren(...research.map(item=>{
        const card=document.createElement("article");card.className="forge-card";
        const title=document.createElement("h3");title.textContent=(item.icon||"⚒️")+" "+item.name;
        const description=document.createElement("p");description.textContent=item.description;
        const level=document.createElement("strong");level.textContent="Nível "+item.level+"/"+item.maxLevel+" · +"+item.perLevel+"% por nível em "+item.effect;
        const cost=document.createElement("p");cost.className="forge-cost";cost.textContent="Próxima pesquisa: "+fmt(item.nextCost?.wood)+" madeira · "+fmt(item.nextCost?.stone)+" pedra · "+fmt(item.nextCost?.iron)+" ferro";
        const requiredAcademy=Math.ceil((Number(item.level)+1)/3);
        const gate=document.createElement("small");gate.textContent="Centro de Pesquisa Militar: nível "+requiredAcademy;
        const button=document.createElement("button");button.type="button";button.className="forge-action";
        button.disabled=busy||item.level>=item.maxLevel||academy<requiredAcademy;
        button.textContent=item.level>=item.maxLevel?"PESQUISA MÁXIMA":academy<requiredAcademy?"MELHORE A ACADEMIA":"PESQUISAR";
        button.addEventListener("click",()=>perform({type:"research",research:item.id},"Pesquisa "+item.name+" evoluída."));
        card.append(title,description,level,cost,gate,button);return card;
      }));
    }
    const progressionRoot=$("equipment-progression-grid");
    if(progressionRoot){
      progressionRoot.replaceChildren();
      for(const path of (state?.equipmentProgression||[])){
        const lane=document.createElement("section");lane.className="equipment-progression-lane";
        const heading=document.createElement("h3");heading.textContent=path.label;
        const stages=document.createElement("div");stages.className="equipment-progression-stages";
        for(const stage of path.stages||[]){
          const card=document.createElement("article");card.className="equipment-tier-card rarity-"+stage.rarity;
          const rarity=document.createElement("span");rarity.className="equipment-tier-rarity";rarity.textContent=stage.tierLabel||stage.rarity;
          const title=document.createElement("strong");title.textContent=(stage.icon||"⚔️")+" "+stage.name;
          const status=document.createElement("small");
          status.textContent=stage.owned?(stage.isLocked?"Possuída · bloqueada":"Adquirida · Nv. "+stage.level):stage.available?"Disponível para forjar":"Aguardando raridade anterior";
          const stats=document.createElement("p");
          const base=stage.base||{};
          stats.textContent=gearPercentLine(base);
          card.append(gearArt(stage));
          card.append(rarity,title,status,stats);
          if(!stage.owned&&stage.available&&stage.craft){
            const requirements=Object.entries(stage.requiredResearch||{});
            const missing=requirements.filter(([key,required])=>(levels.get(key)||0)<required);
            const enough=Number(state?.kingdom?.gold||0)>=Number(stage.craft.gold||0)&&Number(state?.kingdom?.iron||0)>=Number(stage.craft.iron||0);
            const action=document.createElement("button");action.type="button";action.className="forge-action";
            action.disabled=busy||missing.length>0||!enough;
            action.textContent=!enough?"RECURSOS INSUFICIENTES":missing.length?"PESQUISE PRIMEIRO":"⚒️ FORJAR";
            action.addEventListener("click",()=>perform({type:"equipment_craft",itemId:stage.id},"Equipamento "+stage.name+" forjado. A próxima raridade foi liberada."));
            card.append(action);
            if(missing.length){
              const gate=document.createElement("small");
              gate.textContent="Pesquisa necessária: "+missing.map(([key,required])=>(research.find(x=>x.id===key)?.name||key)+" Nv. "+required).join(", ");
              card.append(gate);
            }else{
              const cost=document.createElement("small");
              cost.textContent="Custo: "+fmt(stage.craft.gold)+" ouro · "+fmt(stage.craft.iron)+" ferro";
              card.append(cost);
            }
          }else if(stage.requiresItem&&!stage.owned){
            const dependency=document.createElement("small");
            dependency.textContent="Requer: "+(state?.equipmentCatalog||[]).find(x=>x.id===stage.requiresItem)?.name;
            card.append(dependency);
          }
          stages.append(card);
        }
        lane.append(heading,stages);progressionRoot.append(lane);
      }
    }
    const pathItemIds=new Set((state?.equipmentProgression||[]).flatMap(path=>(path.stages||[]).map(stage=>stage.id)));
    const catalogGrid=$("forge-catalog-list");
    if(catalogGrid){
      const available=(state?.equipmentCatalog||[]).filter(item=>item.craft&&!item.owned&&!pathItemIds.has(item.id));
      catalogGrid.replaceChildren(...(available.length?available.map(item=>{
        const card=document.createElement("article");card.className="forge-card";
        const title=document.createElement("h3");title.textContent=(item.icon||"⚔️")+" "+item.name;
        const rarity=document.createElement("small");rarity.textContent=(item.tierLabel||item.rarity||"").toUpperCase()+" · "+(slotLabels[item.slot]||item.slot);
        const description=document.createElement("p");description.textContent=item.description||"Equipamento forjado no reino.";
        const stats=document.createElement("p");stats.className="forge-stats";stats.textContent="Atributos iniciais: "+Object.entries(item.base||{}).map(([key,value])=>(labels[key]||key)+": "+formatGearStat(key,value)).join(" · ");
        const requirements=Object.entries(item.requiredResearch||{});
        const missing=requirements.filter(([key,required])=>(levels.get(key)||0)<required);
        const predecessor=item.requiresItem?(state?.equipment||[]).find(x=>x.id===item.requiresItem):null;
        const missingPredecessor=Boolean(item.requiresItem&&!predecessor);
        const requirementText=document.createElement("small");
        requirementText.textContent=missingPredecessor?"Requer: "+((state?.equipmentCatalog||[]).find(x=>x.id===item.requiresItem)?.name||item.requiresItem):missing.length?"Pesquisa necessária: "+missing.map(([key,required])=>(research.find(x=>x.id===key)?.name||key)+" Nv. "+required).join(", "):"Requisitos atendidos";
        const cost=document.createElement("p");cost.className="forge-cost";cost.textContent="Custo: "+fmt(item.craft.gold)+" ouro · "+fmt(item.craft.iron)+" ferro";
        const enough=Number(state?.kingdom?.gold||0)>=Number(item.craft.gold||0)&&Number(state?.kingdom?.iron||0)>=Number(item.craft.iron||0);
        const button=document.createElement("button");button.type="button";button.className="forge-action";
        button.disabled=busy||missing.length>0||!enough||missingPredecessor;
        button.textContent=missingPredecessor?"FORJE A PEÇA ANTERIOR":!enough?"RECURSOS INSUFICIENTES":missing.length?"PESQUISE PRIMEIRO":"⚒️ FORJAR";
        button.addEventListener("click",()=>perform({type:"equipment_craft",itemId:item.id},"Equipamento "+item.name+" forjado."));
        card.append(gearArt(item),title,rarity,description,stats,requirementText,cost,button);return card;
      }):[(()=>{const empty=document.createElement("p");empty.textContent="Nenhum projeto alternativo disponível.";return empty;})()]));
    }
    const bonus=state?.equipmentBonuses||{};
    const summary=$("equipment-bonus-summary"),skinSummary=$("castle-skin-bonus-summary"),skin=state?.activeCastleSkin;
    if(summary){
      const setText=bonus.legendarySetActive===true?" · Conjunto completo: +1% Ataque / +1% Defesa / +0,5% Vida":"";
      summary.textContent="Equipamentos do comandante ativo ("+((state?.heroInventory||[]).find(h=>h.hero_key===state?.activeCommanderHeroKey)?.name||"não selecionado")+"): Ataque +"+Number(bonus.attackPercent||0).toFixed(1)+"% · Defesa +"+Number(bonus.defensePercent||0).toFixed(1)+"% · Vida +"+Number(bonus.healthPercent||0).toFixed(1)+"% · Crítico +"+Number(bonus.criticalChancePercent||0).toFixed(1)+"% · Marcha +"+Number(bonus.marchSpeedPercent||0).toFixed(1)+"% · Produção +"+Number(bonus.resourcePercent||0).toFixed(1)+"%"+setText+(bonus.reinforcementBonus?.stage?" · Conjunto reforçado +"+bonus.reinforcementBonus.stage:"");
    }
    if(skinSummary){
      skinSummary.textContent=skin?.id
        ?"Skin equipada: "+skin.name+" · Ataque +"+Number(skin.attackPercent||0).toFixed(2)+"% · Defesa +"+Number(skin.defensePercent||0).toFixed(2)+"%. Aplicada apenas enquanto esta skin continuar equipada."
        :"Nenhuma skin paga equipada. Visuais cosméticos de coleção continuam sem bônus de combate.";
    }
  }
  function renderNorseSkins(){
    const cosmetics=state?.cosmetics||{},catalog=cosmetics.skins||{},owned=new Set((cosmetics.owned||[]).map(item=>item.item_id));
    const skins=Object.entries(catalog).filter(([,skin])=>skin.theme==="Panteão Nórdico");
    const grid=$("norse-skin-list");
    if(!grid)return;
    grid.replaceChildren(...skins.map(([id,skin])=>{
      const card=document.createElement("article");card.className="norse-skin-card";
      const title=document.createElement("h3");title.textContent=skin.icon+" "+skin.name;
      const rarity=document.createElement("span");rarity.className="skin-rarity";rarity.textContent=skin.rarity;
      const description=document.createElement("p");description.textContent=skin.visual||"Visual cosmético exclusivo.";
      const button=document.createElement("button");button.type="button";button.className="skin-buy-btn";
      const hasSkin=owned.has(id);button.disabled=busy||hasSkin;
      button.textContent=hasSkin?"ADQUIRIDA":"Comprar · "+fmt(skin.price)+" diamantes";
      button.addEventListener("click",()=>perform({type:"cosmetic_buy",skin:id},"Skin "+skin.name+" adquirida."));
      const art=window.COI_SKIN_ART?.create(id,skin.name);if(art)card.append(art);
      card.append(title,rarity,description,button);return card;
    }));
    if(window.COI_SKIN_ART){const section=grid.closest(".norse-skins");if(section&&!section.querySelector(".coi-skin-credit"))section.append(window.COI_SKIN_ART.credit());}
    $("skin-gems").textContent="Diamantes: "+fmt(state?.player?.gems);
    $("skin-shards").textContent="Fragmentos: "+fmt(cosmetics.shards);
    const collection=cosmetics.collections?.find(item=>item.id==="col_norse");
    const complete=Boolean(collection?.skins?.every(id=>owned.has(id)));
    const claimed=(cosmetics.claimed||[]).includes("col_norse");
    const claim=$("claim-norse-collection");
    claim.disabled=busy||!complete||claimed;
    claim.textContent=claimed?"RECOMPENSA RESGATADA":complete?"RESGATAR COLEÇÃO · +5.000 DIAMANTES / 200 FRAGMENTOS":"COLEÇÃO "+skins.filter(([id])=>owned.has(id)).length+"/6";
  }
  function describeSkinBonuses(bonuses={}){
    const fields=[["attackPercent","ATQ"],["defensePercent","DEF"],["healthPercent","VIDA"],["criticalChancePercent","CRÍT"]];
    const parts=fields.map(([key,label])=>{
      const value=Number(bonuses[key]||0);
      return value>0?label+" +"+value.toFixed(2)+"%":null;
    }).filter(Boolean);
    return parts.length?parts.join(" · "):"Nenhum bônus ativo";
  }
  function renderPantheonSkinSets(){
    const root=$("pantheon-skin-set-grid");
    if(!root)return;
    const cosmetics=state?.cosmetics||{};
    const sets=Array.isArray(cosmetics.skinSets)?cosmetics.skinSets:[];
    root.replaceChildren();
    if(!sets.length){
      const empty=document.createElement("p");
      empty.className="pantheon-empty-state";
      empty.textContent="As coleções de relíquias serão exibidas aqui quando o catálogo estiver disponível.";
      root.append(empty);
    }else{
      const accents={
        egyptian_solar_court:"#d7a94b",
        sumerian_first_light:"#c88b54",
        mesopotamian_ishtar_gate:"#4c9dc3",
        poseidon_abyssal_tide:"#53b4bf"
      };
      for(const set of sets){
        const card=document.createElement("article");
        card.className="pantheon-set-card";
        card.dataset.setId=String(set.id||"");
        card.dataset.theme=String(set.theme||"");
        card.style.setProperty("--pantheon-accent",accents[set.id]||"#c8a56a");

        const header=document.createElement("header");
        header.className="pantheon-set-header";
        const emblem=document.createElement("span");
        emblem.className="pantheon-set-emblem";
        emblem.setAttribute("aria-hidden","true");
        emblem.textContent=set.icon||"✧";
        const heading=document.createElement("div");
        heading.className="pantheon-set-heading";
        const title=document.createElement("h3");
        title.textContent=set.name||"Conjunto ancestral";
        const subtitle=document.createElement("p");
        subtitle.textContent=set.subtitle||set.theme||"Relíquias lendárias";
        heading.append(title,subtitle);
        const count=document.createElement("strong");
        count.className="pantheon-set-count";
        const equippedCount=Math.max(0,Number(set.equippedCount)||0);
        const totalPieces=Math.max(1,Number(set.totalPieces)||5);
        count.textContent=equippedCount+"/"+totalPieces;
        header.append(emblem,heading,count);

        if(typeof set.art==="string"&&set.art.startsWith("/assets/art/skins/")&&set.art.endsWith(".webp")){
          const setArt=document.createElement("img");
          setArt.className="pantheon-set-art";
          setArt.src=set.art;
          setArt.alt="Arte oficial do conjunto "+(set.name||"")+" do Clash of Izzy Oficial";
          setArt.loading="lazy";setArt.decoding="async";
          setArt.addEventListener("error",()=>setArt.remove(),{once:true});
          card.append(setArt);
        }
        const description=document.createElement("p");
        description.className="pantheon-set-description";
        description.textContent=set.description||"Cinco peças ancestrais formam este conjunto.";

        const progress=document.createElement("div");
        progress.className="pantheon-set-progress";
        progress.setAttribute("role","progressbar");
        progress.setAttribute("aria-label","Peças equipadas de "+(set.name||"conjunto"));
        progress.setAttribute("aria-valuemin","0");
        progress.setAttribute("aria-valuemax",String(totalPieces));
        progress.setAttribute("aria-valuenow",String(Math.min(totalPieces,equippedCount)));
        const fill=document.createElement("span");
        fill.style.width=(Math.min(totalPieces,equippedCount)/totalPieces*100)+"%";
        progress.append(fill);

        const milestones=document.createElement("div");
        milestones.className="pantheon-set-milestones";
        const active=Array.isArray(set.activeThresholds)?set.activeThresholds:[];
        for(const threshold of active){
          const milestone=document.createElement("span");
          milestone.className="pantheon-milestone is-active";
          milestone.textContent="✓ "+threshold.label;
          milestones.append(milestone);
        }
        const next=set.nextThreshold;
        const nextLine=document.createElement("p");
        nextLine.className="pantheon-next-threshold";
        nextLine.textContent=next
          ?"Próximo marco ("+next.pieces+" peças): "+next.label+" · "+describeSkinBonuses(next.bonuses)
          :"Todos os marcos deste panteão estão ativos.";
        const activeBonus=document.createElement("p");
        activeBonus.className="pantheon-active-bonus";
        activeBonus.textContent="Bônus equipado: "+describeSkinBonuses(set.activeBonuses||{});

        const items=document.createElement("div");
        items.className="pantheon-relic-grid";
        for(const item of (Array.isArray(set.items)?set.items:[])){
          const itemCard=document.createElement("article");
          itemCard.className="pantheon-relic-card";
          itemCard.dataset.itemId=String(item.id||"");
          itemCard.dataset.equipped=String(Boolean(item.equipped));

          const art=document.createElementNS("http://www.w3.org/2000/svg","svg");
          art.setAttribute("class","pantheon-relic-art");
          art.setAttribute("viewBox","0 0 160 160");
          art.setAttribute("role","img");
          art.setAttribute("aria-label",item.name||"Relíquia ancestral");
          const use=document.createElementNS("http://www.w3.org/2000/svg","use");
          use.setAttribute("href","/assets/art/skins/pantheon-relics.svg#"+String(item.id||""));
          art.append(use);

          const details=document.createElement("div");
          details.className="pantheon-relic-details";
          const name=document.createElement("strong");
          name.textContent=item.name||"Relíquia";
          const slot=document.createElement("span");
          slot.className="pantheon-relic-slot";
          slot.textContent=item.slotLabel||item.slot||"Peça";
          const visual=document.createElement("p");
          visual.textContent=item.visual||"Artefato ancestral de acabamento único.";
          const rarity=document.createElement("small");
          rarity.textContent=item.rarity||"Lendária";
          details.append(name,slot,visual,rarity);

          const button=document.createElement("button");
          button.type="button";
          button.className="pantheon-skin-action";
          button.disabled=busy;
          button.textContent=item.equipped
            ?"DESEQUIPAR"
            :item.owned?"EQUIPAR":"COMPRAR · "+fmt(item.price)+" diamantes";
          button.setAttribute("aria-label",button.textContent+" "+(item.name||"relíquia"));
          button.addEventListener("click",()=>{
            if(item.equipped){
              perform({type:"skin_set_unequip",slot:item.slot},"Relíquia "+item.name+" removida.");
            }else if(item.owned){
              perform({type:"skin_set_equip",itemId:item.id},"Relíquia "+item.name+" equipada.");
            }else{
              perform({type:"cosmetic_buy",skin:item.id},"Relíquia "+item.name+" adquirida.");
            }
          });
          itemCard.append(art,details,button);
          items.append(itemCard);
        }
        card.append(header,description,progress,milestones,nextLine,activeBonus,items);
        root.append(card);
      }
    }
    const founder=cosmetics.founderSeal;
    if(founder&&typeof founder.art==="string"&&founder.art.startsWith("/assets/art/skins/")){
      const founderCard=document.createElement("article");
      founderCard.className="pantheon-set-card founder-skin-card";
      const founderArt=document.createElement("img");
      founderArt.className="pantheon-set-art";
      founderArt.src=founder.art;
      founderArt.alt="Aurora dos Fundadores — arte oficial do Clash of Izzy Oficial";
      founderArt.loading="lazy";founderArt.decoding="async";
      founderArt.addEventListener("error",()=>founderArt.remove(),{once:true});
      const founderTitle=document.createElement("h3");
      founderTitle.textContent="🌅 "+(founder.name||"Aurora dos Fundadores")+" · Fundador nº "+fmt(founder.serial);
      const founderNote=document.createElement("p");
      founderNote.className="pantheon-set-description";
      founderNote.textContent=founder.active?"Pele premium de fundador ativa. O selo é permanente.":"O período da pele premium terminou. O selo de fundador é permanente.";
      founderCard.append(founderArt,founderTitle,founderNote);
      root.prepend(founderCard);
    }
    const summary=$("pantheon-set-bonus-summary");
    if(summary)summary.textContent="Bônus combinados em combate: "+describeSkinBonuses(cosmetics.skinSetBonuses||{});
  }
  function focusSearchedSkin(){
    if(!requestedSkinSearch||searchFocusApplied)return;
    const roots=[$("norse-skin-list"),$("pantheon-skin-set-grid")].filter(Boolean);
    const cards=roots.flatMap(root=>Array.from(root.querySelectorAll(".norse-skin-card,.pantheon-relic-card")));
    const needle=normalizeSearch(requestedSkinSearch);
    const match=cards.find(card=>normalizeSearch(card.textContent).includes(needle));
    if(match){
      match.style.outline="3px solid #ffe09a";
      match.scrollIntoView({behavior:"smooth",block:"center"});
      setStatus("Skin localizada pela busca global: "+requestedSkinSearch+".");
    }else{
      setStatus("A skin pesquisada não foi encontrada no catálogo cosmético atual.");
    }
    searchFocusApplied=true;
  }
  function heroPortraitElement(hero,stage){
    const alt=hero.portrait_alt||hero.name||"Retrato de herói";
    const key=typeof hero.hero_key==="string"&&/^[a-z0-9_]+$/.test(hero.hero_key)?hero.hero_key:null;
    // Stable gameplay IDs are not necessarily the filenames of the original Izzy artwork.
    // Keep a strict key-to-local-path contract; never trust an arbitrary URL from state.
    const renamedPortraits={
      arqueiro_comum:"izzy-lyria-falcobruma",
      rei_artur:"izzy-arthelion-aurendal",
      merlin_arquimago:"izzy-meridran-astrolume",
      genghis_khan:"izzy-kharzun-ventobravo",
      eldoria_gold_39:"izzy-vhaldrin",
      eldoria_gold_41:"izzy-tyren",
      eldoria_gold_45:"izzy-fenrion",
      eldoria_gold_47:"izzy-saryndra",
      eldoria_gold_37:"izzy-aurelion-auriforte",
      eldoria_gold_38:"izzy-zerya-coroasolar",
      joana_darc:"izzy-serah-valen",
      eldoria_blue_19:"izzy-beren-escamaluz",
      eldoria_gold_43:"izzy-caldor-lendaurora",
      eldoria_purple_31:"izzy-sylena-dragonave",
      eldoria_purple_35:"izzy-eryon-coracaoruna",
      eldoria_blue_15:"izzy-ivar-ferronevoa",
      sekhmet_crimson_lioness:"izzy-sekhmet",
      eldoria_purple_30:"izzy-vardek-solferro",
      eldoria_purple_32:"izzy-draven-corsal",
      eldoria_gold_44:"izzy-lysandra-coronalume",
      capitao_espada:"izzy-rovan-brasaferro",
      cavaleiro_dragao:"izzy-veyron-escamaforte",
      eldoria_blue_17:"izzy-corvin-lumealto",
      eldoria_purple_29:"izzy-aelira-valnox",
      eldoria_purple_33:"izzy-miren-aureliar",
      eldoria_purple_34:"izzy-keldra-pratoceu",
      eldoria_gold_40:"izzy-iskaria-alvorada",
      eldoria_gold_42:"izzy-maeritha-fenixmar",
      eldoria_gold_46:"izzy-orarya-tronoalto",
      amun_ra_solar:"izzy-amon-ra",
      eldoria_purple_28:"izzy-eldrin-setearcos",
      eldoria_purple_36:"izzy-thalia-neromanto",
      kael_sunwarden:"izzy-kael",
      sacerdotisa_luar:"izzy-maelis-pratalua",
      mestre_arco:"izzy-serin-longavento",
      eldoria_blue_16:"izzy-lyss-tecevento",
      eldoria_blue_18:"izzy-adria-talhapedra",
      eldoria_blue_20:"izzy-veyla-marebrava",
      eldoria_blue_21:"izzy-garric-ventroura",
      eldoria_blue_22:"izzy-isen-roscaelo",
      eldoria_blue_23:"izzy-selene-cinderval",
      eldoria_blue_24:"izzy-tork-brumamar",
      eldoria_blue_25:"izzy-naia-cristalflo",
      eldoria_blue_26:"izzy-aeron-falcorruna",
      eldoria_blue_27:"izzy-livra-vesper",
      soldado_basico:"izzy-darian-ferrovale",
      cavaleiro_iniciante:"izzy-torven-galopardo",
      curandeiro_aldeia:"izzy-elara-ervalume",
      eldoria_white_01:"izzy-brann-corvapedra",
      eldoria_white_02:"izzy-ina-rosaforte",
      eldoria_white_03:"izzy-taren-bosquedouro",
      eldoria_white_04:"izzy-milla-valtim",
      eldoria_white_05:"izzy-orin-pedrafria",
      eldoria_white_06:"izzy-sela-campolume",
      eldoria_white_07:"izzy-fenric-arcoledo",
      eldoria_white_08:"izzy-nara-ambravia",
      eldoria_white_09:"izzy-alden-ponteluz",
      eldoria_white_10:"izzy-tessa-grangarda",
      eldoria_white_11:"izzy-rurik-vinhamar",
      eldoria_white_12:"izzy-elin-corvassol",
      eldoria_white_13:"izzy-ciro-palhaforte",
      eldoria_white_14:"izzy-vina-cristalina"
    };
    // Only exact local catalog paths for original paintings present in this build.
    // This never adds heroes to inventory or changes their availability.
    const catalogArtPortraits={
      anubis_duat:"izzy-anubis",
      isis_eternal_wings:"izzy-isis",
      horus_eternal_eye:"izzy-horus",
      anu:"izzy-anu",
      enlil:"izzy-enlil",
      enki:"izzy-enki",
      inanna:"izzy-inanna",
      gilgamesh:"izzy-gilgamesh",
      ra:"izzy-ra",
      bastet:"izzy-bastet",
      zeus:"izzy-zeus",
      atena:"izzy-atena",
      ares:"izzy-ares",
      apolo:"izzy-apolo",
      hades:"izzy-hades"
    };
    const usesCatalogArt=Boolean(key&&Object.hasOwn(catalogArtPortraits,key));
    const filename=key&&(usesCatalogArt?catalogArtPortraits[key]:Object.hasOwn(renamedPortraits,key)?renamedPortraits[key]:key);
    const webp=filename?"/assets/art/heroes/"+filename+".webp":null;
    const svg=()=>{
      const portrait=document.createElementNS("http://www.w3.org/2000/svg","svg");
      portrait.setAttribute("class","hero-roster-portrait");
      portrait.dataset.entityArtCategory="heroes";portrait.dataset.entityArtId=hero.hero_key;portrait.setAttribute("data-entity-art-existing","");
      portrait.setAttribute("viewBox","0 0 320 480");
      portrait.setAttribute("preserveAspectRatio","xMidYMid slice");
      portrait.setAttribute("role","img");
      portrait.setAttribute("aria-label",alt);
      const use=document.createElementNS("http://www.w3.org/2000/svg","use");
      use.setAttribute("href","/assets/art/heroes/portraits.svg#"+String(hero.portrait_symbol||"commander"));
      use.setAttribute("width","320");
      use.setAttribute("height","480");
      portrait.append(use);
      return portrait;
    };
    const suppliedPath=usesCatalogArt?hero.art:hero.portrait_webp;
    // Sem retrato pintado oficial: silhueta gravada do herói em placa
    // escura com selo honesto. Nunca emoji, nunca arte de outro herói.
    const production=()=>{
      if(stage){
        stage.classList.add("is-production");
        const seal=document.createElement("span");
        seal.className="hero-roster-production";
        seal.textContent="Retrato em produção";
        stage.append(seal);
      }
      return svg();
    };
    if(!webp||suppliedPath!==webp)return production();
    if(stage)stage.classList.add("is-painted");
    if(key==="capitao_espada"){
      const video=document.createElement("video");
      video.className="hero-roster-portrait hero-painted-art hero-animated-art";
      video.src="/assets/art/heroes/izzy-rovan-brasaferro-animado.mp4";
      video.poster=webp;video.muted=true;video.loop=true;video.autoplay=true;video.playsInline=true;
      video.setAttribute("aria-label",alt);
      video.addEventListener("error",()=>{video.replaceWith(imgFallback());},{once:true});
      const imgFallback=()=>{const i=document.createElement("img");i.className="hero-roster-portrait hero-painted-art";i.alt=alt;i.loading="lazy";i.src=webp;return i;};
      return video;
    }
    const img=document.createElement("img");
    img.className="hero-roster-portrait hero-painted-art";
    img.alt=alt;
    img.loading="lazy";
    img.decoding="async";
    img.addEventListener("error",()=>{stage?.classList.remove("is-painted");img.replaceWith(production());},{once:true});
    img.src=webp;
    return img;
  }
  function renderHeroGallery(){
    const root=$("hero-roster-grid"),count=$("hero-roster-count");
    if(!root)return;
    const roster=Array.isArray(state?.heroInventory)?state.heroInventory:[];
    const owned=Array.isArray(state?.heroes)?state.heroes:[];
    if(count)count.textContent=roster.length+" herói(s) no inventário";
    root.replaceChildren();
    if(!roster.length){
      const empty=document.createElement("p");
      empty.textContent="Nenhum herói encontrado. A coleção será exibida aqui depois da primeira convocação.";
      root.append(empty);
      return;
    }
    const statLabels={hp:"Vida",attack:"Ataque",defense:"Defesa",speed:"Velocidade"};
    for(const hero of roster){
      const boundHero=owned.find(row=>row.hero_key===hero.hero_key);
      const heroId=Number(boundHero?.id)||null;
      const selected=Boolean(heroId&&heroId===selectedHeroId);
      const card=document.createElement("article");
      card.className="hero-roster-card"+(selected?" is-selected":"");
      if(hero.theme_key)card.dataset.heroTheme=String(hero.theme_key);
      if(hero.aura_key)card.dataset.heroAura=String(hero.aura_key);
      if(hero.rarity_key)card.dataset.heroRarity=String(hero.rarity_key);
      const stage=document.createElement("div");
      stage.className="hero-roster-stage";
      const portrait=heroPortraitElement(hero,stage);
      stage.append(portrait);
      const shade=document.createElement("div");
      shade.className="hero-roster-stage-shade";
      shade.setAttribute("aria-hidden","true");
      stage.append(shade);
      const power=document.createElement("span");
      power.className="hero-roster-power";
      power.textContent="Poder \u00d7"+Number(hero.skill_power||1).toLocaleString("pt-BR",{maximumFractionDigits:1});
      power.setAttribute("aria-label","Poder da habilidade "+(hero.skill||"do herói")+": "+power.textContent);
      stage.append(power);

      const copy=document.createElement("div");
      copy.className="hero-roster-copy";
      const name=document.createElement("h3");
      name.className="hero-roster-name";
      name.textContent=hero.name||hero.hero_key||"Herói";
      const title=document.createElement("p");
      title.className="hero-roster-title";
      title.textContent=hero.title||"Campeão do Clash of Izzy";
      const origin=document.createElement("p");origin.className="hero-roster-faction";
      origin.textContent=hero.identity_faction||"Reino do Clash of Izzy";
      const aura=document.createElement("p");aura.className="hero-roster-aura";
      aura.textContent=hero.aura_label?"Aura: "+hero.aura_label:"";
      const meta=document.createElement("div");
      meta.className="hero-roster-meta";
      const level=document.createElement("span");
      level.textContent="Nv. "+Number(hero.level||1)+"/"+Number(hero.max_level||1);
      const rarity=document.createElement("span");
      rarity.textContent=hero.rarity_label||"Comum";
      const stars=document.createElement("span");
      stars.className="hero-roster-stars";
      stars.textContent="★".repeat(Math.max(1,Number(hero.stars)||1))+"☆".repeat(Math.max(0,Number(hero.max_stars||1)-Number(hero.stars||1)));
      stars.setAttribute("aria-label",Number(hero.stars||1)+" de "+Number(hero.max_stars||1)+" estrelas");
      meta.append(level,rarity,stars);
      const stageCopy=document.createElement("div");
      stageCopy.className="hero-roster-stage-copy";
      stageCopy.append(name,title,meta);
      stage.append(stageCopy);

      const stats=document.createElement("div");
      stats.className="hero-roster-stats";
      for(const [key,label] of Object.entries(statLabels)){
        const value=Number(hero.stats?.[key]);
        if(!Number.isFinite(value))continue;
        const line=document.createElement("span");
        line.textContent=label+": "+Math.floor(value).toLocaleString("pt-BR");
        stats.append(line);
      }
      const bonuses=hero.combat_bonuses||{};
      const combat=document.createElement("p");
      combat.className="hero-roster-combat";
      combat.textContent="B\u00f4nus de batalha \u00b7 ATQ +"+Number(bonuses.attackPercent||0).toFixed(1)+
        "% · DEF +"+Number(bonuses.defensePercent||0).toFixed(1)+
        "% · Vida +"+Number(bonuses.healthPercent||0).toFixed(1)+
        "% · Crítico +"+Number(bonuses.criticalChancePercent||0).toFixed(1)+"%";
      const skill=document.createElement("p");
      skill.className="hero-roster-skill";
      const skillName=document.createElement("strong");
      skillName.textContent=(hero.skill||"Talento")+(Number(hero.skill_power)>0?" · Poder ×"+Number(hero.skill_power).toFixed(1).replace(".",","):"")+" · ";
      const skillDesc=document.createTextNode(hero.skill_description||"Habilidade do herói");
      skill.append(skillName,skillDesc);
      const fragments=document.createElement("p");
      fragments.className="hero-roster-fragments";
      fragments.textContent="Fragmentos: "+Number(hero.fragments||0).toLocaleString("pt-BR")+
        (hero.fragments_to_next?" · Próxima estrela: "+hero.fragments_to_next:Number(hero.stars)>=Number(hero.max_stars)?" · Estrelas máximas":" · Evolução indisponível");
      copy.append(origin,aura,stats,combat,skill,fragments);
      if(hero.talent){
        const talent=hero.talent,line=document.createElement("p");line.className="hero-roster-skill";
        const effects=[["Ataque",talent.attackPercent],["Defesa",talent.defensePercent],["Vida",talent.healthPercent],["Crítico",talent.criticalChancePercent]].filter(([,value])=>Number(value)>0).map(([label,value])=>label+" +"+Number(value).toFixed(2)+"%");
        line.textContent=talent.name+" · Talento "+talent.rank+"/"+talent.maxRank+
          (effects.length?" · "+effects.join(" · ")+" (incluído nos passivos, sujeito ao limite)":" · Bloqueado")+
          (talent.nextMilestone?" · Próximo: Nv. "+talent.nextMilestone.level+" e "+talent.nextMilestone.stars+" estrelas":" · Talento máximo");
        copy.append(line);
      }
      const evolve=document.createElement("button");
      evolve.type="button";evolve.className="forge-action hero-star-evolve";
      const cost=Number(hero.fragments_to_next||0),eligible=hero.can_evolve===true&&cost>0;
      evolve.disabled=busy||!eligible||Number(hero.fragments||0)<cost;
      evolve.textContent=eligible?"EVOLUIR ESTRELA · "+fmt(cost)+" FRAGMENTOS":Number(hero.stars)>=Number(hero.max_stars)?"ESTRELAS MÁXIMAS":"EVOLUÇÃO INDISPONÍVEL";
      evolve.addEventListener("click",()=>perform({type:"hero_evolve",hero:hero.hero_key,expectedStars:Number(hero.stars)},"Estrela do herói evoluída."));
      copy.append(evolve);
      if(hero.identity_lore){
        const story=document.createElement("details");story.className="hero-roster-story";
        const summary=document.createElement("summary");summary.textContent="História do herói";
        const description=document.createElement("p");description.textContent=hero.identity_lore;
        const motto=document.createElement("p");motto.className="hero-roster-motto";
        motto.textContent=hero.identity_motto?"Lema: "+hero.identity_motto:"";
        story.append(summary,description,motto);copy.append(story);
      }

      const button=document.createElement("button");
      button.type="button";
      button.className="hero-roster-select";
      button.textContent=selected?"Selecionado para equipamento":"Usar para equipar";
      button.disabled=!heroId||busy||selected;
      button.setAttribute("aria-pressed",String(selected));
      button.addEventListener("click",()=>{
        if(!heroId)return;
        selectedHeroId=heroId;
        const picker=$("hero-select");
        if(picker)picker.value=String(heroId);
        render();
      });
      const details=document.createElement("div");
      details.append(copy,button);
      const inspect=document.createElement("button");
      inspect.type="button";inspect.className="hero-roster-inspect";
      inspect.textContent="Ver ficha do herói";
      inspect.addEventListener("click",()=>{
        if(typeof HTMLDialogElement==="undefined"||!HTMLDialogElement.prototype.showModal)return;
        const dialog=document.createElement("dialog");
        dialog.className="hero-detail-dialog";
        dialog.setAttribute("aria-label","Ficha: "+name.textContent);
        if(card.dataset.heroRarity)dialog.dataset.heroRarity=card.dataset.heroRarity;
        const close=document.createElement("button");
        close.type="button";close.className="hero-detail-close";close.textContent="Fechar ficha";
        const artwork=portrait.cloneNode(true);
        const info=copy.cloneNode(true);
        // Ficha somente leitura: nunca duplicar ações, IDs ou eventos da coleção.
        info.querySelectorAll("button,input,select,textarea,a").forEach(node=>node.remove());
        for(const element of [artwork,info,...artwork.querySelectorAll("[id]"),...info.querySelectorAll("[id]")])element.removeAttribute("id");
        const heading=document.createElement("div");
        heading.className="hero-detail-heading";
        const headingName=document.createElement("h3");
        headingName.className="hero-roster-name";
        headingName.textContent=name.textContent;
        const headingTitle=document.createElement("p");
        headingTitle.className="hero-roster-title";
        headingTitle.textContent=title.textContent;
        heading.append(headingName,headingTitle);
        dialog.append(close,artwork,heading,info);
        close.addEventListener("click",()=>dialog.close());
        dialog.addEventListener("close",()=>{dialog.remove();if(inspect.isConnected)inspect.focus();},{once:true});
        document.body.append(dialog);
        try{dialog.showModal();close.focus();}catch{dialog.remove();inspect.focus();}
      });
      if(typeof HTMLDialogElement!=="undefined"&&HTMLDialogElement.prototype.showModal)details.append(inspect);
      card.append(stage,details);
      root.append(card);
    }
    window.dispatchEvent(new Event("coi:entity-art-targets"));
  }
  function renderSummonOdds(){
    const root=$("hero-summon-rates");
    if(!root)return;
    const rows=Array.isArray(state?.heroSummonOdds)?state.heroSummonOdds:[];
    root.replaceChildren();
    for(const row of rows){
      const card=document.createElement("div");
      const title=document.createElement("strong");
      title.textContent=(summonRarityLabels[row.rarity]||row.rarity)+" · "+Number(row.chancePercent||0).toLocaleString("pt-BR")+"%";
      const detail=document.createElement("span");
      detail.textContent=Number(row.heroCount||0)+" herói(s) · "+Number(row.perHeroPercent||0).toLocaleString("pt-BR",{maximumFractionDigits:2})+"% por herói";
      card.append(title,detail);
      root.append(card);
    }
    if(!rows.length){
      const empty=document.createElement("p");
      empty.textContent="Probabilidades indisponíveis; tente sincronizar novamente.";
      root.append(empty);
      return;
    }
    const legendary=rows.find(row=>row.rarity==="gold");
    const rarityChance=Number(legendary?.chancePercent);
    const perHeroChance=Number(legendary?.perHeroPercent);
    if(Number.isFinite(rarityChance)&&Number.isFinite(perHeroChance)&&rarityChance>0&&perHeroChance>0){
      const chanceInTen=percent=>100*(1-Math.pow(1-Math.max(0,Math.min(100,percent))/100,10));
      const formatPercent=value=>value.toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
      const note=document.createElement("p");
      note.className="hero-summon-intro hero-summon-probability-note";
      note.textContent="Pacote de 10 convocações independentes: "+formatPercent(chanceInTen(rarityChance))+"% para obter ao menos 1 Dourado; "+formatPercent(chanceInTen(perHeroChance))+"% para obter um Dourado específico. Não há garantia.";
      root.append(note);
    }
  }
  function renderSummonControls(){
    const gems=$("hero-gem-balance"),one=$("hero-summon-one"),ten=$("hero-summon-ten");
    const balance=Math.max(0,Number(state?.player?.gems)||0);
    if(gems)gems.textContent="Diamantes: "+fmt(balance);
    if(one)one.disabled=busy||balance<100;
    if(ten)ten.disabled=busy||balance<900;
  }
  function renderSummonResults(){
    const root=$("hero-summon-results");
    if(!root)return;
    root.replaceChildren();
    if(!lastSummonResults.length)return;
    for(const summon of lastSummonResults){
      const card=document.createElement("div");
      card.className="hero-summon-result"+(Object.hasOwn(summonRarityLabels,summon.rarity)?" rarity-"+summon.rarity:"");
      const name=document.createElement("strong");
      name.textContent=summon.name||summon.hero_key||"Herói";
      const rarity=document.createElement("span");
      rarity.textContent=summonRarityLabels[summon.rarity]||summon.rarity||"Herói";
      const outcome=document.createElement("small");
      outcome.textContent=summon.result_type==="duplicate"
        ? "Duplicado · +"+Number(summon.fragments||0)+" fragmentos"
        : "Novo herói recrutado";
      card.append(name,rarity,outcome);
      root.append(card);
    }
  }
  function render(){
    const container=document.querySelector(".mobile-equipment-container");
    const equipment=Array.isArray(state?.equipment)?state.equipment:[];
    const heroes=Array.isArray(state?.heroes)?state.heroes:[];
    let picker=$("equipment-select");
    if(!picker&&container){
      picker=document.createElement("select");picker.id="equipment-select";picker.setAttribute("aria-label","Selecionar equipamento");
      picker.style.cssText="width:100%;padding:10px;margin:8px 0 14px;border-radius:8px;background:#17283c;color:#fff;border:1px solid #b88b45";
      container.insertBefore(picker,container.firstChild);
      picker.addEventListener("change",()=>{selected=picker.value;render()});
    }
    if(picker){
      picker.replaceChildren(...equipment.map(entry=>{const option=document.createElement("option");option.value=entry.id;option.textContent=entry.name+" +"+(entry.enhancement||0)+" · Nv. "+entry.level;option.selected=entry.id===selected;return option;}));
    }
    const item=equipment.find(x=>x.id===selected)||equipment[0];
    const artHost=$("item-legendary-art"),art=legendaryArt(item);
    if(artHost){artHost.replaceChildren(...(art?[art]:[]));artHost.hidden=!art;}
    selected=item?.id||null;
    if(!selectedHeroId||!heroes.some(hero=>Number(hero.id)===selectedHeroId)){
      selectedHeroId=Number(item?.equippedHeroId)||Number(heroes[0]?.id)||null;
    }
    const heroPicker=$("hero-select");
    heroPicker.replaceChildren();
    if(!heroes.length){
      const option=document.createElement("option");option.value="";option.textContent="Convoque um herói primeiro";heroPicker.append(option);
    }else{
      for(const hero of heroes){
        const option=document.createElement("option");option.value=String(hero.id);
        option.textContent=(hero.hero_name||hero.hero_key||"Herói")+" · Nv. "+hero.level;
        heroPicker.append(option);
      }
      heroPicker.value=selectedHeroId?String(selectedHeroId):"";
    }
    heroPicker.disabled=busy||!heroes.length;
    const selectedHero=heroes.find(hero=>Number(hero.id)===selectedHeroId);
    renderHeroGallery();
    renderSummonOdds();
    renderSummonControls();
    renderSummonResults();
    // Hero collection and summons are independent of equipment ownership.
    if(!item){
      for(const id of ["lock-btn","upgrade-btn","enhance-btn","fragment-forge-btn","equip-btn","unequip-btn"]){
        const control=$(id);if(control)control.disabled=true;
      }
      setStatus("Nenhum equipamento disponível neste reino.",true);
      return;
    }
    $("lock-btn").disabled=busy;
    $("item-name").textContent=item.name+" +"+(item.enhancement||0);
    $("current-level").textContent=item.level;
    $("next-level").textContent=item.level<item.maxLevel?item.level+1:"MÁX.";
    const current=item.stats||{},next=item.nextLevelStats||{};
    $("current-def").textContent=Object.entries(current).map(([key,value])=>(labels[key]||key)+": "+formatGearStat(key,value)).join(" · ")||"—";
    $("next-def").textContent=Object.entries(next).map(([key,value])=>(labels[key]||key)+": "+formatGearStat(key,value)).join(" · ")||"Nível máximo";
    $("current-res").textContent=item.equippedHeroId?"Equipado em "+(heroes.find(hero=>Number(hero.id)===Number(item.equippedHeroId))?.hero_name||"herói"):"Não equipado";
    $("next-res").textContent="Slot: "+(slotLabels[item.slot]||item.slot)+" · Máximo: nível "+item.maxLevel;
    $("upgrade-cost").textContent=fmt(item.upgradeCost);
    $("player-gold").textContent=fmt(state.kingdom?.gold);
    const rarity=$("rarity-badge");
    rarity.textContent=rarityLabels[item.rarity]||item.rarity;
    rarity.className="rarity-badge "+item.rarity;
    const lock=$("lock-btn");lock.textContent=item.isLocked?"🔒 Travado":"🔓 Destravado";lock.setAttribute("aria-pressed",String(item.isLocked));
    const upgrade=$("upgrade-btn");upgrade.disabled=busy||item.isLocked||item.level>=item.maxLevel;
    upgrade.textContent=item.level>=item.maxLevel?"NÍVEL MÁXIMO":item.isLocked?"DESTRAVE PARA EVOLUIR":"⚒️ EVOLUIR EQUIPAMENTO";
    const enhancement=item.enhancement,fragment=state.equipmentFragments?.[item.rarity];
    const validEnhancement=Number.isSafeInteger(enhancement)&&enhancement>=0&&enhancement<=10;
    const validCost=Number.isSafeInteger(item.enhancementCost)&&item.enhancementCost>0;
    const validBalance=Number.isSafeInteger(fragment?.balance)&&fragment.balance>=0;
    $("enhancement-title").textContent=validEnhancement?"Reforço +"+enhancement+" / +10":"Reforço indisponível";
    $("enhancement-preview").textContent=item.nextEnhancementStats?Object.entries(item.nextEnhancementStats).map(([key,value])=>(labels[key]||key)+": "+formatGearStat(key,value)).join(" · "):enhancement===10?"Reforço máximo":"Sincronize os dados de reforço.";
    $("fragment-balance").textContent="Fragmentos "+(rarityLabels[item.rarity]||item.rarity)+": "+fmt(fragment?.balance)+" · Próximo custo: "+(item.enhancementCost??"—");
    $("fragment-recipe").textContent=fragment?"Forja: "+fmt(fragment.gold)+" ouro · "+fmt(fragment.iron)+" ferro · Castelo Nv. "+fragment.castle:"";
    $("enhance-btn").disabled=busy||item.isLocked||!validEnhancement||enhancement>=10||!validCost||!validBalance||fragment.balance<item.enhancementCost;
    $("fragment-forge-btn").disabled=busy||!fragment||Number(state.kingdom?.castle_level)<fragment.castle||Number(state.kingdom?.gold)<fragment.gold||Number(state.kingdom?.iron)<fragment.iron;
    const equip=$("equip-btn");equip.disabled=busy||!selectedHeroId||Number(item.equippedHeroId)===selectedHeroId;
    equip.textContent=Number(item.equippedHeroId)===selectedHeroId?"EQUIPADO NESTE HERÓI":"EQUIPAR NESTE HERÓI";
    $("unequip-btn").disabled=busy||!item.equippedHeroId;
    if(!heroes.length)setStatus("Convoque um herói para usar seus equipamentos. O inventário já está salvo.",true);
    else if(selectedHero)setStatus("Herói selecionado: "+(selectedHero.hero_name||selectedHero.hero_key)+". Cada slot aceita um item.");
    renderNorseSkins();
    renderPantheonSkinSets();
    focusSearchedSkin();
    renderForge();
  }
  async function refresh(){
    token=readEquipmentToken();
    if(!token){setStatus("Entre no seu reino primeiro. Depois volte para equipar seus heróis.",true);return;}
    const response=await request("/game/state");state=response.state;render();
  }
  async function perform(action,success){
    if(busy)return;busy=true;render();
    try{
      const result=await request("/game/action",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(action)});
      state=result.state;
      if(action.type==="hero_summon"){
        lastSummonResults=Array.isArray(result.battle?.summons)?result.battle.summons:[];
        clearSummonPending(action);
        const status=$("hero-summon-status");
        if(status){
          const newCount=lastSummonResults.filter(item=>item.result_type==="new").length;
          const duplicateCount=lastSummonResults.length-newCount;
          status.textContent=result.duplicate
              ?"Convocação recuperada sem nova cobrança: "+newCount+" herói(s) novo(s) e "+duplicateCount+" duplicado(s)."
            :"Convocação concluída: "+newCount+" herói(s) novo(s) e "+duplicateCount+" duplicado(s).";
        }
      }else setStatus(success);
    }
    catch(error){
      if(action.type==="hero_summon"){
        const status=$("hero-summon-status");
        if(isAmbiguousSummonError(error)){
          if(status)status.textContent="A convocação pode não ter retornado. Toque em CONVOCAR novamente para conferir — a mesma tentativa será reutilizada sem nova cobrança.";
        }else{
          clearSummonPending(action);
          if(status)status.textContent=error.message;
        }
      }else setStatus(error.message,true);
      try{await refresh()}catch{}
    }
    finally{busy=false;render();}
  }
  window.upgradeEquipment=()=>{
    const item=state?.equipment?.find(x=>x.id===selected);
    if(item)return perform({type:"equipment_upgrade",itemId:item.id,expectedLevel:item.level},"Equipamento evoluído e salvo no servidor.");
  };
  window.toggleLock=()=>perform({type:"equipment_lock",itemId:selected},"Bloqueio do equipamento atualizado no servidor.");
  window.equipEquipment=()=>selectedHeroId?perform({type:"equipment_equip",itemId:selected,heroId:selectedHeroId},"Equipamento atribuído ao herói."):setStatus("Selecione um herói válido.",true);
  window.unequipEquipment=()=>{
    const item=(state?.equipment||[]).find(x=>x.id===selected);
    if(item?.equippedHeroId)return perform({type:"equipment_unequip",itemId:selected,heroId:Number(item.equippedHeroId)},"Equipamento removido do herói.");
  };
  window.claimNorseCollection=()=>perform({type:"cosmetic_claim",collection:"col_norse"},"Recompensa do Panteão de Asgard resgatada.");
  document.addEventListener("DOMContentLoaded",()=>{
    $("hero-select").addEventListener("change",event=>{selectedHeroId=Number(event.target.value)||null;render();});
    $("upgrade-btn").addEventListener("click",()=>window.upgradeEquipment());
    $("enhance-btn").addEventListener("click",()=>{const item=state?.equipment?.find(x=>x.id===selected);if(item)perform({type:"equipment_enhance",itemId:item.id,expectedEnhancement:item.enhancement},"Reforço aplicado e salvo.");});
    $("fragment-forge-btn").addEventListener("click",()=>{const item=state?.equipment?.find(x=>x.id===selected);if(item)perform({type:"equipment_fragment_forge",rarity:item.rarity},"Fragmentos forjados.");});
    $("lock-btn").addEventListener("click",()=>window.toggleLock());
    $("equip-btn").addEventListener("click",()=>window.equipEquipment());
    $("unequip-btn").addEventListener("click",()=>window.unequipEquipment());
    $("claim-norse-collection").addEventListener("click",()=>window.claimNorseCollection());
    $("hero-summon-one").addEventListener("click",()=>perform({type:"hero_summon",quantity:1,requestId:summonRequestId(1)},"Convocação realizada."));
    $("hero-summon-ten").addEventListener("click",()=>perform({type:"hero_summon",quantity:10,requestId:summonRequestId(10)},"Convocação realizada."));
    refresh().catch(error=>setStatus(error.message,true));
  });
})();
