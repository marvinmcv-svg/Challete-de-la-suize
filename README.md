# Chalet La Suisse · website, Suiz·IA reservation assistant and backoffice

The fine-dining site for **Chalet La Suisse**, the Swiss restaurant in Barrio Sirari, Santa Cruz de la Sierra (open there since 5 December 1998). Guests reserve a table, with an optional dish pre-selection, through a 4-step WhatsApp funnel or by talking to **Suiz·IA** ("Suiza" + IA). Staff run reservations from `/admin`, and guests follow theirs at `/reserva/?t=…`.

All content comes from the restaurant's own site (chaletlasuisse.com/santacruz), its Instagram and Tripadvisor. Every fact has a source comment in `js/data.js`, and all photos are the restaurant's own.

## Stack

| Part | Tech |
|---|---|
| Site | Static HTML/CSS/vanilla JS, no build step (`index.html`, `css/styles.css`, `js/*.js`) |
| Assistant | Vercel serverless function `api/suizia.js` (Claude via `@anthropic-ai/sdk`, or NVIDIA NIM via `openai`) |
| Backend | Supabase (Postgres + Auth + Realtime): `supabase/migrations/001–003` |
| Tracking | `reserva/index.html` (self-contained, `noindex`) |
| Backoffice | `admin/` (ES modules, Supabase JS v2 from CDN) |

**Single source of truth:** `js/data.js` (menu, prices, hours, location, story) and `js/core.js` (hours, slots, phone checks, WhatsApp text) are UMD modules. The site, the assistant tools and the DB seed all read them, so they can't disagree.

## Features

- **Hero carousel** (5 banners, autoplay, swipe, keyboard, reduced-motion aware). The first banner shows a live years-in-Santa-Cruz sticker.
- **"¿Cuándo le esperamos?" box**: lunch/dinner, date and party size. It jumps to step 2 of the funnel, pre-filled.
- **La Carta**: the 10 dishes with published prices, in Spanish and English, each addable to the selection.
- **Clásicos de la casa**: a gallery of 27 house dishes with a lightbox. These have no public price, so they are never priced or sold online.
- **Experience**: Tripadvisor 4.5/5 (640 reviews), plus amenities.
- **Story** with timeline and the Rüegg family's credentials.
- **4-step WhatsApp funnel** (reservation, celebration or question). The time chips only offer valid slots, and a live phone mockup previews the message.
- **Visítenos**: live open/closed status, today's hours highlighted, map link. Refreshes every 60 s.
- **Selection drawer, toast and mobile action bar**. The cart is shared with the assistant.
- **Mi Reserva**: the last 3 reservations on this device. "🇨🇭" or "lo de siempre" reloads the last one.

## Suiz·IA

`POST /api/suizia` `{ messages, state, channel: "text"|"voice" }` returns an NDJSON stream with these events:
`text`, `cart`, `options`, `readback`, `order`, `track`, `handoff`, `state`, `error`.

- The model only proposes tool calls. `api/_tools.js` validates and computes everything: search with synonyms and whole-word matching, item details with an allergen disclaimer, selection edits with undo, one upsell, reservation details (real slots, ≥30 min ahead, ≤90 days, Bolivian mobile), read-back, and a token-protected `place_order`.
- **Confirmation is enforced by the server.** On a clear "sí" to a pending read-back, the server places the reservation before the model runs. Any `place_order` the model attempts on its own is refused.
- Placed reservations are recorded through the `place_reservation` RPC. On a business error (slot full, paused…) the server rolls back and tells the guest. If the backend is unreachable, the WhatsApp message still goes out.
- **Voice mode** uses the Web Speech API: push-to-talk, hands-free, barge-in, es-BO voice, and "Bs 80" read as "80 bolivianos".
- **No key → "se está preparando 🛠️"**, with no console errors.

| Env variable (Vercel → Settings → Environment Variables) | Purpose |
|---|---|
| `ANTHROPIC_API_KEY` | Claude key |
| `SUIZIA_MODEL` / `SUIZIA_VOICE_MODEL` | Optional; defaults `claude-sonnet-5-5` / `claude-haiku-5-5` |
| `NVIDIA_API_KEY`, `SUIZIA_NVIDIA_MODEL` | Optional NVIDIA NIM alternative (the model must support tool calling) |
| `SUIZIA_PROVIDER` | Optional: force `anthropic` or `nvidia` |

