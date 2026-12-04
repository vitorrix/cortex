// Verifica o ID token do Firebase Auth (RS256) e confere se é o dono.
const JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

const b64uToBytes = s => { s = s.replace(/-/g, "+").replace(/_/g, "/"); s += "=".repeat((4 - (s.length % 4)) % 4);
  const bin = atob(s); return Uint8Array.from(bin, c => c.charCodeAt(0)); };
const b64uToJson = s => JSON.parse(new TextDecoder().decode(b64uToBytes(s)));

// Devolve { uid } se válido, ou { motivo } com a causa da recusa (sem expor valores).
export async function verifyFirebaseToken(token, { projectId, allowedUid }) {
  const no = motivo => ({ motivo });
  allowedUid = (allowedUid || "").trim();
  if (!token) return no("sem token");
  if (!allowedUid) return no("ALLOWED_UID não configurado no Worker");
  const parts = token.split(".");
  if (parts.length !== 3) return no("token mal formado");
  let header, payload;
  try { header = b64uToJson(parts[0]); payload = b64uToJson(parts[1]); } catch { return no("token ilegível"); }
  if (header.alg !== "RS256" || !header.kid) return no("algoritmo inesperado");

  const now = Math.floor(Date.now() / 1000);
  if (payload.aud !== projectId) return no("projeto do token diferente de FIREBASE_PROJECT_ID");
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) return no("emissor inválido");
  if (!payload.exp || payload.exp <= now) return no("token expirado");
  if (!payload.iat || payload.iat > now + 60) return no("relógio/iat inválido");
  if (!payload.sub || payload.sub !== allowedUid) return no("UID do login diferente do ALLOWED_UID");

  const res = await fetch(JWKS_URL, { cf: { cacheTtl: 3600, cacheEverything: true } });
  if (!res.ok) return no("falha ao buscar chaves do Google");
  const jwk = (await res.json()).keys.find(k => k.kid === header.kid);
  if (!jwk) return no("chave de assinatura não encontrada");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64uToBytes(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1]));
  return ok ? { uid: payload.sub } : no("assinatura inválida");
}
