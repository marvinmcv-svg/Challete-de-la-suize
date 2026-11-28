// Backoffice shell: auth, role-based navigation, hash router with lazy views and cleanup.
import { sb, configured, S, $, esc, ROLE, loadRefs, toast, errMsg, unlockAudio } from "./lib.js";

const ROUTES = [
  { path: "/", label: "Hoy", icon: "☀", roles: ["owner", "admin", "manager"], view: "home" },
  { path: "/reservas", label: "Reservas", icon: "🗓", roles: ["owner", "admin", "manager", "host", "kitchen"], view: "orders" },
  { path: "/nueva", label: "Nueva", icon: "＋", roles: ["owner", "admin", "manager", "host"], view: "neworder" },
  { path: "/clientes", label: "Clientes", icon: "👥", roles: ["owner", "admin", "manager", "host"], view: "customers" },
  { path: "/local", label: "Local", icon: "🏠", roles: ["owner", "admin", "manager"], view: "stores" },
  { path: "/disponibilidad", label: "Agotados", icon: "⛔", roles: ["owner", "admin", "manager", "host", "kitchen"], view: "availability" },
  { path: "/carta", label: "Carta", icon: "📖", roles: ["owner", "admin"], view: "menu" },
  { path: "/reportes", label: "Reportes", icon: "📊", roles: ["owner", "admin", "manager", "host"], view: "reports" },
  { path: "/equipo", label: "Equipo", icon: "🧑‍🍳", roles: ["owner", "admin"], view: "team" },
  { path: "/auditoria", label: "Auditoría", icon: "🔎", roles: ["owner", "admin"], view: "audit" },
  { path: "/cuenta", label: "Mi cuenta", icon: "⚙", roles: ["owner", "admin", "manager", "host", "kitchen"], view: "account" },
];
let cleanup = null;

function showLogin(msg) {
  $("#app").hidden = true; $("#login").hidden = false;
  $("#lErr").textContent = msg || (configured ? "" : "Falta configurar Supabase en js/config.js.");
}

async function boot() {
  if (!configured) return showLogin();
  const { data } = await sb.auth.getSession();
  if (!data.session) return showLogin();
  const { data: me, error } = await sb.from("staff").select("*").eq("user_id", data.session.user.id).maybeSingle();
  if (error || !me || !me.active) { await sb.auth.signOut(); return showLogin("Su usuario no tiene acceso al backoffice."); }
  S.me = me;
  await loadRefs();
  $("#login").hidden = true; $("#app").hidden = false;
  $("#me").innerHTML = `<b>${esc(me.full_name)}</b><br>${esc(ROLE[me.role])}<br><button class="b b--ghost b--sm" id="logout" style="margin-top:8px;color:inherit">Salir</button>`;
  $("#logout").addEventListener("click", async () => { await sb.auth.signOut(); location.hash = ""; location.reload(); });
  const allowed = ROUTES.filter((r) => r.roles.includes(me.role));
  $("#nav").innerHTML = allowed.map((r) => `<a href="#${r.path}" data-path="${r.path}"><span aria-hidden="true">${r.icon}</span>${esc(r.label)}${r.view === "orders" ? '<span class="badge" id="navBadge" hidden>0</span>' : ""}</a>`).join("");
  document.addEventListener("click", unlockAudio, { once: true });
  addEventListener("hashchange", route);
  route();
}

async function route() {
  const path = (location.hash.slice(1) || "/").split("?")[0];
  const allowed = ROUTES.filter((r) => r.roles.includes(S.me.role));
  const r = allowed.find((x) => x.path === path) || allowed[0];
  if (r.path !== path) { location.hash = "#" + r.path; return; }
  document.querySelectorAll("#nav a").forEach((a) => a.classList.toggle("on", a.dataset.path === r.path));
  if (cleanup) { try { cleanup(); } catch (e) { /* */ } cleanup = null; }
  const old = $("#view"); const el = old.cloneNode(false); old.replaceWith(el); // fresh element: no stale listeners
  el.innerHTML = `<p class="muted">Cargando…</p>`;
  try {
    const mod = await import(`./views/${r.view}.js`);
    cleanup = (await mod.default(el)) || null;
    el.focus();
  } catch (e) { console.error(e); el.innerHTML = `<div class="empty">${esc(errMsg(e))}</div>`; }
}

$("#loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!configured) return;
  $("#lErr").textContent = "";
  const { error } = await sb.auth.signInWithPassword({ email: $("#lEmail").value.trim(), password: $("#lPass").value });
  if (error) { $("#lErr").textContent = /invalid/i.test(error.message) ? "Correo o contraseña incorrectos." : errMsg(error); return; }
  boot().catch((e2) => toast(errMsg(e2), true));
});

boot().catch((e) => showLogin(errMsg(e)));
