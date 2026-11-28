// Menu editor (owner/admin). Remember: js/data.js shows the site; this table prices reservations.
import { sb, S, esc, toast, errMsg, loadRefs } from "../lib.js";
export default async function (el) {
  function render() {
    el.innerHTML = `<div class="h"><h1>Carta</h1></div>
      <p class="card" style="background:rgba(253,184,19,.15)">⚠️ La web muestra los precios de <b>js/data.js</b>. Si cambia un precio aquí, actualice también <b>js/data.js</b> (o al revés y vuelva a correr el seed).</p>
      <div class="wrapx"><table class="t"><thead><tr><th>Plato</th><th>Descripción</th><th>Precio (Bs)</th><th>Sin carne</th><th>Activo</th><th></th></tr></thead><tbody>
      ${S.menu.map((m) => `<tr data-id="${esc(m.id)}"><td><input class="in" name="name" value="${esc(m.name)}"><small class="muted">${esc(m.category)} · ${esc(m.id)}</small></td>
        <td><textarea class="in" name="description" rows="2">${esc(m.description || "")}</textarea></td>
        <td><input class="in" type="number" min="0" step="0.5" name="price" value="${m.price}" style="width:100px"></td>
        <td><input type="checkbox" name="veg" ${m.veg ? "checked" : ""}></td><td><input type="checkbox" name="active" ${m.active ? "checked" : ""}></td>
        <td><button class="b b--sm b--red" data-save>Guardar</button></td></tr>`).join("")}</tbody></table></div>`;
  }
  el.addEventListener("click", async (e) => {
    if (!e.target.closest("[data-save]")) return;
    const tr = e.target.closest("tr"), v = (n) => tr.querySelector(`[name=${n}]`);
    const price = Number(v("price").value);
    if (!(price >= 0)) return toast("Precio inválido.", true);
    const { error } = await sb.from("menu_items").update({ name: v("name").value.trim(), description: v("description").value.trim(), price, veg: v("veg").checked, active: v("active").checked }).eq("id", tr.dataset.id);
    if (error) return toast(errMsg(error), true);
    await loadRefs(); toast("Guardado ✓ · recuerde actualizar js/data.js");
  });
  render();
}
