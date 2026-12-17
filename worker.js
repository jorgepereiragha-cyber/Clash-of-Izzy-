import { deploymentMaintenanceEnabled, deploymentMaintenanceResponse } from "./deployment-maintenance.js";
import { recordRouteLatency, routeMetricsSnapshot } from "./scripts/route-metrics.js";
import { checkNicknameAvailability } from "./nickname-availability.js";
import {huntProgressView,huntCombatForKingdom} from "./monster-hunt-state.js";
import {worldMonsterPreview, worldMonstersEnabled, monsterHuntAccountingEnabled} from "./world-monsters.js";
import {parseWorldSector, readWorldSector} from "./world-map-sector.js";
import {explorationProgressView,validateExplorationClaim,explorationClaimRequestKey,validateTerritoryUpgrade,MAP_EXPLORATION_EVENT_TYPE,MAP_TERRITORY_UPGRADE_EVENT_TYPE} from "./map-catalog.js";
import {canonicalWorldEnabled} from "./shared-world-coordinates.js";
import {dispatchMonsterHunt, monsterHuntSettlement} from "./monster-hunt-marches.js";
import {calculateHuntDamage,huntAttackBonusPercent} from "./monster-hunt-policy.js";
import {MONSTER_ENTRIES,monsterApex,monsterEntry} from "./monster-catalog.js";
import {commanderProfile} from "./commander-profile.js";
import { guardTerritoryAttackSettlement } from "./territory-attack-settlement.js";
import { handleWorldChat, dispatchWorldChat } from "./world-chat.js";
export { EldoriaRoom } from "./realtime-room.js";
import { notifyWorldChanged, notifyCommittedRallyMutation } from "./scripts/world-notify.js";
import {worldInvalidationEnabled, shardForPlayerId, roomNameForShard, parseRealtimeShard } from "./scripts/realtime-routing.js";
import { simulateBattle, calculateMarchDuration, applyTierLosses, combatRulesVersion } from "./game-adapter.js";
import { parseTroopUnits, readPersistedTroopUnits, troopUnitsToRows, troopKeyTypeExpr, troopKeyTierExpr } from "./troop-tiers.js";
import { hospitalEnabled,HOSPITAL_PER_LEVEL,HOSPITAL_HEAL_MAX,recoverableLosses,hospitalHealCost,hospitalAdmission } from "./hospital-policy.js";
import { scienceEnabled,SCIENCE_CATALOG,sciencePercent,scienceRequirement,scienceDuration,scienceView,scienceUpgradeCost,hospitalScienceCapacity,imperialScienceCap,imperialCombatBonuses } from "./castle-science.js";
import { EQUIPMENT_CATALOG,EQUIPMENT_PROGRESSION,STARTER_EQUIPMENT_KEYS,EQUIPMENT_RESEARCH } from "./equipment-catalog.js";
import { filterAllianceChatMessage,canModerateAllianceChat,reportAllianceChatSql,deleteAllianceChatSql } from "./alliance-chat-moderation.js";
import { vipShowcase } from "./vip-shop-catalog.js";
import { HERO_TEMPLATES, HERO_RARITY, HERO_STAR_COST, HERO_SUMMON_RARITY_ODDS, heroView, getHeroCombatBonuses, getHeroSummonOdds, resolveHeroPortrait } from "./hero-catalog.js";
import { ANGEL_DEATH_EVENT, getAngelDeathWeekendWindow, simulateAngelDeathAttack, angelDeathRewardForRank, sameAngelDeathAttackUnits } from "./angel-death-event.js";
import { consumeRateLimit } from "./api-rate-limit.js";
import { buildTrigramSearchQuery, fuzzyTokenDistance } from "./search-ranking.js";
import { calculateQueueDurationSeconds } from "./kingdom-queue-rules.js";
import {canEvolve,parseEvolutionQueueKey,evolutionQueueKey,troopStats} from "./troop-catalog.js";
import { cityLayoutConfig, moveCityBuilding, specialCityEnabled } from "./city-layout-rules.js";
import { SPECIAL_CITY_CATALOG, positionSpecialCityBuilding } from "./city-special-buildings.js";
import { advanced4xEnabled,calculateChainProduction,ensureIntermediateResources,upgradeIndustry } from "./intermediate-production.js";
import { DEFENSE_CATALOG,placeCityDefense,movePlacedDefense,defensePowerFromRows } from "./city-defense-rules.js";
import { getKingdomProgression,progressionQueueStatements } from "./player-progression-4x.js";
import { assign4xHero,unassign4xHero,assigned4xHeroLevel,millHeroMultiplier,towerHeroMultiplier } from "./hero-assignments-4x.js";
import { processEmailQueue, requestEmailVerification, verifyEmailToken, getEmailPreferences, updateEmailPreferences, getEmailHistory, queueEmailForInternalPlayer } from "./email-system.js";
import { getValhallaMultipliers, scaleValhallaDurationSeconds, handleValhallaConfig } from "./valhalla-config.js";
import { handleValhallaShop, getValhallaBuffMultipliers } from "./valhalla-shop.js";
import { distributeValhallaDailyRunes } from "./valhalla-rewards.js";
import { handleValhallaAdmin } from "./valhalla-admin.js";
import { handleRally, processDueRallies, detachedTroops, DETACHED_TROOPS_SQL } from "./rally.js";
import {marchCapacity,marchCapacityForKingdom,withinMarchCapacity} from "./march-capacity.js";
import {bestAvailableHero,heroForMarchSettlement,heroGearFromSnapshot,heroFreeGuardSql,heroFreeGuardBindings,heroSnapshotForDispatch} from "./hero-occupancy.js";
import {marchSlots} from "./march-slots.js";
import {handleResourceExpedition,expeditionDispatchEnabled} from "./resource-expedition-api.js";
import {reconcileKingdomResourceExpeditions,reconcileDueResourceExpeditions,listKingdomResourceExpeditions} from "./resource-expeditions.js";
import {loadedSettlementForEnvironment} from "./resource-expedition-overflow.js";
import {expeditionAccountingEnabled,expeditionSlotSuffix,expeditionTroopSuffix,withExpeditionSlotGuard,expeditionOverflowAccessEnabled,expeditionOverflowSettlementEnabled,legacyGatherAdmissionBlocked} from "./resource-expedition-accounting.js";
import { resolveDueMarchKingdoms } from "./march-scheduler-policy.js";
import { inspectExpeditionSchema, inspectExpeditionOverflowSchema } from "./expedition-schema-health.js";
import { ENHANCEMENT_COSTS, FRAGMENT_RECIPES, enhancementLevel, enhancementCost, enhancedStats, reinforcementSetBonus, pveFragmentReward } from "./equipment-enhancement.js";
import {realmStatusView} from "./realm-progression.js";
import {getThroneStatus,assaultThrone} from "./throne-war.js";
import { getPetBonuses, getPetsState, handlePetsRoute } from "./pets.js";
import { getBattleReplay } from "./battle-replay.js";
import { handlePlayerAccountRoute } from "./player-accounts.js";
import { handleMercadoPagoRoute } from "./mercadopago-orders.js";
import { normalizePixEndToEndId, preparePixApproval } from "./pix-reconciliation.js";
import { PANTHEON_SKIN_ITEMS, buildSkinSetGallery } from "./skin-sets.js";
import { DRAGON_BY_KEY, getDragonCombatBonuses, getDragonCollectionView, dragonUpgradeCost } from "./dragon-catalog.js";
import { dragonSnapshotForDispatch, dragonForMarchSettlement, marchDragonView } from "./march-dragon.js";
import { getDragonExpansionView, dragonStanceView } from "./dragon-expansion-catalog.js";
import { getHeroEquipmentExpansionView } from "./hero-equipment-expansion-catalog.js";
import { MASTER_PACK_NAME, MASTER_PACK_BONUSES, masterGrantStatements } from "./master-pack.js";
import { isDailyPackage, DAILY_PACKAGE_COOLDOWN_HOURS } from "./daily-package-offers.js";
import { getLevelPackByName, publicLevelPack, levelPacksEnabledForPlayer, levelPackPriceApproved } from "./level-packs.js";
import PROMO_CONFIG from "./promocao-vip-50.json" with { type: "json" };
import { PROMO_ID, resolveVipPrice, promoCapFor, buildPriceSnapshot } from "./promo-vip-50.js";
import { CASTLE_MAX_LEVEL, CASTLE_VIP_MAX_LEVEL, getCastleVipBonuses, getCastleVipState } from "./castle-vip.js";
import { getVipSvipState, getAllianceTerritoryView } from "./vip-svip-tiers.js";
import { castlePanel } from "./castle-catalog.js";
import { handleDailyReward } from "./daily-rewards.js";
import { GIFT_PACKAGES, claimGiftMail, giftCodesEnabled, publicGiftPackage, redeemGiftCode } from "./mail-gifts.js";
import { handleChristmasPreviewState } from "./christmas-preview-state.js";
import { dailyEventPreview, dailyMissionAttackBonus } from "./daily-event-calendar.js";
import { handleOnboarding } from "./onboarding-bonus.js";
import { handleWelcomePackage, handleFounderSkin, isFounderSkinActive, FOUNDER_BONUSES, sweepExpiredFounderSkinStatements } from "./new-player-package.js";
import {PAID_CASTLE_SKIN_NAMES,skinByName} from "./skin-catalog.js";
import { createSupportCheckout } from "./support-orders.js";
import { betaAccessGuard, betaMaintenanceEnabled, betaMaintenanceResponse } from "./beta-access.js";
import { capacitySyntheticConfigured, capacitySyntheticRun, CAPACITY_SYNTHETIC_EVENT, CAPACITY_START_LIMIT_PER_HOUR, CAPACITY_ACTION_LIMIT_PER_MINUTE } from "./capacity-synthetic.js";
import { productionWindow } from "./production-clock.js";
import {activateCastleShield,castleShieldState,castleShieldsEnabled,containsCastleShield} from "./castle-shield.js";

// Launch edition: keep the full catalog in D1, but expose only six paid skins.
const INITIAL_PAID_SKIN_LIMIT = 6;
const PAID_SKIN_NAME_PLACEHOLDERS = PAID_CASTLE_SKIN_NAMES.map(() => "?").join(",");
const BUILDINGS = {
  castle:{label:"Castelo",wood:300,stone:200,food:0,iron:0},
  barracks:{label:"Quartel",wood:180,stone:90,food:0,iron:0},
  farm:{label:"Fazenda",wood:120,stone:50,food:0,iron:0},
  quarry:{label:"Pedreira",wood:150,stone:60,food:0,iron:0},
  lumber_mill:{label:"Serraria",wood:150,stone:60,food:0,iron:0},
  iron_mine:{label:"Mina de ferro",wood:180,stone:100,food:0,iron:0},
  market:{label:"Mercado",wood:160,stone:80,food:0,iron:0},
  academy:{label:"Centro de Pesquisa Militar",wood:220,stone:160,food:0,iron:0},
  wall:{label:"Muralha",wood:250,stone:250,food:0,iron:0},
  hospital:{label:"Hospital",wood:200,stone:120,food:0,iron:0},
  watchtower:{label:"Torre de vigia",wood:180,stone:140,food:0,iron:0},
  stable:{label:"Estábulo",wood:220,stone:130,food:0,iron:0},
  archery_range:{label:"Campo de arqueiros",wood:190,stone:110,food:0,iron:0},
  siege_workshop:{label:"Oficina de cerco",wood:300,stone:220,food:0,iron:20},
  embassy:{label:"Embaixada",wood:220,stone:180,food:0,iron:0},
  warehouse:{label:"Armazém",wood:170,stone:100,food:0,iron:0}
};
const COSMETIC_SKINS={
 c1:{name:"Pedra Antiga",icon:"🏰",rarity:"comum",theme:"Medieval",price:250,visual:"Pedra clara, bandeiras de reino e acabamento clássico"},
 c2:{name:"Madeira Rústica",icon:"🏚️",rarity:"comum",theme:"Viking",price:250,visual:"Madeira escura, cordas e escudos nórdicos"},
 c3:{name:"Aço Forjado",icon:"⚙️",rarity:"comum",theme:"Industrial",price:250,visual:"Aço escovado e rebites de ferreiro"},
 c4:{name:"Areia do Deserto",icon:"🏜️",rarity:"comum",theme:"Egípcio",price:250,visual:"Pedra dourada e tecidos do deserto"},
 c5:{name:"Gelo Eterno",icon:"❄️",rarity:"comum",theme:"Nórdico",price:250,visual:"Cristais de gelo e brilho azul"},
 c6:{name:"Floresta Verde",icon:"🌲",rarity:"comum",theme:"Élfico",price:250,visual:"Madeira viva e folhagens"},
 c7:{name:"Vulcão",icon:"🌋",rarity:"comum",theme:"Vulcânico",price:250,visual:"Rocha escura e veios incandescentes"},
 c8:{name:"Oceano",icon:"🌊",rarity:"comum",theme:"Marinho",price:250,visual:"Pedra azul e reflexos de água"},
 r1:{name:"Ouro Envelhecido",icon:"👑",rarity:"rara",theme:"Real",price:700,visual:"Ouro antigo e ornamentos reais"},
 r2:{name:"Cristal Azul",icon:"💎",rarity:"rara",theme:"Cristalino",price:700,visual:"Cristais azuis translúcidos"},
 r3:{name:"Esmeralda",icon:"💚",rarity:"rara",theme:"Élfico",price:700,visual:"Jade e entalhes élficos"},
 r4:{name:"Rubi Sangrento",icon:"❤️",rarity:"rara",theme:"Vampírico",price:700,visual:"Rubi escuro e detalhes carmesim"},
 r5:{name:"Ametista",icon:"💜",rarity:"rara",theme:"Arcano",price:700,visual:"Ametista e inscrições arcanas"},
 e1:{name:"Diamante Eterno",icon:"💠",rarity:"épica",theme:"Supremo",price:1500,visual:"Facetas cristalinas e luz prateada"},
 e2:{name:"Fogo Dracônico",icon:"🔥",rarity:"épica",theme:"Dragão",price:1500,visual:"Escamas e veios de fogo"},
 e3:{name:"Trovão Divino",icon:"⚡",rarity:"épica",theme:"Tempestade",price:1500,visual:"Metal de tempestade e faíscas"},
 e4:{name:"Sombra Demoníaca",icon:"👹",rarity:"épica",theme:"Abissal",price:1500,visual:"Obsidiana e fumaça sombria"},
 l1:{name:"Dragão Primordial",icon:"🐉",rarity:"lendária",theme:"Supremo",price:3000,visual:"Escamas ancestrais e brilho dracônico"},
 l2:{name:"Celestial Divino",icon:"✨",rarity:"lendária",theme:"Celestial",price:3000,visual:"Ouro branco e luz celestial"},
 l3:{name:"Caos Primordial",icon:"🌀",rarity:"lendária",theme:"Caos",price:3000,visual:"Runas instáveis e energia cósmica"},
 n1:{name:"Odin — Pai de Todos",icon:"🪶",rarity:"lendária",theme:"Panteão Nórdico",price:2400,visual:"Manto azul-escuro, lança rúnica, dois corvos e brilho de sabedoria"},
 n2:{name:"Thor — Senhor do Trovão",icon:"⚡",rarity:"lendária",theme:"Panteão Nórdico",price:2400,visual:"Armadura de tempestade, Mjölnir e arcos elétricos"},
 n3:{name:"Freyja — Brilho de Fólkvangr",icon:"✨",rarity:"épica",theme:"Panteão Nórdico",price:1800,visual:"Manto dourado, colar Brísingamen e motivos de falcão"},
 n4:{name:"Loki — Véu da Trapaça",icon:"🐍",rarity:"épica",theme:"Panteão Nórdico",price:1800,visual:"Armadura verde e negra, runas mutáveis e ilusões"},
 n5:{name:"Týr — Juramento de Fenrir",icon:"🛡️",rarity:"épica",theme:"Panteão Nórdico",price:1800,visual:"Armadura de juramento, escudo rúnico e luz dourada"},
 n6:{name:"Heimdall — Guardião do Bifröst",icon:"🌈",rarity:"épica",theme:"Panteão Nórdico",price:1800,visual:"Armadura dourada, espada Hofund e aurora Bifröst"}
};
Object.assign(COSMETIC_SKINS, PANTHEON_SKIN_ITEMS);
const COSMETIC_COLLECTIONS=[
 {id:"col_medieval",name:"Coleção Medieval",icon:"🏰",desc:"Complete as skins medievais",skins:["c1","c2","c3"],gems:500,shards:20},
 {id:"col_elemental",name:"Coleção Elemental",icon:"🌊",desc:"Domine os elementos",skins:["c5","c6","c7","c8"],gems:1000,shards:40},
 {id:"col_rara",name:"Mestre das Raras",icon:"💎",desc:"Colecione todas as skins raras",skins:["r1","r2","r3","r4","r5"],gems:2000,shards:60},
 {id:"col_epica",name:"Lenda Épica",icon:"🔥",desc:"Obtenha todas as skins épicas",skins:["e1","e2","e3","e4"],gems:5000,shards:100},
 {id:"col_lendaria",name:"Panteão Lendário",icon:"👑",desc:"Alcance todas as lendárias",skins:["l1","l2","l3"],gems:15000,shards:300},
 {id:"col_norse",name:"Panteão de Asgard",icon:"⚡",desc:"Reúna os seis visuais dos deuses nórdicos",skins:["n1","n2","n3","n4","n5","n6"],gems:5000,shards:200},
 {id:"col_completa",name:"Colecionador Supremo",icon:"🏆",desc:"Complete todas as coleções",skins:[],special:true,gems:50000,shards:1000}
];
const SEASON_END="2026-11-30T23:59:59.000Z";
const SEASONAL_COSMETICS=[
 {id:"s1",name:"Abóbora Assombrada",icon:"🎃",theme:"Halloween",visual:"Lanterna de abóbora, névoa e luz espectral",price:3000},
 {id:"s2",name:"Castelo dos Mortos",icon:"💀",theme:"Necromante",visual:"Pedra tumular, estandartes gastos e névoa",price:4500},
 {id:"s3",name:"Fortaleza Vampírica",icon:"🧛",theme:"Vampiro Lorde",visual:"Veludo escuro, rubis e vitrais carmesim",price:6000},
 {id:"s4",name:"Mansão Fantasma",icon:"👻",theme:"Assombração",visual:"Arquitetura espectral e luz fria",price:5000},
 {id:"s5",name:"Teia Demoníaca",icon:"🕷️",theme:"Aracnídeo",visual:"Obsidiana, seda e detalhes venenosos",price:5500},
 {id:"s6",name:"Noite Eterna",icon:"🦇",theme:"Lenda Sombria",visual:"Asas de morcego, lua negra e aura assombrada",price:12000,legendary:true}
];
const SKIN_FUSIONS=[
 {inputs:["c1","c2","c3"],output:{id:"f_medieval",name:"Fortaleza Medieval Suprema",icon:"🏰",rarity:"fundida",visual:"Pedra nobre, madeira entalhada e aço polido"}},
 {inputs:["c5","c6","c7"],output:{id:"f_elemental",name:"Convergência Elemental",icon:"🌪️",rarity:"fundida",visual:"Gelo, folhas e rocha vulcânica em harmonia"}},
 {inputs:["r1","r2","r3"],output:{id:"f_gemmaster",name:"Mestre dos Diamantes",icon:"💎",rarity:"fundida",visual:"Ouro, cristal azul e esmeralda"}},
 {inputs:["e1","e2","e3"],output:{id:"f_ascendant",name:"Ascensão Divina",icon:"⚡",rarity:"fundida lendária",visual:"Cristal, fogo dracônico e relâmpagos"}},
 {inputs:["e2","e4","r4"],output:{id:"f_demonlord",name:"Senhor Demônio",icon:"👹",rarity:"fundida lendária",visual:"Chamas, obsidiana e rubi"}},
 {inputs:["l1","l2","l3"],output:{id:"f_cosmos",name:"Entidade Cósmica",icon:"🌌",rarity:"fundida mítica",visual:"Escamas ancestrais, luz celestial e runas cósmicas"}}
];
async function ensureCosmeticDefaults(env,kingdomId){
 const initialized=await env.DB.prepare("INSERT OR IGNORE INTO kingdom_cosmetic_wallet(kingdom_id,shards) VALUES(?,150)").bind(kingdomId).run();
 if(initialized.meta.changes){
  const starter=["c1","c2","c3","c4","c5","c6","r1","r2","r3","e1","e2"];
  await env.DB.batch(starter.map(id=>env.DB.prepare("INSERT OR IGNORE INTO kingdom_cosmetics(kingdom_id,item_id,kind) VALUES(?,?,'standard')").bind(kingdomId,id)));
 }
}
async function getCosmeticState(env,kingdomId){
 // Expiração da skin de fundador (30 dias): varre na leitura do state.
 // Tolerante: se a migração 0060 ainda não rodou neste D1, o state segue.
 try{ await env.DB.batch(sweepExpiredFounderSkinStatements(env.DB,kingdomId,new Date().toISOString())); }catch{}
 await ensureCosmeticDefaults(env,kingdomId);
 // Selo de Pioneiro de Izzy (permanente): derivado da linha
 // founder_skin_grants, que nunca é apagada — a pele expira, o selo fica.
 let founderSeal=null;
 try{
  const grant=await env.DB.prepare("SELECT serial,granted_at,expires_at FROM founder_skin_grants WHERE kingdom_id=?").bind(kingdomId).first();
  if(grant)founderSeal={serial:Number(grant.serial),grantedAt:grant.granted_at,expiresAt:grant.expires_at,active:isFounderSkinActive(grant,new Date().toISOString()),art:"/assets/art/skins/izzy-aurora-fundadores.webp",name:"Aurora dos Fundadores"};
 }catch{}
 const [owned,claims,wallet]=await env.DB.batch([
  env.DB.prepare("SELECT item_id,kind,acquired_at,equipped_slot FROM kingdom_cosmetics WHERE kingdom_id=? ORDER BY acquired_at").bind(kingdomId),
  env.DB.prepare("SELECT collection_id FROM kingdom_collection_claims WHERE kingdom_id=?").bind(kingdomId),
  env.DB.prepare("SELECT shards FROM kingdom_cosmetic_wallet WHERE kingdom_id=?").bind(kingdomId)
 ]);
 const gallery=buildSkinSetGallery(owned.results||[]);
 return {owned:owned.results||[],claimed:(claims.results||[]).map(x=>x.collection_id),shards:wallet?.results?.[0]?.shards||0,skins:COSMETIC_SKINS,collections:COSMETIC_COLLECTIONS,seasonal:SEASONAL_COSMETICS,seasonEnd:SEASON_END,seasonActive:Date.now()<Date.parse(SEASON_END),fusions:SKIN_FUSIONS,skinSets:gallery.sets,skinSetBonuses:gallery.bonuses,founderSeal};
}

const HERO_EXP_PER_BOOK=10000;
const HERO_SUMMON_OPTIONS=Object.freeze([{quantity:1,cost:100},{quantity:10,cost:900}]);
// Pity da convocação de heróis, no servidor (nunca no cliente).
// Contador único por reino: o código não tem banners, então não há contador por banner.
// sinceGold = convocações consecutivas sem dourado ANTES da próxima invocação.
// A partir da 70ª sem dourado, a chance de dourado sobe +1pp por convocação, com teto
// de 12%; na 90ª sem dourado o dourado é garantido. As taxas base não mudam.
const HERO_PITY_SOFT_START=70;
const HERO_PITY_SOFT_STEP_PERCENT=1;
const HERO_PITY_GOLD_CAP_PERCENT=12;
const HERO_PITY_HARD_AT=90;
function heroPityGoldChance(sinceGold){
 const pulls=Math.max(0,Number(sinceGold)||0);
 if(pulls>=HERO_PITY_HARD_AT-1)return 100;
 if(pulls>=HERO_PITY_SOFT_START-1)return Math.min(HERO_PITY_GOLD_CAP_PERCENT,HERO_SUMMON_RARITY_ODDS.gold+HERO_PITY_SOFT_STEP_PERCENT*(pulls-HERO_PITY_SOFT_START+2));
 return HERO_SUMMON_RARITY_ODDS.gold;
}
function heroSummonPityState(row){
 const sinceGold=Math.max(0,Math.min(HERO_PITY_HARD_AT-1,Number(row?.since_gold)||0));
 return {sinceGold,goldChancePercent:heroPityGoldChance(sinceGold),hardPityAt:HERO_PITY_HARD_AT,softPityStart:HERO_PITY_SOFT_START,pullsToHardPity:HERO_PITY_HARD_AT-sinceGold};
}
const SHOP_ITEMS={
 food_small:{name:"Saco de Comida",icon:"🌾",desc:"+5.000 comida",price:500,currency:"gold",gives:{food:5000},category:"resources"},
 food_medium:{name:"Carroça de Comida",icon:"🌾",desc:"+25.000 comida",price:2000,currency:"gold",gives:{food:25000},category:"resources"},
 food_large:{name:"Celeiro Real",icon:"🌾",desc:"+150.000 comida",price:10000,currency:"gold",gives:{food:150000},category:"resources"},
 wood_small:{name:"Feixe de Madeira",icon:"🪵",desc:"+5.000 madeira",price:500,currency:"gold",gives:{wood:5000},category:"resources"},
 wood_medium:{name:"Carga de Madeira",icon:"🪵",desc:"+25.000 madeira",price:2000,currency:"gold",gives:{wood:25000},category:"resources"},
 wood_large:{name:"Estoque Real",icon:"🪵",desc:"+150.000 madeira",price:10000,currency:"gold",gives:{wood:150000},category:"resources"},
 stone_small:{name:"Saco de Pedra",icon:"🪨",desc:"+5.000 pedra",price:500,currency:"gold",gives:{stone:5000},category:"resources"},
 stone_medium:{name:"Carga de Pedra",icon:"🪨",desc:"+25.000 pedra",price:2000,currency:"gold",gives:{stone:25000},category:"resources"},
 stone_large:{name:"Reserva de Pedra",icon:"🪨",desc:"+150.000 pedra",price:10000,currency:"gold",gives:{stone:150000},category:"resources"},
 iron_small:{name:"Saco de Ferro",icon:"⛓️",desc:"+5.000 ferro",price:500,currency:"gold",gives:{iron:5000},category:"resources"},
 iron_medium:{name:"Carga de Ferro",icon:"⛓️",desc:"+25.000 ferro",price:2000,currency:"gold",gives:{iron:25000},category:"resources"},
 iron_large:{name:"Reserva de Ferro",icon:"⛓️",desc:"+150.000 ferro",price:10000,currency:"gold",gives:{iron:150000},category:"resources"},
 gold_small:{name:"Bolsa de Ouro",icon:"🪙",desc:"+10.000 ouro",price:100,currency:"gems",gives:{gold:10000},category:"resources"},
 gold_large:{name:"Baú de Ouro",icon:"🪙",desc:"+100.000 ouro",price:800,currency:"gems",gives:{gold:100000},category:"resources"},
 acc_5min:{name:"Acelerador 5 min",icon:"⚡",desc:"Item de aceleração de construção",price:20,currency:"gems",gives:{acc_5min:1},category:"accelerators"},
 acc_1h:{name:"Acelerador 1 hora",icon:"⚡",desc:"Item de aceleração de construção",price:50,currency:"gems",gives:{acc_1h:1},category:"accelerators"},
 acc_8h:{name:"Acelerador 8 horas",icon:"⚡",desc:"Item de aceleração de construção",price:200,currency:"gems",gives:{acc_8h:1},category:"accelerators"},
 acc_1d:{name:"Acelerador 1 dia",icon:"⚡",desc:"Item de aceleração de construção",price:400,currency:"gems",gives:{acc_1d:1},category:"accelerators"},
 train_1h:{name:"Acelerador de Treino 1h",icon:"⚔️",desc:"Item de aceleração de treinamento",price:60,currency:"gems",gives:{train_1h:1},category:"accelerators"},
 train_8h:{name:"Acelerador de Treino 8h",icon:"⚔️",desc:"Item de aceleração de treinamento",price:250,currency:"gems",gives:{train_8h:1},category:"accelerators"},
 res_1h:{name:"Acelerador de Pesquisa 1h",icon:"🔬",desc:"Item de aceleração de pesquisa",price:70,currency:"gems",gives:{res_1h:1},category:"accelerators"},
 res_8h:{name:"Acelerador de Pesquisa 8h",icon:"🔬",desc:"Item de aceleração de pesquisa",price:280,currency:"gems",gives:{res_8h:1},category:"accelerators"},
 shield_8h:{name:"Escudo 8 horas",icon:"🛡️",desc:"Item de proteção para o reino",price:300,currency:"gems",gives:{shield_8h:1},category:"special"},
 shield_3d:{name:"Escudo 3 dias",icon:"🛡️",desc:"Item de proteção para o reino",price:1000,currency:"gems",gives:{shield_3d:1},category:"special"},
 hero_exp:{name:"Livro de EXP",icon:"📖",desc:"+10.000 EXP para herói",price:200,currency:"gems",gives:{hero_exp:1},category:"special"},
 pack_starter:{name:"Pacote Iniciante",icon:"🎁",desc:"50k comida + 50k madeira + 10 aceleradores de 1h",price:500,currency:"gems",gives:{food:50000,wood:50000,acc_1h:10},category:"packages",originalPrice:800},
 pack_war:{name:"Pacote Guerra",icon:"⚔️",desc:"100k comida + aceleradores de treino e construção",price:1500,currency:"gems",gives:{food:100000,train_1h:20,acc_1h:10},category:"packages",originalPrice:2500},
 pack_legend:{name:"Pacote Lendário",icon:"👑",desc:"500k comida + 500k madeira + aceleradores + escudos + livros",price:5000,currency:"gems",gives:{food:500000,wood:500000,acc_1d:20,shield_8h:10,hero_exp:5},category:"packages",originalPrice:9000}
};
const MERCHANT_POOL=[
 {id:"food_large",stock:3,discount:.70},{id:"wood_large",stock:3,discount:.70},
 {id:"acc_1d",stock:5,discount:.60},{id:"acc_8h",stock:5,discount:.65},
 {id:"train_8h",stock:5,discount:.65},{id:"res_8h",stock:3,discount:.70},
 {id:"shield_3d",stock:2,discount:.60},{id:"hero_exp",stock:5,discount:.75},
 {id:"pack_war",stock:1,discount:.80},{id:"gold_large",stock:2,discount:.50},
 {id:"pack_starter",stock:2,discount:.70},{id:"food_medium",stock:4,discount:.65}
];
const SHOP_CYCLE_MS=8*60*60*1000;
const MERCHANT_EXCHANGE_POOL=[
 {id:"wood_acc_5min",name:"Madeira por aceleração",description:"Troque madeira excedente por 5 minutos de construção.",costs:{wood:2500},reward:{item:"acc_5min",quantity:1},stock:5},
 {id:"stone_acc_5min",name:"Pedra por aceleração",description:"Troque pedra por 5 minutos de construção.",costs:{stone:2000},reward:{item:"acc_5min",quantity:1},stock:5},
 {id:"food_train_1h",name:"Provisões de recrutamento",description:"Troque comida por 1 hora de aceleração de treino.",costs:{food:12000},reward:{item:"train_1h",quantity:1},stock:3},
 {id:"iron_train_1h",name:"Ferro de guerra",description:"Troque ferro por 1 hora de aceleração de treino.",costs:{iron:900},reward:{item:"train_1h",quantity:1},stock:3},
 {id:"wood_stone_build_1h",name:"Materiais de construção",description:"Troque madeira e pedra por 1 hora de construção.",costs:{wood:9000,stone:5000},reward:{item:"acc_1h",quantity:1},stock:2},
 {id:"iron_stone_research_1h",name:"Materiais de pesquisa",description:"Troque ferro e pedra por 1 hora de pesquisa.",costs:{iron:1200,stone:3000},reward:{item:"res_1h",quantity:1},stock:2},
 {id:"mixed_build_8h",name:"Contrato de fortificação",description:"Grande troca por 8 horas de construção.",costs:{wood:45000,stone:30000,iron:5000},reward:{item:"acc_8h",quantity:1},stock:1},
 {id:"gold_research_8h",name:"Tratado dos estudiosos",description:"Troque ouro por 8 horas de pesquisa.",costs:{gold:12000},reward:{item:"res_8h",quantity:1},stock:1}
];
const HERO_FRAGMENT_SHOP={
 white:{quantity:5,costs:{gold:1800,food:2500},stock:2},
 blue:{quantity:5,costs:{gold:5200,food:7000},stock:2},
 purple:{quantity:5,costs:{gold:14500,food:18000},stock:1},
 gold:{quantity:5,costs:{gold:42000,food:36000},stock:1}
};
function rotatingPick(pool,cycle,count){
 const values=[...pool],seed=(cycle*2246822519+3266489917)>>>0;
 let x=seed||1;
 const rand=()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;};
 for(let i=values.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[values[i],values[j]]=[values[j],values[i]];}
 return values.slice(0,count);
}
function merchantExchangeOffers(cycle){
 return rotatingPick(MERCHANT_EXCHANGE_POOL,cycle,6);
}
async function getHeroShopState(env,kingdomId,cycle=merchantCycle()){
 const [heroes,stocks]=await env.DB.batch([
  env.DB.prepare("SELECT hero_key,rarity,stars,fragments FROM hero_inventory WHERE kingdom_id=? ORDER BY rarity DESC,hero_key").bind(kingdomId),
  env.DB.prepare("SELECT item_id,stock FROM merchant_stock WHERE kingdom_id=? AND cycle_id=? AND item_id LIKE 'hero_frag_%'").bind(kingdomId,cycle)
 ]);
 const stock=Object.fromEntries((stocks.results||[]).map(row=>[row.item_id,Number(row.stock)||0]));
 const offers=(heroes.results||[]).map(hero=>{
  const rule=HERO_FRAGMENT_SHOP[hero.rarity];
  if(!rule)return null;
  const itemId="hero_frag_"+hero.hero_key;
  return {id:itemId,heroKey:hero.hero_key,name:HERO_TEMPLATES[hero.hero_key]?.name||hero.hero_key,rarity:hero.rarity,stars:Number(hero.stars)||1,fragments:Number(hero.fragments)||0,quantity:rule.quantity,costs:rule.costs,stock:stock[itemId]??rule.stock,description:"Fragmentos para evoluir este herói. A compra só aparece para heróis já recrutados."};
 }).filter(Boolean);
 return {cycle,refreshAt:(cycle+1)*SHOP_CYCLE_MS,offers};
}
function merchantCycle(now=Date.now()){return Math.floor(now/SHOP_CYCLE_MS);}
function merchantRotationError(body,cycle){
 if(body.cycle===undefined||body.cycle===cycle)return null;
 return json({error:"A caravana renovou as ofertas. Confira os preços e o estoque da nova rotação.",code:"MERCHANT_ROTATION_CHANGED"},409);
}
function merchantOffers(cycle){
 const pool=[...MERCHANT_POOL],seed=(cycle*2654435761)>>>0;
 let x=seed||1;const rand=()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;};
 for(let i=pool.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}
 return pool.slice(0,8).map(o=>({id:o.id,stock:o.stock,discount:Math.round((1-o.discount)*100),price:Math.max(1,Math.floor(SHOP_ITEMS[o.id].price*o.discount))}));
}
async function getShopState(env,kingdomId){
 const serverTime=Date.now(),cycle=merchantCycle(serverTime),offers=merchantOffers(cycle),exchanges=merchantExchangeOffers(cycle);
 const [rows,inventory]=await env.DB.batch([
  env.DB.prepare("SELECT item_id,stock FROM merchant_stock WHERE kingdom_id=? AND cycle_id=?").bind(kingdomId,cycle),
  env.DB.prepare("SELECT item_id,quantity FROM shop_inventory WHERE kingdom_id=? AND quantity>0 ORDER BY item_id").bind(kingdomId)
 ]);
 const stock=Object.fromEntries((rows.results||[]).map(r=>[r.item_id,r.stock]));
 return {
  cycle,serverTime,refreshAt:(cycle+1)*SHOP_CYCLE_MS,
  offers:offers.map(o=>({...SHOP_ITEMS[o.id],id:o.id,price:o.price,discount:o.discount,stock:stock[o.id]??o.stock,originalPrice:SHOP_ITEMS[o.id].price})),
  exchangeOffers:exchanges.map(o=>({...o,stock:stock[o.id]??o.stock,rewardName:SHOP_ITEMS[o.reward.item]?.name||o.reward.item})),
  items:SHOP_ITEMS,inventory:inventory.results||[],castleShield:await castleShieldState(env,kingdomId)
 };
}
function rollHeroRarity(goldChancePercent=HERO_SUMMON_RARITY_ODDS.gold){
 const goldChance=Math.min(100,Math.max(0,Number(goldChancePercent)||0));
 const n=crypto.getRandomValues(new Uint32Array(1))[0]/4294967296*100;
 // Sem dourado, as demais raridades mantêm a proporção das taxas base.
 const scale=(100-goldChance)/(100-HERO_SUMMON_RARITY_ODDS.gold);
 let cumulative=0;
 for(const [rarity,percentage] of Object.entries(HERO_SUMMON_RARITY_ODDS)){
  cumulative+=rarity==="gold"?goldChance:percentage*scale;
  if(n<cumulative)return rarity;
 }
 return "gold";
}
function heroExperience(level,experience,gained,cap){
 let xp=experience+gained;
 while(level<cap&&xp>=level*50){xp-=level*50;level++;}
 return {level,experience:xp,gained};
}
const TROOP_CAPACITY_PER_BARRACKS_LEVEL = 500;
const UNITS = {
  militia:{label:"Milícia",food:12,wood:2,iron:0,power:2},
  swordsman:{label:"Espadachim",food:22,wood:4,iron:3,power:5},
  spearman:{label:"Lanceiro",food:18,wood:5,iron:2,power:4},
  archer:{label:"Arqueiro",food:20,wood:7,iron:1,power:5},
  cavalry:{label:"Cavalaria",food:35,wood:8,iron:8,power:9},
  knight:{label:"Cavaleiro",food:50,wood:10,iron:15,power:14},
  mage:{label:"Mago",food:42,wood:18,iron:10,power:12},
  crossbowman:{label:"Besteiro",food:28,wood:9,iron:5,power:7},
  catapult:{label:"Catapulta",food:70,wood:45,iron:20,power:22},
  ram:{label:"Aríete",food:60,wood:55,iron:18,power:20},
  trebuchet:{label:"Trabuco",food:90,wood:75,iron:30,power:30}
};
const TRAINING_FACILITIES=Object.freeze({
 militia:"barracks",swordsman:"barracks",spearman:"barracks",
 archer:"archery_range",crossbowman:"archery_range",cavalry:"stable",knight:"stable",
 mage:"academy",catapult:"siege_workshop",ram:"siege_workshop",trebuchet:"siege_workshop"
});
const TRAINING_OPTIONS=Object.fromEntries(Object.entries(UNITS).map(([unit,{food,wood,iron}])=>[
 unit,{building:TRAINING_FACILITIES[unit],cost:{food,wood,iron}}
]));
// Recebedor Pix é configurado só por secret no Cloudflare (não embutir CPF no repo).
function nubankPixKey(env){
  const key=String(env.NUBANK_PIX_KEY||"").trim().replace(/[.\-\s]/g,"");
  if(!/^\d{11}$/.test(key)||/^(\d)\1{10}$/.test(key))return null;
  const digits=[...key].map(Number);
  for(const size of [9,10]){
    const sum=digits.slice(0,size).reduce((acc,digit,index)=>acc+digit*(size+1-index),0);
    const mod=(sum*10)%11;
    if((mod===10?0:mod)!==digits[size])return null;
  }
  return key;
}
function nubankPixReady(env){
  return env.NUBANK_PIX_ENABLED==="true"&&env.NUBANK_PIX_RECEIVER_VERIFIED==="true"&&Boolean(nubankPixKey(env));
}
function json(data,status=200,extraHeaders={}){return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","X-Content-Type-Options":"nosniff","Referrer-Policy":"strict-origin-when-cross-origin","X-Frame-Options":"DENY","Cache-Control":"no-store",...extraHeaders}})}
function b64url(bytes){return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"")}
async function sign(payload,secret){
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const body=b64url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(body));
  return body+"."+b64url(sig);
}
async function verify(token,secret){
  try{
    // Signatures cover precisely two components. Extra segments must not
    // create alternate encodings of the same authenticated identity.
    if(typeof token!=="string"||token.length>4096)return false;
    const parts=token.split(".");
    if(parts.length!==2||parts.some(part=>!/^[A-Za-z0-9_-]+$/.test(part)))return false;
    const [body,signature]=parts;
    const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
    const bytes=Uint8Array.from(atob(signature.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
    if(!await crypto.subtle.verify("HMAC",key,bytes,new TextEncoder().encode(body)))return false;
    const payload=JSON.parse(atob(body.replace(/-/g,"+").replace(/_/g,"/")));
    return payload.exp>Math.floor(Date.now()/1000)?payload:false;
  }catch{return false}
}
async function rateLimitDecision(env,scope,identity,limit,windowSeconds){
  if(!env.DB||!env.SESSION_SECRET)return json({error:"Proteção temporariamente indisponível."},503);
  try{
    const result=await consumeRateLimit({db:env.DB,secret:env.SESSION_SECRET,scope,identity,limit,windowSeconds});
    if(result.allowed)return null;
    return json({error:"Muitas tentativas. Aguarde antes de tentar novamente."},429,{"Retry-After":String(result.retryAfterSeconds)});
  }catch(error){
    console.error("rate_limit_unavailable",String(error?.message||error));
    return json({error:"Proteção temporariamente indisponível."},503);
  }
}
async function readBody(request,maxBytes=32768){
 const declaredLength=Number(request.headers.get("content-length")||0);
 if(declaredLength>maxBytes)return {__bodyError:"payload_too_large"};
 if(!request.body)return {};
 const reader=request.body.getReader(),chunks=[];
 let total=0;
 try{
  while(true){
   const part=await reader.read();if(part.done)break;
   total+=part.value.byteLength;
   if(total>maxBytes){await reader.cancel();return {__bodyError:"payload_too_large"}}
   chunks.push(part.value);
  }
  const bytes=new Uint8Array(total);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}
  const parsed=JSON.parse(new TextDecoder().decode(bytes));
  if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))return {__bodyError:"invalid_json"};
  return parsed;
 }catch{return {__bodyError:"invalid_json"}}
}
// One D1 read per authenticated request. Password-linked sessions take
// precedence over Google-only links; null means an unprotected guest kingdom.
async function sessionVersionForPlayer(env,playerId){
  const row=await env.DB.prepare(
    "SELECT COALESCE(a.session_version,g.session_version) AS version FROM players p " +
    "LEFT JOIN player_accounts a ON a.player_id=p.id " +
    "LEFT JOIN google_account_links g ON g.player_id=p.id WHERE p.player_id=?"
  ).bind(playerId).first();
  // A signed token for a deleted player must not be treated as a guest.
  if(!row)return null;
  return row?.version ?? undefined;
}
async function gameIdentity(request,env){
  const header=request.headers.get("Authorization")||"";
  const token=header.startsWith("Bearer ")?header.slice(7):"";
  const p=env.SESSION_SECRET?await verify(token,env.SESSION_SECRET):false;
  if(!p||p.scope!=="game"||!p.sub)return null;
  // Tokens anônimos antigos são rejeitados assim que Google é vinculado.
  const version=await sessionVersionForPlayer(env,String(p.sub));
  if(version===null)return null;
  if(version!==undefined){
    if(!Number.isSafeInteger(p.av)||p.av!==Number(version))return null;
  }else if(p.av!==undefined)return null;
  return String(p.sub);
}
const WORLD_RESOURCE_SITES=[
  ["forest_east","Bosque Antigo","forest",18,12,"wood"],
  ["forest_west","Bosque Nebuloso","forest",-22,8,"wood"],
  ["golden_fields","Campos Dourados","plains",12,-24,"food"],
  ["fertile_vale","Vale Fértil","plains",-18,-20,"food"],
  ["north_quarry","Pedreira do Norte","mountain",30,18,"stone"],
  ["grey_rock","Rochedo Cinzento","mountain",-32,-14,"stone"],
  ["iron_vein","Veio de Ferro","mountain",34,-25,"iron"],
  ["old_mine","Mina Abandonada","mountain",-35,28,"iron"]
];
// Match the promotion audit: a pair is too close when both axis gaps are < 8.
const CASTLE_MIN_SPACING=8;
const castlePositionClear=(region)=>`NOT EXISTS(SELECT 1 FROM kingdoms k WHERE k.map_region=${region} AND k.map_x>pos.x-${CASTLE_MIN_SPACING} AND k.map_x<pos.x+${CASTLE_MIN_SPACING} AND k.map_z>pos.z-${CASTLE_MIN_SPACING} AND k.map_z<pos.z+${CASTLE_MIN_SPACING})`;
export async function ensureKingdom(env,playerId){
  // The entire foundation is one transaction. A random guard identifies
  // only the kingdom inserted by this invocation, never a legacy kingdom.
  const actionId=crypto.randomUUID();
  const guard="EXISTS(SELECT 1 FROM kingdom_events e WHERE e.kingdom_id=k.id AND e.event_type='__internal_action_guard' AND e.payload_json=?)";
  const fresh=" FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=? AND "+guard;
  const seed=(sql,...params)=>env.DB.prepare(sql+fresh).bind(...params,playerId,actionId);
  await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO players(player_id,name,gems) VALUES(?,?,?)").bind(playerId,"Lorde do Reino",50),
    // A região e a posição são reservadas no mesmo INSERT para evitar
    // dois castelos na mesma coordenada. Nunca remapear reinos antigos.
    env.DB.prepare(canonicalWorldEnabled(env)?
      // Scan a bounded window of future slots inside the atomic foundation batch.
      // Realm 1 is the canonical destination for new canonical-world players. Legacy regions
      // and existing castles remain untouched until a separately audited migration.
      "WITH RECURSIVE candidates(slot) AS (SELECT COALESCE(MAX(map_slot)+1,0) FROM kingdoms WHERE map_region=1 "+
      "UNION ALL SELECT slot+1 FROM candidates WHERE slot<(SELECT COALESCE(MAX(map_slot)+128,127) FROM kingdoms WHERE map_region=1)), "+
      "positions AS (SELECT slot,((slot%20)-10)*5 AS x,(CAST(slot/20 AS INTEGER)-10)*5 AS z FROM candidates), "+
      "reserved(x,z,clearance) AS (VALUES(0,0,10),"+WORLD_RESOURCE_SITES.map(site=>`(${site[3]},${site[4]},5)`).join(",")+"), "+
      "next_slot AS (SELECT pos.slot,pos.x,pos.z FROM positions pos "+
      "WHERE "+castlePositionClear("1")+" "+
      "AND NOT EXISTS(SELECT 1 FROM world_territories t WHERE t.map_region=1 AND t.x>pos.x-5 AND t.x<pos.x+5 AND t.z>pos.z-5 AND t.z<pos.z+5) "+
      "AND NOT EXISTS(SELECT 1 FROM resource_nodes n WHERE n.map_x>pos.x-5 AND n.map_x<pos.x+5 AND n.map_y>pos.z-5 AND n.map_y<pos.z+5) "+
      "AND NOT EXISTS(SELECT 1 FROM world_monsters m WHERE m.map_region=1 AND m.x>pos.x-5 AND m.x<pos.x+5 AND m.z>pos.z-5 AND m.z<pos.z+5) "+
      "AND NOT EXISTS(SELECT 1 FROM reserved p WHERE ABS(p.x-pos.x)<p.clearance AND ABS(p.z-pos.z)<p.clearance) ORDER BY pos.slot LIMIT 1), "+
      // If the window is full, start the next row beyond every reserved footprint.
      // Otherwise each retry would scan the same blocked slots.
      "frontier(row_number) AS (SELECT CAST(MAX("+
      "COALESCE((SELECT MAX(map_z) FROM kingdoms WHERE map_region=1),0)+"+CASTLE_MIN_SPACING+","+
      "COALESCE((SELECT MAX(z) FROM world_territories WHERE map_region=1),0)+5,"+
      "COALESCE((SELECT MAX(map_y) FROM resource_nodes),0)+5,"+
      "COALESCE((SELECT MAX(z) FROM world_monsters WHERE map_region=1),0)+5,"+
      "(SELECT MAX(z+clearance) FROM reserved),"+
      "(SELECT MAX(z) FROM positions))/5 AS INTEGER)+11 WHERE NOT EXISTS(SELECT 1 FROM next_slot)), "+
      "chosen AS (SELECT slot,x,z FROM next_slot UNION ALL SELECT row_number*20,-50,(row_number-10)*5 FROM frontier) "+
      "INSERT INTO kingdoms(player_id,kingdom_name,food,wood,stone,iron,gold,last_production_at,map_region,map_slot,map_x,map_z) "+
      "SELECT p.id,?,?,?,?,?,?,?,1,slot,x,z FROM chosen CROSS JOIN players p WHERE p.player_id=? AND NOT EXISTS(SELECT 1 FROM kingdoms WHERE player_id=p.id)"
      :
      // Keep legacy realm routing, but do not create new spacing violations
      // while canonical gameplay is disabled or being staged for promotion.
      "WITH RECURSIVE destination AS (SELECT MAX(COALESCE((SELECT MAX(realm_id) FROM realm_openings),1),"+
      "CASE WHEN (SELECT COUNT(*) FROM kingdoms)>=1000 THEN 3 WHEN (SELECT COUNT(*) FROM kingdoms)>=700 THEN 2 ELSE 1 END) AS realm_id), "+
      "start AS (SELECT realm_id,MAX(0,COALESCE((SELECT MAX(map_slot)+1 FROM kingdoms WHERE map_region=destination.realm_id),0)) AS slot FROM destination), "+
      "candidates(realm_id,slot,offset) AS (SELECT realm_id,slot,0 FROM start UNION ALL SELECT realm_id,slot+1,offset+1 FROM candidates WHERE offset<127), "+
      "positions AS (SELECT realm_id,slot,((slot%20)-10)*5 AS x,(CAST(slot/20 AS INTEGER)-10)*5 AS z FROM candidates), "+
      "next_slot AS (SELECT pos.realm_id,pos.slot,pos.x,pos.z FROM positions pos WHERE "+castlePositionClear("pos.realm_id")+" ORDER BY pos.slot LIMIT 1), "+
      "frontier AS (SELECT d.realm_id,CAST(MAX((SELECT MAX(z) FROM positions),"+
      "COALESCE((SELECT MAX(map_z) FROM kingdoms WHERE map_region=d.realm_id),0)+"+CASTLE_MIN_SPACING+")/5 AS INTEGER)+11 AS row_number "+
      "FROM destination d WHERE NOT EXISTS(SELECT 1 FROM next_slot)), "+
      "chosen AS (SELECT realm_id,slot,x,z FROM next_slot UNION ALL SELECT realm_id,row_number*20,-50,(row_number-10)*5 FROM frontier) "+
      "INSERT INTO kingdoms(player_id,kingdom_name,food,wood,stone,iron,gold,last_production_at,map_region,map_slot,map_x,map_z) "+
      "SELECT p.id,?,?,?,?,?,?,?,realm_id,slot,x,z FROM chosen CROSS JOIN players p WHERE p.player_id=? AND NOT EXISTS(SELECT 1 FROM kingdoms WHERE player_id=p.id)"
    // Credit the welcome letter as part of the new kingdom, never on re-entry.
    ).bind("Reino do Clash of Izzy",5000+1000,5000+500,3000,1000,1000,new Date().toISOString(),playerId),
    env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT k.id,'__internal_action_guard',? FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=? AND changes()=1").bind(actionId,playerId),
    ...Object.keys(BUILDINGS).map((key,i)=>seed("INSERT INTO kingdom_buildings(kingdom_id,building_type,level,position_x,position_z) SELECT k.id,?,1,?,?",key,((i%4)-1.5)*7,Math.floor(i/4)*7-7)),
    ...Object.keys(UNITS).map(key=>seed("INSERT OR IGNORE INTO army_units(kingdom_id,unit_type,tier,quantity) SELECT k.id,?,1,?",key,key==="militia"?30:0)),
    seed("INSERT INTO heroes(kingdom_id,hero_key,hero_name,rarity) SELECT k.id,'kael_sunwarden','Kael, Guardião do Sol','rare'"),
    seed("INSERT INTO dragons(kingdom_id,dragon_key,dragon_name) SELECT k.id,'ember_wyrm','Brasa'"),
    seed("INSERT INTO kingdom_dragons(kingdom_id,dragon_key,source) SELECT k.id,'ember_wyrm','starter'"),
    seed("INSERT INTO kingdom_mailbox(kingdom_id,source_key,title,body,reward_key,claimed_at,read_at) SELECT k.id,'welcome:v1','Boas-vindas ao Clash of Izzy','Foram entregues automaticamente 1.000 de comida e 500 de madeira ao seu reino.','welcome_v1',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP"),
    env.DB.prepare("INSERT INTO kingdom_pets(kingdom_id,pet_id,level,experience,is_active) SELECT k.id,'pet_raven',1,0,1"+fresh+" AND EXISTS(SELECT 1 FROM pet_catalog WHERE id='pet_raven' AND active=1)").bind(playerId,actionId),
    // Legacy population unlocks must never create extra realms in canonical single-world mode.
    env.DB.prepare("INSERT OR IGNORE INTO realm_openings(realm_id) SELECT 2 WHERE (SELECT COUNT(*) FROM kingdoms)>=700 AND ?=1").bind(canonicalWorldEnabled(env)?0:1),
    env.DB.prepare("INSERT OR IGNORE INTO realm_openings(realm_id) SELECT 3 WHERE (SELECT COUNT(*) FROM kingdoms)>=1000 AND ?=1").bind(canonicalWorldEnabled(env)?0:1),
    env.DB.prepare("INSERT OR IGNORE INTO world_territories(territory_key,name,terrain,x,z,level,resource_type,resource_rate,territory_kind,map_region,shield_until) "+
      "SELECT 'royal_throne_'||realm_id,'Trono Imperial do Clash of Izzy','royal',0,0,30,NULL,0,'resource',realm_id,datetime(unlocked_at,'+35 days') FROM realm_openings WHERE (?=0 OR realm_id=1)").bind(canonicalWorldEnabled(env)?1:0),
    env.DB.prepare("INSERT OR IGNORE INTO realm_thrones(realm_id,territory_id,shield_until) "+
      "SELECT r.realm_id,t.id,datetime(r.unlocked_at,'+35 days') FROM realm_openings r "+
      "JOIN world_territories t ON t.territory_key='royal_throne_'||r.realm_id AND t.map_region=r.realm_id WHERE (?=0 OR r.realm_id=1)").bind(canonicalWorldEnabled(env)?1:0),
    seed("INSERT INTO world_territories(territory_key,name,terrain,x,z,owner_kingdom_id,level,resource_type,resource_rate,territory_kind,map_region) SELECT 'kingdom_castle_'||k.id,'Castelo de '||k.kingdom_name,'plains',k.map_x,k.map_z,k.id,k.castle_level,'castle',0,'castle',k.map_region"),
    env.DB.prepare("DELETE FROM kingdom_events WHERE event_type='__internal_action_guard' AND payload_json=? AND kingdom_id=(SELECT k.id FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?)").bind(actionId,playerId)
  ]);
  const k=await env.DB.prepare("SELECT k.id FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?").bind(playerId).first();
  if(!k)throw new Error("Não foi possível reservar o castelo");
  const kingdom=await env.DB.prepare("SELECT id,kingdom_name,castle_level,map_x,map_z,map_region FROM kingdoms WHERE id=?").bind(k.id).first();
  await env.DB.prepare(
    "INSERT OR IGNORE INTO world_territories(territory_key,name,terrain,x,z,owner_kingdom_id,level,resource_type,resource_rate,territory_kind,map_region) VALUES(?,?,'plains',?,?,?,?,'castle',0,'castle',?)"
  ).bind("kingdom_castle_"+k.id,"Castelo de "+(kingdom?.kingdom_name||"Clash of Izzy"),kingdom?.map_x||0,kingdom?.map_z||0,k.id,kingdom?.castle_level||1,Number(kingdom?.map_region)||1).run();
  await recalculateKingdomStats(env,k.id);
  await recalculateKingdomPower(env,k.id);
  return k.id;
}
async function scaleKingdomQueueDurationSeconds(env,kingdomId,baseSeconds,queueType,valhallaMultipliers){
  const seasonal=scaleValhallaDurationSeconds(baseSeconds,valhallaMultipliers);
  if(queueType!=="construction"){
    const key=queueType==="research"?"scholarship":queueType==="training"?"conscription":null;
    if(!key||!scienceEnabled(env))return seasonal;
    const tech=await env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key=?").bind(kingdomId,key).first();
    return scienceDuration(seasonal,key,tech?.level);
  }
  const buffs=await getValhallaBuffMultipliers(env,kingdomId);
  return Math.max(10,Math.floor(seasonal/Math.max(1,buffs.buildSpeed)));
}
async function recalculateKingdomStats(env,kingdomId){
  const reads=await env.DB.batch([
    env.DB.prepare("SELECT food,wood,stone,iron,gold,wall_hp,castle_level FROM kingdoms WHERE id=?").bind(kingdomId),
    env.DB.prepare("SELECT building_type,level FROM kingdom_buildings WHERE kingdom_id=?").bind(kingdomId)
  ]);
  const kingdom=reads[0]?.results?.[0]||null;
  const rows=reads[1];
  if(!kingdom)return null;
  const levels=Object.fromEntries((rows.results||[]).map(row=>[row.building_type,Math.max(0,Number(row.level)||0)]));
  const warehouse=levels.warehouse||1;
  const capacities={
    food:50000+warehouse*20000+(levels.farm||1)*1500,
    wood:50000+warehouse*20000+(levels.lumber_mill||1)*1500,
    stone:30000+warehouse*12000+(levels.quarry||1)*1000,
    iron:25000+warehouse*12000+(levels.iron_mine||1)*750,
    gold:20000+warehouse*8000+(levels.market||1)*500
  };
  const wallMax=5000+(levels.wall||1)*5000;
  let defense=50+(levels.wall||1)*40+(levels.watchtower||0)*50+(Number(kingdom.castle_level)||1)*10;
  if(advanced4xEnabled(env)){
    const defenseRows=await env.DB.prepare("SELECT defense_type,level FROM city_defenses WHERE kingdom_id=?").bind(kingdomId).all();
    defense+=Math.floor(defensePowerFromRows(defenseRows.results||[])*towerHeroMultiplier(await assigned4xHeroLevel(env,kingdomId,"defense:tower")));
  }
  await env.DB.prepare(
    "UPDATE kingdoms SET food_capacity=MAX(?,food),wood_capacity=MAX(?,wood),stone_capacity=MAX(?,stone),iron_capacity=MAX(?,iron),gold_capacity=MAX(?,gold),wall_max_hp=?,wall_hp=MIN(wall_hp,?),defense_power=? WHERE id=?"
  ).bind(capacities.food,capacities.wood,capacities.stone,capacities.iron,capacities.gold,wallMax,wallMax,defense,kingdomId).run();
  return {capacities,wallMax,defense};
}
async function recalculateKingdomPower(env,kingdomId){
  const reads=await env.DB.batch([
    env.DB.prepare("SELECT building_type,level FROM kingdom_buildings WHERE kingdom_id=?").bind(kingdomId),
    env.DB.prepare("SELECT unit_type,tier,quantity FROM army_units WHERE kingdom_id=?").bind(kingdomId),
    env.DB.prepare("SELECT research_key,level FROM research WHERE kingdom_id=?").bind(kingdomId),
    env.DB.prepare("SELECT level FROM heroes WHERE kingdom_id=?").bind(kingdomId),
    env.DB.prepare("SELECT level FROM dragons WHERE kingdom_id=?").bind(kingdomId),
    env.DB.prepare("SELECT prestige FROM kingdoms WHERE id=?").bind(kingdomId)
  ]);
  const [buildings,troops,research,heroes]=reads;
  const dragon=reads[4]?.results?.[0]||null;
  const kingdom=reads[5]?.results?.[0]||null;
  const weights={castle:100,barracks:30,farm:10,quarry:15,lumber_mill:10,iron_mine:15,market:12,academy:20,wall:50,hospital:15,watchtower:25,stable:30,archery_range:25,siege_workshop:40,embassy:15,warehouse:12};
  const sources={buildings:0,troops:0,research:0,heroes:0,dragons:(Number(dragon?.level)||0)*40,prestige:Math.max(0,Number(kingdom?.prestige)||0)*100,defenses:0};
  for(const row of buildings.results||[])sources.buildings+=Math.pow(Number(row.level)||0,2)*(weights[row.building_type]||10);
  for(const row of troops.results||[]){
    const {unit_type:unitType,tier,quantity}=row;
    if(!Object.hasOwn(UNITS,unitType)||!Number.isSafeInteger(tier)||tier<1||tier>19||!Number.isSafeInteger(quantity)||quantity<1)continue;
    sources.troops+=quantity*troopStats(unitType,tier).powerPerUnit;
  }
  for(const row of research.results||[])sources.research+=(Number(row.level)||0)*20;
  for(const row of heroes.results||[])sources.heroes+=(Number(row.level)||0)*25;
  if(advanced4xEnabled(env)){
    const defenses=await env.DB.prepare("SELECT defense_type,level FROM city_defenses WHERE kingdom_id=?").bind(kingdomId).all();
    sources.defenses=Math.floor(defensePowerFromRows(defenses.results||[])*towerHeroMultiplier(await assigned4xHeroLevel(env,kingdomId,"defense:tower")));
  }
  const total=Math.max(0,Math.floor(Object.values(sources).reduce((sum,value)=>sum+value,0)));
  await env.DB.prepare("UPDATE kingdoms SET power=? WHERE id=?").bind(total,kingdomId).run();
  return {total,sources};
}
async function logKingdomAction(env,kingdomId,playerDbId,actionType,details){
  try{
    await env.DB.prepare("INSERT INTO action_logs(kingdom_id,player_id,action_type,details_json) VALUES(?,?,?,?)")
      .bind(kingdomId,playerDbId||null,actionType,JSON.stringify(details||{})).run();
  }catch(error){
    console.warn("kingdom_action_log_failed",String(error?.message||error));
  }
}
async function applyProduction(env,kingdomId){
  const row=await env.DB.prepare("SELECT * FROM kingdoms WHERE id=?").bind(kingdomId).first();
  if(!row)return;
  const now=Date.now(),last=Date.parse(row.last_production_at||row.updated_at||new Date(now).toISOString());
  const {elapsed,timestamp:productionTimestamp}=productionWindow(now,last);
  if(elapsed<1)return;
  const b=await env.DB.prepare("SELECT building_type,level FROM kingdom_buildings WHERE kingdom_id=?").bind(kingdomId).all();
  const levels=Object.fromEntries((b.results||[]).map(x=>[x.building_type,x.level]));
  const perHour={
    wood:8*(levels.lumber_mill||1),
    stone:6*(levels.quarry||1),
    food:advanced4xEnabled(env)?0:12*(levels.farm||1),
    iron:2*(levels.iron_mine||1),
    gold:1.5*(levels.market||1)
  };
  await ensureEquipmentTables(env,kingdomId);
  // Produção usa o melhor herói LIVRE (hero-occupancy.js): o equipamento do
  // herói em marcha, caçada, rally ou cargo não produz aqui ao mesmo tempo.
  const activeHero=await bestAvailableHero(env.DB,kingdomId);
  const [equippedRows,gearResearchRows]=await Promise.all([
    activeHero?env.DB.prepare("SELECT ke.item_key,ke.level,ke.is_locked,ke.enhancement FROM kingdom_equipment ke JOIN hero_equipment he ON he.item_key=ke.item_key JOIN heroes h ON h.id=he.hero_id WHERE ke.kingdom_id=? AND he.hero_id=? AND h.kingdom_id=?").bind(kingdomId,activeHero.id,kingdomId).all():Promise.resolve({results:[]}),
    env.DB.prepare("SELECT research_key,level FROM research WHERE kingdom_id=? AND research_key IN ('gear_forging','gear_ward','gear_vitality','gear_logistics')").bind(kingdomId).all()
  ]);
  const equipmentProductionBonus=equipmentBonuses(equippedRows.results||[],gearResearchRows.results||[]).resourcePercent/100;
  const economy= scienceEnabled(env)?await env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key='economy'").bind(kingdomId).first():null;
  // Economy previously had no direct production effect here; conservative 1% per level, capped at 30%.
  const economyMultiplier=1+Math.max(0,Math.min(30,Number(economy?.level)||0))/100;
  const prestigeBonus=(1+getCastleVipBonuses(row.prestige).productionPercent/100)*(1+equipmentProductionBonus)*economyMultiplier;
  const [valhallaMultipliers,valhallaBuffs,petBonuses]=await Promise.all([
    getValhallaMultipliers(env),getValhallaBuffMultipliers(env,kingdomId),getPetBonuses(env,kingdomId)
  ]);
  let previousRemainders={};
  try{const parsed=JSON.parse(row.production_remainders||"{}");if(parsed&&typeof parsed==="object"&&!Array.isArray(parsed))previousRemainders=parsed}catch{}
  const gains={},nextRemainders={};
  const chainEnabled=advanced4xEnabled(env);
  const chainState=chainEnabled?await ensureIntermediateResources(env,kingdomId):null;
  let chainResult=null;
  const capacities={food:Number(row.food_capacity)||50000,wood:Number(row.wood_capacity)||50000,stone:Number(row.stone_capacity)||30000,iron:Number(row.iron_capacity)||25000,gold:Number(row.gold_capacity)||20000};
  for(const [key,rate] of Object.entries(perHour)){
    const accumulated=rate*valhallaMultipliers.resource*valhallaBuffs.resourceProduction*petBonuses.resourceProductionMultiplier*prestigeBonus*elapsed+Math.max(0,Math.min(3599,Number(previousRemainders[key])||0));
    const produced=Math.floor(accumulated/3600);
    const current=Math.max(0,Number(row[key])||0);
    gains[key]=Math.min(produced,Math.max(0,capacities[key]-current));
    nextRemainders[key]=gains[key]<produced?0:accumulated-produced*3600;
  }
  if(chainEnabled){
    chainResult=calculateChainProduction({
      elapsedSeconds:elapsed,farmLevel:levels.farm||1,
      millLevel:chainState.mill_level,bakeryLevel:chainState.bakery_level,
      millMultiplier:millHeroMultiplier(await assigned4xHeroLevel(env,kingdomId,"industry:mill")),
      wheat:chainState.wheat,flour:chainState.flour,
      foodFreeSpace:Math.max(0,capacities.food-Math.max(0,Number(row.food)||0)),
      multiplier:valhallaMultipliers.resource*valhallaBuffs.resourceProduction*petBonuses.resourceProductionMultiplier*prestigeBonus,
      remainders:previousRemainders
    });
    gains.food=chainResult.food;
    Object.assign(nextRemainders,chainResult.remainders);
  }
  // Guarda as frações de produção: consultas frequentes não descartam os segundos acumulados.
  // Compare-and-set impede duas chamadas simultâneas de creditar o mesmo intervalo.
  const productionUpdate=env.DB.prepare("UPDATE kingdoms SET food=food+?,wood=wood+?,stone=stone+?,iron=iron+?,gold=gold+?,last_production_at=?,production_remainders=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND COALESCE(last_production_at,'')=COALESCE(?, '')")
    .bind(gains.food,gains.wood,gains.stone,gains.iron,gains.gold,productionTimestamp,JSON.stringify(nextRemainders),kingdomId,row.last_production_at??"");
  const ledgerRows=Object.entries(gains).filter(([,amount])=>amount>0);
  const ledgerInsert=ledgerRows.length?env.DB.prepare("INSERT INTO resource_ledger(kingdom_id,resource,amount,reason) "+ledgerRows.map(()=> "SELECT ?,?,?,? WHERE changes()>0").join(" UNION ALL "))
    .bind(...ledgerRows.flatMap(([resource,amount])=>[kingdomId,resource,amount,"produção automática"])):null;
  // Produção e extrato são confirmados no mesmo lote; chamadas concorrentes não duplicam nenhum dos dois.
  const writes=[productionUpdate];
  if(chainEnabled){
    // changes() testa exclusivamente o UPDATE de kingdoms anterior: se o CAS perder,
    // nenhum trigo/farinha é alterado e o ledger não é escrito.
    writes.push(env.DB.prepare("UPDATE intermediate_resources SET wheat=?,flour=?,updated_at=CURRENT_TIMESTAMP WHERE kingdom_id=? AND changes()=1")
      .bind(chainResult.wheat,chainResult.flour,kingdomId));
  }
  if(ledgerInsert)writes.push(ledgerInsert);
  await env.DB.batch(writes);
}
async function seedWorld(env,region=1){
 await env.DB.batch(WORLD_RESOURCE_SITES.map(n=>env.DB.prepare("INSERT OR IGNORE INTO world_territories(territory_key,name,terrain,x,z,resource_type,resource_rate,map_region) VALUES(?,?,?,?,?,?,?,?)").bind(n[0]+(region===1?"":"_realm_"+region),...n.slice(1),90,region)));
}
async function claimExplorationTier(env,kingdom,check){
  const claimed=(await env.DB.prepare("SELECT tier FROM map_exploration_claims WHERE kingdom_id=? ORDER BY tier").bind(kingdom.id).all()).results||[];
  const checkResult=validateExplorationClaim({castleLevel:Number(kingdom.castle_level||1),tier:check.tier,claimedTiers:claimed.map(r=>Number(r.tier))});
  if(!checkResult.ok)return {...checkResult,status:409};
  const reward=checkResult.reward;
  const requestKey=explorationClaimRequestKey(kingdom.id,check.tier);
  const guard="EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?)";
  const result=await env.DB.batch([
    env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(kingdom.id,"__internal_action_guard",requestKey),
    env.DB.prepare("INSERT OR IGNORE INTO map_exploration_claims(kingdom_id,tier,claimed_at) VALUES(?,?,strftime('%s','now'))").bind(kingdom.id,check.tier),
    env.DB.prepare("UPDATE kingdoms SET food=food+?,wood=wood+?,stone=stone+?,iron=iron+? WHERE id=? AND "+guard).bind(reward.food||0,reward.wood||0,reward.stone||0,reward.iron||0,kingdom.id,kingdom.id,requestKey),
    env.DB.prepare("UPDATE players SET gems=gems+? WHERE id=? AND changes()>0").bind(reward.gems||0,kingdom.player_id),
    env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE "+guard+" AND changes()>0").bind(kingdom.id,MAP_EXPLORATION_EVENT_TYPE,JSON.stringify({tier:check.tier,reward}),kingdom.id,requestKey),
    env.DB.prepare("DELETE FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?").bind(kingdom.id,requestKey)
  ]);
  if(!result[1]?.meta?.changes)return {ok:false,status:409,error:"O degrau já foi resgatado."};
  if(!result[2]?.meta?.changes||!result[3]?.meta?.changes||!result[4]?.meta?.changes)return {ok:false,status:409,error:"Não foi possível creditar a recompensa de exploração."};
  return {ok:true,tier:check.tier,reward};
}
async function upgradeTerritory(env,kingdom,check){
  const territory=await env.DB.prepare("SELECT * FROM world_territories WHERE id=?").bind(check.territoryId).first();
  if(!territory)return {ok:false,status:404,error:"Território não encontrado."};
  const fromLevel=Number(territory.level||1);
  const checkResult=validateTerritoryUpgrade({castleLevel:Number(kingdom.castle_level||1),fromLevel,ownerKingdomId:territory.owner_kingdom_id,kingdomId:kingdom.id,territoryKind:territory.territory_kind||territory.resource_type||"resource"});
  if(!checkResult.ok)return {...checkResult,status:409};
  const cost=checkResult.cost;
  const requestKey="map-territory:"+kingdom.id+":"+territory.id+":"+fromLevel+"->"+checkResult.toLevel;
  const guard="EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?)";
  const result=await env.DB.batch([
    env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(kingdom.id,"__internal_action_guard",requestKey),
    env.DB.prepare("UPDATE kingdoms SET food=food-?,wood=wood-?,stone=stone-?,iron=iron-? WHERE id=? AND food>=? AND wood>=? AND stone>=? AND iron>=? AND "+guard).bind(cost.food||0,cost.wood||0,cost.stone||0,cost.iron||0,kingdom.id,cost.food||0,cost.wood||0,cost.stone||0,cost.iron||0,kingdom.id,requestKey),
    env.DB.prepare("UPDATE world_territories SET level=?,resource_rate=CAST(resource_rate*? AS INTEGER) WHERE id=? AND owner_kingdom_id=? AND level=? AND changes()>0").bind(checkResult.toLevel,checkResult.rateMultiplier,territory.id,kingdom.id,fromLevel),
    env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE "+guard+" AND changes()>0").bind(kingdom.id,MAP_TERRITORY_UPGRADE_EVENT_TYPE,JSON.stringify({territoryId:territory.id,fromLevel,toLevel:checkResult.toLevel,cost}),kingdom.id,requestKey),
    env.DB.prepare("DELETE FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?").bind(kingdom.id,requestKey)
  ]);
  if(!result[1]?.meta?.changes)return {ok:false,status:409,error:"Recursos insuficientes ou território alterado por outra ação."};
  if(!result[2]?.meta?.changes||!result[3]?.meta?.changes)return {ok:false,status:409,error:"Não foi possível melhorar o território."};
  return {ok:true,territoryId:territory.id,fromLevel,toLevel:checkResult.toLevel,rateMultiplier:checkResult.rateMultiplier};
}
async function processMarches(env,kingdomId,batchSize=50){
 const now=new Date().toISOString();
 const beta=monsterHuntAccountingEnabled(env);
 const due=await env.DB.prepare("SELECT m.id,m.units_json,m.march_type,m.target_territory_id,m.hero_key,m.hero_snapshot_json"+
   (beta?",h.monster_id,h.level AS hunt_level FROM marches m LEFT JOIN monster_hunt_marches h ON h.march_id=m.id":" FROM marches m")+
   " WHERE m.kingdom_id=? AND m.status='marching' AND m.arrives_at<=? ORDER BY m.arrives_at,m.id LIMIT ?")
   .bind(kingdomId,now,Math.max(1,Math.min(50,Math.floor(Number(batchSize)||50)))).all();
 for(const m of due.results||[]){
  let rawUnits={};try{rawUnits=JSON.parse(m.units_json||"{}")}catch{}
  // Pilhas canônicas "tipo:tier" (issue #746). O JSON legado plano vale T1,
  // então marchas em voo na virada liquidam no tier certo.
  const units=readPersistedTroopUnits(rawUnits);
  const stacks=troopUnitsToRows(units);
  const resolvedAt=new Date().toISOString(),resolutionToken=crypto.randomUUID();
  const guard="EXISTS(SELECT 1 FROM marches WHERE id=? AND kingdom_id=? AND status='completed' AND resolution_token=?)";
  const statements=[
   // A resolução inteira é uma transação D1. Se qualquer escrita falhar, o status e todas as recompensas voltam juntos.
   env.DB.prepare("UPDATE marches SET status='completed',resolved_at=?,resolution_token=? WHERE id=? AND kingdom_id=? AND status='marching' AND arrives_at<=?").bind(resolvedAt,resolutionToken,m.id,kingdomId,now)
  ];
  if(m.monster_id){
   statements.push(...monsterHuntSettlement(env.DB,m,{kingdomId,token:resolutionToken,resolvedAt,guard}));
  }
  if(m.march_type==="attack"&&!m.monster_id){
   const target=await env.DB.prepare("SELECT t.id,t.territory_key,t.name,t.level,t.owner_kingdom_id,t.territory_kind,t.map_region FROM world_territories t JOIN kingdoms k ON k.id=? WHERE t.id=? AND t.map_region=COALESCE(NULLIF(k.map_region,0),1)").bind(kingdomId,m.target_territory_id).first();
   const army=stacks.filter(u=>Object.hasOwn(UNITS,u.unit_type)&&u.quantity>0);
   let simulatedWin=false,attackerPower=0,defenderPower=0,criticalHits=0,losses={},battleLog=[],survivors={},replayData={};
   if(target&&target.territory_kind!=="castle"&&target.territory_kind!=="throne"&&!target.territory_key?.startsWith("royal_throne_")&&target.owner_kingdom_id==null&&army.length){
    // If ownership, level, type or realm changes during simulation, defer the entire settlement.
    // The next state request resolves the still-pending march against the fresh snapshot.
    statements[0]=guardTerritoryAttackSettlement(env.DB,{resolvedAt,resolutionToken,marchId:m.id,kingdomId,now,target});
    const [kingdom,hero,dragon,military,defense]=await Promise.all([
     env.DB.prepare("SELECT castle_level,prestige,equipped_skin_id FROM kingdoms WHERE id=?").bind(kingdomId).first(),
     // Liquidação usa o snapshot do despacho (m.hero_snapshot_json) quando
     // existe; sem ele (marcha legada), o herói registrado no despacho
     // (m.hero_key) e, sem ele, o melhor herói livre atual. Nunca se
     // reescolhe "o melhor" ignorando quem foi despachado, nem se relê o
     // herói atual quando o snapshot existe.
     // Os equipamentos do snapshot
     // (heroGearFromSnapshot) valem na liquidação; só SQL NULL legado
     // permite ler equipamento atual.
     heroForMarchSettlement(env.DB,kingdomId,m.hero_key,m.hero_snapshot_json),
     env.DB.prepare("SELECT dragon_key,level,bond FROM dragons WHERE kingdom_id=?").bind(kingdomId).first(),
     env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key='military'").bind(kingdomId).first(),
     env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key='defense'").bind(kingdomId).first()
    ]);
    const frozenGear=heroGearFromSnapshot(m.hero_snapshot_json);
    // Dragão acompanhante congelado no despacho, junto do herói: trocar de
    // dragão no meio da marcha não muda o bônus da liquidação. Marcha legada
    // (sem o campo) liquida com o equipado atual, como antes.
    const marchDragon=dragonForMarchSettlement(m.hero_snapshot_json,dragon);
    const [equipmentRows,gearResearchRows]=await Promise.all([
     frozenGear?{results:frozenGear.equipment}:hero?.id?env.DB.prepare("SELECT ke.item_key,ke.level,ke.is_locked,ke.enhancement FROM kingdom_equipment ke JOIN hero_equipment he ON he.item_key=ke.item_key JOIN heroes h ON h.id=he.hero_id WHERE ke.kingdom_id=? AND he.hero_id=? AND h.kingdom_id=?").bind(kingdomId,hero.id,kingdomId).all():Promise.resolve({results:[]}),
     frozenGear?{results:frozenGear.gearResearch}:env.DB.prepare("SELECT research_key,level FROM research WHERE kingdom_id=? AND research_key IN ('gear_forging','gear_ward','gear_vitality','gear_logistics')").bind(kingdomId).all()
    ]);
    const {equipmentOnly,equipmentResearch,...gear}=equipmentBonuses(equipmentRows.results||[],gearResearchRows.results||[],true);
    const imperial= scienceEnabled(env)&&imperialScienceCap(kingdom||{})?imperialCombatBonuses((await env.DB.prepare("SELECT research_key,level FROM research WHERE kingdom_id=? AND research_key IN ('imperial_attack','imperial_defense','imperial_health')").bind(kingdomId).all()).results||[],kingdom):imperialCombatBonuses();
    const militaryLevel=Number(military?.level||0),defenseLevel=Number(defense?.level||0);
    const researchSources=marchReplayResearch(frozenGear,equipmentResearch,militaryLevel,defenseLevel,imperial);
    const heroCombat=getHeroCombatBonuses(hero||{});
    const skinBonus=await getEquippedCastleSkinCombatBonuses(env,kingdomId,kingdom?.equipped_skin_id);
    const [valhallaBuffs,petBonuses,cosmeticState]=await Promise.all([getValhallaBuffMultipliers(env,kingdomId),getPetBonuses(env,kingdomId),getCosmeticState(env,kingdomId)]);
    const castleLevel=Number(kingdom?.castle_level||1);
    const criticalSeed=crypto.getRandomValues(new Uint32Array(1))[0];
    const battleRoll=.85+crypto.getRandomValues(new Uint32Array(1))[0]/4294967295*.30;
    const simulation=simulateBattle({
     army,castleLevel,defenderLevel:Math.max(1,Math.min(30,Number(target.level)||1)),rulesVersion:combatRulesVersion(env),
     heroLevel:Number(hero?.level||1),dragonLevel:Number(marchDragon?.level||1),
     dragonAttackBonusPercent:getDragonCombatBonuses(marchDragon).attackPercent,dragonDefenseBonusPercent:getDragonCombatBonuses(marchDragon).defensePercent,
     castleVipAttackBonusPercent:getCastleVipBonuses(kingdom?.prestige).attackPercent,castleVipDefenseBonusPercent:getCastleVipBonuses(kingdom?.prestige).defensePercent,
     researchLevel:militaryLevel,
     defenseBonusPercent:Math.min(30,Math.max(0,defenseLevel+gear.defensePercent)),
     equipmentAttackBonusPercent:gear.attackPercent+Math.round((valhallaBuffs.attackPower-1)*100),
     skinAttackBonusPercent:skinBonus.attackPercent,skinDefenseBonusPercent:skinBonus.defensePercent,
     skinSetAttackBonusPercent:cosmeticState.skinSetBonuses.attackPercent,skinSetDefenseBonusPercent:cosmeticState.skinSetBonuses.defensePercent,
     skinSetHealthBonusPercent:cosmeticState.skinSetBonuses.healthPercent,skinSetCriticalChancePercent:cosmeticState.skinSetBonuses.criticalChancePercent,
     equipmentHealthBonusPercent:gear.healthPercent,
     imperialAttackBonusPercent:imperial.attackPercent,imperialDefenseBonusPercent:imperial.defensePercent,imperialHealthBonusPercent:imperial.healthPercent,
     heroAttackBonusPercent:heroCombat.attackPercent,heroDefenseBonusPercent:heroCombat.defensePercent,heroHealthBonusPercent:heroCombat.healthPercent,heroCriticalChancePercent:heroCombat.criticalChancePercent,
     infantryAttackBonusPercent:petBonuses.infantryAttackPercent,
     criticalChancePercent:gear.criticalChancePercent,
     criticalDamageMultiplier:1.5,
     criticalSeed,
     castlePowerBonusPercent:Math.min(30,Math.max(0,castleLevel)),
     roll:battleRoll
    });
    simulatedWin=simulation.won;attackerPower=simulation.attackerPower;defenderPower=simulation.defenderPower;
    criticalHits=simulation.criticalHits||0;
    losses=simulation.losses||{};
    replayData={version:1,mode:"territory_pve",combat_rules_version:simulation.rulesVersion||1,seed:{criticalSeed,roll:battleRoll},participants:{attacker:{kingdom_id:kingdomId,army:army.map(unit=>({...unit}))},defender:{territory_id:target.id,level:Math.max(1,Math.min(30,Number(target.level)||1))}},modifiers:{hero:heroCombat,imperialScience:imperial,equipmentOnly,research:researchSources,equipment:{attack:gear.attackPercent,health:gear.healthPercent,defense:gear.defensePercent,critical:gear.criticalChancePercent,legendary_set:gear.legendarySetActive},castle_skin:skinBonus,skin_sets:cosmeticState.skinSetBonuses,pet:{active_pet_id:petBonuses.activePetId,infantry_attack:petBonuses.infantryAttackPercent}},outcome:{won:simulation.won,rounds:simulation.rounds,attacker_power:simulation.attackerPower,defender_power:simulation.defenderPower,losses:simulation.losses||{},...(simulation.defenderLosses?{defender_losses:simulation.defenderLosses}:{})},frames:(simulation.log||[]).map((frame,index)=>({sequence:index+1,...frame}))};
    battleLog=[{event:"combat_metadata",criticalSeed,criticalChancePercent:gear.criticalChancePercent,hero:heroCombat,equipment:gear,castleSkin:skinBonus,skinSets:cosmeticState.skinSetBonuses,pet:petBonuses,criticalHits:simulation.criticalHits||0},...(simulation.log||[])];
    Object.assign(survivors, applyTierLosses(army, simulation.troopResults));
   }else{
    for(const u of army)survivors[u.unit_type+":"+u.tier]=u.quantity;
    battleLog=[{event:"attack_cancelled",reason:target?"territory_already_owned":"territory_missing"}];
   }
   const fragmentReward=pveFragmentReward(target?.level);
   // A captura é condicional e imediatamente seguida pelo relatório, que lê changes() da captura.
   statements.push(env.DB.prepare("UPDATE world_territories SET owner_kingdom_id=? WHERE id=? AND owner_kingdom_id IS NULL AND territory_kind NOT IN ('castle','throne') AND substr(territory_key,1,13)<>'royal_throne_' AND ?=1 AND "+guard).bind(kingdomId,m.target_territory_id,simulatedWin?1:0,m.id,kingdomId,resolutionToken));
   statements.push(env.DB.prepare("INSERT INTO battle_reports(attacker_kingdom_id,winner_kingdom_id,territory_id,battle_type,attacker_power,defender_power,losses_json,rewards_json,battle_log,replay_json) SELECT ?,CASE WHEN changes()>0 THEN ? ELSE NULL END,?,?,?,?,?,CASE WHEN changes()>0 THEN ? ELSE ? END,?,? WHERE "+guard)
    .bind(kingdomId,kingdomId,m.target_territory_id,"territory_pve",attackerPower,defenderPower,JSON.stringify(losses),JSON.stringify({territoryCaptured:true,criticalHits,...(fragmentReward?{equipmentFragments:fragmentReward}:{})}),JSON.stringify({territoryCaptured:false,criticalHits}),JSON.stringify(battleLog),JSON.stringify(replayData),m.id,kingdomId,resolutionToken));
   // Uma pequena recompensa de material acompanha cada conquista válida.
   statements.push(env.DB.prepare("INSERT INTO inventory_items(kingdom_id,item_key,quantity) SELECT ?,?,1 WHERE (SELECT winner_kingdom_id FROM battle_reports WHERE attacker_kingdom_id=? AND territory_id=? ORDER BY id DESC LIMIT 1)=? AND "+guard+" ON CONFLICT(kingdom_id,item_key) DO UPDATE SET quantity=quantity+1")
    .bind(kingdomId,"power_crystal",kingdomId,m.target_territory_id,kingdomId,m.id,kingdomId,resolutionToken));
   // Only the winning report for this guarded march grants its level-based fragment.
   if(fragmentReward)statements.push(env.DB.prepare("INSERT INTO equipment_fragments(kingdom_id,rarity,quantity) SELECT ?,?,? WHERE (SELECT winner_kingdom_id FROM battle_reports WHERE attacker_kingdom_id=? AND territory_id=? ORDER BY id DESC LIMIT 1)=? AND "+guard+" ON CONFLICT(kingdom_id,rarity) DO UPDATE SET quantity=quantity+excluded.quantity")
    .bind(kingdomId,fragmentReward.rarity,fragmentReward.quantity,kingdomId,m.target_territory_id,kingdomId,m.id,kingdomId,resolutionToken));
   for(const [stackKey,qty] of Object.entries(survivors)){
    if(qty>0){
     const [unitType,tierText]=stackKey.split(":");
     statements.push(env.DB.prepare("INSERT INTO army_units(kingdom_id,unit_type,tier,quantity) SELECT ?,?,?,? WHERE "+guard+" ON CONFLICT(kingdom_id,unit_type,tier) DO UPDATE SET quantity=quantity+excluded.quantity").bind(kingdomId,unitType,Number(tierText),qty,m.id,kingdomId,resolutionToken));
    }
   }
   // PvE casualties remain absent from active troops; up to half may be admitted to hospital.
   if(hospitalEnabled(env))for(const u of army){
     const admitted=recoverableLosses(u.quantity,Number(survivors[u.unit_type+":"+u.tier]||0));
     if(admitted>0)statements.push(hospitalAdmission(env.DB,kingdomId,u.unit_type,u.tier,admitted,guard,[m.id,kingdomId,resolutionToken]));
   }
   statements.push(env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,CASE WHEN json_extract((SELECT rewards_json FROM battle_reports WHERE attacker_kingdom_id=? AND territory_id=? ORDER BY id DESC LIMIT 1),'$.territoryCaptured')=1 THEN 'territory_captured' ELSE 'territory_attack_resolved' END,json_object('territoryId',?,'won',json_extract((SELECT rewards_json FROM battle_reports WHERE attacker_kingdom_id=? AND territory_id=? ORDER BY id DESC LIMIT 1),'$.territoryCaptured'),'losses',json(?)) WHERE "+guard)
    .bind(kingdomId,kingdomId,m.target_territory_id,m.target_territory_id,kingdomId,m.target_territory_id,JSON.stringify(losses),m.id,kingdomId,resolutionToken));
  }else{
   if(m.march_type==="scout"){
    // Snapshot only public world metadata at arrival; private castle/army data stays inaccessible.
    const scoutEligible="EXISTS(SELECT 1 FROM world_territories t JOIN kingdoms k ON k.id=? WHERE t.id=? AND t.map_region=COALESCE(NULLIF(k.map_region,0),1) AND t.territory_kind NOT IN ('castle','throne') AND substr(t.territory_key,1,13)<>'royal_throne_' AND (t.owner_kingdom_id IS NULL OR t.owner_kingdom_id=k.id))";
    statements.push(env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,'territory_scouted',json_object('marchId',?,'territoryId',t.id,'name',t.name,'terrain',t.terrain,'level',t.level,'resourceType',t.resource_type,'resourceRate',t.resource_rate,'observedAt',?) FROM world_territories t WHERE t.id=? AND "+guard+" AND "+scoutEligible)
      .bind(kingdomId,m.id,resolvedAt,m.target_territory_id,m.id,kingdomId,resolutionToken,kingdomId,m.target_territory_id));
    statements.push(env.DB.prepare("INSERT INTO inventory_items(kingdom_id,item_key,quantity) SELECT ?,?,1 WHERE "+guard+" AND "+scoutEligible+" ON CONFLICT(kingdom_id,item_key) DO UPDATE SET quantity=quantity+1").bind(kingdomId,"svip_medal",m.id,kingdomId,resolutionToken,kingdomId,m.target_territory_id));
   }
   for(const stack of stacks){
    if(!Object.hasOwn(UNITS,stack.unit_type)||stack.quantity<1)continue;
    statements.push(env.DB.prepare("INSERT INTO army_units(kingdom_id,unit_type,tier,quantity) SELECT ?,?,?,? WHERE "+guard+" ON CONFLICT(kingdom_id,unit_type,tier) DO UPDATE SET quantity=quantity+excluded.quantity").bind(kingdomId,stack.unit_type,stack.tier,stack.quantity,m.id,kingdomId,resolutionToken));
   }
   if(m.march_type==="gather"){
    const target=await env.DB.prepare("SELECT resource_type,resource_rate FROM world_territories WHERE id=?").bind(m.target_territory_id).first();
    if(target&&["food","wood","stone","iron"].includes(target.resource_type)){
     const amount=env.ENVIRONMENT==="beta"&&env.BETA_GATHERING_5M_ENABLED==="true"?5000000:Math.max(1,Number(target.resource_rate)||90);
     // Recheck ownership, region and resource inside the same transaction as all credits.
     // A territory captured while troops are travelling must not pay a foreign kingdom.
     const eligible="EXISTS(SELECT 1 FROM world_territories t JOIN kingdoms k ON k.id=? WHERE t.id=? AND t.map_region=COALESCE(NULLIF(k.map_region,0),1) AND (t.owner_kingdom_id IS NULL OR t.owner_kingdom_id=k.id) AND t.territory_kind<>'castle' AND substr(t.territory_key,1,13)<>'royal_throne_' AND t.resource_type=? AND t.resource_rate IS ?)";
     const checks=[m.id,kingdomId,resolutionToken,kingdomId,m.target_territory_id,target.resource_type,target.resource_rate];
     statements.push(env.DB.prepare("UPDATE kingdoms SET "+target.resource_type+"="+target.resource_type+"+? WHERE id=? AND "+guard+" AND "+eligible).bind(amount,kingdomId,...checks));
     statements.push(env.DB.prepare("INSERT INTO resource_ledger(kingdom_id,resource,amount,reason) SELECT ?,?,?,? WHERE "+guard+" AND "+eligible).bind(kingdomId,target.resource_type,amount,"coleta por marcha",...checks));
     statements.push(env.DB.prepare("INSERT INTO inventory_items(kingdom_id,item_key,quantity) SELECT ?,?,1 WHERE "+guard+" AND "+eligible+" ON CONFLICT(kingdom_id,item_key) DO UPDATE SET quantity=quantity+1").bind(kingdomId,"power_crystal",...checks));
     statements.push(env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,'territory_gathered',json_object('marchId',?,'resource',?,'amount',CASE WHEN "+eligible+" THEN ? ELSE 0 END) WHERE "+guard)
      .bind(kingdomId,m.id,target.resource_type,kingdomId,m.target_territory_id,target.resource_type,target.resource_rate,amount,m.id,kingdomId,resolutionToken));
    }
   }
  }
  statements.push(env.DB.prepare(
    "INSERT INTO action_logs(kingdom_id,player_id,action_type,details_json) SELECT ?,NULL,'march_resolved',? WHERE EXISTS(SELECT 1 FROM marches WHERE id=? AND kingdom_id=? AND status='completed' AND resolution_token=?)"
  ).bind(kingdomId,JSON.stringify({marchId:m.id,marchType:m.monster_id?"hunt":m.march_type,targetTerritoryId:m.target_territory_id,...(m.monster_id?{monsterId:m.monster_id}:{})}),m.id,kingdomId,resolutionToken));
  const resolution=await env.DB.batch(statements);
  const worldChanged=m.monster_id
   ? resolution[2]?.meta?.changes>0
   : m.march_type==="attack"&&resolution[1]?.meta?.changes>0;
  if(worldChanged)await notifyWorldChanged(env);
 }
}
const CASTLE_MATERIALS={
 royal_blueprint:{name:"Projeto Real",description:"Projeto especial para ampliar o Castelo."},
 imperial_seal:{name:"Brasão Imperial",description:"Selo raro exigido nas grandes evoluções."},
 power_crystal:{name:"Cristal de Poder",description:"Cristal usado para fortalecer o Castelo."},
 imperial_crest:{name:"Brasão de Prestígio",description:"Material raro das evoluções avançadas."},
 svip_medal:{name:"Medalha SVIP",description:"Medalha especial obtida em eventos; não é obrigatória para evoluir o Castelo."}
};
function buildingUpgradeOption(key,level){
 const base=BUILDINGS[key];
 if(!base||level>=30)return null;
 const materials=key==="castle"?(level>=25?{imperial_crest:2,power_crystal:2}:level>=20?{imperial_crest:1,power_crystal:2}:level>=15?{power_crystal:2,imperial_seal:1}:level>=10?{imperial_seal:2,royal_blueprint:1}:level>=5?{royal_blueprint:2}:{}):{};
 const cost=Object.fromEntries(["wood","stone","food","iron"].map(resource=>[resource,Math.ceil(base[resource]*level)]));
 return {nextLevel:level+1,cost,materials,requiredCastleLevel:key==="castle"?null:level+1};
}
function eventMaterialStatement(env,kingdomId,eventKey){
 const rewards={battle:"royal_blueprint",gather:"power_crystal",scout:"svip_medal",upgrade:"imperial_seal",research:"imperial_crest",train:"royal_blueprint"};
 const key=rewards[eventKey];if(!key)return null;
 return env.DB.prepare("INSERT INTO inventory_items(kingdom_id,item_key,quantity) VALUES(?,?,1) ON CONFLICT(kingdom_id,item_key) DO UPDATE SET quantity=quantity+1").bind(kingdomId,key);
}
async function ensureEquipmentTables(env,kingdomId){
 await env.DB.batch(STARTER_EQUIPMENT_KEYS.map(key=>env.DB.prepare("INSERT OR IGNORE INTO kingdom_equipment(kingdom_id,item_key,level,is_locked) VALUES(?,?,1,0)").bind(kingdomId,key)));
 return (await env.DB.prepare("SELECT item_key,level,is_locked,updated_at,enhancement FROM kingdom_equipment WHERE kingdom_id=? ORDER BY item_key").bind(kingdomId).all()).results||[];
}
export function marchReplayResearch(frozenGear,equipment,militaryLevel,defenseLevel,imperialScience){
 // Live military, defense and imperial research is intentional, not a snapshot leak.
 // Only the equipment research from the dispatch snapshot belongs to frozen.
 return {
  equipment,
  frozen:frozenGear?{equipment}:null,
  live:{military:{level:militaryLevel},defense:{level:defenseLevel},imperialScience,
   ...(!frozenGear?{equipment}:{})}
 };
}

export function equipmentBonuses(rows=[],researchRows=[],includeSources=false){
 const totals={attack:0,defense:0,health:0,resourceBonus:0,critical:0,march:0};
 const equippedKeys=new Set(), reinforcementByKey=new Map();
 for(const row of rows){
  const item=equipmentView(row);if(!item||item.isLocked)continue;
  equippedKeys.add(item.id);reinforcementByKey.set(item.id,item.enhancement);
  for(const key of Object.keys(totals))totals[key]+=Math.max(0,Number(item.stats?.[key])||0);
 }
 const legendaryKeys=["mjolnir_fragment","coroa_izzy","aegis_asgard","asgardian_greaves","valkyrie_charm"];
 const legendarySetActive=legendaryKeys.every(key=>equippedKeys.has(key));
 const legendarySetBonus=legendarySetActive?{attackPercent:1,defensePercent:1,healthPercent:0.5}:{attackPercent:0,defensePercent:0,healthPercent:0};
 const reinforcementBonus=reinforcementSetBonus(legendarySetActive?legendaryKeys.map(key=>reinforcementByKey.get(key)):[]);
 totals.attack+=(legendarySetBonus.attackPercent+reinforcementBonus.attackPercent)*10;
 totals.defense+=(legendarySetBonus.defensePercent+reinforcementBonus.defensePercent)*10;
 totals.health+=(legendarySetBonus.healthPercent+reinforcementBonus.healthPercent)*25;
 const levels=Object.fromEntries(researchRows.map(row=>[row.research_key,Math.max(0,Number(row.level)||0)]));
 const forging=Math.min(10,levels.gear_forging||0)*0.75;
 const ward=Math.min(10,levels.gear_ward||0)*0.75;
 const vitality=Math.min(10,levels.gear_vitality||0)*0.5;
 const logistics=Math.min(10,levels.gear_logistics||0)*0.5;
 return {
  attackPercent:Math.min(30,Number((totals.attack/10+forging).toFixed(2))),
  defensePercent:Math.min(30,Number((totals.defense/10+ward).toFixed(2))),
  healthPercent:Math.min(30,Number((totals.health/25+vitality).toFixed(2))),
  resourcePercent:Math.min(50,totals.resourceBonus),
  criticalChancePercent:Math.min(15,totals.critical),
  marchSpeedPercent:Math.min(25,totals.march+logistics),
  legendarySetActive,
  legendarySetBonus,reinforcementBonus,
  ...(includeSources?{
   // Percentual de cada fonte antes do teto e arredondamento do agregado.
   // Crítico usa o total do equipamento com aprimoramento já aplicado.
   equipmentOnly:{attack:totals.attack/10,defense:totals.defense/10,health:totals.health/25,critical:totals.critical},
   equipmentResearch:{attack:forging,defense:ward,health:vitality,critical:0}
  }:{})
 };
}

function equipmentView(row){
 const def=EQUIPMENT_CATALOG[row.item_key];if(!def)return null;
 const level=Math.max(1,Math.min(def.maxLevel,Math.floor(Number(row.level)||1))),enhancement=enhancementLevel(Number(row.enhancement||0));
 const stats=enhancedStats(def,level,enhancement),next=enhancedStats(def,level+1,enhancement);
 const multiplier=({comum:1,raro:1.1,epico:1.2,lendario:1.5})[def.rarity]||1;
 return {id:row.item_key,name:def.name,slot:def.slot,rarity:def.rarity,tierRank:def.tierRank||0,tierLabel:def.tierLabel||def.rarity,requiresItem:def.requiresItem||null,icon:def.icon||"⚔️",description:def.description||"",craft:def.craft||null,requiredResearch:def.requiredResearch||{},level,maxLevel:def.maxLevel,enhancement,enhancementCost:enhancementCost(enhancement),nextEnhancementStats:enhancement<10?enhancedStats(def,level,enhancement+1):null,isLocked:Boolean(row.is_locked),stats,nextLevelStats:level<def.maxLevel?next:null,upgradeCost:Math.floor(100*Math.pow(1.3,level)*multiplier)};
}

function buildEquipmentProgression(ownedRows=[]){
 const owned=new Map(ownedRows.map(row=>[row.item_key,row]));
 return EQUIPMENT_PROGRESSION.map(path=>({
  slot:path.slot,label:path.label,
  stages:path.items.map((key,index)=>{
   const def=EQUIPMENT_CATALOG[key],row=owned.get(key),previous=def.requiresItem||null;
   return {id:key,name:def.name,icon:def.icon,rarity:def.rarity,tierRank:def.tierRank,description:def.description,base:def.base,craft:def.craft||null,requiresItem:previous,requiredResearch:def.requiredResearch||{},owned:Boolean(row),level:row?Math.max(1,Number(row.level)||1):null,isLocked:Boolean(row?.is_locked),available:index===0?!row:!row&&Boolean(owned.get(previous)&&!Number(owned.get(previous).is_locked))};
  })
 }));
}

function castleSkinCombatView(row){
 if(!row)return {id:null,name:null,attackPercent:0,defensePercent:0,healthPercent:0};
 return {id:Number(row.id)||null,name:String(row.name||"Skin de Castelo"),attackPercent:Math.max(0,Math.min(2.5,Number(row.attack_bonus_percent)||0)),defensePercent:Math.max(0,Math.min(2.5,Number(row.defense_bonus_percent)||0)),healthPercent:0};
}

async function getEquippedCastleSkinCombatBonuses(env,kingdomId,skinId){
 const id=Number(skinId);
 let row=null;
 if(Number.isSafeInteger(id)&&id>=1){
  row=await env.DB.prepare(
   "SELECT s.id,s.name,s.attack_bonus_percent,s.defense_bonus_percent " +
   "FROM skins s JOIN player_skins ps ON ps.skin_id=s.id " +
   "JOIN players p ON p.id=ps.player_id JOIN kingdoms k ON k.player_id=p.id " +
   "WHERE k.id=? AND s.id=? LIMIT 1"
  ).bind(kingdomId,id).first();
 }
 const view=castleSkinCombatView(row);
 // Skin de fundador (Aurora dos Fundadores): +0,5% ATQ/DEF/Vida enquanto
 // ativa (30 dias a partir da entrega), com teto 2,5%. Vale mesmo sem skin
 // paga equipada. A consulta é tolerante: se a migração 0060 ainda não
 // rodou neste D1, o combate segue sem o bônus em vez de quebrar.
 try{
  const grant=await env.DB.prepare("SELECT granted_at,expires_at FROM founder_skin_grants WHERE kingdom_id=?").bind(kingdomId).first();
  if(grant&&isFounderSkinActive(grant,new Date().toISOString())){
   view.attackPercent=Math.min(2.5,Number(view.attackPercent||0)+FOUNDER_BONUSES.attackPercent);
   view.defensePercent=Math.min(2.5,Number(view.defensePercent||0)+FOUNDER_BONUSES.defensePercent);
   view.healthPercent=Math.min(2,Number(view.healthPercent||0)+FOUNDER_BONUSES.healthPercent);
  }
 }catch{}
 return view;
}

export async function syncHeroSystems(env,kingdomId){
  // Inventory owns the progression pair (level, experience). Import legacy
  // heroes only once, when their inventory row does not yet exist.
  // Never merge the fields independently: XP can decrease on level-up.
  const names=JSON.stringify(Object.fromEntries(Object.entries(HERO_TEMPLATES).map(([key,hero])=>[key,hero.name])));
  await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO hero_inventory(kingdom_id,hero_key,rarity,level,experience) SELECT kingdom_id,hero_key,CASE rarity WHEN 'common' THEN 'white' WHEN 'rare' THEN 'blue' WHEN 'epic' THEN 'purple' WHEN 'legendary' THEN 'purple' WHEN 'mythic' THEN 'purple' ELSE 'white' END,level,experience FROM heroes WHERE kingdom_id=?").bind(kingdomId),
    env.DB.prepare(
      "INSERT INTO heroes(kingdom_id,hero_key,hero_name,level,experience,rarity) "+
      "SELECT hi.kingdom_id,hi.hero_key,COALESCE(names.value,vhc.hero_name,hi.hero_key),hi.level,hi.experience,"+
      "COALESCE(vhc.rarity,CASE hi.rarity WHEN 'white' THEN 'common' WHEN 'blue' THEN 'rare' ELSE 'legendary' END) "+
      "FROM hero_inventory hi LEFT JOIN valhalla_hero_catalog vhc ON vhc.hero_key=hi.hero_key "+
      "LEFT JOIN json_each(?) names ON names.key=hi.hero_key WHERE hi.kingdom_id=? "+
      "ON CONFLICT(kingdom_id,hero_key) DO UPDATE SET level=excluded.level,experience=excluded.experience,rarity=excluded.rarity,"+
      "hero_name=CASE WHEN heroes.hero_name IS NULL OR heroes.hero_name='' THEN excluded.hero_name ELSE heroes.hero_name END "+
      "WHERE heroes.level<>excluded.level OR heroes.experience<>excluded.experience OR heroes.rarity<>excluded.rarity OR heroes.hero_name IS NULL OR heroes.hero_name=''"
    ).bind(names,kingdomId)
  ]);
}

async function gameState(env,playerId){

  const p=await env.DB.prepare("SELECT p.id,p.player_id,p.name,p.gems,n.nickname FROM players p LEFT JOIN player_nicknames n ON n.player_id=p.id WHERE p.player_id=?").bind(playerId).first();
  if(!p)return null;
  const kingdom=await env.DB.prepare("SELECT * FROM kingdoms WHERE player_id=?").bind(p.id).first();
  if(!kingdom)return null;
  await syncHeroSystems(env,kingdom.id);
  await applyProduction(env,kingdom.id);
  await seedWorld(env,Number(kingdom.map_region)||1);
  await processMarches(env,kingdom.id);
  if(expeditionAccountingEnabled(env)){
    const progress=await reconcileKingdomResourceExpeditions(env.DB,{kingdomId:kingdom.id,limit:5,settleLoaded:loadedSettlementForEnvironment(env)});
    if(progress.arrivals||progress.completed||progress.recovered)await notifyWorldChanged(env);
  }
  await processDueKingdomQueues(env,kingdom.id);
  await recalculateKingdomStats(env,kingdom.id);
  const power=await recalculateKingdomPower(env,kingdom.id);
  // One D1 batch keeps the state response under the Free-plan per-invocation
  // query ceiling. A batch counts as one query; each statement still consumes
  // its normal daily row-read quota.
  const stateResults=await env.DB.batch([
    env.DB.prepare("SELECT kingdoms.*,((SELECT COUNT(*) FROM marches WHERE kingdom_id=kingdoms.id AND status='marching')"+expeditionSlotSuffix(env,"kingdoms.id")+") AS active_marches FROM kingdoms WHERE id=?").bind(kingdom.id),
    env.DB.prepare("SELECT building_type,level,position_x,position_z FROM kingdom_buildings WHERE kingdom_id=? ORDER BY id").bind(kingdom.id),
    env.DB.prepare("SELECT unit_type,tier,quantity,wounded FROM army_units WHERE kingdom_id=? ORDER BY tier,unit_type").bind(kingdom.id),
    env.DB.prepare("SELECT id,hero_key,hero_name,level,experience,rarity,assigned_to FROM heroes WHERE kingdom_id=? ORDER BY level DESC,id").bind(kingdom.id),
    env.DB.prepare("SELECT dragon_key,dragon_name,level,experience,bond FROM dragons WHERE kingdom_id=?").bind(kingdom.id),
    env.DB.prepare("SELECT research_key,level FROM research WHERE kingdom_id=?").bind(kingdom.id),
    env.DB.prepare(
      "SELECT wt.id,wt.name,wt.terrain,"+
      "CASE WHEN wt.territory_kind='castle' THEN wt.x-? ELSE wt.x END AS x,"+
      "CASE WHEN wt.territory_kind='castle' THEN wt.z-? ELSE wt.z END AS z,"+
      "wt.x AS world_x,wt.z AS world_z,wt.map_region AS world_region,"+
      "wt.territory_key,wt.shield_until,wt.resource_type,wt.resource_rate,wt.owner_kingdom_id,wt.level,wt.alliance_id,"+
      "COALESCE((SELECT a.tag FROM alliances a WHERE a.id=wt.alliance_id),'') AS controlling_alliance_tag,"+
      "CASE WHEN wt.territory_key LIKE 'royal_throne_%' THEN 'throne' ELSE wt.territory_kind END AS territory_kind,"+
      "owner.id AS kingdom_id,owner.kingdom_name,owner.castle_level,owner.power,owner.equipped_skin_id AS castle_skin_id,"+
      "COALESCE(n.nickname,op.name) AS commander_name,"+
      "COALESCE((SELECT a.tag FROM alliance_members am JOIN alliances a ON a.id=am.alliance_id WHERE am.kingdom_id=owner.id),'') AS alliance_tag "+
      "FROM world_territories wt LEFT JOIN kingdoms owner ON owner.id=wt.owner_kingdom_id "+
      "LEFT JOIN players op ON op.id=owner.player_id LEFT JOIN player_nicknames n ON n.player_id=op.id "+
      "WHERE wt.map_region=? AND (wt.territory_kind='resource' OR (wt.territory_kind='castle' AND wt.owner_kingdom_id<>? "+
      "AND wt.x BETWEEN ? AND ? AND wt.z BETWEEN ? AND ?)) ORDER BY wt.territory_kind,wt.id LIMIT 250"
    ).bind(canonicalWorldEnabled(env)?0:(Number(kingdom.map_x)||0),canonicalWorldEnabled(env)?0:(Number(kingdom.map_z)||0),Number(kingdom.map_region)||1,kingdom.id,
      (Number(kingdom.map_x)||0)-55,(Number(kingdom.map_x)||0)+55,
      (Number(kingdom.map_z)||0)-45,(Number(kingdom.map_z)||0)+45),
    env.DB.prepare(monsterHuntAccountingEnabled(env)?
      "SELECT m.id,CASE WHEN h.march_id IS NULL THEN m.march_type ELSE 'hunt' END AS march_type,m.status,m.started_at,m.arrives_at,"+
      "m.target_territory_id,m.units_json,m.hero_key,m.hero_snapshot_json,t.x AS target_x,t.z AS target_z,h.monster_id,w.name AS monster_name,w.x AS monster_x,w.z AS monster_z,"+
      "h.outcome AS hunt_outcome,h.damage_dealt AS hunt_damage FROM marches m LEFT JOIN monster_hunt_marches h ON h.march_id=m.id "+
      "LEFT JOIN world_monsters w ON w.id=h.monster_id LEFT JOIN world_territories t ON t.id=m.target_territory_id AND t.map_region=? "+
      "WHERE m.kingdom_id=? ORDER BY m.id DESC LIMIT 20":
      "SELECT m.id,m.march_type,m.status,m.started_at,m.arrives_at,m.target_territory_id,m.units_json,m.hero_key,m.hero_snapshot_json,t.x AS target_x,t.z AS target_z "+
      "FROM marches m LEFT JOIN world_territories t ON t.id=m.target_territory_id AND t.map_region=? "+
      "WHERE m.kingdom_id=? ORDER BY m.id DESC LIMIT 20").bind(Number(kingdom.map_region)||1,kingdom.id),
    env.DB.prepare("SELECT id,battle_type,attacker_power,defender_power,winner_kingdom_id,losses_json,rewards_json,created_at,CASE WHEN replay_expires_at>unixepoch() AND replay_json<>'{}' THEN 1 ELSE 0 END AS has_replay FROM battle_reports WHERE attacker_kingdom_id=? OR defender_kingdom_id=? ORDER BY id DESC LIMIT 20").bind(kingdom.id,kingdom.id),
    env.DB.prepare(
      "SELECT hi.*,vhc.hero_name AS seasonal_hero_name,vhc.rarity AS seasonal_rarity,"+
      "vhc.description AS seasonal_description,vhc.stats_json AS seasonal_stats_json,vhc.base_level AS seasonal_base_level "+
      "FROM hero_inventory hi LEFT JOIN valhalla_hero_catalog vhc ON vhc.hero_key=hi.hero_key "+
      "WHERE hi.kingdom_id=? ORDER BY hi.level DESC,hi.stars DESC,hi.hero_key"
    ).bind(kingdom.id),
    env.DB.prepare("SELECT hero_key,rarity,result_type,created_at FROM hero_summon_history WHERE kingdom_id=? ORDER BY id DESC LIMIT 20").bind(kingdom.id),
    env.DB.prepare("SELECT item_key,quantity FROM inventory_items WHERE kingdom_id=? AND quantity>0 ORDER BY item_key").bind(kingdom.id),
    env.DB.prepare("SELECT id,event_type,payload_json FROM kingdom_events WHERE kingdom_id=? AND event_type!='__internal_action_guard' ORDER BY id DESC LIMIT 15").bind(kingdom.id),
    env.DB.prepare("SELECT id,queue_type,queue_slot,target_key,quantity,from_level,to_level,reward_item,status,started_at,completes_at,completed_at FROM kingdom_queues WHERE kingdom_id=? ORDER BY CASE WHEN status='running' THEN 0 ELSE 1 END,queue_type,queue_slot,id DESC LIMIT 20").bind(kingdom.id),
    env.DB.prepare("SELECT s.id,s.name,s.price_brl,s.attack_bonus_percent,s.defense_bonus_percent,ps.unlocked_at FROM player_skins ps JOIN skins s ON s.id=ps.skin_id WHERE ps.player_id=? ORDER BY s.id").bind(p.id),
    env.DB.prepare("SELECT since_gold FROM hero_summon_pity WHERE kingdom_id=?").bind(kingdom.id)
  ]);
  const fresh=stateResults[0]?.results?.[0]||null;
  const buildings=stateResults[1],troops=stateResults[2],heroes=stateResults[3];
  const dragon=stateResults[4]?.results?.[0]||null,research=stateResults[5];
  const territories=stateResults[6],marches=stateResults[7],reports=stateResults[8];
  const heroInventory=stateResults[9],heroHistory=stateResults[10],inventoryItems=stateResults[11];
  const heroSummonPity=stateResults[15]?.results?.[0]||null;
  const recentEvents=stateResults[12],queues=stateResults[13],castleSkins=stateResults[14];
  const [pendingInvites,alliance]=await env.DB.batch([
    env.DB.prepare("SELECT i.id,i.created_at,a.name,a.tag FROM alliance_invites i JOIN alliances a ON a.id=i.alliance_id WHERE i.target_kingdom_id=? ORDER BY i.id DESC").bind(kingdom.id),
    env.DB.prepare("SELECT a.id,a.name,a.tag,a.description,a.level,a.xp,a.max_members,a.territory_count,a.shared_food,a.shared_wood,a.shared_stone,a.shared_iron,a.shared_gold,am.role,am.rank,am.contribution,(SELECT COUNT(*) FROM alliance_members x WHERE x.alliance_id=a.id) AS member_count FROM alliance_members am JOIN alliances a ON a.id=am.alliance_id WHERE am.kingdom_id=?").bind(kingdom.id)
  ]);
  const allianceRow=alliance?.results?.[0]||null;
  let allianceDetails=null;
  if(allianceRow){
    const [members,chat,invites,wars]=await env.DB.batch([
      env.DB.prepare("SELECT am.kingdom_id,am.rank,am.contribution,k.kingdom_name,k.power,k.castle_level,k.prestige FROM alliance_members am JOIN kingdoms k ON k.id=am.kingdom_id WHERE am.alliance_id=? ORDER BY CASE am.rank WHEN 'lider' THEN 4 WHEN 'co_lider' THEN 3 WHEN 'oficial' THEN 2 ELSE 1 END DESC,k.power DESC").bind(allianceRow.id),
      env.DB.prepare("SELECT c.id,c.kingdom_id,c.message,c.created_at,k.kingdom_name,k.castle_level,k.prestige,k.power,am2.rank FROM alliance_chat c JOIN kingdoms k ON k.id=c.kingdom_id LEFT JOIN alliance_members am2 ON am2.alliance_id=c.alliance_id AND am2.kingdom_id=c.kingdom_id WHERE c.alliance_id=? AND EXISTS(SELECT 1 FROM alliance_members WHERE alliance_id=c.alliance_id AND kingdom_id=?) ORDER BY c.id DESC LIMIT 50").bind(allianceRow.id,kingdom.id),
      env.DB.prepare("SELECT i.id,i.created_at,a.name,a.tag FROM alliance_invites i JOIN alliances a ON a.id=i.alliance_id WHERE i.target_kingdom_id=? ORDER BY i.id DESC").bind(kingdom.id),
      env.DB.prepare("SELECT w.id,w.alliance_a_id,w.alliance_b_id,w.starts_at,w.ends_at,w.status,w.score_a,w.score_b,aa.name AS alliance_a_name,aa.tag AS alliance_a_tag,ab.name AS alliance_b_name,ab.tag AS alliance_b_tag FROM alliance_wars w JOIN alliances aa ON aa.id=w.alliance_a_id JOIN alliances ab ON ab.id=w.alliance_b_id WHERE (w.alliance_a_id=? OR w.alliance_b_id=?) ORDER BY w.id DESC LIMIT 10").bind(allianceRow.id,allianceRow.id)
    ]);
    allianceDetails={...allianceRow,territory:getAllianceTerritoryView(allianceRow.territory_count),members:members.results||[],chat:(chat.results||[]).reverse(),invites:invites.results||[],wars:wars.results||[]};
  }
  const totalTroops=(troops.results||[]).reduce((n,u)=>n+Number(u.quantity||0),0);
  const barracksLevel=Math.max(1,Number((buildings.results||[]).find(row=>row.building_type==="barracks")?.level||1));
  const troopCapacity=barracksLevel*TROOP_CAPACITY_PER_BARRACKS_LEVEL;
  const fieldTroops=(marches.results||[]).filter(row=>row.status==="marching").reduce((total,row)=>{
    try{return total+Object.values(JSON.parse(row.units_json||"{}")).reduce((sum,value)=>sum+Math.max(0,Math.floor(Number(value)||0)),0)}catch{return total;}
  },0);
  const queuedTraining=(queues.results||[]).filter(row=>row.queue_type==="training"&&row.status==="running").reduce((sum,row)=>sum+Math.max(0,Number(row.quantity)||0),0);
  const woundedTroops=hospitalEnabled(env)?(troops.results||[]).reduce((n,u)=>n+Number(u.wounded||0),0):0;
  const rallyTroops=await detachedTroops(env,kingdom.id);
  const armyCount=totalTroops+fieldTroops+queuedTraining+woundedTroops+rallyTroops;
  const hospital=hospitalEnabled(env)?{capacity:hospitalScienceCapacity((buildings.results||[]).find(b=>b.building_type==="hospital")?.level,(research.results||[]).find(r=>r.research_key==="military_medicine")?.level),wounded:woundedTroops,maxTreatment:HOSPITAL_HEAL_MAX,patients:(troops.results||[]).filter(u=>u.wounded>0&&Object.hasOwn(UNITS,u.unit_type)).map(u=>({unit:u.unit_type,tier:u.tier,wounded:u.wounded,label:UNITS[u.unit_type].label,foodPerUnit:hospitalHealCost(1,UNITS[u.unit_type].food)}))}:null;
  const academyLevel=(buildings.results||[]).find(row=>row.building_type==="academy")?.level||0;
  const militaryLevel=(research.results||[]).find(row=>row.research_key==="military")?.level||0;
  const topMarchHero=[...(heroInventory.results||[])].sort((a,b)=>{
    const rank={white:1,blue:2,purple:3,gold:4};
    return (rank[b.rarity]||0)-(rank[a.rarity]||0)||
      Number(b.level||0)-Number(a.level||0)||Number(b.stars||0)-Number(a.stars||0);
  })[0]||null;
  const marchLimit=marchCapacity({castleLevel:fresh?.castle_level,
    academyLevel,militaryResearchLevel:militaryLevel,
    hero:topMarchHero?{...topMarchHero,name:topMarchHero.hero_key}:null});
  const marchQueues=marchSlots({castleLevel:fresh?.castle_level,militaryLevel,active:fresh?.active_marches});
  const shop=await getShopState(env,kingdom.id);
  const heroShop=await getHeroShopState(env,kingdom.id,shop.cycle);
  const cosmetics=await getCosmeticState(env,kingdom.id);
  const equipmentRows=await ensureEquipmentTables(env,kingdom.id);
  const fragmentRows=(await env.DB.prepare("SELECT rarity,quantity FROM equipment_fragments WHERE kingdom_id=?").bind(kingdom.id).all()).results||[];
  const equipmentFragments=Object.fromEntries(Object.entries(FRAGMENT_RECIPES).map(([rarity,recipe])=>[rarity,{...recipe,balance:Number(fragmentRows.find(row=>row.rarity===rarity)?.quantity||0)}]));
  const heroEquipment=(await env.DB.prepare("SELECT he.hero_id,h.hero_name,he.slot,he.item_key,he.level FROM hero_equipment he JOIN heroes h ON h.id=he.hero_id WHERE h.kingdom_id=? ORDER BY h.level DESC,h.id,he.slot").bind(kingdom.id).all()).results||[];
  const equippedByItem=new Map(heroEquipment.map(item=>[item.item_key,Number(item.hero_id)]));
  const equipment=equipmentRows.map(row=>({...equipmentView(row),equippedHeroId:equippedByItem.get(row.item_key)||null})).filter(Boolean);
  const ownedEquipmentKeys=new Set(equipmentRows.map(row=>row.item_key));
  const equipmentCatalog=Object.entries(EQUIPMENT_CATALOG).map(([id,def])=>({...def,id,owned:ownedEquipmentKeys.has(id)}));
  const researchLevels=new Map((research.results||[]).map(row=>[row.research_key,Number(row.level)||0]));
  const equipmentResearch=Object.entries(EQUIPMENT_RESEARCH).map(([id,def])=>{const level=researchLevels.get(id)||0;return {...def,id,level,nextCost:Object.fromEntries(Object.entries(def.cost).map(([resource,amount])=>[resource,amount*(level+1)]))};});
  const activeHeroKey=(heroInventory.results||[])[0]?.hero_key||(heroes.results||[])[0]?.hero_key;
  const activeHeroId=Number((heroes.results||[]).find(hero=>hero.hero_key===activeHeroKey)?.id||0);
  const activeGearRows=heroEquipment.filter(item=>Number(item.hero_id)===activeHeroId).map(item=>equipmentRows.find(row=>row.item_key===item.item_key)).filter(Boolean);
  const activeGear=equipmentBonuses(activeGearRows,research.results||[]);
  const equipmentProgression=buildEquipmentProgression(equipmentRows);
  // Skin de castelo ativa pelo mesmo cálculo do combate (inclui o bônus
  // da Aurora dos Fundadores enquanto ativa) — state e combate concordam.
  const activeCastleSkin=await getEquippedCastleSkinCombatBonuses(env,kingdom.id,fresh?.equipped_skin_id);
  const petState=await getPetsState(env,kingdom.id);
  const [dragonOwnedRows,mailRows,huntRows]=await env.DB.batch([
    env.DB.prepare("SELECT dragon_key,level,experience,bond FROM kingdom_dragons WHERE kingdom_id=? ORDER BY dragon_key").bind(kingdom.id),
    env.DB.prepare("SELECT id,source_key,title,body,reward_key,read_at,claimed_at,created_at FROM kingdom_mailbox WHERE kingdom_id=? ORDER BY id DESC LIMIT 50").bind(kingdom.id),
    ...(monsterHuntAccountingEnabled(env)?[
      env.DB.prepare("SELECT energy,updated_at FROM monster_hunt_progress WHERE kingdom_id=?").bind(kingdom.id)
    ]:[])
  ]);
  // Acompanhantes da marcha para o mapa: herói do snapshot + dragão
  // congelado no despacho (arte/nome/nível/% do catálogo). O JSON do
  // snapshot em si não sai do servidor.
  const heroNameByKey=new Map((heroInventory.results||[]).map(row=>[row.hero_key,row.seasonal_hero_name||row.hero_name||null]));
  const marchRows=(marches.results||[]).map(row=>{
    const {hero_snapshot_json:snapshotJson,...march}=row;
    let hero=null;
    try{const parsed=JSON.parse(snapshotJson||"null");if(parsed&&typeof parsed==="object"&&parsed.hero_key)hero={key:parsed.hero_key,name:heroNameByKey.get(parsed.hero_key)||null,level:Number(parsed.level)||1,stars:Number(parsed.stars)||1,rarity:String(parsed.rarity||"white")};}catch{}
    if(!hero&&march.hero_key)hero={key:march.hero_key,name:heroNameByKey.get(march.hero_key)||null,level:null,stars:null,rarity:null};
    return {...march,companion:{hero,dragon:marchDragonView(snapshotJson,dragon)}};
  });
  const dragonCollection=getDragonCollectionView((dragonOwnedRows.results||[]).map(row=>row.dragon_key),dragon?.dragon_key,dragon?.level,dragon?.bond,dragonOwnedRows.results||[]);
  const advancedState=advanced4xEnabled(env)?await Promise.all([
    ensureIntermediateResources(env,kingdom.id),
    env.DB.prepare("SELECT id,defense_type,grid_x,grid_z,width,height,level FROM city_defenses WHERE kingdom_id=? ORDER BY id").bind(kingdom.id).all(),
    getKingdomProgression(env,kingdom.id)
  ]):null;
  const playerProfile=commanderProfile({progression:advancedState?.[2],power,gear:equipment.filter(item=>item.equippedHeroId===activeHeroId),gearBonuses:activeGear,
    energyRow:huntRows?(huntRows.results?.[0]??null):undefined,now:Math.floor(Date.now()/1000)});
  const specialCityBuildings=specialCityEnabled(env)?(await env.DB.prepare("SELECT building_type,grid_x,grid_z,width,height FROM city_special_buildings WHERE kingdom_id=? ORDER BY building_type").bind(kingdom.id).all()).results||[]:[];
  const resourceExpeditions=expeditionAccountingEnabled(env)?await listKingdomResourceExpeditions(env.DB,{kingdomId:kingdom.id}):[];
  return {serverTimeMs:Date.now(),
    resourceExpeditions,resourceExpeditionOverflowEnabled:expeditionOverflowAccessEnabled(env),resourceExpeditionDispatchEnabled:expeditionDispatchEnabled(env),worldCoordinateSpace:canonicalWorldEnabled(env)?"absolute-v1":"legacy",activeCommanderHeroId:activeHeroId||null,activeCommanderHeroKey:activeHeroKey||null,heroSummonOptions:HERO_SUMMON_OPTIONS,trainingOptions:TRAINING_OPTIONS,troopEvolutionT1119Enabled:env.TROOP_EVOLUTION_T11_19_ENABLED==="true",buildingUpgradeOptions:Object.fromEntries((buildings.results||[]).map(b=>[b.building_type,buildingUpgradeOption(b.building_type,b.level)])),legacyWorldGatherEnabled:!legacyGatherAdmissionBlocked(env),worldGatherFixedAmount:env.ENVIRONMENT==="beta"&&env.BETA_GATHERING_5M_ENABLED==="true"?5000000:null,academyScience:scienceEnabled(env)?scienceView(research.results||[],academyLevel,fresh||{}):null,hospital,specialCityBuildings,specialCityCatalog:specialCityEnabled(env)?SPECIAL_CITY_CATALOG:null,advanced4xEnabled:Boolean(advancedState),intermediateResources:advancedState?.[0]||null,
    cityDefenses:advancedState?.[1]?.results||[],playerProgression:advancedState?.[2]||null,
    defenseCatalog:advancedState?DEFENSE_CATALOG:null,castleVip:getCastleVipState(fresh),vipSvip:getVipSvipState({svipMedals:(inventoryItems.results||[]).find(i=>i.item_key==="svip_medal")?.quantity||0,env}),castlePanel:castlePanel({kingdom:fresh,buildings:buildings.results||[],research:research.results||[]}),equipmentFragments,dragonCollection,dragonExpansion:getDragonExpansionView(),heroEquipmentExpansion:getHeroEquipmentExpansionView(),dragonStance:dragonStanceView(dragon),mailbox:mailRows.results||[],giftPackages:Object.fromEntries(Object.values(GIFT_PACKAGES).map(pkg=>[pkg.id,publicGiftPackage(pkg)])),giftCodesEnabled:giftCodesEnabled(env),equipment,heroEquipment,equipmentCatalog,equipmentResearch,equipmentProgression,equipmentBonuses:activeGear,activeCastleSkin,cosmetics,castleSkins:castleSkins.results||[],heroShop,player:{player_id:p.player_id,name:p.name,nickname:p.nickname||null,gems:p.gems},pets:petState.pets,petBonuses:petState.bonuses,petGold:petState.gold,kingdom:fresh,shop,castleMaterials:CASTLE_MATERIALS,recentEvents:recentEvents.results||[],inventoryItems:inventoryItems.results||[],cityLayout:cityLayoutConfig(),buildings:buildings.results||[],troops:troops.results||[],heroes:heroes.results||[],heroInventory:(heroInventory.results||[]).map(heroView),heroSummonOdds:getHeroSummonOdds(),heroSummonPity:heroSummonPityState(heroSummonPity),heroSummonHistory:heroHistory.results||[],dragon,research:research.results||[],researchBonuses:{troopDefensePercent:Math.min(30,Math.max(0,Number((research.results||[]).find(x=>x.research_key==="defense")?.level||0)))},combatBonuses:{castlePowerPercent:Math.min(30,Math.max(0,Number(fresh?.castle_level||1))),castleSkinAttackPercent:activeCastleSkin.attackPercent,castleSkinDefensePercent:activeCastleSkin.defensePercent,castleSkinHealthPercent:activeCastleSkin.healthPercent,legendarySetActive:activeGear.legendarySetActive===true},territories:territories.results||[],marches:marchRows,battleReports:reports.results||[],alliance:allianceDetails,pendingInvites:pendingInvites.results||[],queues:queues.results||[],totalTroops,fieldTroops,rallyTroops,queuedTraining,armyCount,troopCapacity,marchCapacity:marchLimit,marchSlots:marchQueues,playerProfile};
}
async function gameAction(env,playerId,body){
  const p=await env.DB.prepare("SELECT id FROM players WHERE player_id=?").bind(playerId).first();
  if(!p)return json({error:"Jogador não encontrado."},404);
  const k=await env.DB.prepare("SELECT * FROM kingdoms WHERE player_id=?").bind(p.id).first();
  if(!k)return json({error:"Reino não encontrado."},404);
  await syncHeroSystems(env,k.id);
  await applyProduction(env,k.id);
  const type=String(body.type||"");
  let battleOutcome=null;

  if(type==="set_nickname"){
    const nickname=String(body.nickname||"").normalize("NFKC").trim();
    if(!/^[\p{L}\p{N}_-]{3,20}$/u.test(nickname))return json({error:"Use um nickname de 3 a 20 caracteres: letras, números, _ ou -."},400);
    const nicknameKey=nickname.toLocaleLowerCase("en-US");
    try{
      await env.DB.prepare("INSERT INTO player_nicknames(player_id,nickname,nickname_key) VALUES(?,?,?) ON CONFLICT(player_id) DO UPDATE SET nickname=excluded.nickname,nickname_key=excluded.nickname_key")
        .bind(p.id,nickname,nicknameKey).run();
    }catch(error){
      const conflict=await env.DB.prepare("SELECT player_id FROM player_nicknames WHERE nickname_key=?").bind(nicknameKey).first();
      if(conflict&&Number(conflict.player_id)!==Number(p.id))return json({error:"Este nickname já está em uso. Escolha outro."},409);
      throw error;
    }
  }else if(type==="castle_skin_equip"){
    const rawSkinId=body.skinId;
    if(rawSkinId===null||rawSkinId===undefined||rawSkinId===""){
      // Use current persisted state, not the potentially stale request snapshot.
      // The event is committed in the same D1 transaction as the selection.
      await env.DB.batch([
        env.DB.prepare("UPDATE kingdoms SET equipped_skin_id=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND equipped_skin_id IS NOT NULL").bind(k.id),
        env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()=1").bind(k.id,"castle_skin_unequipped","{}")
      ]);
    }else{
      const skinId=Number(rawSkinId);
      if(!Number.isSafeInteger(skinId)||skinId<1)return json({error:"Skin de castelo inválida."},400);
      const result=await env.DB.batch([
        env.DB.prepare("UPDATE kingdoms SET equipped_skin_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND equipped_skin_id IS NOT ? AND EXISTS(SELECT 1 FROM player_skins WHERE player_id=? AND skin_id=?)").bind(skinId,k.id,skinId,p.id,skinId),
        env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()=1").bind(k.id,"castle_skin_equipped",JSON.stringify({skinId})),
        env.DB.prepare("SELECT 1 AS owned FROM player_skins WHERE player_id=? AND skin_id=?").bind(p.id,skinId)
      ]);
      // An already equipped owned skin is an idempotent success, not an error.
      if(!result[2]?.results?.length)return json({error:"Você não possui esta skin."},404);
    }
  }else if(type==="equipment_craft"){
    const itemKey=String(body.itemId||""),def=EQUIPMENT_CATALOG[itemKey];
    if(!def||!def.craft)return json({error:"Projeto de forja inválido."},400);
    const owned=await ensureEquipmentTables(env,k.id);
    if(owned.some(row=>row.item_key===itemKey))return json({error:"Você já possui este equipamento."},409);
    if(def.requiresItem){
      const predecessor=owned.find(row=>row.item_key===def.requiresItem);
      if(!predecessor)return json({error:"Progressão bloqueada: forje primeiro "+(EQUIPMENT_CATALOG[def.requiresItem]?.name||def.requiresItem)+ " ("+(EQUIPMENT_CATALOG[def.requiresItem]?.tierLabel||"raridade anterior")+")."},409);
      if(Number(predecessor.is_locked))return json({error:"Destrave a peça anterior antes de avançar para a próxima raridade."},409);
    }
    for(const [researchKey,requiredLevel] of Object.entries(def.requiredResearch||{})){
      const current=await env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key=?").bind(k.id,researchKey).first();
      if(Number(current?.level||0)<requiredLevel)return json({error:"Pesquise "+(EQUIPMENT_RESEARCH[researchKey]?.name||researchKey)+" nível "+requiredLevel+" antes de forjar esta peça."},409);
    }
    const goldCost=Math.max(0,Math.floor(Number(def.craft.gold)||0)),ironCost=Math.max(0,Math.floor(Number(def.craft.iron)||0));
    const actionId=crypto.randomUUID(),guard="EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?)";
    const result=await env.DB.batch([
      env.DB.prepare("UPDATE kingdoms SET gold=gold-?,iron=iron-?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND gold>=? AND iron>=? AND NOT EXISTS(SELECT 1 FROM kingdom_equipment WHERE kingdom_id=? AND item_key=?)"+(def.requiresItem?" AND EXISTS(SELECT 1 FROM kingdom_equipment WHERE kingdom_id=? AND item_key=? AND is_locked=0)":"")).bind(...[goldCost,ironCost,k.id,goldCost,ironCost,k.id,itemKey,...(def.requiresItem?[k.id,def.requiresItem]:[])]),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id,"__internal_action_guard",actionId),
      env.DB.prepare("INSERT INTO kingdom_equipment(kingdom_id,item_key,level,is_locked) SELECT ?,?,1,0 WHERE "+guard).bind(k.id,itemKey,k.id,actionId),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE "+guard).bind(k.id,"equipment_crafted",JSON.stringify({item:itemKey,gold:goldCost,iron:ironCost}),k.id,actionId),
      env.DB.prepare("DELETE FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?").bind(k.id,actionId)
    ]);
    if(!result[0]?.meta?.changes)return json({error:"Ouro ou ferro insuficiente, ou projeto já forjado."},409);
  }else if(type==="equipment_upgrade"){
    const itemKey=String(body.itemId||""),def=EQUIPMENT_CATALOG[itemKey];
    if(!def)return json({error:"Equipamento inválido."},400);
    const rows=await ensureEquipmentTables(env,k.id),row=rows.find(x=>x.item_key===itemKey);
    if(!row)return json({error:"Equipamento não encontrado."},404);
    if(Number(row.is_locked))return json({error:"Destrave o equipamento antes de evoluir."},409);
    const level=Number(row.level);
    // Beta clients must confirm the exact displayed level. Legacy public clients
    // remain compatible until their own release is approved.
    if(env.ENVIRONMENT==="beta"||body.expectedLevel!==undefined){
      if(!Number.isSafeInteger(body.expectedLevel)||body.expectedLevel<1)
        return json({error:"Informe o nível atual do equipamento."},400);
      if(body.expectedLevel!==level)
        return json({error:"Nível desatualizado. Sincronize o equipamento antes de evoluir."},409);
    }
    if(level>=def.maxLevel)return json({error:"Este equipamento já atingiu o nível máximo."},409);
    const multiplier=({comum:1,raro:1.1,epico:1.2,lendario:1.5})[def.rarity]||1;
    const cost=Math.floor(100*Math.pow(1.3,level)*multiplier);
    const actionId=crypto.randomUUID(),guard="EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?)";
    const statements=[
      env.DB.prepare("UPDATE kingdoms SET gold=gold-?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND gold>=? AND EXISTS(SELECT 1 FROM kingdom_equipment WHERE kingdom_id=? AND item_key=? AND level=? AND is_locked=0)").bind(cost,k.id,cost,k.id,itemKey,level),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id,"__internal_action_guard",actionId),
      env.DB.prepare("UPDATE kingdom_equipment SET level=level+1,updated_at=CURRENT_TIMESTAMP WHERE kingdom_id=? AND item_key=? AND level=? AND is_locked=0 AND "+guard+"").bind(k.id,itemKey,level,k.id,actionId),
      env.DB.prepare("UPDATE hero_equipment SET level=? WHERE item_key=? AND hero_id IN (SELECT id FROM heroes WHERE kingdom_id=?) AND "+guard).bind(level+1,itemKey,k.id,k.id,actionId),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE "+guard+"").bind(k.id,"equipment_upgraded",JSON.stringify({item:itemKey,from:level,to:level+1,cost}),k.id,actionId),
      env.DB.prepare("DELETE FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?").bind(k.id,actionId)
    ];
    const result=await env.DB.batch(statements);
    if(!result[0]?.meta?.changes||!result[2]?.meta?.changes)return json({error:"Ouro insuficiente ou equipamento alterado. Atualize e tente novamente."},409);
  }else if(type==="equipment_fragment_forge"){
    const rarity=String(body.rarity||"");
    if(!Object.hasOwn(FRAGMENT_RECIPES,rarity))return json({error:"Fragmento inválido."},400);
    const recipe=FRAGMENT_RECIPES[rarity];
    const result=await env.DB.batch([
      env.DB.prepare("UPDATE kingdoms SET gold=gold-?,iron=iron-? WHERE id=? AND gold>=? AND iron>=? AND castle_level>=?").bind(recipe.gold,recipe.iron,k.id,recipe.gold,recipe.iron,recipe.castle),
      env.DB.prepare("INSERT INTO equipment_fragments(kingdom_id,rarity,quantity) SELECT ?,?,? WHERE changes()=1 ON CONFLICT(kingdom_id,rarity) DO UPDATE SET quantity=quantity+excluded.quantity").bind(k.id,rarity,recipe.quantity)
    ]);
    if(result[0]?.meta?.changes!==1||result[1]?.meta?.changes!==1)return json({error:"Recursos insuficientes ou nível de castelo indisponível."},409);
  }else if(type==="equipment_enhance"){
    const itemKey=String(body.itemId||"");
    if(!Object.hasOwn(EQUIPMENT_CATALOG,itemKey))return json({error:"Equipamento inválido."},400);
    const def=EQUIPMENT_CATALOG[itemKey],expected=body.expectedEnhancement;
    if(!Number.isSafeInteger(expected)||expected<0||expected>=10)return json({error:"Reforço inválido ou máximo."},400);
    const cost=enhancementCost(expected);
    if(cost===null)return json({error:"Custo de reforço indisponível."},409);
    // The debit checks ownership, lock and exact expected level in the same transaction.
    const result=await env.DB.batch([
      env.DB.prepare("UPDATE equipment_fragments SET quantity=quantity-? WHERE kingdom_id=? AND rarity=? AND quantity>=? AND EXISTS(SELECT 1 FROM kingdom_equipment WHERE kingdom_id=? AND item_key=? AND enhancement=? AND is_locked=0)").bind(cost,k.id,def.rarity,cost,k.id,itemKey,expected),
      env.DB.prepare("UPDATE kingdom_equipment SET enhancement=enhancement+1,updated_at=CURRENT_TIMESTAMP WHERE kingdom_id=? AND item_key=? AND enhancement=? AND is_locked=0 AND changes()=1").bind(k.id,itemKey,expected),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()=1").bind(k.id,"equipment_enhanced",JSON.stringify({item:itemKey,from:expected,to:expected+1,rarity:def.rarity,cost}))
    ]);
    if(result[0]?.meta?.changes!==1||result[1]?.meta?.changes!==1)return json({error:"Fragmentos insuficientes, peça travada ou reforço desatualizado."},409);
  }else if(type==="equipment_equip"){
    const itemKey=String(body.itemId||""),heroId=Number(body.heroId),def=EQUIPMENT_CATALOG[itemKey];
    if(!def||!Number.isSafeInteger(heroId)||heroId<1)return json({error:"Equipamento ou herói inválido."},400);
    const rows=await ensureEquipmentTables(env,k.id),row=rows.find(x=>x.item_key===itemKey);
    if(!row)return json({error:"Equipamento não encontrado no inventário."},404);
    const hero=await env.DB.prepare("SELECT id FROM heroes WHERE id=? AND kingdom_id=?").bind(heroId,k.id).first();
    if(!hero)return json({error:"Herói não pertence a este reino."},404);
    // Read the canonical level within the same D1 transaction, not the stale
    // value observed before another concurrent equipment upgrade.
    const result=await env.DB.batch([
      env.DB.prepare("DELETE FROM hero_equipment WHERE item_key=? AND hero_id IN (SELECT id FROM heroes WHERE kingdom_id=?) AND EXISTS(SELECT 1 FROM heroes WHERE id=? AND kingdom_id=?) AND EXISTS(SELECT 1 FROM kingdom_equipment WHERE kingdom_id=? AND item_key=?)").bind(itemKey,k.id,heroId,k.id,k.id,itemKey),
      env.DB.prepare("INSERT INTO hero_equipment(hero_id,slot,item_key,level) SELECT ?,?,ke.item_key,ke.level FROM kingdom_equipment ke JOIN heroes h ON h.id=? AND h.kingdom_id=ke.kingdom_id WHERE ke.kingdom_id=? AND ke.item_key=? ON CONFLICT(hero_id,slot) DO UPDATE SET item_key=excluded.item_key,level=excluded.level").bind(heroId,def.slot,heroId,k.id,itemKey)
    ]);
    if(result[1]?.meta?.changes!==1)return json({error:"Não foi possível equipar a peça. Sincronize o reino."},409);
  }else if(type==="equipment_unequip"){
    const itemKey=String(body.itemId||""),heroId=Number(body.heroId);
    if(!EQUIPMENT_CATALOG[itemKey]||!Number.isSafeInteger(heroId)||heroId<1)return json({error:"Equipamento ou herói inválido."},400);
    const hero=await env.DB.prepare("SELECT id FROM heroes WHERE id=? AND kingdom_id=?").bind(heroId,k.id).first();
    if(!hero)return json({error:"Herói não pertence a este reino."},404);
    const result=await env.DB.prepare("DELETE FROM hero_equipment WHERE hero_id=? AND item_key=?").bind(heroId,itemKey).run();
    if(!result.meta.changes)return json({error:"Este equipamento não está equipado nesse herói."},409);
  }else if(type==="equipment_lock"){
    const itemKey=String(body.itemId||"");
    if(!EQUIPMENT_CATALOG[itemKey])return json({error:"Equipamento inválido."},400);
    const rows=await ensureEquipmentTables(env,k.id),row=rows.find(x=>x.item_key===itemKey);
    if(!row)return json({error:"Equipamento não encontrado."},404);
    await env.DB.prepare("UPDATE kingdom_equipment SET is_locked=?,updated_at=CURRENT_TIMESTAMP WHERE kingdom_id=? AND item_key=?").bind(Number(!Number(row.is_locked)),k.id,itemKey).run();
  }else if(type==="skin_set_equip"){
    const itemId=String(body.itemId||""),skin=Object.hasOwn(PANTHEON_SKIN_ITEMS,itemId)?PANTHEON_SKIN_ITEMS[itemId]:null;
    if(!skin)return json({error:"Peça de conjunto inválida."},400);
    const owned=await env.DB.prepare("SELECT 1 FROM kingdom_cosmetics WHERE kingdom_id=? AND item_id=?").bind(k.id,itemId).first();
    if(!owned)return json({error:"Você precisa adquirir esta peça antes de equipá-la."},404);
    const result=await env.DB.batch([
      env.DB.prepare("UPDATE kingdom_cosmetics SET equipped_slot=NULL WHERE kingdom_id=? AND equipped_slot=? AND EXISTS(SELECT 1 FROM kingdom_cosmetics WHERE kingdom_id=? AND item_id=?)").bind(k.id,skin.slot,k.id,itemId),
      env.DB.prepare("UPDATE kingdom_cosmetics SET equipped_slot=? WHERE kingdom_id=? AND item_id=?").bind(skin.slot,k.id,itemId),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id,"skin_set_piece_equipped",JSON.stringify({itemId,slot:skin.slot,setId:skin.setId}))
    ]);
    if(!result[1]?.meta?.changes)return json({error:"Não foi possível equipar esta peça. Sincronize o inventário e tente novamente."},409);
  }else if(type==="skin_set_unequip"){
    const slot=String(body.slot||"");
    if(!["head","body","weapon","relic","aura"].includes(slot))return json({error:"Espaço de equipamento inválido."},400);
    const result=await env.DB.prepare("UPDATE kingdom_cosmetics SET equipped_slot=NULL WHERE kingdom_id=? AND equipped_slot=?").bind(k.id,slot).run();
    if(result.meta?.changes)await env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) VALUES(?,?,?)").bind(k.id,"skin_set_piece_unequipped",JSON.stringify({slot})).run();
  }else if(type==="cosmetic_buy"){
    await ensureCosmeticDefaults(env,k.id);
    const id=String(body.skin||""),skin=Object.hasOwn(COSMETIC_SKINS,id)?COSMETIC_SKINS[id]:null;
    if(!skin)return json({error:"Skin inválida."},400);
    const price=Math.max(1,Math.floor(Number(skin.price)||0));
    const result=await env.DB.batch([
      env.DB.prepare("UPDATE players SET gems=gems-? WHERE id=? AND gems>=? AND NOT EXISTS(SELECT 1 FROM kingdom_cosmetics WHERE kingdom_id=? AND item_id=?)").bind(price,p.id,price,k.id,id),
      env.DB.prepare("INSERT INTO kingdom_cosmetics(kingdom_id,item_id,kind) SELECT ?,?,'standard' WHERE changes()>0").bind(k.id,id),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id,"cosmetic_skin_purchased",JSON.stringify({skin:id,price}))
    ]);
    if(!result[0]?.meta?.changes)return json({error:"Diamantes insuficientes ou skin já adquirida."},409);
  }else if(type==="cosmetic_claim"){
    await ensureCosmeticDefaults(env,k.id);
    const collectionId=String(body.collection||""),col=COSMETIC_COLLECTIONS.find(x=>x.id===collectionId);
    if(!col)return json({error:"Coleção inválida."},400);
    const ownedRows=await env.DB.prepare("SELECT item_id FROM kingdom_cosmetics WHERE kingdom_id=?").bind(k.id).all();
    const owned=new Set((ownedRows.results||[]).map(x=>x.item_id));
    const complete=col.special?COSMETIC_COLLECTIONS.filter(x=>!x.special).every(x=>x.skins.every(id=>owned.has(id))):col.skins.every(id=>owned.has(id));
    if(!complete)return json({error:"Ainda faltam skins para completar esta coleção."},409);
    // A chave única da recompensa é o bloqueio de idempotência. Só a requisição
    // que inserir a reivindicação pode creditar diamantes, fragmentos e evento.
    const result=await env.DB.batch([
      env.DB.prepare("INSERT INTO kingdom_collection_claims(kingdom_id,collection_id) VALUES(?,?) ON CONFLICT(kingdom_id,collection_id) DO NOTHING").bind(k.id,collectionId),
      env.DB.prepare("UPDATE players SET gems=gems+? WHERE id=? AND changes()>0").bind(col.gems,p.id),
      env.DB.prepare("UPDATE kingdom_cosmetic_wallet SET shards=shards+? WHERE kingdom_id=? AND changes()>0").bind(col.shards,k.id),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id,"collection_reward",JSON.stringify({collection:collectionId,gems:col.gems,shards:col.shards}))
    ]);
    if(!result[0]?.meta?.changes)return json({error:"Esta recompensa já foi resgatada."},409);
  }else if(type==="seasonal_buy"){
    const id=String(body.skin||""),skin=SEASONAL_COSMETICS.find(x=>x.id===id);
    if(!skin)return json({error:"Skin sazonal inválida."},400);
    if(Date.now()>=Date.parse(SEASON_END))return json({error:"O evento sazonal terminou."},409);
    const exists=await env.DB.prepare("SELECT 1 FROM kingdom_cosmetics WHERE kingdom_id=? AND item_id=?").bind(k.id,id).first();
    if(exists)return json({error:"Você já possui esta skin."},409);
    const purchase=await env.DB.batch([
      env.DB.prepare("UPDATE players SET gems=gems-? WHERE id=? AND gems>=? AND NOT EXISTS(SELECT 1 FROM kingdom_cosmetics WHERE kingdom_id=? AND item_id=?)").bind(skin.price,p.id,skin.price,k.id,id),
      env.DB.prepare("INSERT INTO kingdom_cosmetics(kingdom_id,item_id,kind) SELECT ?,?,'seasonal' WHERE changes()>0").bind(k.id,id),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id,"seasonal_skin_purchased",JSON.stringify({skin:id,price:skin.price}))
    ]);
    if(!purchase[0]?.meta?.changes)return json({error:"Diamantes insuficientes ou skin já adquirida."},409);
  }else if(type==="skin_fuse"){
    const inputs=Array.isArray(body.inputs)?body.inputs.map(String):[];
    if(inputs.length!==3||new Set(inputs).size!==3)return json({error:"Selecione três skins diferentes."},400);
    const recipe=SKIN_FUSIONS.find(x=>[...x.inputs].sort().join("|")===[...inputs].sort().join("|"));
    if(!recipe)return json({error:"Essa combinação não possui uma receita de fusão."},400);
    const output=recipe.output;
    const owned=await env.DB.prepare("SELECT item_id FROM kingdom_cosmetics WHERE kingdom_id=? AND item_id IN (?,?,?)").bind(k.id,...inputs).all();
    if((owned.results||[]).length!==3)return json({error:"Você não possui todas as skins selecionadas."},409);
    const fusion=await env.DB.batch([
      env.DB.prepare("UPDATE kingdom_cosmetic_wallet SET shards=shards-50 WHERE kingdom_id=? AND shards>=50 AND (SELECT COUNT(*) FROM kingdom_cosmetics WHERE kingdom_id=? AND item_id IN (?,?,?))=3 AND NOT EXISTS(SELECT 1 FROM kingdom_cosmetics WHERE kingdom_id=? AND item_id=?)").bind(k.id,k.id,...inputs,k.id,output.id),
      env.DB.prepare("DELETE FROM kingdom_cosmetics WHERE kingdom_id=? AND item_id=? AND changes()>0").bind(k.id,inputs[0]),
      env.DB.prepare("DELETE FROM kingdom_cosmetics WHERE kingdom_id=? AND item_id=? AND changes()>0").bind(k.id,inputs[1]),
      env.DB.prepare("DELETE FROM kingdom_cosmetics WHERE kingdom_id=? AND item_id=? AND changes()>0").bind(k.id,inputs[2]),
      env.DB.prepare("INSERT INTO kingdom_cosmetics(kingdom_id,item_id,kind) SELECT ?,?,'fused' WHERE changes()>0").bind(k.id,output.id),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id,"skin_fused",JSON.stringify({inputs,output:output.id,shards:50}))
    ]);
    if(!fusion[0]?.meta?.changes)return json({error:"Fragmentos insuficientes, skins alteradas ou fusão já realizada."},409);
  }else if(type==="castle_shield_activate"){
    const result=await activateCastleShield(env,Number(k.id),body);
    if(!result.ok)return json({error:result.error},result.status);
  }else if(type==="shop_buy"){
    const itemId=String(body.item||""),source=String(body.source||"shop"),item=Object.hasOwn(SHOP_ITEMS,itemId)?SHOP_ITEMS[itemId]:null;
    if(!item||!["shop","merchant"].includes(source))return json({error:"Produto ou origem inválidos."},400);
    let price=item.price,cycle=null,offer=null;
    if(source==="merchant"){
      cycle=merchantCycle();
      const rotationError=merchantRotationError(body,cycle);
      if(rotationError)return rotationError;
      offer=merchantOffers(cycle).find(x=>x.id===itemId);
      if(!offer)return json({error:"Esta oferta não pertence à rotação atual."},409);
      price=offer.price;
    }
    if(containsCastleShield(item.gives)&&!castleShieldsEnabled(env))
      return json({error:"Escudos disponíveis quando a proteção PvP do castelo estiver ativa."},409);
    const actionId=crypto.randomUUID(),guard="EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?)";
    const statements=[];
    if(offer)statements.push(env.DB.prepare("INSERT OR IGNORE INTO merchant_stock(kingdom_id,cycle_id,item_id,stock) VALUES(?,?,?,?)").bind(k.id,cycle,itemId,offer.stock));
    const stockCheck=offer?" AND EXISTS(SELECT 1 FROM merchant_stock WHERE kingdom_id=? AND cycle_id=? AND item_id=? AND stock>0)":"";
    const stockBindings=offer?[k.id,cycle,itemId]:[];
    const debitIndex=statements.length;
    statements.push(item.currency==="gems"
      ?env.DB.prepare("UPDATE players SET gems=gems-? WHERE id=? AND gems>=?"+stockCheck).bind(price,p.id,price,...stockBindings)
      :env.DB.prepare("UPDATE kingdoms SET gold=gold-? WHERE id=? AND gold>=?"+stockCheck).bind(price,k.id,price,...stockBindings));
    if(offer)statements.push(env.DB.prepare("UPDATE merchant_stock SET stock=stock-1 WHERE kingdom_id=? AND cycle_id=? AND item_id=? AND stock>0 AND changes()=1").bind(k.id,cycle,itemId));
    const guardIndex=statements.length;
    statements.push(env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()=1").bind(k.id,"__internal_action_guard",actionId));
    for(const [key,amount] of Object.entries(item.gives)){
      if(["food","wood","stone","iron","gold"].includes(key))statements.push(env.DB.prepare("UPDATE kingdoms SET "+key+"="+key+"+? WHERE id=? AND "+guard).bind(amount,k.id,k.id,actionId));
      else statements.push(env.DB.prepare("INSERT INTO shop_inventory(kingdom_id,item_id,quantity) SELECT ?,?,? WHERE "+guard+" ON CONFLICT(kingdom_id,item_id) DO UPDATE SET quantity=quantity+excluded.quantity").bind(k.id,key,amount,k.id,actionId));
    }
    statements.push(env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE "+guard).bind(k.id,"shop_purchase",JSON.stringify({item:itemId,source,price,currency:item.currency}),k.id,actionId));
    statements.push(env.DB.prepare("DELETE FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?").bind(k.id,actionId));
    const purchase=await env.DB.batch(statements);
    if(purchase[debitIndex]?.meta?.changes!==1||purchase[guardIndex]?.meta?.changes!==1)return json({error:"Saldo insuficiente ou oferta esgotada. Nenhum valor foi debitado."},409);

  }else if(type==="merchant_exchange"){
    const cycle=merchantCycle(),rotationError=merchantRotationError(body,cycle);
    if(rotationError)return rotationError;
    const offerId=String(body.offerId||""),offer=merchantExchangeOffers(cycle).find(item=>item.id===offerId);
    if(!offer)return json({error:"Esta troca não pertence à rotação atual do mercador."},409);
    await env.DB.prepare("INSERT OR IGNORE INTO merchant_stock(kingdom_id,cycle_id,item_id,stock) VALUES(?,?,?,?)").bind(k.id,cycle,offer.id,offer.stock).run();
    const actionId=crypto.randomUUID(),stockGuard=crypto.randomUUID(),paidGuard=crypto.randomUUID();
    const guard=(id)=>"EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?)";
    const resourceBindings=["food","wood","stone","iron","gold"].map(key=>Number(offer.costs[key]||0));
    const resourceChecks=["food","wood","stone","iron","gold"].map(key=>" AND "+key+">=?").join("");
    const batch=await env.DB.batch([
      env.DB.prepare("UPDATE merchant_stock SET stock=stock-1 WHERE kingdom_id=? AND cycle_id=? AND item_id=? AND stock>0").bind(k.id,cycle,offer.id),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id,"__internal_action_guard",stockGuard),
      env.DB.prepare("UPDATE kingdoms SET food=food-?,wood=wood-?,stone=stone-?,iron=iron-?,gold=gold-?,updated_at=CURRENT_TIMESTAMP WHERE id=?"+resourceChecks+" AND "+guard(stockGuard)).bind(...resourceBindings,k.id,...resourceBindings,k.id,stockGuard),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0 AND "+guard(stockGuard)).bind(k.id,"__internal_action_guard",paidGuard,k.id,stockGuard),
      env.DB.prepare("INSERT INTO shop_inventory(kingdom_id,item_id,quantity) SELECT ?,?,? WHERE "+guard(paidGuard)+" ON CONFLICT(kingdom_id,item_id) DO UPDATE SET quantity=quantity+excluded.quantity").bind(k.id,offer.reward.item,offer.reward.quantity,k.id,paidGuard),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE "+guard(paidGuard)).bind(k.id,"merchant_exchange",JSON.stringify({offer:offer.id,costs:offer.costs,reward:offer.reward}),k.id,paidGuard),
      env.DB.prepare("UPDATE merchant_stock SET stock=stock+1 WHERE kingdom_id=? AND cycle_id=? AND item_id=? AND "+guard(stockGuard)+" AND NOT "+guard(paidGuard)).bind(k.id,cycle,offer.id,k.id,stockGuard,k.id,paidGuard),
      env.DB.prepare("DELETE FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json IN (?,?)").bind(k.id,stockGuard,paidGuard)
    ]);
    if(!batch[0]?.meta?.changes)return json({error:"Oferta esgotada nesta rotação."},409);
    if(!batch[2]?.meta?.changes)return json({error:"Recursos insuficientes para concluir esta troca. Nenhum recurso foi debitado."},409);
  }else if(type==="hero_shop_buy"){
    const cycle=merchantCycle(),rotationError=merchantRotationError(body,cycle);
    if(rotationError)return rotationError;
    const heroKey=String(body.heroKey||"");
    if(!/^[a-z0-9_]{2,64}$/.test(heroKey))return json({error:"Herói inválido para a loja."},400);
    const hero=await env.DB.prepare("SELECT rarity,fragments FROM hero_inventory WHERE kingdom_id=? AND hero_key=?").bind(k.id,heroKey).first();
    if(!hero)return json({error:"A loja só vende fragmentos de heróis que você já recrutou."},404);
    const rule=HERO_FRAGMENT_SHOP[hero.rarity];
    if(!rule)return json({error:"Este herói não possui oferta de fragmentos nesta rotação."},409);
    const itemId="hero_frag_"+heroKey;
    await env.DB.prepare("INSERT OR IGNORE INTO merchant_stock(kingdom_id,cycle_id,item_id,stock) VALUES(?,?,?,?)").bind(k.id,cycle,itemId,rule.stock).run();
    const actionId=crypto.randomUUID(),stockGuard=crypto.randomUUID(),paidGuard=crypto.randomUUID();
    const guard=(id)=>"EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?)";
    const keys=["food","wood","stone","iron","gold"],values=keys.map(key=>Number(rule.costs[key]||0));
    const checks=keys.map(key=>" AND "+key+">=?").join("");
    const batch=await env.DB.batch([
      env.DB.prepare("UPDATE merchant_stock SET stock=stock-1 WHERE kingdom_id=? AND cycle_id=? AND item_id=? AND stock>0").bind(k.id,cycle,itemId),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id,"__internal_action_guard",stockGuard),
      env.DB.prepare("UPDATE kingdoms SET food=food-?,wood=wood-?,stone=stone-?,iron=iron-?,gold=gold-?,updated_at=CURRENT_TIMESTAMP WHERE id=?"+checks+" AND EXISTS(SELECT 1 FROM hero_inventory WHERE kingdom_id=? AND hero_key=?) AND "+guard(stockGuard)).bind(...values,k.id,...values,k.id,heroKey,k.id,stockGuard),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0 AND "+guard(stockGuard)).bind(k.id,"__internal_action_guard",paidGuard,k.id,stockGuard),
      env.DB.prepare("UPDATE hero_inventory SET fragments=fragments+? WHERE kingdom_id=? AND hero_key=? AND "+guard(paidGuard)).bind(rule.quantity,k.id,heroKey,k.id,paidGuard),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0 AND "+guard(paidGuard)).bind(k.id,"__internal_action_guard",actionId,k.id,paidGuard),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE "+guard(actionId)).bind(k.id,"hero_fragments_purchased",JSON.stringify({hero:heroKey,quantity:rule.quantity,costs:rule.costs}),k.id,actionId),
      env.DB.prepare("UPDATE merchant_stock SET stock=stock+1 WHERE kingdom_id=? AND cycle_id=? AND item_id=? AND "+guard(stockGuard)+" AND NOT "+guard(paidGuard)).bind(k.id,cycle,itemId,k.id,stockGuard,k.id,paidGuard),
      env.DB.prepare("DELETE FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json IN (?,?,?)").bind(k.id,stockGuard,paidGuard,actionId)
    ]);
    if(!batch[0]?.meta?.changes)return json({error:"Oferta de fragmentos esgotada nesta rotação."},409);
    if(!batch[2]?.meta?.changes)return json({error:"Recursos insuficientes para comprar fragmentos. Nenhum recurso foi debitado."},409);
    if(!batch[4]?.meta?.changes)return json({error:"Não foi possível creditar os fragmentos. Atualize a loja."},409);
  }else if(type==="queue_speedup"){
    const queueId=Number(body.queueId),itemId=String(body.itemId||""),quantity=Number(body.quantity??1);
    const speedups={
      construction:{acc_5min:300,acc_1h:3600,acc_8h:28800,acc_1d:86400},
      training:{train_1h:3600,train_8h:28800},
      research:{res_1h:3600,res_8h:28800}
    };
    if(!Number.isSafeInteger(queueId)||queueId<1||!Number.isSafeInteger(quantity)||quantity<1||quantity>25)return json({error:"Fila ou quantidade de aceleradores inválida."},400);
    const queue=await env.DB.prepare("SELECT id,queue_type,status,started_at,completes_at FROM kingdom_queues WHERE id=? AND kingdom_id=? AND status='running'").bind(queueId,k.id).first();
    if(!queue)return json({error:"Fila ativa não encontrada neste reino."},404);
    const secondsPerItem=speedups[queue.queue_type]?.[itemId];
    if(!secondsPerItem)return json({error:"Este acelerador não corresponde ao tipo desta fila."},400);
    const inventory=await env.DB.prepare("SELECT quantity FROM shop_inventory WHERE kingdom_id=? AND item_id=?").bind(k.id,itemId).first();
    if(Number(inventory?.quantity||0)<quantity)return json({error:"Quantidade de aceleradores insuficiente."},409);
    const now=Date.now(),remaining=Math.max(0,Date.parse(queue.completes_at)-now);
    if(!Number.isFinite(remaining)||remaining<=0)return json({error:"Esta fila já está concluindo. Atualize o reino para sincronizar."},409);
    const reduction=Math.min(remaining,secondsPerItem*quantity*1000);
    const newCompletesAt=new Date(Math.max(Date.parse(queue.started_at)+1000,Date.parse(queue.completes_at)-reduction)).toISOString();
    const stockGuard=crypto.randomUUID(),actionId=crypto.randomUUID();
    const guard=(id)=>"EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?)";
    const batch=await env.DB.batch([
      env.DB.prepare("UPDATE shop_inventory SET quantity=quantity-? WHERE kingdom_id=? AND item_id=? AND quantity>=?").bind(quantity,k.id,itemId,quantity),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id,"__internal_action_guard",stockGuard),
      env.DB.prepare("UPDATE kingdom_queues SET completes_at=? WHERE id=? AND kingdom_id=? AND queue_type=? AND status='running' AND completes_at=? AND "+guard(stockGuard)).bind(newCompletesAt,queueId,k.id,queue.queue_type,queue.completes_at,k.id,stockGuard),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0 AND "+guard(stockGuard)).bind(k.id,"__internal_action_guard",actionId,k.id,stockGuard),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE "+guard(actionId)).bind(k.id,"queue_speedup",JSON.stringify({queueId,itemId,quantity,reducedSeconds:Math.ceil(reduction/1000),completesAt:newCompletesAt}),k.id,actionId),
      env.DB.prepare("UPDATE shop_inventory SET quantity=quantity+? WHERE kingdom_id=? AND item_id=? AND "+guard(stockGuard)+" AND NOT "+guard(actionId)).bind(quantity,k.id,itemId,k.id,stockGuard,k.id,actionId),
      env.DB.prepare("DELETE FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json IN (?,?)").bind(k.id,stockGuard,actionId)
    ]);
    if(!batch[0]?.meta?.changes)return json({error:"Aceleradores insuficientes ou inventário alterado."},409);
    if(!batch[2]?.meta?.changes)return json({error:"A fila foi alterada por outra ação. O acelerador foi devolvido."},409);
  }else if(type==="alliance_create"){
    const name=String(body.name||"").trim().slice(0,32);
    const tag=String(body.tag||name.replace(/[^a-z0-9]/gi,"").slice(0,4)).toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,5);
    if(name.length<3||tag.length<2)return json({error:"Informe nome com 3 caracteres e sigla com 2 a 5 letras."},400);
    const existing=await env.DB.prepare("SELECT alliance_id FROM alliance_members WHERE kingdom_id=?").bind(k.id).first();
    if(existing)return json({error:"Seu reino já pertence a uma aliança."},409);
    try{
      // D1 batch is atomic: never leave an alliance without its leader.
      // Recheck membership inside the transaction, not just the preflight.
      const result=await env.DB.batch([
        env.DB.prepare("INSERT INTO alliances(name,tag,leader_kingdom_id,description) SELECT ?,?,?,'Aliança do Clash of Izzy' WHERE NOT EXISTS(SELECT 1 FROM alliance_members WHERE kingdom_id=?)").bind(name,tag,k.id,k.id),
        env.DB.prepare("INSERT INTO alliance_members(alliance_id,kingdom_id,role,rank) SELECT id,?,'leader','lider' FROM alliances WHERE tag=? AND leader_kingdom_id=? AND changes()=1").bind(k.id,tag,k.id)
      ]);
      if(!result[0]?.meta?.changes||!result[1]?.meta?.changes)return json({error:"Seu reino já pertence a uma aliança."},409);
    }catch(e){return json({error:"Nome ou sigla já estão em uso."},409)}
  }else if(type==="alliance_join"){
    const tag=String(body.tag||"").trim().toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,5);
    if(!tag)return json({error:"Informe a sigla da aliança."},400);
    const existing=await env.DB.prepare("SELECT alliance_id FROM alliance_members WHERE kingdom_id=?").bind(k.id).first();
    if(existing)return json({error:"Seu reino já pertence a uma aliança."},409);
    const alliance=await env.DB.prepare("SELECT id,max_members FROM alliances WHERE tag=?").bind(tag).first();
    if(!alliance)return json({error:"Aliança não encontrada."},404);
    const joined=await env.DB.prepare("INSERT INTO alliance_members(alliance_id,kingdom_id,role) SELECT ?,?,'member' WHERE (SELECT COUNT(*) FROM alliance_members WHERE alliance_id=?) < ?")
      .bind(alliance.id,k.id,alliance.id,alliance.max_members).run();
    if(!joined.meta.changes)return json({error:"A aliança atingiu o limite de membros."},409);
  }else if(type==="alliance_invite"){
    const member=await env.DB.prepare("SELECT alliance_id,rank FROM alliance_members WHERE kingdom_id=?").bind(k.id).first();
    if(!member||!["lider","co_lider","oficial"].includes(member.rank))return json({error:"Seu cargo não permite convidar jogadores."},403);
    const targetName=String(body.targetName||"").trim().slice(0,32);
    const target=await env.DB.prepare("SELECT id FROM kingdoms WHERE kingdom_name=?").bind(targetName).first();
    if(!target)return json({error:"Reino não encontrado. Confira o nome exato."},404);
    if(target.id===k.id)return json({error:"Você já está nesta aliança."},409);
    const already=await env.DB.prepare("SELECT 1 FROM alliance_members WHERE kingdom_id=?").bind(target.id).first();
    if(already)return json({error:"Este reino já pertence a uma aliança."},409);
    const count=await env.DB.prepare("SELECT COUNT(*) AS n FROM alliance_members WHERE alliance_id=?").bind(member.alliance_id).first();
    const cap=await env.DB.prepare("SELECT max_members FROM alliances WHERE id=?").bind(member.alliance_id).first();
    if(count.n>=cap.max_members)return json({error:"Aliança atingiu o limite de membros."},409);
    await env.DB.prepare("INSERT OR IGNORE INTO alliance_invites(alliance_id,target_kingdom_id,invited_by_kingdom_id) VALUES(?,?,?)").bind(member.alliance_id,target.id,k.id).run();
  }else if(type==="alliance_accept_invite"){
    const inviteId=Number(body.inviteId);
    const invite=await env.DB.prepare("SELECT i.alliance_id,a.max_members FROM alliance_invites i JOIN alliances a ON a.id=i.alliance_id WHERE i.id=? AND i.target_kingdom_id=?").bind(inviteId,k.id).first();
    if(!invite)return json({error:"Convite não encontrado."},404);
    const current=await env.DB.prepare("SELECT 1 FROM alliance_members WHERE kingdom_id=?").bind(k.id).first();
    if(current)return json({error:"Seu reino já pertence a uma aliança."},409);
    const count=await env.DB.prepare("SELECT COUNT(*) AS n FROM alliance_members WHERE alliance_id=?").bind(invite.alliance_id).first();
    if(count.n>=invite.max_members)return json({error:"A aliança está cheia."},409);
    const accepted=await env.DB.batch([
      env.DB.prepare("INSERT INTO alliance_members(alliance_id,kingdom_id,role,rank) SELECT i.alliance_id,?,'member','membro' FROM alliance_invites i JOIN alliances a ON a.id=i.alliance_id WHERE i.id=? AND i.target_kingdom_id=? AND NOT EXISTS(SELECT 1 FROM alliance_members WHERE kingdom_id=?) AND (SELECT COUNT(*) FROM alliance_members WHERE alliance_id=i.alliance_id)<a.max_members").bind(k.id,inviteId,k.id,k.id),
      env.DB.prepare("DELETE FROM alliance_invites WHERE id=? AND target_kingdom_id=? AND changes()=1").bind(inviteId,k.id)
    ]);
    if(accepted[0]?.meta?.changes!==1)return json({error:"Convite alterado, aliança cheia ou reino já associado."},409);
  }else if(type==="alliance_promote"){
    const member=await env.DB.prepare("SELECT alliance_id,rank FROM alliance_members WHERE kingdom_id=?").bind(k.id).first();
    const targetId=Number(body.targetKingdomId),newRank=String(body.rank||"");
    const ranks={membro:1,oficial:2,co_lider:3,lider:4};
    if(!member||!Object.hasOwn(ranks,newRank))return json({error:"Cargo ou aliança inválidos."},400);
    const target=await env.DB.prepare("SELECT rank FROM alliance_members WHERE alliance_id=? AND kingdom_id=?").bind(member.alliance_id,targetId).first();
    if(!target)return json({error:"Membro não encontrado."},404);
    if(member.rank!=="lider"&&!(member.rank==="co_lider"&&newRank==="oficial"&&target.rank==="membro"))return json({error:"Somente o líder pode atribuir esse cargo."},403);
    if(newRank==="lider")return json({error:"Transfira a liderança pelo painel de gestão."},400);
    if(ranks[newRank]>=ranks[member.rank]||ranks[target.rank]>=ranks[member.rank])return json({error:"Você não pode alterar um cargo igual ou superior ao seu."},403);
    await env.DB.prepare("UPDATE alliance_members SET rank=?,role=? WHERE alliance_id=? AND kingdom_id=?").bind(newRank,newRank==="lider"?"leader":newRank==="membro"?"member":"officer",member.alliance_id,targetId).run();
  }else if(type==="alliance_kick"){
    const member=await env.DB.prepare("SELECT alliance_id,rank FROM alliance_members WHERE kingdom_id=?").bind(k.id).first();
    const targetId=Number(body.targetKingdomId);
    if(!member)return json({error:"Você não pertence a uma aliança."},409);
    const target=await env.DB.prepare("SELECT rank FROM alliance_members WHERE alliance_id=? AND kingdom_id=?").bind(member.alliance_id,targetId).first();
    if(!target)return json({error:"Membro não encontrado."},404);
    const ranks={membro:1,oficial:2,co_lider:3,lider:4};
    if(ranks[member.rank]<=ranks[target.rank]||member.rank==="oficial")return json({error:"Seu cargo não permite expulsar esse membro."},403);
    await env.DB.prepare("DELETE FROM alliance_members WHERE alliance_id=? AND kingdom_id=?").bind(member.alliance_id,targetId).run();
  }else if(type==="alliance_donate"){
    const member=await env.DB.prepare("SELECT alliance_id FROM alliance_members WHERE kingdom_id=?").bind(k.id).first();
    const resource=String(body.resource||""),amount=Number(body.amount);
    const allowed={food:"shared_food",wood:"shared_wood",stone:"shared_stone",iron:"shared_iron",gold:"shared_gold"};
    if(!member||!Object.hasOwn(allowed,resource)||!Number.isSafeInteger(amount)||amount<100||amount>1000000)return json({error:"Doação inválida. Mínimo de 100 recursos."},400);
    const xp=Math.floor(amount/100);
    const donation=await env.DB.batch([
      env.DB.prepare("UPDATE kingdoms SET "+resource+"="+resource+"-? WHERE id=? AND "+resource+">=? AND EXISTS(SELECT 1 FROM alliance_members m JOIN alliances a ON a.id=m.alliance_id WHERE m.kingdom_id=? AND m.alliance_id=?)").bind(amount,k.id,amount,k.id,member.alliance_id),
      env.DB.prepare("UPDATE alliances SET "+allowed[resource]+"="+allowed[resource]+"+?,xp=xp+? WHERE id=? AND changes()=1").bind(amount,xp,member.alliance_id),
      env.DB.prepare("UPDATE alliance_members SET contribution=contribution+? WHERE alliance_id=? AND kingdom_id=? AND changes()=1").bind(xp,member.alliance_id,k.id),
      env.DB.prepare("INSERT INTO resource_ledger(kingdom_id,resource,amount,reason) SELECT ?,?,?,? WHERE changes()=1").bind(k.id,resource,-amount,"doação para aliança")
    ]);
    if(donation[0]?.meta?.changes!==1)return json({error:"Recursos insuficientes ou associação alterada."},409);
    let a=await env.DB.prepare("SELECT level,xp,max_members FROM alliances WHERE id=?").bind(member.alliance_id).first();
    while(a.xp>=a.level*1000){
      const need=a.level*1000;
      await env.DB.prepare("UPDATE alliances SET xp=xp-?,level=level+1,max_members=max_members+10 WHERE id=? AND level=?").bind(need,member.alliance_id,a.level).run();
      a=await env.DB.prepare("SELECT level,xp,max_members FROM alliances WHERE id=?").bind(member.alliance_id).first();
    }
  }else if(type==="alliance_help"){
    const member=await env.DB.prepare("SELECT alliance_id,help_count,help_reset_at FROM alliance_members WHERE kingdom_id=?").bind(k.id).first();
    const targetId=Number(body.targetKingdomId);
    const target=await env.DB.prepare("SELECT kingdom_name FROM alliance_members am JOIN kingdoms k ON k.id=am.kingdom_id WHERE am.alliance_id=? AND am.kingdom_id=?").bind(member?.alliance_id,targetId).first();
    if(!member||!target)return json({error:"Membro não encontrado nesta aliança."},404);
    const today=new Date().toISOString().slice(0,10),used=member.help_reset_at===today?member.help_count:0;
    const alliance=await env.DB.prepare("SELECT level FROM alliances WHERE id=?").bind(member.alliance_id).first();
    if(used>=5+alliance.level*2)return json({error:"Você atingiu o limite diário de ajudas."},409);
    const help=await env.DB.batch([
      env.DB.prepare("UPDATE alliance_members SET help_count=CASE WHEN help_reset_at=? THEN help_count+1 ELSE 1 END,help_reset_at=? WHERE alliance_id=? AND kingdom_id=? AND (CASE WHEN help_reset_at=? THEN help_count ELSE 0 END)<(SELECT 5+level*2 FROM alliances WHERE id=?) AND EXISTS(SELECT 1 FROM alliance_members WHERE alliance_id=? AND kingdom_id=?)").bind(today,today,member.alliance_id,k.id,today,member.alliance_id,member.alliance_id,targetId),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()=1").bind(targetId,"alliance_help",JSON.stringify({from:k.id,fromName:k.kingdom_name||"Aliado"}))
    ]);
    if(help[0]?.meta?.changes!==1)return json({error:"Limite diário atingido ou associação alterada."},409);
  }else if(type==="alliance_chat"){
    const member=await env.DB.prepare("SELECT alliance_id FROM alliance_members WHERE kingdom_id=?").bind(k.id).first();
    const message=filterAllianceChatMessage(typeof body.message==="string"?body.message:"");
    if(!member)return json({error:"Você não pertence a uma aliança."},409);
    if(!message||Array.from(message).length>300)return json({error:"Digite uma mensagem de 1 a 300 caracteres."},400);
    const chatLimit=await rateLimitDecision(env,"alliance-chat-write-player",playerId,12,60);
    if(chatLimit)return chatLimit;
    const sent=await env.DB.batch([
      env.DB.prepare("INSERT INTO alliance_chat(alliance_id,kingdom_id,message) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM alliance_members WHERE alliance_id=? AND kingdom_id=?)").bind(member.alliance_id,k.id,message,member.alliance_id,k.id),
      env.DB.prepare("DELETE FROM alliance_chat WHERE alliance_id=? AND id NOT IN (SELECT id FROM alliance_chat WHERE alliance_id=? ORDER BY id DESC LIMIT 50) AND NOT EXISTS(SELECT 1 FROM alliance_chat_reports r WHERE r.alliance_id=alliance_chat.alliance_id AND r.message_id=alliance_chat.id) AND changes()=1").bind(member.alliance_id,member.alliance_id)
    ]);
    if(sent[0]?.meta?.changes!==1)return json({error:"Sua associação mudou. Atualize a aliança antes de enviar."},409);
  }else if(type==="alliance_chat_report"){
    const member=await env.DB.prepare("SELECT alliance_id FROM alliance_members WHERE kingdom_id=?").bind(k.id).first();
    if(!member)return json({error:"Você não pertence a uma aliança."},409);
    const messageId=Number(body.messageId);
    if(!Number.isSafeInteger(messageId)||messageId<=0)return json({error:"Mensagem inválida."},400);
    const moderationLimit=await rateLimitDecision(env,"alliance-chat-report-player",playerId,12,60);
    if(moderationLimit)return moderationLimit;
    const reported=await env.DB.prepare(reportAllianceChatSql).bind(k.id,messageId,member.alliance_id).run();
    if(reported?.meta?.changes!==1)return json({error:"Mensagem não encontrada, já denunciada, é sua ou sua associação mudou."},409);
  }else if(type==="alliance_chat_delete"){
    const member=await env.DB.prepare("SELECT alliance_id,rank FROM alliance_members WHERE kingdom_id=?").bind(k.id).first();
    if(!member)return json({error:"Você não pertence a uma aliança."},409);
    const messageId=Number(body.messageId);
    if(!Number.isSafeInteger(messageId)||messageId<=0)return json({error:"Mensagem inválida."},400);
    const moderationLimit=await rateLimitDecision(env,"alliance-chat-delete-player",playerId,12,60);
    if(moderationLimit)return moderationLimit;
    const target=await env.DB.prepare("SELECT kingdom_id FROM alliance_chat WHERE id=? AND alliance_id=?").bind(messageId,member.alliance_id).first();
    if(!target)return json({error:"Mensagem não encontrada nesta aliança."},404);
    if(target.kingdom_id!==k.id&&!canModerateAllianceChat(member))return json({error:"Somente o autor ou a liderança pode excluir esta mensagem."},403);
    const removed=await env.DB.batch([
      env.DB.prepare(deleteAllianceChatSql).bind(messageId,member.alliance_id,k.id),
      env.DB.prepare("DELETE FROM alliance_chat_reports WHERE message_id=? AND alliance_id=? AND changes()=1").bind(messageId,member.alliance_id)
    ]);
    if(removed[0]?.meta?.changes!==1)return json({error:"Mensagem indisponível ou sua permissão mudou."},409);
  }else if(type==="alliance_war_declare"){
    const member=await env.DB.prepare("SELECT alliance_id,rank FROM alliance_members WHERE kingdom_id=?").bind(k.id).first();
    const targetTag=String(body.targetTag||"").trim().toUpperCase();
    if(!member||!["lider","co_lider","oficial"].includes(member.rank))return json({error:"Seu cargo não pode declarar guerra."},403);
    const enemy=await env.DB.prepare("SELECT id FROM alliances WHERE tag=?").bind(targetTag).first();
    if(!enemy||enemy.id===member.alliance_id)return json({error:"Aliança adversária inválida."},404);
    const active=await env.DB.prepare("SELECT id FROM alliance_wars WHERE status='active' AND ends_at>? AND ((alliance_a_id=? AND alliance_b_id=?) OR (alliance_a_id=? AND alliance_b_id=?))").bind(new Date().toISOString(),member.alliance_id,enemy.id,enemy.id,member.alliance_id).first();
    if(active)return json({error:"Já existe uma guerra ativa entre essas alianças."},409);
    const start=new Date(),end=new Date(start.getTime()+24*60*60*1000);
    await env.DB.prepare("INSERT INTO alliance_wars(alliance_a_id,alliance_b_id,starts_at,ends_at) VALUES(?,?,?,?)").bind(member.alliance_id,enemy.id,start.toISOString(),end.toISOString()).run();
  }else if(type==="alliance_claim_territory"){
    const member=await env.DB.prepare("SELECT alliance_id,rank FROM alliance_members WHERE kingdom_id=?").bind(k.id).first();
    const territoryId=Number(body.territoryId);
    if(!member||!["lider","co_lider","oficial"].includes(member.rank))return json({error:"Seu cargo não pode reivindicar território."},403);
    const t=await env.DB.prepare("SELECT id,territory_key,territory_kind,alliance_id,owner_kingdom_id FROM world_territories WHERE id=? AND map_region=?").bind(territoryId,Number(k.map_region)||1).first();
    if(!t)return json({error:"Território não encontrado."},404);
    if(t.territory_kind==="throne"||t.territory_key?.startsWith("royal_throne_"))return json({error:"O Trono Imperial não pode ser reivindicado fora da Guerra do Trono."},409);
    if(t.territory_kind==="castle")return json({error:"Castelos de jogadores não podem ser reivindicados pela aliança."},409);
    if(t.owner_kingdom_id!=null&&!await env.DB.prepare("SELECT 1 FROM alliance_members WHERE kingdom_id=? AND alliance_id=?").bind(t.owner_kingdom_id,member.alliance_id).first())return json({error:"Território pertence a um reino externo à aliança."},409);
    if(t.alliance_id&&t.alliance_id!==member.alliance_id)return json({error:"Território controlado por outra aliança."},409);
    if(t.alliance_id!=null)return json({error:"Este território já pertence a uma aliança."},409);
    const claim=await env.DB.batch([
      env.DB.prepare("UPDATE alliances SET shared_food=shared_food-1000,shared_wood=shared_wood-1000 WHERE id=? AND shared_food>=1000 AND shared_wood>=1000 AND EXISTS(SELECT 1 FROM alliance_members WHERE alliance_id=? AND kingdom_id=? AND rank IN ('lider','co_lider','oficial')) AND EXISTS(SELECT 1 FROM world_territories WHERE id=? AND map_region=? AND alliance_id IS NULL AND territory_kind NOT IN ('castle','throne') AND substr(territory_key,1,13)<>'royal_throne_' AND (owner_kingdom_id IS NULL OR EXISTS(SELECT 1 FROM alliance_members am WHERE am.kingdom_id=world_territories.owner_kingdom_id AND am.alliance_id=?)))").bind(member.alliance_id,member.alliance_id,k.id,territoryId,Number(k.map_region)||1,member.alliance_id),
      env.DB.prepare("UPDATE world_territories SET alliance_id=? WHERE id=? AND alliance_id IS NULL AND changes()=1").bind(member.alliance_id,territoryId),
      env.DB.prepare("UPDATE alliances SET territory_count=territory_count+1 WHERE id=? AND changes()=1").bind(member.alliance_id)
    ]);
    if(claim[0]?.meta?.changes!==1)return json({error:"Território ocupado, cargo alterado ou recursos insuficientes no depósito."},409);
  }else if(type==="alliance_leave"){
    const membership=await env.DB.prepare("SELECT alliance_id,role FROM alliance_members WHERE kingdom_id=?").bind(k.id).first();
    if(!membership)return json({error:"Seu reino não pertence a uma aliança."},409);
    if(membership.role==="leader"){
      const count=await env.DB.prepare("SELECT COUNT(*) AS total FROM alliance_members WHERE alliance_id=?").bind(membership.alliance_id).first();
      if(count.total>1)return json({error:"O líder deve transferir a liderança antes de sair."},409);
      // Dissolver não pode deixar chat, denúncias nem associação órfãos se o
      // cascade de FK não estiver ativo: limpezas só rodam se a aliança sumiu.
      const dissolve=await env.DB.batch([
        env.DB.prepare("DELETE FROM alliances WHERE id=? AND leader_kingdom_id=? AND (SELECT COUNT(*) FROM alliance_members WHERE alliance_id=?)=1 AND NOT EXISTS(SELECT 1 FROM rallies WHERE alliance_id=? AND status IN ('gathering','marching'))").bind(membership.alliance_id,k.id,membership.alliance_id,membership.alliance_id),
        env.DB.prepare("DELETE FROM alliance_chat_reports WHERE alliance_id=? AND NOT EXISTS(SELECT 1 FROM alliances WHERE id=?)").bind(membership.alliance_id,membership.alliance_id),
        env.DB.prepare("DELETE FROM alliance_chat WHERE alliance_id=? AND NOT EXISTS(SELECT 1 FROM alliances WHERE id=?)").bind(membership.alliance_id,membership.alliance_id),
        env.DB.prepare("DELETE FROM alliance_members WHERE alliance_id=? AND NOT EXISTS(SELECT 1 FROM alliances WHERE id=?)").bind(membership.alliance_id,membership.alliance_id)
      ]);
      if(dissolve[0].meta?.changes!==1)return json({error:"Aliança alterada ou rally ativo. Aguarde a resolução antes de sair."},409);
    }else await env.DB.prepare("DELETE FROM alliance_members WHERE kingdom_id=?").bind(k.id).run();
  }else if(type==="dragon_unlock"){
    const dragonKey=String(body.dragonKey||""),dragon=Object.hasOwn(DRAGON_BY_KEY,dragonKey)?DRAGON_BY_KEY[dragonKey]:null;
    if(!dragon)return json({error:"Dragão não encontrado."},404);
    if(dragon.master)return json({error:"Dragões dourados são exclusivos do pacote Master confirmado."},403);
    if(Number(k.castle_level||1)<Number(dragon.castle||1))return json({error:"Eleve o castelo para liberar este dragão."},409);
    const cost=dragon;
    const result=await env.DB.batch([
      env.DB.prepare("UPDATE kingdoms SET food=food-?,wood=wood-?,stone=stone-?,gold=gold-? WHERE id=? AND food>=? AND wood>=? AND stone>=? AND gold>=? AND NOT EXISTS(SELECT 1 FROM kingdom_dragons WHERE kingdom_id=? AND dragon_key=?)").bind(cost.food,cost.wood,cost.stone,cost.gold,k.id,cost.food,cost.wood,cost.stone,cost.gold,k.id,dragon.key),
      env.DB.prepare("INSERT OR IGNORE INTO kingdom_dragons(kingdom_id,dragon_key,source) SELECT ?,?,'game' WHERE changes()=1").bind(k.id,dragon.key)
    ]);
    if(!result[0]?.meta?.changes||!result[1]?.meta?.changes)return json({error:"Requisitos insuficientes ou dragão já liberado."},409);
  }else if(type==="dragon_equip"){
    const dragonKey=String(body.dragonKey||""),dragon=Object.hasOwn(DRAGON_BY_KEY,dragonKey)?DRAGON_BY_KEY[dragonKey]:null;
    if(!dragon)return json({error:"Dragão não encontrado."},404);
    // Read the target's saved progression in the same statement as the active switch.
    const result=await env.DB.prepare("UPDATE dragons SET dragon_key=?,dragon_name=?,(level,experience,bond)=(SELECT level,experience,bond FROM kingdom_dragons WHERE kingdom_id=? AND dragon_key=?) WHERE kingdom_id=? AND EXISTS(SELECT 1 FROM kingdom_dragons WHERE kingdom_id=? AND dragon_key=?)").bind(dragon.key,dragon.name,k.id,dragon.key,k.id,k.id,dragon.key).run();
    if(!result.meta?.changes)return json({error:"Desbloqueie o dragão antes de equipar."},409);
  }else if(type==="mail_read"){
    const id=Number(body.mailId);
    if(!Number.isSafeInteger(id)||id<1)return json({error:"Mensagem inválida."},400);
    const marked=await env.DB.prepare("UPDATE kingdom_mailbox SET read_at=COALESCE(read_at,CURRENT_TIMESTAMP) WHERE id=? AND kingdom_id=?").bind(id,k.id).run();
    if(!marked.meta?.changes)return json({error:"Mensagem não encontrada."},404);
  }else if(type==="mail_claim"){
    const id=Number(body.mailId);
    if(!Number.isSafeInteger(id)||id<1)return json({error:"Mensagem inválida."},400);
    const mail=await env.DB.prepare("SELECT reward_key FROM kingdom_mailbox WHERE id=? AND kingdom_id=?").bind(id,k.id).first();
    if(mail?.reward_key==="gift_package"){
      // Presente por correio: coleta exactly-once do catálogo do servidor.
      const gift=await claimGiftMail(env,k.id,p.id,id);
      if(!gift.ok)return json({error:gift.error},gift.status);
    }else{
      const receipt=await env.DB.batch([
        env.DB.prepare("UPDATE kingdom_mailbox SET claimed_at=CURRENT_TIMESTAMP,read_at=COALESCE(read_at,CURRENT_TIMESTAMP) WHERE id=? AND kingdom_id=? AND reward_key='welcome_v1' AND claimed_at IS NULL").bind(id,k.id),
        env.DB.prepare("UPDATE kingdoms SET food=food+1000,wood=wood+500 WHERE id=? AND changes()=1").bind(k.id)
      ]);
      if(!receipt[0]?.meta?.changes||!receipt[1]?.meta?.changes)return json({error:"Recompensa já resgatada ou indisponível."},409);
    }
  }else if(type==="gift_code_redeem"){
    // Código de ativação: uma vez por reino, recompensa chega por correio.
    // Atrás de GIFT_CODES_ENABLED (desligada até a publicação).
    const redeemed=await redeemGiftCode(env,k.id,body.code);
    if(!redeemed.ok)return json({error:redeemed.error},redeemed.status);
  }else if(type==="dragon_upgrade"){
    const dragon=await env.DB.prepare("SELECT dragon_key,level FROM dragons WHERE kingdom_id=?").bind(k.id).first();
    if(!dragon)return json({error:"Dragão não encontrado."},404);
    const level=Number(dragon.level),dragonKey=String(dragon.dragon_key);
    if(!Number.isSafeInteger(level)||level<1||level>=100)return json({error:"Dragão já atingiu o nível máximo ou possui nível inválido."},409);
    // Beta UI confirms both displayed values. Preserve legacy public API until release.
    if(env.ENVIRONMENT==="beta"||body.expectedLevel!==undefined||body.dragonKey!==undefined){
      if(!Number.isSafeInteger(body.expectedLevel)||body.expectedLevel<1||typeof body.dragonKey!=="string"||!Object.hasOwn(DRAGON_BY_KEY,body.dragonKey))
        return json({error:"Informe o dragão e seu nível atual."},400);
      if(body.expectedLevel!==level||body.dragonKey!==dragonKey)
        return json({error:"Dragão ou nível desatualizado. Sincronize a coleção."},409);
    }
    const cost=dragonUpgradeCost(level);
    // Same D1 transaction: compare identity and level, debit, evolve and record.
    const result=await env.DB.batch([
      env.DB.prepare("UPDATE kingdoms SET food=food-?,wood=wood-?,stone=stone-?,iron=iron-? WHERE id=? AND food>=? AND wood>=? AND stone>=? AND iron>=? AND EXISTS(SELECT 1 FROM dragons d JOIN kingdom_dragons kd ON kd.kingdom_id=d.kingdom_id AND kd.dragon_key=d.dragon_key AND kd.level=d.level AND kd.experience=d.experience AND kd.bond=d.bond WHERE d.kingdom_id=? AND d.level=? AND d.dragon_key=?)").bind(cost.food,cost.wood,cost.stone,cost.iron,k.id,cost.food,cost.wood,cost.stone,cost.iron,k.id,level,dragonKey),
      env.DB.prepare("UPDATE dragons SET level=level+1,experience=experience+100,bond=MIN(100,bond+2) WHERE kingdom_id=? AND level=? AND dragon_key=? AND changes()=1").bind(k.id,level,dragonKey),
      env.DB.prepare("UPDATE kingdom_dragons SET (level,experience,bond)=(SELECT level,experience,bond FROM dragons WHERE kingdom_id=? AND dragon_key=?) WHERE kingdom_id=? AND dragon_key=? AND changes()=1").bind(k.id,dragonKey,k.id,dragonKey),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()=1").bind(k.id,"dragon_evolved",JSON.stringify({dragonKey,level:level+1,cost}))
    ]);
    if(result.some(entry=>entry?.meta?.changes!==1))return json({error:"Recursos insuficientes ou dragão alterado."},409);
  }else if(type==="hero_summon"){
    // Idempotência de invocação (P0): o cliente envia um requestId único por
    // tentativa (UUID). Um retry com o mesmo requestId devolve o resultado
    // original sem novo débito nem novo sorteio; o débito é guardado por
    // NOT EXISTS sobre hero_summon_requests, então duas tentativas simultâneas
    // com o mesmo requestId também só debitam uma vez. Mesmo padrão de
    // world_event_attacks (request_id) e purchase_requests (request_key).
    const requestId=String(body.requestId||"").trim();
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId))
      return json({error:"Identificador de invocação inválido. Atualize a página e tente novamente."},400);
    const {quantity,cost}=HERO_SUMMON_OPTIONS[Number(body.quantity)===10?1:0];
    const replaySummon=async()=>{
      const prior=await env.DB.prepare("SELECT quantity,cost,result_json FROM hero_summon_requests WHERE kingdom_id=? AND request_id=?").bind(k.id,requestId).first();
      if(!prior)return null;
      if(Number(prior.quantity)!==quantity||Number(prior.cost)!==cost)
        return json({error:"Este identificador pertence a uma invocação anterior com outra quantidade. Envie um novo identificador para invocar novamente.",code:"SUMMON_REQUEST_MISMATCH"},409);
      return json({success:true,duplicate:true,state:await gameState(env,playerId),battle:JSON.parse(prior.result_json)});
    };
    const replayed=await replaySummon();
    if(replayed)return replayed;
    const ownedRows=await env.DB.prepare("SELECT hero_key FROM hero_inventory WHERE kingdom_id=?").bind(k.id).all();
    const owned=new Set((ownedRows.results||[]).map(row=>row.hero_key));
    // Pity único por reino (sem banners no código). O contador é lido antes do
    // débito e só é persistido dentro do mesmo batch guardado pelo débito, então
    // uma convocação sem diamantes não avança nem zera o contador.
    const pityRow=await env.DB.prepare("SELECT since_gold FROM hero_summon_pity WHERE kingdom_id=?").bind(k.id).first();
    let sinceGold=Math.max(0,Math.min(HERO_PITY_HARD_AT-1,Number(pityRow?.since_gold)||0));
    const results=[],statements=[],actionId=crypto.randomUUID(),guard="EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?)";
    statements.push(env.DB.prepare("UPDATE players SET gems=gems-? WHERE id=? AND gems>=? AND NOT EXISTS(SELECT 1 FROM hero_summon_requests WHERE kingdom_id=? AND request_id=?)").bind(cost,p.id,cost,k.id,requestId));
    statements.push(env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id,"__internal_action_guard",actionId));
    let hasGold=false,hasPurpleOrBetter=false,afterLastGold=0;
    for(let i=0;i<quantity;i++){
      // O sorteio usa só o pool real: templates com status "design" não são invocáveis.
      let rarity=rollHeroRarity(heroPityGoldChance(sinceGold));
      // 10x garante ao menos 1 roxo ou superior: só a última invocação é promovida,
      // e só quando nenhuma anterior foi roxa ou dourada. A promoção nunca vira
      // dourado e nunca toca no contador de pity.
      if(quantity===10&&i===quantity-1&&!hasPurpleOrBetter&&rarity!=="gold")rarity="purple";
      const pool=Object.entries(HERO_TEMPLATES).filter(([,hero])=>hero.rarity===rarity&&hero.status!=="design");
      if(!pool.length)throw new Error("Nenhum herói disponível para a raridade sorteada.");
      const pick=Math.floor(crypto.getRandomValues(new Uint32Array(1))[0]/4294967296*pool.length),heroKey=pool[pick][0];
      const duplicate=owned.has(heroKey),fragmentGain=HERO_RARITY[rarity].fragments;
      if(rarity==="gold"){hasGold=true;afterLastGold=0;sinceGold=0;}
      else{sinceGold++;afterLastGold++;}
      if(rarity==="purple"||rarity==="gold")hasPurpleOrBetter=true;
      if(duplicate){
        statements.push(env.DB.prepare("UPDATE hero_inventory SET fragments=fragments+? WHERE kingdom_id=? AND hero_key=? AND "+guard).bind(fragmentGain,k.id,heroKey,k.id,actionId));
      }else{
        statements.push(env.DB.prepare("INSERT INTO hero_inventory(kingdom_id,hero_key,rarity,level,experience,stars,skill_level,fragments) SELECT ?,?,?,1,0,1,1,0 WHERE "+guard+" ON CONFLICT(kingdom_id,hero_key) DO UPDATE SET fragments=hero_inventory.fragments+?").bind(k.id,heroKey,rarity,k.id,actionId,fragmentGain));
        owned.add(heroKey);
      }
      const tableRarity=rarity==="white"?"common":rarity==="blue"?"rare":"legendary"; // gold maps to legacy heroes.rarity CHECK, while inventory stores gold
      statements.push(env.DB.prepare("INSERT INTO heroes(kingdom_id,hero_key,hero_name,level,experience,rarity) SELECT ?,?,?,1,0,? WHERE "+guard+" ON CONFLICT(kingdom_id,hero_key) DO UPDATE SET rarity=excluded.rarity,hero_name=CASE WHEN heroes.hero_name IS NULL OR heroes.hero_name='' THEN excluded.hero_name ELSE heroes.hero_name END").bind(k.id,heroKey,HERO_TEMPLATES[heroKey].name,tableRarity,k.id,actionId));
      statements.push(env.DB.prepare("INSERT INTO hero_summon_history(kingdom_id,hero_key,rarity,result_type) SELECT ?,?,?,? WHERE "+guard).bind(k.id,heroKey,rarity,duplicate?"duplicate":"new",k.id,actionId));
      results.push({hero_key:heroKey,name:HERO_TEMPLATES[heroKey].name,rarity,result_type:duplicate?"duplicate":"new",fragments:duplicate?fragmentGain:0,portrait_webp:resolveHeroPortrait(HERO_TEMPLATES[heroKey]).webp});
    }
    // Persiste o contador no mesmo batch guardado pelo débito: se o débito falhar,
    // o guard não existe e este upsert não executa. O CASE soma a quantidade ao
    // valor gravado (sem dourado) ou zera para as invocações após o último dourado,
    // então duas invocações simultâneas não se sobrescrevem com valor absoluto.
    const finalSinceGold=hasGold?afterLastGold:Math.min(HERO_PITY_HARD_AT-1,(Number(pityRow?.since_gold)||0)+quantity);
    statements.push(env.DB.prepare("INSERT INTO hero_summon_pity(kingdom_id,since_gold,updated_at) SELECT ?,?,unixepoch() WHERE "+guard+" ON CONFLICT(kingdom_id) DO UPDATE SET since_gold=CASE WHEN ? THEN ? ELSE hero_summon_pity.since_gold+? END,updated_at=unixepoch()").bind(k.id,finalSinceGold,k.id,actionId,hasGold?1:0,afterLastGold,quantity));
    // O registro da tentativa vai no mesmo batch, guardado pelo débito: só
    // existe se o débito executou, e o resultado gravado é o replay de retries.
    const summonResult={summons:results,cost,pity:heroSummonPityState({since_gold:finalSinceGold})};
    statements.push(env.DB.prepare("INSERT INTO hero_summon_requests(kingdom_id,request_id,quantity,cost,result_json) SELECT ?,?,?,?,? WHERE "+guard).bind(k.id,requestId,quantity,cost,JSON.stringify(summonResult),k.id,actionId));
    statements.push(env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE "+guard).bind(k.id,"hero_summoned",JSON.stringify({quantity,cost,summons:results}),k.id,actionId));
    statements.push(env.DB.prepare("DELETE FROM hero_summon_history WHERE kingdom_id=? AND id NOT IN (SELECT id FROM hero_summon_history WHERE kingdom_id=? ORDER BY id DESC LIMIT 100) AND "+guard).bind(k.id,k.id,k.id,actionId));
    statements.push(env.DB.prepare("DELETE FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?").bind(k.id,actionId));
    const batch=await env.DB.batch(statements);
    if(!batch[0]?.meta?.changes){
      // O débito não executou: ou o requestId já foi registrado por uma
      // tentativa simultânea (replay), ou não há diamantes suficientes.
      const raced=await replaySummon();
      if(raced)return raced;
      return json({error:"Diamantes insuficientes para invocar."},409);
    }
    battleOutcome=summonResult;
  }else if(type==="hero_use_exp_book"){
    const heroKey=String(body.heroKey||"");
    const hero=await env.DB.prepare("SELECT level,experience,rarity FROM hero_inventory WHERE kingdom_id=? AND hero_key=?").bind(k.id,heroKey).first();
    if(!hero)return json({error:"Herói não encontrado na coleção."},404);
    const cap=heroView({hero_key:heroKey,rarity:hero.rarity}).max_level;
    if(hero.level>=cap)return json({error:"Este herói já atingiu o nível máximo."},409);
    const {level,experience}=heroExperience(hero.level,hero.experience,HERO_EXP_PER_BOOK,cap);
    const snapshot=[k.id,heroKey,hero.level,hero.experience];
    const existing="kingdom_id=? AND hero_key=? AND level=? AND experience=?";
    const batch=await env.DB.batch([
      env.DB.prepare("UPDATE shop_inventory SET quantity=quantity-1 WHERE kingdom_id=? AND item_id='hero_exp' AND quantity>0 AND EXISTS(SELECT 1 FROM hero_inventory WHERE "+existing+") AND EXISTS(SELECT 1 FROM heroes WHERE "+existing+")").bind(k.id,...snapshot,...snapshot),
      env.DB.prepare("UPDATE hero_inventory SET level=?,experience=? WHERE "+existing+" AND changes()=1").bind(level,experience,...snapshot),
      env.DB.prepare("UPDATE heroes SET level=?,experience=? WHERE "+existing+" AND changes()=1").bind(level,experience,...snapshot),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,'hero_exp_book_used',? WHERE changes()=1").bind(k.id,JSON.stringify({hero:heroKey,level,experience,gained:HERO_EXP_PER_BOOK}))
    ]);
    if(batch[3]?.meta?.changes!==1)return json({error:"Livro indisponível ou progresso do herói alterado. Atualize o mercado."},409);
  }else if(type==="hero_evolve"){
    const heroKey=String(body.hero||""),hero=await env.DB.prepare("SELECT rarity,stars,fragments FROM hero_inventory WHERE kingdom_id=? AND hero_key=?").bind(k.id,heroKey).first();
    if(!hero||!Object.hasOwn(HERO_TEMPLATES,heroKey))return json({error:"Herói não encontrado na coleção."},404);
    // Use the same canonical rarity as the collection view; never trust the client.
    const rarity=HERO_RARITY[HERO_TEMPLATES[heroKey].rarity],stars=Number(hero.stars),next=stars+1,needed=HERO_STAR_COST[next];
    if(!rarity||!Number.isSafeInteger(stars)||stars<1||stars>=rarity.maxStars||!needed)return json({error:"Herói já atingiu o máximo de estrelas ou possui estado inválido."},409);
    if(env.ENVIRONMENT==="beta"||body.expectedStars!==undefined){
      if(!Number.isSafeInteger(body.expectedStars)||body.expectedStars<1)return json({error:"Informe as estrelas atuais do herói."},400);
      if(body.expectedStars!==stars)return json({error:"Estrelas desatualizadas. Sincronize a coleção."},409);
    }
    if(Number(hero.fragments)<needed)return json({error:"Fragmentos insuficientes. Necessário: "+needed+"."},409);
    const result=await env.DB.batch([
      env.DB.prepare("UPDATE hero_inventory SET stars=stars+1,fragments=fragments-? WHERE kingdom_id=? AND hero_key=? AND stars=? AND stars<? AND fragments>=?").bind(needed,k.id,heroKey,stars,rarity.maxStars,needed),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()=1").bind(k.id,"hero_star_evolved",JSON.stringify({hero:heroKey,from:stars,to:next,fragments:needed}))
    ]);
    if(result[0]?.meta?.changes!==1||result[1]?.meta?.changes!==1)return json({error:"Fragmentos ou estrelas alterados. Sincronize a coleção."},409);
  }else if(type==="hero_train"){
    const key=String(body.hero||"kael_sunwarden");
    const [hero,inventoryHero]=await Promise.all([
      env.DB.prepare("SELECT id,level,experience FROM heroes WHERE kingdom_id=? AND hero_key=?").bind(k.id,key).first(),
      env.DB.prepare("SELECT level,experience,rarity FROM hero_inventory WHERE kingdom_id=? AND hero_key=?").bind(k.id,key).first()
    ]);
    if(!hero||!inventoryHero)return json({error:"Herói não encontrado na coleção."},404);
    const maxLevel=HERO_RARITY[inventoryHero.rarity]?.maxLevel||100,level=Math.max(Number(hero.level)||1,Number(inventoryHero.level)||1);
    if(level>=maxLevel)return json({error:"Herói já atingiu o nível máximo da raridade."},409);
    const cost={food:200*level,wood:100*level,gold:75*level},actionId=crypto.randomUUID(),guard="EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?)";
    const result=await env.DB.batch([
      env.DB.prepare("UPDATE kingdoms SET food=food-?,wood=wood-?,gold=gold-? WHERE id=? AND food>=? AND wood>=? AND gold>=? AND EXISTS(SELECT 1 FROM heroes WHERE id=? AND level=?) AND EXISTS(SELECT 1 FROM hero_inventory WHERE kingdom_id=? AND hero_key=? AND level=?)").bind(cost.food,cost.wood,cost.gold,k.id,cost.food,cost.wood,cost.gold,hero.id,level,k.id,key,level),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id,"__internal_action_guard",actionId),
      env.DB.prepare("UPDATE hero_inventory SET level=level+1,experience=experience+100 WHERE kingdom_id=? AND hero_key=? AND level=? AND "+guard).bind(k.id,key,level,k.id,actionId),
      env.DB.prepare("UPDATE heroes SET level=level+1,experience=experience+100 WHERE id=? AND level=? AND "+guard+" AND changes()>0").bind(hero.id,level,k.id,actionId),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE "+guard+" AND changes()>0").bind(k.id,"hero_trained",JSON.stringify({hero:key,level:level+1,cost}),k.id,actionId),
      env.DB.prepare("DELETE FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?").bind(k.id,actionId)
    ]);
    if(!result[0]?.meta?.changes)return json({error:"Recursos insuficientes ou herói alterado por outra ação."},409);
    if(!result[2]?.meta?.changes||!result[3]?.meta?.changes)return json({error:"Não foi possível sincronizar o treinamento do herói."},409);
  }else if(type==="castle_panel"){
    // Leitura do painel do castelo: ficha, muralha com número, desbloqueios.
    // O estado já carrega castlePanel; esta ação existe para o cliente
    // pedir o painel com o guard idempotente padrão das ações do jogo.
    const panelBuildings=(await env.DB.prepare("SELECT building_type,level FROM kingdom_buildings WHERE kingdom_id=?").bind(k.id).all()).results||[];
    const panelResearch=(await env.DB.prepare("SELECT research_key,level FROM research WHERE kingdom_id=?").bind(k.id).all()).results||[];
    return json({ok:true,castlePanel:castlePanel({kingdom:k,buildings:panelBuildings,research:panelResearch})});
  }else if(type==="castle_vip_upgrade"||type==="prestige"){
    const current=Number(k.prestige||0),castle=await env.DB.prepare("SELECT level FROM kingdom_buildings WHERE kingdom_id=? AND building_type='castle'").bind(k.id).first();
    if(!castle||Number(castle.level)!==CASTLE_MAX_LEVEL||Number(k.castle_level)!==CASTLE_MAX_LEVEL)return json({error:"Alcance o castelo nível 30 para iniciar ou continuar o Prestígio do castelo."},409);
    if(current>=CASTLE_VIP_MAX_LEVEL)return json({error:"P7 já alcançado: evolução máxima do castelo."},409);
    // O cliente envia o nível que viu. Repetição, clique duplo ou estado antigo não compra outro VIP.
    const expected=Number(body.expectedVipLevel);
    if(!Number.isSafeInteger(expected)||expected!==current)return json({error:"Estágio de Prestígio desatualizado. Atualize o castelo antes de confirmar."},409);
    const state=getCastleVipState(k),cost=state.next.gemCost,target=current+1;
    const result=await env.DB.batch([
      env.DB.prepare("UPDATE kingdoms SET prestige=prestige+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND prestige=? AND castle_level=30 AND EXISTS(SELECT 1 FROM kingdom_buildings WHERE kingdom_id=? AND building_type='castle' AND level=30) AND EXISTS(SELECT 1 FROM players WHERE id=? AND gems>=?)")
        .bind(k.id,current,k.id,p.id,cost),
      env.DB.prepare("UPDATE players SET gems=gems-? WHERE id=? AND gems>=? AND changes()=1").bind(cost,p.id,cost),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()=1")
        .bind(k.id,"castle_vip_upgraded",JSON.stringify({vipLevel:target,gemsSpent:cost,bonuses:getCastleVipBonuses(target),castleLevel:CASTLE_MAX_LEVEL}))
    ]);
    if(!result[0]?.meta?.changes||!result[1]?.meta?.changes||!result[2]?.meta?.changes)return json({error:"Evolução de Prestígio não concluída: diamantes insuficientes ou estado alterado."},409);
  }else if(type==="assign_hero_to_building"||type==="assign_hero_to_defense"||type==="unassign_hero_4x"){
    if(!advanced4xEnabled(env))return json({error:"Sistemas 4X ainda não habilitados no servidor."},503);
    const heroKey=typeof body.heroKey==="string"?body.heroKey:"";
    if(type==="assign_hero_to_building"&&body.building!=="mill")
      return json({error:"A alocação de produção atualmente aceita somente moinho."},400);
    if(type==="assign_hero_to_defense"&&body.defense!=="tower")
      return json({error:"A alocação militar atualmente aceita somente torres."},400);
    const slot=type==="assign_hero_to_building"?"industry:mill":"defense:tower";
    const result=type==="unassign_hero_4x"
      ?await unassign4xHero(env,k.id,heroKey)
      :await assign4xHero(env,k.id,heroKey,slot,HERO_TEMPLATES[heroKey]?.type);
    if(!result.ok)return json({error:result.error},result.status);
    // O jogo recalcula o valor efetivo, nunca aceita porcentagens do cliente.
    await recalculateKingdomStats(env,k.id);
    await recalculateKingdomPower(env,k.id);
    await logKingdomAction(env,k.id,p.id,type,result);
  }else if(type==="city_defense_place"||type==="city_defense_move"||type==="industry_upgrade"){
    if(!advanced4xEnabled(env))return json({error:"Sistemas 4X ainda não habilitados no servidor."},503);
    const result=type==="city_defense_place"?await placeCityDefense(env,k.id,body)
      :type==="city_defense_move"?await movePlacedDefense(env,k.id,body)
      :await upgradeIndustry(env,k.id,String(body.industry||""));
    if(!result.ok)return json({error:result.error},result.status);
    if(type==="city_defense_place"||type==="city_defense_move"){
      // Uma defesa recém-criada deve afetar o poder imediatamente, não só no próximo upgrade.
      await recalculateKingdomStats(env,k.id);
      await recalculateKingdomPower(env,k.id);
    }
    await logKingdomAction(env,k.id,p.id,type,result);
  }else if(type==="city_special_position"){
    if(!specialCityEnabled(env))return json({error:"Estruturas especiais indisponíveis."},503);
    const result=await positionSpecialCityBuilding(env,k.id,body);
    if(!result.ok)return json({error:result.error},result.status);
    await logKingdomAction(env,k.id,p.id,type,result);
  }else if(type==="city_layout_move"){
    const move=await moveCityBuilding(env,k.id,body);
    if(!move.ok)return json({error:move.error},move.status);
    await logKingdomAction(env,k.id,p.id,"city_layout_moved",{building:move.building,gridX:move.gridX,gridZ:move.gridZ});
  }else if(type==="upgrade"){
    const key=String(body.building||"");
    if(!Object.hasOwn(BUILDINGS,key))return json({error:"Edifício inválido."},400);
    const b=await env.DB.prepare("SELECT level FROM kingdom_buildings WHERE kingdom_id=? AND building_type=?").bind(k.id,key).first();
    if(!b)return json({error:"Edifício não encontrado."},404);
    if(b.level>=30)return json({error:"Edifício já está no nível máximo."},409);
    if(key!=="castle"){
      const castle=await env.DB.prepare("SELECT level FROM kingdom_buildings WHERE kingdom_id=? AND building_type='castle'").bind(k.id).first();
      if(!castle||b.level>=castle.level)return json({error:"O nível do edifício não pode superar o castelo."},409);
    }
    const sameBuildingQueue=await env.DB.prepare("SELECT id FROM kingdom_queues WHERE kingdom_id=? AND queue_type='construction' AND target_key=? AND status='running'").bind(k.id,key).first();
    if(sameBuildingQueue)return json({error:"Este edifício já está em uma fila de melhoria."},409);
    const runningBuilds=await env.DB.prepare("SELECT queue_slot FROM kingdom_queues WHERE kingdom_id=? AND queue_type='construction' AND status='running'").bind(k.id).all();
    const occupiedBuildSlots=new Set((runningBuilds.results||[]).map(row=>Number(row.queue_slot)||1));
    const queueSlot=!occupiedBuildSlots.has(1)?1:!occupiedBuildSlots.has(2)?2:0;
    if(!queueSlot)return json({error:"As duas filas de construção estão ocupadas."},409);
    const upgradeOption=buildingUpgradeOption(key,b.level);
    const materialNeeds=upgradeOption.materials;
    for(const [item,quantity] of Object.entries(materialNeeds)){const owned=await env.DB.prepare("SELECT quantity FROM inventory_items WHERE kingdom_id=? AND item_key=?").bind(k.id,item).first();if(!owned||owned.quantity<quantity)return json({error:"Materiais insuficientes: "+CASTLE_MATERIALS[item].name+" ("+quantity+" necessários)."},409);}
    const cost=upgradeOption.cost;
    const castle=await env.DB.prepare("SELECT level FROM kingdom_buildings WHERE kingdom_id=? AND building_type='castle'").bind(k.id).first();
    if(!castle)return json({error:"Castelo não encontrado."},409);
    const constructionResearch=await env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key='construction'").bind(k.id).first();
    const valhallaMultipliers=await getValhallaMultipliers(env);
    const durationSeconds=await scaleKingdomQueueDurationSeconds(env,k.id,calculateQueueDurationSeconds("construction",{level:b.level,facilityLevel:Number(castle.level||1),researchLevel:Number(constructionResearch?.level||0)}),"construction",valhallaMultipliers);
    const startedAt=new Date().toISOString(),completesAt=new Date(Date.now()+durationSeconds*1000).toISOString();
    const actionId=crypto.randomUUID(),guard="EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?)";
    const materialChecks=Object.entries(materialNeeds).map(()=> " AND EXISTS(SELECT 1 FROM inventory_items WHERE kingdom_id=? AND item_key=? AND quantity>=?)").join("");
    const materialBindings=Object.entries(materialNeeds).flatMap(([item,quantity])=>[k.id,item,quantity]);
    const debit=env.DB.prepare("UPDATE kingdoms SET wood=wood-?,stone=stone-?,food=food-?,iron=iron-?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND wood>=? AND stone>=? AND food>=? AND iron>=? AND EXISTS(SELECT 1 FROM kingdom_buildings WHERE kingdom_id=? AND building_type=? AND level=?) AND (?='castle' OR EXISTS(SELECT 1 FROM kingdom_buildings WHERE kingdom_id=? AND building_type='castle' AND level>?))"+materialChecks+" AND NOT EXISTS(SELECT 1 FROM kingdom_queues WHERE kingdom_id=? AND queue_type='construction' AND target_key=? AND status='running') AND NOT EXISTS(SELECT 1 FROM kingdom_queues WHERE kingdom_id=? AND queue_type='construction' AND queue_slot=? AND status='running')")
      .bind(cost.wood,cost.stone,cost.food,cost.iron,k.id,cost.wood,cost.stone,cost.food,cost.iron,k.id,key,b.level,key,k.id,b.level,...materialBindings,k.id,key,k.id,queueSlot);
    const statements=[debit,
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id,"__internal_action_guard",actionId)
    ];
    for(const [item,quantity] of Object.entries(materialNeeds)){
      statements.push(env.DB.prepare("UPDATE inventory_items SET quantity=quantity-? WHERE kingdom_id=? AND item_key=? AND "+guard).bind(quantity,k.id,item,k.id,actionId));
    }
    statements.push(env.DB.prepare("INSERT INTO kingdom_queues(kingdom_id,queue_type,queue_slot,target_key,quantity,from_level,to_level,reward_item,status,started_at,completes_at) SELECT ?,?,?,?,?,?,?,?,'running',?,? WHERE "+guard)
      .bind(k.id,"construction",queueSlot,key,1,b.level,b.level+1,"imperial_seal",startedAt,completesAt,k.id,actionId));
    statements.push(env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE "+guard)
      .bind(k.id,"construction_started",JSON.stringify({building:key,queueSlot,level:b.level+1,cost,durationSeconds,completesAt}),k.id,actionId));
    statements.push(env.DB.prepare("INSERT INTO action_logs(kingdom_id,player_id,action_type,details_json) SELECT ?,?,?,? WHERE "+guard)
      .bind(k.id,p.id,"construction_started",JSON.stringify({building:key,queueSlot,level:b.level+1,cost,durationSeconds}),k.id,actionId));
    statements.push(env.DB.prepare("DELETE FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?").bind(k.id,actionId));
    const result=await env.DB.batch(statements);
    if(!result[1]?.meta?.changes)return json({error:"Recursos ou materiais insuficientes, ou fila de construção ocupada. Atualize e tente novamente."},409);
  }else if(type==="hospital_heal"){
    if(!hospitalEnabled(env))return json({error:"Hospital indisponível."},503);
    const unit=body.unit,tier=body.tier,quantity=body.quantity,expected=body.expectedWounded;
    const spec=typeof unit==="string"&&Object.hasOwn(UNITS,unit)?UNITS[unit]:null;
    const food=spec?hospitalHealCost(quantity,spec.food):null;
    if(food===null||!Number.isSafeInteger(tier)||tier<1||tier>19||!Number.isSafeInteger(expected)||expected<quantity)return json({error:"Tratamento inválido."},400);
    // Wounded troops already reserve army capacity; healing only moves them into active service.
    const result=await env.DB.batch([
      env.DB.prepare("UPDATE kingdoms SET food=food-? WHERE id=? AND food>=? AND EXISTS(SELECT 1 FROM kingdom_buildings WHERE kingdom_id=? AND building_type='hospital' AND level>=1) AND EXISTS(SELECT 1 FROM army_units WHERE kingdom_id=? AND unit_type=? AND tier=? AND wounded=? AND wounded>=?)").bind(food,k.id,food,k.id,k.id,unit,tier,expected,quantity),
      env.DB.prepare("UPDATE army_units SET wounded=wounded-?,quantity=quantity+? WHERE kingdom_id=? AND unit_type=? AND tier=? AND wounded=? AND wounded>=? AND changes()=1").bind(quantity,quantity,k.id,unit,tier,expected,quantity),
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()=1").bind(k.id,"hospital_healed",JSON.stringify({unit,tier,quantity,food}))
    ]);
    if(result.some(row=>row?.meta?.changes!==1))return json({error:"Feridos, hospital ou recursos alterados. Sincronize o reino."},409);
  }else if(type==="train"){
    // A ordem deve ser idêntica à solicitada em qualquer ambiente.
    if(typeof body.unit!=="string"||!Object.hasOwn(UNITS,body.unit)||
      !Number.isSafeInteger(body.quantity)||body.quantity<1||body.quantity>100)
      return json({error:"Informe uma tropa válida e uma quantidade inteira de 1 a 100."},400);
    // Legacy orders omit tier; never silently downgrade a requested advanced tier.
    if(Object.hasOwn(body,"tier")&&body.tier!==1)
      return json({error:"Nível de tropa ainda não disponível para treinamento.",code:"TRAINING_TIER_UNAVAILABLE"},400);
    const unit=body.unit,quantity=body.quantity;
    const spec=UNITS[unit];
    const requiredBuilding=TRAINING_FACILITIES[unit];
    const trainingHall=await env.DB.prepare("SELECT level FROM kingdom_buildings WHERE kingdom_id=? AND building_type=?").bind(k.id,requiredBuilding).first();
    if(!trainingHall||trainingHall.level<1)return json({error:"Construa o edifício de treinamento exigido."},409);
    const barracks=await env.DB.prepare("SELECT level FROM kingdom_buildings WHERE kingdom_id=? AND building_type='barracks'").bind(k.id).first();
    if(!barracks)return json({error:"Construa o quartel antes de treinar tropas."},409);
    const troopCapacity=Math.max(1,Number(barracks.level)||1)*TROOP_CAPACITY_PER_BARRACKS_LEVEL;
    const [ownedArmy,fieldArmy,pendingArmy]=await Promise.all([
      env.DB.prepare("SELECT COALESCE(SUM("+(hospitalEnabled(env)?"quantity+wounded":"quantity")+"),0) AS total FROM army_units WHERE kingdom_id=?").bind(k.id).first(),
      env.DB.prepare("SELECT COALESCE(SUM(CAST(j.value AS INTEGER)),0) AS total FROM marches m,json_each(m.units_json) j WHERE m.kingdom_id=? AND m.status='marching'").bind(k.id).first(),
      env.DB.prepare("SELECT COALESCE(SUM(quantity),0) AS total FROM kingdom_queues WHERE kingdom_id=? AND queue_type='training' AND status='running'").bind(k.id).first()
    ]);
    const usedCapacity=Number(ownedArmy?.total||0)+Number(fieldArmy?.total||0)+Number(pendingArmy?.total||0)+await detachedTroops(env,k.id);
    if(usedCapacity+quantity>troopCapacity)return json({error:"Capacidade do exército excedida. Quartel nível "+barracks.level+" permite "+troopCapacity+" tropas; já ocupadas: "+usedCapacity+".",capacity:troopCapacity,used:usedCapacity,available:Math.max(0,troopCapacity-usedCapacity)},409);
    const activeTraining=await env.DB.prepare("SELECT queue_slot FROM kingdom_queues WHERE kingdom_id=? AND queue_type='training' AND status='running'").bind(k.id).all();
    const occupiedTrainingSlots=new Set((activeTraining.results||[]).map(row=>Number(row.queue_slot)||1));
    const queueSlot=!occupiedTrainingSlots.has(1)?1:!occupiedTrainingSlots.has(2)?2:0;
    if(!queueSlot)return json({error:"As duas filas de treinamento estão ocupadas. Aguarde uma delas terminar."},409);
    const cost={food:spec.food*quantity,wood:spec.wood*quantity,iron:spec.iron*quantity};
    const valhallaMultipliers=await getValhallaMultipliers(env);
    const durationSeconds=await scaleKingdomQueueDurationSeconds(env,k.id,calculateQueueDurationSeconds("training",{targetKey:unit,quantity,facilityLevel:Number(trainingHall.level||1)}),"training",valhallaMultipliers);
    const startedAt=new Date().toISOString(),completesAt=new Date(Date.now()+durationSeconds*1000).toISOString();
    const actionId=crypto.randomUUID(),guard="EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?)";
    const debit=env.DB.prepare("UPDATE kingdoms SET food=food-?,wood=wood-?,iron=iron-?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND food>=? AND wood>=? AND iron>=? AND EXISTS(SELECT 1 FROM kingdom_buildings WHERE kingdom_id=? AND building_type=? AND level>=1) AND NOT EXISTS(SELECT 1 FROM kingdom_queues WHERE kingdom_id=? AND queue_type='training' AND queue_slot=? AND status='running')"+
      " AND ((SELECT COALESCE(SUM("+(hospitalEnabled(env)?"quantity+wounded":"quantity")+"),0) FROM army_units WHERE kingdom_id=?)"+
      "+(SELECT COALESCE(SUM(CAST(j.value AS INTEGER)),0) FROM marches m,json_each(m.units_json) j WHERE m.kingdom_id=? AND m.status='marching')"+
      "+(SELECT COALESCE(SUM(quantity),0) FROM kingdom_queues WHERE kingdom_id=? AND queue_type='training' AND status='running')+"+DETACHED_TROOPS_SQL+expeditionTroopSuffix(env,"kingdoms.id")+"+?)<= "+
      "(SELECT level*? FROM kingdom_buildings WHERE kingdom_id=? AND building_type='barracks')")
      .bind(cost.food,cost.wood,cost.iron,k.id,cost.food,cost.wood,cost.iron,k.id,requiredBuilding,k.id,queueSlot,k.id,k.id,k.id,k.id,k.id,k.id,quantity,TROOP_CAPACITY_PER_BARRACKS_LEVEL,k.id);
    const statements=[debit,env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id,"__internal_action_guard",actionId)];
    statements.push(env.DB.prepare("INSERT INTO kingdom_queues(kingdom_id,queue_type,queue_slot,target_key,quantity,from_level,to_level,reward_item,status,started_at,completes_at) SELECT ?,?,?,?,?,?,?,?,'running',?,? WHERE "+guard)
      .bind(k.id,"training",queueSlot,unit,quantity,0,0,"royal_blueprint",startedAt,completesAt,k.id,actionId));
    statements.push(env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE "+guard)
      .bind(k.id,"troop_training_started",JSON.stringify({unit,quantity,queueSlot,cost,durationSeconds,completesAt}),k.id,actionId));
    statements.push(env.DB.prepare("INSERT INTO action_logs(kingdom_id,player_id,action_type,details_json) SELECT ?,?,?,? WHERE "+guard)
      .bind(k.id,p.id,"training_started",JSON.stringify({unit,quantity,queueSlot,cost,durationSeconds}),k.id,actionId));
    statements.push(env.DB.prepare("DELETE FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?").bind(k.id,actionId));
    const result=await env.DB.batch(statements);
    if(!result[1]?.meta?.changes)return json({error:"Recursos insuficientes ou fila de treinamento ocupada. Atualize e tente novamente."},409);
  }else if(type==="troop_evolve"){
    // Evolução de tropa = conversão T→T+1 na fila de treinamento.
    // O exército total não muda: quantity sai de T e entra em T+1.
    // T11–T19: o combate já aceita T1–T19 (issue #746); o que continua
    // travado é a OBTENÇÃO de T11+: a evolução para T11+ exige
    // TROOP_EVOLUTION_T11_19_ENABLED="true"
    // (nunca em configuração versionada — só override de deploy em prévia).
    const unit=body.unit,toTier=body.toTier,quantity=body.quantity;
    if(typeof unit!=="string"||!Object.hasOwn(UNITS,unit)||!Number.isSafeInteger(toTier)||toTier<2||toTier>19||!Number.isSafeInteger(quantity)||quantity<1||quantity>100)
      return json({error:"Informe uma tropa válida, um tier de destino de 2 a 19 e uma quantidade de 1 a 100."},400);
    const fromTier=toTier-1;
    const research=await env.DB.prepare("SELECT research_key,level FROM research WHERE kingdom_id=? AND research_key IN ('military','defense')").bind(k.id).all();
    const researchLevels=Object.fromEntries((research.results||[]).map(r=>[r.research_key,Number(r.level||0)]));
    const castle=await env.DB.prepare("SELECT level FROM kingdom_buildings WHERE kingdom_id=? AND building_type='castle'").bind(k.id).first();
    const academy=await env.DB.prepare("SELECT level FROM kingdom_buildings WHERE kingdom_id=? AND building_type='academy'").bind(k.id).first();
    const trainingHall=await env.DB.prepare("SELECT level FROM kingdom_buildings WHERE kingdom_id=? AND building_type=?").bind(k.id,TRAINING_FACILITIES[unit]).first();
    const owned=await env.DB.prepare("SELECT quantity FROM army_units WHERE kingdom_id=? AND unit_type=? AND tier=?").bind(k.id,unit,fromTier).first();
    const check=canEvolve({castleLevel:Number(castle?.level||1),prestige:Number(k.prestige||0),academyLevel:Number(academy?.level||0),researchMilitary:Number(researchLevels.military||0),researchDefense:Number(researchLevels.defense||0),facilityLevel:Number(trainingHall?.level||1),ownedAtTier:Number(owned?.quantity||0),t11t19Homologated:env.TROOP_EVOLUTION_T11_19_ENABLED==="true"},unit,fromTier,quantity);
    if(!check.ok)return json({error:check.reason,code:check.code},409);
    const cost=check.cost;
    const valhallaMultipliers=await getValhallaMultipliers(env);
    const durationSeconds=await scaleKingdomQueueDurationSeconds(env,k.id,check.durationSeconds,"training",valhallaMultipliers);
    const activeTraining=await env.DB.prepare("SELECT queue_slot FROM kingdom_queues WHERE kingdom_id=? AND queue_type='training' AND status='running'").bind(k.id).all();
    const occupiedTrainingSlots=new Set((activeTraining.results||[]).map(row=>Number(row.queue_slot)||1));
    const queueSlot=!occupiedTrainingSlots.has(1)?1:!occupiedTrainingSlots.has(2)?2:0;
    if(!queueSlot)return json({error:"As duas filas de treinamento estão ocupadas. Aguarde uma delas terminar."},409);
    const startedAt=new Date().toISOString(),completesAt=new Date(Date.now()+durationSeconds*1000).toISOString();
    const actionId=crypto.randomUUID(),guard="EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?)";
    const debit=env.DB.prepare("UPDATE kingdoms SET food=food-?,wood=wood-?,iron=iron-?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND food>=? AND wood>=? AND iron>=? AND EXISTS(SELECT 1 FROM kingdom_buildings WHERE kingdom_id=? AND building_type=? AND level>=?) AND EXISTS(SELECT 1 FROM army_units WHERE kingdom_id=? AND unit_type=? AND tier=? AND quantity>=?) AND NOT EXISTS(SELECT 1 FROM kingdom_queues WHERE kingdom_id=? AND queue_type='training' AND queue_slot=? AND status='running')")
      .bind(cost.food,cost.wood,cost.iron,k.id,cost.food,cost.wood,cost.iron,k.id,TRAINING_FACILITIES[unit],fromTier+1,k.id,unit,fromTier,quantity,k.id,queueSlot);
    const statements=[debit,env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id,"__internal_action_guard",actionId)];
    statements.push(env.DB.prepare("INSERT INTO kingdom_queues(kingdom_id,queue_type,queue_slot,target_key,quantity,from_level,to_level,reward_item,status,started_at,completes_at) SELECT ?,?,?,?,?,?,?,?,'running',?,? WHERE "+guard)
      .bind(k.id,"training",queueSlot,evolutionQueueKey(unit,toTier),quantity,fromTier,toTier,"royal_blueprint",startedAt,completesAt,k.id,actionId));
    statements.push(env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE "+guard)
      .bind(k.id,"troop_evolution_started",JSON.stringify({unit,fromTier,toTier,quantity,queueSlot,cost,durationSeconds,completesAt}),k.id,actionId));
    statements.push(env.DB.prepare("INSERT INTO action_logs(kingdom_id,player_id,action_type,details_json) SELECT ?,?,?,? WHERE "+guard)
      .bind(k.id,p.id,"troop_evolution_started",JSON.stringify({unit,fromTier,toTier,quantity,queueSlot,cost,durationSeconds}),k.id,actionId));
    statements.push(env.DB.prepare("DELETE FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?").bind(k.id,actionId));
    const result=await env.DB.batch(statements);
    if(!result[1]?.meta?.changes)return json({error:"Recursos insuficientes, tropas de origem insuficientes ou fila de treinamento ocupada. Atualize e tente novamente."},409);
  }else if(type==="research"){
    const key=String(body.research||"economy");
    const science=scienceEnabled(env)&&Object.hasOwn(SCIENCE_CATALOG,key)?SCIENCE_CATALOG[key]:null;
    const allowed={economy:{wood:250,stone:120,iron:0},military:{wood:300,stone:180,iron:40},construction:{wood:350,stone:250,iron:0},defense:{wood:220,stone:300,iron:25},gear_forging:{wood:500,stone:300,iron:60},gear_ward:{wood:450,stone:400,iron:70},gear_vitality:{wood:500,stone:350,iron:60},gear_logistics:{wood:600,stone:350,iron:100}};
    if(!Object.hasOwn(allowed,key)&&!science)return json({error:"Pesquisa inválida."},400);
    const current=await env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key=?").bind(k.id,key).first();
    const level=current?.level||0,maxLevel=science?.maxLevel||(key.startsWith("gear_")?(EQUIPMENT_RESEARCH[key]?.maxLevel||10):30);
    if(science||body.expectedLevel!==undefined){
      if(!Number.isSafeInteger(body.expectedLevel)||body.expectedLevel<0)return json({error:"Informe o nível atual da ciência."},400);
      if(body.expectedLevel!==level)return json({error:"Ciência desatualizada. Sincronize a Academia."},409);
    }
    if(level>=maxLevel)return json({error:"Pesquisa no nível máximo."},409);
    const center=await env.DB.prepare("SELECT level FROM kingdom_buildings WHERE kingdom_id=? AND building_type='academy'").bind(k.id).first();
    const centerLevel=Number(center?.level||0);
    if((key==="defense"||key.startsWith("gear_"))&&centerLevel<1)return json({error:"Construa o Centro de Pesquisa Militar primeiro."},409);
    if((key==="defense"||key.startsWith("gear_"))&&level>=Math.min(maxLevel,centerLevel*3))return json({error:"Melhore o Centro de Pesquisa Militar para desbloquear mais níveis desta ciência."},409);
    const requiredAcademy=science?scienceRequirement(key,level):0;
    if(science){
      if(science.imperial&&level>=imperialScienceCap(k))return json({error:"Ciências imperiais exigem castelo nível 30 e VIP suficiente."},409);
      if(centerLevel<requiredAcademy)return json({error:"Academia nível "+requiredAcademy+" necessária."},409);
      const prerequisite=await env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key=?").bind(k.id,science.prerequisite[0]).first();
      if(Number(prerequisite?.level||0)<science.prerequisite[1])return json({error:"Conclua a ciência anterior antes de avançar."},409);
    }
    const activeQueue=await env.DB.prepare("SELECT id FROM kingdom_queues WHERE kingdom_id=? AND queue_type='research' AND status='running'").bind(k.id).first();
    if(activeQueue)return json({error:"Sua fila de pesquisa já está ocupada. Aguarde a tecnologia atual."},409);
    const c=allowed[key],factor=level+1,cost=science?scienceUpgradeCost(key,level):{wood:c.wood*factor,stone:c.stone*factor,iron:c.iron*factor};
    if(!cost)return json({error:"Custo da ciência indisponível. Sincronize a Academia."},409);
    const valhallaMultipliers=await getValhallaMultipliers(env);
    const durationSeconds=await scaleKingdomQueueDurationSeconds(env,k.id,calculateQueueDurationSeconds("research",{level:level+1,facilityLevel:Math.max(1,centerLevel)}),"research",valhallaMultipliers);
    const startedAt=new Date().toISOString(),completesAt=new Date(Date.now()+durationSeconds*1000).toISOString();
    const actionId=crypto.randomUUID(),guard="EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?)";
    const debit=env.DB.prepare("UPDATE kingdoms SET wood=wood-?,stone=stone-?,iron=iron-?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND wood>=? AND stone>=? AND iron>=? AND COALESCE((SELECT level FROM research WHERE kingdom_id=? AND research_key=?),0)=? AND (? NOT IN ('defense','gear_forging','gear_ward','gear_vitality','gear_logistics') OR EXISTS(SELECT 1 FROM kingdom_buildings WHERE kingdom_id=? AND building_type='academy' AND level>=?)) AND NOT EXISTS(SELECT 1 FROM kingdom_queues WHERE kingdom_id=? AND queue_type='research' AND status='running')"+(science?" AND EXISTS(SELECT 1 FROM kingdom_buildings WHERE kingdom_id=? AND building_type='academy' AND level>=?) AND EXISTS(SELECT 1 FROM research WHERE kingdom_id=? AND research_key=? AND level>=?)":"")+(science?.imperial?" AND castle_level=30 AND prestige>=? AND prestige<=7":""))
      .bind(cost.wood,cost.stone,cost.iron,k.id,cost.wood,cost.stone,cost.iron,k.id,key,level,key,k.id,Math.ceil((level+1)/3),k.id,...(science?[k.id,requiredAcademy,k.id,...science.prerequisite]:[]),...(science?.imperial?[Number(k.prestige)]:[]));
    const statements=[debit,env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()>0").bind(k.id,"__internal_action_guard",actionId)];
    statements.push(env.DB.prepare("INSERT INTO kingdom_queues(kingdom_id,queue_type,target_key,quantity,from_level,to_level,reward_item,status,started_at,completes_at) SELECT ?,?,?,?,?,?,?,'running',?,? WHERE "+guard)
      .bind(k.id,"research",key,1,level,level+1,"imperial_crest",startedAt,completesAt,k.id,actionId));
    statements.push(env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE "+guard)
      .bind(k.id,"research_started",JSON.stringify({research:key,level:level+1,cost,durationSeconds,completesAt}),k.id,actionId));
    statements.push(env.DB.prepare("DELETE FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?").bind(k.id,actionId));
    const result=await env.DB.batch(statements);
    if(!result[1]?.meta?.changes)return json({error:"Recursos insuficientes, pesquisa alterada ou fila de pesquisa ocupada. Atualize e tente novamente."},409);
  }else if(type==="throne_assault"){
    const result=await assaultThrone(env,k,body);
    if(!result.ok)return json({error:result.error,...(result.shieldUntil?{shieldUntil:result.shieldUntil}:{})},result.status);
    battleOutcome=result.combat;
  }else if(type==="march"){
    const marchType=body.marchType;
    const hunting=marchType==="hunt";
    if(!["gather","scout","attack","hunt"].includes(marchType))return json({error:"Tipo de marcha inválido."},400);
    if(hunting&&!worldMonstersEnabled(env))return json({error:"Caça indisponível."},404);
    if(marchType==="gather"&&legacyGatherAdmissionBlocked(env))return json({error:"Use o sistema de expedições de recursos para novas coletas.",code:"LEGACY_GATHER_DISABLED"},409);
    const targetId=Number(body.targetId);
    if(!Number.isSafeInteger(targetId)||targetId<1)return json({error:"Território inválido."},400);
    const region=Number(k.map_region)||1;
    if(hunting&&(!Number.isSafeInteger(body.generation)||body.generation<1||typeof body.requestId!=="string"||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.requestId)))
      return json({error:"Identificação da expedição de caça inválida."},400);
    let target;
    if(!hunting){
      target=await env.DB.prepare("SELECT id,territory_key,resource_type,owner_kingdom_id,territory_kind FROM world_territories WHERE id=? AND map_region=?").bind(targetId,region).first();
      if(!target)return json({error:"Território não encontrado."},404);
      if(target.territory_kind==="throne"||target.territory_key?.startsWith("royal_throne_"))
        return json({error:"O Trono Imperial exige Guerra do Trono; não pode ser atacado por marcha normal."},409);
      if(marchType==="attack"&&(target.owner_kingdom_id||target.territory_kind==="castle"))return json({error:"O castelo de outro comandante está visível no mapa. O combate PvP será habilitado na Fase 10; por enquanto, ataque apenas territórios neutros."},409);
      if(target.territory_kind==="castle"&&marchType!=="attack")return json({error:"Castelos de jogadores não podem ser coletados nem usados como ponto de exploração."},409);
      if(marchType!=="attack"&&target.owner_kingdom_id&&Number(target.owner_kingdom_id)!==Number(k.id))return json({error:"Este território pertence a outro reino."},409);
      if(marchType==="gather"&&!["food","wood","stone","iron"].includes(target.resource_type))return json({error:"Este território não possui recurso coletável."},409);
    }
    const requested=body.units;
    if(!requested||typeof requested!=="object"||Array.isArray(requested))return json({error:"Informe a composição da marcha."},400);
    // Formação por pilha canônica "tipo:tier" (issue #746): chaves planas
    // legadas valem T1; T20 é rejeitado. O débito e o retorno usam o tier real.
    const selected=parseTroopUnits(requested);
    if(!selected)return json({error:"Composição de marcha inválida."},400);
    const unitTypes=Object.keys(selected);
    const capacity=await marchCapacityForKingdom(env.DB,k.id);
    if(!withinMarchCapacity(selected,capacity.maximum))
      return json({error:"Capacidade de marcha excedida. Limite: "+capacity.maximum+
        " soldados. Melhore castelo, academia, herói e pesquisa militar.",
        marchCapacity:capacity},409);
    const research=await env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key='military'").bind(k.id).first();
    const slots=marchSlots({castleLevel:k.castle_level,militaryLevel:research?.level||0});
    const unitsJson=JSON.stringify(selected);
    const baseSeconds=marchType==="scout"?15:marchType==="attack"?120:60;
    await ensureEquipmentTables(env,k.id);
    // Marcha usa o melhor herói LIVRE (hero-occupancy.js); o débito abaixo
    // recusa o despacho se ele já estiver ocupado — sem debitar tropas.
    const activeHero=await bestAvailableHero(env.DB,k.id);
    const [equippedRows,gearResearchRows,equippedDragon]=await Promise.all([
      activeHero?env.DB.prepare("SELECT ke.item_key,ke.level,ke.is_locked,ke.enhancement FROM kingdom_equipment ke JOIN hero_equipment he ON he.item_key=ke.item_key WHERE ke.kingdom_id=? AND he.hero_id=?").bind(k.id,activeHero.id).all():Promise.resolve({results:[]}),
      env.DB.prepare("SELECT research_key,level FROM research WHERE kingdom_id=? AND research_key IN ('gear_forging','gear_ward','gear_vitality','gear_logistics')").bind(k.id).all(),
      env.DB.prepare("SELECT dragon_key,level,bond FROM dragons WHERE kingdom_id=?").bind(k.id).first()
    ]);
    const equipmentMarchBonus=equipmentBonuses(equippedRows.results||[],gearResearchRows.results||[]).marchSpeedPercent;
    const petBonuses=await getPetBonuses(env,k.id);
    const logistics=scienceEnabled(env)?await env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key='field_logistics'").bind(k.id).first():null;
    const marchBonus=equipmentMarchBonus+petBonuses.marchSpeedPercent+sciencePercent("field_logistics",logistics?.level);
    const seconds=calculateMarchDuration(baseSeconds,marchBonus);
    const started=Date.now(),arrival=new Date(started+seconds*1000).toISOString();
    if(hunting){
      // Snapshot server-owned combat bonuses at dispatch; later upgrades cannot alter this march.
      const combat=await huntCombatForKingdom(env.DB,k.id);
      // Missão do dia concluída vale bônus PvE (0 fora da prévia/beta ou sem concluir).
      const dailyBonus=await dailyMissionAttackBonus(env,p.id,huntAttackBonusPercent(combat.hero,combat.dragon));
      const damage=calculateHuntDamage(selected,combat.hero,combat.dragon,dailyBonus);
      const hunt=await dispatchMonsterHunt(env,{kingdomId:k.id,region,playerId:p.id,monsterId:targetId,generation:body.generation,
        requestId:body.requestId,unitsJson,unitCount:unitTypes.length,maxSlots:slots.max,damage,startedAt:new Date(started).toISOString(),arrivesAt:arrival,heroKey:combat.heroKey,
        snapshotJson:heroSnapshotForDispatch(combat.heroRow,[],[],dragonSnapshotForDispatch(combat.dragonRow))});
      if(!hunt.ok)return json({error:hunt.error},hunt.status);
    }else{
    // Debita todas as tropas em uma única atualização condicional. A marcha só é criada
    // se todas as quantidades estiverem disponíveis; D1 confirma ou reverte o lote inteiro.
      // Guarda de ocupação no próprio débito: herói em marcha, caçada, rally
      // ou cargo impede o débito — a marcha nem é criada e nenhuma tropa some.
    const marchDebitSql="UPDATE army_units SET quantity=quantity-CAST((SELECT value FROM json_each(?) WHERE "+troopKeyTypeExpr("key")+"=army_units.unit_type AND "+troopKeyTierExpr("key")+"=army_units.tier) AS INTEGER) WHERE kingdom_id=? AND EXISTS(SELECT 1 FROM json_each(?) req WHERE "+troopKeyTypeExpr("req.key")+"=army_units.unit_type AND "+troopKeyTierExpr("req.key")+"=army_units.tier) AND (SELECT COUNT(*) FROM json_each(?) AS requested JOIN army_units AS available ON available.kingdom_id=? AND available.tier="+troopKeyTierExpr("requested.key")+" AND available.unit_type="+troopKeyTypeExpr("requested.key")+" WHERE available.quantity>=CAST(requested.value AS INTEGER))=? AND (SELECT COUNT(*) FROM marches WHERE kingdom_id=? AND status='marching')<? AND EXISTS(SELECT 1 FROM world_territories t JOIN kingdoms k ON k.id=? WHERE t.id=? AND t.map_region=COALESCE(NULLIF(k.map_region,0),1) AND t.territory_kind NOT IN ('castle','throne') AND substr(t.territory_key,1,13)<>'royal_throne_' AND ((?='attack' AND t.owner_kingdom_id IS NULL) OR (? IN ('gather','scout') AND (t.owner_kingdom_id IS NULL OR t.owner_kingdom_id=k.id))) AND (?<>'gather' OR t.resource_type IN ('food','wood','stone','iron')))"+(activeHero?.hero_key?" AND "+heroFreeGuardSql():"");
    const debit=env.DB.prepare(withExpeditionSlotGuard(marchDebitSql,env,"army_units.kingdom_id"))
      .bind(unitsJson,k.id,unitsJson,unitsJson,k.id,unitTypes.length,k.id,slots.max,k.id,target.id,marchType,marchType,marchType,...(activeHero?.hero_key?heroFreeGuardBindings(k.id,activeHero.hero_key):[]));
    // Snapshot do herói no despacho (PASSO 5): hero_key/nível/estrelas/
    // raridade congelados na marcha; a liquidação usa o snapshot em vez de
    // reler o herói atual, então um level-up no meio da marcha não muda o
    // bônus. Sem herói, grava um snapshot explícito para não escolher outro na liquidação.
    // Os equipamentos do herói (itens + pesquisas de equipamento) também são
    // fotografados no snapshot; trocar equipamento no meio da marcha não muda o bônus.
    const heroSnapshotJson=heroSnapshotForDispatch(activeHero,equippedRows.results||[],gearResearchRows.results||[],dragonSnapshotForDispatch(equippedDragon));
    const createMarch=env.DB.prepare("INSERT INTO marches(kingdom_id,target_territory_id,march_type,units_json,hero_key,hero_snapshot_json,status,started_at,arrives_at) SELECT ?,?,?,?,?,?,?,?,? WHERE changes()=?")
      .bind(k.id,target.id,marchType,unitsJson,activeHero?.hero_key||null,heroSnapshotJson,"marching",new Date(started).toISOString(),arrival,unitTypes.length);
    const result=await env.DB.batch([
      debit,
      createMarch,
      env.DB.prepare("INSERT INTO action_logs(kingdom_id,player_id,action_type,details_json) SELECT ?,?,?,? WHERE changes()>0")
        .bind(k.id,p.id,"march_started",JSON.stringify({targetId,marchType,units:selected,hero:activeHero?.hero_key||null,dragon:dragonSnapshotForDispatch(equippedDragon)?.dragon_key||null}))
    ]);
    if(!result[1]?.meta?.changes)return json({error:"Tropas insuficientes, filas ocupadas ou território alterado."+(activeHero?.hero_key?" Herói ocupado em outra marcha, caçada, rally ou cargo.":"")+" Atualize o reino e tente novamente."},409);
    }
  }else if(type==="battle"){
    const units=await env.DB.prepare("SELECT unit_type,tier,quantity FROM army_units WHERE kingdom_id=? AND quantity>0 ORDER BY unit_type,tier").bind(k.id).all();
    const armyRows=units.results||[];
    const total=armyRows.reduce((n,u)=>n+u.quantity,0);
    if(total<1)return json({error:"Treine tropas antes de iniciar uma batalha."},409);
    const [dragon,tech,defenseTech,battleState]=await Promise.all([
      env.DB.prepare("SELECT dragon_key,level,bond FROM dragons WHERE kingdom_id=?").bind(k.id).first(),
      env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key='military'").bind(k.id).first(),
      env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key='defense'").bind(k.id).first(),
      env.DB.prepare("SELECT battle_token FROM kingdoms WHERE id=?").bind(k.id).first(),
    ]);
    // Batalha instantânea usa o melhor herói LIVRE (hero_inventory é a dona
    // da progressão); um herói em marcha, caçada, rally ou cargo não dá
    // bônus aqui. Sem herói livre, a batalha acontece sem bônus de herói.
    const activeHero=await bestAvailableHero(env.DB,k.id);
    const hero=activeHero;
    const gearHero=activeHero?.id?{id:activeHero.id}:null;
    await ensureEquipmentTables(env,k.id);
    const [equippedRows,gearResearchRows]=await Promise.all([
      gearHero?env.DB.prepare("SELECT ke.item_key,ke.level,ke.is_locked,ke.enhancement FROM kingdom_equipment ke JOIN hero_equipment he ON he.item_key=ke.item_key WHERE ke.kingdom_id=? AND he.hero_id=?").bind(k.id,gearHero.id).all():Promise.resolve({results:[]}),
      env.DB.prepare("SELECT research_key,level FROM research WHERE kingdom_id=? AND research_key IN ('gear_forging','gear_ward','gear_vitality','gear_logistics')").bind(k.id).all()
    ]);
    const gear=equipmentBonuses(equippedRows.results||[],gearResearchRows.results||[]);
    const imperial= scienceEnabled(env)&&imperialScienceCap(k)?imperialCombatBonuses((await env.DB.prepare("SELECT research_key,level FROM research WHERE kingdom_id=? AND research_key IN ('imperial_attack','imperial_defense','imperial_health')").bind(k.id).all()).results||[],k):imperialCombatBonuses();
    const heroCombat=getHeroCombatBonuses(activeHero||{});
    const skinBonus=await getEquippedCastleSkinCombatBonuses(env,k.id,k.equipped_skin_id);
    const [valhallaBuffs,petBonuses,cosmeticState]=await Promise.all([getValhallaBuffMultipliers(env,k.id),getPetBonuses(env,k.id),getCosmeticState(env,k.id)]);
    const defenseBonusPercent=Math.min(30,Math.max(0,Number(defenseTech?.level||0)+gear.defensePercent));
    const roll=.85+crypto.getRandomValues(new Uint32Array(1))[0]/4294967295*.30;
    const criticalSeed=crypto.getRandomValues(new Uint32Array(1))[0];
    const simulation=simulateBattle({
      army:armyRows,castleLevel:Number(k.castle_level||1),
      heroLevel:Number(hero?.level||1),dragonLevel:Number(dragon?.level||1),
     dragonAttackBonusPercent:getDragonCombatBonuses(dragon).attackPercent,dragonDefenseBonusPercent:getDragonCombatBonuses(dragon).defensePercent,
      castleVipAttackBonusPercent:getCastleVipBonuses(k.prestige).attackPercent,castleVipDefenseBonusPercent:getCastleVipBonuses(k.prestige).defensePercent,
      researchLevel:Number(tech?.level||0),defenseBonusPercent,
      equipmentAttackBonusPercent:gear.attackPercent+Math.round((valhallaBuffs.attackPower-1)*100),skinAttackBonusPercent:skinBonus.attackPercent,skinDefenseBonusPercent:skinBonus.defensePercent,skinSetAttackBonusPercent:cosmeticState.skinSetBonuses.attackPercent,skinSetDefenseBonusPercent:cosmeticState.skinSetBonuses.defensePercent,skinSetHealthBonusPercent:cosmeticState.skinSetBonuses.healthPercent,skinSetCriticalChancePercent:cosmeticState.skinSetBonuses.criticalChancePercent,equipmentHealthBonusPercent:gear.healthPercent,
     imperialAttackBonusPercent:imperial.attackPercent,imperialDefenseBonusPercent:imperial.defensePercent,imperialHealthBonusPercent:imperial.healthPercent,
     heroAttackBonusPercent:heroCombat.attackPercent,heroDefenseBonusPercent:heroCombat.defensePercent,heroHealthBonusPercent:heroCombat.healthPercent,heroCriticalChancePercent:heroCombat.criticalChancePercent,
      infantryAttackBonusPercent:petBonuses.infantryAttackPercent,
      criticalChancePercent:gear.criticalChancePercent,criticalDamageMultiplier:1.5,
      criticalSeed,
      castlePowerBonusPercent:Math.min(30,Math.max(0,Number(k.castle_level||1))),roll
    });
    const won=simulation.won,attackerPower=simulation.attackerPower,defenderPower=simulation.defenderPower;
    const losses={...simulation.losses},snapshot={};
    // Baixas por pilha (tipo, tier) vindas de troopResults: nunca transfere
    // perdas de T16 para T1 no relatório nem na trava de simultaneidade.
    const tierLosses=new Map((simulation.troopResults||[]).map(row=>[row.unit_type+":"+row.tier,Math.max(0,Math.floor(Number(row.losses)||0))]));
    for(const unit of armyRows){
      const lost=Math.min(unit.quantity,tierLosses.get(unit.unit_type+":"+unit.tier)||0);
      snapshot[unit.unit_type+"_"+unit.tier]={quantity:unit.quantity,loss:lost};
    }
    const snapshotJson=JSON.stringify(snapshot),expectedRows=armyRows.length;
    const replayData={version:1,mode:"pve",seed:{criticalSeed,roll},participants:{attacker:{kingdom_id:k.id,army:armyRows.map(unit=>({...unit}))},defender:{type:"pve",castle_level:Number(k.castle_level||1)}},modifiers:{hero:heroCombat,imperialScience:imperial,equipment:{attack:gear.attackPercent,health:gear.healthPercent,defense:gear.defensePercent,critical:gear.criticalChancePercent,legendary_set:gear.legendarySetActive},castle_skin:skinBonus,skin_sets:cosmeticState.skinSetBonuses,valhalla:{attack_power:valhallaBuffs.attackPower},pet:{active_pet_id:petBonuses.activePetId,infantry_attack:petBonuses.infantryAttackPercent}},outcome:{won,rounds:simulation.rounds,attacker_power:attackerPower,defender_power:defenderPower,losses,simulatedTroopResults:simulation.troopResults},frames:(simulation.log||[]).map((frame,index)=>({sequence:index+1,...frame}))};
    const previousBattleToken=battleState?.battle_token??"",battleToken=crypto.randomUUID(),actionId=crypto.randomUUID();
    const guard="EXISTS(SELECT 1 FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?)";
    const battleLock=env.DB.prepare("UPDATE kingdoms SET battle_token=? WHERE id=? AND COALESCE(battle_token,'')=COALESCE(?, '')").bind(battleToken,k.id,previousBattleToken);
    const troopUpdate=env.DB.prepare("UPDATE army_units SET quantity=quantity WHERE kingdom_id=? AND quantity>0 AND (SELECT COUNT(*) FROM json_each(?) AS requested JOIN army_units AS current ON current.kingdom_id=? AND current.unit_type||'_'||current.tier=requested.key AND current.quantity=CAST(json_extract(requested.value,'$.quantity') AS INTEGER))=? AND (SELECT COUNT(*) FROM army_units WHERE kingdom_id=? AND quantity>0)=? AND EXISTS(SELECT 1 FROM kingdoms WHERE id=? AND battle_token=?)")
      .bind(k.id,snapshotJson,k.id,expectedRows,k.id,expectedRows,k.id,battleToken);
    const statements=[battleLock,troopUpdate,
      env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()=? AND EXISTS(SELECT 1 FROM kingdoms WHERE id=? AND battle_token=?)")
        .bind(k.id,"__internal_action_guard",actionId,expectedRows,k.id,battleToken)
    ];
    const rewards=won?{food:500,wood:300,stone:200,gold:100}:{food:0,wood:0,stone:0,gold:0};
    if(won){
      statements.push(env.DB.prepare("UPDATE kingdoms SET food=food+500,wood=wood+300,stone=stone+200,gold=gold+100 WHERE id=? AND "+guard).bind(k.id,k.id,actionId));
      statements.push(env.DB.prepare("INSERT INTO inventory_items(kingdom_id,item_key,quantity) SELECT ?,?,1 WHERE "+guard+" ON CONFLICT(kingdom_id,item_key) DO UPDATE SET quantity=quantity+1").bind(k.id,"royal_blueprint",k.id,actionId));
    }
    const battleReportIndex=statements.length;
    statements.push(env.DB.prepare("INSERT INTO battle_reports(attacker_kingdom_id,winner_kingdom_id,battle_type,attacker_power,defender_power,losses_json,rewards_json,battle_log,replay_json) SELECT ?,?,?,?,?,?,?,?,? WHERE "+guard)
      .bind(k.id,won?k.id:null,"pve",attackerPower,defenderPower,JSON.stringify(losses),JSON.stringify(rewards),JSON.stringify([{event:"battle_started"},{event:"combat_metadata",criticalSeed,criticalChancePercent:gear.criticalChancePercent,pet:petBonuses},{event:"combat_simulated",rounds:simulation.rounds,criticalHits:simulation.criticalHits||0,log:simulation.log},{event:won?"victory":"defeat"},{attackerPower,defenderPower}]),JSON.stringify(replayData),k.id,actionId));
    if(won){
      const ledgerRows=Object.entries(rewards).filter(([,amount])=>amount>0);
      if(ledgerRows.length)statements.push(env.DB.prepare("INSERT INTO resource_ledger(kingdom_id,resource,amount,reason) "+ledgerRows.map(()=> "SELECT ?,?,?,? WHERE "+guard).join(" UNION ALL "))
        .bind(...ledgerRows.flatMap(([resource,amount])=>[k.id,resource,amount,"recompensa de batalha PvE",k.id,actionId])));
    }
    let heroUpdateIndex=-1,heroProgress=null;
    if(activeHero){
      const cap=HERO_RARITY[activeHero.rarity]?.maxLevel||30;
      heroProgress={hero:activeHero.hero_key,...heroExperience(activeHero.level,activeHero.experience,won?100:40,cap)};
      heroUpdateIndex=statements.length;
      statements.push(env.DB.prepare("UPDATE hero_inventory SET level=?,experience=? WHERE kingdom_id=? AND hero_key=? AND level=? AND experience=? AND "+guard)
        .bind(heroProgress.level,heroProgress.experience,k.id,activeHero.hero_key,activeHero.level,activeHero.experience,k.id,actionId));
    }
    statements.push(env.DB.prepare("DELETE FROM kingdom_events WHERE kingdom_id=? AND event_type='__internal_action_guard' AND payload_json=?").bind(k.id,actionId));
    const result=await env.DB.batch(statements);
    if(!result[2]?.meta?.changes)return json({error:"O exército mudou ou outra batalha foi processada. Atualize o reino e tente novamente."},409);
    battleOutcome={battle_id:Number(result[battleReportIndex]?.meta?.last_row_id||0)||null,won,attackerPower,defenderPower,losses,rewards,simulatedTroopResults:simulation.troopResults,message:won?"Vitória! O reino recebeu recursos. As tropas foram preservadas.":"Derrota! As tropas foram preservadas; reorganize o exército e tente novamente."};
    if(heroProgress&&result[heroUpdateIndex]?.meta?.changes)battleOutcome.heroProgress=heroProgress;
   }else if(type==="rename"){
    const name=String(body.name||"").trim().slice(0,32);if(name.length<3)return json({error:"O nome deve ter de 3 a 32 caracteres."},400);
    await env.DB.batch([
      env.DB.prepare("UPDATE kingdoms SET kingdom_name=? WHERE id=?").bind(name,k.id),
      env.DB.prepare("UPDATE world_territories SET name=? WHERE territory_key=? AND territory_kind='castle'").bind("Castelo de "+name,"kingdom_castle_"+k.id)
    ]);
  }else{return json({error:"Ação de jogo desconhecida."},400)}
  if(type==="alliance_claim_territory"||type==="throne_assault")await notifyWorldChanged(env);
  return json({success:true,state:await gameState(env,playerId),...(battleOutcome?{battle:battleOutcome}:{})});
}

async function ensureAngelDeathWeekend(env,now=new Date()){
  let window=getAngelDeathWeekendWindow(now);
  const instant=now.toISOString();
  const current=await env.DB.prepare("SELECT id FROM world_events WHERE event_key=? AND starts_at=?").bind(ANGEL_DEATH_EVENT.key,window.startsAt).first();
  if(!current&&now.getTime()-Date.parse(window.startsAt)>15*60*1000&&now.getTime()<Date.parse(window.endsAt)){
    const history=await env.DB.prepare("SELECT id FROM world_events WHERE event_key=? ORDER BY starts_at DESC LIMIT 1").bind(ANGEL_DEATH_EVENT.key).first();
    if(!history)window=getAngelDeathWeekendWindow(new Date(Date.parse(window.startsAt)+7*86400000));
  }
  await env.DB.prepare("INSERT OR IGNORE INTO world_events(event_key,starts_at,ends_at,status,boss_hp_total,boss_hp_remaining) VALUES(?,?,?,?,?,?)")
    .bind(ANGEL_DEATH_EVENT.key,window.startsAt,window.endsAt,Date.parse(window.startsAt)<=now.getTime()?"active":"scheduled",ANGEL_DEATH_EVENT.bossHp,ANGEL_DEATH_EVENT.bossHp).run();
  await env.DB.prepare("UPDATE world_events SET status='active' WHERE event_key=? AND starts_at<=? AND ends_at>? AND status='scheduled'")
    .bind(ANGEL_DEATH_EVENT.key,instant,instant).run();
  return window;
}

async function angelDeathEventState(env,playerId){
  const now=new Date();
  await ensureAngelDeathWeekend(env,now);
  const event=await env.DB.prepare("SELECT id,event_key,starts_at,ends_at,status,boss_hp_total,boss_hp_remaining,boss_defeated_at,rewards_distributed_at FROM world_events WHERE event_key=? AND ends_at>? ORDER BY starts_at LIMIT 1")
    .bind(ANGEL_DEATH_EVENT.key,now.toISOString()).first();
  if(!event)return {event:null,participant:null,leaderboard:[]};
  const player=await env.DB.prepare("SELECT k.id FROM players p JOIN kingdoms k ON k.player_id=p.id WHERE p.player_id=?").bind(playerId).first();
  let participant=null;
  if(player){
    participant=await env.DB.prepare("SELECT score,damage,attacks,troops_lost,last_attack_at FROM world_event_participants WHERE event_id=? AND kingdom_id=?").bind(event.id,player.id).first();
    if(participant){
      const rank=await env.DB.prepare("SELECT COUNT(*)+1 AS rank FROM world_event_participants WHERE event_id=? AND (score>? OR (score=? AND damage>?) OR (score=? AND damage=? AND last_attack_at<?) OR (score=? AND damage=? AND last_attack_at=? AND kingdom_id<?))")
        .bind(event.id,participant.score,participant.score,participant.damage,participant.score,participant.damage,participant.last_attack_at,participant.score,participant.damage,participant.last_attack_at,player.id).first();
      participant={...participant,rank:Number(rank?.rank||1)};
    }else participant={score:0,damage:0,attacks:0,troops_lost:0,rank:null,last_attack_at:null};
  }
  const rows=await env.DB.prepare("SELECT COALESCE(n.nickname,NULLIF(p.name,'Jogador'),k.kingdom_name) AS display_name,k.kingdom_name,ep.score,ep.damage,ep.attacks,ep.troops_lost FROM world_event_participants ep JOIN kingdoms k ON k.id=ep.kingdom_id JOIN players p ON p.id=k.player_id LEFT JOIN player_nicknames n ON n.player_id=p.id WHERE ep.event_id=? AND ep.score>0 ORDER BY ep.score DESC,ep.damage DESC,ep.last_attack_at ASC,ep.kingdom_id ASC LIMIT 10")
    .bind(event.id).all();
  return {event:{...event,boss_name:ANGEL_DEATH_EVENT.name,boss_epithet:ANGEL_DEATH_EVENT.epithet,boss_level:ANGEL_DEATH_EVENT.level,timezone:ANGEL_DEATH_EVENT.timezone,schedule:ANGEL_DEATH_EVENT.schedule},participant,leaderboard:rows.results||[]};
}

async function angelDeathEventAttack(env,playerId,body,now=new Date()){
  const requestId=String(body.requestId||"").trim();
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId))return json({error:"Identificador de ataque inválido. Atualize a página e tente novamente."},400);
  if(!Number.isSafeInteger(body.eventId)||body.eventId<1)return json({error:"Atualize o aplicativo e confirme a edição do evento antes de atacar.",code:"EVENT_ATTACK_CYCLE_REQUIRED"},400);
  const player=await env.DB.prepare("SELECT id FROM players WHERE player_id=?").bind(playerId).first();
  if(!player)return json({error:"Jogador não encontrado."},404);
  const kingdom=await env.DB.prepare("SELECT * FROM kingdoms WHERE player_id=?").bind(player.id).first();
  if(!kingdom)return json({error:"Reino não encontrado."},404);
  const instant=now.toISOString();
  const event=await env.DB.prepare("SELECT id,boss_hp_remaining,status FROM world_events WHERE event_key=? AND status='active' AND starts_at<=? AND ends_at>? ORDER BY starts_at DESC LIMIT 1")
    .bind(ANGEL_DEATH_EVENT.key,instant,instant).first();
  if(!event)return json({error:"O Anjo da Morte não está ativo. O evento acontece automaticamente no fim de semana."},409);
  if(body.eventId!==event.id)return json({error:"A edição do evento mudou. Atualize o calendário antes de atacar.",code:"EVENT_ATTACK_CYCLE_MISMATCH"},409);
  const duplicate=await env.DB.prepare("SELECT damage,score,troop_losses_json FROM world_event_attacks WHERE event_id=? AND kingdom_id=? AND request_id=?")
    .bind(event.id,kingdom.id,requestId).first();
  if(duplicate){
    const snapshot=JSON.parse(duplicate.troop_losses_json||"{}");
    // A request id belongs to the exact troop composition originally charged.
    // Do not replay an old success for a different army chosen after network failure.
    if(!sameAngelDeathAttackUnits(snapshot,body.units))
      return json({error:"Este identificador pertence a um ataque anterior com outras tropas. Reenvie a composição original antes de iniciar um novo ataque.",code:"EVENT_ATTACK_PAYLOAD_MISMATCH"},409);
    const losses=Object.fromEntries(Object.entries(snapshot).map(([key,value])=>[key,Number(value?.loss||0)]));
    return json({success:true,duplicate:true,damage:Number(duplicate.damage||0),score:Number(duplicate.score||0),losses,troopsLost:Object.values(losses).reduce((sum,value)=>sum+value,0)});
  }
  if(Number(event.boss_hp_remaining)<=0)return json({error:"O Anjo da Morte já foi derrotado. A classificação será fechada no fim de semana."},409);
  const requested=body.units;
  if(!requested||typeof requested!=="object"||Array.isArray(requested))return json({error:"Selecione as tropas que participarão do ataque."},400);
  const availableRows=await env.DB.prepare("SELECT unit_type,tier,quantity FROM army_units WHERE kingdom_id=? AND quantity>0 ORDER BY unit_type,tier").bind(kingdom.id).all();
  const available=new Map((availableRows.results||[]).map(row=>[row.unit_type+"_"+row.tier,row]));
  const selected=[];
  let total=0;
  for(const [key,raw] of Object.entries(requested)){
    if(!/^(militia|swordsman|spearman|archer|crossbowman|cavalry|knight|mage|catapult|ram|trebuchet)_(?:[1-9]|1[0-9])$/.test(key))return json({error:"Tipo de tropa inválido."},400);
    const quantity=Number(raw);
    if(!Number.isSafeInteger(quantity)||quantity<0||quantity>50000)return json({error:"Quantidade de tropas inválida."},400);
    if(quantity===0)continue;
    const row=available.get(key);
    if(!row||quantity>Number(row.quantity))return json({error:"Seu exército mudou. Atualize a página antes de atacar."},409);
    selected.push({...row,quantity,availableQuantity:Number(row.quantity)});
    total+=quantity;
  }
  if(!selected.length)return json({error:"Selecione pelo menos uma tropa."},400);
  if(total>50000)return json({error:"O limite por ataque é de 50.000 tropas."},400);
  const [hero,dragon,tech,battleState]=await Promise.all([
    env.DB.prepare("SELECT h.id,h.level,hi.hero_key,hi.rarity,hi.stars FROM heroes h JOIN hero_inventory hi ON hi.kingdom_id=h.kingdom_id AND hi.hero_key=h.hero_key WHERE h.kingdom_id=? ORDER BY hi.level DESC,hi.stars DESC,hi.hero_key,h.id LIMIT 1").bind(kingdom.id).first(),
    env.DB.prepare("SELECT level FROM dragons WHERE kingdom_id=?").bind(kingdom.id).first(),
    env.DB.prepare("SELECT level FROM research WHERE kingdom_id=? AND research_key='military'").bind(kingdom.id).first(),
    env.DB.prepare("SELECT battle_token FROM kingdoms WHERE id=?").bind(kingdom.id).first()
  ]);
  await ensureEquipmentTables(env,kingdom.id);
  const [equippedRows,gearResearchRows]=await Promise.all([
    hero?.id?env.DB.prepare("SELECT ke.item_key,ke.level,ke.is_locked,ke.enhancement FROM kingdom_equipment ke JOIN hero_equipment he ON he.item_key=ke.item_key JOIN heroes h ON h.id=he.hero_id WHERE ke.kingdom_id=? AND he.hero_id=? AND h.kingdom_id=?").bind(kingdom.id,hero.id,kingdom.id).all():Promise.resolve({results:[]}),
    env.DB.prepare("SELECT research_key,level FROM research WHERE kingdom_id=? AND research_key IN ('gear_forging','gear_ward','gear_vitality','gear_logistics')").bind(kingdom.id).all()
  ]);
  const gear=equipmentBonuses(equippedRows.results||[],gearResearchRows.results||[]);
  const heroCombat=getHeroCombatBonuses(hero||{});
  const skinBonus=await getEquippedCastleSkinCombatBonuses(env,kingdom.id,kingdom.equipped_skin_id);
  const seed=crypto.getRandomValues(new Uint32Array(1))[0];
  const baseAttackBonus=gear.attackPercent+skinBonus.attackPercent+heroCombat.attackPercent;
  // Missão do dia concluída vale bônus PvE (0 fora da prévia/beta ou sem concluir).
  const dailyBonus=await dailyMissionAttackBonus(env,playerId,baseAttackBonus);
  const simulation=simulateAngelDeathAttack({
    army:selected,castleLevel:kingdom.castle_level,heroLevel:hero?.level||1,
    dragonLevel:dragon?.level||1,militaryLevel:tech?.level||0,
    attackBonusPercent:baseAttackBonus+dailyBonus,
    defenseBonusPercent:gear.defensePercent+skinBonus.defensePercent+heroCombat.defensePercent,
    seed
  });
  const snapshot={};
  for(const row of selected){
    const key=row.unit_type+"_"+row.tier;
    snapshot[key]={quantity:row.quantity,loss:Number(simulation.losses[key]||0)};
  }
  const snapshotJson=JSON.stringify(snapshot),expectedRows=selected.length;
  // Replay compares requested quantities. The SQL guard compares the full stacks we read.
  const expectedStacksJson=JSON.stringify(Object.fromEntries(
    selected.map(row=>[row.unit_type+"_"+row.tier,{quantity:row.availableQuantity}])
  ));
  const previousBattleToken=battleState?.battle_token??"",battleToken=crypto.randomUUID();
  const troopUpdate=env.DB.prepare("UPDATE army_units SET quantity=quantity-CAST(json_extract((SELECT value FROM json_each(?) WHERE key=army_units.unit_type||'_'||army_units.tier),'$.loss') AS INTEGER) WHERE kingdom_id=? AND quantity>0 AND EXISTS(SELECT 1 FROM json_each(?) AS selected WHERE selected.key=army_units.unit_type||'_'||army_units.tier) AND (SELECT COUNT(*) FROM json_each(?) AS requested JOIN army_units AS current ON current.kingdom_id=? AND current.unit_type||'_'||current.tier=requested.key AND current.quantity=CAST(json_extract(requested.value,'$.quantity') AS INTEGER))=? AND EXISTS(SELECT 1 FROM kingdoms WHERE id=? AND battle_token=?) AND EXISTS(SELECT 1 FROM world_events WHERE id=? AND status='active' AND boss_hp_remaining>0 AND starts_at<=? AND ends_at>?) AND NOT EXISTS(SELECT 1 FROM world_event_attacks WHERE event_id=? AND kingdom_id=? AND request_id=?)")
    .bind(snapshotJson,kingdom.id,snapshotJson,expectedStacksJson,kingdom.id,expectedRows,kingdom.id,battleToken,event.id,instant,instant,event.id,kingdom.id,requestId);
  const statements=[
    // Receipt absence is rechecked inside the batch: a request that read a
    // fresh token after a concurrent duplicate committed must not debit
    // troops or violate the receipt UNIQUE constraint; it replays instead.
    env.DB.prepare("UPDATE kingdoms SET battle_token=? WHERE id=? AND COALESCE(battle_token,'')=COALESCE(?, '') AND NOT EXISTS(SELECT 1 FROM world_event_attacks WHERE event_id=? AND kingdom_id=? AND request_id=?)").bind(battleToken,kingdom.id,previousBattleToken,event.id,kingdom.id,requestId),
    troopUpdate,
    env.DB.prepare("INSERT INTO world_event_attacks(event_id,kingdom_id,request_id,damage,score,troop_losses_json) SELECT ?,?,?,MIN(?,boss_hp_remaining),MIN(?,boss_hp_remaining),? FROM world_events WHERE id=? AND status='active' AND boss_hp_remaining>0 AND starts_at<=? AND ends_at>? AND changes()=? AND EXISTS(SELECT 1 FROM kingdoms WHERE id=? AND battle_token=?)")
      .bind(event.id,kingdom.id,requestId,simulation.damage,simulation.damage,snapshotJson,event.id,instant,instant,expectedRows,kingdom.id,battleToken),
    // changes()=1 ties settlement to the receipt inserted by the previous
    // statement. A concurrent duplicate that lost the token CAS inserts no
    // receipt, so it must not settle the winner's receipt a second time.
    env.DB.prepare("UPDATE world_events SET boss_hp_remaining=MAX(0,boss_hp_remaining-(SELECT damage FROM world_event_attacks WHERE event_id=? AND kingdom_id=? AND request_id=?)),boss_defeated_at=CASE WHEN boss_hp_remaining<=(SELECT damage FROM world_event_attacks WHERE event_id=? AND kingdom_id=? AND request_id=?) THEN COALESCE(boss_defeated_at,?) ELSE boss_defeated_at END WHERE id=? AND changes()=1 AND EXISTS(SELECT 1 FROM world_event_attacks WHERE event_id=? AND kingdom_id=? AND request_id=?)")
      .bind(event.id,kingdom.id,requestId,event.id,kingdom.id,requestId,instant,event.id,event.id,kingdom.id,requestId),
    env.DB.prepare("INSERT INTO world_event_participants(event_id,kingdom_id,score,damage,attacks,troops_lost,first_attack_at,last_attack_at) SELECT ?,?,(SELECT score FROM world_event_attacks WHERE event_id=? AND kingdom_id=? AND request_id=?),(SELECT damage FROM world_event_attacks WHERE event_id=? AND kingdom_id=? AND request_id=?),1,?,?,? WHERE changes()=1 AND EXISTS(SELECT 1 FROM world_event_attacks WHERE event_id=? AND kingdom_id=? AND request_id=?) ON CONFLICT(event_id,kingdom_id) DO UPDATE SET score=score+excluded.score,damage=damage+excluded.damage,attacks=attacks+1,troops_lost=troops_lost+excluded.troops_lost,last_attack_at=excluded.last_attack_at")
      .bind(event.id,kingdom.id,event.id,kingdom.id,requestId,event.id,kingdom.id,requestId,simulation.troopsLost,instant,instant,event.id,kingdom.id,requestId)
  ];
  const result=await env.DB.batch(statements);
  if(!result[2]?.meta?.changes){
    // A concurrent request with the same id may have committed first. Replay
    // its receipt instead of reporting a conflict for an attack that landed.
    const raced=await env.DB.prepare("SELECT damage,score,troop_losses_json FROM world_event_attacks WHERE event_id=? AND kingdom_id=? AND request_id=?")
      .bind(event.id,kingdom.id,requestId).first();
    if(raced){
      const racedSnapshot=JSON.parse(raced.troop_losses_json||"{}");
      if(!sameAngelDeathAttackUnits(racedSnapshot,body.units))
        return json({error:"Este identificador pertence a um ataque anterior com outras tropas. Reenvie a composição original antes de iniciar um novo ataque.",code:"EVENT_ATTACK_PAYLOAD_MISMATCH"},409);
      const losses=Object.fromEntries(Object.entries(racedSnapshot).map(([key,value])=>[key,Number(value?.loss||0)]));
      return json({success:true,duplicate:true,damage:Number(raced.damage||0),score:Number(raced.score||0),losses,troopsLost:Object.values(losses).reduce((sum,value)=>sum+value,0)});
    }
    return json({error:"O exército mudou, o chefe foi derrotado ou outro ataque foi processado. Atualize e tente novamente."},409);
  }
  const [updated,attackRecord]=await Promise.all([
    env.DB.prepare("SELECT boss_hp_remaining FROM world_events WHERE id=?").bind(event.id).first(),
    env.DB.prepare("SELECT damage,score FROM world_event_attacks WHERE event_id=? AND kingdom_id=? AND request_id=?").bind(event.id,kingdom.id,requestId).first()
  ]);
  return json({success:true,damage:Number(attackRecord?.damage||0),score:Number(attackRecord?.score||0),losses:simulation.losses,troopsLost:simulation.troopsLost,lossRatePercent:Math.round(simulation.lossRate*100),bossHpRemaining:Number(updated?.boss_hp_remaining||0),message:"Ataque registrado. As baixas foram aplicadas permanentemente ao exército deste evento."});
}

async function distributeAngelDeathRewards(env,eventId,now=new Date()){
  const participants=await env.DB.prepare(
    "SELECT ranked.kingdom_id,ranked.player_id,ranked.score,ranked.final_rank FROM ("+
    "SELECT ep.kingdom_id,k.player_id,ep.score,ROW_NUMBER() OVER (ORDER BY ep.score DESC,ep.damage DESC,ep.last_attack_at ASC,ep.kingdom_id ASC) AS final_rank "+
    "FROM world_event_participants ep JOIN kingdoms k ON k.id=ep.kingdom_id WHERE ep.event_id=? AND ep.score>0) ranked "+
    "LEFT JOIN world_event_rewards wr ON wr.event_id=? AND wr.kingdom_id=ranked.kingdom_id "+
    "WHERE wr.id IS NULL OR wr.paid_at IS NULL ORDER BY ranked.final_rank LIMIT 10"
  ).bind(eventId,eventId).all();
  const rows=participants.results||[];
  if(rows.length){
    const statements=[];
    for(let index=0;index<rows.length;index++){
      const participant=rows[index],rank=Number(participant.final_rank)||index+1,reward=angelDeathRewardForRank(rank),rewardJson=JSON.stringify(reward);
      statements.push(env.DB.prepare("INSERT OR IGNORE INTO world_event_rewards(event_id,kingdom_id,rank,score,reward_json) VALUES(?,?,?,?,?)").bind(eventId,participant.kingdom_id,rank,participant.score,rewardJson));
      statements.push(env.DB.prepare("UPDATE kingdoms SET food=food+?,wood=wood+?,stone=stone+?,iron=iron+?,gold=gold+?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND changes()>0").bind(reward.food,reward.wood,reward.stone,reward.iron,reward.gold,participant.kingdom_id));
      statements.push(env.DB.prepare("UPDATE players SET gems=gems+? WHERE id=? AND changes()>0").bind(reward.gems,participant.player_id));
      statements.push(env.DB.prepare("INSERT INTO inventory_items(kingdom_id,item_key,quantity) SELECT ?, 'death_essence', ? WHERE changes()>0 ON CONFLICT(kingdom_id,item_key) DO UPDATE SET quantity=quantity+excluded.quantity").bind(participant.kingdom_id,reward.deathEssence));
      statements.push(env.DB.prepare("UPDATE world_event_rewards SET paid_at=? WHERE event_id=? AND kingdom_id=? AND paid_at IS NULL AND changes()>0").bind(now.toISOString(),eventId,participant.kingdom_id));
    }
    await env.DB.batch(statements);
  }
  await env.DB.prepare("UPDATE world_events SET status='completed',rewards_distributed_at=? WHERE id=? AND ends_at<=? AND NOT EXISTS(SELECT 1 FROM world_event_participants ep LEFT JOIN world_event_rewards wr ON wr.event_id=ep.event_id AND wr.kingdom_id=ep.kingdom_id WHERE ep.event_id=? AND ep.score>0 AND (wr.id IS NULL OR wr.paid_at IS NULL))")
    .bind(now.toISOString(),eventId,now.toISOString(),eventId).run();
}

async function processAngelDeathEventLifecycle(env,now=new Date()){
  if(!env.DB)return;
  await ensureAngelDeathWeekend(env,now);
  const due=await env.DB.prepare("SELECT id FROM world_events WHERE event_key=? AND status IN ('scheduled','active') AND ends_at<=? ORDER BY ends_at LIMIT 1")
    .bind(ANGEL_DEATH_EVENT.key,now.toISOString()).all();
  for(const row of due.results||[]){
    try{await distributeAngelDeathRewards(env,row.id,now);}
    catch(error){console.error("angel_death_reward_distribution_failed",row.id,String(error?.message||error));}
  }
}

async function processDueKingdomQueues(env,kingdomId=null){
  if(!env.DB)return;
  const now=new Date().toISOString();
  const query=kingdomId
    ? env.DB.prepare("SELECT * FROM kingdom_queues WHERE kingdom_id=? AND status='running' AND completes_at<=? ORDER BY completes_at,id LIMIT 25").bind(kingdomId,now)
    : env.DB.prepare("SELECT * FROM kingdom_queues WHERE status='running' AND completes_at<=? ORDER BY completes_at,id LIMIT 3").bind(now);
  const due=await query.all();
  for(const queue of due.results||[]){
    const completionToken=crypto.randomUUID(),completedAt=new Date().toISOString();
    const eligible="((queue_type='construction' AND EXISTS(SELECT 1 FROM kingdom_buildings b WHERE b.kingdom_id=kingdom_queues.kingdom_id AND b.building_type=kingdom_queues.target_key AND b.level=kingdom_queues.from_level)) OR (queue_type='research' AND COALESCE((SELECT r.level FROM research r WHERE r.kingdom_id=kingdom_queues.kingdom_id AND r.research_key=kingdom_queues.target_key),0)=kingdom_queues.from_level) OR queue_type='training')";
    const statements=[env.DB.prepare("UPDATE kingdom_queues SET status='completed',completed_at=?,completion_token=? WHERE id=? AND status='running' AND completes_at<=? AND "+eligible)
      .bind(completedAt,completionToken,queue.id,now)];
    const guard="EXISTS(SELECT 1 FROM kingdom_queues WHERE id=? AND status='completed' AND completion_token=?)";
    if(queue.queue_type==="construction"){
      statements.push(env.DB.prepare("UPDATE kingdom_buildings SET level=?,upgraded_at=? WHERE kingdom_id=? AND building_type=? AND level=? AND "+guard)
        .bind(queue.to_level,completedAt,queue.kingdom_id,queue.target_key,queue.from_level,queue.id,completionToken));
      if(queue.target_key==="castle"){
        statements.push(env.DB.prepare("UPDATE kingdoms SET castle_level=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND "+guard)
          .bind(queue.to_level,queue.kingdom_id,queue.id,completionToken));
        statements.push(env.DB.prepare("UPDATE world_territories SET level=?,name=(SELECT 'Castelo de '||kingdom_name FROM kingdoms WHERE id=?) WHERE territory_key=? AND "+guard)
          .bind(queue.to_level,queue.kingdom_id,"kingdom_castle_"+queue.kingdom_id,queue.id,completionToken));
      }
    }else if(queue.queue_type==="training"){
      if(String(queue.target_key||"").startsWith("evolve:")){
        const parsed=parseEvolutionQueueKey(queue.target_key);
        if(parsed){
          statements.push(env.DB.prepare("UPDATE army_units SET quantity=quantity-? WHERE kingdom_id=? AND unit_type=? AND tier=? AND quantity>=? AND "+guard)
            .bind(queue.quantity,queue.kingdom_id,parsed.unitType,parsed.fromTier,queue.quantity,queue.id,completionToken));
          statements.push(env.DB.prepare("INSERT INTO army_units(kingdom_id,unit_type,tier,quantity) SELECT ?,?,?,? WHERE "+guard+" ON CONFLICT(kingdom_id,unit_type,tier) DO UPDATE SET quantity=quantity+excluded.quantity")
            .bind(queue.kingdom_id,parsed.unitType,parsed.toTier,queue.quantity,queue.id,completionToken));
        }
      }else{
        statements.push(env.DB.prepare("INSERT INTO army_units(kingdom_id,unit_type,tier,quantity) SELECT ?,?,1,? WHERE "+guard+" ON CONFLICT(kingdom_id,unit_type,tier) DO UPDATE SET quantity=quantity+excluded.quantity")
          .bind(queue.kingdom_id,queue.target_key,queue.quantity,queue.id,completionToken));
      }
    }else if(queue.queue_type==="research"){
      statements.push(env.DB.prepare("INSERT INTO research(kingdom_id,research_key,level,completed_at) SELECT ?,?,?,? WHERE "+guard+" ON CONFLICT(kingdom_id,research_key) DO UPDATE SET level=excluded.level,completed_at=excluded.completed_at")
        .bind(queue.kingdom_id,queue.target_key,queue.to_level,completedAt,queue.id,completionToken));
    }
    if(queue.reward_item){
      statements.push(env.DB.prepare("INSERT INTO inventory_items(kingdom_id,item_key,quantity) SELECT ?,?,1 WHERE "+guard+" ON CONFLICT(kingdom_id,item_key) DO UPDATE SET quantity=quantity+1")
        .bind(queue.kingdom_id,queue.reward_item,queue.id,completionToken));
    }
    const isEvolve=queue.queue_type==="training"&&String(queue.target_key||"").startsWith("evolve:");
    const eventType=queue.queue_type==="construction"?"building_upgraded":queue.queue_type==="training"?(isEvolve?"troops_evolved":"troops_trained"):"research_upgraded";
    const eventPayload=queue.queue_type==="construction"
      ? {building:queue.target_key,level:queue.to_level,queueId:queue.id}
      : queue.queue_type==="training"
        ? isEvolve
          ? {unit:parseEvolutionQueueKey(queue.target_key).unitType,fromTier:parseEvolutionQueueKey(queue.target_key).fromTier,toTier:parseEvolutionQueueKey(queue.target_key).toTier,quantity:queue.quantity,queueId:queue.id}
          : {unit:queue.target_key,quantity:queue.quantity,queueId:queue.id}
        : {research:queue.target_key,level:queue.to_level,queueId:queue.id};
    statements.push(env.DB.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE "+guard)
      .bind(queue.kingdom_id,eventType,JSON.stringify(eventPayload),queue.id,completionToken));
    statements.push(env.DB.prepare("INSERT INTO action_logs(kingdom_id,player_id,action_type,details_json) SELECT ?,NULL,?,? WHERE "+guard)
      .bind(queue.kingdom_id,queue.queue_type+"_completed",JSON.stringify(eventPayload),queue.id,completionToken));
    if(advanced4xEnabled(env))statements.push(...progressionQueueStatements(env,{...queue,completionToken},guard));
    try{
      await env.DB.batch(statements);
      if(queue.queue_type==="construction")await recalculateKingdomStats(env,queue.kingdom_id);
      await recalculateKingdomPower(env,queue.kingdom_id);
    }catch(error){
      console.error("kingdom_queue_completion_failed",queue.id,String(error?.message||error));
    }
  }
}

async function processDueMarches(env){
  if(!env.DB)return;
  return resolveDueMarchKingdoms({
    db:env.DB,
    now:new Date().toISOString(),
    persistentRetry:(env.ENVIRONMENT==="preview"||env.ENVIRONMENT==="beta")&&env.MARCH_SCHEDULER_RETRY_ENABLED==="true",
    resolveKingdom:(kingdomId,limit)=>processMarches(env,kingdomId,limit),
    onFailure:(kingdomId,error)=>console.error(
      "scheduled_march_resolution_failed",kingdomId,String(error?.message||error))
  });
}

export default {
 async scheduled(controller,env){
  if(betaMaintenanceEnabled(env))return;
  if(deploymentMaintenanceEnabled(env))return;
  try{await processDueKingdomQueues(env);}
  catch(error){console.error("scheduled_kingdom_queue_resolution_failed",String(error?.message||error));}
  try{
    const scheduledAt=controller?.scheduledTime?new Date(controller.scheduledTime):new Date();
    const rewardResult=await distributeValhallaDailyRunes(env,scheduledAt);
    if(rewardResult.granted>0)console.log("valhalla_daily_runes_distributed",rewardResult);
  }catch(error){console.error("scheduled_valhalla_runes_failed",String(error?.message||error));}
  try{await processDueMarches(env);}
  catch(error){console.error("scheduled_marches_failed",String(error?.message||error));}
  try{await processDueRallies(env);}
  catch(error){console.error("scheduled_rally_resolution_failed",String(error?.message||error));}
  if(expeditionAccountingEnabled(env)){
    try{
      const progress=await reconcileDueResourceExpeditions(env.DB,{settleLoaded:loadedSettlementForEnvironment(env)});
      if(progress.arrivals||progress.completed||progress.recovered)await notifyWorldChanged(env);
      if(progress.errors||progress.deferred)console.warn("scheduled_expedition_deferred",progress.errors,progress.deferred);
    }catch(error){console.error("scheduled_expedition_resolution_failed",String(error?.message||error));}
  }
  try{await processAngelDeathEventLifecycle(env);}
  catch(error){console.error("angel_death_event_scheduler_failed",String(error?.message||error));}
  try{await env.DB.prepare("DELETE FROM api_rate_limits WHERE rate_key IN (SELECT rate_key FROM api_rate_limits WHERE expires_at<=? ORDER BY expires_at LIMIT 100)").bind(Math.floor(Date.now()/1000)).run();}
  catch(error){console.error("scheduled_rate_limit_cleanup_failed",String(error?.message||error));}
  try{await env.DB.prepare("UPDATE battle_reports SET replay_json='{}',battle_log='[]' WHERE id IN (SELECT id FROM battle_reports WHERE replay_expires_at>0 AND replay_expires_at<=? AND (replay_json<>'{}' OR battle_log<>'[]') ORDER BY replay_expires_at,id LIMIT 25)").bind(Math.floor(Date.now()/1000)).run();}
  catch(error){console.error("scheduled_battle_replay_expiry_failed",String(error?.message||error));}
  // Beta cron must not send real queued mail unless independently approved.
  if(env.ENVIRONMENT!=="beta" || env.BETA_EMAIL_DELIVERY_APPROVED==="true"){
    try{await processEmailQueue(env,1);}
    catch(error){console.error("scheduled_email_queue_failed",String(error?.message||error));}
  }
 },
 async fetch(request,env,execution){
  // A manutenção fecha o despacho antes de qualquer escrita ou medição: o
  // portão vive também aqui (e não só em handleFetch) para o despacho real
  // continuar testável sem executar o código do jogo.
  const maintenanceResponse=betaMaintenanceResponse(request,env)||deploymentMaintenanceResponse(request,env);
  if(maintenanceResponse)return maintenanceResponse;
  const startedAt=Date.now();
  const url=new URL(request.url);
  const routeKey=`${request.method} ${url.pathname}`;
  try{
   const response=await handleFetch(request,env,execution);
   recordRouteLatency(routeKey,Date.now()-startedAt);
   return response;
  }catch(error){
   recordRouteLatency(routeKey,Date.now()-startedAt);
   throw error;
  }
 }
};
async function handleFetch(request,env,execution){
  const maintenanceResponse=betaMaintenanceResponse(request,env)||deploymentMaintenanceResponse(request,env);
  if(maintenanceResponse)return maintenanceResponse;
  if(request.method==="OPTIONS")return new Response(null,{status:204});
  const url=new URL(request.url);
  const betaGateResponse=await betaAccessGuard(request,env);
  if(betaGateResponse)return betaGateResponse;
  if(url.pathname==="/api/realtime/eldoria/ticket"){
    if(request.method!=="POST")return json({error:"Método não permitido."},405);
    if(!env.ELDORIA_ROOM)return json({error:"Sala realtime ainda não implantada."},503);
    if(!env.DB||!env.SESSION_SECRET)return json({error:"Autenticação temporariamente indisponível.",code:"AUTH_UNAVAILABLE"},503,{"Retry-After":"15"});
    let playerId;
    try{playerId=await gameIdentity(request,env);}
    catch{return json({error:"Autenticação temporariamente indisponível.",code:"AUTH_UNAVAILABLE"},503,{"Retry-After":"15"});}
    if(!playerId)return json({error:"Sessão do jogador inválida.",code:"INVALID_SESSION"},401);
    const limited=await rateLimitDecision(env,"eldoria-realtime-ticket",playerId,20,60);
    if(limited)return limited;
    // Legacy WebViews omit this opt-in header and stay in the original room.
    const shard=request.headers.get("X-COI-Shard-Support")==="1"?shardForPlayerId(playerId):null;
    const roomId=env.ELDORIA_ROOM.idFromName(roomNameForShard(shard));
    const headers=new Headers();
    headers.set("X-COI-Player-Id",playerId);
    const response=await env.ELDORIA_ROOM.get(roomId).fetch(new Request("https://eldoria.internal/ticket",{method:"POST",headers}));
    if(shard===null||response.status!==201)return response;
    const issued=await response.json();
    return json({...issued,room:shard},201);
  }
  if(url.pathname==="/api/realtime/eldoria"){
    if(request.method!=="GET")return json({error:"Método não permitido."},405);
    if(!env.ELDORIA_ROOM)return json({error:"Sala realtime ainda não implantada."},503);
    if(request.headers.get("Upgrade")?.toLowerCase()!=="websocket")return json({error:"Conexão WebSocket necessária."},426);
    // Browser WebSocket cannot set Authorization. A one-use ticket is obtained
    // through the authenticated POST endpoint and presented as a subprotocol.
    const offeredProtocols=String(request.headers.get("Sec-WebSocket-Protocol")||"").split(",").map(value=>value.trim()).filter(Boolean);
    const ticketProtocol=offeredProtocols.find(value=>value.startsWith("coi-ticket."));
    if(!offeredProtocols.includes("coi-eldoria")||!ticketProtocol)return json({error:"Ticket realtime ausente ou inválido."},401);
    const ticket=ticketProtocol.slice("coi-ticket.".length);
    if(!/^[a-f0-9-]{72}$/i.test(ticket))return json({error:"Ticket realtime inválido."},401);
    const headers=new Headers(request.headers);
    headers.set("X-COI-Realtime-Ticket",ticket);
    if(url.searchParams.getAll("room").length>1)return json({error:"Sala realtime ambígua."},400);
    let shard;
    try{shard=parseRealtimeShard(url.searchParams.get("room"));}
    catch{return json({error:"Sala realtime inválida."},400);}
    const roomId=env.ELDORIA_ROOM.idFromName(roomNameForShard(shard));
    return await env.ELDORIA_ROOM.get(roomId).fetch(new Request(request,{headers}));
  }
  if(url.pathname==="/api/email/verify"&&request.method==="GET")return await verifyEmailToken(env,url.searchParams.get("token"));
  // Documentos internos nunca são públicos: /docs/* não existe para o jogador.
  if(url.pathname==="/docs"||url.pathname.startsWith("/docs/"))return new Response("Not Found",{status:404});
  if(!url.pathname.startsWith("/api/")){
    const asset=await env.ASSETS.fetch(request);
    if(env.ENVIRONMENT!=="beta")return asset;
    // Prevent caching protected beta pages in browsers and shared proxies.
    const headers=new Headers(asset.headers);
    headers.set("Cache-Control","private, no-store");
    headers.set("Referrer-Policy","no-referrer");
    headers.set("X-Content-Type-Options","nosniff");
    headers.set("X-Frame-Options","DENY");
    return new Response(asset.body,{status:asset.status,statusText:asset.statusText,headers});
  }
  if(url.pathname==="/api/admin/health"){
    if(request.method!=="GET")return json({error:"Método não permitido."},405);
    const auth=request.headers.get("Authorization")||"",token=auth.startsWith("Bearer ")?auth.slice(7):"";
    const payload=env.SESSION_SECRET?await verify(token,env.SESSION_SECRET):false;
    if(!payload||payload.scope!=="admin"||payload.sub!=="admin")return json({error:"Sessão administrativa inválida ou expirada."},401);
    return json({hasDB:Boolean(env.DB),hasADMIN_EMAIL:Boolean(env.ADMIN_EMAIL),hasADMIN_PASSWORD:Boolean(env.ADMIN_PASSWORD),hasSESSION_SECRET:Boolean(env.SESSION_SECRET),hasMP_ACCESS_TOKEN:Boolean(env.MP_ACCESS_TOKEN),hasMP_WEBHOOK_SECRET:Boolean(env.MP_WEBHOOK_SECRET),hasMercadoPagoAutomaticCheckout:env.COMMERCIAL_SALES_ENABLED==="true"&&env.MP_PAYMENTS_ENABLED==="true"&&Boolean(env.MP_ACCESS_TOKEN&&env.MP_WEBHOOK_SECRET),hasEmailProvider:Boolean(env.RESEND_API_KEY&&env.EMAIL_FROM&&env.FRONTEND_URL),hasResendApiKey:Boolean(env.RESEND_API_KEY),hasEmailFrom:Boolean(env.EMAIL_FROM),hasFrontendUrl:Boolean(env.FRONTEND_URL)});
  }
  if(url.pathname==="/api/metrics"&&request.method==="GET"){
    return json({ok:true,routes:routeMetricsSnapshot()});
  }
  if(url.pathname==="/api/health"&&request.method==="GET"){
    const checks={database:false,session:Boolean(env.SESSION_SECRET),schema:false};
    const requireExpeditionSchema=expeditionAccountingEnabled(env);
    const requireOverflowSchema=expeditionOverflowAccessEnabled(env);
    if(requireOverflowSchema)checks.overflowSchema=false;
    if(env.ENVIRONMENT==="beta"||requireExpeditionSchema)checks.expeditionSchema=false;
    const requiredTables=["players","player_accounts","google_account_links","google_auth_challenges","mercadopago_orders","kingdoms","kingdom_buildings","army_units","heroes","dragons","kingdom_dragons","kingdom_mailbox","master_bonus_claims","resource_ledger","world_territories","marches","research","battle_reports","inventory_items","kingdom_events","alliances","alliance_members","alliance_invites","alliance_chat","alliance_wars","kingdom_equipment","api_rate_limits","purchase_requests","game_search_documents","game_search_fts","game_search_substring_fts","player_nicknames","game_player_search_fts","game_player_substring_fts","world_events","world_event_participants","world_event_attacks","world_event_rewards","hero_summon_requests","realm_openings","realm_thrones","throne_assaults","kingdom_queues","email_templates","player_email_contacts","email_queue","email_history","analytics_events","feedback","beta_signups","daily_reward_claims","onboarding_bonus_claims","support_orders","referral_tracking","game_config","valhalla_troop_catalog","valhalla_hero_catalog","valhalla_catalog","valhalla_troops","valhalla_rune_ledger","valhalla_purchases","valhalla_buffs","valhalla_daily_rewards","valhalla_wild_hunt","valhalla_wild_hunt_attacks","valhalla_leaderboard","valhalla_rewards_claimed","resource_nodes","rallies","rally_reinforcements","kingdom_tech","tech_catalog","pet_catalog","kingdom_pets","kingdom_pet_feed_requests"];
    requiredTables.push("equipment_fragments");
    if(specialCityEnabled(env))requiredTables.push("city_special_buildings");
    if(env.ENVIRONMENT==="beta")requiredTables.push("beta_invites","beta_access_sessions","beta_redeem_attempts");
    if(monsterHuntAccountingEnabled(env))requiredTables.push("world_monsters","monster_hunt_progress","monster_hunt_marches");
    else if(canonicalWorldEnabled(env))requiredTables.push("world_monsters");
    if(requireExpeditionSchema)requiredTables.push("resource_expeditions");
    if(requireOverflowSchema)requiredTables.push("resource_expedition_overflow","resource_expedition_overflow_claims");
    // Every enabled 4X environment must fail readiness until migration 0041 exists.
    if(advanced4xEnabled(env))requiredTables.push("intermediate_resources","city_defenses","kingdom_progression","progression_xp_ledger");
    let missingTables=[...requiredTables];
    // Invitation quotas rely on this trigger; table presence alone is not readiness.
    let missingTriggers=env.ENVIRONMENT==="beta"?["beta_claim_invite_for_session"]:[];
    if(env.DB){
      try{
        await env.DB.prepare("SELECT 1 AS ready").first();
        checks.database=true;
        const rows=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
        const existing=new Set((rows.results||[]).map(row=>row.name));
        missingTables=requiredTables.filter(name=>!existing.has(name));
        if(env.ENVIRONMENT==="beta"){
          const triggerRows=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='trigger' AND name='beta_claim_invite_for_session'").all();
          const existingTriggers=new Set((triggerRows.results||[]).map(row=>row.name));
          missingTriggers=missingTriggers.filter(name=>!existingTriggers.has(name));
        }
        if((env.ENVIRONMENT==="beta"||requireExpeditionSchema)&&existing.has("resource_expeditions")){
          checks.expeditionSchema=await inspectExpeditionSchema(env.DB);
        }
        if(requireOverflowSchema){
          checks.overflowSchema=await inspectExpeditionOverflowSchema(env.DB);
        }
        // 0046 must be present before individual dragon queries are accepted.
        await env.DB.prepare("SELECT level,experience,bond FROM kingdom_dragons LIMIT 0").all();
        checks.schema=missingTables.length===0&&missingTriggers.length===0&&(!requireExpeditionSchema||checks.expeditionSchema===true)&&(!requireOverflowSchema||checks.overflowSchema===true);
      }catch(error){
        console.error("health_check_failed",String(error?.message||error));
      }
    }
    const ready=checks.database&&checks.session&&checks.schema;
    // Contrato de lançamento: o APK só pode ser publicado após esta versão de Eldoria estar ativa.
    // O Worker antigo não expõe o marcador e não deve passar no gate de release.
    return json({ok:ready,status:ready?"ready":"not_ready",checks,missingTables,...(env.ENVIRONMENT==="beta"?{missingTriggers,maintenance:betaMaintenanceEnabled(env)}:{}),...(env.ENVIRONMENT==="production"||env.ENVIRONMENT==="preview"?{maintenance:deploymentMaintenanceEnabled(env)}:{}),androidApiContract:"eldoria-android-v1",releaseSha:typeof env.ELDORIA_RELEASE_SHA==="string"&&/^[a-f0-9]{40}$/.test(env.ELDORIA_RELEASE_SHA)?env.ELDORIA_RELEASE_SHA:null,capacitySyntheticEnabled:capacitySyntheticConfigured(env),commercialReadiness:{salesDisabled:env.COMMERCIAL_SALES_ENABLED==="false",mercadoPagoDisabled:env.MP_PAYMENTS_ENABLED==="false",nubankPixDisabled:env.NUBANK_PIX_ENABLED==="false"},gameplayReadiness:{advanced4x:advanced4xEnabled(env),canonicalWorld:canonicalWorldEnabled(env),specialCity:specialCityEnabled(env),expeditionAccounting:expeditionAccountingEnabled(env),expeditionDispatch:expeditionDispatchEnabled(env),expeditionOverflow:ready&&expeditionOverflowAccessEnabled(env)&&expeditionOverflowSettlementEnabled(env)&&checks.overflowSchema===true,monsterHunts:ready&&worldMonstersEnabled(env),worldInvalidation:worldInvalidationEnabled(env)&&Boolean(env.ELDORIA_ROOM)}},ready?200:503);
  }
  // Contadores publicos verificaveis nao devem depender de tabelas comerciais opcionais.
  // As consultas de contadores são SELECTs; o limitador de taxa existente pode persistir seu estado.
  // Não aplica migrations e nunca inventa valores de apoio.
  if(url.pathname==="/api/public/stats"){
    if(request.method!=="GET")return json({error:"Método não permitido."},405);
    if(!env.DB)return json({error:"Estatísticas temporariamente indisponíveis."},503);
    const limited=await rateLimitDecision(env,"public-stats-ip",request.headers.get("CF-Connecting-IP")||"unknown",60,60);
    if(limited)return limited;
    try{
      const catalog=await env.DB.prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('players','battle_reports','alliances','purchase_requests','support_orders')"
      ).all();
      const tables=new Set((catalog.results||[]).map(item=>String(item.name)));
      if(!["players","battle_reports","alliances"].every(name=>tables.has(name))){
        return json({error:"Estatísticas temporariamente indisponíveis."},503);
      }
      const statements=[
        env.DB.prepare("SELECT COUNT(*) AS total FROM players"),
        env.DB.prepare("SELECT COUNT(*) AS total FROM battle_reports WHERE created_at>=datetime('now','-1 day')"),
        env.DB.prepare("SELECT COUNT(*) AS total FROM alliances")
      ];
      const packageIndex=tables.has("purchase_requests")?statements.push(
        env.DB.prepare("SELECT COALESCE(ROUND(SUM(price_brl*100)),0) AS total_cents FROM purchase_requests WHERE status='approved' AND product_kind='vip_package' AND product_name IN ('Apoio Escudeiro','Apoio Cavaleiro','Apoio Senhor Feudal')")
      )-1:-1;
      const voluntaryIndex=tables.has("support_orders")?statements.push(
        env.DB.prepare("SELECT COALESCE(SUM(amount_cents),0) AS total_cents FROM support_orders WHERE status='approved'")
      )-1:-1;
      const results=await env.DB.batch(statements);
      const supportVerified=packageIndex>=0&&voluntaryIndex>=0;
      const packages=supportVerified?Number(results[packageIndex]?.results?.[0]?.total_cents||0):null;
      const voluntary=supportVerified?Number(results[voluntaryIndex]?.results?.[0]?.total_cents||0):null;
      const headers={"Access-Control-Allow-Origin":"https://clash-of-izzy-portal.jorgepereiragha.workers.dev","Vary":"Origin","Cache-Control":"public, max-age=60"};
      return json({
        totalPlayers:Number(results[0]?.results?.[0]?.total||0),
        battles24h:Number(results[1]?.results?.[0]?.total||0),
        totalAlliances:Number(results[2]?.results?.[0]?.total||0),
        supportTotalCents:supportVerified?packages+voluntary:null,
        supportPackagesTotalCents:packages,
        supportVoluntaryTotalCents:voluntary,
        supportVerified,verified:true
      },200,headers);
    }catch(error){
      console.error("public_stats_failed",String(error?.message||error));
      return json({error:"Estatísticas temporariamente indisponíveis."},503);
    }
  }
  if(url.pathname==="/api/vip-showcase"){
    if(request.method!=="GET")return json({error:"Método não permitido."},405);
    const limited=await rateLimitDecision(env,"vip-showcase-ip",request.headers.get("CF-Connecting-IP")||"unknown",60,60);
    if(limited)return limited;
    // Vitrine completa somente leitura (arte, % e preço proposta); o
    // catálogo segue módulo do servidor, nunca asset público, e nenhuma
    // compra é possível: purchaseAvailable é forçado false aqui.
    return json({...vipShowcase(),vipSvip:getVipSvipState(),purchaseAvailable:false});
  }
  if(!env.DB)return json({error:"Banco D1 não vinculado ao Worker."},503);
  if(url.pathname.startsWith("/api/account/"))return await handlePlayerAccountRoute(request,env,{json,readBody,gameIdentity,rateLimitDecision,execution,verify});
  // Fail closed for NEW sales; existing signed provider webhooks still reconcile.
  if(env.COMMERCIAL_SALES_ENABLED!=="true"){
    if(url.pathname==="/api/store/payment-methods"&&request.method==="GET")
      return json({mercadoPago:false,nubankPix:false});
    if(request.method==="POST"&&["/api/store/purchase-request","/api/store/checkout","/api/store/pix-instructions","/api/support/checkout"].includes(url.pathname))
      return json({error:"Vendas temporariamente desativadas.",code:"COMMERCIAL_SALES_DISABLED"},503);
  }
  if(request.method==="POST"&&["/api/store/checkout","/api/support/checkout"].includes(url.pathname)&&env.MP_PAYMENTS_ENABLED!=="true")
    return json({error:"Mercado Pago ainda não habilitado.",code:"MP_NOT_CONFIGURED"},503);
  const mpRouteResponse=await handleMercadoPagoRoute(request,env,{json,readBody,gameIdentity,rateLimitDecision});
  if(mpRouteResponse)return mpRouteResponse;
  if(url.pathname==="/api/support/checkout")return await createSupportCheckout(request,env,{json,readBody,gameIdentity,rateLimitDecision});
   if(url.pathname==="/api/config/valhalla"&&request.method==="GET")return await handleValhallaConfig(request,env);
  if(url.pathname==="/api/beta/signup"&&request.method==="POST"){
    const ip=request.headers.get("CF-Connecting-IP")||"unknown";
    const limited=await rateLimitDecision(env,"beta-signup-ip",ip,5,3600);
    if(limited)return limited;
    const body=await readBody(request,4096);
    if(body.__bodyError)return json({error:"Inscrição inválida."},body.__bodyError==="payload_too_large"?413:400);
    const email=String(body.email||"").trim().toLowerCase();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/u.test(email)||email.length>254)return json({error:"Informe um e-mail válido."},400);
    if(body.consent!==true)return json({error:"É necessário consentir com o recebimento de convites e atualizações do beta."},400);
    try{
      const inserted=await env.DB.prepare("INSERT INTO beta_signups(email,consent_at,consent_version) VALUES(?,CURRENT_TIMESTAMP,'beta-2026-11')")
        .bind(email).run();
      if(!inserted.meta?.changes)return json({error:"Este e-mail já está inscrito."},409);
      return json({success:true,message:"Inscrição confirmada. Você receberá atualizações sobre o beta."},201);
    }catch(error){
      if(String(error?.message||error).includes("UNIQUE"))return json({error:"Este e-mail já está inscrito."},409);
      console.error("beta_signup_failed",String(error?.message||error));
      return json({error:"Não foi possível concluir a inscrição."},500);
    }
  }
  if(url.pathname==="/api/throne/status"&&request.method==="GET"){
     if(url.searchParams.getAll("realm").length!==1)return json({error:"Selecione um único mapa."},400);
     const realmId=Number(url.searchParams.get("realm"));
     if(!Number.isSafeInteger(realmId)||realmId<1||realmId>(canonicalWorldEnabled(env)?1:3))return json({error:"Mapa inválido."},400);
     const limited=await rateLimitDecision(env,"throne-status-ip",request.headers.get("CF-Connecting-IP")||"unknown",40,60);
     if(limited)return limited;
     const result=await getThroneStatus(env,realmId);
     return result?json(result.public):json({error:"Trono bloqueado: mapa ainda não aberto."},404);
   }
   if(url.pathname==="/api/realms/status"&&request.method==="GET"){
     const limited=await rateLimitDecision(env,"realms-status-ip",request.headers.get("CF-Connecting-IP")||"unknown",30,60);
     if(limited)return limited;
     const [population,opened,counts]=await Promise.all([
       env.DB.prepare("SELECT COUNT(*) AS total FROM kingdoms").first(),
       env.DB.prepare("SELECT realm_id FROM realm_openings ORDER BY realm_id").all(),
       env.DB.prepare("SELECT map_region,COUNT(*) AS total FROM kingdoms GROUP BY map_region").all()
     ]);
     const perRealm=Object.fromEntries((counts.results||[]).map(row=>[row.map_region,Number(row.total)||0]));
     const openedIds=(opened.results||[]).map(row=>row.realm_id);
     if(canonicalWorldEnabled(env)&&(openedIds.some(id=>Number(id)!==1)||Object.keys(perRealm).some(id=>Number(id)!==1&&perRealm[id]>0)))return json({error:"Mapa canônico requer reconciliação de regiões legadas.",code:"CANONICAL_REALM_RECONCILIATION_REQUIRED"},503);
     return json(realmStatusView(Number(population?.total)||0,openedIds,perRealm,null,canonicalWorldEnabled(env)));
   }
   if(url.pathname==="/api/store/catalog"&&request.method==="GET"){
    try{
      const ip=request.headers.get("CF-Connecting-IP")||"unknown";
      const limited=await rateLimitDecision(env,"store-catalog-ip",ip,60,60);
      if(limited)return limited;
      const levelPackPlayerId=env.LEVEL_PACKS_PUBLIC_ENABLED==="true"?null:request.headers.get("Authorization")?await gameIdentity(request,env):null;
      const levelPacksVisible=levelPacksEnabledForPlayer(env,levelPackPlayerId);
      const [skins,packages]=await Promise.all([
        env.DB.prepare(`SELECT id,name,price_brl,attack_bonus_percent,defense_bonus_percent FROM skins WHERE name IN (${PAID_SKIN_NAME_PLACEHOLDERS})`).bind(...PAID_CASTLE_SKIN_NAMES).all(),
        env.DB.prepare("SELECT id,name,price_brl,gems FROM vip_packages ORDER BY price_brl,name").all()
      ]);
      return json({skins:skins.results||[],packages:(packages.results||[]).filter(item=>(item.name!==MASTER_PACK_NAME||env.MASTER_PACK_ENABLED==="true")&&(!getLevelPackByName(item.name)||levelPacksVisible)).map(item=>{const levelPack=getLevelPackByName(item.name);return levelPack?{...item,levelPack:publicLevelPack(levelPack,env)}:item.name===MASTER_PACK_NAME?{...item,bonus:MASTER_PACK_BONUSES,oneTime:true}:isDailyPackage(item.name)?{...item,dailyLimitHours:DAILY_PACKAGE_COOLDOWN_HOURS}:item;}),skin_edition:"initial",skin_limit:INITIAL_PAID_SKIN_LIMIT,whatsapp:"+5547996531437"});
    }catch(e){return json({error:"Catálogo indisponível no momento."},503)}
  }
  // Promoção Loja VIP 50% (migração 0061): devolve a promoção ativa + os
  // itens com preço de exibição. O preço COBRADO é sempre resolvido no
  // servidor no purchase-request e congelado no price_snapshot — o que o
  // cliente exibe nunca decide o valor. Sem promoção ativa: {promo:null}.
  if(url.pathname==="/api/store/promo"&&request.method==="GET"){
    let active=null;
    try{
      const row=await env.DB.prepare("SELECT id,name,discount_pct,starts_at,ends_at FROM vip_promotions WHERE status='ativa' ORDER BY starts_at DESC LIMIT 1").first();
      if(row){
        const now=Date.now();
        if(now>=Date.parse(row.starts_at)&&now<=Date.parse(row.ends_at))
          active={id:row.id,name:row.name,discountPct:Number(row.discount_pct),startsAt:row.starts_at,endsAt:row.ends_at};
      }
    }catch{}
    if(!active)return json({promo:null});
    const items=[];
    for(const list of Object.values(PROMO_CONFIG.items)){
      for(const it of list){
        const quote=resolveVipPrice(PROMO_CONFIG,it.key,Date.now());
        items.push({key:it.key,name:it.name,currency:quote.currency,basePrice:quote.basePrice,price:quote.price,promoActive:quote.promoActive});
      }
    }
    return json({promo:{...active,items}});
  }
  if(url.pathname==="/api/game/start"&&request.method==="POST"){
    if(!env.SESSION_SECRET)return json({error:"SESSION_SECRET não configurado no Worker."},503);
    try{
      // Existing verified sessions are not new account creation. Rate-limit
      // resumes by player, not by shared NAT/proxy IP, to avoid locking out
      // established kingdoms when other devices exhaust the guest quota.
      const authorization=request.headers.get("Authorization")||"";
      const existingPlayerId=authorization?await gameIdentity(request,env):null;
      // Never create a fresh guest realm when the caller intended to resume
      // one with an expired, revoked or malformed session.
      if(authorization&&!existingPlayerId)return json({error:"Sessão inválida ou expirada. Entre na sua conta para recuperar o reino.",code:"GAME_SESSION_INVALID"},401);
      if(existingPlayerId){
        const existingKingdom=await env.DB.prepare("SELECT 1 FROM players p JOIN kingdoms k ON k.player_id=p.id WHERE p.player_id=?").bind(existingPlayerId).first();
        if(!existingKingdom)return json({error:"O reino vinculado à sessão não foi encontrado. Entre em contato com o suporte.",code:"GAME_REALM_MISSING"},404);
        if(existingKingdom){
          const resumedLimit=await rateLimitDecision(env,"game-resume-player",existingPlayerId,120,3600);
          if(resumedLimit)return resumedLimit;
          // Match gameIdentity(): password accounts take precedence, but Google-only
          // kingdoms must also keep the account version claim on renewed tokens.
          const sessionVersion=await sessionVersionForPlayer(env,existingPlayerId);
          const payload={sub:existingPlayerId,scope:"game",exp:Math.floor(Date.now()/1000)+60*60*24*365};
          if(sessionVersion!==undefined)payload.av=Number(sessionVersion);
          const token=await sign(payload,env.SESSION_SECRET);
          return json({token,state:await gameState(env,existingPlayerId),referral_recorded:false,resumed:true},200);
        }
      }
      // Only unauthenticated/new-realm creation consumes the shared IP quota.
      // An authorized synthetic capacity run (isolated beta only, payments
      // disabled, exact run secret) uses a bounded per-run quota instead:
      // 20/hour/IP would make the 900 CCU proof impossible by construction.
      const capacityRun=capacitySyntheticRun(request,env);
      const ip=request.headers.get("CF-Connecting-IP")||"unknown";
      const limited=capacityRun
        ?await rateLimitDecision(env,"capacity-start-run",capacityRun.runId,CAPACITY_START_LIMIT_PER_HOUR,3600)
        :await rateLimitDecision(env,"game-start-ip",ip,20,3600);
      if(limited)return limited;
      const startBody=await readBody(request,4096);
      if(startBody.__bodyError)return json({error:"Solicitação de criação de reino inválida."},startBody.__bodyError==="payload_too_large"?413:400);
      const playerId="izzy_"+crypto.randomUUID().replace(/-/g,"");
      await ensureKingdom(env,playerId);
      if(capacityRun){
        // Marker for the SQL receipt: synthetic accounts are countable and
        // removable by run id, never mixed with real beta players.
        await env.DB.prepare(
          "INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) "+
          "SELECT k.id,?,? FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?"
        ).bind(CAPACITY_SYNTHETIC_EVENT,JSON.stringify({runId:capacityRun.runId,generatorId:capacityRun.generatorId}),playerId).run();
      }
      let referralRecorded=false;
      const referrerCode=String(startBody.referrer_code||"").trim();
      if(/^izzy_[a-f0-9]{32}$/.test(referrerCode)&&referrerCode!==playerId){
        try{
          const tracked=await env.DB.prepare(
            "INSERT OR IGNORE INTO referral_tracking(referrer_player_id,referred_player_id) " +
            "SELECT referrer.id,referred.id FROM players referrer " +
            "JOIN players referred ON referred.player_id=? " +
            "WHERE referrer.player_id=? AND referrer.id<>referred.id"
          ).bind(playerId,referrerCode).run();
          referralRecorded=Number(tracked.meta?.changes||0)>0;
        }catch(error){
          console.error("referral_tracking_failed",String(error?.message||error));
        }
      }
      const token=await sign({sub:playerId,scope:"game",exp:Math.floor(Date.now()/1000)+60*60*24*365},env.SESSION_SECRET);
      return json({token,state:await gameState(env,playerId),referral_recorded:referralRecorded,...(capacityRun?{capacityRun:capacityRun.runId}:{})},201);
    }catch(e){console.error("game_start_failed",String(e?.message||e));return json({error:"Não foi possível fundar o reino. Verifique a configuração e as migrações do banco."},503)}
  }
  if(url.pathname==="/api/store/payment-methods"&&request.method==="GET")return json({mercadoPago:env.MP_PAYMENTS_ENABLED==="true"&&Boolean(env.MP_ACCESS_TOKEN&&env.MP_WEBHOOK_SECRET),nubankPix:nubankPixReady(env)});
  if(url.pathname==="/api/store/pix-instructions"&&request.method==="POST"){
    if(!env.SESSION_SECRET)return json({error:"Sessão indisponível."},503);
    const playerId=await gameIdentity(request,env);
    if(!playerId)return json({error:"Sessão do jogador inválida."},401);
    if(!nubankPixReady(env))return json({error:"Nubank Pix ainda não está configurado.",code:"NUBANK_PIX_NOT_CONFIGURED"},503);
    const limited=await rateLimitDecision(env,"pix-instructions-player",playerId,12,600);
    if(limited)return limited;
    const body=await readBody(request,1024);
    const requestId=Number(body.requestId);
    if(body.__bodyError||!Number.isSafeInteger(requestId)||requestId<1)return json({error:"Pedido inválido."},400);
    const pending=await env.DB.prepare(
      "SELECT id,product_name,price_brl,currency FROM purchase_requests WHERE id=? AND player_id=(SELECT id FROM players WHERE player_id=?) AND payment_method='pix' AND status='pending'"
    ).bind(requestId,playerId).first();
    if(!pending)return json({error:"Pedido Pix pendente não encontrado para este jogador."},404);
    return json({requestId:pending.id,product:pending.product_name,amountBRL:Number(pending.price_brl),currency:"BRL",bank:"Nubank",pixKey:nubankPixKey(env),message:"Confira o nome do recebedor apresentado por seu banco antes de confirmar. O pedido só será entregue após conciliação manual."});
  }
  if(url.pathname==="/api/store/purchase-request"&&request.method==="POST"){
    if(!env.SESSION_SECRET)return json({error:"Sessão indisponível."},503);
    const playerId=await gameIdentity(request,env);
    if(!playerId)return json({error:"Sessão do jogador inválida."},401);
    const body=await readBody(request,8192);
    if(body.__bodyError)return json({error:"Solicitação inválida."},400);
    const kind=String(body.kind||""),itemId=Number(body.itemId),requestKey=String(body.requestKey||"");
    if(!Number.isSafeInteger(itemId)||itemId<1||!requestKey||!/^[a-zA-Z0-9_-]{12,64}$/.test(requestKey)||!["vip_package","skin"].includes(kind))return json({error:"Pacote ou solicitação inválida."},400);
    const limited=await rateLimitDecision(env,"purchase-request-player",playerId,5,3600);
    if(limited)return limited;
    const requestedPaymentMethod=String(body.paymentMethod||"mercadopago_link");
    // Canais manuais/legados fora do caminho de venda: so checkout vinculado
    // ao pedido (Mercado Pago) ou Pix com conciliacao bancaria (Nubank).
    if(!["mercadopago_link","pix"].includes(requestedPaymentMethod))return json({error:"Método de pagamento inválido."},400);
        if(body.ageConfirmed!==true||body.termsAccepted!==true)
      return json({error:"Confirme a maioridade e aceite os termos de compra para concluir.",code:"AGE_CONFIRMATION_REQUIRED"},400);
    if(requestedPaymentMethod==="pix" && !nubankPixReady(env))return json({error:"O Pix Nubank ainda não está habilitado para pedidos.",code:"NUBANK_PIX_NOT_CONFIGURED"},503);
    if(requestedPaymentMethod==="mercadopago_link"&&(env.MP_PAYMENTS_ENABLED!=="true"||!env.MP_ACCESS_TOKEN||!env.MP_WEBHOOK_SECRET))return json({error:"O checkout Mercado Pago ainda não está habilitado para pedidos.",code:"MP_NOT_CONFIGURED"},503);
    const paymentMethod=requestedPaymentMethod;
    const paymentReference=null;
    const player=await env.DB.prepare("SELECT id,name,player_id FROM players WHERE player_id=?").bind(playerId).first();
    if(!player)return json({error:"Jogador não encontrado."},404);
    const kingdom=await env.DB.prepare("SELECT id,kingdom_name FROM kingdoms WHERE player_id=?").bind(player.id).first();
    if(!kingdom)return json({error:"Reino não encontrado."},404);
    const item=kind==="vip_package"
      ?await env.DB.prepare("SELECT id,name,price_brl,gems FROM vip_packages WHERE id=?").bind(itemId).first()
      :await env.DB.prepare(`SELECT id,name,price_brl FROM skins WHERE id=? AND name IN (${PAID_SKIN_NAME_PLACEHOLDERS})`).bind(itemId,...PAID_CASTLE_SKIN_NAMES).first();
    if(!item)return json({error:kind==="skin"?"Esta skin está bloqueada para uma atualização futura.":"Produto não encontrado no catálogo."},404);
    const levelPack=kind==="vip_package"?getLevelPackByName(item.name):null;
    if(levelPack){
      if(!levelPacksEnabledForPlayer(env,playerId))return json({error:"Pacotes de progressão não liberados para esta conta.",code:"LEVEL_PACKS_DISABLED"},503);
      if(!levelPackPriceApproved(env,levelPack))return json({error:"Preço deste pacote ainda não aprovado para comercialização.",code:"LEVEL_PACK_PRICE_PENDING"},409);
      if(paymentMethod!=="mercadopago_link")return json({error:"Pacotes por nível exigem checkout vinculado e confirmado no Mercado Pago."},400);
      if(Math.round(Number(item.price_brl)*100)!==levelPack.priceCents||Number(item.gems)!==levelPack.gems)
        return json({error:"O preço ou a recompensa não coincide com o catálogo oficial.",code:"LEVEL_PACK_CATALOG_MISMATCH"},409);
      const progression=await getKingdomProgression(env,kingdom.id);
      if(progression.level < levelPack.level)
        return json({error:"Este pacote exige progressão nível "+levelPack.level+". Nível atual: "+progression.level+".",code:"LEVEL_REQUIRED"},403);
      const claimed=await env.DB.prepare("SELECT 1 FROM level_pack_claims WHERE kingdom_id=? AND pack_level=?").bind(kingdom.id,levelPack.level).first();
      if(claimed)return json({error:"Pacote já recebido neste reino. A compra é única por faixa de progressão.",code:"LEVEL_PACK_ALREADY_OWNED"},409);
    }
    if(kind==="vip_package"&&item.name===MASTER_PACK_NAME){
      if(env.MASTER_PACK_ENABLED!=="true")return json({error:"Pacote Master ainda não liberado para comercialização."},503);
      const acquired=await env.DB.prepare("SELECT 1 FROM purchase_requests WHERE player_id=? AND product_kind='vip_package' AND product_name=? AND status='approved'").bind(player.id,MASTER_PACK_NAME).first();
      if(acquired)return json({error:"Pacote Master já adquirido. Este bônus é único por reino."},409);
    }
    if(kind==="skin"){
      const owned=await env.DB.prepare("SELECT 1 FROM player_skins WHERE player_id=? AND skin_id=?").bind(player.id,item.id).first();
      if(owned)return json({error:"Você já possui esta skin."},409);
    }
    // A request key is bound to exactly one order; check before the product-wide
    // pending-order shortcut, which might otherwise hide cross-product key reuse.
    const keyed=await env.DB.prepare("SELECT id,status,product_kind,product_id,product_name,price_brl,payment_method,mp_order_id,mp_checkout_url FROM purchase_requests WHERE player_id=? AND request_key=?").bind(player.id,requestKey).first();
    if(keyed){
      if(keyed.payment_method!==paymentMethod)return json({error:"A chave de idempotência já pertence a outro meio de pagamento."},409);
      if(keyed.product_kind!==kind||Number(keyed.product_id)!==itemId)
        return json({error:"A chave de idempotência já pertence a outro produto.",code:"PURCHASE_KEY_PRODUCT_MISMATCH"},409);
      return json({success:true,request:keyed,reused:true},200);
    }
    const pending=await env.DB.prepare("SELECT id,status,product_name,price_brl,payment_method,mp_order_id,mp_checkout_url FROM purchase_requests WHERE player_id=? AND product_kind=? AND product_id=? AND status='pending'").bind(player.id,kind,item.id).first();
    if(pending&&pending.payment_method!==paymentMethod)return json({error:"Já existe um pedido deste produto aberto por outro meio de pagamento. Conclua ou resolva o pedido anterior antes de criar outro."},409);
    if(pending)return json({success:true,request:pending,reused:true,message:"Você já possui um pedido aguardando pagamento."},200);
    // Promoção VIP 50% (migração 0061): o preço cobrado vem do servidor.
    // A base é o preço do catálogo (item.price_brl); o desconto só vale
    // com a promoção 'ativa' no D1 e dentro da janela do JSON. Sem
    // promoção ativa, cobra o preço cheio. Se a base do JSON divergir do
    // catálogo, a promoção não se aplica — nunca se cobra preço inventado.
    let chargedPriceBrl=Number(item.price_brl), promoSnapshot=null;
    const promoKey=kind==="vip_package"?(item.name===MASTER_PACK_NAME?"master_pack":levelPack?("level_pack_"+String(levelPack.phase).toLowerCase()):null):null;
    if(promoKey){
      let activePromo=null;
      try{ activePromo=await env.DB.prepare("SELECT id,starts_at,ends_at FROM vip_promotions WHERE id=? AND status='ativa'").bind(PROMO_ID).first(); }catch{}
      if(activePromo){
        const nowMs=Date.now();
        const inWindow=nowMs>=Date.parse(activePromo.starts_at)&&nowMs<=Date.parse(activePromo.ends_at);
        if(inWindow){
          const quote=resolveVipPrice(PROMO_CONFIG,promoKey,nowMs);
          if(quote.promoActive&&Math.abs(Number(quote.basePrice)-Number(item.price_brl))<0.005){
            chargedPriceBrl=quote.price;
            promoSnapshot=buildPriceSnapshot(PROMO_CONFIG,promoKey,nowMs,requestKey);
            const cap=promoCapFor(PROMO_CONFIG,promoKey);
            if(cap!==null){
              const bought=await env.DB.prepare("SELECT qty FROM vip_promo_purchases WHERE promo_id=? AND player_id=? AND item_key=?").bind(PROMO_ID,String(player.id),promoKey).first();
              if(Number(bought?.qty||0)>=cap)return json({error:"Limite da promoção atingido para este item.",code:"PROMO_CAP_REACHED"},409);
            }
          }
        }
      }
    }
    const promoSnapshotJson=promoSnapshot?JSON.stringify(promoSnapshot):null;
    const dailyPurchase=kind==="vip_package"&&isDailyPackage(item.name);
    try{
      const statement=dailyPurchase
        ?env.DB.prepare(
          "INSERT INTO purchase_requests(player_id,kingdom_id,product_kind,product_id,product_name,price_brl,currency,gems_amount,payment_method,payment_reference,request_key,price_snapshot,age_confirmed_at,terms_version) " +
          "SELECT ?,?,?,?,?,?,'BRL',?,?,?,?,?,CURRENT_TIMESTAMP,'2026-12-10' WHERE NOT EXISTS (" +
          "SELECT 1 FROM purchase_requests WHERE player_id=? AND product_kind='vip_package' AND product_id=? " +
          "AND status='approved' AND COALESCE(reviewed_at,created_at)>=datetime('now','-24 hours'))"
        ).bind(player.id,kingdom.id,kind,item.id,item.name,chargedPriceBrl,Number(item.gems||0),paymentMethod,paymentReference,requestKey,promoSnapshotJson,player.id,item.id)
        :env.DB.prepare("INSERT INTO purchase_requests(player_id,kingdom_id,product_kind,product_id,product_name,price_brl,currency,gems_amount,payment_method,payment_reference,request_key,price_snapshot,age_confirmed_at,terms_version) VALUES(?,?,?,?,?,?,'BRL',?,?,?,?,?,CURRENT_TIMESTAMP,'2026-12-10')")
          .bind(player.id,kingdom.id,kind,item.id,item.name,chargedPriceBrl,kind==="vip_package"?Number(item.gems||0):0,paymentMethod,paymentReference,requestKey,promoSnapshotJson);
      const inserted=await statement.run();
      if(dailyPurchase&&!inserted.meta?.changes)return json({error:"Este pacote já foi adquirido nas últimas 24 horas. Cada categoria pode ser comprada novamente após 24 horas do último pagamento confirmado.",code:"DAILY_PACKAGE_LIMIT"},409);
    }catch(error){
      const existing=await env.DB.prepare("SELECT id,status,product_kind,product_id,product_name,price_brl,payment_method FROM purchase_requests WHERE player_id=? AND request_key=?").bind(player.id,requestKey).first();
      if(existing){
        if(existing.payment_method!==paymentMethod)return json({error:"A chave de idempotência já pertence a outro meio de pagamento."},409);
        if(existing.product_kind!==kind||Number(existing.product_id)!==itemId)
          return json({error:"A chave de idempotência já pertence a outro produto.",code:"PURCHASE_KEY_PRODUCT_MISMATCH"},409);
        return json({success:true,request:existing,reused:true},200);
      }
      const duplicate=await env.DB.prepare("SELECT id,status,product_name,price_brl,payment_method FROM purchase_requests WHERE player_id=? AND product_kind=? AND product_id=? AND status='pending'").bind(player.id,kind,item.id).first();
      if(duplicate){
        if(duplicate.payment_method!==paymentMethod)return json({error:"Já existe um pedido deste produto em outro meio de pagamento."},409);
        return json({success:true,request:duplicate,reused:true,message:"Você já possui um pedido aguardando pagamento."},200);
      }
      throw error;
    }
    const created=await env.DB.prepare("SELECT id,status,product_name,price_brl,currency,payment_method,payment_reference,created_at FROM purchase_requests WHERE player_id=? AND request_key=?").bind(player.id,requestKey).first();
    return json({success:true,request:created,message:paymentMethod==="mercadopago_link"?"Pedido registrado. Finalize o pagamento no checkout seguro.":"Pedido Pix Nubank registrado e ainda não pago. Aguarde a conciliação bancária para a entrega."},201);
  }
  // Pacote de Boas-Vindas de Izzy + Aurora dos Fundadores (migração 0060).
  // Grátis, nunca vendido; elegibilidade e expiração no servidor.
  if(url.pathname==="/api/welcome-package"||url.pathname==="/api/founder-skin"){
    const playerId=await gameIdentity(request,env);
    if(!playerId)return json({error:"Sessão do jogador inválida."},401);
    const limited=await rateLimitDecision(env,url.pathname==="/api/welcome-package"?"welcome-package-player":"founder-skin-player",playerId,request.method==="POST"?10:40,3600);
    if(limited)return limited;
    if(url.pathname==="/api/welcome-package")return await handleWelcomePackage(request,env,playerId,json);
    return await handleFounderSkin(request,env,playerId,json);
  }
  const isGamePath=url.pathname.startsWith("/api/game/");
  if(isGamePath){
    const playerId=await gameIdentity(request,env);
    if(!playerId)return json({error:"Sessão do jogador inválida."},401);
    try{
      if(url.pathname==="/api/game/christmas"){
        return await handleChristmasPreviewState(request,env,playerId,json);
      }
      if(url.pathname==="/api/game/daily-reward"){
         const limited=await rateLimitDecision(env,"daily-reward-player",playerId,request.method==="POST"?10:40,3600);
         if(limited)return limited;
         return await handleDailyReward(request,env,playerId,json);
       }
       if(url.pathname==="/api/game/onboarding"){
         const limited=await rateLimitDecision(env,"onboarding-player",playerId,request.method==="POST"?10:40,3600);
         if(limited)return limited;
         return await handleOnboarding(request,env,playerId,json);
       }
       if(url.pathname==="/api/game/referral/link"&&request.method==="GET"){
        const limited=await rateLimitDecision(env,"referral-link-player",playerId,15,60);
        if(limited)return limited;
        const player=await env.DB.prepare("SELECT id FROM players WHERE player_id=?").bind(playerId).first();
        if(!player)return json({error:"Jogador não encontrado."},404);
        const count=await env.DB.prepare("SELECT COUNT(*) AS total FROM referral_tracking WHERE referrer_player_id=?").bind(player.id).first();
        const invite=new URL("/kingdom.html",url.origin);
        invite.searchParams.set("ref",playerId);
        return json({referral_code:playerId,referral_url:invite.href,referral_count:Number(count?.total||0)});
      }
      if(url.pathname==="/api/game/pets"||url.pathname.startsWith("/api/game/pets/")){
        const petPath=url.pathname==="/api/game/pets"?"catalog":url.pathname.slice("/api/game/pets/".length);
        const isRead=request.method==="GET"&&petPath==="catalog";
        const isWrite=request.method==="POST"&&["unlock","feed","activate"].includes(petPath);
        if(!isRead&&!isWrite)return json({error:"Rota ou método de mascotes inválido."},request.method==="GET"||request.method==="POST"?404:405);
        const limited=await rateLimitDecision(env,isWrite?"pet-write-player":"pet-read-player",playerId,isWrite?20:60,60);
        if(limited)return limited;
        let petBody={};
        if(isWrite){petBody=await readBody(request,4096);if(petBody.__bodyError)return json({error:"Solicitação de mascote inválida."},petBody.__bodyError==="payload_too_large"?413:400);}
        return await handlePetsRoute(request,env,playerId,petPath,petBody);
      }
      if(url.pathname==="/api/game/battle/replay"){
        if(request.method!=="GET")return json({error:"Método não permitido."},405);
        const limited=await rateLimitDecision(env,"battle-replay-player",playerId,30,60);
        if(limited)return limited;
        return await getBattleReplay(env,playerId,url.searchParams.get("battle_id"));
      }
      if(url.pathname.startsWith("/api/game/valhalla-shop/")){
        const method=request.method;
        if(!["GET","POST"].includes(method))return json({error:"Método não permitido."},405);
        if(method==="POST"&&url.pathname!=="/api/game/valhalla-shop/buy")return json({error:"Rota da loja inválida."},404);
        if(method==="GET"&&!["/api/game/valhalla-shop/catalog","/api/game/valhalla-shop/history"].includes(url.pathname))return json({error:"Rota da loja inválida."},404);
        const limited=await rateLimitDecision(
          env,
          method==="POST"?"valhalla-shop-buy-player":"valhalla-shop-read-player",
          playerId,
          method==="POST"?12:60,
          60
        );
        if(limited)return limited;
        let body={};
        if(method==="POST"){
          body=await readBody(request,4096);
          if(body.__bodyError)return json({error:"Solicitação de compra inválida."},body.__bodyError==="payload_too_large"?413:400);
        }
        return await handleValhallaShop(request,env,playerId,body);
      }
      if(url.pathname==="/api/game/email/verification"&&request.method==="POST"){
        const limited=await rateLimitDecision(env,"email-verification-player",playerId,3,3600);
        if(limited)return limited;
        const networkLimit=await rateLimitDecision(env,"email-verification-network",request.headers.get("CF-Connecting-IP")||"unknown",10,3600);
        if(networkLimit)return networkLimit;
        const body=await readBody(request,4096);
        if(body.__bodyError)return json({error:"Solicitação de confirmação inválida."},400);
        return await requestEmailVerification(env,playerId,body.email);
      }
      if(url.pathname==="/api/game/email/preferences"&&request.method==="GET")return await getEmailPreferences(env,playerId);
      if(url.pathname==="/api/game/email/preferences"&&request.method==="PUT"){
        const body=await readBody(request,4096);
        if(body.__bodyError)return json({error:"Preferências inválidas."},400);
        return await updateEmailPreferences(env,playerId,body);
      }
      if(url.pathname==="/api/game/email/history"&&request.method==="GET")return await getEmailHistory(env,playerId);
      if(url.pathname==="/api/game/analytics"&&request.method==="POST"){
        const limited=await rateLimitDecision(env,"game-analytics-player",playerId,120,60);
        if(limited)return limited;
        const body=await readBody(request,8192);
        if(body.__bodyError)return json({error:"Evento de analytics inválido."},body.__bodyError==="payload_too_large"?413:400);
        const event=String(body.event||"").trim().toLowerCase();
        if(!/^[a-z][a-z0-9_.:-]{1,79}$/.test(event))return json({error:"Nome de evento inválido."},400);
        let sessionId=null;
        if(body.sessionId!==undefined&&body.sessionId!==null&&body.sessionId!==""){
          sessionId=String(body.sessionId);
          if(!/^[a-zA-Z0-9_-]{1,80}$/.test(sessionId))return json({error:"ID de sessão inválido."},400);
        }
        let dataJson=null;
        if(body.data!==undefined&&body.data!==null){
          if(typeof body.data!=="object"||Array.isArray(body.data))return json({error:"Dados de analytics devem ser um objeto."},400);
          const safeData={};
          for(const [key,value] of Object.entries(body.data).slice(0,20)){
            if(!["screen","source","action","result","castle_level","rating","duration_ms","count","mode","platform","phase"].includes(key))continue;
            if(typeof value==="string")safeData[key]=value.slice(0,120);
            else if(typeof value==="number"&&Number.isFinite(value))safeData[key]=value;
            else if(typeof value==="boolean")safeData[key]=value;
          }
          dataJson=JSON.stringify(safeData);
          if(dataJson.length>4096)return json({error:"Dados de analytics excedem o limite permitido."},413);
        }
        const player=await env.DB.prepare("SELECT id FROM players WHERE player_id=?").bind(playerId).first();
        if(!player)return json({error:"Jogador não encontrado."},404);
        await env.DB.prepare("INSERT INTO analytics_events(player_id,event,session_id,data_json) VALUES(?,?,?,?)")
          .bind(player.id,event,sessionId,dataJson).run();
        return json({success:true},201);
      }
      if(url.pathname==="/api/game/feedback"&&request.method==="POST"){
        const limited=await rateLimitDecision(env,"game-feedback-player",playerId,3,3600);
        if(limited)return limited;
        const body=await readBody(request,4096);
        if(body.__bodyError)return json({error:"Feedback inválido."},body.__bodyError==="payload_too_large"?413:400);
        const rating=Number(body.rating);
        if(!Number.isSafeInteger(rating)||rating<1||rating>5)return json({error:"A avaliação deve ser de 1 a 5."},400);
        if(body.text!==undefined&&typeof body.text!=="string")return json({error:"O comentário deve ser texto."},400);
        const feedbackText=String(body.text||"").trim();
        if(feedbackText.length>2000)return json({error:"O comentário excede 2.000 caracteres."},400);
        const player=await env.DB.prepare("SELECT id FROM players WHERE player_id=?").bind(playerId).first();
        if(!player)return json({error:"Jogador não encontrado."},404);
        await env.DB.prepare("INSERT INTO feedback(player_id,rating,text) VALUES(?,?,?)")
          .bind(player.id,rating,feedbackText||null).run();
        return json({success:true,message:"Feedback recebido. Obrigado por ajudar a melhorar o Clash of Izzy."},201);
      }
      if(url.pathname==="/api/game/state"&&request.method==="GET"){
        const limited=await rateLimitDecision(env,"game-state-player",playerId,120,60);
        if(limited)return limited;
      }
      if(url.pathname==="/api/game/event"&&request.method==="GET"){
        const limited=await rateLimitDecision(env,"angel-death-state-player",playerId,30,60);
        if(limited)return limited;
        const eventState=await angelDeathEventState(env,playerId);
        const dailyCalendar=await dailyEventPreview(env,playerId);
        return json(dailyCalendar?{...eventState,dailyCalendar}:eventState);
      }
      if(url.pathname==="/api/game/event/attack"&&request.method==="POST"){
        const limited=await rateLimitDecision(env,"angel-death-attack-player",playerId,6,60);
        if(limited)return limited;
        const networkLimit=await rateLimitDecision(env,"angel-death-attack-network",request.headers.get("CF-Connecting-IP")||"unknown",60,60);
        if(networkLimit)return networkLimit;
        const body=await readBody(request,8192);
        if(body.__bodyError)return json({error:"Solicitação de ataque inválida."},body.__bodyError==="payload_too_large"?413:400);
        return await angelDeathEventAttack(env,playerId,body);
      }
      if(url.pathname==="/api/game/nickname/availability"){
        if(request.method!=="POST")return json({errorCode:"ELDORIA_METHOD_NOT_ALLOWED"},405);
        const limited=await rateLimitDecision(env,"nickname-availability-player",playerId,15,60);
        if(limited)return limited;
        const networkLimit=await rateLimitDecision(env,"nickname-availability-network",request.headers.get("CF-Connecting-IP")||"unknown",90,60);
        if(networkLimit)return networkLimit;
        const body=await readBody(request,1024);
        if(body.__bodyError)return json({errorCode:"ELDORIA_INVALID_REQUEST"},body.__bodyError==="payload_too_large"?413:400);
        const result=await checkNicknameAvailability(env.DB,playerId,body.nickName);
        return json({cmd:"user.check.nickName",params:result.body},result.status);
      }
      if(url.pathname==="/api/game/world-chat"){
        return await handleWorldChat(request,env,playerId,{json,readBody,rateLimitDecision});
      }
      if(url.pathname==="/api/game/players/ranking"&&request.method==="GET"){
        const limited=await rateLimitDecision(env,"power-ranking-player",playerId,20,60);
        if(limited)return limited;
        const networkLimit=await rateLimitDecision(env,"power-ranking-network",request.headers.get("CF-Connecting-IP")||"unknown",120,60);
        if(networkLimit)return networkLimit;
        const input=url.searchParams.get("page")??"1";
        if(!/^[1-9]\d{0,4}$/.test(input))return json({error:"Página de classificação inválida."},400);
        const page=Number(input),size=20,offset=(page-1)*size;
        // Use the saved power and a stable tie-breaker. Never disclose account
        // names, identifiers, contact info or coordinates in the ranking.
        const rows=await env.DB.prepare(
          "SELECT n.nickname,k.power,k.castle_level,p.player_id=? AS is_self "+
          "FROM kingdoms k JOIN players p ON p.id=k.player_id "+
          "LEFT JOIN player_nicknames n ON n.player_id=p.id "+
          "ORDER BY k.power DESC,k.id ASC LIMIT ? OFFSET ?"
        ).bind(playerId,size+1,offset).all();
        const entries=rows.results.slice(0,size).map((row,i)=>({
          rank:offset+i+1,nickname:row.nickname||"Comandante",power:Number(row.power||0),
          castleLevel:Number(row.castle_level||1),isSelf:row.is_self===1
        }));
        return json({page,entries,hasNext:rows.results.length>size&&page<99999});
      }
      if(url.pathname==="/api/game/players/search"&&request.method==="GET"){
        const limited=await rateLimitDecision(env,"player-search-player",playerId,20,60);
        if(limited)return limited;
        const networkLimit=await rateLimitDecision(env,"player-search-network",request.headers.get("CF-Connecting-IP")||"unknown",120,60);
        if(networkLimit)return networkLimit;
        const rawQuery=String(url.searchParams.get("q")||"").normalize("NFKC").trim();
        if(!/^[\p{L}\p{N}_-]{3,20}$/u.test(rawQuery))return json({error:"Digite ao menos 3 caracteres válidos para pesquisar jogadores.",players:[]},400);
        const queryKey=rawQuery.toLocaleLowerCase("en-US");
        const escaped=queryKey.replace(/[!%_]/g,ch=>"!"+ch);
        const limit=Math.min(10,Math.max(1,Math.floor(Number(url.searchParams.get("limit"))||8)));
        const rows=await env.DB.prepare(
          "SELECT n.nickname,k.kingdom_name,k.castle_level,k.power,COALESCE((SELECT a.tag FROM alliance_members am JOIN alliances a ON a.id=am.alliance_id WHERE am.kingdom_id=k.id),'') AS alliance_tag FROM player_nicknames n JOIN kingdoms k ON k.player_id=n.player_id WHERE n.player_id<>(SELECT id FROM players WHERE player_id=?) AND n.nickname_key LIKE ? ESCAPE '!' ORDER BY CASE WHEN n.nickname_key=? THEN 0 ELSE 1 END,k.power DESC,n.nickname_key LIMIT ?"
        ).bind(playerId,escaped+"%",queryKey,limit).all();
        const players=(rows.results||[]).map(row=>({nickname:row.nickname,kingdom_name:row.kingdom_name,castle_level:Number(row.castle_level||1),power:Number(row.power||0)}));
        return json({query:rawQuery,players,count:players.length});
      }
      if(url.pathname==="/api/game/search"&&request.method==="GET"){
        const limited=await rateLimitDecision(env,"game-search-player",playerId,30,60);
        if(limited)return limited;
        const networkLimit=await rateLimitDecision(env,"game-search-network",request.headers.get("CF-Connecting-IP")||"unknown",180,60);
        if(networkLimit)return networkLimit;
        const rawQuery=String(url.searchParams.get("q")||"").normalize("NFKC").trim();
        const queryLength=Array.from(rawQuery).length;
        const containsCjk=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(rawQuery);
        const needsShortUnicodeFallback=queryLength<3;
        if(queryLength<(containsCjk?1:2))return json({error:"Digite pelo menos 2 caracteres (ou 1 caractere CJK).",results:[]},400);
        if(queryLength>48)return json({error:"A busca aceita até 48 caracteres.",results:[]},400);
        const kind=String(url.searchParams.get("type")||"all").toLowerCase();
        if(!["all","players","kingdoms","alliances","territories","skins"].includes(kind))return json({error:"Categoria de busca inválida.",results:[]},400);
        const entityType=({kingdoms:"kingdom",alliances:"alliance",territories:"territory",skins:"skin"})[kind]||"";
        const tokens=(rawQuery.match(/[\p{L}\p{N}_]+/gu)||[]).slice(0,8);
        if(!tokens.length)return json({error:"Digite um nome ou termo válido.",results:[]},400);
        const tokenVariants=token=>{
          const normalized=token.normalize("NFKD").replace(/[\p{M}]/gu,"").toLocaleLowerCase("pt-BR");
          const variants=new Set([normalized]);
          if(normalized.length>4){
            if(normalized.endsWith("oes"))variants.add(normalized.slice(0,-3)+"ao");
            else if(normalized.endsWith("aes"))variants.add(normalized.slice(0,-3)+"ao");
            else if(normalized.endsWith("ais"))variants.add(normalized.slice(0,-3)+"al");
            else if(normalized.endsWith("eis"))variants.add(normalized.slice(0,-3)+"el");
            else if(normalized.endsWith("ao")){variants.add(normalized.slice(0,-2)+"oes");variants.add(normalized.slice(0,-2)+"aes");}
            else if(normalized.endsWith("al"))variants.add(normalized.slice(0,-2)+"ais");
            else if(normalized.endsWith("el"))variants.add(normalized.slice(0,-2)+"eis");
            else if(normalized.endsWith("il"))variants.add(normalized.slice(0,-2)+"is");
            else if(normalized.endsWith("es"))variants.add(normalized.slice(0,-2));
            else if(normalized.endsWith("s"))variants.add(normalized.slice(0,-1));
          }
          return [...variants];
        };
        const ftsQuery=tokens.map(token=>"("+tokenVariants(token).map(variant=>'"'+variant.replace(/"/g,'""')+'"*').join(" OR ")+")").join(" AND ");
        const playerFtsQuery=tokens.map(token=>'"'+token.replace(/"/g,'""')+'"*').join(" AND ");
        const substringQuery='"'+rawQuery.replace(/"/g,'""')+'"';
        const fuzzyQuery=buildTrigramSearchQuery(tokens);
        const escaped=rawQuery.toLocaleLowerCase("en-US").replace(/[!%_]/g,ch=>"!"+ch);
        const pattern="%"+escaped+"%";
        const prefixPattern=escaped+"%";
        const limit=Math.min(20,Math.max(1,Math.floor(Number(url.searchParams.get("limit"))||10)));
        const normalized=value=>String(value||"").normalize("NFKD").replace(/[\p{M}]/gu,"").toLocaleLowerCase("pt-BR").trim();
        const queryKey=normalized(rawQuery);
        const resultMap=new Map();
        let usedFts=false;
        const addResult=(item,rank=0,requireFuzzy=false)=>{
          const name=item.nickname||item.name||"";
          const candidate=normalized(name);
          const searchableFields=[item.nickname,item.name,item.tag,item.description,item.kingdom_name,item.terrain]
            .map(normalized).filter(Boolean);
          const exactMatch=searchableFields.some(value=>value===queryKey);
          const prefixMatch=searchableFields.some(value=>value.startsWith(queryKey));
          const phraseMatch=searchableFields.some(value=>value.includes(queryKey));
          const coveredTokens=tokens.filter(token=>{
            const normalizedToken=normalized(token);
            return searchableFields.some(value=>value.includes(normalizedToken));
          }).length;
          const typoCount=fuzzyTokenDistance(tokens,searchableFields);
          if(requireFuzzy&&typoCount===null)return;
          const priority=exactMatch?0:prefixMatch?1:phraseMatch?2:coveredTokens===tokens.length?3:typoCount!==null?4:5;
          const key=item.type+"|"+candidate;
          const existing=resultMap.get(key);
          if(!existing||priority<existing._priority||(priority===existing._priority&&(typoCount??99)<existing._typos)||(priority===existing._priority&&(typoCount??99)===existing._typos&&Number(rank)<existing._rank))
            resultMap.set(key,{...item,_priority:priority,_typos:typoCount??99,_rank:Number(rank)||0});
        };
        const wantsEntities=kind!=="players";
        const wantsPlayers=kind==="all"||kind==="players";
        let entitySubstringAvailable=queryLength<3;
        let playerSubstringAvailable=queryLength<3;
        if(wantsEntities){
          try{
            const indexed=await env.DB.prepare(
              `SELECT d.entity_type,d.entity_key,d.title,d.subtitle,COALESCE((SELECT tag FROM alliances WHERE id=CAST(d.entity_key AS INTEGER)), '') AS alliance_tag,COALESCE((SELECT terrain FROM world_territories WHERE id=CAST(d.entity_key AS INTEGER)), '') AS territory_terrain,COALESCE((SELECT power FROM kingdoms WHERE id=CAST(d.entity_key AS INTEGER)),0) AS power,COALESCE((SELECT a.tag FROM alliance_members am JOIN alliances a ON a.id=am.alliance_id WHERE am.kingdom_id=CAST(d.entity_key AS INTEGER)), '') AS kingdom_alliance_tag,COALESCE((SELECT level FROM alliances WHERE id=CAST(d.entity_key AS INTEGER)),1) AS alliance_level,COALESCE((SELECT COUNT(*) FROM alliance_members WHERE alliance_id=CAST(d.entity_key AS INTEGER)),0) AS member_count,COALESCE((SELECT territory_count FROM alliances WHERE id=CAST(d.entity_key AS INTEGER)),0) AS territory_count,f.rank AS search_rank FROM game_search_fts f JOIN game_search_documents d ON d.id=f.rowid WHERE game_search_fts MATCH ? AND (?='all' OR d.entity_type=?) AND (d.entity_type<>'kingdom' OR (CAST(d.entity_key AS INTEGER)<>COALESCE((SELECT k.id FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?),-1))) AND (d.entity_type<>'skin' OR CAST(d.entity_key AS INTEGER) IN (SELECT id FROM skins WHERE name IN (${PAID_SKIN_NAME_PLACEHOLDERS}))) ORDER BY f.rank LIMIT ?`
            ).bind(ftsQuery,kind,entityType,playerId,...PAID_CASTLE_SKIN_NAMES,limit*4).all();
            if((indexed.results||[]).length)usedFts=true;
            for(const row of indexed.results||[]){
              if(row.entity_type==="kingdom")addResult({type:"kingdom",name:row.title,power:Number(row.power||0),allianceTag:row.kingdom_alliance_tag||""},row.search_rank);
              else if(row.entity_type==="alliance")addResult({type:"alliance",name:row.title,tag:row.alliance_tag,description:row.subtitle,level:Number(row.alliance_level||1),members:Number(row.member_count||0),territories:Number(row.territory_count||0)},row.search_rank);
              else if(row.entity_type==="territory")addResult({type:"territory",name:row.title,terrain:row.territory_terrain},row.search_rank);
              else if(row.entity_type==="skin")addResult({type:"skin",name:row.title,description:row.subtitle},row.search_rank);
            }
          }catch(error){console.warn("game_search_fts_unavailable",String(error?.message||error));}
          if(queryLength>=3){
            try{
              const partial=await env.DB.prepare(
                `SELECT d.entity_type,d.entity_key,d.title,d.subtitle,COALESCE((SELECT tag FROM alliances WHERE id=CAST(d.entity_key AS INTEGER)), '') AS alliance_tag,COALESCE((SELECT terrain FROM world_territories WHERE id=CAST(d.entity_key AS INTEGER)), '') AS territory_terrain,COALESCE((SELECT power FROM kingdoms WHERE id=CAST(d.entity_key AS INTEGER)),0) AS power,COALESCE((SELECT a.tag FROM alliance_members am JOIN alliances a ON a.id=am.alliance_id WHERE am.kingdom_id=CAST(d.entity_key AS INTEGER)), '') AS kingdom_alliance_tag,COALESCE((SELECT level FROM alliances WHERE id=CAST(d.entity_key AS INTEGER)),1) AS alliance_level,COALESCE((SELECT COUNT(*) FROM alliance_members WHERE alliance_id=CAST(d.entity_key AS INTEGER)),0) AS member_count,COALESCE((SELECT territory_count FROM alliances WHERE id=CAST(d.entity_key AS INTEGER)),0) AS territory_count,s.rank AS search_rank FROM game_search_substring_fts s JOIN game_search_documents d ON d.id=s.rowid WHERE game_search_substring_fts MATCH ? AND (?='all' OR d.entity_type=?) AND (d.entity_type<>'kingdom' OR (CAST(d.entity_key AS INTEGER)<>COALESCE((SELECT k.id FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?),-1))) AND (d.entity_type<>'skin' OR CAST(d.entity_key AS INTEGER) IN (SELECT id FROM skins WHERE name IN (${PAID_SKIN_NAME_PLACEHOLDERS}))) ORDER BY s.rank LIMIT ?`
              ).bind(substringQuery,kind,entityType,playerId,...PAID_CASTLE_SKIN_NAMES,limit*4).all();
              entitySubstringAvailable=true;
              if((partial.results||[]).length)usedFts=true;
              for(const row of partial.results||[]){
                if(row.entity_type==="kingdom")addResult({type:"kingdom",name:row.title,power:Number(row.power||0),allianceTag:row.kingdom_alliance_tag||""},row.search_rank);
                else if(row.entity_type==="alliance")addResult({type:"alliance",name:row.title,tag:row.alliance_tag,description:row.subtitle,level:Number(row.alliance_level||1),members:Number(row.member_count||0),territories:Number(row.territory_count||0)},row.search_rank);
                else if(row.entity_type==="territory")addResult({type:"territory",name:row.title,terrain:row.territory_terrain},row.search_rank);
                else if(row.entity_type==="skin")addResult({type:"skin",name:row.title,description:row.subtitle},row.search_rank);
              }
            }catch(error){entitySubstringAvailable=false;console.warn("game_search_substring_unavailable",String(error?.message||error));}
          }
          // Typo candidates are fetched only from the indexed trigram FTS table,
          // then strictly verified with bounded Damerau–Levenshtein distance.
          if(fuzzyQuery){
            try{
              const fuzzy=await env.DB.prepare(
                `SELECT d.entity_type,d.entity_key,d.title,d.subtitle,COALESCE((SELECT tag FROM alliances WHERE id=CAST(d.entity_key AS INTEGER)), '') AS alliance_tag,COALESCE((SELECT terrain FROM world_territories WHERE id=CAST(d.entity_key AS INTEGER)), '') AS territory_terrain,COALESCE((SELECT power FROM kingdoms WHERE id=CAST(d.entity_key AS INTEGER)),0) AS power,COALESCE((SELECT a.tag FROM alliance_members am JOIN alliances a ON a.id=am.alliance_id WHERE am.kingdom_id=CAST(d.entity_key AS INTEGER)), '') AS kingdom_alliance_tag,COALESCE((SELECT level FROM alliances WHERE id=CAST(d.entity_key AS INTEGER)),1) AS alliance_level,COALESCE((SELECT COUNT(*) FROM alliance_members WHERE alliance_id=CAST(d.entity_key AS INTEGER)),0) AS member_count,COALESCE((SELECT territory_count FROM alliances WHERE id=CAST(d.entity_key AS INTEGER)),0) AS territory_count,s.rank AS search_rank FROM game_search_substring_fts s JOIN game_search_documents d ON d.id=s.rowid WHERE game_search_substring_fts MATCH ? AND (?='all' OR d.entity_type=?) AND (d.entity_type<>'kingdom' OR (CAST(d.entity_key AS INTEGER)<>COALESCE((SELECT k.id FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?),-1))) AND (d.entity_type<>'skin' OR CAST(d.entity_key AS INTEGER) IN (SELECT id FROM skins WHERE name IN (${PAID_SKIN_NAME_PLACEHOLDERS}))) ORDER BY s.rank LIMIT ?`
              ).bind(fuzzyQuery,kind,entityType,playerId,...PAID_CASTLE_SKIN_NAMES,Math.min(160,limit*8)).all();
              if((fuzzy.results||[]).length)usedFts=true;
              for(const row of fuzzy.results||[]){
                if(row.entity_type==="kingdom")addResult({type:"kingdom",name:row.title,power:Number(row.power||0),allianceTag:row.kingdom_alliance_tag||""},row.search_rank,true);
                else if(row.entity_type==="alliance")addResult({type:"alliance",name:row.title,tag:row.alliance_tag,description:row.subtitle,level:Number(row.alliance_level||1),members:Number(row.member_count||0),territories:Number(row.territory_count||0)},row.search_rank,true);
                else if(row.entity_type==="territory")addResult({type:"territory",name:row.title,terrain:row.territory_terrain},row.search_rank,true);
                else if(row.entity_type==="skin")addResult({type:"skin",name:row.title,description:row.subtitle},row.search_rank,true);
              }
            }catch(error){console.warn("game_search_typo_candidates_unavailable",String(error?.message||error));}
          }
          const hasType=type=>[...resultMap.values()].some(item=>item.type===type);
          const categoryLimit=kind==="all"?Math.max(1,Math.ceil(limit/5)):limit;
          if((kind==="all"||kind==="kingdoms")&&(!hasType("kingdom")||!entitySubstringAvailable||needsShortUnicodeFallback)){
              const current=await env.DB.prepare("SELECT k.id FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?").bind(playerId).first();
              const rows=await env.DB.prepare("SELECT k.kingdom_name,k.power,COALESCE((SELECT a.tag FROM alliance_members am JOIN alliances a ON a.id=am.alliance_id WHERE am.kingdom_id=k.id),'') AS alliance_tag FROM kingdoms k WHERE k.id<>? AND k.kingdom_name LIKE ? ESCAPE '!' COLLATE NOCASE ORDER BY CASE WHEN lower(k.kingdom_name)=? THEN 0 WHEN lower(k.kingdom_name) LIKE ? ESCAPE '!' THEN 1 ELSE 2 END,k.power DESC,k.kingdom_name LIMIT ?").bind(current?.id||-1,pattern,queryKey,prefixPattern,categoryLimit).all();
              for(const row of rows.results||[])addResult({type:"kingdom",name:row.kingdom_name,power:Number(row.power||0),allianceTag:row.alliance_tag||""});
            }
          if((kind==="all"||kind==="alliances")&&(!hasType("alliance")||!entitySubstringAvailable||needsShortUnicodeFallback)){
              const rows=await env.DB.prepare("SELECT a.name,a.tag,a.level,a.territory_count,COUNT(am.kingdom_id) AS member_count FROM alliances a LEFT JOIN alliance_members am ON am.alliance_id=a.id WHERE (a.name LIKE ? ESCAPE '!' COLLATE NOCASE OR a.tag LIKE ? ESCAPE '!' COLLATE NOCASE) GROUP BY a.id ORDER BY CASE WHEN lower(a.tag)=? THEN 0 WHEN lower(a.name)=? THEN 1 WHEN lower(a.tag) LIKE ? ESCAPE '!' THEN 2 ELSE 3 END,a.level DESC,a.name LIMIT ?").bind(pattern,pattern,queryKey,queryKey,prefixPattern,categoryLimit).all();
              for(const row of rows.results||[])addResult({type:"alliance",name:row.name,tag:row.tag,level:Number(row.level||1),members:Number(row.member_count||0),territories:Number(row.territory_count||0)});
            }
          if((kind==="all"||kind==="territories")&&(!hasType("territory")||!entitySubstringAvailable||needsShortUnicodeFallback)){
              const rows=await env.DB.prepare("SELECT name,terrain FROM world_territories WHERE (name LIKE ? ESCAPE '!' COLLATE NOCASE OR terrain LIKE ? ESCAPE '!' COLLATE NOCASE) ORDER BY level DESC,name LIMIT ?").bind(pattern,pattern,categoryLimit).all();
              for(const row of rows.results||[])addResult({type:"territory",name:row.name,terrain:row.terrain});
            }
          if((kind==="all"||kind==="skins")&&(!hasType("skin")||!entitySubstringAvailable||needsShortUnicodeFallback)){
              const rows=await env.DB.prepare(`SELECT name FROM skins WHERE name IN (${PAID_SKIN_NAME_PLACEHOLDERS}) AND name LIKE ? ESCAPE '!' COLLATE NOCASE ORDER BY id LIMIT ?`).bind(...PAID_CASTLE_SKIN_NAMES,pattern,categoryLimit).all();
              for(const row of rows.results||[])addResult({type:"skin",name:row.name,description:"Skin cosmética"});
            }
        }
        if(wantsPlayers){
          try{
            const players=await env.DB.prepare(
              "SELECT n.nickname,k.kingdom_name,k.castle_level,k.power,COALESCE((SELECT a.tag FROM alliance_members am JOIN alliances a ON a.id=am.alliance_id WHERE am.kingdom_id=k.id),'') AS alliance_tag,f.rank AS search_rank FROM game_player_search_fts f JOIN player_nicknames n ON n.player_id=f.rowid JOIN kingdoms k ON k.player_id=n.player_id WHERE game_player_search_fts MATCH ? AND n.player_id<>(SELECT id FROM players WHERE player_id=?) ORDER BY f.rank LIMIT ?"
            ).bind(playerFtsQuery,playerId,limit*2).all();
            if((players.results||[]).length)usedFts=true;
            for(const row of players.results||[])addResult({type:"player",name:row.nickname,nickname:row.nickname,kingdom_name:row.kingdom_name,castle_level:Number(row.castle_level||1),power:Number(row.power||0),allianceTag:row.alliance_tag||""},row.search_rank);
          }catch(error){console.warn("game_player_search_fts_unavailable",String(error?.message||error));}
          if(queryLength>=3){
            try{
              const players=await env.DB.prepare(
                "SELECT n.nickname,k.kingdom_name,k.castle_level,k.power,COALESCE((SELECT a.tag FROM alliance_members am JOIN alliances a ON a.id=am.alliance_id WHERE am.kingdom_id=k.id),'') AS alliance_tag,f.rank AS search_rank FROM game_player_substring_fts f JOIN player_nicknames n ON n.player_id=f.rowid JOIN kingdoms k ON k.player_id=n.player_id WHERE game_player_substring_fts MATCH ? AND n.player_id<>(SELECT id FROM players WHERE player_id=?) ORDER BY f.rank LIMIT ?"
              ).bind(substringQuery,playerId,limit*2).all();
              playerSubstringAvailable=true;
              if((players.results||[]).length)usedFts=true;
              for(const row of players.results||[])addResult({type:"player",name:row.nickname,nickname:row.nickname,kingdom_name:row.kingdom_name,castle_level:Number(row.castle_level||1),power:Number(row.power||0),allianceTag:row.alliance_tag||""},row.search_rank);
            }catch(error){playerSubstringAvailable=false;console.warn("game_player_substring_unavailable",String(error?.message||error));}
          }
          // Player nickname typos use their dedicated trigram index and exclude self.
          if(fuzzyQuery){
            try{
              const fuzzyPlayers=await env.DB.prepare(
                "SELECT n.nickname,k.kingdom_name,k.castle_level,k.power,COALESCE((SELECT a.tag FROM alliance_members am JOIN alliances a ON a.id=am.alliance_id WHERE am.kingdom_id=k.id),'') AS alliance_tag,s.rank AS search_rank FROM game_player_substring_fts s JOIN player_nicknames n ON n.player_id=s.rowid JOIN kingdoms k ON k.player_id=n.player_id WHERE game_player_substring_fts MATCH ? AND n.player_id<>(SELECT id FROM players WHERE player_id=?) ORDER BY s.rank LIMIT ?"
              ).bind(fuzzyQuery,playerId,Math.min(160,limit*8)).all();
              if((fuzzyPlayers.results||[]).length)usedFts=true;
              for(const row of fuzzyPlayers.results||[])addResult({type:"player",name:row.nickname,nickname:row.nickname,kingdom_name:row.kingdom_name,castle_level:Number(row.castle_level||1),power:Number(row.power||0),allianceTag:row.alliance_tag||""},row.search_rank,true);
            }catch(error){console.warn("game_player_typo_candidates_unavailable",String(error?.message||error));}
          }
          const hasPlayers=[...resultMap.values()].some(item=>item.type==="player");
          if(!hasPlayers||!playerSubstringAvailable||needsShortUnicodeFallback){
            const players=await env.DB.prepare("SELECT n.nickname,k.kingdom_name,k.castle_level,k.power,COALESCE((SELECT a.tag FROM alliance_members am JOIN alliances a ON a.id=am.alliance_id WHERE am.kingdom_id=k.id),'') AS alliance_tag FROM player_nicknames n JOIN kingdoms k ON k.player_id=n.player_id WHERE n.player_id<>(SELECT id FROM players WHERE player_id=?) AND n.nickname_key LIKE ? ESCAPE '!' ORDER BY CASE WHEN n.nickname_key=? THEN 0 WHEN n.nickname_key LIKE ? ESCAPE '!' THEN 1 ELSE 2 END,k.power DESC,n.nickname_key LIMIT ?").bind(playerId,pattern,queryKey,prefixPattern,limit).all();
            for(const row of players.results||[])addResult({type:"player",name:row.nickname,nickname:row.nickname,kingdom_name:row.kingdom_name,castle_level:Number(row.castle_level||1),power:Number(row.power||0),allianceTag:row.alliance_tag||""});
          }
        }
        const results=[...resultMap.values()].sort((a,b)=>a._priority-b._priority||a._typos-b._typos||a._rank-b._rank||Number(b.power||0)-Number(a.power||0)||String(a.name).localeCompare(String(b.name),"pt-BR")).slice(0,limit).map(({_priority,_typos,_rank,...item})=>item);
        return json({query:rawQuery,results,count:results.length,engine:usedFts?"fts5+trigram":"like-fallback"});
      }
      if(url.pathname==="/api/game/action"&&request.method==="POST"){
        const playerLimit=await rateLimitDecision(env,"game-action-player",playerId,120,60);
        if(playerLimit)return playerLimit;
        const ip=request.headers.get("CF-Connecting-IP")||"unknown";
        // Synthetic capacity runs swap the per-IP network quota for a bounded
        // per-run quota (beta only); the per-player limit above is unchanged.
        const capacityRun=capacitySyntheticRun(request,env);
        const networkLimit=capacityRun
          ?await rateLimitDecision(env,"capacity-action-run",capacityRun.runId,CAPACITY_ACTION_LIMIT_PER_MINUTE,60)
          :await rateLimitDecision(env,"game-action-network",ip,600,60);
        if(networkLimit)return networkLimit;
      }
      if(url.pathname==="/api/game/alliance/chat"){
        if(request.method!=="GET")return json({error:"Método não permitido."},405);
        const playerLimit=await rateLimitDecision(env,"alliance-chat-read-player",playerId,60,60);
        if(playerLimit)return playerLimit;
        const rows=await env.DB.prepare(
          "SELECT a.id AS alliance_id,a.name AS alliance_name,a.tag AS alliance_tag,c.id,c.message,c.created_at,author.kingdom_name,author.castle_level,author.prestige,author.power,am2.rank "+
          "FROM kingdoms own JOIN alliance_members am ON am.kingdom_id=own.id JOIN alliances a ON a.id=am.alliance_id "+
          "LEFT JOIN alliance_chat c ON c.alliance_id=a.id LEFT JOIN kingdoms author ON author.id=c.kingdom_id LEFT JOIN alliance_members am2 ON am2.alliance_id=a.id AND am2.kingdom_id=c.kingdom_id "+
          "WHERE own.player_id=(SELECT id FROM players WHERE player_id=?) ORDER BY c.id DESC LIMIT 50"
        ).bind(playerId).all();
        const messages=(rows.results||[]).filter(row=>row.id!==null).reverse().map(row=>({
          id:row.id,message:row.message,created_at:row.created_at,kingdom_name:row.kingdom_name,castle_level:row.castle_level,prestige:row.prestige,power:row.power,rank:row.rank
        }));
        const first=(rows.results||[])[0];
        const alliance=first?{id:first.alliance_id,name:first.alliance_name,tag:first.alliance_tag}:null;
        return json({alliance,chat:messages});
      }
      if(url.pathname==="/api/game/monster-hunt/progress"&&request.method==="GET"){
        if(!worldMonstersEnabled(env))return json({error:"Caça indisponível."},404);
        const limited=await rateLimitDecision(env,"monster-hunt-progress-player",playerId,30,60);
        if(limited)return limited;
        const kingdom=await env.DB.prepare("SELECT k.id FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?").bind(playerId).first();
        if(!kingdom)return json({error:"Reino não encontrado."},404);
        const progress=await huntProgressView(env.DB,Number(kingdom.id));
        return progress?json({progress,combatEnabled:true}):json({error:"Progresso indisponível."},409);
      }
      if(url.pathname==="/api/game/world-monsters"&&request.method==="GET"){
        const limited=await rateLimitDecision(env,"world-monsters-read-player",playerId,30,60);
        if(limited)return limited;
        const preview=await worldMonsterPreview(env,playerId);
        return preview?json(preview):json({error:"Reino não encontrado."},404);
      }
      if(url.pathname==="/api/game/monsters/catalog"&&request.method==="GET"){
        const limited=await rateLimitDecision(env,"monsters-catalog-read-player",playerId,30,60);
        if(limited)return limited;
        return json({catalog:MONSTER_ENTRIES,apex:monsterApex()});
      }
      if(url.pathname==="/api/game/world-sector"&&request.method==="GET"&&canonicalWorldEnabled(env)){
        const sector=parseWorldSector(url.searchParams);
        if(!sector)return json({error:"Informe coordenadas inteiras do mapa."},400);
        const limited=await rateLimitDecision(env,"world-sector-read-player",playerId,30,60);
        if(limited)return limited;
        const kingdom=await env.DB.prepare("SELECT k.id,k.map_region FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?").bind(playerId).first();
        if(!kingdom)return json({error:"Reino não encontrado."},404);
        return json(await readWorldSector(env.DB,kingdom,sector));
      }
      if(url.pathname==="/api/game/map/exploration"&&request.method==="GET"){
        if(env.GAME_4X_SYSTEMS_ENABLED!=="true")return json({error:"Mapa indisponível."},404);
        const limited=await rateLimitDecision(env,"map-exploration-read-player",playerId,30,60);
        if(limited)return limited;
        const kingdom=await env.DB.prepare("SELECT k.id,k.castle_level,k.map_region FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?").bind(playerId).first();
        if(!kingdom)return json({error:"Reino não encontrado."},404);
        const claimed=(await env.DB.prepare("SELECT tier FROM map_exploration_claims WHERE kingdom_id=? ORDER BY tier").bind(kingdom.id).all()).results||[];
        return json({exploration:explorationProgressView({castleLevel:Number(kingdom.castle_level||1),claimedTiers:claimed.map(r=>Number(r.tier))})});
      }
      if(url.pathname==="/api/game/map/exploration/claim"&&request.method==="POST"){
        if(env.GAME_4X_SYSTEMS_ENABLED!=="true")return json({error:"Mapa indisponível."},404);
        const limited=await rateLimitDecision(env,"map-exploration-claim-player",playerId,10,60);
        if(limited)return limited;
        const kingdom=await env.DB.prepare("SELECT k.id,k.castle_level,p.id AS player_id FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?").bind(playerId).first();
        if(!kingdom)return json({error:"Reino não encontrado."},404);
        const check=await readBody(request);
        if(!check||!Number.isSafeInteger(check.tier))return json({error:"Degrau de exploração inválido."},400);
        const claimedResult=await claimExplorationTier(env,kingdom,check);
        return claimedResult.ok?json(claimedResult):json({error:claimedResult.error},claimedResult.status||409);
      }
      if(url.pathname==="/api/game/map/territory/upgrade"&&request.method==="POST"){
        if(env.GAME_4X_SYSTEMS_ENABLED!=="true")return json({error:"Mapa indisponível."},404);
        const limited=await rateLimitDecision(env,"map-territory-upgrade-player",playerId,10,60);
        if(limited)return limited;
        const kingdom=await env.DB.prepare("SELECT k.id,k.castle_level FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?").bind(playerId).first();
        if(!kingdom)return json({error:"Reino não encontrado."},404);
        const check=await readBody(request);
        if(!check||!Number.isSafeInteger(check.territoryId))return json({error:"Território inválido."},400);
        const upgradedResult=await upgradeTerritory(env,kingdom,check);
        return upgradedResult.ok?json(upgradedResult):json({error:upgradedResult.error},upgradedResult.status||409);
      }
      if(url.pathname.startsWith("/api/game/resource-expeditions/")){
        if(!expeditionAccountingEnabled(env))return json({error:"Expedições indisponíveis."},404);
        const path=url.pathname.slice("/api/game/resource-expeditions/".length);
        if(!["list","dispatch","harvest","recall","overflow-list","overflow-claim"].includes(path))return json({error:"Rota inválida."},404);
        if((path==="overflow-list"||path==="overflow-claim")&&!expeditionOverflowAccessEnabled(env))return json({error:"Depósito protegido indisponível."},404);
        const isWrite=request.method==="POST";
        if(request.method!==((path==="list"||path==="overflow-list")?"GET":"POST"))return json({error:"Método não permitido."},405);
        // Reuse rally limits to prevent a new route from multiplying military action quotas.
        const playerLimit=await rateLimitDecision(env,isWrite?"rally-write-player":"rally-read-player",playerId,isWrite?20:120,60);
        if(playerLimit)return playerLimit;
        if(isWrite){
          const networkLimit=await rateLimitDecision(env,"rally-write-network",request.headers.get("CF-Connecting-IP")||"unknown",120,60);
          if(networkLimit)return networkLimit;
        }
        const body=isWrite?await readBody(request,8192):{};
        if(body.__bodyError)return json({error:"Solicitação de expedição inválida."},body.__bodyError==="payload_too_large"?413:400);
        return await handleResourceExpedition(request,env,playerId,path,body);
      }
      if(url.pathname.startsWith("/api/game/rally/")){
        const rallyPath=url.pathname.slice("/api/game/rally/".length);
        if(!["world","active","nodes","create","join","occupy","collect","recall","collect-return"].includes(rallyPath))return json({error:"Rota de guerra não encontrada."},404);
        const isWrite=request.method==="POST";
        if(!isWrite&&request.method!=="GET")return json({error:"Método não permitido."},405);
        const playerLimit=await rateLimitDecision(env,isWrite?"rally-write-player":"rally-read-player",playerId,isWrite?20:120,60);
        if(playerLimit)return playerLimit;
        if(isWrite){
          const networkLimit=await rateLimitDecision(env,"rally-write-network",request.headers.get("CF-Connecting-IP")||"unknown",120,60);
          if(networkLimit)return networkLimit;
        }
        const rallyBody=isWrite?await readBody(request,8192):{};
        if(rallyBody.__bodyError)return json({error:"Solicitação de guerra inválida."},rallyBody.__bodyError==="payload_too_large"?413:400);
        const rallyResponse=await handleRally(request,env,playerId,rallyPath,rallyBody);
        return await notifyCommittedRallyMutation(env,request.method,rallyResponse);
      }
      if(url.pathname==="/api/game/state"&&request.method==="GET"){
        const state=await gameState(env,playerId);return state?json({state}):json({error:"Reino não encontrado."},404);
      }
      if(url.pathname==="/api/game/action"&&request.method==="POST"){const body=await readBody(request);if(body.__bodyError)return json({error:body.__bodyError==="payload_too_large"?"Requisição muito grande.":"JSON inválido."},body.__bodyError==="payload_too_large"?413:400);return await gameAction(env,playerId,body);}
      return json({error:"Rota de jogo não encontrada."},404);
    }catch(e){console.error("game_request_failed",String(e?.message||e));return json({error:"Falha ao processar o jogo. Tente novamente."},500)}
  }
  const valhallaAdminPath=url.pathname.startsWith("/api/valhalla-admin/");
  if(request.method!=="POST"&&!(request.method==="GET"&&(valhallaAdminPath||url.pathname==="/api/admin/launch-metrics")))return json({error:"Método não permitido."},405);
  const body=request.method==="POST"?await readBody(request):{};if(body.__bodyError)return json({error:body.__bodyError==="payload_too_large"?"Requisição muito grande.":"JSON inválido."},body.__bodyError==="payload_too_large"?413:400);
  if(url.pathname==="/api/admin/login"){
    if(!env.ADMIN_EMAIL||!env.ADMIN_PASSWORD||!env.SESSION_SECRET)return json({error:"Configure ADMIN_EMAIL, ADMIN_PASSWORD e SESSION_SECRET nos segredos do Worker."},503);
    const ip=request.headers.get("CF-Connecting-IP")||"unknown";
    const email=String(body.email||"").trim().toLowerCase().slice(0,254)||"empty";
    const ipLimit=await rateLimitDecision(env,"admin-login-ip",ip,10,900);
    if(ipLimit)return ipLimit;
    const accountLimit=await rateLimitDecision(env,"admin-login-account",email,5,900);
    if(accountLimit)return accountLimit;
    if(email!==String(env.ADMIN_EMAIL).trim().toLowerCase()||body.password!==env.ADMIN_PASSWORD)return json({error:"E-mail ou senha incorretos."},401);
    const token=await sign({sub:"admin",scope:"admin",exp:Math.floor(Date.now()/1000)+28800},env.SESSION_SECRET);return json({token,expiresIn:28800});
  }
  const auth=request.headers.get("Authorization")||"",token=auth.startsWith("Bearer ")?auth.slice(7):"";
  const payload=env.SESSION_SECRET?await verify(token,env.SESSION_SECRET):false;
  if(!payload||payload.scope!=="admin")return json({error:"Sessão administrativa inválida ou expirada."},401);
  try{
    if(url.pathname==="/api/admin/world-chat"&&request.method==="POST"){
      const limit=await rateLimitDecision(env,"admin-world-chat","master",60,60);
      if(limit)return limit;
      if(!["reports","dismiss","remove"].includes(body.action))return json({error:"Ação inválida."},400);
      return await dispatchWorldChat(env,{action:body.action,id:body.id,admin:true},json);
    }
    if(valhallaAdminPath){
      const scope=request.method==="GET"?"valhalla-admin-read":"valhalla-admin-write";
      const limited=await rateLimitDecision(env,scope,"master",request.method==="GET"?120:30,60);
      if(limited)return limited;
      return await handleValhallaAdmin(request,env,body);
    }
    if(url.pathname==="/api/admin/launch-metrics"&&request.method==="GET"){
      const limited=await rateLimitDecision(env,"admin-launch-metrics","master",30,60);
      if(limited)return limited;
      const results=await env.DB.batch([
        env.DB.prepare("SELECT COUNT(DISTINCT player_id) AS total FROM analytics_events WHERE event='kingdom.opened' AND date(created_at)=date('now')"),
        env.DB.prepare("SELECT COUNT(*) AS cohort,COALESCE(SUM(CASE WHEN EXISTS(SELECT 1 FROM analytics_events e WHERE e.player_id=p.id AND e.event='kingdom.opened' AND date(e.created_at)=date('now')) THEN 1 ELSE 0 END),0) AS returned FROM players p WHERE date(p.created_at)=date('now','-1 day')"),
        env.DB.prepare("SELECT COUNT(*) AS cohort,COALESCE(SUM(CASE WHEN EXISTS(SELECT 1 FROM analytics_events e WHERE e.player_id=p.id AND e.event='kingdom.opened' AND date(e.created_at)=date('now')) THEN 1 ELSE 0 END),0) AS returned FROM players p WHERE date(p.created_at)=date('now','-7 day')"),
        env.DB.prepare("SELECT COUNT(*) AS total FROM feedback"),
        env.DB.prepare("SELECT COUNT(*) AS total FROM beta_signups")
      ]);
      const d1=results[1]?.results?.[0]||{},d7=results[2]?.results?.[0]||{};
      const retention=row=>{const cohort=Number(row.cohort||0),returned=Number(row.returned||0);return {cohort,returned,percent:cohort?Math.round(returned/cohort*10000)/100:null};};
      return json({observedAt:new Date().toISOString(),timezone:"UTC",dauUtc:Number(results[0]?.results?.[0]?.total||0),
        retentionD1:retention(d1),retentionD7:retention(d7),feedbackTotal:Number(results[3]?.results?.[0]?.total||0),betaSignupsTotal:Number(results[4]?.results?.[0]?.total||0),
        note:"DAU é o número de jogadores com kingdom.opened hoje UTC; D1 e D7 usam coortes de criação do reino em dias UTC."});
    }
    if(url.pathname==="/api/admin/purchase-requests"){
      const rows=await env.DB.prepare("SELECT r.id,r.product_kind,r.product_name,r.price_brl,r.currency,r.gems_amount,r.payment_method,r.payment_reference,r.mp_order_id,r.mp_payment_status,r.status,r.created_at,p.player_id,p.name AS player_name,k.kingdom_name FROM purchase_requests r JOIN players p ON p.id=r.player_id JOIN kingdoms k ON k.id=r.kingdom_id WHERE r.status='pending' ORDER BY r.created_at ASC LIMIT 100").all();
      const reversals=await env.DB.prepare("SELECT id,provider_order_id,request_id,support_order_id,kind,amount_cents,gems_debited,gems_shortfall,status_detail,created_at,revoked_at FROM payment_reversals ORDER BY created_at DESC LIMIT 100").all().then(res=>res.results||[]).catch(()=>[]);
    return json({requests:rows.results||[],reversals});
    }
    if(url.pathname==="/api/admin/purchase-requests/review"){
      const id=Number(body.requestId),decision=String(body.decision||"");
      if(!Number.isSafeInteger(id)||id<1||!["approve","reject"].includes(decision))return json({error:"Pedido ou decisão inválidos."},400);
      const pending=await env.DB.prepare("SELECT id,product_kind,product_id,product_name,player_id,gems_amount,price_brl,payment_method,mp_order_id,mp_payment_status,price_snapshot FROM purchase_requests WHERE id=? AND status='pending'").bind(id).first();
      if(!pending)return json({error:"Pedido já processado ou não encontrado."},409);
      if(pending.payment_method==="mercadopago_link"||pending.mp_order_id){
        return json({error:"Pedido Mercado Pago: alterações manuais bloqueadas. O estado é controlado pela confirmação ou operação de estorno no provedor."},409);
      }
      let pixReference=null,pixReceivedCents=null;
      if(decision==="approve"&&pending.payment_method==="pix"){
        if(body.bankStatementConfirmed!==true)return json({error:"Confirme no extrato da conta autorizada o recebimento real do Pix antes de liberar."},400);
        pixReceivedCents=body.bankStatementAmountCents;
        if(!Number.isSafeInteger(pixReceivedCents)||pixReceivedCents<1||pixReceivedCents!==Math.round(Number(pending.price_brl)*100))return json({error:"O valor recebido no extrato precisa coincidir exatamente com o valor do pedido.",code:"PIX_AMOUNT_MISMATCH"},400);
        pixReference=normalizePixEndToEndId(body.bankStatementReference);
        if(!pixReference)return json({error:"Informe o EndToEndId (E2E) de 32 caracteres conferido no extrato Nubank."},400);
      }
      const approvalStatement=decision==="approve"?(pending.payment_method==="pix"
        ?preparePixApproval(env.DB,id,pending.product_kind,pixReference,pixReceivedCents)
        :env.DB.prepare("UPDATE purchase_requests SET status='approved',reviewed_at=CURRENT_TIMESTAMP,reviewed_by='admin' WHERE id=? AND status='pending' AND product_kind=?").bind(id,pending.product_kind)):null;
      let result;
      if(decision==="reject"){
        result=await env.DB.prepare("UPDATE purchase_requests SET status='rejected',reviewed_at=CURRENT_TIMESTAMP,reviewed_by='admin' WHERE id=? AND status='pending'").bind(id).run();
      }else if(pending.product_kind==="vip_package"){
        result=await env.DB.batch([
          approvalStatement,
          env.DB.prepare("UPDATE players SET gems=gems+? WHERE id=? AND changes()=1 AND EXISTS(SELECT 1 FROM purchase_requests WHERE id=? AND status='approved')").bind(pending.gems_amount,pending.player_id,id),
          ...(pending.product_name===MASTER_PACK_NAME?masterGrantStatements(env.DB,id):[])
        ]);
        if(!result[0]?.meta?.changes)return json({error:"Pedido já processado ou referência de pagamento duplicada."},409);
      }else{
        result=await env.DB.batch([
          approvalStatement,
          env.DB.prepare("INSERT OR IGNORE INTO player_skins(player_id,skin_id) SELECT player_id,product_id FROM purchase_requests WHERE id=? AND status='approved'").bind(id)
        ]);
        if(!result[0]?.meta?.changes)return json({error:"Pedido já processado ou referência de pagamento duplicada."},409);
      }
      if(decision==="reject"&&!result.meta?.changes)return json({error:"Pedido já processado."},409);
      // Promoção VIP 50%: o teto por jogador conta compras APROVADAS. Na
      // aprovação, registra a unidade no contador da promoção. Tolerante:
      // se a migração 0061 ainda não rodou, a aprovação segue.
      if(decision==="approve"&&pending.price_snapshot){
        try{
          const snap=JSON.parse(pending.price_snapshot);
          if(snap&&snap.promoId&&snap.item){
            await env.DB.prepare("INSERT INTO vip_promo_purchases(promo_id,player_id,item_key,qty) VALUES(?,?,?,1) ON CONFLICT(promo_id,player_id,item_key) DO UPDATE SET qty=qty+1").bind(snap.promoId,String(pending.player_id),snap.item).run();
          }
        }catch{}
      }
      if(decision==="approve"){
        try{
          await queueEmailForInternalPlayer(env,pending.player_id,"purchase_confirmation",{
            request_id:id,product_name:pending.product_name,gems_amount:Number(pending.gems_amount||0)
          },{category:"transactional",idempotencyKey:"purchase:"+id});
        }catch(error){console.error("purchase_confirmation_email_queue_failed",id,String(error?.message||error));}
      }
      return json({success:true,message:decision==="approve"?"Pedido aprovado e pacote liberado.":"Pedido recusado."});
    }
    if(url.pathname==="/api/admin/player-search"){
      const query=String(body.query||body.playerId||"").trim().slice(0,64);
      if(!query)return json({error:"Informe o nickname ou ID do jogador."},400);
      const exact=await env.DB.prepare("SELECT id,player_id,name,gems,created_at FROM players WHERE player_id=? COLLATE NOCASE").bind(query).first();
      const players=exact?[exact]:(await env.DB.prepare("SELECT id,player_id,name,gems,created_at FROM players WHERE name LIKE ? COLLATE NOCASE OR player_id LIKE ? COLLATE NOCASE ORDER BY created_at DESC LIMIT 20").bind("%"+query+"%","%"+query+"%").all()).results||[];
      return json({players,player:players[0]||null});
    }
    if(url.pathname==="/api/admin/gems"){
      const id=String(body.playerId||"").trim(),amount=Number(body.amount);
      if(!id||!Number.isSafeInteger(amount)||amount<=0||amount>100000000)return json({error:"ID ou quantidade de diamantes inválida."},400);
      const result=await env.DB.prepare("UPDATE players SET gems=gems+? WHERE player_id=?").bind(amount,id).run();
      if(!result.meta.changes)return json({error:"Jogador não encontrado."},404);
      const player=await env.DB.prepare("SELECT player_id,gems FROM players WHERE player_id=?").bind(id).first();return json({success:true,player});
    }
    if(url.pathname==="/api/admin/unlock-skin"){
      const id=String(body.playerId||"").trim(),name=String(body.skin||"").trim();if(!id||!name)return json({error:"Informe o ID do jogador e a skin."},400);
      const player=await env.DB.prepare("SELECT id FROM players WHERE player_id=?").bind(id).first();if(!player)return json({error:"Jogador não encontrado."},404);
      const skin=await env.DB.prepare(`SELECT id FROM skins WHERE name=? AND name IN (${PAID_SKIN_NAME_PLACEHOLDERS})`).bind(name,...PAID_CASTLE_SKIN_NAMES).first();if(!skin)return json({error:"Skin não cadastrada ou bloqueada na edição inicial."},404);
      await env.DB.prepare("INSERT OR IGNORE INTO player_skins(player_id,skin_id) VALUES(?,?)").bind(player.id,skin.id).run();return json({success:true,message:"Skin liberada para o jogador."});
    }
    if(url.pathname==="/api/admin/vip-packages"){
      const name=String(body.name||"").trim(),price=Number(body.price),gems=Number(body.gems);
      if(!name||!Number.isFinite(price)||price<=0||!Number.isSafeInteger(gems)||gems<0)return json({error:"Dados do pacote VIP inválidos."},400);
      await env.DB.prepare("INSERT INTO vip_packages(name,price_brl,gems) VALUES(?,?,?)").bind(name,price,gems).run();return json({success:true,message:"Pacote VIP cadastrado."});
    }
    if(url.pathname==="/api/admin/skins"){
      const name=String(body.name||"").trim(),price=Number(body.price);if(!name||!Number.isFinite(price)||price<50||price>1000)return json({error:"Informe nome e preço entre R$ 50 e R$ 1.000."},400);
      const count=await env.DB.prepare("SELECT COUNT(*) AS total FROM skins").first();if(count.total>=200)return json({error:"Limite de 200 skins atingido."},409);
      if(!PAID_CASTLE_SKIN_NAMES.includes(name))return json({error:"Skin fora do catálogo da edição inicial."},400);
      const existing=await env.DB.prepare("SELECT id FROM skins WHERE name=?").bind(name).first();if(existing)return json({error:"Skin já cadastrada."},409);
      const entry=skinByName(name);
      if(!entry)return json({error:"Skin fora do catálogo da edição inicial."},400);
      await env.DB.prepare("INSERT INTO skins(name,price_brl,attack_bonus_percent,defense_bonus_percent) VALUES(?,?,?,?)").bind(name,price,Number(entry.efeito?.attackPercent||0),Number(entry.efeito?.defensePercent||0)).run();return json({success:true,message:"Skin cadastrada no catálogo."});
    }
    return json({error:"Rota administrativa não encontrada."},404);
  }catch(e){console.error("admin_request_failed",String(e?.message||e));return json({error:"Erro interno ao processar a solicitação."},500)}
 }
