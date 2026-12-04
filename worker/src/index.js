// Córtex · agenda. Só responde ao dono (ID token do Firebase). Os links .ics ficam em segredos do Worker.
import { verifyFirebaseToken } from "./auth.js";
import { expandCalendar, toHttps } from "./ics.js";

const CALS = [["Pessoal", "ICS_PESSOAL"], ["Baruk", "ICS_BARUK"], ["Espaçolaser", "ICS_ESPACOLASER"]];
const DIA = 86400000;

export default {
  async fetch(req, env) {
    const cors = {
      "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN,
      "Access-Control-Allow-Headers": "Authorization",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Vary": "Origin"
    };
    const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });

    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (req.method !== "GET") return json({ erro: "método não permitido" }, 405);

    const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const v = await verifyFirebaseToken(bearer, { projectId: env.FIREBASE_PROJECT_ID, allowedUid: env.ALLOWED_UID });
    if (!v.uid) return json({ erro: "não autorizado", motivo: v.motivo }, 401);

    const url = new URL(req.url);
    const dias = Math.min(60, Math.max(1, parseInt(url.searchParams.get("dias") || "14", 10) || 14));
    const from = new Date(Date.now() - 6 * 3600 * 1000);
    const to = new Date(Date.now() + dias * DIA);

    const eventos = [], falhas = [];
    await Promise.all(CALS.map(async ([nome, chave]) => {
      const link = toHttps(env[chave]);
      if (!link) { falhas.push(`${nome} (segredo ${chave} vazio)`); return; }
      try {
        const r = await fetch(link, { cf: { cacheTtl: 300, cacheEverything: true } });
        if (!r.ok) throw new Error("http " + r.status);
        eventos.push(...expandCalendar(await r.text(), nome, from, to).eventos);
      } catch (e) {
        // Nunca repetir e.message: pode conter o valor do segredo.
        const m = /^http \d{3}$/.test((e && e.message) || "") ? e.message : (e instanceof TypeError ? "link inválido no segredo" : "falha ao ler o calendário");
        falhas.push(`${nome} (${m})`);
      }
    }));
    eventos.sort((a, b) => a.inicio.localeCompare(b.inicio));
    return json({ geradoEm: new Date().toISOString(), dias, falhas, eventos });
  }
};
