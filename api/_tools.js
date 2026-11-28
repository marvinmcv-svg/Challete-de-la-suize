/* Suiz·IA deterministic tools. The model proposes; this file validates and executes.
   Every price, total, hour and reservation fact is computed here from js/data.js. */
"use strict";
const crypto = require("crypto");
const D = require("../js/data.js");
const C = require("../js/core.js");

const CAT = D.catalog();
const TZ = D.config.timezone, CUR = D.config.currency;
const BRANCH = D.branches[0];
const money = (n) => C.money(n, CUR);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SIG = Object.fromEntries(D.signatures.map((s) => [s.id, s]));

/* ---------- search ---------- */
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9ñ\s-]/g, " ").replace(/\s+/g, " ").trim();
// local word / English / slang → menu words. Multi-word keys consume their words.
const SYNONYMS = {
  "sin carne": "__veg", vegetariano: "__veg", vegetariana: "__veg", vegano: "__veg", veggie: "__veg", vegetarian: "__veg",
  dessert: "postres", desserts: "postres", postre: "postres", dulce: "postres", sweet: "postres",
  starter: "entradas", starters: "entradas", entrada: "entradas", picada: "entradas", piqueo: "entradas", appetizer: "entradas",
  main: "platos", mains: "platos", plato: "platos", fondo: "platos", segundo: "platos",
  steak: "bife", carne: "bife", res: "bife", beef: "bife", lomo: "bife", churrasco: "bife",
  fish: "salmon", pescado: "salmon", salmon: "salmon",
  seafood: "mariscos", mariscos: "mariscos", "frutos de mar": "mariscos", shrimp: "langostinos", camarones: "langostinos", camaron: "langostinos", pulpo: "pulpo", octopus: "pulpo",
  pasta: "linguini", linguine: "linguini", fideo: "linguini", tallarin: "linguini",
  pork: "cerdo", chancho: "cerdo",
  soup: "sopa", sopa: "sopa", caldo: "sopa",
  chocolate: "chocolate", fondue: "fondue", "creme brulee": "creme-brulee", "crema quemada": "creme-brulee",
  spicy: "aji", picante: "aji",
};
const MEAT_WORDS = ["cerdo", "bife", "res", "corvina", "pulpo", "langostinos", "salmon", "mariscos", "frutos", "mar"];

function tokens(q) {
  let words = norm(q).split(" ").filter(Boolean);
  const out = []; const without = [];
  for (let i = 0; i < words.length; i++) {
    if ((words[i] === "sin" || words[i] === "without" || words[i] === "no") && words[i + 1]) {
      const two = words[i] + " " + words[i + 1];
      if (SYNONYMS[two]) { out.push(SYNONYMS[two]); i++; continue; }
      without.push(SYNONYMS[words[i + 1]] || words[i + 1]); i++; continue;
    }
    const two = words[i] + " " + (words[i + 1] || ""), three = two + " " + (words[i + 2] || "");
    if (SYNONYMS[three.trim()] && words[i + 2]) { out.push(SYNONYMS[three.trim()]); i += 2; continue; }
    if (SYNONYMS[two.trim()] && words[i + 1]) { out.push(SYNONYMS[two.trim()]); i++; continue; }
    out.push(SYNONYMS[words[i]] || words[i]);
  }
  return { want: out.filter((w) => w.length > 1 && !["de", "la", "el", "con", "y", "un", "una", "los", "las", "que", "algo", "quiero", "tienen", "hay", "me", "por", "favor", "a", "en"].includes(w)), without };
}
const wordsOf = (it) => norm([it.name, it.desc, it.en, it.cat, it.id.replace(/-/g, " ")].join(" ")).split(" ");
const hit = (ws, t) => ws.some((w) => w.startsWith(t)); // whole-word prefix match

