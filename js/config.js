/* Public backend config. The publishable key is designed to be public (RLS limits it).
   Fill supabaseUrl + supabaseKey after creating the Supabase project (see README). */
(function (root, cfg) {
  if (typeof module === "object" && module.exports) module.exports = cfg;
  else root.CHALET_CONFIG = cfg;
})(typeof self !== "undefined" ? self : this, {
  supabaseUrl: "",          // e.g. https://xxxx.supabase.co
  supabaseKey: "",          // publishable (anon) key
  siteUrl: "https://chalet-la-suisse.vercel.app",
  trackPath: "/reserva/",
});
