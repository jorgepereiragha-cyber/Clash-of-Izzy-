// Festa das Luzes de Inverno — Clash of Izzy, evento sazonal de Natal (edição 2026).
// Status: "design" — desenho e regras, não ativado. A aplicação depende da
// escrita no GitHub (bloqueada por 403) e da homologação na prévia isolada.
// Regras reutilizam padrões já existentes no repo:
//  - janela do chefe mundial: angel-death-event.js (sex 18:00 → seg 00:00, Brasília)
//  - caça: monster-hunt-policy.js (energia 120, recuperação 300 s, níveis 1/3/5/8/12/18)
//  - resgate idempotente: daily-rewards.js (INSERT OR IGNORE + changes() = 1)
//  - prêmios por colocação: angelDeathRewardForRank (escala de gemas do Anjo da Morte)
//  - catálogo de eventos: event-catalog.js (mesmo formato de entrada)
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const CHRISTMAS_EVENT = JSON.parse(
  readFileSync(join(__dirname, "christmas-event.json"), "utf8")
);

// Entrada no formato de event-catalog.js. rewardMode "preview" até a
// homologação; vira "actual" só quando o servidor creditar de verdade.
export const CHRISTMAS_CATALOG_ENTRY = Object.freeze({
  key: CHRISTMAS_EVENT.event.key,
  name: CHRISTMAS_EVENT.event.name,
  epithet: CHRISTMAS_EVENT.event.epithet,
  image: "/assets/art/events/festa-luzes-inverno.webp",
  imageAlt: "Castelo dourado na neve sob aurora boreal, com lanternas e pinheiros",
  description:
    "Evento sazonal de inverno: missões diárias, Presentes Perdidos no mapa, " +
    "monstros natalinos e o chefe mundial Senhor da Nevasca. As Estrelas de " +
    "Inverno abrem marcos até a Guardiã da Aurora.",
  rewardMode: "preview",
  rewardText:
    "Prévia: até 4.300 gemas nos marcos, fragmentos de herói, decoração " +
    "Castelo das Luzes e a heroína sazonal Lúmina no marco final. " +
    "Recompensas ainda não são creditadas.",
  href: "#festa-luzes-inverno",
  action: "Abrir evento"
});

export function eventPhaseAt(now = new Date()) {
  const instant = now instanceof Date ? now : new Date(now);
  if (!Number.isFinite(instant.getTime())) throw new TypeError("Data inválida para o evento.");
  for (const phase of CHRISTMAS_EVENT.event.phases) {
    if (instant >= new Date(phase.startsAt) && instant <= new Date(phase.endsAt)) {
      return { ...phase, active: true };
    }
  }
  if (instant < new Date(CHRISTMAS_EVENT.event.startsAt)) return { key: "antes", name: "Antes da festa", active: false };
  return { key: "encerrado", name: "Encerrado", active: false };
}

export function bossWindowAt(now = new Date()) {
  const instant = now instanceof Date ? now : new Date(now);
  if (!Number.isFinite(instant.getTime())) throw new TypeError("Data inválida para o evento.");
  const active = CHRISTMAS_EVENT.worldBoss.windows.find(
    w => instant >= new Date(w.startsAt) && instant < new Date(w.endsAt)
  );
  return active ? { ...active, active: true } : { active: false, windows: CHRISTMAS_EVENT.worldBoss.windows };
}

// Prêmio do chefe mundial por colocação — mesma escala do Anjo da Morte.
export function christmasBossRewardForRank(rank) {
  const position = Math.max(1, Math.floor(Number(rank) || 1));
  const tiers = CHRISTMAS_EVENT.worldBoss.rewardTiers;
  for (const tier of tiers) {
    if (tier.rank === position) return { ...tier };
    if (tier.rankTo && position <= tier.rankTo) return { ...tier, rank: position };
  }
  const last = tiers[tiers.length - 1];
  return { ...last, rank: position };
}

// Estrelas máximas que um jogador ativo ganha por dia — teto anti-fazenda.
export function maxStarsPerDay() {
  return CHRISTMAS_EVENT.economy.maxStarsPerDay;
}
