// CRM with segments, search, filters, CSV, editable profile.
import { sb, S, esc, money, fmtDT, fmtDate, hhmm, phoneLocal, STATUS, toast, errMsg, csv, drawer, storeName } from "../lib.js";
const DAY = 86400000;
function segment(c) {
  const since = c.last_visit_at ? (Date.now() - new Date(c.last_visit_at)) / DAY : null;
  if (!c.visits_count) return "Sin visitas";
  if (c.visits_count >= 8) return "VIP";
  if (c.visits_count >= 3 && since < 45) return "Frecuente";
  if (c.visits_count >= 2 && since >= 45 && since <= 120) return "En riesgo";
  if (since > 120) return "Perdido";
  if (c.visits_count === 1) return "Nuevo";
  return "Ocasional";
}
export default async function (el) {
  const { data, error } = await sb.from("customers").select("*").order("last_visit_at", { ascending: false, nullsFirst: false }).limit(2000);
  if (error) throw error;
  const all = (data || []).map((c) => Object.assign(c, { segment: segment(c) }));
  const segs = ["Todos", "VIP", "Frecuente", "En riesgo", "Nuevo", "Ocasional", "Perdido", "Sin visitas"];
  let seg = "Todos", sort = "last_visit_at";
  el.innerHTML = `<div class="h"><h1>Clientes</h1><div class="tools"><input class="in" id="q" placeholder="Buscar nombre o teléfono"><label class="muted"><input type="checkbox" id="opt"> Acepta marketing</label><button class="b b--ghost" id="exp">Exportar CSV</button></div></div>
    <div class="tools" id="segs" style="margin-bottom:12px"></div><div class="wrapx"><table class="t" id="tbl"></table></div>`;
  const $ = (s) => el.querySelector(s);
  function list() {
    const q = $("#q").value.toLowerCase(), opt = $("#opt").checked;
    return all.filter((c) => (seg === "Todos" || c.segment === seg) && (!opt || c.marketing_opt_in) && (!q || (c.name || "").toLowerCase().includes(q) || c.phone.includes(q)))
      .sort((a, b) => (sort === "name" ? (a.name || "").localeCompare(b.name || "") : (b[sort] > a[sort] ? 1 : -1)));
  }
  function render() {
    $("#segs").innerHTML = segs.map((s) => `<button class="b b--sm ${s === seg ? "b--dark" : "b--ghost"}" data-seg="${s}">${s} (${s === "Todos" ? all.length : all.filter((c) => c.segment === s).length})</button>`).join("");
    const L = list();
    $("#tbl").innerHTML = `<thead><tr><th data-s="name">Nombre</th><th>WhatsApp</th><th>Segmento</th><th data-s="visits_count">Visitas</th><th data-s="no_show_count">No asistió</th><th data-s="last_visit_at">Última visita</th></tr></thead><tbody>${L.map((c) => `<tr data-id="${c.id}" style="cursor:pointer"><td>${esc(c.name || "—")}${c.blocked ? " ⛔" : ""}${c.tags.length ? `<br><small class="muted">${c.tags.map(esc).join(", ")}</small>` : ""}</td><td>${esc(phoneLocal(c.phone))}</td><td><span class="pill">${c.segment}</span></td><td>${c.visits_count}</td><td>${c.no_show_count}</td><td>${c.last_visit_at ? fmtDT(c.last_visit_at) : "—"}</td></tr>`).join("") || '<tr><td colspan="6" class="empty">Sin clientes.</td></tr>'}</tbody>`;
  }
  async function profile(id) {
    const c = all.find((x) => x.id === id);
    const { data: res } = await sb.from("reservations").select("code,res_date,res_time,party,status,reservation_items(name,qty)").eq("customer_id", id).order("res_date", { ascending: false }).limit(30);
    const fav = {}; (res || []).forEach((r) => (r.reservation_items || []).forEach((i) => (fav[i.name] = (fav[i.name] || 0) + i.qty)));
    drawer(esc(c.name || phoneLocal(c.phone)), `
      <p class="muted">${esc(phoneLocal(c.phone))} · ${c.segment} · ${c.visits_count} visitas · ${c.no_show_count} no asistió${c.preferred_store ? " · " + esc(storeName(c.preferred_store)) : ""}</p>
      ${Object.keys(fav).length ? `<p><b>Favoritos:</b> ${Object.entries(fav).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n, q]) => `${esc(n)} (${q})`).join(", ")}</p>` : ""}
      <label class="f"><span>Nombre</span><input class="in" id="cn" value="${esc(c.name || "")}"></label>
      <label class="f"><span>Correo</span><input class="in" id="ce" value="${esc(c.email || "")}"></label>
      <label class="f"><span>Cumpleaños</span><input class="in" type="date" id="cb" value="${esc(c.birthday || "")}"></label>
      <label class="f"><span>Alergias</span><input class="in" id="ca" value="${esc(c.allergies || "")}"></label>
      <label class="f"><span>Etiquetas (separadas por coma)</span><input class="in" id="ct" value="${esc(c.tags.join(", "))}"></label>
      <label class="f"><span>Notas</span><textarea class="in" id="cno" rows="3">${esc(c.notes || "")}</textarea></label>
      <p><label><input type="checkbox" id="co" ${c.marketing_opt_in ? "checked" : ""}> Acepta mensajes de marketing</label><br><label><input type="checkbox" id="cbl" ${c.blocked ? "checked" : ""}> Bloqueado (no puede reservar en línea)</label></p>
      <button class="b b--red" id="save">Guardar</button>
      <h3>Reservas</h3>${(res || []).map((r) => `<p>${esc(r.code)} · ${fmtDate(r.res_date)} ${hhmm(r.res_time)} · ${r.party} pax <span class="pill s-${r.status}">${STATUS[r.status]}</span></p>`).join("") || '<p class="muted">—</p>'}`, (d, close) => {
      d.querySelector("#save").addEventListener("click", async () => {
        const v = (s) => d.querySelector(s).value.trim() || null;
        const opt = d.querySelector("#co").checked;
        const patch = { name: v("#cn"), email: v("#ce"), birthday: v("#cb"), allergies: v("#ca"), notes: v("#cno"), tags: (v("#ct") || "").split(",").map((t) => t.trim()).filter(Boolean), marketing_opt_in: opt, blocked: d.querySelector("#cbl").checked };
        if (opt && !c.marketing_opt_in) Object.assign(patch, { opt_in_at: new Date().toISOString(), opt_in_source: "backoffice" });
        const { error: e } = await sb.from("customers").update(patch).eq("id", c.id);
        if (e) return toast(errMsg(e), true);
        Object.assign(c, patch); toast("Guardado ✓"); render(); close();
      });
    });
  }
  el.addEventListener("click", (e) => {
    const s = e.target.closest("[data-seg]"); if (s) { seg = s.dataset.seg; render(); }
    const h = e.target.closest("[data-s]"); if (h) { sort = h.dataset.s; render(); }
    const r = e.target.closest("tr[data-id]"); if (r) profile(r.dataset.id);
  });
  $("#q").addEventListener("input", render); $("#opt").addEventListener("change", render);
  $("#exp").addEventListener("click", () => csv("clientes.csv", list().map(({ id, ...c }) => c)));
  render();
}