function searchMenu(query) {
  const { want, without } = tokens(query);
  const items = Object.values(CAT);
  const veg = want.includes("__veg") || without.some((w) => ["carne", "bife", "meat"].includes(w));
  let scored = items.map((it) => {
    const ws = wordsOf(it); let score = 0;
    want.forEach((t) => { if (t === "__veg") return; if (t === it.cat) score += 3; else if (hit(ws, t)) score += 2; });
    if (veg && it.veg) score += 3;
    if (without.some((t) => hit(ws, t))) score -= 10;
    if (veg && !it.veg && ws.some((w) => MEAT_WORDS.includes(w))) score -= 10;
    return { it, score };
  }).filter((x) => x.score > 0);
  scored.sort((a, b) => b.score - a.score || (a.it.kind === "main" ? -1 : 1) || a.it.price - b.it.price);
  const sig = D.signatures.filter((s) => want.some((t) => t !== "__veg" && hit(norm(s.name + " " + s.cat).split(" "), t))).slice(0, 4);
  return {
    results: scored.slice(0, 6).map(({ it }) => ({ id: it.id, name: it.name, price: it.price, price_text: money(it.price), category: it.cat, desc: it.desc, meat_free: it.veg })),
    house_classics_without_public_price: sig.map((s) => ({ id: s.id, name: s.name, category: s.cat })),
    note: veg ? "Solo los postres de la carta publicada son sin carne. Para platos vegetarianos o sin gluten, el equipo ofrece opciones: se consultan con el mesero o por WhatsApp." : undefined,
    empty: !scored.length && !sig.length,
  };
}

/* ---------- resolve ids / names ---------- */
function resolve(ref) {
  if (!ref) return { none: true };
  if (CAT[ref]) return { item: CAT[ref] };
  const q = norm(ref);
  const exact = Object.values(CAT).find((it) => norm(it.name) === q);
  if (exact) return { item: exact };
  if (SIG[ref] || D.signatures.find((s) => norm(s.name) === q)) return { signature: SIG[ref] || D.signatures.find((s) => norm(s.name) === q) };
  const r = searchMenu(ref).results;
  if (r.length === 1) return { item: CAT[r[0].id] };
  if (r.length > 1) {
    const top = r.filter((x) => norm(x.name).includes(q) || q.includes(norm(x.name)));
    if (top.length === 1) return { item: CAT[top[0].id] };
    return { options: r.slice(0, 4).map((x) => ({ id: x.id, name: x.name, price_text: x.price_text })) };
  }
  const sig = D.signatures.find((s) => norm(s.name).includes(q));
  if (sig) return { signature: sig };
  return { none: true };
}

/* ---------- state ---------- */
function sanitizeState(s, now) {
  s = s && typeof s === "object" ? s : {};
  const cartIn = s.cart && typeof s.cart === "object" ? s.cart : {};
  const cart = {};
  Object.keys(cartIn).slice(0, 30).forEach((k) => { if (CAT[k]) cart[k] = Math.max(1, Math.min(50, parseInt(cartIn[k], 10) || 1)); });
  const prevCart = {};
  if (s.prevCart && typeof s.prevCart === "object") Object.keys(s.prevCart).slice(0, 30).forEach((k) => { if (CAT[k]) prevCart[k] = Math.max(1, Math.min(50, parseInt(s.prevCart[k], 10) || 1)); });
  const o = s.order && typeof s.order === "object" ? s.order : {};
  const str = (v, n) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n) : "");
  const order = {};
  if (["reserva", "evento"].includes(o.kind)) order.kind = o.kind;
  if (C.isDate(o.date)) order.date = o.date;
  if (C.isTime(o.time) && order.date && C.checkSlot(D.hours, TZ, order.date, o.time, now).ok) order.time = o.time;
  const party = parseInt(o.party, 10); if (party >= 1 && party <= 200) order.party = party;
  if (str(o.occasion, 60)) order.occasion = str(o.occasion, 60);
  if (str(o.name, 80).length >= 2) order.name = str(o.name, 80);
  const ph = C.normalizePhone(o.phone, D.config.phonePrefix, D.config.phoneDigits); if (ph) order.phone = ph;
  if (str(o.notes, 300)) order.notes = str(o.notes, 300);
  const stage = ["browsing", "awaiting_confirmation", "placed"].includes(s.stage) ? s.stage : "browsing";
  const history = (Array.isArray(s.history) ? s.history : []).slice(0, 3).map((h) => {
    const hc = {}; if (h && h.cart && typeof h.cart === "object") Object.keys(h.cart).slice(0, 30).forEach((k) => { if (CAT[k]) hc[k] = Math.max(1, Math.min(50, parseInt(h.cart[k], 10) || 1)); });
    return { id: str(h && h.id, 20), at: Number(h && h.at) || 0, date: C.isDate(h && h.date) ? h.date : null, time: C.isTime(h && h.time) ? h.time : null, party: parseInt(h && h.party, 10) || null, cart: hc, track: h && UUID.test(h.track || "") ? h.track : null };
  }).filter((h) => h.id);
  return {
    cart, prevCart, order, stage,
    token: typeof s.token === "string" && /^[a-f0-9]{16}$/.test(s.token) ? s.token : null,
    placed: s.placed && typeof s.placed === "object" && typeof s.placed.token === "string" ? { token: s.placed.token, code: str(s.placed.code, 20), url: typeof s.placed.url === "string" && s.placed.url.startsWith("https://wa.me/") ? s.placed.url : null, track: UUID.test(s.placed.track || "") ? s.placed.track : null } : null,
    upsold: !!s.upsold, newsShown: !!s.newsShown, history,
  };
}

