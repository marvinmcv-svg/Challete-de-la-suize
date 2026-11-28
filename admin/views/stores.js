// Local settings: pause online reservations (auto-resume), toggles, capacity, contact.
import { sb, S, esc, myStores, toast, errMsg, loadRefs } from "../lib.js";
export default async function (el) {
  function render() {
    el.innerHTML = `<div class="h"><h1>Local</h1></div>` + myStores().map((s) => {
      const paused = s.is_paused && (!s.paused_until || new Date(s.paused_until) > new Date());
      return `<div class="card" data-id="${esc(s.id)}" style="margin-bottom:14px"><h2>${esc(s.name)}</h2>
        <p>${paused ? `<span class="pill s-cancelled">Pausado${s.paused_until ? " hasta " + new Date(s.paused_until).toLocaleTimeString("es-BO", { timeZone: "America/La_Paz", hour: "2-digit", minute: "2-digit" }) : ""}</span> ${esc(s.pause_reason || "")}` : '<span class="pill s-seated">Recibiendo reservas en línea</span>'}</p>
        <div class="tools">${paused ? `<button class="b b--green" data-resume>Reanudar</button>` : [15, 30, 60].map((m) => `<button class="b b--ghost b--sm" data-pause="${m}">Pausar ${m} min</button>`).join("") + `<button class="b b--ghost b--sm" data-pause="0">Pausar hasta reanudar</button>`}</div>
        <div class="two" style="margin-top:12px">
          <label class="f"><span>Capacidad por horario (personas, vacío = sin límite)</span><input class="in" type="number" min="1" name="slot_capacity" value="${s.slot_capacity ?? ""}"></label>
          <label class="f"><span>Máx. personas en línea (más = celebración)</span><input class="in" type="number" min="1" max="200" name="max_party_online" value="${s.max_party_online}"></label>
          <label class="f"><span>Anticipación mínima (min)</span><input class="in" type="number" min="0" name="lead_minutes" value="${s.lead_minutes}"></label>
          <label class="f"><span>WhatsApp</span><input class="in" name="whatsapp" value="${esc(s.whatsapp)}"></label>
          <label class="f"><span>Teléfono</span><input class="in" name="phone" value="${esc(s.phone || "")}"></label>
          <label class="f"><span>Dirección</span><input class="in" name="address" value="${esc(s.address || "")}"></label>
        </div>
        <p><label><input type="checkbox" name="accepts_online" ${s.accepts_online ? "checked" : ""}> Aceptar reservas en línea (web y Suiz·IA)</label></p>
        <p class="muted">Horario de reservas: ${Object.entries(s.hours).map(([d, w]) => `${["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"][d]} ${w.map((x) => x.join("–")).join(" / ")}`).join(" · ")}<br><small>Para cambiar el horario, edite js/data.js y vuelva a generar el seed.</small></p>
        <button class="b b--red" data-save>Guardar</button></div>`;
    }).join("");
  }
  async function patch(id, p) { const { error } = await sb.from("stores").update(p).eq("id", id); if (error) return toast(errMsg(error), true); await loadRefs(); toast("Guardado ✓"); render(); }
  el.addEventListener("click", (e) => {
    const card = e.target.closest("[data-id]"); if (!card) return; const id = card.dataset.id;
    const p = e.target.closest("[data-pause]");
    if (p) { const reason = prompt("Motivo de la pausa (opcional)") || null; const m = +p.dataset.pause; patch(id, { is_paused: true, pause_reason: reason, paused_until: m ? new Date(Date.now() + m * 60000).toISOString() : null }); }
    if (e.target.closest("[data-resume]")) patch(id, { is_paused: false, pause_reason: null, paused_until: null });
    if (e.target.closest("[data-save]")) {
      const v = (n) => card.querySelector(`[name=${n}]`);
      patch(id, { slot_capacity: v("slot_capacity").value ? +v("slot_capacity").value : null, max_party_online: +v("max_party_online").value || 20, lead_minutes: +v("lead_minutes").value || 0,
        whatsapp: v("whatsapp").value.replace(/\D/g, ""), phone: v("phone").value || null, address: v("address").value || null, accepts_online: v("accepts_online").checked });
    }
  });
  render();
}
