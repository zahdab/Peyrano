# Peyrano Chocolate Factory — Production Storefront, Box Builder & Admin CMS

Full-stack, mobile-first, bilingual (**English LTR / Arabic RTL**) e-commerce platform for **Peyrano Chocolate Factory (Challouf Establishment — Beirut, Est. 1996)** powered by **React 19 + Vite + Cloudflare Workers + Cloudflare D1**.

All **354 product, gallery, collection, packaging, and showroom photos** are mirrored and WebP-optimized locally in `public/media/` (~18.5 MB) with **zero Shopify CDN dependency**.

## Production URLs

| Route | Purpose |
| --- | --- |
| `/` | Boutique Home, featured collections, Quick-Start Box bar & heritage showcase |
| `/build-box` | Dual-mode Custom Box Builder (`0.5 / 1 / 1.5 / 2 kg`, `+1 pc` & `+~100g` controls, multi-box flow) |
| `/catalog` | Complete 215-item searchable photo catalog (hides inactive items, supports `?collection=<id>`) |
| `/account` | Customer Account with Google SSO + Email Sign-In, live 5-step order status tracker & history |
| `/about` | Brand story, Beirut craftsmanship timeline & atelier standards |
| `/contact` | Showroom map, hours, WhatsApp concierge & D1-backed inquiry form |
| `/admin` | Protected bilingual Admin CMS (Orders, Sales Analytics, 3-State Catalog, Training Mode, Themes & Summaries) |

## Architecture & Database (Cloudflare D1)

- **Database:** Cloudflare D1 relational SQLite database (`peyrano-db`), declared in `wrangler.jsonc` with automatic resource provisioning. Schema lives in `migrations/0001_init.sql` and auto-initializes/seeds the 215 official Peyrano catalog items, 23 collections, packaging options, delivery zones, and store settings on first boot with **zero fake demo orders**.
- **Backend API (`worker/index.ts`):**
  - `GET /api/store` — public storefront catalog, packaging, delivery zones, and settings
  - `POST /api/orders` — server-side 100g mixed-tier math, delivery weight limit enforcement, D1 persistence, and optional transactional emails via Resend
  - `POST /api/contact` — saves customer inquiries directly into D1
  - `POST /api/uploads` & `GET /uploads/:id` — persists compressed Whish receipt screenshots and Admin media uploads in D1 `media_blobs`
  - `/api/admin/*` — PBKDF2-SHA256 + HMAC-SHA256 `HttpOnly` cookie-authenticated admin operations

## Local Full-Stack Development (with Local Miniflare D1)

```bash
npm install
npm run dev
```

`npm run dev` runs Vite with `@cloudflare/vite-plugin`, automatically starting the Cloudflare Worker API and a local Miniflare D1 SQLite database.

## Production Build & Type Generation

```bash
npm run cf-typegen
npm run build
```

## First-Time Production Admin Setup

1. After deploying, visit **`https://peyrano.zaher-dabboussi.workers.dev/admin`**.
2. Complete the **one-time Admin Setup** screen to set your admin email and strong password (PBKDF2-hashed and stored in D1).
3. *(Optional)* In the Cloudflare Dashboard → Worker **Settings → Variables & Secrets**, you may add:
   - `RESEND_API_KEY` (Secret) & `EMAIL_FROM` (Text) to enable live incoming order alerts and automated End-of-Day summaries to your configured notification email (`peyrano.orders@gmail.com` by default) and customers.
   - `GOOGLE_CLIENT_ID` (Secret) & `GOOGLE_CLIENT_SECRET` (Secret) to activate **Google SSO** login on `/account` (set Authorized Redirect URI to `https://peyrano.zaher-dabboussi.workers.dev/api/auth/google/callback`).
   - `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, and `WHATSAPP_WEBHOOK_VERIFY_TOKEN` (Secrets) to archive incoming customer WhatsApp chats (read-only) and send periodic staff order summaries within the hard-locked 1,000 free monthly API messages.
   - `SESSION_SECRET` (Secret) to pin a custom HMAC signing key.
   - `ADMIN_PASSWORD` (Secret) if you prefer managing the admin password via Cloudflare Secrets instead of the D1 setup flow.

## Deploying to Your Second Cloudflare Account (via Edge + GitHub)

1. Push changes to `zahdab/Peyrano` (`main`).
2. Cloudflare Workers Builds (connected in your second Cloudflare account in **Microsoft Edge**) runs:
   - **Build command:** `npm run build`
   - **Deploy command:** `npx wrangler deploy`
3. Wrangler automatically provisions and binds `peyrano-db` (D1) on your second Cloudflare account and deploys the full-stack Worker + static assets to `https://peyrano.zaher-dabboussi.workers.dev`.
