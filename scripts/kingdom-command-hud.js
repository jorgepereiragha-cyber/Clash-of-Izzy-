import { summarizeKingdomCommand, summarizeCommandIdentity } from "./kingdom-command-state.js";

const formatter = new Intl.NumberFormat("pt-BR");
const byId = id => document.getElementById(id);
const powerLabels = {
  buildings:"Construções",troops:"Tropas",research:"Ciências",heroes:"Heróis",
  dragons:"Dragão",prestige:"Prestígio",defenses:"Defesas da cidade"
};
const gearBonusLabels = {attack:"Ataque",defense:"Defesa",health:"Vida",march:"Velocidade de marcha",production:"Produção"};
const slotPercentLabels = {attack:"ATQ",defense:"DEF",health:"VIDA",critical:"CRÍT",march:"MARCHA",resourceBonus:"PROD"};
const rarityClasses = {comum:"comum",raro:"raro",epico:"epico",lendario:"lendario"};
function setText(id, value) {
  const target = byId(id);
  if (target) target.textContent = value;
}

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function updateMeter(id, current, maximum) {
  const meter = byId(id);
  meter.hidden = !Number.isFinite(maximum) || maximum <= 0;
  if (meter.hidden) return;
  meter.max = maximum;
  meter.value = current;
}

function updateCommanderProfile(profile) {
  const panel = byId("coiCommanderProfile");
  if (!panel) return;
  byId("coiOpenCommander").disabled = !profile;
  panel.hidden = !profile;
  if (!profile) return;
  const { level, phase, experience, stamina, power, equippedSlots, gearBonuses } = profile;
  const fmt = value => formatter.format(value);
  setText("coiProfileLevel", level === null ? "Progressão" : `Nível ${fmt(level)} · ${phase}`);
  const xpText = experience?.required ? `${fmt(experience.current)} / ${fmt(experience.required)} XP`
    : experience ? "Nível máximo" : "Progressão 4X indisponível";
  setText("coiProfileXp", xpText);
  updateMeter("coiProfileXpBar", experience?.current, experience?.required);
  const recovery = stamina?.nextRecoveryAt
    ? ` · +1 às ${new Date(stamina.nextRecoveryAt * 1000).toLocaleTimeString("pt-BR", {hour:"2-digit", minute:"2-digit"})}` : "";
  setText("coiProfileStamina", stamina ? `Energia de caça · ${fmt(stamina.current)} / ${fmt(stamina.max)}${recovery}` : "Energia de caça indisponível");
  updateMeter("coiProfileStaminaBar", stamina?.current, stamina?.max);
  const powerRows = Object.entries(powerLabels).flatMap(([key, label]) => [
    element("dt",label),element("dd",fmt(power.sources[key]))
  ]);
  byId("coiProfilePower").replaceChildren(...powerRows,element("dt","Total"),element("dd",fmt(power.total)));
  setText("coiLordPower", "Poder " + fmt(power.total));
  const slotNode = slot => {
    const row = document.createElement("li");
    const rarity = slot.item && Object.hasOwn(rarityClasses, slot.item.rarity) ? rarityClasses[slot.item.rarity] : "vazio";
    row.className = "coi-lord-slot coi-lord-slot--" + rarity;
    const percents = slot.item ? Object.entries(slotPercentLabels)
      .filter(([key]) => slot.item.percentStats?.[key] > 0)
      .map(([key,label]) => `${label} +${formatter.format(slot.item.percentStats[key])}%`).join(" · ") : "";
    const name = slot.item ? slot.item.name + (slot.item.enhancement > 0 ? " +" + fmt(slot.item.enhancement) : "")
      : slot.locked ? "Bloqueado" : "Vazio";
    const detail = slot.item ? `${slot.item.tierLabel || slot.label} · Nv. ${fmt(slot.item.level)}` : slot.label;
    row.append(element("strong",name),element("span",detail));
    if (percents) { const line = element("span",percents); line.className = "coi-lord-slot-percents"; row.append(line); }
    return row;
  };
  byId("coiProfileGearLeft").replaceChildren(...equippedSlots.slice(0,4).map(slotNode));
  byId("coiProfileGearRight").replaceChildren(...equippedSlots.slice(4).map(slotNode));
  const modifiers = Object.entries(gearBonusLabels)
    .filter(([key]) => gearBonuses?.[key] > 0)
    .map(([key,label]) => `${label} +${fmt(gearBonuses[key])}%`);
  const gearBonusLine = byId("coiProfileGearBonuses");
  gearBonusLine.hidden = modifiers.length === 0;
  gearBonusLine.textContent = modifiers.join(" · ");
}

