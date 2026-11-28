/* Calls the public Supabase RPCs with the publishable key (6 s timeout). */
"use strict";
const CFG = require("../js/config.js");

async function rpc(name, body) {
  const url = process.env.SUPABASE_URL || CFG.supabaseUrl, key = process.env.SUPABASE_PUBLISHABLE_KEY || CFG.supabaseKey;
  if (!url || !key) return { unreachable: true, reason: "not_configured" };
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 6000);
  try {
    const r = await fetch(url.replace(/\/$/, "") + "/rest/v1/rpc/" + name, {
      method: "POST", signal: ctrl.signal,
      headers: { "Content-Type": "application/json", apikey: key, Authorization: "Bearer " + key },
      body: JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return { error: String(j.message || j.hint || "error").trim() };
    return { ok: true, data: j };
  } catch (e) { return { unreachable: true, reason: String(e && e.name) }; } finally { clearTimeout(t); }
}

const placeReservation = (payload) => rpc("place_reservation", { payload });
const trackReservation = (token) => rpc("track_reservation", { token });
module.exports = { rpc, placeReservation, trackReservation };
