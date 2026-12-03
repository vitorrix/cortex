// Verifica o ID token do Firebase Auth (RS256) e confere se é o dono.
const JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

const b64uToBytes = s => { s = s.replace(/-/g, "+").replace(/_/g, "/"); s += "=".repeat((4 - (s.length % 4)) % 4);
  const bin = atob(s); return Uint8Array.from(bin, c => c.charCodeAt(0)); };
const b64uToJson = s => JSON.parse(new TextDecoder().decode(b64uToBytes(s)));

export async function verifyFirebaseToken(token, { projectId, allowedUid }) {
  if (!token || !allowedUid) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  let header, payload;
  try { header = b64uToJson(parts[0]); payload = b64uToJson(parts[1]); } catch { return null; }
  if (header.alg !== "RS256" || !header.kid) return null;

  const now = Math.floor(Date.now() / 1000);
  if (payload.aud !== projectId) return null;
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;
  if (!payload.exp || payload.exp <= now) return null;
  if (!payload.iat || payload.iat > now + 60) return null;
  if (!payload.sub || payload.sub !== allowedUid) return null;

  const res = await fetch(JWKS_URL, { cf: { cacheTtl: 3600, cacheEverything: true } });
  if (!res.ok) return null;
  const jwk = (await res.json()).keys.find(k => k.kid === header.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64uToBytes(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1]));
  return ok ? payload.sub : null;
}
