import CONFIG from "./christmas-event.json" with { type: "json" };
import { christmasPreviewEligibility, christmasMilestonePlan } from "./christmas-preview-policy.js";

// Authenticated, read-only preview. No client-controlled clock, balance,
// mission completion, ranking, reward grant or attack endpoint.
export async function handleChristmasPreviewState(request,env,playerId,json,now=new Date()){
  const gate=christmasPreviewEligibility(env,CONFIG,now);
  if(!gate.enabled)return json({error:"Evento indisponível.",code:"CHRISTMAS_DISABLED"},404);
  if(request.method!=="GET")return json({error:"Método não permitido.",code:"CHRISTMAS_READ_ONLY"},405);
  const [player,claims]=await env.DB.batch([
    env.DB.prepare("SELECT k.winter_stars AS stars FROM kingdoms k JOIN players p ON p.id=k.player_id WHERE p.player_id=?").bind(playerId),
    env.DB.prepare("SELECT c.tier FROM christmas_milestone_claims c JOIN players p ON p.id=c.player_id WHERE p.player_id=? ORDER BY c.tier").bind(playerId)
  ]);
  const row=player.results?.[0];
  if(!row)return json({error:"Reino não encontrado."},404);
  const total=row.stars;
  const claimedTiers=claims.results?.map(r=>r.tier);
  if(!Number.isSafeInteger(total)||total<0||total>CONFIG.economy.maxStarsTotal||
    !Array.isArray(claimedTiers)||new Set(claimedTiers).size!==claimedTiers.length||
    claimedTiers.some(tier=>!CONFIG.milestones.some(m=>m.tier===tier))){
    return json({error:"Estado do evento indisponível.",code:"CHRISTMAS_STATE_INVALID"},503);
  }
  return json({
    key:CONFIG.event.key,edition:CONFIG.event.edition,name:CONFIG.event.name,
    mode:"preview-read-only",rewardMode:"preview",writesEnabled:false,
    schedule:{startsAt:CONFIG.event.startsAt,endsAt:CONFIG.event.endsAt,redemptionEndsAt:CONFIG.event.redemptionEndsAt},
    dayUtc:gate.dayUtc,earningWindow:gate.earning,redemptionWindow:gate.redemption,bossWindow:gate.boss,
    stars:total,claimedTiers,
    milestones:CONFIG.milestones.map(m=>({
      tier:m.tier,requiredStars:m.stars,claimed:claimedTiers.includes(m.tier),
      eligibleForPreview:Boolean(christmasMilestonePlan({env,config:CONFIG,now,tier:m.tier,total,claimedTiers})),
      claimEnabled:false
    }))
  });
}
