// Today: KPIs, live counts per status, store status, next arrivals.
import { sb, S, esc, today, hhmm, STATUS, money, myStores, toast, errMsg } from "../lib.js";
export default async function (el) {
  async function load() {
    const d = today();
    const ids = myStores().map((s) => s.id);
    const { data, error } = await sb.from("reservations").select("*").eq("res_date", d).in("store_id", ids).order("res_time");
    if (error) return toast(errMsg(error), true);
    const r = data || [];
    const live = r.filter((x) => !["cancelled", "no_show"].includes(x.status));
    const covers = live.reduce((s, x) => s + x.party, 0);
    const pre = live.reduce((s, x) => s + Number(x.preorder_subtotal), 0);
    const now = new Intl.DateTimeFormat("en-GB", { timeZone: "America/La_Paz", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
    const next = live.filter((x) => ["pending", "confirmed"].includes(x.status) && hhmm(x.res_time) >= now).slice(0, 8);
    el.innerHTML = `<div class="h"><h1>Hoy</h1><a class="b b--red" href="#/reservas">Abrir tablero →</a></div>
      <div class="grid kpis">
        <div class="kpi"><small>Reservas</small><b>${live.length}</b></div>
        <div class="kpi"><small>Cubiertos</small><b>${covers}</b></div>
        <div class="kpi ${r.filter((x) => x.status === "pending").length ? "warn" : ""}"><small>Pendientes</small><b>${r.filter((x) => x.status === "pending").length}</b></div>
        <div class="kpi"><small>Pre-selección</small><b>${money(pre)}</b></div>
        <div class="kpi ${r.some((x) => x.status === "cancelled" || x.status === "no_show") ? "bad" : ""}"><small>Canceladas / no asistió</small><b>${r.length - live.length}</b></div>
      </div>
      <div class="two" style="margin-top:16px">
        <div class="card"><h2>Por estado</h2>${Object.keys(STATUS).map((s) => `<p style="display:flex;justify-content:space-between;margin:6px 0"><span class="pill s-${s}">${STATUS[s]}</span><b>${r.filter((x) => x.status === s).length}</b></p>`).join("")}
          <h2 style="margin-top:18px">Local</h2>${myStores().map((s) => { const paused = s.is_paused && (!s.paused_until || new Date(s.paused_until) > new Date()); return `<p><b>${esc(s.name)}</b> · <span class="pill ${paused || !s.accepts_online ? "s-cancelled" : "s-seated"}">${paused ? "Reservas en línea pausadas" : s.accepts_online ? "Recibiendo reservas" : "Reservas en línea apagadas"}</span></p>`; }).join("")}</div>
        <div class="card"><h2>Próximas llegadas</h2>${next.map((x) => `<p style="margin:8px 0"><b>${hhmm(x.res_time)}</b> · ${esc(x.customer_name)} · ${x.party} pax <span class="pill s-${x.status}">${STATUS[x.status]}</span>${x.occasion ? ` · ${esc(x.occasion)}` : ""}</p>`).join("") || '<p class="muted">Nada pendiente por ahora.</p>'}</div>
      </div>`;
  }
  const ch = sb.channel("home").on("postgres_changes", { event: "*", schema: "public", table: "reservations" }, load).subscribe();
  await load();
  return () => sb.removeChannel(ch);
}
