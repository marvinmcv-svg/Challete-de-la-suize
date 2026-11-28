// Reports: KPIs vs targets, charts, top dishes, cancel reasons, CSV export.
import { sb, S, esc, money, today, addDays, myStores, toast, errMsg, bars, csv, CHANNEL, KIND, can } from "../lib.js";
export default async function (el) {
  let from = addDays(today(), -29), to = today(), store = "";
  el.innerHTML = `<div class="h"><h1>Reportes</h1><div class="tools">
    <input class="in" type="date" id="f" value="${from}"> → <input class="in" type="date" id="t" value="${to}">
    ${can("owner", "admin") ? `<select class="in" id="s"><option value="">Todos</option>${S.stores.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join("")}</select>` : ""}
    <button class="b b--ghost" id="exp">Exportar reservas CSV</button></div></div><div id="out"><p class="muted">Cargando…</p></div>`;
  const $ = (s) => el.querySelector(s);
  const tone = (v, good, warn, lower) => (v == null ? "" : lower ? (v <= good ? "ok" : v <= warn ? "warn" : "bad") : (v >= good ? "ok" : v >= warn ? "warn" : "bad"));
  async function load() {
    const { data: r, error } = await sb.rpc("report_summary", { p_from: from, p_to: to, p_store: store || null });
    if (error) return toast(errMsg(error), true);
    const cancelPct = r.reservations ? Math.round((1000 * r.cancelled) / r.reservations) / 10 : 0;
    const DOW = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
    $("#out").innerHTML = `<div class="grid kpis">
      <div class="kpi"><small>Reservas</small><b>${r.reservations}</b></div>
      <div class="kpi"><small>Cubiertos atendidos</small><b>${r.covers}</b></div>
      <div class="kpi"><small>Promedio por mesa</small><b>${r.avg_party ?? "—"}</b></div>
      <div class="kpi ${tone(r.avg_confirm_min, 15, 30, true)}"><small>Min. hasta confirmar (meta ≤ 15)</small><b>${r.avg_confirm_min ?? "—"}</b></div>
      <div class="kpi ${tone(r.no_show_pct, 5, 10, true)}"><small>No asistió % (meta &lt; 5)</small><b>${r.no_show_pct ?? 0}%</b></div>
      <div class="kpi ${tone(cancelPct, 10, 20, true)}"><small>Canceladas % (meta &lt; 10)</small><b>${cancelPct}%</b></div>
      <div class="kpi"><small>Pre-selección atendida</small><b>${money(r.preorder_total)}</b></div>
      <div class="kpi"><small>Clientes nuevos</small><b>${r.new_customers}</b></div></div>
      <div class="two" style="margin-top:16px">
        <div class="card"><h2>Cubiertos por día</h2>${bars(r.by_day.map((d) => ({ label: d.day.slice(8), value: d.covers })), { title: "Cubiertos por día" })}</div>
        <div class="card"><h2>Reservas por hora</h2>${bars(r.by_hour.map((d) => ({ label: d.hour + "h", value: d.reservations })), { color: "#8e0c12", title: "Por hora" })}</div>
        <div class="card"><h2>Cubiertos por día de la semana</h2>${bars(r.by_weekday.map((d) => ({ label: DOW[d.dow], value: d.covers })), { color: "#fdb813", title: "Por día de semana" })}</div>
        <div class="card"><h2>Por canal y tipo</h2>${bars(r.by_channel.map((d) => ({ label: CHANNEL[d.channel] || d.channel, value: d.reservations })), { color: "#0071a2", title: "Por canal" })}<p>${r.by_kind.map((k) => `${KIND[k.kind]}: <b>${k.reservations}</b>`).join(" · ")}</p></div>
        <div class="card"><h2>Platos más pre-seleccionados</h2>${r.top_items.map((i) => `<p style="display:flex;justify-content:space-between;margin:4px 0"><span>${esc(i.name)}</span><b>${i.qty}</b></p>`).join("") || '<p class="muted">—</p>'}</div>
        <div class="card"><h2>Motivos de cancelación</h2>${r.cancel_reasons.map((i) => `<p style="display:flex;justify-content:space-between;margin:4px 0"><span>${esc(i.reason)}</span><b>${i.n}</b></p>`).join("") || '<p class="muted">—</p>'}</div>
      </div>`;
  }
  $("#f").addEventListener("change", (e) => { from = e.target.value; load(); });
  $("#t").addEventListener("change", (e) => { to = e.target.value; load(); });
  const s = $("#s"); if (s) s.addEventListener("change", () => { store = s.value; load(); });
  $("#exp").addEventListener("click", async () => {
    let q = sb.from("reservations").select("code,res_date,res_time,party,kind,status,channel,customer_name,occasion,preorder_subtotal,cancel_reason,created_at,store_id").gte("res_date", from).lte("res_date", to).order("res_date");
    if (store) q = q.eq("store_id", store);
    const { data, error } = await q; if (error) return toast(errMsg(error), true);
    csv(`reservas_${from}_${to}.csv`, data || []);
  });
  await load();
}
