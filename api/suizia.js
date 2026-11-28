/* Suiz·IA — Chalet La Suisse reservation assistant.
   POST { messages, state, channel } → NDJSON stream of events (see README). */
"use strict";
const T = require("./_tools.js");
const P = require("./_prompt.js");
const B = require("./_backend.js");
const CFG = require("../js/config.js");
const C = require("../js/core.js");
const D = require("../js/data.js");

const hits = new Map();
function limited(ip) {
  const now = Date.now(), w = (hits.get(ip) || []).filter((t) => now - t < 60000);
  w.push(now); hits.set(ip, w);
  if (hits.size > 5000) hits.clear();
  return w.length > 15;
}
function provider() {
  const forced = (process.env.SUIZIA_PROVIDER || "").toLowerCase();
  if (forced === "nvidia" && process.env.NVIDIA_API_KEY) return "nvidia";
  if (forced === "anthropic" && process.env.ANTHROPIC_API_KEY) return "anthropic";
  if (!forced && process.env.NVIDIA_API_KEY) return "nvidia";
  if (!forced && process.env.ANTHROPIC_API_KEY) return "anthropic";
  return null;
}
function cleanMessages(m) {
  return (Array.isArray(m) ? m : []).filter((x) => x && (x.role === "user" || x.role === "assistant") && typeof x.content === "string" && x.content.trim())
    .slice(-16).map((x) => ({ role: x.role, content: x.content.slice(0, 1200) }))
    .filter((x, i, a) => !(i === 0 && x.role === "assistant") || a.length === 1);
}

