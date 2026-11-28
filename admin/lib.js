// Backoffice shared library: Supabase client, state, labels, formatters, UI helpers.
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm";

const CFG = window.CHALET_CONFIG || {};
export const configured = !!(CFG.supabaseUrl && CFG.supabaseKey);
export const sb = configured ? createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { persistSession: true } }) : null;
export const TZ = "America/La_Paz";
export const S = { me: null, stores: [], menu: [], reasons: [] };

export const STATUS = { pending: "Pendiente", confirmed: "Confirmada", seated: "En mesa", completed: "Completada", cancelled: "Cancelada", no_show: "No asistió" };
export const NEXT = { pending: ["confirmed", "Confirmar"], confirmed: ["seated", "Sentar"], seated: ["completed", "Completar"] };
export const CHANNEL = { web: "Web", suizia: "Suiz·IA", whatsapp: "WhatsApp", phone: "Teléfono", walk_in: "Sin reserva" };
export const ROLE = { owner: "Propietario", admin: "Administrador", manager: "Gerente", host: "Recepción", kitchen: "Cocina" };
export const KIND = { reserva: "Reserva", evento: "Celebración" };

export const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const money = (n) => "Bs " + Number(n || 0).toLocaleString("es-BO", { maximumFractionDigits: 2 });
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
export const addDays = (d, n) => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
export const fmtDate = (d) => new Intl.DateTimeFormat("es-BO", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(d + "T12:00:00Z"));
export const fmtDT = (iso) => new Intl.DateTimeFormat("es-BO", { timeZone: TZ, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
export const hhmm = (t) => String(t || "").slice(0, 5);
export const phoneLocal = (p) => String(p || "").replace(/^\+?591/, "");
export const can = (...roles) => S.me && roles.includes(S.me.role);
export const $ = (s, r) => (r || document).querySelector(s);
export const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

const ERR = {
  forbidden: "No tiene permiso para esto.", forbidden_role: "Su rol no permite este cambio.", manager_required: "Requiere un gerente.",
  cancel_reason_required: "Elija un motivo de cancelación.", note_required: "Este motivo necesita una nota.",
  slot_closed: "Fuera del horario de reservas.", slot_past: "Ese horario ya pasó.", slot_full: "Ese horario está completo.",
  invalid_phone: "Teléfono inválido (8 dígitos).", missing_name: "Falta el nombre.", store_paused: "Las reservas en línea están pausadas.",
  weak_password: "La contraseña debe tener al menos 8 caracteres.", email_taken: "Ese correo ya existe.", owner_required: "Solo el propietario puede hacerlo.",
  cannot_demote_self: "No puede cambiar su propio rol ni desactivarse.", rate_limited: "Demasiadas solicitudes.", customer_blocked: "Cliente bloqueado.",
};
export function errMsg(e) {
  const m = String((e && (e.message || e.error_description)) || e || "").trim();
  if (m.startsWith("sold_out:")) return "Agotado: " + m.slice(9);
  return ERR[m] || (/fetch|network/i.test(m) ? "Sin conexión con el servidor." : m || "Ocurrió un error.");
}

let tt;
export function toast(msg, bad) { const t = $("#toast"); t.textContent = msg; t.className = "toast show" + (bad ? " bad" : ""); clearTimeout(tt); tt = setTimeout(() => (t.className = "toast"), 2600); }

export function modal(html, onMount) {
  const m = document.createElement("div"); m.className = "modal"; m.innerHTML = `<div class="modal__c" role="dialog" aria-modal="true">${html}</div>`;
  const close = () => { m.remove(); document.removeEventListener("keydown", k); };
  const k = (e) => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", k);
  m.addEventListener("click", (e) => { if (e.target === m || e.target.closest("[data-close]")) close(); });
  document.body.appendChild(m); if (onMount) onMount(m, close);
  const f = m.querySelector("input,select,textarea,button"); if (f) f.focus();
  return close;
}
export function drawer(title, html, onMount) {
  const sc = document.createElement("div"); sc.className = "scrim";
  const d = document.createElement("aside"); d.className = "drawer"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true");
  d.innerHTML = `<div class="drawer__h"><h2 style="margin:0;font-family:var(--font-display)">${title}</h2><button class="b b--ghost b--sm" data-x>Cerrar</button></div><div class="drawer__b">${html}</div>`;
  const ret = document.activeElement;
  const close = () => { d.classList.remove("open"); sc.remove(); setTimeout(() => d.remove(), 350); document.removeEventListener("keydown", k); if (ret) ret.focus(); };
  const k = (e) => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", k);
  sc.addEventListener("click", close); d.querySelector("[data-x]").addEventListener("click", close);
  document.body.append(sc, d); requestAnimationFrame(() => d.classList.add("open"));
  if (onMount) onMount(d, close);
  return close;
}

let actx = null;
export function unlockAudio() { if (!actx) try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* */ } }
export function beep() {
  if (!actx) return;
  [880, 1320].forEach((f, i) => { const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = f; o.connect(g); g.connect(actx.destination);
    const t = actx.currentTime + i * .18; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.3, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .16); o.start(t); o.stop(t + .17); });
}

export function csv(name, rows) {
  if (!rows.length) return toast("No hay datos para exportar.");
  const keys = Object.keys(rows[0]);
  const q = (v) => { const s = v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const blob = new Blob(["﻿" + [keys.join(","), ...rows.map((r) => keys.map((k) => q(r[k])).join(","))].join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Small SVG bar chart. data = [{label, value}] */
export function bars(data, opts) {
  opts = opts || {}; const W = 640, H = 220, P = 28; const max = Math.max(1, ...data.map((d) => d.value));
  const bw = (W - P * 2) / Math.max(1, data.length);
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.title || "Gráfico")}">
    ${data.map((d, i) => { const h = (d.value / max) * (H - P * 2); const x = P + i * bw + bw * .15; return `<rect x="${x}" y="${H - P - h}" width="${bw * .7}" height="${h}" rx="4" fill="${opts.color || "#ed1c24"}"><title>${esc(d.label)}: ${d.value}</title></rect>
      <text x="${x + bw * .35}" y="${H - 8}" font-size="11" text-anchor="middle" fill="#6a5f56">${esc(d.label)}</text>
      ${d.value ? `<text x="${x + bw * .35}" y="${H - P - h - 5}" font-size="11" text-anchor="middle" fill="#1d1714">${d.value}</text>` : ""}`; }).join("")}
  </svg>`;
}

export async function loadRefs() {
  const [st, mn, rs] = await Promise.all([
    sb.from("stores").select("*").order("sort"),
    sb.from("menu_items").select("*").order("sort"),
    sb.from("cancel_reasons").select("*").order("sort"),
  ]);
  S.stores = st.data || []; S.menu = mn.data || []; S.reasons = rs.data || [];
}
export const myStores = () => (can("owner", "admin") ? S.stores : S.stores.filter((s) => s.id === S.me.store_id));
export const storeName = (id) => (S.stores.find((s) => s.id === id) || {}).name || id;
