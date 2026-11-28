// Team: list, create users, change role/store/active, reset password.
import { sb, S, esc, ROLE, toast, errMsg, modal, can, storeName } from "../lib.js";
export default async function (el) {
  const roles = Object.keys(ROLE).filter((r) => r !== "owner" || can("owner"));
  const storeSel = (v) => `<select class="in" name="store"><option value="">Todos los locales</option>${S.stores.map((s) => `<option value="${esc(s.id)}" ${s.id === v ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select>`;
  const roleSel = (v) => `<select class="in" name="role">${roles.map((r) => `<option value="${r}" ${r === v ? "selected" : ""}>${ROLE[r]}</option>`).join("")}</select>`;
  async function load() {
    const { data, error } = await sb.from("staff").select("*").order("created_at");
    if (error) return toast(errMsg(error), true);
    el.innerHTML = `<div class="h"><h1>Equipo</h1><button class="b b--red" id="add">+ Agregar persona</button></div>
      <div class="wrapx"><table class="t"><thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Local</th><th>Activo</th><th></th></tr></thead><tbody>
      ${(data || []).map((s) => `<tr data-id="${s.user_id}"><td>${esc(s.full_name)}</td><td>${esc(s.email || "")}</td><td>${roleSel(s.role)}</td><td>${storeSel(s.store_id)}</td><td><input type="checkbox" name="active" ${s.active ? "checked" : ""}></td>
        <td class="tools"><button class="b b--sm b--dark" data-save>Guardar</button><button class="b b--sm b--ghost" data-pw>Contraseña</button></td></tr>`).join("")}</tbody></table></div>`;
  }
  el.addEventListener("click", async (e) => {
    const tr = e.target.closest("tr[data-id]");
    if (e.target.closest("[data-save]")) {
      const { error } = await sb.rpc("admin_update_staff", { p_user: tr.dataset.id, p_role: tr.querySelector("[name=role]").value, p_store: tr.querySelector("[name=store]").value || null, p_active: tr.querySelector("[name=active]").checked });
      if (error) return toast(errMsg(error), true); toast("Guardado ✓"); load();
    }
    if (e.target.closest("[data-pw]")) modal(`<h2>Nueva contraseña</h2><label class="f"><span>Mínimo 8 caracteres</span><input class="in" type="password" id="pw" minlength="8"></label><div class="tools"><button class="b b--red" id="go">Cambiar</button><button class="b b--ghost" data-close>Cancelar</button></div>`, (m, close) => {
      m.querySelector("#go").addEventListener("click", async () => { const { error } = await sb.rpc("admin_set_password", { p_user: tr.dataset.id, p_password: m.querySelector("#pw").value }); if (error) return toast(errMsg(error), true); toast("Contraseña cambiada ✓"); close(); });
    });
    if (e.target.closest("#add")) modal(`<h2>Agregar persona</h2>
      <label class="f"><span>Nombre completo</span><input class="in" id="n"></label><label class="f"><span>Correo</span><input class="in" type="email" id="e"></label>
      <label class="f"><span>Contraseña temporal (mín. 8)</span><input class="in" id="p" minlength="8"></label><label class="f"><span>Teléfono</span><input class="in" id="ph"></label>
      <label class="f"><span>Rol</span>${roleSel("host")}</label><label class="f"><span>Local</span>${storeSel(S.stores[0] && S.stores[0].id)}</label>
      <div class="tools"><button class="b b--red" id="go">Crear</button><button class="b b--ghost" data-close>Cancelar</button></div>`, (m, close) => {
      m.querySelector("#go").addEventListener("click", async () => {
        const { error } = await sb.rpc("admin_create_staff", { p_email: m.querySelector("#e").value.trim(), p_password: m.querySelector("#p").value, p_full_name: m.querySelector("#n").value.trim(), p_role: m.querySelector("[name=role]").value, p_store: m.querySelector("[name=store]").value || null, p_phone: m.querySelector("#ph").value || null });
        if (error) return toast(errMsg(error), true); toast("Usuario creado ✓"); close(); load();
      });
    });
  });
  await load();
}
