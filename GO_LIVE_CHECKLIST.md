# Peyrano Chocolate Factory — Production Go-Live Configuration Checklist

Keep this checklist as your master launch guide before pointing live customers to the site.
All secrets are configured in your **second Cloudflare account (Microsoft Edge)** under:
**Workers & Pages → `peyrano` → Settings → Variables and Secrets**.

> **Important Domain Note:** Whenever you attach a custom production domain (e.g. `https://peyranochocolatefactory.com`), update the callback/webhook URLs in **Google Cloud Console** and **Meta Developers** from `https://peyrano.zaher-dabboussi.workers.dev` to your custom domain.

---

## 1. Cloudflare Account, Domain & Database (`peyrano` Worker)

- [ ] **Verify Auto-Deployments (`zahdab/Peyrano` → `main`):**
  - Build command: `npm run build`
  - Deploy command: `npx wrangler deploy`
- [ ] **Verify D1 Database Binding:**
  - Binding name `DB` → `peyrano-db` (auto-provisions & runs schema migrations automatically on first boot).
- [ ] **Verify Cron Trigger (Automated Staff Summaries & EOD Emails):**
  - In **Settings → Triggers → Cron Triggers**, confirm `0 * * * *` (hourly) is active.
- [ ] **Custom Domain & SSL (When Ready to Switch from `.workers.dev`):**
  - Go to **Settings → Domains & Routes → Add Custom Domain** (e.g. `peyranochocolatefactory.com` and `www.peyranochocolatefactory.com`).
  - Once live on the custom domain, optionally set `"workers_dev": false` and `"preview_urls": false` in `wrangler.jsonc`.
- [ ] **Admin Security & Session Secret:**
  - Visit `/admin` once on production to complete the **one-time Admin Setup** (or set `ADMIN_EMAIL` and `ADMIN_PASSWORD` as Cloudflare Secrets).
  - Add `SESSION_SECRET` *(Secret — random 32+ character string)* so admin & customer login cookies remain valid across resets.

### Master Cloudflare Environment Variables & Secrets Table

| Variable Name | Type | Required? | Purpose |
| --- | --- | --- | --- |
| `SESSION_SECRET` | Secret | Recommended | Signs `HttpOnly` admin & customer session cookies (HMAC-SHA256) |
| `ADMIN_EMAIL` | Text | Optional | Overrides D1 admin email if managing login via Cloudflare |
| `ADMIN_PASSWORD` | Secret | Optional | Overrides D1 admin password if managing login via Cloudflare |
| `RESEND_API_KEY` | Secret | **Required for emails** | Sends incoming order alerts, customer receipts & End-of-Day summaries |
| `EMAIL_FROM` | Text | **Required for emails** | Verified sender address, e.g. `Peyrano Chocolate Factory <orders@peyranochocolatefactory.com>` |
| `GOOGLE_CLIENT_ID` | Secret | **Required for Google SSO** | OAuth 2.0 Client ID for customer "Continue with Google" on `/account` |
| `GOOGLE_CLIENT_SECRET` | Secret | **Required for Google SSO** | OAuth 2.0 Client Secret for `/api/auth/google/callback` |
| `WHATSAPP_ACCESS_TOKEN` | Secret | **Required for WA API** | Permanent System User token from Meta Business Suite |
| `WHATSAPP_PHONE_NUMBER_ID` | Secret | **Required for WA API** | Meta WhatsApp Business Phone Number ID |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | Secret | **Required for WA Webhook** | Any random secret phrase you create to verify Meta's webhook handshake |
| `WHISH_CHANNEL` | Secret | **Required for Auto Whish** | Merchant Channel ID issued by Whish Money Lebanon (`Pay with Whish` API) |
| `WHISH_SECRET` | Secret | **Required for Auto Whish** | Merchant Secret Key issued by Whish Money Lebanon |
| `WHISH_WEBSITE_URL` | Text | Optional (Recommended) | Your registered store domain sent in Whish `websiteurl` header (defaults to request origin) |
| `WHISH_ENV` | Text | Optional | Set to `sandbox` during testing (`lb.sandbox.whish.money`), or `production` / omit for live (`whish.money`) |

---

## 2. Email Notifications, Domain Forwarding & Gmail "Send Mail As"

Uses **Cloudflare Email Routing** ($0 unlimited forwarding to Gmail) + **Resend** (free tier: 3,000 emails/month, 100/day for website order alerts + Gmail SMTP).

