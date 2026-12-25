# Peyrano Chocolate Factory — E-Commerce Storefront & Admin CMS

Mobile-first, bilingual (**English LTR / Arabic RTL**) luxury storefront, 100g-precision Custom Box Builder, Whish Money + Pay on Delivery Lebanese checkout, and Arabic-first 6-tab Admin CMS for **Peyrano Chocolate Factory (Challouf Establishment — Beirut, Est. 1996)**.

All **354 product, gallery, collection, packaging, and showroom photos** are mirrored and WebP-optimized locally in `public/media/` (~18.5 MB total) with **zero Shopify CDN dependency**.

## Local Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
```

Outputs static assets to `dist/`, configured for **Cloudflare Workers Static Assets** via `wrangler.jsonc`.

## Deploying to a Second Cloudflare Account (via Edge + GitHub)

1. Push this repository to your GitHub account:
   ```bash
   git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPO.git
   git push -u origin main
   ```
2. Open **Microsoft Edge** (signed into your **second Cloudflare account** — your primary Chrome account stays untouched).
3. In the Cloudflare Dashboard, go to **Compute (Workers) → Workers & Pages → Create → Import a repository**.
4. Authorize/select your GitHub repository:
   - **Project name:** `peyrano-chocolate-factory`
   - **Build command:** `npm run build`
   - **Deploy command:** `npx wrangler deploy` (uses `wrangler.jsonc` automatically, serving `./dist` with SPA fallback and observability enabled)
5. Click **Save and Deploy**. Every future `git push` to `main` automatically rebuilds and deploys to your second Cloudflare account.
