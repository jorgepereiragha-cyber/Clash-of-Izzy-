// Google Identity Services verifier for Cloudflare Workers (Web Crypto).
// Never trust browser-supplied e-mail, sub, or unsigned JWT claims.
const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const jwksCache = new WeakMap();
function selectSigningKey(keys, kid) {
  return keys.find(key => key && key.kid === kid && key.kty === "RSA" &&
    (!key.use || key.use === "sig") && (!key.alg || key.alg === "RS256"));
}
async function getGoogleSigningKey(fetchKeys, kid) {
  const cached = jwksCache.get(fetchKeys);
  const now = Date.now();
  if (cached && cached.expiresAt > now) {
    const key = selectSigningKey(cached.keys, kid);
    if (key) return key;
  }
  // Unknown kid triggers a fresh lookup for Google key rotation; never use expired keys.
  let response;
  try {
    response = await fetchKeys(GOOGLE_JWKS_URL, {headers: {Accept:"application/json"}, signal:AbortSignal.timeout(8000)});
  } catch {
    throw Error("google_keys_unavailable");
  }
  if (!response.ok) throw Error("google_keys_unavailable");
  const jwks = await response.json();
  if (!Array.isArray(jwks?.keys) || jwks.keys.length > 20) throw Error("invalid_google_keys");
  const control = response.headers.get("Cache-Control") || "";
  const maxAge = /(?:^|,)\s*max-age\s*=\s*(\d+)\s*(?:,|$)/i.exec(control);
  const age = Number(response.headers.get("Age") || 0);
  const ttl = maxAge && !/\b(?:no-store|no-cache)\b/i.test(control) && Number.isFinite(age) && age >= 0
    ? Math.max(0, Math.min(3600, Number(maxAge[1]) - age)) : 0;
  if (ttl > 0) jwksCache.set(fetchKeys, {keys:jwks.keys, expiresAt:now+ttl*1000});
  else jwksCache.delete(fetchKeys);
  const key = selectSigningKey(jwks.keys, kid);
  if (!key) throw Error("google_key_not_found");
  return key;
}
export function isGoogleWebClientId(value) {
  return typeof value === "string" && /^[0-9]{6,}-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(value);
}
function decodeBase64Url(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value) || value.length > 12000) throw Error("invalid_base64");
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(normalized + "=".repeat((4 - normalized.length % 4) % 4)), c => c.charCodeAt(0));
}
function decodeJson(value) {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(value)));
}
export async function verifyGoogleIdToken(jwt, clientId, nonce, fetchKeys = fetch, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!isGoogleWebClientId(clientId) || typeof nonce !== "string" || !/^[0-9a-f-]{73}$/i.test(nonce)
      || typeof jwt !== "string" || jwt.length > 12000) throw Error("invalid_google_token");
  const parts = jwt.split(".");
  if (parts.length !== 3) throw Error("invalid_google_token");
  const [header, claims] = parts.slice(0, 2).map(decodeJson);
  if (!header || header.alg !== "RS256" || typeof header.kid !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(header.kid)) throw Error("invalid_google_header");
  if (!claims || !["https://accounts.google.com","accounts.google.com"].includes(claims.iss)
      || claims.aud !== clientId
      // Android may have a different authorized-party client than the Web audience.
      // Google's signed audience remains the authoritative backend check.
      || (claims.azp !== undefined && typeof claims.azp !== "string")
      || claims.nonce !== nonce || !/^[0-9]{6,64}$/.test(String(claims.sub || ""))
      || !Number.isSafeInteger(claims.iat) || claims.iat > nowSeconds + 60 || claims.iat < nowSeconds - 3700
      || !Number.isSafeInteger(claims.exp) || claims.exp <= nowSeconds || claims.exp > nowSeconds + 3700
      || (claims.nbf !== undefined && (!Number.isSafeInteger(claims.nbf) || claims.nbf > nowSeconds + 60)))
    throw Error("invalid_google_claims");
  const jwk = await getGoogleSigningKey(fetchKeys, header.kid);
  const publicKey = await crypto.subtle.importKey("jwk", jwk, {name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"}, false, ["verify"]);
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", publicKey, decodeBase64Url(parts[2]),
    new TextEncoder().encode(parts[0] + "." + parts[1]));
  if (!valid) throw Error("invalid_google_signature");
  return {sub:String(claims.sub)};
}
