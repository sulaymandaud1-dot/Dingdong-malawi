# DingDong Malawi

Mobile-first real estate, student accommodation, and relocation movers web app covering Lilongwe, Blantyre, Zomba, and Mzuzu (plus 34 Malawi universities/colleges).

- **GitHub Pages:** `https://sulaymandaud1-dot.github.io/Dingdong-malawi/`
- **Custom Domain:** `dingdongmw.online`
- **Master Admin:** Managed via `public.profiles.is_admin = true` in Supabase.

## Repository Files

| File | Purpose |
| :--- | :--- |
| `index.html` | Complete single-file React + Tailwind frontend (zero build step) |
| `sw.js` | Service Worker (offline shell + `DD_NET_PROGRESS` loader messaging) |
| `manifest.json` | PWA web app manifest (Android Chrome / installable app metadata) |
| `icon-192.png`, `icon-512.png`, `badge-96.png`, `icon-monochrome-512.png` | App & notification icons |
| `supabase_security_hardening.sql` | Core RLS & security hardening policies |
| `supabase_reports_table.sql` | Dedicated `public.reports` table + RLS for listing reports |

## Important Release Rule

**Always upload `index.html` and `sw.js` together**, and bump `CACHE_NAME` in `sw.js` (currently `dingdong-mw-v24`) on every release. Installed Android PWAs pick up a new Service Worker across **two opens** (open once to download, swipe closed, reopen).

## Supabase Backend

- **Project URL:** `https://cmfzukaezfnnxwaxwfyj.supabase.co`
- **Tables (`public` schema):**
  - `profiles` — user accounts, roles (`tenant`, `landlord`, `mover`), `landlord_status`, `is_admin`, `is_banned`
  - `properties` — housing & student dorm listings
  - `movers` — relocation truck partners & approval status
  - `bookings` — viewing & move requests (`ref_code` powers the rotating 30-second pass PIN)
  - `notifications` — persistent in-app notification bell items
  - `favorites` — saved homes per user
  - `reviews` — ratings & comments
  - `payment_config` — global app config & broadcast message
  - `reports` — listing issue reports (run `supabase_reports_table.sql` to enable)
- **Storage Bucket:** `property-photos` (client-side resized & EXIF/GPS-stripped before upload)

## Public vs. Secret Keys

- **Safe in `index.html`:** Supabase URL, Supabase **publishable/anon** key, and Cloudflare Turnstile **site key**.
- **NEVER place in `index.html`:** `SUPABASE_SERVICE_ROLE_KEY`, `PAYCHANGU_SECRET_KEY`, `PAYCHANGU_WEBHOOK_SECRET`, or Turnstile **secret key**. Those belong strictly in Supabase Edge Functions or a dedicated backend server (v2).

## Temporary Metadata Conventions (Inside `properties.amenities`)

To avoid schema migrations before launch, three optional per-listing attributes are encoded inside `amenities` and hidden from visible UI chips by `stripBookingFeeTags()`:

- `No Booking Fee` or `Booking Fee: <MWK>` — read by `getViewingFee(prop)` (defaults to Free / `0`)
- `MapPin:<https-url>` — exact GPS or pasted Google Maps share link, read by `getMapUrl(prop)`
- Student Dorm tags — room type, campus proximity, and nearest college

## Recommended Post-Launch v2 Roadmap

1. Move from single-file `index.html` (in-browser Babel + runtime Tailwind CDN) to **Vite + React + TypeScript**.
2. Promote `viewing_fee_mwk` and `map_pin_url` to dedicated columns on `public.properties`.
3. Move live PayChangu / Airtel Money / TNM Mpamba verification into **Supabase Edge Functions**.
4. Sync `localStorage` Saved Searches & alert states to Supabase for signed-in users.
