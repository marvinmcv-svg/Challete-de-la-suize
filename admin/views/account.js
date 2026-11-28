// My account: profile summary + change own password.
import { sb, S, esc, ROLE, toast, errMsg, storeName } from "../lib.js";
export default async function (el) {
  const me = S.me;
  el.innerHTML = `<div class="h"><h1>Mi cuenta</h1></div>
    <div class="two"><div class="card"><h2>${esc(me.full_name)}</h2><p>${esc(me.email || "")}<br>${esc(ROLE[me.role])}${me.store_id ? " · " + esc(storeName(me.store_id)) : " · todos los locales"}</p></div>
    <form class="card" id="pw"><h2>Cambiar contraseña</h2>
      <label class="f"><span>Nueva contraseña (mín. 8)</span><input class="in" type="password" id="p1" minlength="8" autocomplete="new-password" required></label>
      <label class="f"><span>Repetir</span><input class="in" type="password" id="p2" minlength="8" autocomplete="new-password" required></label>
      <button class="b b--red">Guardar</button></form></div>`;
  el.querySelector("#pw").addEventListener("submit", async (e) => {
    e.preventDefault();
    const a = el.querySelector("#p1").value, b = el.querySelector("#p2").value;
    if (a.length < 8) return toast("Mínimo 8 caracteres.", true);
    if (a !== b) return toast("Las contraseñas no coinciden.", true);
    const { error } = await sb.auth.updateUser({ password: a });
    if (error) return toast(errMsg(error), true);
    toast("Contraseña actualizada ✓"); e.target.reset();
  });
}
