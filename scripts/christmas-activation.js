// Natal de Eldoria preparado para ativação no dia certo (pedido do Jorge,
// 11/12/2026): janela de datas fixa e flag desligada por padrão.
// Ativação automática SOMENTE dentro da janela E com a flag
// CHRISTMAS_EVENT_ENABLED ligada pelo fluxo protegido (Preview primeiro,
// gates fechados) — fora da janela ou com a flag desligada, nada ativa.
// Este módulo é puro: não concede recompensa, não liga cobrança e não
// substitui a política de preview existente (christmas-preview-policy.js).
export const CHRISTMAS_FLAG = "CHRISTMAS_EVENT_ENABLED";
export const CHRISTMAS_WINDOW = Object.freeze({
  startsAt: "2026-12-18T00:00:00-03:00",
  endsAt: "2027-01-01T23:59:59-03:00",
  redemptionEndsAt: "2027-01-07T23:59:59-03:00",
  label: "18 de dezembro de 2026 a 1º de janeiro de 2027 (Brasília), resgate até 7 de janeiro de 2027",
});
export const CHRISTMAS_ACTIVATION_NOTE =
  "Evento de Natal preparado e desligado: ativa automaticamente só na janela de 18/12/2026 a 01/01/2027 se a flag for ligada pelo fluxo protegido após os gates; fora da janela ou com a flag desligada, permanece inativo, sem recompensa nem cobrança.";

export function christmasActivationState(env, now = new Date()) {
  const instant = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const flagEnabled = env?.[CHRISTMAS_FLAG] === "true";
  const inWindow = Number.isFinite(instant)
    && instant >= Date.parse(CHRISTMAS_WINDOW.startsAt)
    && instant <= Date.parse(CHRISTMAS_WINDOW.endsAt);
  const inRedemption = Number.isFinite(instant)
    && instant > Date.parse(CHRISTMAS_WINDOW.endsAt)
    && instant <= Date.parse(CHRISTMAS_WINDOW.redemptionEndsAt);
  return Object.freeze({
    flag: CHRISTMAS_FLAG,
    flagEnabled,
    inWindow,
    inRedemption,
    // Automático só na janela com a flag ligada pelo fluxo protegido.
    active: flagEnabled && inWindow,
    startsAt: CHRISTMAS_WINDOW.startsAt,
    endsAt: CHRISTMAS_WINDOW.endsAt,
    redemptionEndsAt: CHRISTMAS_WINDOW.redemptionEndsAt,
    note: CHRISTMAS_ACTIVATION_NOTE,
  });
}
