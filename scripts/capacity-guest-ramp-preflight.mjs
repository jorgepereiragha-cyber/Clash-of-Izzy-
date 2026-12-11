// Offline planning against current Worker guest/action rate limits. Not an authorization or a way to bypass limits.
export function assessGuestRamp({generatorAccounts,rampSeconds,actionIntervalMs}) {
  if (!Number.isSafeInteger(generatorAccounts)||generatorAccounts<1||!Number.isSafeInteger(rampSeconds)||rampSeconds<0||!Number.isSafeInteger(actionIntervalMs)||actionIntervalMs<1) throw Error("Invalid load plan");
  const startsPerHour = Math.min(generatorAccounts, rampSeconds === 0 ? generatorAccounts : Math.ceil(generatorAccounts*3600/rampSeconds));
  const nominalActionsPerMinute = generatorAccounts*60000/actionIntervalMs*0.3;
  return {startsPerHour, guestLimitPerHour:20, nominalActionsPerMinute, actionLimitPerMinute:600,
    guestRampBlocked:startsPerHour>20, nominalActionBudgetExceeded:nominalActionsPerMinute>600,
    remoteQualificationAuthorized:false};
}
