// Pure, inactive seasonal policy. No DB, network, client handler or grant.
// Inputs must be server-owned timestamps, catalog and persisted receipts.
// Production integration still requires transactional D1 receipts, approved
// daily mission selection and balance; this module never credits a player.
const count = (v) => Number.isSafeInteger(v) && v >= 0;
const instant = (v) => {
  if (!(v instanceof Date) && typeof v !== "string" && typeof v !== "number") throw new TypeError("Invalid time");
  const n = new Date(v).getTime();
  if (!Number.isFinite(n)) throw new TypeError("Invalid time");
  return n;
};
const inside = (n, a, b) => n >= instant(a) && n < instant(b);
const nextSecond = (v) => instant(v) + 1000;
export function christmasSchedule(config, now) {
  const n = instant(now);
  const event = config.event;
  const earning = inside(n,event.startsAt,nextSecond(event.endsAt));
  const redemption = inside(n,event.startsAt,nextSecond(event.redemptionEndsAt));
  const boss = earning && config.worldBoss.windows.some(w=>inside(n,w.startsAt,w.endsAt));
  return {earning,redemption,boss,dayUtc:new Date(n).toISOString().slice(0,10)};
}
export function christmasPreviewEligibility(env, config, now) {
  // Never permit production even if the flags were accidentally switched on.
  const schedule = christmasSchedule(config, now);
  const enabled = env?.ENVIRONMENT === "preview" &&
    env?.GAME_4X_SYSTEMS_ENABLED === "true" &&
    env?.CHRISTMAS_EVENT_ENABLED === "true";
  return {enabled,earning:enabled&&schedule.earning,redemption:enabled&&schedule.redemption,boss:enabled&&schedule.boss,dayUtc:schedule.dayUtc};
}
export function christmasStarPlan({env,config,now,action,day,total}) {
  const gate = christmasPreviewEligibility(env,config,now);
  const refuse = reason => ({accepted:false,stars:0,reason});
  if (!gate.earning) return refuse("closed");
  // Counters are trusted persisted state, not a client payload.
  if (!day || day.dayUtc!==gate.dayUtc || ![day.stars,day.gifts,day.bossStarAttacks,total].every(count) ||
      !Array.isArray(day.missions) || new Set(day.missions).size!==day.missions.length ||
      day.stars>total || day.missions.some(k=>!config.dailyMissions.some(m=>m.key===k))) return refuse("invalid-state");
  let stars;
  if (action?.kind==="mission") {
    const mission = config.dailyMissions.find(m=>m.key===action.key);
    // selectedMissionKeys must be a reviewed, server-assigned list of three.
    if (!Array.isArray(day.selectedMissionKeys)||day.selectedMissionKeys.length!==3||
        new Set(day.selectedMissionKeys).size!==3||
        day.selectedMissionKeys.some(k=>!config.dailyMissions.some(m=>m.key===k))||
        day.missions.some(k=>!day.selectedMissionKeys.includes(k))) return refuse("invalid-mission-selection");
    if (!mission || !day.selectedMissionKeys.includes(mission.key) || day.missions.includes(mission.key) ||
        day.missions.length>=3 || (mission.weekendOnly&&!gate.boss)) return refuse("mission-unavailable");
    stars=mission.stars;
  } else if (action?.kind==="gift") {
    if (day.gifts>=config.mapCollection.maxPerDay) return refuse("gift-limit");
    stars=config.mapCollection.starsPerCollection;
  } else if (action?.kind==="boss-star") {
    // The design economy budgets stars for one attack; this does not
    // change the separate combat limit of ten attacks per day.
    if (!gate.boss || day.bossStarAttacks>=1) return refuse("boss-star-unavailable");
    stars=config.worldBoss.starsPerAttack;
  } else return refuse("unreviewed-action");
  if (!count(stars)||stars===0 || stars>config.economy.maxStarsPerDay-day.stars ||
      stars>config.economy.maxStarsTotal-total) return refuse("star-limit");
  return {accepted:true,stars,dayUtc:gate.dayUtc,requiresAtomicReceipt:true};
}
export function christmasMilestonePlan({env,config,now,tier,total,claimedTiers}) {
  const gate=christmasPreviewEligibility(env,config,now);
  if (!gate.redemption || !count(total) || total>config.economy.maxStarsTotal ||
      !Array.isArray(claimedTiers) || !Number.isSafeInteger(tier)) return null;
  const milestone=config.milestones.find(m=>m.tier===tier);
  if (!milestone || claimedTiers.includes(tier) || total<milestone.stars) return null;
  // Lúmina remains a design-only reward, never grant the whole tier yet.
  if (milestone.rewards.hero && config.seasonalHero.status!=="approved") return null;
  return {tier,requiredStars:milestone.stars,rewards:{...milestone.rewards},requiresAtomicReceipt:true};
}