const lines = (cart) => Object.entries(cart).map(([id, qty]) => ({ id, name: CAT[id].name, qty, price: CAT[id].price, line_total: qty * CAT[id].price }));
const total = (cart) => lines(cart).reduce((s, l) => s + l.line_total, 0);
const cartView = (cart) => ({ lines: lines(cart).map((l) => ({ ...l, line_total_text: money(l.line_total) })), total: total(cart), total_text: money(total(cart)), note: "La pre-selección es opcional y se paga en el restaurante." });
const tokenFor = (st) => crypto.createHash("sha256").update(JSON.stringify([Object.entries(st.cart).sort(), st.order])).digest("hex").slice(0, 16);
const localCode = (token) => "CS-" + token.slice(0, 5).toUpperCase().replace(/[01OIL]/g, "X");

/* ---------- session ---------- */
function createSession(rawState, opts) {
  opts = opts || {};
  const now = opts.now || new Date();
  const st = sanitizeState(rawState, now);
  const events = [];
  const emit = (e) => events.push(e);
  const emitCart = () => emit({ type: "cart", cart: Object.assign({}, st.cart) });
  const siteUrl = (opts.siteUrl || "https://chalet-la-suisse.vercel.app").replace(/\/$/, "");
  const trackPath = opts.trackPath || "/reserva/";
  const log = opts.log || ((o) => console.log(JSON.stringify(o)));
  const invalidate = () => { if (st.stage === "awaiting_confirmation") { st.stage = "browsing"; st.token = null; } };
  const snapshot = () => { st.prevCart = Object.assign({}, st.cart); };

  const tools = {
    search_menu({ query }) {
      const r = searchMenu(query || "");
      if (r.empty) log({ evt: "suizia_miss", text: String(query).slice(0, 120), reason: "search_empty" });
      return r;
    },
    get_item_details({ item }) {
      const r = resolve(item);
      if (r.options) return { ambiguous: true, options: r.options };
      if (r.signature) return { id: r.signature.id, name: r.signature.name, category: r.signature.cat, house_classic: true, price: null, note: "Clásico de la casa: no tiene precio publicado ni se pre-ordena en línea. Disponibilidad y precio se consultan con el equipo.", allergens: "No tenemos información de alérgenos publicada; consulte al restaurante." };
      if (!r.item) return { found: false };
      const it = r.item;
      return { id: it.id, name: it.name, price: it.price, price_text: money(it.price), category: it.cat, size: it.size, ingredients: it.desc, english: it.en, meat_free: it.veg, allergens: "No tenemos información de alérgenos publicada; consulte al restaurante antes de pedir." };
    },
    get_whats_new() {
      st.newsShown = true;
      return {
        menu_highlights: Object.values(CAT).map((it) => ({ id: it.id, name: it.name, price_text: money(it.price), category: it.cat })),
        house_classics: D.signatures.slice(0, 8).map((s) => s.name),
        promotions: "No hay promociones publicadas.",
        status: C.statusText(C.status(D.hours, TZ, now)),
      };
    },
    get_branches() {
      const s = C.status(D.hours, TZ, now);
      return { name: BRANCH.name, address: BRANCH.address, near: BRANCH.near, phone: D.config.landlineLabel, whatsapp: "7044 1133", status: s.state, status_text: C.statusText(s),
        hours: Object.fromEntries([1, 2, 3, 4, 5, 6, 0].map((d) => [C.DAYS[d], D.hours[d].map(([a, b]) => `${a}–${b}`).join(" y ")])), amenities: D.amenities };
    },
    get_deals() {
      return { promotions: [], note: "El Chalet no tiene promociones publicadas. No invente descuentos.", cart: cartView(st.cart) };
    },
    cart_add({ items }) {
      if (!Array.isArray(items) || !items.length) return { error: "Indique qué plato añadir." };
      const added = [], problems = [];
      snapshot();
      for (const x of items.slice(0, 10)) {
        const r = resolve(x && x.item);
        if (r.options) { problems.push({ item: x.item, ambiguous: true, options: r.options }); continue; }
        if (r.signature) { problems.push({ item: x.item, house_classic: true, note: "Clásico de la casa sin precio publicado: no se pre-ordena en línea; se pide en la mesa." }); continue; }
        if (!r.item) { problems.push({ item: x.item, not_found: true }); log({ evt: "suizia_miss", text: String(x && x.item).slice(0, 120), reason: "cart_add_not_found" }); continue; }
        if (!st.cart[r.item.id] && Object.keys(st.cart).length >= 30) { problems.push({ item: x.item, error: "max_lines" }); continue; }
        const q = Math.max(1, Math.min(50, parseInt(x.qty, 10) || 1));
        st.cart[r.item.id] = Math.min(50, (st.cart[r.item.id] || 0) + q);
        added.push({ id: r.item.id, name: r.item.name, qty: q });
      }
      if (added.length) { invalidate(); emitCart(); }
      return { added, problems, cart: cartView(st.cart) };
    },
    cart_remove({ item }) {
      const r = resolve(item); const id = r.item && r.item.id;
      if (!id || !st.cart[id]) return { error: "Ese plato no está en la selección.", cart: cartView(st.cart) };
      snapshot(); delete st.cart[id]; invalidate(); emitCart();
      return { removed: CAT[id].name, cart: cartView(st.cart) };
    },
    cart_set_qty({ item, qty }) {
      const r = resolve(item); const id = r.item && r.item.id;
      if (!id) return { error: "No encontré ese plato." };
      snapshot(); const q = parseInt(qty, 10);
      if (!(q > 0)) delete st.cart[id]; else st.cart[id] = Math.min(50, q);
      invalidate(); emitCart(); return { cart: cartView(st.cart) };
    },
    cart_clear() { snapshot(); st.cart = {}; invalidate(); emitCart(); return { cart: cartView(st.cart) }; },
    cart_view() { return cartView(st.cart); },
    cart_undo() { const prev = st.prevCart; st.prevCart = Object.assign({}, st.cart); st.cart = prev || {}; invalidate(); emitCart(); return { cart: cartView(st.cart) }; },
    suggest_upsell() {
      if (st.upsold) return { suggestion: null, note: "Ya sugirió algo en esta conversación." };
      const L = lines(st.cart);
      if (!L.length) return { suggestion: null };
      if (!L.some((l) => CAT[l.id].kind === "dessert")) {
        st.upsold = true;
        const d = Object.values(CAT).filter((x) => x.kind === "dessert").sort((a, b) => a.price - b.price)[0];
        return { suggestion: { id: d.id, name: d.name, price_text: money(d.price), reason: "postre para cerrar" }, total_if_accepted: money(total(st.cart) + d.price) };
      }
      return { suggestion: null };
    },
    get_my_orders() {
      return { reservations: st.history.map((h, i) => ({ index: i + 1, code: h.id, date: h.date ? C.prettyDate(h.date) : null, time: h.time, party: h.party, dishes: lines(h.cart).map((l) => `${l.qty}× ${l.name}`) })) };
    },
    reorder({ index }) {
      const h = st.history[(parseInt(index, 10) || 1) - 1];
      if (!h) return { error: "No hay reservas anteriores en este dispositivo." };
      snapshot(); st.cart = Object.assign({}, h.cart);
      if (h.party) st.order.party = h.party;
      invalidate(); emitCart();
      return { loaded: h.id, cart: cartView(st.cart), party: h.party, note: "Falta elegir fecha y hora nuevas." };
    },
    set_order_details(a) {
      a = a || {};
      const errors = [];
      if (a.kind !== undefined) { if (["reserva", "evento"].includes(a.kind)) st.order.kind = a.kind; else errors.push("kind: use reserva o evento"); }
      if (a.date !== undefined) {
        if (!C.isDate(a.date)) errors.push("date: formato AAAA-MM-DD");
        else if (a.date < C.tzNow(TZ, now).date) errors.push("date: esa fecha ya pasó");
        else if (a.date > C.addDays(C.tzNow(TZ, now).date, 90)) errors.push("date: aceptamos reservas hasta 90 días antes");
        else { st.order.date = a.date; if (st.order.time && !C.checkSlot(D.hours, TZ, st.order.date, st.order.time, now).ok) delete st.order.time; }
      }
      if (a.time !== undefined) {
        if (!st.order.date) errors.push("time: primero necesito la fecha");
        else {
          const c = C.checkSlot(D.hours, TZ, st.order.date, a.time, now);
          if (c.ok) st.order.time = a.time;
          else errors.push(`time: ${({ closed: "fuera del horario de reservas", past: "esa hora ya pasó (mínimo 30 min de anticipación)", bad_time: "formato HH:MM" })[c.reason] || c.reason}. Horas válidas: ${C.slots(D.hours, st.order.date).filter((x) => C.checkSlot(D.hours, TZ, st.order.date, x.time, now).ok).map((x) => x.time).join(", ") || "ninguna ese día"}`);
        }
      }
      if (a.party !== undefined) { const p = parseInt(a.party, 10); if (p >= 1 && p <= 200) { st.order.party = p; if (p > 20) st.order.kind = "evento"; } else errors.push("party: número de personas inválido"); }
      if (a.occasion !== undefined) st.order.occasion = String(a.occasion).slice(0, 60);
      if (a.name !== undefined) { const n = String(a.name).trim().slice(0, 80); if (n.length >= 2) st.order.name = n; else errors.push("name: muy corto"); }
      if (a.phone !== undefined) { const ph = C.normalizePhone(a.phone, D.config.phonePrefix, D.config.phoneDigits); if (ph) st.order.phone = ph; else errors.push("phone: WhatsApp boliviano de 8 dígitos que empiece con 6 o 7"); }
      if (a.notes !== undefined) st.order.notes = String(a.notes).slice(0, 300);
      invalidate();
      const missing = ["date", "time", "party", "name", "phone"].filter((k) => !st.order[k]);
      return { saved: Object.assign({}, st.order, st.order.date ? { date_text: C.prettyDate(st.order.date) } : {}), errors, missing };
    },
    prepare_order() {
      const missing = ["date", "time", "party", "name", "phone"].filter((k) => !st.order[k]);
      if (missing.length) return { ready: false, missing };
      const c = C.checkSlot(D.hours, TZ, st.order.date, st.order.time, now);
      if (!c.ok) { delete st.order.time; return { ready: false, missing: ["time"], error: "Ese horario ya no está disponible." }; }
      st.token = tokenFor(st); st.stage = "awaiting_confirmation";
      const L = lines(st.cart);
      const summary = [
        `**${st.order.kind === "evento" ? "Celebración" : "Reserva"}** · ${C.prettyDate(st.order.date)} · ${st.order.time}`,
        `- ${st.order.party} ${st.order.party === 1 ? "persona" : "personas"}${st.order.occasion ? " · " + st.order.occasion : ""}`,
        ...L.map((l) => `- ${l.qty}× ${l.name} — ${money(l.line_total)}`),
        ...(L.length ? [`**Total estimado: ${money(total(st.cart))}** (se paga en el restaurante)`] : []),
        `- A nombre de ${st.order.name} · WhatsApp ${st.order.phone.replace(/^591/, "")}`,
        ...(st.order.notes ? [`- Nota: ${st.order.notes}`] : []),
      ].join("\n");
      emit({ type: "readback", summary });
      return { ready: true, summary, instruction: "Muestre el resumen, pregunte si confirma y TERMINE el turno. No diga 'confirmado'." };
    },
    place_order({ token }) {
      if (st.placed && st.placed.token === token) {
        emit({ type: "order", id: st.placed.code, url: st.placed.url, track: st.placed.track ? `${siteUrl}${trackPath}?t=${st.placed.track}` : null, branch: BRANCH.name, total: total(st.cart) });
        return { duplicate: true, code: st.placed.code };
      }
      if (st.stage !== "awaiting_confirmation" || !st.token || token !== st.token || tokenFor(st) !== st.token) return { error: "token_mismatch", instruction: "Algo cambió: vuelva a llamar prepare_order y pida confirmación." };
      const code = localCode(st.token);
      const text = C.waText({ intent: st.order.kind || "reserva", date: st.order.date, time: st.order.time, party: st.order.party, occasion: st.order.occasion, lines: lines(st.cart), name: st.order.name, phone: st.order.phone, notes: st.order.notes, code }, CUR);
      const url = `https://wa.me/${BRANCH.whatsapp}?text=${encodeURIComponent(text)}`;
      st.stage = "placed";
      st.placed = { token: st.token, code, url, track: null };
      const entry = { id: code, at: now.getTime(), date: st.order.date, time: st.order.time, party: st.order.party, cart: Object.assign({}, st.cart), track: null };
      st.history = [entry, ...st.history.filter((h) => h.id !== code)].slice(0, 3);
      emit({ type: "order", id: code, url, track: null, branch: BRANCH.name, total: total(st.cart), entry });
      return { placed: true, code, instruction: "Diga que toque el botón verde para enviarla por WhatsApp; el equipo la confirmará." };
    },
    get_order_status() {
      const h = st.history[0];
      if (!h) return { found: false, note: "No hay reservas en este dispositivo." };
      if (h.track) emit({ type: "track", url: `${siteUrl}${trackPath}?t=${h.track}`, code: h.id });
      emit({ type: "handoff", url: `https://wa.me/${BRANCH.whatsapp}?text=${encodeURIComponent(`Hola, consulto por mi reserva ${h.id}`)}`, to: BRANCH.name });
      return { code: h.id, date: h.date ? C.prettyDate(h.date) : null, time: h.time, party: h.party, live_status: null, note: h.track ? "Hay botón para ver el estado en línea." : "El estado lo confirma el equipo por WhatsApp." };
    },
    handoff_to_human({ reason, summary }) {
      const text = `Hola Chalet La Suisse. ${String(reason || "Necesito ayuda").slice(0, 120)}${summary ? "\n" + String(summary).slice(0, 400) : ""}`;
      emit({ type: "handoff", url: `https://wa.me/${BRANCH.whatsapp}?text=${encodeURIComponent(text)}`, to: BRANCH.name });
      return { ok: true, note: "Apareció un botón para hablar con el equipo por WhatsApp. No escriba el enlace." };
    },
    show_options({ options }) {
      const o = (Array.isArray(options) ? options : []).map((x) => String(x).slice(0, 40)).filter(Boolean).slice(0, 4);
      if (o.length >= 2) emit({ type: "options", options: o });
      return { shown: o.length >= 2 };
    },
    log_miss({ text, reason }) { log({ evt: "suizia_miss", text: String(text || "").slice(0, 200), reason: String(reason || "").slice(0, 80) }); return { ok: true }; },
  };

  async function run(name, args) {
    if (!tools[name]) return { error: "unknown_tool" };
    try { return await tools[name](args || {}); } catch (e) { log({ evt: "suizia_tool_error", name, msg: String(e && e.message) }); return { error: "tool_failed" }; }
  }
  return { state: st, events, run, tools, cartTotal: () => total(st.cart), lines: () => lines(st.cart) };
}

