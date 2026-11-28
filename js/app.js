/* Chalet La Suisse — site behaviour: ticker, header, carousel, reservation box, carta,
   gallery, selection (cart), WhatsApp reservation funnel, live hours, Suiz·IA chat + voice. */
(function () {
  "use strict";
  const D = window.CHALET, C = window.CHALET_CORE, CFG = window.CHALET_CONFIG || {};
  const TZ = D.config.timezone, CUR = D.config.currency;
  const BRANCH = D.branches[0];
  const CAT = D.catalog();
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => C.money(n, CUR);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const store = {
    get(k, d, s) { try { const v = (s || localStorage).getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v, s) { try { (s || localStorage).setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };
  const waUrl = (num, text) => `https://wa.me/${num}?text=${encodeURIComponent(text)}`;

  /* ---------- years since opening (sticker) ---------- */
  (function years() {
    const n = C.tzNow(TZ);
    const [oy, om, od] = D.config.openedSantaCruz.split("-").map(Number);
    const [y, m, d] = n.date.split("-").map(Number);
    let yrs = y - oy; if (m < om || (m === om && d < od)) yrs--;
    $$("[data-years]").forEach((el) => (el.textContent = yrs));
    $$("[data-years-text]").forEach((el) => (el.textContent = `${yrs} AÑOS EN SANTA CRUZ · CHALET LA SUISSE ·`));
    const ye = $("#year"); if (ye) ye.textContent = y;
  })();

  /* ---------- ticker ---------- */
  function renderTicker() {
    const st = C.status(D.hours, TZ);
    const cheapest = Math.min(...Object.values(CAT).map((x) => x.price));
    const items = [
      `<b>${esc(C.statusText(st))}</b> · Calle Los Gomeros 98, Sirari`,
      `Reservas <b>(+591-3) 343 6070</b> · WhatsApp <b>7044 1133</b>`,
      `Carta de autor <b>desde ${money(cheapest)}</b> · Fondues, carnes, pescados y postres`,
      `Medalla de plata de la <b>Académie Culinaire de France</b>`,
      `Pregunte a <b>Suiz·IA ✨</b>: reserve en una conversación`,
    ];
    const one = items.map((t) => `<span class="ticker__item">${t}<svg aria-hidden="true"><use href="#i-cross"/></svg></span>`).join("");
    $("#ticker").innerHTML = one + one.replace(/class="ticker__item"/g, 'class="ticker__item" aria-hidden="true"');
  }

  /* ---------- toast ---------- */
  let toastT;
  function toast(html) {
    const t = $("#toast"); t.innerHTML = html; t.classList.add("show");
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2800);
  }

  /* ---------- header ---------- */
  const header = $("#header");
  function onScroll() {
    const tick = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--tick")) || 44;
    const solid = scrollY > tick;
    header.classList.toggle("solid", solid);
    const inline = $(".pill-nav--inline"), main = $("#pillNav");
    if (solid && !inline.children.length) { inline.innerHTML = main.innerHTML; }
    inline.hidden = !solid; main.style.display = solid ? "none" : "";
    updateMbar();
  }
  addEventListener("scroll", onScroll, { passive: true });

  // mobile menu
  const panel = $("#menuPanel");
  function setMenu(open) { panel.classList.toggle("open", open); panel.setAttribute("aria-hidden", !open); $("#burger").setAttribute("aria-expanded", open); document.body.style.overflow = open ? "hidden" : ""; if (open) $("#menuClose").focus(); }
  $("#burger").addEventListener("click", () => setMenu(true));
  $("#menuClose").addEventListener("click", () => setMenu(false));
  panel.addEventListener("click", (e) => { if (e.target.closest("a")) setMenu(false); });

  /* ---------- hero carousel ---------- */
  const hero = $(".hero"), slides = $$(".slide", hero), dotsEl = $("#dots");
  let cur = 0, timer = null, paused = false, heroVisible = true;
  slides.forEach((s, i) => {
    const b = document.createElement("button");
    b.setAttribute("role", "tab"); b.setAttribute("aria-label", s.getAttribute("aria-label")); b.setAttribute("aria-selected", i === 0);
    b.addEventListener("click", () => { go(i); restart(); });
    dotsEl.appendChild(b);
  });
  function go(i) {
    cur = (i + slides.length) % slides.length;
    slides.forEach((s, j) => { const on = j === cur; s.classList.toggle("is-active", on); s.inert = !on; s.querySelectorAll("img[loading=lazy]").forEach((im) => { if (on || j === (cur + 1) % slides.length) im.loading = "eager"; }); });
    $$("button", dotsEl).forEach((b, j) => { b.setAttribute("aria-selected", j === cur); b.tabIndex = j === cur ? 0 : -1; });
    const light = slides[cur].dataset.tone === "light";
    hero.classList.toggle("is-light", light);
    header.classList.toggle("on-light", light);
  }
  function restart() { clearInterval(timer); if (!reduced) timer = setInterval(() => { if (!paused && heroVisible && !document.hidden) go(cur + 1); }, 6500); }
  hero.addEventListener("mouseenter", () => (paused = true)); hero.addEventListener("mouseleave", () => (paused = false));
  hero.addEventListener("focusin", () => (paused = true)); hero.addEventListener("focusout", () => (paused = false));
  dotsEl.addEventListener("keydown", (e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { go(cur + (e.key === "ArrowRight" ? 1 : -1)); $$("button", dotsEl)[cur].focus(); restart(); } });
  let sx = null;
  hero.addEventListener("touchstart", (e) => (sx = e.touches[0].clientX), { passive: true });
  hero.addEventListener("touchend", (e) => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) { go(cur + (dx < 0 ? 1 : -1)); restart(); } sx = null; });
  new IntersectionObserver(([en]) => { heroVisible = en.isIntersecting; }, { threshold: .2 }).observe(hero);
  go(0); restart();
  if (store.get("chalet_qr_hidden", false, sessionStorage)) $("#qrCard").remove();
  else $("#qrClose").addEventListener("click", () => { $("#qrCard").remove(); store.set("chalet_qr_hidden", true, sessionStorage); });

  /* ---------- live status everywhere ---------- */
  function renderStatus() {
    const st = C.status(D.hours, TZ);
    const dotCls = st.state === "open" ? "dot dot--open" : st.state === "soon" ? "dot dot--soon" : "dot";
    const txt = C.statusText(st);
    const mini = $("#statusMini"); mini.querySelector(".dot").className = dotCls; mini.lastElementChild.textContent = st.state === "closed" ? (st.opensToday ? `Abrimos ${st.opensToday}` : "Cerrado") : "Abierto ahora";
    const ob = $("#obStatus"); ob.querySelector(".dot").className = dotCls; ob.lastElementChild.innerHTML = esc(txt).replace(/^(Abierto ahora|Cierra pronto|Cerrado)/, "<b>$1</b>");
    const vs = $("#visitStatus"); vs.className = "status-pill " + (st.state === "open" ? "is-open" : st.state === "soon" ? "is-soon" : "is-closed"); vs.querySelector(".dot").className = dotCls; vs.lastElementChild.textContent = txt;
    $("#clockPill").innerHTML = `<span class="${dotCls}"></span> ${esc(st.now.hhmm)} en Santa Cruz · <b>${st.state === "closed" ? "Cerrado" : "Abierto"}</b>`;
    // hours table
    const order = [1, 2, 3, 4, 5, 6, 0];
    $("#hoursTable").innerHTML = "<tbody>" + order.map((d) => `<tr class="${d === st.now.dow ? "is-today" : ""}"><th scope="row">${C.DAYS[d][0].toUpperCase() + C.DAYS[d].slice(1)}${d === st.now.dow ? " · hoy" : ""}</th><td>${D.hours[d].map(([a, b]) => `${a}–${b}`).join(" · ")}</td></tr>`).join("") + "</tbody>";
  }
  $("#mapsLink").href = BRANCH.maps;
  $("#visitWa").href = waUrl(BRANCH.whatsapp, "Hola Chalet La Suisse, quisiera hacer una consulta.");

  /* ---------- reservation box ---------- */
  const today = C.tzNow(TZ).date;
  function fillParty(sel) { sel.innerHTML = Array.from({ length: 20 }, (_, i) => `<option value="${i + 1}">${i + 1} ${i ? "personas" : "persona"}</option>`).join("") + `<option value="21">Más de 20</option>`; sel.value = "2"; }
  fillParty($("#obParty")); fillParty($("#fParty"));
  [$("#obDate"), $("#fDate")].forEach((i) => { i.min = today; i.max = C.addDays(today, 90); i.value = today; });
  let obMeal = C.status(D.hours, TZ).now.mins < 15 * 60 ? "almuerzo" : "cena";
  function setMeal(m) { obMeal = m; $$("[data-meal]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.meal === m)); }
  setMeal(obMeal);
  $$("[data-meal]").forEach((b) => b.addEventListener("click", () => setMeal(b.dataset.meal)));
  $("#orderbox").addEventListener("submit", (e) => {
    e.preventDefault();
    F.intent = +$("#obParty").value > 20 ? "evento" : "reserva";
    $("#fDate").value = $("#obDate").value; $("#fParty").value = $("#obParty").value; F.meal = obMeal; F.time = null;
    renderTimes(); markIntent(); showStep(2);
    $("#reservar").scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
  });

  /* ---------- discover rail ---------- */
  const rail = $("#discoverRail");
  rail.innerHTML = D.signatures.slice(0, 12).map((s) => `<button class="dcard" data-lb="${esc(s.id)}"><div class="dcard__img"><img src="${esc(s.img)}" alt="${esc(s.name)}" width="1200" height="800" loading="lazy"></div><div class="dcard__body"><div class="dcard__cat">${esc(s.cat)}</div><div class="dcard__name">${esc(s.name)}</div></div></button>`).join("");
  function railArrows() { $("[data-rail=prev]").hidden = rail.scrollLeft < 10; $("[data-rail=next]").hidden = rail.scrollLeft + rail.clientWidth > rail.scrollWidth - 10; }
  rail.addEventListener("scroll", railArrows, { passive: true });
  $$("[data-rail]").forEach((b) => b.addEventListener("click", () => rail.scrollBy({ left: (b.dataset.rail === "next" ? 1 : -1) * rail.clientWidth * .8, behavior: "smooth" })));
  railArrows();

  /* ---------- La Carta ---------- */
  let tab = D.menu[0].id;
  function renderTabs() {
    $("#cartaTabs").innerHTML = D.menu.map((c) => `<button role="tab" aria-selected="${c.id === tab}" data-cat="${esc(c.id)}">${esc(c.name)}</button>`).join("");
  }
  function renderCarta(collapse) {
    const c = D.menu.find((x) => x.id === tab);
    $("#cartaCat").textContent = c.en;
    const list = $("#cartaList");
    list.innerHTML = c.items.map((it, i) => `<li class="mitem" style="animation-delay:${i * 50}ms">
      <div class="mitem__top"><h3 class="mitem__name">${esc(it.name)}</h3><span class="mitem__dots"></span><span class="mitem__price"><small>${CUR}</small>${it.price}</span></div>
      <div><p class="mitem__desc">${esc(it.desc)}</p>${it.en ? `<p class="mitem__en">${esc(it.en)}</p>` : ""}
        <div class="mitem__badges">${it.size ? `<span class="badge badge--size">${esc(it.size)}</span>` : ""}${it.veg ? `<span class="badge badge--veg">Sin carne</span>` : ""}${it.hot ? `<span class="badge">Nuevo</span>` : ""}</div></div>
      <button class="plus" data-add="${esc(it.id)}" aria-label="Añadir ${esc(it.name)} a su selección"><svg><use href="#i-plus"/></svg></button></li>`).join("");
    const many = c.items.length > 6 && innerWidth <= 860 && collapse !== false;
    list.classList.toggle("is-collapsed", many);
    $("#cartaMore").hidden = !many; $("#cartaMore").textContent = `Ver los ${c.items.length} ↓`;
  }
  $("#cartaTabs").addEventListener("click", (e) => { const b = e.target.closest("[data-cat]"); if (!b) return; tab = b.dataset.cat; renderTabs(); renderCarta(); });
  $("#cartaMore").addEventListener("click", () => renderCarta(false));
  document.addEventListener("click", (e) => { const a = e.target.closest("[data-tab]"); if (a) { tab = a.dataset.tab; renderTabs(); renderCarta(); } });
  renderTabs(); renderCarta();

  /* ---------- Clásicos gallery + lightbox ---------- */
  const cats = ["Todos", ...new Set(D.signatures.map((s) => s.cat))];
  let gcat = "Todos";
  function renderGallery() {
    $("#galTabs").innerHTML = cats.map((c) => `<button role="tab" aria-selected="${c === gcat}" data-g="${esc(c)}">${esc(c)}</button>`).join("");
    const list = D.signatures.filter((s) => gcat === "Todos" || s.cat === gcat);
    $("#gallery").innerHTML = list.map((s, i) => `<figure class="gcard${gcat === "Todos" && i === 0 ? " gcard--wide" : ""}" style="margin:0;animation-delay:${Math.min(i, 12) * 40}ms"><button data-lb="${esc(s.id)}" style="all:unset;display:block;width:100%;height:100%;cursor:zoom-in" aria-label="Ver ${esc(s.name)}"><img src="${esc(s.img)}" alt="${esc(s.name)}" width="1200" height="800" loading="lazy"></button><figcaption><small>${esc(s.cat)}</small><span>${esc(s.name)}</span></figcaption></figure>`).join("");
  }
  $("#galTabs").addEventListener("click", (e) => { const b = e.target.closest("[data-g]"); if (b) { gcat = b.dataset.g; renderGallery(); } });
  renderGallery();
  const lb = $("#lightbox"); let lbReturn = null;
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-lb]"); if (!b) return;
    const s = D.signatures.find((x) => x.id === b.dataset.lb); if (!s) return;
    lbReturn = b; $("#lbImg").src = s.img; $("#lbImg").alt = s.name; $("#lbName").textContent = s.name;
    lb.classList.add("open"); $("#lbClose").focus();
  });
  function closeLb() { lb.classList.remove("open"); if (lbReturn) lbReturn.focus(); }
  $("#lbClose").addEventListener("click", closeLb);
  lb.addEventListener("click", (e) => { if (e.target === lb || e.target.closest("#lbCta")) closeLb(); });

  /* ---------- Story ---------- */
  $("#storyEyebrow").textContent = D.story.eyebrow;
  $("#storyTitle").innerHTML = esc(D.story.title).replace("suiza", '<span class="hl">suiza</span>');
  $("#storyText").innerHTML = D.story.paragraphs.map((p) => `<p>${esc(p)}</p>`).join("");
  $("#timeline").innerHTML = D.story.timeline.map((t) => `<li><b>${esc(t.year)}</b><span>${esc(t.text)}</span></li>`).join("");
  $("#people").innerHTML = D.people.map((p) => `<div class="person"><small>${esc(p.role)}</small><h3>${esc(p.name)}</h3><ul>${p.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul></div>`).join("");

  /* ---------- Selection (cart) ---------- */
  let cart = sanitizeCart(store.get("chalet_cart", {}));
  function sanitizeCart(c) { const o = {}; Object.entries(c || {}).forEach(([k, v]) => { if (CAT[k]) o[k] = Math.max(1, Math.min(50, parseInt(v, 10) || 1)); }); return o; }
  const cartLines = () => Object.entries(cart).map(([id, qty]) => ({ id, qty, name: CAT[id].name, price: CAT[id].price }));
  const cartTotal = () => cartLines().reduce((s, l) => s + l.qty * l.price, 0);
  const cartCount = () => Object.values(cart).reduce((a, b) => a + b, 0);
  function setCart(next, silent) {
    cart = sanitizeCart(next); store.set("chalet_cart", cart);
    renderCart(); renderSel(); updatePreview();
    if (!silent) { const c = $("[data-count]"); c.classList.remove("bump"); void c.offsetWidth; c.classList.add("bump"); }
  }
  function add(id, qty) {
    if (!CAT[id]) return;
    const n = Object.assign({}, cart); n[id] = (n[id] || 0) + (qty || 1); setCart(n);
    toast(`<b>✓</b> ${esc(CAT[id].name)} añadido a su selección`);
  }
  function renderCart() {
    const n = cartCount();
    $$("[data-count]").forEach((c) => { c.textContent = n; c.hidden = !n; });
    $("#mbarCart").textContent = n ? `${n} · ${money(cartTotal())}` : "0";
    const L = cartLines();
    $("#lines").innerHTML = L.length ? L.map((l) => `<div class="line"><span class="line__name">${esc(l.name)}</span><span class="line__price">${money(l.qty * l.price)}</span>
      <div class="qty"><button data-q="-1" data-id="${esc(l.id)}" aria-label="Quitar uno">−</button><span>${l.qty}</span><button data-q="1" data-id="${esc(l.id)}" aria-label="Añadir uno">+</button></div><small style="color:var(--muted);align-self:center;text-align:right">${money(l.price)} c/u</small></div>`).join("")
      : `<div class="empty"><svg><use href="#i-bell"/></svg><p>Aún no ha seleccionado platos.<br>La pre-selección es opcional.</p><a class="btn btn--outline btn--sm" href="#carta" data-close-drawer>Ver la carta</a></div>`;
    $("#cartTotal").textContent = money(cartTotal());
  }
  $("#lines").addEventListener("click", (e) => {
    const b = e.target.closest("[data-q]"); if (b) { const n = Object.assign({}, cart); n[b.dataset.id] = (n[b.dataset.id] || 0) + +b.dataset.q; if (n[b.dataset.id] <= 0) delete n[b.dataset.id]; setCart(n, true); }
    if (e.target.closest("[data-close-drawer]")) drawer(false);
  });
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-add]"); if (b) { e.preventDefault(); add(b.dataset.add); } });
  let drawerReturn = null;
  function drawer(open) {
    const d = $("#drawer"); d.classList.toggle("open", open); $("#scrim").classList.toggle("open", open); d.setAttribute("aria-hidden", !open);
    if (open) { drawerReturn = document.activeElement; $("#drawerClose").focus(); } else if (drawerReturn) drawerReturn.focus();
    updateMbar();
  }
  document.addEventListener("click", (e) => { if (e.target.closest("[data-open-cart]")) { e.preventDefault(); drawer(true); } });
  $("#drawerClose").addEventListener("click", () => drawer(false));
  $("#scrim").addEventListener("click", () => drawer(false));
  $("#drawerGo").addEventListener("click", () => drawer(false));

  /* ---------- Funnel ---------- */
  const F = { step: 1, intent: null, meal: null, time: null, occasion: null, topic: null };
  const steps = $$("#steps li");
  function markIntent() { $$("[data-intent]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.intent === F.intent)); }
  function showStep(n) {
    F.step = n;
    $$(".fstep").forEach((s) => s.classList.toggle("is-active", +s.dataset.step === n));
    steps.forEach((li, i) => { li.classList.toggle("is-current", i + 1 === n); li.classList.toggle("is-done", i + 1 < n); });
    $("#fBack").hidden = n === 1;
    $("#fNext").hidden = n === 4 || n === 1;
    $("#fMsg").textContent = "";
    const ask = F.intent === "consulta";
    $("#s2book").hidden = ask; $("#s2ask").hidden = !ask;
    $("#s2title").textContent = ask ? "¿Sobre qué es su consulta?" : F.intent === "evento" ? "Detalles de su celebración" : "Detalles de su reserva";
    if (n === 4) renderReview();
    updatePreview();
  }
  $$("[data-intent]").forEach((b) => b.addEventListener("click", () => { F.intent = b.dataset.intent; markIntent(); renderTimes(); showStep(2); }));
  function renderTimes() {
    const date = $("#fDate").value;
    const s = C.isDate(date) ? C.slots(D.hours, date) : [];
    const box = $("#fTimes");
    if (!s.length) { box.innerHTML = `<span style="opacity:.7">Elija una fecha válida.</span>`; return; }
    box.innerHTML = ["almuerzo", "cena"].map((m) => {
      const xs = s.filter((x) => x.meal === m); if (!xs.length) return "";
      return `<div style="width:100%;font-size:.78rem;opacity:.6;margin-top:4px">${m === "almuerzo" ? "Almuerzo" : "Cena"}</div>` + xs.map((x) => {
        const ok = C.checkSlot(D.hours, TZ, date, x.time).ok;
        return `<button type="button" class="chip" data-time="${x.time}" aria-pressed="${F.time === x.time}" ${ok ? "" : "disabled"}>${x.time}</button>`;
      }).join("");
    }).join("");
    if (F.time && !C.checkSlot(D.hours, TZ, date, F.time).ok) F.time = null;
  }
  $("#fDate").addEventListener("change", () => { renderTimes(); updatePreview(); });
  $("#fParty").addEventListener("change", updatePreview);
  $("#fTimes").addEventListener("click", (e) => { const b = e.target.closest("[data-time]"); if (!b) return; F.time = b.dataset.time; $$("[data-time]").forEach((x) => x.setAttribute("aria-pressed", x === b)); updatePreview(); });
  $("#fOcc").addEventListener("click", (e) => { const b = e.target.closest("[data-occ]"); if (!b) return; F.occasion = F.occasion === b.dataset.occ ? null : b.dataset.occ; $$("[data-occ]").forEach((x) => x.setAttribute("aria-pressed", x.dataset.occ === F.occasion)); updatePreview(); });
  $("#fTopics").addEventListener("click", (e) => { const b = e.target.closest("[data-topic]"); if (!b) return; F.topic = b.dataset.topic; $$("[data-topic]").forEach((x) => x.setAttribute("aria-pressed", x === b)); updatePreview(); });
  ["#fName", "#fPhone", "#fNote", "#fQuestion"].forEach((s) => $(s).addEventListener("input", updatePreview));
  function renderSel() {
    const L = cartLines();
    $("#fSel").innerHTML = `<div class="fsel__head"><span>Pre-selección de platos (opcional)</span><button type="button" class="btn btn--ghost btn--sm" data-open-cart>${L.length ? "Editar" : "Añadir platos"}</button></div>` +
      (L.length ? `<ul>${L.map((l) => `<li><span>${l.qty}× ${esc(l.name)}</span><span>${money(l.qty * l.price)}</span></li>`).join("")}<li style="font-weight:800;border-top:1px dashed rgba(247,242,232,.2);margin-top:6px;padding-top:8px"><span>Total estimado</span><span>${money(cartTotal())}</span></li></ul>` : `<p style="margin:0;opacity:.6;font-size:.9rem">Puede elegir platos de la carta para que la cocina le espere.</p>`);
  }
  function data() {
    const phone = C.normalizePhone($("#fPhone").value, D.config.phonePrefix, D.config.phoneDigits);
    return {
      intent: F.intent || "reserva", date: $("#fDate").value, time: F.time, party: +$("#fParty").value > 20 ? "Más de 20" : +$("#fParty").value,
      occasion: F.occasion, topic: F.topic, question: $("#fQuestion").value.trim(),
      lines: F.intent === "consulta" ? [] : cartLines(), name: $("#fName").value.trim(), phone, rawPhone: $("#fPhone").value.trim(), notes: $("#fNote").value.trim(),
    };
  }
  function validate(n) {
    const d = data();
    if (n === 2 && d.intent !== "consulta") {
      const c = C.checkSlot(D.hours, TZ, d.date, d.time || "");
      if (!d.time) return "Elija una hora disponible.";
      if (!c.ok) return { closed: "Ese horario está fuera de nuestro horario de reservas.", past: "Esa hora ya pasó: elija otra.", bad_date: "Elija una fecha válida.", too_far: "Aceptamos reservas hasta 90 días antes." }[c.reason] || "Elija otra hora.";
    }
    if (n === 2 && d.intent === "consulta" && !d.question && !d.topic) return "Cuéntenos brevemente su consulta.";
    if (n === 3) {
      if (d.name.length < 2) return "Indíquenos su nombre.";
      if (!d.phone) return "Su WhatsApp debe tener 8 dígitos y empezar con 6 o 7 (ej. 70012345).";
    }
    return "";
  }
  $("#fNext").addEventListener("click", () => { const err = validate(F.step); if (err) { $("#fMsg").textContent = err; return; } showStep(Math.min(4, F.step + 1)); });
  $("#fBack").addEventListener("click", () => showStep(Math.max(1, F.step - 1)));
  function updatePreview() {
    const d = data();
    $("#waPreview").innerHTML = esc(C.waText(Object.assign({}, d, { phone: d.phone || d.rawPhone }), CUR)).replace(/\*(.+?)\*/g, "<b>$1</b>") + "<time>ahora</time>";
  }
  function renderReview() {
    const d = data();
    const rows = d.intent === "consulta" ? [["Motivo", "Consulta"], ["Tema", d.topic || "—"], ["Consulta", d.question || "—"]]
      : [["Motivo", d.intent === "evento" ? "Celebración / evento" : "Reserva de mesa"], ["Fecha", C.prettyDate(d.date)], ["Hora", d.time], ["Personas", d.party], ["Ocasión", d.occasion || "—"], ["Pre-selección", d.lines.length ? `${d.lines.length} plato(s) · ${money(cartTotal())}` : "—"]];
    rows.push(["Nombre", d.name], ["WhatsApp", (d.phone || "").replace(/^591/, "")]);
    if (d.notes) rows.push(["Nota", d.notes]);
    $("#review").innerHTML = `<div class="review"><dl>${rows.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join("")}</dl></div>
      <button type="button" class="btn btn--whatsapp btn--lg btn--block" id="fSend" style="margin-top:20px"><svg width="20" height="20"><use href="#i-wa"/></svg>Enviar por WhatsApp</button>
      <p style="font-size:.82rem;opacity:.6;margin-top:10px">El equipo del Chalet confirmará su reserva por WhatsApp.</p>`;
    $("#fSend").addEventListener("click", send);
  }

  let clientRef = null, sending = false;
  const ERR = {
    store_paused: "En este momento no estamos tomando reservas en línea. Escríbanos por WhatsApp o llame al (+591-3) 343 6070.",
    invalid_phone: "Revise su número de WhatsApp (8 dígitos).",
    slot_closed: "Ese horario está fuera de nuestro horario de reservas.",
    slot_past: "Esa hora ya pasó: elija otra.",
    slot_full: "Ese horario ya está completo. Elija otra hora, por favor.",
    rate_limited: "Recibimos varias solicitudes seguidas. Espere unos minutos, por favor.",
    customer_blocked: "No pudimos registrar su reserva en línea. Llámenos al (+591-3) 343 6070.",
    missing_name: "Indíquenos su nombre.",
  };
  const mapErr = (code) => { code = String(code || ""); if (code.startsWith("sold_out:")) return `Hoy no tenemos ${code.slice(9)}. Quítelo de su selección, por favor.`; return ERR[code] || null; };

  async function placeReservation(d) {
    if (!CFG.supabaseUrl || !CFG.supabaseKey) return { offline: true };
    clientRef = clientRef || ("web-" + Math.random().toString(36).slice(2) + Date.now().toString(36));
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 6000);
    try {
      const r = await fetch(CFG.supabaseUrl.replace(/\/$/, "") + "/rest/v1/rpc/place_reservation", {
        method: "POST", signal: ctrl.signal,
        headers: { "Content-Type": "application/json", apikey: CFG.supabaseKey, Authorization: "Bearer " + CFG.supabaseKey },
        body: JSON.stringify({ payload: { client_ref: clientRef, channel: "web", store: BRANCH.id, kind: d.intent, date: d.date, time: d.time, party: typeof d.party === "number" ? d.party : 21, occasion: d.occasion, customer_name: d.name, customer_phone: d.phone, notes: [d.notes, d.topic, d.question].filter(Boolean).join(" · "), items: d.lines.map((l) => ({ id: l.id, qty: l.qty })) } }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { const code = (j.message || j.hint || "").trim(); return { error: mapErr(code) ? code : null, offline: !mapErr(code) }; }
      return j;
    } catch (e) { return { offline: true }; } finally { clearTimeout(t); }
  }
  async function send() {
    if (sending) return; sending = true;
    const btn = $("#fSend"); btn.disabled = true; btn.textContent = "Registrando…";
    const d = data();
    let res = d.intent === "consulta" ? { offline: true } : await placeReservation(d);
    if (res.error) { $("#fMsg").textContent = mapErr(res.error); btn.disabled = false; btn.innerHTML = `<svg width="20" height="20"><use href="#i-wa"/></svg>Enviar por WhatsApp`; sending = false; return; }
    const trackUrl = res.tracking_token ? `${(CFG.siteUrl || location.origin).replace(/\/$/, "")}${CFG.trackPath || "/reserva/"}?t=${res.tracking_token}` : null;
    const text = C.waText(Object.assign({}, d, { code: res.code, trackUrl }), CUR);
    const url = waUrl(BRANCH.whatsapp, text);
    if (res.code) saveHistory({ id: res.code, at: Date.now(), date: d.date, time: d.time, party: d.party, cart: Object.assign({}, cart), track: res.tracking_token });
    $("#review").innerHTML = `<div class="success"><p style="margin:0 0 6px;opacity:.8">${res.code ? "Solicitud registrada" : "¡Listo!"}</p>${res.code ? `<b class="code">${esc(res.code)}</b>` : ""}
      <p>Abrimos WhatsApp para que envíe su ${d.intent === "consulta" ? "consulta" : "solicitud"}. El equipo le confirmará en breve.</p>
      <div class="ctas" style="justify-content:center"><a class="btn btn--whatsapp" href="${esc(url)}" target="_blank" rel="noopener">Abrir WhatsApp</a>${trackUrl ? `<a class="btn btn--accent" href="${esc(trackUrl)}">📍 Seguir mi reserva</a>` : ""}</div></div>`;
    window.open(url, "_blank", "noopener");
    clientRef = null; sending = false;
    if (d.intent !== "consulta") setCart({}, true);
  }

  // [data-start] links → funnel
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-start]"); if (!a) return;
    F.intent = a.dataset.start || "reserva"; markIntent(); renderTimes(); showStep(2);
  });

  /* ---------- Mi Reserva (history) ---------- */
  function history() { return store.get("chalet_history", []).slice(0, 3); }
  function saveHistory(entry) { const h = history().filter((x) => x.id !== entry.id); h.unshift(entry); store.set("chalet_history", h.slice(0, 3)); }

  /* ---------- mobile bar ---------- */
  const mbar = $("#mbar"); let overFooter = false, overFunnel = false;
  function updateMbar() {
    const heroBottom = hero.getBoundingClientRect().bottom;
    const hide = heroBottom > 80 || overFooter || overFunnel || $("#chat").classList.contains("open") || $("#drawer").classList.contains("open");
    mbar.classList.toggle("is-hidden", hide);
    $("#aiFab").classList.toggle("is-hidden", overFooter || $("#chat").classList.contains("open"));
  }
  new IntersectionObserver(([en]) => { overFooter = en.isIntersecting; updateMbar(); }).observe($("#footer"));
  new IntersectionObserver(([en]) => { overFunnel = en.isIntersecting; updateMbar(); }, { threshold: .25 }).observe($("#reservar"));

  /* ---------- reveal ---------- */
  const io = new IntersectionObserver((ens) => ens.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } }), { threshold: .12 });
  $$(".reveal").forEach((el) => io.observe(el));

  /* ---------- footer dropdowns: one at a time ---------- */
  $$(".fgroup").forEach((d) => d.addEventListener("toggle", () => { if (d.open && innerWidth > 860) $$(".fgroup").forEach((o) => { if (o !== d) o.open = false; }); }));
  document.addEventListener("click", (e) => { if (innerWidth > 860 && !e.target.closest(".fgroup")) $$(".fgroup[open]").forEach((d) => (d.open = false)); });

  /* =====================================================================
     Suiz·IA chat
     ===================================================================== */
  const chat = $("#chat"), log = $("#chatLog"), input = $("#chatInput");
  const SS = sessionStorage;
  let msgs = store.get("suizia_msgs", [], SS);
  let state = store.get("suizia_state", null, SS) || { cart: {}, stage: "browsing", history: [] };
  let busy = false, chatReturn = null;
  function openChat() {
    chatReturn = document.activeElement;
    chat.classList.add("open"); chat.setAttribute("aria-hidden", "false"); document.body.classList.add("chat-open");
    if (!log.children.length) bootChat();
    setTimeout(() => input.focus(), 250); updateMbar();
  }
  function closeChat() { chat.classList.remove("open"); chat.setAttribute("aria-hidden", "true"); document.body.classList.remove("chat-open"); stopVoice(); updateMbar(); if (chatReturn) chatReturn.focus(); }
  document.addEventListener("click", (e) => { if (e.target.closest("[data-open-chat]")) { e.preventDefault(); setMenu(false); openChat(); } });
  $("#chatClose").addEventListener("click", closeChat);
  document.addEventListener("keydown", (e) => { if (e.key !== "Escape") return; if (lb.classList.contains("open")) closeLb(); else if (chat.classList.contains("open")) closeChat(); else if ($("#drawer").classList.contains("open")) drawer(false); else if (panel.classList.contains("open")) setMenu(false); });

  function md(t) {
    let h = esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
    const lines = h.split(/\n/); let out = "", inList = false;
    lines.forEach((l) => { const m = l.match(/^\s*[-•]\s+(.*)/); if (m) { if (!inList) { out += "<ul>"; inList = true; } out += `<li>${m[1]}</li>`; } else { if (inList) { out += "</ul>"; inList = false; } if (l.trim()) out += `<p>${l}</p>`; } });
    if (inList) out += "</ul>"; return out;
  }
  function bubble(role, text) { const d = document.createElement("div"); d.className = "msg msg--" + role; d.innerHTML = md(text); log.appendChild(d); log.scrollTop = log.scrollHeight; return d; }
  function chips(opts) { const w = document.createElement("div"); w.className = "qr"; opts.forEach((o) => { const b = document.createElement("button"); b.type = "button"; b.textContent = o; b.addEventListener("click", () => { w.remove(); ask(o); }); w.appendChild(b); }); log.appendChild(w); log.scrollTop = log.scrollHeight; }
  function bootChat() {
    if (msgs.length) { msgs.forEach((m) => bubble(m.role === "user" ? "user" : "bot", m.content)); return; }
    bubble("bot", "¡Bienvenido al Chalet La Suisse! Soy **Suiz·IA** 🇨🇭 Le ayudo a reservar su mesa, conocer la carta o elegir platos. ¿En qué le puedo servir?");
    const start = ["Quiero reservar una mesa", "¿Qué me recomienda?", "¿A qué hora abren hoy?", "Opciones sin carne"];
    if (history().length) start.unshift("🇨🇭 Lo de siempre");
    chips(start);
  }
  const safeWa = (u) => typeof u === "string" && u.startsWith("https://wa.me/");
  const safeTrack = (u) => { try { const x = new URL(u, location.href); return x.pathname.replace(/\/$/, "/") === (CFG.trackPath || "/reserva/") && /^[0-9a-f-]{36}$/i.test(x.searchParams.get("t") || ""); } catch (e) { return false; } };
  function card(cls, html) { const d = document.createElement("div"); d.className = "ccard " + cls; d.innerHTML = html; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; }

  async function ask(text) {
    text = String(text || "").trim(); if (!text || busy) return;
    busy = true; bubble("user", text); msgs.push({ role: "user", content: text.slice(0, 1200) });
    const typing = document.createElement("div"); typing.className = "msg msg--bot"; typing.innerHTML = '<span class="typing"><i></i><i></i><i></i></span>'; log.appendChild(typing); log.scrollTop = log.scrollHeight;
    setMic("thinking");
    state.cart = Object.assign({}, cart); state.history = history();
    let botEl = null, botText = "", cartCard = null;
    try {
      const r = await fetch("/api/suizia", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/x-ndjson" }, body: JSON.stringify({ messages: msgs.slice(-16), state, channel: voice.active ? "voice" : "text" }) });
      if (!r.ok) throw Object.assign(new Error("http"), { status: r.status });
      const reader = r.body.getReader(); const dec = new TextDecoder(); let buf = "";
      for (;;) {
        const { value, done } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let i; while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line) continue;
          let ev; try { ev = JSON.parse(line); } catch (e) { continue; }
          if (typing.parentNode) typing.remove();
          handle(ev);
        }
      }
      function handle(ev) {
        if (ev.type === "text") { if (!botEl) botEl = bubble("bot", ""); botText += ev.text; botEl.innerHTML = md(botText); log.scrollTop = log.scrollHeight; }
        else if (ev.type === "cart") { setCart(ev.cart || {}, false); const L = cartLines(); const html = `<h4>Su selección</h4><ul>${L.map((l) => `<li><span>${l.qty}× ${esc(l.name)}</span><span>${money(l.qty * l.price)}</span></li>`).join("") || "<li>Vacía</li>"}</ul><div class="tot"><span>Total estimado</span><span>${money(cartTotal())}</span></div>`; if (cartCard) cartCard.innerHTML = html; else cartCard = card("", html); botEl = null; }
        else if (ev.type === "options") { chips((ev.options || []).slice(0, 4)); }
        else if (ev.type === "readback") { card("ccard--receipt", `<h4>Revise su reserva</h4>${md(ev.summary || "")}`); chips(["Sí, confirmar", "Cambiar algo"]); botEl = null; }
        else if (ev.type === "order" && safeWa(ev.url)) {
          card("ccard--ok", `<h4>Reserva ${esc(ev.id)} lista</h4><p style="margin:0">Envíela por WhatsApp para que el equipo la confirme.</p><a class="btn btn--whatsapp btn--block" href="${esc(ev.url)}" target="_blank" rel="noopener">Enviar por WhatsApp</a>${ev.track && safeTrack(ev.track) ? `<a class="btn btn--accent btn--block" href="${esc(ev.track)}">📍 Seguir mi reserva</a>` : ""}`);
          if (ev.entry) saveHistory(ev.entry); botEl = null;
        }
        else if (ev.type === "track" && safeTrack(ev.url)) { card("", `<a class="btn btn--accent btn--block" href="${esc(ev.url)}">📍 Seguir mi reserva ${esc(ev.code || "")}</a>`); botEl = null; }
        else if (ev.type === "handoff" && safeWa(ev.url)) { card("", `<a class="btn btn--whatsapp btn--block" href="${esc(ev.url)}" target="_blank" rel="noopener">Hablar con una persona</a>`); botEl = null; }
        else if (ev.type === "state" && ev.state) { state = ev.state; store.set("suizia_state", state, SS); }
        else if (ev.type === "error") { throw Object.assign(new Error("model"), { status: ev.kind === "not_configured" ? 503 : 0 }); }
      }
      if (botText) { msgs.push({ role: "assistant", content: botText.slice(0, 1200) }); speak(botText); } else setMic("idle");
      msgs = msgs.slice(-20); store.set("suizia_msgs", msgs, SS);
    } catch (e) {
      if (typing.parentNode) typing.remove();
      msgs.pop(); store.set("suizia_msgs", msgs, SS);
      const s = e.status;
      const msg = [503, 404, 501, 405].includes(s) ? "Suiz·IA se está preparando 🛠️ Muy pronto podrá reservar conversando conmigo."
        : s === 429 ? "Recibí muchas preguntas seguidas. Espere un minuto, por favor."
        : "Se cortó la conexión. Inténtelo de nuevo.";
      const d = bubble("bot", msg);
      d.insertAdjacentHTML("beforeend", `<p style="margin-top:8px"><a href="#carta">Ver la carta</a> · <a href="#reservar" data-start>Reservar por WhatsApp</a></p>`);
      setMic("idle");
    } finally { busy = false; }
  }
  $("#chatForm").addEventListener("submit", (e) => { e.preventDefault(); const t = input.value; input.value = ""; ask(t); });
  log.addEventListener("click", (e) => { if (e.target.closest('a[href^="#"]') && innerWidth <= 760) closeChat(); });

  /* ---------- Voice (Web Speech API) ---------- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const voice = { active: false, rec: null, wake: null };
  const mic = $("#mic");
  function setMic(s) { mic.dataset.state = s; $("#voiceStatus").textContent = { idle: "Toque el micrófono y hable", listening: "Escuchando…", thinking: "Pensando…", speaking: "Hablando… toque para interrumpir" }[s]; }
  if (SR) {
    mic.hidden = false; $("#voiceBar").hidden = false;
    mic.addEventListener("click", () => {
      if (speechSynthesis.speaking) { speechSynthesis.cancel(); }
      if (mic.dataset.state === "listening") { voice.rec && voice.rec.stop(); return; }
      listen();
    });
  }
  async function wakeLock() { try { if ("wakeLock" in navigator && !voice.wake) voice.wake = await navigator.wakeLock.request("screen"); } catch (e) { /* ignore */ } }
  function listen() {
    const rec = new SR(); voice.rec = rec; voice.active = true; wakeLock();
    rec.lang = "es-BO"; rec.interimResults = true; rec.maxAlternatives = 1;
    let final = "";
    rec.onstart = () => setMic("listening");
    rec.onresult = (e) => { let t = ""; for (let i = e.resultIndex; i < e.results.length; i++) { if (e.results[i].isFinal) final += e.results[i][0].transcript; else t += e.results[i][0].transcript; } input.value = final + t; };
    rec.onerror = (e) => { setMic("idle"); if (e.error === "not-allowed" || e.error === "service-not-allowed") bubble("bot", "No tengo permiso para usar el micrófono. Puede escribirme sin problema 🙂"); else if (e.error === "language-not-supported") rec.lang = "es-ES"; };
    rec.onend = () => { if (final.trim()) { input.value = ""; ask(final.trim()); } else if (mic.dataset.state === "listening") setMic("idle"); };
    try { rec.start(); } catch (e) { setMic("idle"); }
  }
  function stopVoice() { voice.active = false; try { voice.rec && voice.rec.abort(); } catch (e) { /* */ } if ("speechSynthesis" in window) speechSynthesis.cancel(); if (voice.wake) { voice.wake.release().catch(() => {}); voice.wake = null; } setMic("idle"); }
  function cleanForSpeech(t) {
    return t.replace(/https?:\/\/\S+/g, "").replace(/[*_#>`]/g, "").replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "")
      .replace(/Bs\.?\s?(\d+)/g, "$1 bolivianos").replace(/·/g, ",").replace(/\s+/g, " ").trim();
  }
  function speak(text) {
    if (!voice.active || !("speechSynthesis" in window)) { setMic("idle"); return; }
    const u = new SpeechSynthesisUtterance(cleanForSpeech(text));
    const vs = speechSynthesis.getVoices();
    u.voice = vs.find((v) => /es[-_]BO/i.test(v.lang)) || vs.find((v) => /es[-_](419|US|MX|AR|PE)/i.test(v.lang)) || vs.find((v) => /^es/i.test(v.lang)) || null;
    u.lang = (u.voice && u.voice.lang) || "es-ES"; u.rate = 1.02;
    u.onstart = () => setMic("speaking");
    u.onend = () => { setMic("idle"); if ($("#handsFree").checked && chat.classList.contains("open")) listen(); };
    speechSynthesis.speak(u);
  }

  /* ---------- init ---------- */
  renderTicker(); renderStatus(); renderCart(); renderSel(); renderTimes(); showStep(1); onScroll();
  setInterval(() => { renderStatus(); renderTicker(); }, 60000);
})();