Redeploy after adding a key.

**Teaching it new words:** search the function logs for `{"evt":"suizia_miss"…}`, add the word to `SYNONYMS` in `api/_tools.js` and add a test.

## Backend (Supabase)

1. Create a project (region `sa-east-1`, São Paulo, is closest to Santa Cruz).
2. Run `supabase/migrations/001_core_schema.sql`, `002_ops_security.sql`, `003_rpcs.sql`, then `npm run seed` and `supabase/seed.sql`.
3. Put the project URL and **publishable** key in `js/config.js`. Never use the service-role key here.
4. Create the first owner: Dashboard → Authentication → Add user, then run the `insert into public.staff … 'owner'` line at the end of `seed.sql`. Everyone else is created from `/admin` → Equipo.
5. Dashboard settings: Auth → **turn off "Allow new users to sign up"**, **turn on leaked-password protection**. Run the Security and Performance advisors.

**Model:** stores (hours as JSON, pause with auto-resume, online toggle, max party online, capacity per 30-min slot, lead time), menu_items, store_item_availability, staff (owner/admin/manager/host/kitchen), customers (CRM), reservations (code `CS-XXXXX`, idempotent `client_ref`, unguessable `tracking_token`), reservation_items (priced by the DB), reservation_events, cancel_reasons, audit_log.

**Security:** RLS is on every table. Anon can only read the menu, store and availability, and call `place_reservation` / `track_reservation`. Tracking never returns a phone number or notes. Staff see only their own store. Status, dates and prices change only through RPCs. Kitchen is read-only, host can't cancel a seated table, and only the owner can create or edit owners. Every change is audited.

**Price sync:** the site shows `js/data.js`, while the DB prices pre-selections from `menu_items`. After a price change, update both (edit in `/admin` → Carta *and* `js/data.js`, or edit `data.js` and re-run the seed).

**Checks:** `scripts/db-check.sh` runs the migrations against a local Postgres 16 with a Supabase shim and checks pricing, idempotency, closed/full slots, pause, sold-out, anon isolation and role limits.

## WhatsApp routing

All messages go to **+591 7044 1133**, the restaurant's mobile, which is also listed on its site and Instagram. The landline (+591-3) 343 6070 appears for calls.

## Run locally

```bash
npm install
```

```bash
npm test
```

```bash
node scripts/dev-server.js 3000
```

(or `npx vercel dev`)

## Updating content

Edit `js/data.js` (keep the source comments), then run `npm test` and `npm run seed`. The hero banners in `index.html` mirror `CHALET.hero`.

## Needs owner input

- **Prices**: the 10 prices come from the restaurant's current website menu section. Please confirm they are current.
- **House classics** (fondues, langosta, llama, magret, cordero…): no public price or current-menu confirmation. They are shown as a gallery only. Send the full current carta (Meridiano / Nocturno) to list and price them.
- **Hours**: the restaurant's site says reservations run 12:00–14:30 and 18:30–24:00 (Sunday until 23:00), while Tripadvisor shows 12:00–15:00 / 19:00–24:00. The site uses the restaurant's own hours.
- **La Paz branch**: chaletlasuisse.com/lapaz only has placeholder text, so it is not on the site.
- Allergen information, the corkage policy, dress code, private-room capacity, event menus and prices, payment methods beyond Tripadvisor's list, and parking details.
- Slot capacity (covers per 30 min) to enable `slot_capacity` in `/admin` → Local.
- The chef photo is from the restaurant's site and is captioned generically. Tell us who it is to name them.
- A high-resolution logo file: the emblem is an SVG redrawn from the 200 px logo on the website.

## Roadmap

Deposits or card guarantee for large tables, table-map seating, a WhatsApp Business API bot, automatic reminders (24 h before) and post-visit review requests, a gift-card / voucher ledger, event-menu builder, and a POS integration.