/* ---------- JSON schemas (valid for Anthropic input_schema and OpenAI parameters) ---------- */
const obj = (properties, required) => ({ type: "object", properties, required: required || [], additionalProperties: false });
const SCHEMAS = [
  ["search_menu", "Busca platos de la carta por nombre, ingrediente o tipo (ej. 'sin carne', 'pescado', 'postres').", obj({ query: { type: "string" } }, ["query"])],
  ["get_item_details", "Precio, ingredientes y aviso de alérgenos de un plato (id o nombre).", obj({ item: { type: "string" } }, ["item"])],
  ["get_whats_new", "Platos destacados de la carta y clásicos de la casa.", obj({})],
  ["get_branches", "Dirección, teléfono, horario de reservas y si está abierto ahora.", obj({})],
  ["get_deals", "Promociones vigentes (normalmente ninguna) y la selección actual.", obj({})],
  ["cart_add", "Añade platos de la carta a la pre-selección del cliente.", obj({ items: { type: "array", items: obj({ item: { type: "string" }, qty: { type: "integer" } }, ["item"]) } }, ["items"])],
  ["cart_remove", "Quita un plato de la pre-selección.", obj({ item: { type: "string" } }, ["item"])],
  ["cart_set_qty", "Cambia la cantidad de un plato (0 lo quita).", obj({ item: { type: "string" }, qty: { type: "integer" } }, ["item", "qty"])],
  ["cart_clear", "Vacía la pre-selección.", obj({})],
  ["cart_view", "Muestra la pre-selección y su total.", obj({})],
  ["cart_undo", "Deshace el último cambio de la pre-selección.", obj({})],
  ["suggest_upsell", "Una sola sugerencia por conversación (postre).", obj({})],
  ["get_my_orders", "Reservas anteriores en este dispositivo (Mi Reserva).", obj({})],
  ["reorder", "Carga la selección de una reserva anterior (índice 1–3).", obj({ index: { type: "integer" } }, ["index"])],
  ["set_order_details", "Guarda datos de la reserva. date AAAA-MM-DD, time HH:MM (24 h), party = personas, phone = WhatsApp de 8 dígitos. Devuelve lo que falta.", obj({ kind: { type: "string", enum: ["reserva", "evento"] }, date: { type: "string" }, time: { type: "string" }, party: { type: "integer" }, occasion: { type: "string" }, name: { type: "string" }, phone: { type: "string" }, notes: { type: "string" } })],
  ["prepare_order", "Comprueba que la reserva está completa y muestra el resumen para confirmar.", obj({})],
  ["place_order", "Registra la reserva SOLO después de un 'sí' explícito al resumen.", obj({ token: { type: "string" } }, ["token"])],
  ["get_order_status", "Estado de la última reserva del cliente.", obj({})],
  ["handoff_to_human", "Botón de WhatsApp para hablar con el equipo (quejas, eventos grandes, alergias severas…).", obj({ reason: { type: "string" }, summary: { type: "string" } }, ["reason"])],
  ["show_options", "Muestra 2–4 botones de respuesta rápida.", obj({ options: { type: "array", items: { type: "string" } } }, ["options"])],
  ["log_miss", "Registra algo que el cliente pidió y no supimos responder.", obj({ text: { type: "string" }, reason: { type: "string" } }, ["text", "reason"])],
];
const anthropicTools = () => SCHEMAS.map(([name, description, input_schema]) => ({ name, description, input_schema }));
const openaiTools = () => SCHEMAS.map(([name, description, parameters]) => ({ type: "function", function: { name, description, parameters } }));

const YES = /^(s[ií]+|si+p?|dale|ok(ay)?|okey|de acuerdo|confirm(o|ar|ado|a)?|claro|perfecto|listo|adelante|va|vale|correcto|exacto|eso|as[ií] es|yes|yep|sure|go ahead|por supuesto|confirmamos|hag[aá]mosla|reserv[ae])\b/;
const NOT_YES = /\b(no|pero|cambi|quit|saca|agreg|añad|anad|aumenta|espera|mejor|otra|otro|change|remove|add|wait|but)\w*/;
function isYes(text) {
  const t = norm(text).replace(/[^a-zñ\s]/g, " ").trim();
  if (!t || t.length > 60) return false;
  if (NOT_YES.test(t)) return false;
  return YES.test(t);
}

module.exports = { createSession, sanitizeState, searchMenu, resolve, isYes, anthropicTools, openaiTools, SCHEMAS, SYNONYMS, CAT, money, UUID };
