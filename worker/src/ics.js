// Lê .ics do iCloud e devolve os eventos de uma janela de tempo, com recorrências expandidas.
import ICAL from "ical.js";

export function toHttps(url) {
  return String(url || "").trim().replace(/^webcal:\/\//i, "https://");
}

export function expandCalendar(icsText, fallbackName, from, to, maxPerEvent = 400) {
  const root = new ICAL.Component(ICAL.parse(icsText));
  const calName = root.getFirstPropertyValue("x-wr-calname") || fallbackName;

  for (const tz of root.getAllSubcomponents("vtimezone")) {
    const id = tz.getFirstPropertyValue("tzid");
    if (id && !ICAL.TimezoneService.has(id)) ICAL.TimezoneService.register(tz);
  }

  const vevents = root.getAllSubcomponents("vevent");
  const masters = new Map(), exceptions = [];
  for (const v of vevents) {
    const ev = new ICAL.Event(v);
    if (ev.isRecurrenceException()) exceptions.push(ev);
    else masters.set(ev.uid, ev);
  }
  for (const ex of exceptions) { const m = masters.get(ex.uid); if (m) m.relateException(ex); }

  const out = [];
  const push = (ev, start, end, details) => {
    const s = start.toJSDate(), e = end ? end.toJSDate() : s;
    if (e < from || s > to) return;
    const src = details ? details.item : ev;
    out.push({
      calendario: calName,
      titulo: src.summary || "(sem título)",
      inicio: s.toISOString(),
      fim: e.toISOString(),
      diaInteiro: start.isDate,
      local: src.location || ""
    });
  };

  for (const ev of masters.values()) {
    if (ev.isRecurring()) {
      const it = ev.iterator();
      let n = 0, next;
      while ((next = it.next()) && n++ < maxPerEvent) {
        if (next.toJSDate() > to) break;
        const d = ev.getOccurrenceDetails(next);
        push(ev, d.startDate, d.endDate, d);
      }
    } else {
      push(ev, ev.startDate, ev.endDate, null);
    }
  }
  return { calendario: calName, eventos: out };
}
