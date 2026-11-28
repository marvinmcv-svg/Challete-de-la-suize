// "86" board: mark dishes sold out for pre-selection (web, Suiz·IA and manual).
import { sb, S, esc, myStores, toast, errMsg } from "../lib.js";
export default async function (el) {
  let store = myStores()[0].id, off = new Set();
  async function load() {
    const { data, error } = await sb.from("store_item_availability").select("*").eq("store_id", store);
    if (error) return toast(errMsg(error), true);
    off = new Set((data || []).filter((a) => !a.available).map((a) => a.item_id)); render();
  }
  function render() {
    el.innerHTML = `<div class="h"><h1>Agotados de hoy</h1>${myStores().length > 1 ? `<select class="in" id="st">${myStores().map((s) => `<option ${s.id === store ? "selected" : ""} value="${esc(s.id)}">${esc(s.name)}</option>`).join("")}</select>` : ""}</div>
      <p class="muted">Toque un plato para marcarlo agotado: deja de poder pre-seleccionarse en la web y en Suiz·IA al instante.</p>
      <div class="tiles">${S.menu.filter((m) => m.active).map((m) => `<button class="tile ${off.has(m.id) ? "off" : ""}" data-item="${esc(m.id)}" aria-pressed="${off.has(m.id)}">${esc(m.name)}<small>${off.has(m.id) ? "AGOTADO" : "Disponible"}</small></button>`).join("")}</div>`;
    const st = el.querySelector("#st"); if (st) st.addEventListener("change", () => { store = st.value; load(); });
  }
  el.addEventListener("click", async (e) => {
    const t = e.target.closest("[data-item]"); if (!t) return;
    const id = t.dataset.item, available = off.has(id);
    const { error } = await sb.from("store_item_availability").upsert({ store_id: store, item_id: id, available, updated_at: new Date().toISOString() });
    if (error) return toast(errMsg(error), true);
    toast(available ? "Disponible ✓" : "Marcado agotado"); load();
  });
  const ch = sb.channel("avail").on("postgres_changes", { event: "*", schema: "public", table: "store_item_availability" }, load).subscribe();
  await load();
  return () => sb.removeChannel(ch);
}
