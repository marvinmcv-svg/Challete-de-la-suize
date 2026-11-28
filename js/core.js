/* Shared deterministic helpers (browser: window.CHALET_CORE, Node: module.exports).
   Used by the site, the Suiz·IA tools and the tests, so hours, slots, phone checks and
   the WhatsApp message are computed the same way everywhere. */
(function (root, factory) {
  const core = factory();
  if (typeof module === "object" && module.exports) module.exports = core;
  else root.CHALET_CORE = core;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const DAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

  const toMin = (hhmm) => { const [h, m] = String(hhmm).split(":").map(Number); return h * 60 + m; };
  const toHHMM = (min) => { min = ((min % 1440) + 1440) % 1440; return String(Math.floor(min / 60)).padStart(2, "0") + ":" + String(min % 60).padStart(2, "0"); };
  const pad = (n) => String(n).padStart(2, "0");

  /** Local wall-clock parts in the restaurant timezone. */
  function tzNow(tz, date) {
    const d = date || new Date();
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" }).formatToParts(d);
    const g = (t) => parts.find((p) => p.type === t).value;
    const dowMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const date_ = `${g("year")}-${g("month")}-${g("day")}`;
    return { date: date_, dow: dowMap[g("weekday")], mins: (+g("hour") % 24) * 60 + +g("minute"), hhmm: `${pad(+g("hour") % 24)}:${g("minute")}` };
  }

  function dowOf(dateStr) { const [y, m, d] = dateStr.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); }
  function addDays(dateStr, n) { const [y, m, d] = dateStr.split("-").map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`; }
  function isDate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")) && !isNaN(Date.parse(s + "T00:00:00Z")); }
  function isTime(s) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s || "")); }

  function prettyDate(dateStr) {
    const [y, m, d] = dateStr.split("-").map(Number);
    return `${DAYS[dowOf(dateStr)]} ${d} de ${MONTHS[m - 1]}`;
  }

  /** Windows for a date: [{start, end, meal}] in minutes. */
  function windows(hours, dateStr) {
    return (hours[dowOf(dateStr)] || []).map(([a, b]) => ({ start: toMin(a), end: toMin(b) === 0 ? 1440 : toMin(b), meal: toMin(a) < 16 * 60 ? "almuerzo" : "cena" }));
  }

  /** Reservation slots every 30 min, last one 30 min before the window closes. */
  function slots(hours, dateStr, meal) {
    const out = [];
    windows(hours, dateStr).forEach((w) => {
      if (meal && w.meal !== meal) return;
      for (let t = w.start; t <= w.end - 30; t += 30) out.push({ time: toHHMM(t), meal: w.meal });
    });
    return out;
  }

  /** Is HH:MM on dateStr a bookable slot (inside a window, not in the past)? */
  function checkSlot(hours, tz, dateStr, hhmm, now) {
    if (!isDate(dateStr)) return { ok: false, reason: "bad_date" };
    if (!isTime(hhmm)) return { ok: false, reason: "bad_time" };
    const n = tzNow(tz, now);
    if (dateStr < n.date) return { ok: false, reason: "past" };
    if (dateStr > addDays(n.date, 90)) return { ok: false, reason: "too_far" };
    const m = toMin(hhmm);
    const w = windows(hours, dateStr).find((x) => m >= x.start && m <= x.end - 30);
    if (!w) return { ok: false, reason: "closed" };
    if (dateStr === n.date && m < n.mins + 30) return { ok: false, reason: "past" };
    return { ok: true, meal: w.meal };
  }

  /** Live status: open | soon (closing within 30 min) | closed, with next opening. */
  function status(hours, tz, now) {
    const n = tzNow(tz, now);
    const today = windows(hours, n.date);
    for (const w of today) {
      if (n.mins >= w.start && n.mins < w.end) {
        const left = w.end - n.mins;
        return { state: left <= 30 ? "soon" : "open", until: toHHMM(w.end === 1440 ? 0 : w.end), meal: w.meal, now: n };
      }
    }
    const next = today.find((w) => w.start > n.mins);
    if (next) return { state: "closed", opensToday: toHHMM(next.start), now: n };
    const tomorrow = windows(hours, addDays(n.date, 1))[0];
    return { state: "closed", opensTomorrow: tomorrow ? toHHMM(tomorrow.start) : null, now: n };
  }

  function statusText(st) {
    if (st.state === "open") return `Abierto ahora · hasta las ${st.until === "00:00" ? "24:00" : st.until}`;
    if (st.state === "soon") return `Cierra pronto · ${st.until === "00:00" ? "24:00" : st.until}`;
    if (st.opensToday) return `Cerrado · abrimos hoy a las ${st.opensToday}`;
    return `Cerrado · mañana desde las ${st.opensTomorrow}`;
  }

  /** Local mobile: 8 digits starting with 6 or 7 (Bolivia). Returns "591XXXXXXXX" or null. */
  function normalizePhone(raw, prefix, digits) {
    prefix = prefix || "591"; digits = digits || 8;
    let d = String(raw || "").replace(/\D/g, "");
    if (d.startsWith("00")) d = d.slice(2);
    if (d.length === digits + prefix.length && d.startsWith(prefix)) d = d.slice(prefix.length);
    if (d.length !== digits || !/^[67]/.test(d)) return null;
    return prefix + d;
  }

  const money = (n, cur) => `${cur || "Bs"} ${Number(n).toLocaleString("es-BO", { maximumFractionDigits: 2 })}`;

  /** WhatsApp text shared by the funnel and Suiz·IA. */
  function waText(r, cur) {
    const L = [];
    const kind = r.intent === "evento" ? "organizar una *celebración*" : r.intent === "consulta" ? "hacer una *consulta*" : "*reservar una mesa*";
    L.push("Hola Chalet La Suisse 👋", `Quisiera ${kind}.`);
    if (r.intent !== "consulta") {
      if (r.date) L.push(`📅 Fecha: ${prettyDate(r.date)}`);
      if (r.time) L.push(`🕖 Hora: ${r.time}`);
      if (r.party) L.push(`👥 Personas: ${r.party}`);
      if (r.occasion) L.push(`🎉 Ocasión: ${r.occasion}`);
      if (r.lines && r.lines.length) {
        L.push("🍽️ Pre-selección:");
        r.lines.forEach((l) => L.push(`• ${l.qty}× ${l.name} — ${money(l.qty * l.price, cur)}`));
        L.push(`Total estimado: ${money(r.lines.reduce((s, l) => s + l.qty * l.price, 0), cur)}`);
      }
    } else {
      if (r.topic) L.push(`📌 Tema: ${r.topic}`);
      if (r.question) L.push(`❓ ${r.question}`);
    }
    if (r.name) L.push(`👤 Nombre: ${r.name}`);
    if (r.phone) L.push(`📱 WhatsApp: ${String(r.phone).replace(/^591/, "")}`);
    if (r.notes) L.push(`📝 Nota: ${r.notes}`);
    if (r.code) L.push("", `Reserva ${r.code}`);
    if (r.trackUrl) L.push(`Siga su reserva: ${r.trackUrl}`);
    return L.join("\n");
  }

  return { DAYS, MONTHS, toMin, toHHMM, tzNow, dowOf, addDays, isDate, isTime, prettyDate, windows, slots, checkSlot, status, statusText, normalizePhone, money, waText };
});
