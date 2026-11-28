// Live reservations board: columns by status for a chosen day, realtime + safety poll, beep on new.
import { sb, S, esc, money, today, addDays, fmtDate, fmtDT, hhmm, phoneLocal, STATUS, NEXT, CHANNEL, KIND, can, toast, errMsg, beep, myStores, drawer, modal } from "../lib.js";

const COLS = ["pending", "confirmed", "seated", "completed"];

export default async function (el) {
  let day = today(), store = myStores()[0] && myStores()[0].id, rows = [], seen = null, unseen = 0;
  const baseTitle = "Reservas · Chalet La Suisse";
  el.innerHTML = `
    <div class="h"><h1>Reservas</h1>
      <div class="tools">
        <button class="b b--ghost b--sm" data-d="-1">←</button>
        <input class="in" type="date" id="day" value="${day}">
        <button class="b b--ghost b--sm" data-d="1">→</button>
        <button class="b b--ghost b--sm" id="todayBtn">Hoy</button>
        ${myStores().length > 1 ? `<select class="in" id="store">${myStores().map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join("")}</select>` : ""}
        ${can("owner", "admin", "manager", "host") ? `<a class="b b--red" href="#/nueva">+ Nueva</a>` : ""}
      </div></div>
    <p class="muted" id="sum"></p>
    <div class="board" id="board"></div>
    <details style="margin-top:20px"><summary class="muted">Canceladas y no asistidas</summary><div id="closed" style="margin-top:10px"></div></details>`;

  const age = (iso) => { const m = Math.round((Date.now() - new Date(iso)) / 60000); return { m, cls: m < 10 ? "age-g" : m < 20 ? "age-a" : "age-r" }; };
  function card(r) {
    const a = age(r.created_at), n = NEXT[r.status];
    const items = (r.reservation_items || []).map((i) => `${i.qty}× ${esc(i.name)}`).join(", ");
    return `<article class="rc${r._new ? " new" : ""}" data-id="${r.id}" tabindex="0">
      <div class="rc__top"><span class="rc__time">${hhmm(r.res_time)}</span><span class="pill">${r.party} pax</span></div>
      <div class="rc__name">${esc(r.customer_name)}</div>
      <small>${esc(r.code)} · ${esc(CHANNEL[r.channel])}${r.status === "pending" ? ` · <span class="${a.cls}">hace ${a.m} min</span>` : ""}</small>
      <div class="rc__tags">${r.kind === "evento" ? '<span class="pill s-pending">🎉 Celebración</span>' : ""}${r.occasion ? `<span class="pill">${esc(r.occasion)}</span>` : ""}${r.possible_duplicate ? '<span class="pill s-cancelled">⚠ posible duplicada</span>' : ""}${r.table_label ? `<span class="pill">Mesa ${esc(r.table_label)}</span>` : ""}</div>
      ${items ? `<small>🍽 ${items} · ${money(r.preorder_subtotal)}</small>` : ""}
      ${r.notes ? `<small style="display:block">📝 ${esc(r.notes)}</small>` : ""}
      ${n && can("owner", "admin", "manager", "host") ? `<button class="b b--dark b--block" data-next="${n[0]}">${n[1]}</button>` : ""}
    </article>`;
  }
  function render() {
    const open = rows.filter((r) => COLS.includes(r.status));
    const covers = open.reduce((s, r) => s + r.party, 0);
    el.querySelector("#sum").textContent = `${fmtDate(day)} · ${open.length} reservas · ${covers} cubiertos`;
    el.querySelector("#board").innerHTML = COLS.map((c) => { const list = open.filter((r) => r.status === c); return `<section class="col"><h3><span>${STATUS[c]}</span><span>${list.length}</span></h3>${list.map(card).join("") || '<p class="empty">—</p>'}</section>`; }).join("");
    const closed = rows.filter((r) => !COLS.includes(r.status));
    el.querySelector("#closed").innerHTML = closed.length ? closed.map((r) => `<div class="rc" data-id="${r.id}"><b>${hhmm(r.res_time)} · ${esc(r.customer_name)}</b> <span class="pill s-${r.status}">${STATUS[r.status]}</span></div>`).join("") : '<p class="muted">Ninguna.</p>';
    const nb = document.getElementById("navBadge"); const pend = rows.filter((r) => r.status === "pending").length;
    if (nb) { nb.hidden = !pend; nb.textContent = pend; }
    document.title = (unseen ? `(${unseen}) ` : "") + baseTitle;
  }
  async function load() {
    const q = sb.from("reservations").select("*, reservation_items(name, qty)").eq("res_date", day).order("res_time");
    const { data, error } = await (store ? q.eq("store_id", store) : q);
    if (error) return toast(errMsg(error), true);
    const ids = new Set(rows.map((r) => r.id));
    const fresh = seen ? (data || []).filter((r) => !ids.has(r.id) && r.status === "pending") : [];
    rows = (data || []).map((r) => Object.assign(r, { _new: fresh.some((f) => f.id === r.id) }));
    if (fresh.length) {
      beep(); if (document.hidden) { unseen += fresh.length; if ("Notification" in window && Notification.permission === "granted") new Notification("Nueva reserva", { body: fresh.map((f) => `${hhmm(f.res_time)} · ${f.customer_name} · ${f.party} pax`).join("\n") }); }
    }
    seen = true; render();
  }
  async function setStatus(id, status, note, reason) {
    const { error } = await sb.rpc("set_reservation_status", { p_id: id, p_status: status, p_note: note || null, p_cancel_reason: reason || null });
    if (error) return toast(errMsg(error), true);
    toast(`${STATUS[status]} ✓`); await load();
  }

  function detail(id) {
    const r = rows.find((x) => x.id === id); if (!r) return;
    Promise.all([
      sb.from("reservation_events").select("*").eq("reservation_id", id).order("created_at"),
      sb.from("reservation_items").select("*").eq("reservation_id", id),
      r.customer_id ? sb.from("customers").select("*").eq("id", r.customer_id).maybeSingle() : Promise.resolve({ data: null }),
    ]).then(([ev, it, cu]) => {
      const c = cu.data;
      const trackUrl = `${(window.CHALET_CONFIG.siteUrl || location.origin).replace(/\/$/, "")}${window.CHALET_CONFIG.trackPath || "/reserva/"}?t=${r.tracking_token}`;
      const mgr = can("owner", "admin", "manager");
      drawer(`${esc(r.code)} · ${hhmm(r.res_time)}`, `
        <p><span class="pill s-${r.status}">${STATUS[r.status]}</span> <span class="pill">${esc(KIND[r.kind])}</span> <span class="pill">${esc(CHANNEL[r.channel])}</span></p>
        <h3 style="margin:14px 0 4px">${esc(r.customer_name)} · ${r.party} personas</h3>
        <p class="muted">${fmtDate(r.res_date)} ${hhmm(r.res_time)}${r.occasion ? " · " + esc(r.occasion) : ""}<br>WhatsApp ${esc(phoneLocal(r.customer_phone)) || "—"}</p>
        ${c ? `<p class="muted">Visitas: ${c.visits_count} · No asistió: ${c.no_show_count}${c.allergies ? `<br><b style="color:var(--red-600)">Alergias: ${esc(c.allergies)}</b>` : ""}${c.notes ? `<br>Notas: ${esc(c.notes)}` : ""}</p>` : ""}
        ${r.notes ? `<p>📝 ${esc(r.notes)}</p>` : ""}
        ${(it.data || []).length ? `<div class="card"><b>Pre-selección</b>${it.data.map((i) => `<div style="display:flex;justify-content:space-between"><span>${i.qty}× ${esc(i.name)}</span><span>${money(i.line_total)}</span></div>`).join("")}<div style="display:flex;justify-content:space-between;font-weight:800;border-top:1px dashed var(--cream-2);margin-top:6px;padding-top:6px"><span>Total</span><span>${money(r.preorder_subtotal)}</span></div></div>` : ""}
        <label class="f"><span>Mesa</span><input class="in" id="dTable" value="${esc(r.table_label || "")}" maxlength="20"></label>
        <label class="f"><span>Notas internas</span><textarea class="in" id="dNotes" rows="2">${esc(r.staff_notes || "")}</textarea></label>
        <button class="b b--ghost b--sm" id="dSave">Guardar mesa y notas</button>
        <h3>Historial</h3><ul class="tl">${(ev.data || []).map((e) => `<li><b>${STATUS[e.status]}</b> · ${fmtDT(e.created_at)}${e.note ? `<br><small>${esc(e.note)}</small>` : ""}</li>`).join("")}</ul>
        <div class="tools" style="margin-top:16px">
          ${NEXT[r.status] && can("owner", "admin", "manager", "host") ? `<button class="b b--dark" data-st="${NEXT[r.status][0]}">${NEXT[r.status][1]}</button>` : ""}
          ${r.status === "confirmed" && can("owner", "admin", "manager", "host") ? `<button class="b b--ghost" data-st="no_show">No asistió</button>` : ""}
          ${mgr && r.status !== "pending" ? `<button class="b b--ghost" data-st="pending">↩ Volver a pendiente</button>` : ""}
          ${!["cancelled", "completed"].includes(r.status) && can("owner", "admin", "manager", "host") ? `<button class="b b--ghost" id="dCancel" style="color:var(--red-600)">Cancelar</button>` : ""}
        </div>
        <div class="tools" style="margin-top:10px">
          ${r.customer_phone ? `<a class="b b--wa" target="_blank" rel="noopener" href="https://wa.me/${esc(r.customer_phone.replace("+", ""))}?text=${encodeURIComponent(`Hola ${r.customer_name.split(" ")[0]}, le escribimos de Chalet La Suisse por su reserva ${r.code} del ${fmtDate(r.res_date)} a las ${hhmm(r.res_time)}.`)}">WhatsApp al cliente</a>` : ""}
          <button class="b b--ghost" id="dCopy">Copiar enlace de seguimiento</button>
        </div>`, (d, close) => {
        d.querySelectorAll("[data-st]").forEach((b) => b.addEventListener("click", async () => { await setStatus(r.id, b.dataset.st); close(); }));
        d.querySelector("#dSave").addEventListener("click", async () => {
          const { error } = await sb.from("reservations").update({ table_label: d.querySelector("#dTable").value.trim() || null, staff_notes: d.querySelector("#dNotes").value.trim() || null }).eq("id", r.id);
          if (error) toast(errMsg(error), true); else { toast("Guardado ✓"); load(); }
        });
        d.querySelector("#dCopy").addEventListener("click", () => navigator.clipboard.writeText(trackUrl).then(() => toast("Enlace copiado ✓")));
        const cb = d.querySelector("#dCancel");
        if (cb) cb.addEventListener("click", () => modal(`<h2>Cancelar ${esc(r.code)}</h2>
            <label class="f"><span>Motivo</span><select class="in" id="cr">${S.reasons.map((x) => `<option value="${esc(x.code)}">${esc(x.label)}</option>`).join("")}</select></label>
            <label class="f"><span>Nota</span><input class="in" id="cn" maxlength="300"></label>
            <div class="tools"><button class="b b--red" id="cgo">Cancelar reserva</button><button class="b b--ghost" data-close>Volver</button></div>`, (m, closeM) => {
            m.querySelector("#cgo").addEventListener("click", async () => { await setStatus(r.id, "cancelled", m.querySelector("#cn").value, m.querySelector("#cr").value); closeM(); close(); });
          }));
      });
    });
  }

  el.addEventListener("click", (e) => {
    const nx = e.target.closest("[data-next]");
    if (nx) { e.stopPropagation(); return setStatus(nx.closest("[data-id]").dataset.id, nx.dataset.next); }
    const c = e.target.closest("[data-id]"); if (c) detail(c.dataset.id);
    const d = e.target.closest("[data-d]"); if (d) { day = addDays(day, +d.dataset.d); el.querySelector("#day").value = day; seen = null; load(); }
  });
  el.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.matches(".rc")) detail(e.target.dataset.id); });
  el.querySelector("#day").addEventListener("change", (e) => { day = e.target.value || today(); seen = null; load(); });
  el.querySelector("#todayBtn").addEventListener("click", () => { day = today(); el.querySelector("#day").value = day; seen = null; load(); });
  const ss = el.querySelector("#store"); if (ss) ss.addEventListener("change", () => { store = ss.value; seen = null; load(); });
  if ("Notification" in window && Notification.permission === "default") Notification.requestPermission().catch(() => {});

  const ch = sb.channel("reservations-board").on("postgres_changes", { event: "*", schema: "public", table: "reservations" }, () => load()).subscribe();
  const vis = () => { if (!document.hidden) { unseen = 0; load(); } };
  document.addEventListener("visibilitychange", vis); addEventListener("online", load);
  const poll = setInterval(load, 60000);
  await load();
  return () => { sb.removeChannel(ch); clearInterval(poll); document.removeEventListener("visibilitychange", vis); removeEventListener("online", load); document.title = baseTitle; };
}