function updateCommandIdentity(detail) {
  const {hero,skin}=summarizeCommandIdentity(detail);
  const heroText=byId("coiCommandHero");
  if(heroText){
    heroText.hidden=!hero;
    heroText.textContent=hero ? hero.name+(hero.level ? " · Nv. "+formatter.format(hero.level):"") : "";
  }
  const portrait=byId("coiCommandPortrait"),fallback=byId("coiCommandFallback");
  if(portrait&&fallback){
    const use=portrait.querySelector("use"),href=hero?.portraitHref;
    if(href&&use.getAttribute("href")!==href)use.setAttribute("href",href);
    else if(!href)use.removeAttribute("href");
    portrait.toggleAttribute("hidden",!href);
    fallback.hidden=Boolean(href);
  }
  const lordPortrait=byId("coiLordPortrait");
  if(lordPortrait){
    const src=hero?.portraitWebp||"/assets/brand/izzy-king.webp";
    if(lordPortrait.getAttribute("src")!==src)lordPortrait.setAttribute("src",src);
    lordPortrait.alt=hero?("Retrato pintado de "+hero.name):"Retrato pintado do Lorde de Eldoria";
  }
  setText("coiLordName",hero?hero.name:"Lorde de Eldoria");
  setText("coiLordTitle",hero?[hero.title,hero.rarityLabel,hero.level?"Nv. "+formatter.format(hero.level):null].filter(Boolean).join(" · "):"Clash of Izzy Oficial");
  const skinText=byId("coiHudCastleSkin");
  if(skinText){
    skinText.hidden=!skin;
    const modifiers=skin?[["Atk.",skin.attack],["Def.",skin.defense]]
      .filter(([,value])=>value>0).map(([label,value])=>label+" +"+formatter.format(value)+"%"):[];
    skinText.textContent=skin?skin.name+(modifiers.length?" · "+modifiers.join(" · "):""):"";
  }
}

function updateCommandDeck(rawDetail) {
  const view = summarizeKingdomCommand(rawDetail);
  updateCommanderProfile(rawDetail?.playerProfile);
  updateCommandIdentity(rawDetail ?? {});
  setText("coiHudCastle", "Nível " + formatter.format(view.castleLevel || 1));
  setText("coiHudVip", view.vipMaxLevel ? (view.vipLevel > 0 ? `P${formatter.format(view.vipLevel)} / P${formatter.format(view.vipMaxLevel)}` : "Não iniciado") : "—");
  setText("coiHudPower", formatter.format(view.power));
  setText("coiHudArmy", formatter.format(view.armyCount) + " / " + formatter.format(view.troopCapacity));
  if (view.activeOrderCount > 0) {
    const label = view.activeOrderCount === 1 ? "1 ordem em andamento" : formatter.format(view.activeOrderCount) + " ordens em andamento";
    setText("coiHudOrderLabel", label + " · " + view.nextOrderLabel);
    setText("coiHudOrderLink", "Ver ordens");
    const link = byId("coiHudOrderLink");
    if (link) link.href = "#queues";
  } else {
    setText("coiHudOrderLabel", "Sem ordens em andamento");
    setText("coiHudOrderLink", "Ver construções");
    const link = byId("coiHudOrderLink");
    if (link) link.href = "#buildings";
  }
}

const profileButton = byId("coiOpenCommander");
const profilePanel = byId("coiCommanderProfile");
if (profileButton && profilePanel) {
  const profileSummary = profilePanel.querySelector("summary");
  profileButton.addEventListener("click", () => {
    profilePanel.open = !profilePanel.open;
    if (profilePanel.open) {
      profileSummary.focus({preventScroll:true});
      profilePanel.scrollIntoView({block:"start"});
    }
  });
  profileSummary.addEventListener("click", () => {
    if (profilePanel.open) profileButton.focus();
  });
  profilePanel.addEventListener("toggle", () => {
    profileButton.setAttribute("aria-expanded", String(profilePanel.open));
  });
}

window.addEventListener("coi:command-state", event => updateCommandDeck(event.detail));
if (window.__coiCommandSnapshot) updateCommandDeck(window.__coiCommandSnapshot);
