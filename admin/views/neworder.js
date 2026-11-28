// Manual reservation (phone / WhatsApp / walk-in), priced and validated by place_reservation.
import { sb, S, esc, money, today, myStores, toast, errMsg, CHANNEL } from "../lib.js";
export default async function (el) {
  const sel = {};
  const ref = "staff-" + crypto.randomUUID();
  el.innerHTML = `<div class="h"><h1>Nueva reserva</h1></div>
    <div class="two">
      <div class="card">
        <label class="f"><span>WhatsApp / teléfono del cliente</span><input class="in" id="ph" inputmode="tel" placeholder="7XXXXXXX"></label>
        <p class="muted" id="known"></p>
        <label class="f"><span>Nombre</span><input class="in" id="nm" maxlength="80"></label>
        <div class="two"><label class="f"><span>Fecha</span><input class="in" type="date" id="dt" value="${today()}"></label><label class="f"><span>Hora</span><input class="in" type="time" id="tm" step="1800" value="20:00"></label></div>
        <div class="two"><label class="f"><span>Personas</span><input class="in" type="number" id="pa" min="1" max="200" value="2"></label>
          <label class="f"><span>Canal</span><select class="in" id="chn">${["phone", "whatsapp", "walk_in"].map((c) => `<option value="${c}">${CHANNEL[c]}</option>`).join("")}</select></label></div>
        <div class="two"><label class="f"><span>Tipo</span><select class="in" id="kd"><option value="reserva">Reserva</option><option value="evento">Celebración / evento</option></select></label>
          <label class="f"><span>Local</span><select class="in" id="st">${myStores().map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join("")}</select></label></div>
        <label class="f"><span>Ocasión</span><input class="in" id="oc" maxlength="60"></label>
        <label class="f"><span>Notas</span><textarea class="in" id="no" rows="2" maxlength="500"></textarea></label>
      </div>
      <div class="card"><h2>Pre-selección (opcional)</h2>
        <input class="in" id="q" placeholder="Buscar en la carta…">
        <div id="menu" style="max-height:320px;overflow:auto;margin:10px 0"></div>
        <div id="cart"></div>
        <button class="b b--red b--lg b--block" id="go" style="margin-top:14px">Registrar reserva</button>
      </div>
    </div>`;
  const $ = (s) => el.querySelector(s);
  function renderMenu() {
    const q = $("#q").value.toLowerCase();
    $("#menu").innerHTML = S.menu.filter((m) => m.active && (!q || m.name.toLowerCase().includes(q))).map((m) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--cream-2)"><span>${esc(m.name)} <small class="muted">${money(m.price)}</small></span><button class="b b--sm" data-add="${esc(m.id)}">+</button></div>`).join("");
  }
  function renderCart() {
    const L = Object.entries(sel).map(([id, q]) => ({ m: S.menu.find((x) => x.id === id), q }));
    $("#cart").innerHTML = L.length ? L.map(({ m, q }) => `<div style="display:flex;justify-content:space-between;gap:8px"><span>${q}× ${esc(m.name)}</span><span>${money(m.price * q)} <button class="b b--sm b--ghost" data-rm="${esc(m.id)}">−</button></span></div>`).join("") + `<p style="font-weight:800;text-align:right">Estimado ${money(L.reduce((s, x) => s + x.m.price * x.q, 0))} <small class="muted">(el servidor recalcula)</small></p>` : '<p class="muted">Sin platos.</p>';
  }
  el.addEventListener("click", (e) => {
    const a = e.target.closest("[data-add]"); if (a) { sel[a.dataset.add] = (sel[a.dataset.add] || 0) + 1; renderCart(); }
    const r = e.target.closest("[data-rm]"); if (r) { sel[r.dataset.rm]--; if (sel[r.dataset.rm] <= 0) delete sel[r.dataset.rm]; renderCart(); }
  });
  $("#q").addEventListener("input", renderMenu);
  $("#ph").addEventListener("change", async () => {
    const { data: norm } = await sb.rpc("normalize_phone", { p: $("#ph").value }); if (!norm) { $("#known").textContent = ""; return; }
    const { data: c } = await sb.from("customers").select("*").eq("phone", norm).maybeSingle();
    if (c) { $("#nm").value = $("#nm").value || c.name || ""; $("#known").innerHTML = `Cliente conocido · ${c.visits_count} visitas${c.allergies ? ` · <b style="color:var(--red-600)">Alergias: ${esc(c.allergies)}</b>` : ""}${c.blocked ? " · ⛔ bloqueado" : ""}`; }
    else $("#known").textContent = "Cliente nuevo.";
  });
  $("#go").addEventListener("click", async () => {
    $("#go").disabled = true;
    const payload = { client_ref: ref, channel: $("#chn").value, store: $("#st").value, kind: $("#kd").value, date: $("#dt").value, time: $("#tm").value, party: +$("#pa").value,
      occasion: $("#oc").value, customer_name: $("#nm").value, customer_phone: $("#ph").value, notes: $("#no").value, items: Object.entries(sel).map(([id, qty]) => ({ id, qty })) };
    const { data, error } = await sb.rpc("place_reservation", { payload });
    $("#go").disabled = false;
    if (error) return toast(errMsg(error), true);
    toast(`Reserva ${data.code} registrada ✓`); location.hash = "#/reservas";
  });
  renderMenu(); renderCart();
}
