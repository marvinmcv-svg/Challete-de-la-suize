// Audit log: who changed what, with a readable before → after diff.
import { sb, esc, fmtDT, toast, errMsg } from "../lib.js";
const LABEL = { stores: "Local", menu_items: "Carta", store_item_availability: "Agotados", staff: "Equipo", reservations: "Reserva" };
const SKIP = new Set(["updated_at", "created_at", "hours"]);
function diff(a) {
  const b = a.data && a.data.before, n = a.data && a.data.after;
  if (!b) return "creado";
  if (!n) return "eliminado";
  return Object.keys(n).filter((k) => !SKIP.has(k) && JSON.stringify(b[k]) !== JSON.stringify(n[k])).map((k) => `${esc(k)}: <del>${esc(JSON.stringify(b[k]))}</del> → <ins>${esc(JSON.stringify(n[k]))}</ins>`).join("\n") || "—";
}
export default async function (el) {
  const { data: staff } = await sb.from("staff").select("user_id, full_name");
  const who = Object.fromEntries((staff || []).map((s) => [s.user_id, s.full_name]));
  let ent = "";
  async function load() {
    let q = sb.from("audit_log").select("*").order("created_at", { ascending: false }).limit(300);
    if (ent) q = q.eq("entity", ent);
    const { data, error } = await q; if (error) return toast(errMsg(error), true);
    el.innerHTML = `<div class="h"><h1>Auditoría</h1><select class="in" id="e"><option value="">Todo</option>${Object.entries(LABEL).map(([k, v]) => `<option value="${k}" ${k === ent ? "selected" : ""}>${v}</option>`).join("")}</select></div>
      <div class="wrapx"><table class="t"><thead><tr><th>Cuándo</th><th>Quién</th><th>Qué</th><th>Cambio</th></tr></thead><tbody>
      ${(data || []).map((a) => `<tr><td>${fmtDT(a.created_at)}</td><td>${esc(who[a.actor] || (a.actor ? "—" : "Sistema / cliente"))}</td><td>${esc(LABEL[a.entity] || a.entity)} · ${esc(a.action)}<br><small class="muted">${esc(a.data && a.data.after && (a.data.after.code || a.data.after.name || a.data.after.full_name) || a.entity_id || "")}</small></td><td class="diff">${diff(a)}</td></tr>`).join("") || '<tr><td colspan="4" class="empty">Sin registros.</td></tr>'}</tbody></table></div>`;
    el.querySelector("#e").addEventListener("change", (e) => { ent = e.target.value; load(); });
  }
  await load();
}
