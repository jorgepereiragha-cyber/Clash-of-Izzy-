// Clash of Izzy: advisory nickname check against the authoritative D1 registry.
// The existing set_nickname action remains the only writer and resolves races.
export async function checkNicknameAvailability(db, playerId, rawNickname) {
  if (typeof playerId !== "string" || !playerId) {
    return {status:401,body:{errorCode:"ELDORIA_AUTH_REQUIRED"}};
  }
  if (typeof rawNickname !== "string" || rawNickname.length > 80) {
    return {status:400,body:{errorCode:"ELDORIA_INVALID_NICKNAME"}};
  }
  const nickname = rawNickname.normalize("NFKC").trim();
  if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(nickname)) {
    return {status:400,body:{errorCode:"ELDORIA_INVALID_NICKNAME"}};
  }
  const key = nickname.toLocaleLowerCase("en-US");
  const row = await db.prepare(
    "SELECT EXISTS(SELECT 1 FROM players WHERE player_id=?) AS authenticated_player, EXISTS(SELECT 1 FROM player_nicknames n JOIN players p ON p.id=n.player_id WHERE n.nickname_key=? AND p.player_id<>?) AS taken"
  ).bind(playerId,key,playerId).first();
  if (!row || Number(row.authenticated_player)!==1) {
    return {status:401,body:{errorCode:"ELDORIA_AUTH_REQUIRED"}};
  }
  if (![0,1].includes(Number(row.taken)) || row.taken == null) throw new Error("Invalid nickname registry response");
  return Number(row.taken)===1
    ? {status:409,body:{nickName:nickname,available:false,errorCode:"E100001"}}
    : {status:200,body:{nickName:nickname,available:true}};
}
