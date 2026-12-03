// Teste local: lê os .ics das variáveis de ambiente ICS_* e imprime só contagens.
import { expandCalendar, toHttps } from "../src/ics.js";
const from = new Date(Date.now() - 6*3600e3), to = new Date(Date.now() + 14*86400e3);
for (const [nome, k] of [["Pessoal","ICS_PESSOAL"],["Baruk","ICS_BARUK"],["Espaçolaser","ICS_ESPACOLASER"]]) {
  if (!process.env[k]) { console.log(nome, "sem variável", k); continue; }
  const r = await fetch(toHttps(process.env[k]));
  const { eventos } = expandCalendar(await r.text(), nome, from, to);
  console.log(nome, "→", eventos.length, "eventos nos próximos 14 dias", "| dia inteiro:", eventos.filter(e=>e.diaInteiro).length);
  eventos.sort((a,b)=>a.inicio.localeCompare(b.inicio)).slice(0,2).forEach(e=>console.log("   ", e.inicio, "|", e.titulo));
}
