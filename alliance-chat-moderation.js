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

const MODERATOR_RANKS = ["lider", "co_lider", "oficial"];

export function canModerateAllianceChat(member) {
  if (!member) return false;
  return MODERATOR_RANKS.includes(member.rank)
    || ["leader", "officer"].includes(member.role);
}


// A associação e a autorização são avaliadas na mesma instrução que grava.
export const reportAllianceChatSql = `
  INSERT OR IGNORE INTO alliance_chat_reports(alliance_id,message_id,reporter_kingdom_id)
  SELECT c.alliance_id,c.id,m.kingdom_id
    FROM alliance_chat c
    JOIN alliance_members m ON m.alliance_id=c.alliance_id AND m.kingdom_id=?
   WHERE c.id=? AND c.alliance_id=? AND c.kingdom_id<>m.kingdom_id
`;

export const deleteAllianceChatSql = `
  DELETE FROM alliance_chat
   WHERE id=? AND alliance_id=?
     AND EXISTS (
       SELECT 1 FROM alliance_members m
        WHERE m.alliance_id=alliance_chat.alliance_id AND m.kingdom_id=?
          AND (m.kingdom_id=alliance_chat.kingdom_id
            OR m.rank IN (${MODERATOR_RANKS.map(rank => `'${rank}'`).join(", ")}))
     )
`;