/** Records a placed reservation in Supabase and patches the order event. */
async function record(session, emitOrder) {
  const st = session.state, o = st.order;
  const ev = session.events.filter((e) => e.type === "order").pop();
  if (!ev || !st.placed) return {};
  const r = await B.placeReservation({
    client_ref: `suizia-${st.placed.token}-${o.phone}`, channel: "suizia", store: D.branches[0].id, kind: o.kind || "reserva",
    date: o.date, time: o.time, party: o.party, occasion: o.occasion || null, customer_name: o.name, customer_phone: o.phone, notes: o.notes || null,
    items: Object.entries(st.cart).map(([id, qty]) => ({ id, qty })),
  });
  if (r.ok && r.data && r.data.code) {
    const site = (CFG.siteUrl || "").replace(/\/$/, ""), track = r.data.tracking_token;
    const trackUrl = `${site}${CFG.trackPath}?t=${track}`;
    const text = C.waText({ intent: o.kind || "reserva", date: o.date, time: o.time, party: o.party, occasion: o.occasion, lines: session.lines(), name: o.name, phone: o.phone, notes: o.notes, code: r.data.code, trackUrl }, "Bs");
    const url = `https://wa.me/${D.branches[0].whatsapp}?text=${encodeURIComponent(text)}`;
    const old = st.placed.code;
    st.placed = Object.assign(st.placed, { code: r.data.code, url, track });
    st.history = st.history.map((h) => (h.id === old ? Object.assign(h, { id: r.data.code, track }) : h));
    Object.assign(ev, { id: r.data.code, url, track: trackUrl, entry: st.history[0] });
    return {};
  }
  if (r.error) {
    // business error → undo placement, back to confirmation
    session.events.splice(session.events.indexOf(ev), 1);
    st.history = st.history.filter((h) => h.id !== st.placed.code);
    st.placed = null; st.stage = "awaiting_confirmation";
    const plain = { store_paused: "por ahora no se toman reservas en línea", slot_full: "ese horario ya está completo", slot_closed: "ese horario está fuera del horario de reservas", slot_past: "esa hora ya pasó", invalid_phone: "el número de WhatsApp no es válido", rate_limited: "hubo demasiadas solicitudes seguidas", customer_blocked: "no se puede registrar en línea; debe llamar al restaurante" }[r.error]
      || (r.error.startsWith("sold_out:") ? `hoy no hay ${r.error.slice(9)}` : "no se pudo registrar");
    return { backendError: plain };
  }
  console.log(JSON.stringify({ evt: "suizia_backend_unreachable", code: st.placed.code, reason: r.reason }));
  return {};
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") { res.statusCode = 405; res.setHeader("Allow", "POST"); return res.end(JSON.stringify({ error: "method_not_allowed" })); }
  const prov = provider();
  if (!prov) {
    // The site asks for NDJSON: answer 200 + an event so browsers log no network error. Other clients get 503.
    if (/ndjson/.test(String(req.headers.accept || ""))) { res.statusCode = 200; res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8"); return res.end(JSON.stringify({ type: "error", kind: "not_configured" }) + "\n"); }
    res.statusCode = 503; res.setHeader("Content-Type", "application/json"); return res.end(JSON.stringify({ error: "not_configured" }));
  }
  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "").split(",")[0].trim();
  if (limited(ip)) { res.statusCode = 429; return res.end(JSON.stringify({ error: "rate_limited" })); }

  let body = req.body;
  if (!body || typeof body === "string") { try { body = JSON.parse(body || (await new Promise((r) => { let d = ""; req.on("data", (c) => (d += c)); req.on("end", () => r(d)); })) || "{}"); } catch (e) { body = {}; } }
  const messages = cleanMessages(body.messages);
  if (!messages.length || messages[messages.length - 1].role !== "user") { res.statusCode = 400; return res.end(JSON.stringify({ error: "bad_request" })); }
  const channel = body.channel === "voice" ? "voice" : "text";

  res.statusCode = 200;
  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  const write = (o) => res.write(JSON.stringify(o) + "\n");

  const session = T.createSession(body.state, { siteUrl: CFG.siteUrl, trackPath: CFG.trackPath });
  const st = session.state;
  let flushed = 0;
  const flush = () => { while (flushed < session.events.length) write(session.events[flushed++]); };

  // ---- Guard 1: the server places on a clear "yes", before the model runs ----
  const lastUser = messages[messages.length - 1].content;
  const tokenAtStart = st.stage === "awaiting_confirmation" ? st.token : null;
  const yes = T.isYes(lastUser);
  let ctx = {};
  if (tokenAtStart && yes) {
    const r = await session.run("place_order", { token: tokenAtStart });
    if (r.placed) { ctx = await record(session); if (!ctx.backendError) ctx.placedNow = true; }
    else if (r.duplicate) ctx.placedNow = true;
  }
  const origPlace = session.tools.place_order;
  session.tools.place_order = (a) => {
    if (!tokenAtStart || !yes || (a && a.token) !== tokenAtStart) return { error: "refused", instruction: "No registre: muestre el resumen (prepare_order) y espere el 'sí' del cliente." };
    return origPlace(a);
  };
  flush();

  let textSoFar = "";
  const emitText = (t) => { if (!t) return; textSoFar += t; write({ type: "text", text: t }); };
  let roundHadText = false;
  const newRound = () => { if (roundHadText && /[.!?…)]\s*$/.test(textSoFar)) emitText("\n\n"); roundHadText = false; };

  try {
    if (prov === "anthropic") {
      const Anthropic = require("@anthropic-ai/sdk");
      const client = new (Anthropic.default || Anthropic)();
      const model = channel === "voice" ? (process.env.SUIZIA_VOICE_MODEL || "claude-haiku-5-5") : (process.env.SUIZIA_MODEL || "claude-sonnet-5-5");
      const convo = messages.map((m) => ({ role: m.role, content: m.content }));
      for (let round = 0; round < 6; round++) {
        newRound();
        const stream = client.messages.stream({
          model, max_tokens: channel === "voice" ? 300 : 700, tools: T.anthropicTools(),
          system: [{ type: "text", text: P.STATIC, cache_control: { type: "ephemeral" } }, { type: "text", text: P.liveContext(session, Object.assign({ channel }, ctx)) + `\nCanal: ${channel}.` }],
          messages: convo,
        });
        stream.on("text", (t) => { roundHadText = true; emitText(t); });
        const msg = await stream.finalMessage();
        if (msg.stop_reason !== "tool_use") break;
        convo.push({ role: "assistant", content: msg.content });
        const results = [];
        for (const b of msg.content.filter((x) => x.type === "tool_use")) {
          const out = await session.run(b.name, b.input);
          if (b.name === "place_order" && out && out.placed) { const c2 = await record(session); Object.assign(ctx, c2); if (!c2.backendError) ctx.placedNow = true; }
          results.push({ type: "tool_result", tool_use_id: b.id, content: JSON.stringify(out) });
          flush();
        }
        convo.push({ role: "user", content: results });
      }
    } else {
      const OpenAI = require("openai");
      const client = new (OpenAI.default || OpenAI)({ apiKey: process.env.NVIDIA_API_KEY, baseURL: "https://integrate.api.nvidia.com/v1" });
      const model = process.env.SUIZIA_NVIDIA_MODEL || "nvidia/nemotron-3-ultra-550b-a55b";
      const convo = messages.map((m) => ({ role: m.role, content: m.content }));
      for (let round = 0; round < 6; round++) {
        newRound();
        const sys = [{ role: "system", content: P.STATIC + "\n\n" + P.liveContext(session, Object.assign({ channel }, ctx)) + `\nCanal: ${channel}.` }];
        const stream = await client.chat.completions.create({ model, stream: true, temperature: 0.4, max_tokens: channel === "voice" ? 300 : 700, tools: T.openaiTools(), messages: sys.concat(convo) });
        const calls = [];
        for await (const chunk of stream) {
          const d = chunk.choices && chunk.choices[0] && chunk.choices[0].delta; if (!d) continue;
          if (d.content) { roundHadText = true; emitText(d.content); }
          (d.tool_calls || []).forEach((tc) => {
            const c = calls[tc.index] || (calls[tc.index] = { id: tc.id || `call_${tc.index}`, name: "", args: "" });
            if (tc.id) c.id = tc.id; if (tc.function && tc.function.name) c.name += tc.function.name; if (tc.function && tc.function.arguments) c.args += tc.function.arguments;
          });
        }
        const done = calls.filter(Boolean);
        if (!done.length) break;
        convo.push({ role: "assistant", content: null, tool_calls: done.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: c.args || "{}" } })) });
        for (const c of done) {
          let args = {}; try { args = JSON.parse(c.args || "{}"); } catch (e) { args = {}; }
          const out = await session.run(c.name, args);
          if (c.name === "place_order" && out && out.placed) { const c2 = await record(session); Object.assign(ctx, c2); if (!c2.backendError) ctx.placedNow = true; }
          convo.push({ role: "tool", tool_call_id: c.id, content: JSON.stringify(out) });
          flush();
        }
      }
    }
  } catch (e) {
    console.log(JSON.stringify({ evt: "suizia_error", msg: String(e && e.message).slice(0, 300) }));
    flush();
    if (!textSoFar) write({ type: "error", kind: "model" });
  }
  flush();
  write({ type: "state", state: st });
  res.end();
};
module.exports.record = record;
module.exports.cleanMessages = cleanMessages;
