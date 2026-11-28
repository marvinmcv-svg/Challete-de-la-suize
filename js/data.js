/* =====================================================================
   Chalet La Suisse · Santa Cruz de la Sierra — ALL site content.
   Shared by the website (window.CHALET), the Suiz·IA assistant tools and
   the database seed (module.exports). Same ids everywhere.

   Sources (fetched 2026-11-28):
   [WEB]  https://chaletlasuisse.com/santacruz/          (restaurant's own site)
   [IG]   https://www.instagram.com/chaletlasuisse/      (bio + posts)
   [TA]   https://www.tripadvisor.com/Restaurant_Review-g297317-d1805913  (ratings/features)
   Anything not found in those sources is NOT here — see README "Needs owner input".
   ===================================================================== */
(function (root, factory) {
  const data = factory();
  if (typeof module === "object" && module.exports) module.exports = data;
  else root.CHALET = data;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const CHALET = {
    name: "Chalet La Suisse",
    slogan: "Cocina de altura", // [WEB] home slider "COCINA DE ALTURA"
    tagline: "Creaciones deliciosas con lo mejor de la tradición suiza", // [WEB]
    city: "Santa Cruz de la Sierra",

    config: {
      callCenter: "59170441133",          // [WEB] "Cel. 70441133"; [IG] location page "+591 70441133"
      landline: "+59133436070",           // [WEB] "(+591-3) 343 6070"; [TA] "+591 3 3436070"
      landlineLabel: "(+591-3) 343 6070",
      instagram: "https://www.instagram.com/chaletlasuisse/",
      facebook: "https://www.facebook.com/chaletlasuissescz/",
      website: "https://chaletlasuisse.com/santacruz/",
      timezone: "America/La_Paz",
      currency: "Bs",                     // [WEB] prices written "Bs. 80"
      locale: "es-BO",
      phonePrefix: "591",
      phoneDigits: 8,
      openedSantaCruz: "1998-12-05",      // [WEB] "el 5 de diciembre de 1998 Markus Rüegg inaugura…"
    },

    // Reservation hours, per weekday (0 = Sunday). [WEB] "Horarios de reservas · Lunes a Domingo
    // 12:00 – 14:30 · 18:30 – 24:00 (lunes a sábado) · 18:30 – 23:00 (domingo)"
    hours: {
      0: [["12:00", "14:30"], ["18:30", "23:00"]],
      1: [["12:00", "14:30"], ["18:30", "24:00"]],
      2: [["12:00", "14:30"], ["18:30", "24:00"]],
      3: [["12:00", "14:30"], ["18:30", "24:00"]],
      4: [["12:00", "14:30"], ["18:30", "24:00"]],
      5: [["12:00", "14:30"], ["18:30", "24:00"]],
      6: [["12:00", "14:30"], ["18:30", "24:00"]],
    },

    base: "Cocina de autor de tradición suiza con ingredientes seleccionados", // [WEB] "INGREDIENTES SELECCIONADOS"

    // ---- La Carta (current menu shown on the restaurant's site, with prices) ----
    menu: [
      {
        id: "entradas", name: "Entradas", en: "Starters",
        items: [
          // [WEB] "CEVICHE MIX Bs. 80"
          { id: "ceviche-mix", name: "Ceviche Mix", price: 80,
            desc: "Ceviche de corvina, pulpo y langostinos, leche de tigre y maíz tostado.",
            en: "Corvina ceviche, with octopus and shrimps." },
          // [WEB] "TAQUITOS PIBIL Bs. 64"
          { id: "taquitos-pibil", name: "Taquitos Pibil", price: 64,
            desc: "Taquitos rellenos con cerdo a la barbacoa ahumada.",
            en: "Taquitos stuffed with smoked barbecue pork." },
          // [WEB] "CAUSA ACEVICHADA Bs. 72"
          { id: "causa-acevichada", name: "Causa Acevichada", price: 72,
            desc: "Causa de papa con mariscos acevichados.",
            en: "Potato causa with seafood ceviche." },
          // [WEB] "CHUPIN THAI Bs. 72"
          { id: "chupin-thai", name: "Chupín Thai", price: 72,
            desc: "Sopa a base de curry, leche de coco y frutos de mar.",
            en: "Curry soup with coconut milk and seafood." },
        ],
      },
      {
        id: "platos", name: "Platos", en: "Main courses",
        items: [
          // [WEB] "TUTTO MARE AJI GIALLO Bs. 155"
          { id: "tutto-mare", name: "Tutto Mare Ají Giallo", price: 155,
            desc: "Lingüini con salsa cremosa de ají amarillo y frutos de mar.",
            en: "Linguine with yellow chili creamy sauce and frutti di mare." },
          // [WEB] "RIB-EYE STEAK Bs. 155"
          { id: "rib-eye", name: "Rib-Eye Steak", price: 155,
            desc: "Ojo de bife argentino, nido de verduras frescas con aderezo francés, chimichurri casero y yuca frita.",
            en: "Argentinian rib-eye steak, nest of fresh vegetables with French dressing and fried yucca." },
          // [WEB] "SALMON NAVARRA Bs. 158"
          { id: "salmon-navarra", name: "Salmón Navarra", price: 158,
            desc: "Salmón a la plancha con aceite de oliva, láminas de ajo y ají, con puré rústico de papa aromatizado con wasabi.",
            en: "Grilled salmon with olive oil, garlic and chili, rustic mashed potato with wasabi." },
        ],
      },
      {
        id: "postres", name: "Postres", en: "Desserts",
        items: [
          // [WEB] "FONDUE DE CHOCOLATE Bs. 80 … (2 Pers.)"
          { id: "fondue-chocolate", name: "Fondue de Chocolate", price: 80, size: "Para 2 personas", veg: true,
            desc: "Con variedad de frutas y helado de vainilla.",
            en: "With a variety of fruits and vanilla ice cream. For two." },
          // [WEB] "CRÈME BRULEÈ Bs. 42"; photo [WEB] gallery "Postres Creme Brule"
          { id: "creme-brulee", name: "Crème Brûlée", price: 42, veg: true, img: "assets/img/dish-creme-brulee.webp",
            desc: "Con azúcar caramelizada y frutillas.",
            en: "Crème brûlée with caramel and strawberries." },
          // [WEB] "SEMIFREDO ROBI Bs. 42"
          { id: "semifredo-robi", name: "Semifredo Robi", price: 42, veg: true,
            desc: "Semifredo de crema con pasas en kirsch, chocolate y crocantes de nuez caramelizada.",
            en: "Semifreddo cream with kirsch raisins, chocolate and caramelised nuts." },
        ],
      },
    ],

    // ---- Clásicos de la casa: dishes photographed in the restaurant's own gallery ----
    // No public price → never priced or sold online; the assistant says "consulte en el restaurante".
    signatures: [
      { id: "fondue-bourguignonne", name: "Fondue Bourguignonne", cat: "Fondues", img: "assets/img/dish-fondue-bourguignonne.webp",
        note: "[WEB] gallery '08-Platos-Fondues-Fondue-Bourguinonne'; [IG] post u5-hSYQppT" },
      { id: "cola-langosta", name: "Cola de Langosta La Suisse", cat: "Mariscos", img: "assets/img/dish-cola-langosta.webp",
        note: "[WEB] gallery '19-Platos-Mariscos-Cola-de-Langosta-La-Suisse'; [IG] post u3bX15Qpj6" },
      { id: "magret-guapuru", name: "Magret de Pato al Guapurú", cat: "Aves", img: "assets/img/dish-magret-guapuru.webp",
        note: "[WEB] gallery '02-Platos-Aves-Magret-de-Pato-al-Guapurú'" },
      { id: "trucha-lucerna", name: "Trucha de Lucerna", cat: "Pescados", img: "assets/img/dish-trucha-lucerna.webp",
        note: "[WEB] gallery '27-Platos-Pescados-Trucha-de-Lucerna'; [IG] post vXAJbcQpie" },
      { id: "astoria-steak", name: "Astoria Steak", cat: "Carnes", img: "assets/img/dish-astoria-steak.webp",
        note: "[WEB] gallery '01-Platos-Astoria-Steak'; [IG] post vW_3-swpgs" },
      { id: "cordero-engadin", name: "Cordero de Engadin", cat: "Carnes", img: "assets/img/dish-cordero-engadin.webp",
        note: "[WEB] gallery '05-Platos-Carne-de-Cordero-Cordero-de-Engadin'" },
      { id: "llama-pimienta-verde", name: "Llama a la Pimienta Verde", cat: "Carnes", img: "assets/img/dish-llama-pimienta-verde.webp",
        note: "[WEB] gallery '06-Platos-Carne-de-Llama-Llama-a-la-Pimienta-Verde'" },
      { id: "llama-cazador", name: "Llama al Cazador", cat: "Carnes", img: "assets/img/dish-llama-cazador.webp",
        note: "[WEB] gallery '07-Platos-Carne-de-Llama-Llama-al-Cazador'" },
      { id: "pato-teriyaki", name: "Pato Teriyaki", cat: "Aves", img: "assets/img/dish-pato-teriyaki.webp",
        note: "[WEB] gallery '21-Platos-Pato-Tereyaki'; [IG] post vXAnU-Qpld" },
      { id: "salmon-rin", name: "Salmón Rin", cat: "Pescados", img: "assets/img/dish-salmon-rin.webp",
        note: "[WEB] gallery '26-Platos-Pescados-Salmón-Rin'" },
      { id: "paella-valenciana", name: "Paella Mixta Valenciana", cat: "Mariscos", img: "assets/img/dish-paella-valenciana.webp",
        note: "[WEB] gallery '18-Platos-Paellas-Paella-Mixta-Valenciana'" },
      { id: "langostinos-locopaya", name: "Langostinos Locopaya", cat: "Mariscos", img: "assets/img/dish-langostinos-locopaya.webp",
        note: "[WEB] gallery '14-Platos-Langostinos-Locopaya'" },
      { id: "linguini-tutto-mare", name: "Linguini Tutto Mare", cat: "Pastas", img: "assets/img/dish-linguini-tutto-mare.webp",
        note: "[WEB] gallery '20-Platos-Pastas-Linguini-Tutto-Mare'" },
      { id: "basa-azafran", name: "Basa al Azafrán", cat: "Pescados", img: "assets/img/dish-basa-azafran.webp",
        note: "[WEB] gallery '24-Platos-Pescados-Basa-al-Azafrán'" },
      { id: "basa-hojaldre", name: "Basa en Hojaldre", cat: "Pescados", img: "assets/img/dish-basa-hojaldre.webp",
        note: "[WEB] gallery '25-Platos-Pescados-Basa-en-Hojaldre'" },
      { id: "atun-tataki", name: "Atún Tataki", cat: "Entradas", img: "assets/img/dish-atun-tataki.webp",
        note: "[WEB] gallery 'Atún-Tataki' (2018)" },
      { id: "piqueo-grison", name: "Piqueo del Grisón", cat: "Entradas", img: "assets/img/dish-piqueo-grison.webp",
        note: "[WEB] gallery '17-Piqueos-Piqueo-del-Grison'" },
      { id: "jamon-tarijeno", name: "Jamón Tarijeño", cat: "Entradas", img: "assets/img/dish-jamon-tarijeno.webp",
        note: "[WEB] gallery '16-Jamón-Tarijeño'" },
      { id: "entrada-chapaca", name: "Entrada Chapaca", cat: "Entradas", img: "assets/img/dish-entrada-chapaca.webp",
        note: "[WEB] gallery '09-Entradas-Calientes-Entrada-Chapaca'" },
      { id: "champinones-ajillo", name: "Champiñones al Ajillo", cat: "Entradas", img: "assets/img/dish-champinones-ajillo.webp",
        note: "[WEB] gallery '04-Entradas-Calientes-Champiñones-al-Ajillo'" },
      { id: "unas-cangrejo", name: "Uñas de Cangrejo", cat: "Entradas", img: "assets/img/dish-unas-cangrejo.webp",
        note: "[WEB] gallery '22-Piqueos-Uñas-de-Cangrejo'" },
      { id: "ceviche-basa", name: "Ceviche de Basa", cat: "Entradas", img: "assets/img/dish-ceviche-basa.webp",
        note: "[WEB] gallery '10-Entradas-Frias-Ceviche-de-Basa'" },
      { id: "ensalada-huerto", name: "Ensalada del Huerto", cat: "Entradas", img: "assets/img/dish-ensalada-huerto.webp",
        note: "[WEB] gallery '15-Platos-Ligeros-Ensalada-del-Huerto'" },
      { id: "ensalada-caprese", name: "Ensalada Caprese", cat: "Entradas", img: "assets/img/dish-ensalada-caprese.webp",
        note: "[WEB] gallery 'Ensalada-Caprese' (2018)" },
      { id: "tiramisu", name: "Tiramisú", cat: "Postres", img: "assets/img/dish-tiramisu.webp",
        note: "[WEB] gallery '29-Postres-Tiramisú'" },
      { id: "cheesecake", name: "Cheesecake", cat: "Postres", img: "assets/img/dish-cheesecake.webp",
        note: "[WEB] gallery '23-Postres-Cheesecake'" },
      { id: "panacota-chocolate", name: "Panacota de Chocolate", cat: "Postres", img: "assets/img/dish-panacota-chocolate.webp",
        note: "[WEB] gallery 'Panacota-de-Chocolate' (2018)" },
    ],

    // ---- The one location (Instagram bio: "Calle los gomeros 98 barrio Sirari") ----
    branches: [
      { id: "sirari", name: "Chalet La Suisse · Sirari",
        whatsapp: "59170441133",                          // [WEB] Cel. 70441133
        address: "Calle Los Gomeros N.º 98, Barrio Sirari, Santa Cruz de la Sierra", // [WEB] + [IG] bio
        near: "A pocos pasos del Santa Cruz Marriott",    // [TA] description
        maps: "https://www.google.com/maps/search/?api=1&query=Chalet+La+Suisse+Calle+Los+Gomeros+98+Sirari+Santa+Cruz" },
    ],

    people: [
      // [WEB] "Gerente Propietario Markus Rüegg · Miembro de la Academie Culinaire de France ·
      //        Medalla de plata de la Academie Culinaire de France"
      { name: "Markus Rüegg", role: "Gerente Propietario",
        notes: ["Miembro de la Académie Culinaire de France", "Medalla de plata de la Académie Culinaire de France"] },
      // [WEB] "Chef Ejecutivo Fabricio Rüegg · Cordon Bleu (Perú) · IE (España)"
      { name: "Fabricio Rüegg", role: "Chef Ejecutivo", notes: ["Le Cordon Bleu (Perú)", "IE (España)"] },
    ],

    // [TA] fetched 2026-11-28: 4.5 of 5, 640 reviews, #6 of 304 restaurants in Santa Cruz
    reviews: { source: "Tripadvisor", rating: 4.5, count: 640, rank: "N.º 6 de 304 restaurantes en Santa Cruz",
               url: "https://www.tripadvisor.com/Restaurant_Review-g297317-d1805913-Reviews-Chalet_La_Suisse-Santa_Cruz_Santa_Cruz_Department.html" },

    // [TA] features
    amenities: [
      "Terraza cubierta",
      "Estacionamiento",
      "Tarjetas American Express, Mastercard y Visa",
      "Pagos digitales",
      "Opciones vegetarianas y sin gluten (consulte al mesero)",
    ],

    facts: [
      "Chalet La Suisse es un restaurante de cocina de autor de tradición suiza en el Barrio Sirari, Santa Cruz de la Sierra.",
      "La casa nació en La Paz, en una casa alquilada en la Av. Arce; el 5 de diciembre de 1998 Markus Rüegg inauguró Chalet La Suisse Santa Cruz.",
      "La arquitectura fusiona lo moderno con elementos de los típicos chalets suizos.",
      "Markus Rüegg, gerente propietario, es miembro de la Académie Culinaire de France y tiene su medalla de plata.",
      "El chef ejecutivo es Fabricio Rüegg, formado en Le Cordon Bleu (Perú) e IE (España).",
      "Reservas de lunes a domingo de 12:00 a 14:30, y de 18:30 a 24:00 (lunes a sábado) o hasta las 23:00 (domingo).",
      "Teléfono fijo (+591-3) 343 6070 y celular/WhatsApp 70441133.",
      "Tiene terraza cubierta, estacionamiento y acepta American Express, Mastercard y Visa (según Tripadvisor).",
      "En Tripadvisor tiene 4,5 de 5 con 640 opiniones.",
    ],

    story: {
      eyebrow: "Nuestra historia",
      title: "Una casa suiza en el corazón de Santa Cruz",
      paragraphs: [
        "El Restaurant Chalet La Suisse abrió sus puertas en una casa alquilada en la Av. Arce de la ciudad de La Paz. Con el deseo de conquistar los paladares cruceños, el 5 de diciembre de 1998 Markus Rüegg inauguró el Chalet La Suisse Santa Cruz, con una casa diseñada especialmente para esta actividad, fusionando la arquitectura moderna con los elementos de los típicos chalets suizos.",
        "En poco tiempo fue aceptado en Santa Cruz por su alta calidad culinaria, su atención personalizada y sus constantes eventos. Quien nos visita siempre tendrá un trato preferencial y la seguridad de encontrar el mejor servicio.",
      ],
      timeline: [
        { year: "La Paz", text: "Todo empieza en una casa alquilada de la Av. Arce." },
        { year: "1998", text: "5 de diciembre: abre Chalet La Suisse Santa Cruz, en Sirari." },
        { year: "Hoy", text: "Markus y Fabricio Rüegg llevan la cocina y la sala." },
      ],
    },

    // Hero banners (index.html mirrors these; keep in sync)
    hero: [
      { ref: "fondue-bourguignonne", kicker: "La tradición suiza", img: "assets/hero/slide-fondue-bourguignonne.webp" },
      { ref: "cola-langosta", kicker: "Para ocasiones especiales", img: "assets/hero/slide-cola-langosta.webp" },
      { ref: "magret-guapuru", kicker: "Alpes y oriente boliviano", img: "assets/hero/slide-magret-guapuru.webp" },
      { ref: "creme-brulee", kicker: "El final perfecto", img: "assets/hero/slide-creme-brulee.webp" },
    ],
  };

  CHALET.catalog = function () {
    const out = {};
    CHALET.menu.forEach((cat) =>
      cat.items.forEach((it) => {
        out[it.id] = {
          id: it.id, name: it.name, price: it.price,
          kind: cat.id === "postres" ? "dessert" : "main",
          cat: cat.id, size: it.size || null, desc: it.desc, en: it.en || "",
          veg: !!it.veg, hot: !!it.hot,
        };
      })
    );
    return out;
  };

  return CHALET;
});