- [x] **Gmail Inbox Created:** `peyrano.orders@gmail.com`
- [x] **Resend Account Created:** https://resend.com
- [ ] **Finalize Production Domain:** Confirm with owner whether the live domain will be `peyranochocolate.com` (planned: `info@peyranochocolate.com` / `orders@peyranochocolate.com`) or `peyranochocolatefactory.com` (and verify no existing mailbox hosting like cPanel/Workspace needs migration before changing root `MX` records).

### 2A. Optional Pre-Launch Test (Before Domain Is Finalized)
> Works immediately if your Resend account was created with `peyrano.orders@gmail.com` (Resend's `onboarding@resend.dev` can only deliver to your own Resend account email — customer receipts require a verified domain in 2C).
- [ ] In Resend → **API Keys**, create a Sending API Key (`re_...`) and save it in Cloudflare Secrets as `RESEND_API_KEY`.
- [ ] Temporarily set `EMAIL_FROM` *(Text)* in Cloudflare to: `Peyrano Chocolate Factory <onboarding@resend.dev>`.
- [ ] In `/admin` → **Settings → Alerts**, set **Notification Email** to `peyrano.orders@gmail.com` and click **Send EOD Email** in **Sales & Analytics** to test delivery.

### 2B. Incoming Forwarding to Gmail (Cloudflare Email Routing — Do First Once Domain Is Live)
- [ ] In Cloudflare (second account), open the final domain → **Email → Email Routing → Get Started**.
- [ ] Add destination address **`peyrano.orders@gmail.com`** and click the verification link in Gmail.
- [ ] Create custom routes (`info@peyranochocolate.com`, `orders@peyranochocolate.com`, or **Catch-all** `*@peyranochocolate.com`) → **Send to an email → `peyrano.orders@gmail.com`**.
- [ ] Click **Add records and enable** (Cloudflare adds root `MX` and `SPF` automatically).
- [ ] Test by emailing `info@peyranochocolate.com` from another account and confirming it arrives in `peyrano.orders@gmail.com`.

### 2C. Verify Domain in Resend & Switch Website to Live Sender
- [ ] In Resend → **Domains → Add Domain** → enter `peyranochocolate.com`.
- [ ] Add Resend's DNS records in **Cloudflare DNS**:
  - `TXT` DKIM (`resend._domainkey`)
  - `MX` + `TXT` SPF on the **`send`** subdomain *(does not conflict with Cloudflare Email Routing's root `MX`)*
  - `TXT` DMARC (`_dmarc` → `v=DMARC1; p=none;`)
- [ ] Wait for Resend status **Verified**, then update Cloudflare `EMAIL_FROM` *(Text)* to:
  `Peyrano Chocolate Factory <orders@peyranochocolate.com>`
- [ ] Create a dedicated **Sending access** Resend API key (`re_...`) for Gmail SMTP.

### 2D. Allow `peyrano.orders@gmail.com` to "Send Mail As" `info@peyranochocolate.com`
- [ ] Open `peyrano.orders@gmail.com` on desktop → **Settings → See all settings → Accounts and Import → Send mail as → Add another email address**.
  - **Name:** `Peyrano Chocolate Factory`
  - **Email address:** `info@peyranochocolate.com` *(uncheck "Treat as an alias")*
- [ ] Enter Resend SMTP settings:
  - **SMTP Server:** `smtp.resend.com`
  - **Port:** `465` (**SSL**) *(or `587` TLS)*
  - **Username:** `resend` *(literal word `resend`)*
  - **Password:** your Resend API Key (`re_...`)
- [ ] Click **Add Account** → open the verification email that lands in `peyrano.orders@gmail.com` via Step 2B and confirm it.
- [ ] Back in **Accounts and Import → Send mail as**, enable **"Reply from the same address the message was sent to"** (and optionally set `info@peyranochocolate.com` as default).
- [ ] In `/admin` → **Settings → Alerts**, keep **Notification Email** as `peyrano.orders@gmail.com` or switch to `info@peyranochocolate.com` and test **Send EOD Email** in **Sales & Analytics**.

---

## 3. Google SSO (Customer Login on `/account`) — *Do After Linking Custom Domain*

> **Recommended Order:** Wait until the official production domain (e.g. `https://peyranochocolatefactory.com`) is linked to Cloudflare in Step 1 before publishing Google OAuth, so your Branding URLs, Privacy Policy URL, and Authorized Domain are configured once on the real domain.
> *(Email & Password accounts and Guest Order Tracking already work live without Google SSO.)*

- [ ] **Prerequisite:** Confirm your custom domain is live on Cloudflare and both `https://<your-custom-domain>/privacy` and `https://<your-custom-domain>/terms` load properly.
- [ ] Open https://console.cloud.google.com → create or select a project (e.g. `Peyrano Chocolate Factory`).
- [ ] Go to **Google Auth Platform → Branding / OAuth consent screen**:
  - User Type / Audience: **External**
  - App name: `Peyrano Chocolate Factory`
  - **Application home page:** `https://<your-custom-domain>`
  - **Privacy Policy link:** `https://<your-custom-domain>/privacy`
  - **Terms of Service link:** `https://<your-custom-domain>/terms`
  - **Authorized domain:** `<your-custom-domain>` (e.g. `peyranochocolatefactory.com`)
  - Scopes: `openid`, `email`, `profile` (100% free, no paid verification required)
  - Go to **Audience → Publish App** (otherwise only manually added test users can sign in).
- [ ] Go to **Clients** (or **APIs & Services → Credentials → Create Credentials → OAuth Client ID → Web application**):
  - **Authorized JavaScript origins:**
    - `https://<your-custom-domain>`
  - **Authorized redirect URIs:**
    - `https://<your-custom-domain>/api/auth/google/callback`
- [ ] Copy the **Client ID** and **Client Secret** into Cloudflare Secrets (`Workers & Pages → peyrano → Settings → Variables and Secrets`):
  - `GOOGLE_CLIENT_ID` *(Secret)*
  - `GOOGLE_CLIENT_SECRET` *(Secret)*
- [ ] **Test Live Login:** Visit `https://<your-custom-domain>/account` → click **Continue with Google (SSO)** and confirm sign-in succeeds and shows your Google profile + order history.

---

## 4. Meta WhatsApp Business Cloud API (Read-Only Chat Archive + Periodic Staff Summaries)

> **How Quota Protection Works:** Direct 1-to-1 chat sending from Admin is disabled so your **1,000 free monthly Cloud API messages** are strictly reserved for **automated periodic staff summaries** (hard-locked at 1,000/month with automatic reset on the 1st of each month at 00:00 UTC). Incoming customer replies via webhook are **free**, and replying to customers via the **WhatsApp Phone/Web App** button is **100% free**.

- [ ] Open https://developers.facebook.com → create a **Business** app → add the **WhatsApp** product.
- [ ] Connect your official WhatsApp Business phone number in **WhatsApp → API Setup** (note: a number connected to Cloud API cannot simultaneously be logged into the standard phone app unless using Meta Coexistence; otherwise use a dedicated automation/summary number for Cloud API and keep your main `+961 71 455 565` phone number for direct customer `wa.me` chats).
- [ ] In **Meta Business Settings → System Users**:
  - Create a System User with **Admin** access to your WhatsApp Business Account.
  - Generate a **Permanent Access Token** with `whatsapp_business_messaging` and `whatsapp_business_management` permissions (do **not** use the 24-hour temporary test token in production).
- [ ] Add these 3 secrets in Cloudflare:
  - `WHATSAPP_ACCESS_TOKEN` *(Permanent System User Token)*
  - `WHATSAPP_PHONE_NUMBER_ID` *(Numeric Phone Number ID from API Setup)*
  - `WHATSAPP_WEBHOOK_VERIFY_TOKEN` *(Any secret string you choose, e.g. `peyrano_wa_verify_2026`)*
- [ ] Configure the **Webhook** in Meta Developers → **WhatsApp → Configuration**:
  - **Callback URL:** `https://peyrano.zaher-dabboussi.workers.dev/api/webhooks/whatsapp` *(update when moving to custom domain)*
  - **Verify Token:** exact value you saved in `WHATSAPP_WEBHOOK_VERIFY_TOKEN`
  - Click **Verify and Save**, then **Subscribe** to the **`messages`** webhook field.
- [ ] In `/admin` → **Settings**:
  - Enter **Staff WhatsApp Numbers** (comma-separated, international format e.g. `+961 71 455 565, +961 70 ...`).
  - Set **WA Interval (hrs)** (default `4` hours) and ensure **Enable Periodic Staff WhatsApp Summaries** is checked.
- [ ] **Test Live Summary:** Go to `/admin` → **Sales & Analytics** → click **Send Staff WhatsApp Summary Now** and confirm staff receive the message and the quota counter increments cleanly.

---

## 5. Whish Money Automatic Verification API (`Pay with Whish`)

> **Zero-Downtime Fallback:** Until you add `WHISH_CHANNEL` and `WHISH_SECRET` in Cloudflare, checkout automatically uses the **Manual Whish Transfer + Receipt Upload** flow. The moment you save both secrets in Cloudflare, checkout switches seamlessly to **Instant Auto-Verified Whish Pay** — redirecting customers to Whish Money's official payment screen and verifying `POST /payment/collect/status` server-to-server before automatically marking the order **Whish Paid ✓** in D1!

- [ ] **Request Merchant API Access from Whish Money Lebanon:**
  - Contact Whish Money merchant onboarding to activate **Pay with Whish (Collect API)** for Challouf Establishment / Peyrano Chocolate Factory.
  - Whish will provide your **Sandbox** and **Production** `channel` and `secret` credentials and whitelist your store domain (`websiteurl`).
- [ ] **Add Secrets in Cloudflare (`Workers & Pages → peyrano → Settings → Variables and Secrets`):**
  - `WHISH_CHANNEL` *(Secret)*
  - `WHISH_SECRET` *(Secret)*
  - `WHISH_WEBSITE_URL` *(Text — e.g. `https://peyranochocolatefactory.com`)*
  - `WHISH_ENV` *(Text — `sandbox` while testing, then change to `production` for launch)*
- [ ] **Callback / Webhook URL (Sent Automatically Per Order):**
  - `https://<your-domain>/api/webhooks/whish` — verifies every callback server-to-server against `POST /payment/collect/status` (spoofed browser redirects are ignored).
- [ ] **Test in Sandbox Before Switching to Production:**
  - Set `WHISH_ENV=sandbox`, place a test order selecting **Whish Money**, and approve on the Whish Sandbox page using Whish's official test credentials:
    - **Test Phone:** `96170902894`
    - **Test OTP:** `111111` *(any other phone/OTP tests failure)*
  - Confirm you return to Peyrano with the green **Whish Money Payment Verified Automatically ✓** banner and the order automatically appears as **Whish Paid ✓** (`WHISH-AUTO-...`) in `/admin`.
  - Switch `WHISH_ENV` to `production` and update `WHISH_CHANNEL` & `WHISH_SECRET` to your live production keys.

---

## 6. Showroom, Pricing, Weights & Printer Settings (Inside `/admin`)

Before opening to customers, do a quick 5-minute pass inside `/admin`:

- [ ] **Whish Money (`Settings & Whish` tab):**
  - Confirm **Whish Money: ENABLED**
  - Verify official **Whish Money Number** (`+961 71 455 565` or your actual Whish wallet number)
  - Verify **Account Name** in both Arabic & English
- [ ] **Delivery Zones & Thresholds (`Settings & Whish` tab):**
  - Verify Lebanese delivery zone names, covered areas, and USD fees (`Zone 1`–`Zone 4`).
  - Verify **Delivery Weight Limit (kg)** (default `15 kg`) and **Bulk Deposit Threshold (kg)** (default `10 kg`).
- [ ] **Storefront Mode & Prices Visibility (Top Admin Bar / Settings):**
  - Confirm **E-Commerce: ON** (or toggle **Catalogue Mode ONLY** whenever you want to pause online ordering and display products as a pure browsing catalogue).
  - Decide whether to launch with **Prices: ON** (full checkout with Whish/COD totals) or **Prices: HIDDEN** (WhatsApp Quote Mode).
- [ ] **Real Per-Piece Chocolate Weights & Product Status (`Catalog & Items` tab):**
  - Spot-check per-piece weights (`pieceWeightGrams`, default `18g`) and per-kg prices on your top-selling flavors so box-filler piece counts on the Printable Packing Slip are exact.
  - Mark any seasonal/discontinued items as **Inactive** (hidden completely from the website) or temporarily unavailable items as **Out of Stock**.
- [ ] **Festive Theme & Brand Photos (`Themes & Media` tab):**
  - Pick the active seasonal theme (`Classic Atelier`, `Christmas`, `Ramadan`, `Eid`, `Valentine's`, `Easter`, `Mother's Day`, `Back to School`).
- [ ] **Printer Test (`Orders & Payments` tab):**
  - Turn on **Staff Training Mode**, open any practice order, click the **Printer icon**, and print one test **A4 / A5 Sheet** or **80mm Thermal Ticket** on the actual counter/packing-station printer to verify margins and legibility.

---

## 7. Final Pre-Launch Smoke Test (5 Minutes)

1. Place **1 real test order** (`0.5 kg` box mixing `+1 pc` and `+~100g`) from a mobile phone while signed into `/account`.
2. Confirm the order appears in `/account` with live status tracking AND triggers the notification email to `peyrano.orders@gmail.com` (or your final domain email once verified).
3. In `/admin`, open the test order, print its **Packing Slip**, advance its status (confirming the confirmation dialog works), and mark it **Cancelled** afterward so sales analytics stay clean.
4. Confirm `/admin` **Staff Training Mode** is **OFF** before handing the tablet/PC to staff.
