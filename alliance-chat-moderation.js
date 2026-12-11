// Moderação básica do chat de aliança do Clash of Izzy (servidor é a autoridade).
const BLOCKED = [
  "porra", "caralho", "merda", "puta", "fdp", "arrombado", "desgraçado",
  "viado", "bicha", "macaco preto", "nigger", "fuck", "shit", "bitch",
];
const URL_RE = /\b(?:https?:\/\/|www\.)\S+/gi;

export function filterAllianceChatMessage(raw) {
  let message = String(raw ?? "").trim().replace(/\s+/g, " ");
  message = message.replace(URL_RE, "[link removido]");
  for (const word of BLOCKED) {
    const re = new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    message = message.replace(re, "***");
  }
  // Spam de repetição: no máximo 5 caracteres iguais seguidos.
  message = message.replace(/(.)\1{5,}/g, "$1$1$1$1$1");
  return message.trim();
}

export function canModerateAllianceChat(member) {
  if (!member) return false;
  return ["lider", "co_lider", "oficial"].includes(member.rank)
    || ["leader", "officer"].includes(member.role);
}
