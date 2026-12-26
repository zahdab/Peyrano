import {
  clearSessionCookie,
  createSessionCookie,
  hashPassword,
  randomHex,
  timingSafeEqualHex,
  timingSafeEqualStrings,
  verifySessionFromRequest,
} from './auth';
import {
  ensureDatabaseReady,
  getAdminAuthRecord,
  getMonthlyWhatsappQuota,
  loadAllInquiries,
  loadAllOrders,
  loadPublicStoreData,
  loadWhatsappHistoryByPhone,
  normalizePhoneDigits,
  saveWhatsappMessage,
  seedCatalogToDatabase,
} from './db';
import type {
  CartItem,
  Category,
  CustomBoxOrderItem,
  DeliveryZone,
  Order,
  OrderStatus,
  PackagingOption,
  PaymentMethod,
  PaymentStatus,
  Product,
  StoreSettings,
  Subcategory,
  UnitBarOrderItem,
} from '../src/types';

export interface WorkerEnv {
  DB: D1Database;
  ASSETS?: Fetcher;
  ADMIN_PASSWORD?: string;
  ADMIN_EMAIL?: string;
  SESSION_SECRET?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  WHATSAPP_ACCESS_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  WHATSAPP_WEBHOOK_VERIFY_TOKEN?: string;
}

function json(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...(extraHeaders || {}),
    },
  });
}

async function getActiveSessionSecret(env: WorkerEnv): Promise<string> {
  if (env.SESSION_SECRET && env.SESSION_SECRET.length >= 16) {
    return env.SESSION_SECRET;
  }
  const authRec = await getAdminAuthRecord(env.DB);
  if (authRec?.sessionSecret) return authRec.sessionSecret;
  // Deterministic fallback only before first setup completes
  return 'peyrano-setup-session-key';
}

async function requireAdmin(request: Request, env: WorkerEnv): Promise<{ email: string } | Response> {
  const secret = await getActiveSessionSecret(env);
  const session = await verifySessionFromRequest(request, secret);
  if (!session) {
    return json({ error: 'Unauthorized' }, 401);
  }
  return session;
}

async function dispatchOrderEmails(
  env: WorkerEnv,
  order: Order,
  settings: StoreSettings,
): Promise<void> {
  if (!env.RESEND_API_KEY) return;
  const from = env.EMAIL_FROM || 'Peyrano Chocolate Factory <orders@challouf.com>';
  const itemsHtml = order.items
    .map((item) => {
      if (item.type === 'custom_box') {
        const flv = item.flavors
          .map((f) => `<li>${f.grams}g &times; ${f.nameSnapshot.en}</li>`)
          .join('');
        return `<div style="margin-bottom:10px"><strong>Custom Box (${item.targetWeightGrams}g)</strong><ul>${flv}</ul>${
          item.isGift ? `<em>Gift Note: ${item.giftMessage || 'Omit prices'}</em>` : ''
        }</div>`;
      }
      return `<p><strong>${item.quantity} &times; ${item.nameSnapshot.en}</strong>${item.variant ? ` (${item.variant})` : ''}</p>`;
    })
    .join('');

  const sendOne = async (to: string, subject: string, html: string) => {
    try {
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from, to: [to], subject, html }),
      });
    } catch (err) {
      console.error(JSON.stringify({ event: 'email_dispatch_failed', to, error: String(err) }));
    }
  };

  const customerPricing = order.placedWithPricesHidden
    ? '<p><strong>Total:</strong> Custom Quote — our team will confirm your final total via WhatsApp.</p>'
    : `<p><strong>Total:</strong> $${order.internalEstimateTotalUsd.toFixed(2)} (${order.paymentMethod === 'whish' ? 'Whish Money' : 'Cash / Pay on Delivery'})</p>`;

  const adminPricing = `<p><strong>Internal Estimate Total:</strong> $${order.internalEstimateTotalUsd.toFixed(2)}${
    order.placedWithPricesHidden ? ' <em>(Placed with Prices Hidden)</em>' : ''
  }</p><p><strong>Payment:</strong> ${order.paymentMethod.toUpperCase()}${
    order.whishReference ? ` · Ref: ${order.whishReference}` : ''
  }</p>`;

  await Promise.all([
    sendOne(
      order.customer.email,
      `Peyrano Order Confirmation — ${order.id}`,
      `<h2>Thank you for your Peyrano order (${order.id})</h2>${itemsHtml}${customerPricing}<p>WhatsApp: ${settings.whatsappNumber}</p>`,
    ),
    sendOne(
      settings.adminEmail || 'info@challouf.com',
      `[New Order] ${order.id} — ${order.customer.name} (${(order.totalWeightGrams / 1000).toFixed(2)} kg)`,
      `<h2>New Peyrano Order: ${order.id}</h2><p>Customer: ${order.customer.name} (${order.customer.phone})</p>${itemsHtml}${adminPricing}`,
    ),
  ]);
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method.toUpperCase();
    const isHttps = url.protocol === 'https:';

    // Serve static SPA assets for non-API/non-upload paths
    if (!pathname.startsWith('/api/') && !pathname.startsWith('/uploads/')) {
      if (env.ASSETS) {
        return env.ASSETS.fetch(request);
      }
      return new Response('Not found', { status: 404 });
    }

    try {
      await ensureDatabaseReady(env.DB);

      // ------------------------------------------------------------------
      // PUBLIC MEDIA SERVING: GET /uploads/:id
      // ------------------------------------------------------------------
      if (pathname.startsWith('/uploads/') && method === 'GET') {
        const id = decodeURIComponent(pathname.slice('/uploads/'.length));
        const row = await env.DB.prepare(
          'SELECT content_type, data_base64 FROM media_blobs WHERE id = ?',
        )
          .bind(id)
          .first<{ content_type: string; data_base64: string }>();

        if (!row) {
          return new Response('Not found', { status: 404 });
        }
        const binary = atob(row.data_base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        return new Response(bytes, {
          status: 200,
          headers: {
            'Content-Type': row.content_type,
            'Cache-Control': 'public, max-age=31536000, immutable',
          },
        });
      }

      // ------------------------------------------------------------------
      // META WHATSAPP CLOUD API WEBHOOK: GET & POST /api/webhooks/whatsapp
      // ------------------------------------------------------------------
      if (pathname === '/api/webhooks/whatsapp' && method === 'GET') {
        const mode = url.searchParams.get('hub.mode');
        const token = url.searchParams.get('hub.verify_token');
        const challenge = url.searchParams.get('hub.challenge');
        const expected = env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;
        if (mode === 'subscribe' && expected && token && (await timingSafeEqualStrings(token, expected))) {
          return new Response(challenge || '', { status: 200 });
        }
        return new Response('Forbidden', { status: 403 });
      }

      if (pathname === '/api/webhooks/whatsapp' && method === 'POST') {
        const payload = (await request.json().catch(() => null)) as {
          entry?: Array<{
            changes?: Array<{
              value?: {
                messages?: Array<{
                  id?: string;
                  from?: string;
                  timestamp?: string;
                  type?: string;
                  text?: { body?: string };
                  image?: { caption?: string };
                  button?: { text?: string };
                }>;
              };
            }>;
          }>;
        } | null;

        if (payload?.entry) {
          for (const entry of payload.entry) {
            for (const change of entry.changes || []) {
              const messages = change.value?.messages || [];
              for (const m of messages) {
                if (!m.from) continue;
                const body =
                  m.text?.body ||
                  m.image?.caption ||
                  m.button?.text ||
                  `[${m.type || 'media'} message]`;
                const ts = m.timestamp
                  ? new Date(Number(m.timestamp) * 1000).toISOString()
                  : new Date().toISOString();
                await saveWhatsappMessage(env.DB, {
                  phoneNormalized: m.from,
                  direction: 'inbound',
                  body,
                  waMessageId: m.id,
                  deliveryMode: 'cloud_api',
                  createdAt: ts,
                });
              }
            }
          }
        }
        return json({ ok: true });
      }

      // ------------------------------------------------------------------
      // PUBLIC HEALTH: GET /api/health
      // ------------------------------------------------------------------
      if (pathname === '/api/health' && method === 'GET') {
        const prodCount = await env.DB.prepare('SELECT COUNT(*) as c FROM products').first<{ c: number }>();
        const orderCount = await env.DB.prepare('SELECT COUNT(*) as c FROM orders').first<{ c: number }>();
        return json({
          ok: true,
          database: 'cloudflare-d1',
          products: prodCount?.c ?? 0,
          orders: orderCount?.c ?? 0,
          emailConfigured: Boolean(env.RESEND_API_KEY),
        });
      }

      // ------------------------------------------------------------------
      // PUBLIC STOREFRONT BOOTSTRAP: GET /api/store
      // ------------------------------------------------------------------
      if (pathname === '/api/store' && method === 'GET') {
        const store = await loadPublicStoreData(env.DB);
        return json(store);
      }

      // ------------------------------------------------------------------
      // PUBLIC IMAGE UPLOAD (Whish receipts & Admin uploads): POST /api/uploads
      // ------------------------------------------------------------------
      if (pathname === '/api/uploads' && method === 'POST') {
        const body = (await request.json()) as { dataUrl?: string };
        if (!body.dataUrl || !body.dataUrl.startsWith('data:image/')) {
          return json({ error: 'Invalid image payload' }, 400);
        }
        const match = body.dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i);
        if (!match) {
          return json({ error: 'Unsupported image format (use JPEG, PNG, or WebP)' }, 400);
        }
        const contentType = match[1].toLowerCase();
        const base64Data = match[2];
        // Limit to ~1.2 MB encoded (~900 KB binary)
        if (base64Data.length > 1_600_000) {
          return json({ error: 'Image too large after compression (max 900 KB)' }, 413);
        }
        const ext = contentType.includes('webp')
          ? 'webp'
          : contentType.includes('png')
            ? 'png'
            : 'jpg';
        const id = `${crypto.randomUUID()}.${ext}`;
        await env.DB.prepare(
          'INSERT INTO media_blobs (id, content_type, data_base64, created_at) VALUES (?, ?, ?, ?)',
        )
          .bind(id, contentType, base64Data, new Date().toISOString())
          .run();

        return json({ url: `/uploads/${id}` }, 201);
      }

      // ------------------------------------------------------------------
      // PUBLIC ORDER CREATION WITH SERVER-SIDE PRICING & RULES: POST /api/orders
      // ------------------------------------------------------------------
      if (pathname === '/api/orders' && method === 'POST') {
        const payload = (await request.json()) as {
          fulfillmentMethod?: 'delivery' | 'pickup';
          paymentMethod?: PaymentMethod;
          whishAlreadySent?: boolean;
          whishReference?: string;
          whishReceiptUrl?: string;
          deliveryZoneId?: string;
          items?: CartItem[];
          customer?: Order['customer'];
        };

        if (!Array.isArray(payload.items) || payload.items.length === 0) {
          return json({ error: 'Cart is empty' }, 400);
        }
        if (!payload.customer?.name?.trim() || !payload.customer?.phone?.trim() || !payload.customer?.email?.trim()) {
          return json({ error: 'Name, phone, and email are required' }, 400);
        }

        const store = await loadPublicStoreData(env.DB);
        const prodMap = new Map(store.products.map((p) => [p.id, p]));
        const pkgMap = new Map(store.packagingOptions.map((p) => [p.id, p]));
        const zoneMap = new Map(store.deliveryZones.map((z) => [z.id, z]));

        const verifiedItems: CartItem[] = [];
        let totalWeightGrams = 0;
        let itemsSubtotalUsd = 0;

        for (const raw of payload.items) {
          if (raw.type === 'custom_box') {
            const targetGrams = Math.round(Number(raw.targetWeightGrams || 0));
            if (targetGrams < 500 || targetGrams > 10_000_000) {
              return json({ error: 'Invalid box weight' }, 400);
            }
            const verifiedFlavors: CustomBoxOrderItem['flavors'] = [];
            let filled = 0;
            let boxContentsCost = 0;
            let maxPieceWeight = 20;
            for (const f of raw.flavors || []) {
              const dbProd = prodMap.get(f.productId);
              if (!dbProd || dbProd.sellingMode !== 'box_filling') {
                return json({ error: `Invalid flavor: ${f.productId}` }, 400);
              }
              const pieceWeight = Math.max(1, Number(dbProd.pieceWeightGrams || 18));
              maxPieceWeight = Math.max(maxPieceWeight, pieceWeight);
              const pieces =
                f.pieces != null && Number(f.pieces) > 0
                  ? Math.round(Number(f.pieces))
                  : Math.max(1, Math.round(Number(f.grams || 0) / pieceWeight));
              if (pieces <= 0 || pieces > 500_000) {
                return json({ error: 'Invalid flavor piece count' }, 400);
              }
              const actualGrams = Math.round(pieces * pieceWeight);
              const unitPricePer100g = (dbProd.pricePerKg ?? 0) / 10;
              filled += actualGrams;
              boxContentsCost += unitPricePer100g * (actualGrams / 100);
              verifiedFlavors.push({
                productId: dbProd.id,
                nameSnapshot: dbProd.name,
                pieces,
                pieceWeightGrams: pieceWeight,
                grams: actualGrams,
                unitPricePer100g,
                imageUrl: dbProd.imageUrl,
              });
            }
            const maxAllowedOverfill = Math.max(150, Math.ceil(maxPieceWeight * 2));
            if (filled < targetGrams) {
              return json({ error: 'Custom box flavors must reach the selected target weight' }, 400);
            }
            if (filled > targetGrams + maxAllowedOverfill) {
              return json({ error: 'Custom box exceeds allowed weight tolerance' }, 400);
            }
            const pkg = pkgMap.get(raw.packagingId) || store.packagingOptions[0];
            const pkgSurcharge = pkg?.surchargeUsd ?? 0;
            const computedSubtotalUsd = Math.round((boxContentsCost + pkgSurcharge) * 100) / 100;
            totalWeightGrams += filled;
            itemsSubtotalUsd += computedSubtotalUsd;
            verifiedItems.push({
              type: 'custom_box',
              boxId: raw.boxId || `box-${crypto.randomUUID().slice(0, 8)}`,
              targetWeightGrams: targetGrams,
              actualWeightGrams: filled,
              flavors: verifiedFlavors,
              packagingId: pkg?.id || 'pkg-standard',
              packagingNameSnapshot: pkg?.name,
              packagingSurchargeUsd: pkgSurcharge,
              isGift: Boolean(raw.isGift),
              giftMessage: raw.isGift ? raw.giftMessage?.trim() : undefined,
              computedSubtotalUsd,
            });
          } else if (raw.type === 'unit_bar') {
            const dbProd = prodMap.get(raw.productId);
            if (!dbProd || dbProd.sellingMode !== 'unit_bar') {
              return json({ error: `Invalid item: ${raw.productId}` }, 400);
            }
            const qty = Math.max(1, Math.min(500, Math.round(Number(raw.quantity || 1))));
            const unitPriceUsd = dbProd.pricePerUnit ?? 0;
            const unitWeightGrams = dbProd.unitWeightGrams ?? 250;
            const computedSubtotalUsd = Math.round(unitPriceUsd * qty * 100) / 100;
            totalWeightGrams += unitWeightGrams * qty;
            itemsSubtotalUsd += computedSubtotalUsd;
            const item: UnitBarOrderItem = {
              type: 'unit_bar',
              productId: dbProd.id,
              nameSnapshot: dbProd.name,
              variant: raw.variant,
              quantity: qty,
              unitWeightGrams,
              unitPriceUsd,
              computedSubtotalUsd,
              imageUrl: dbProd.imageUrl,
            };
            verifiedItems.push(item);
          }
        }

        // Enforce server-side Lebanese delivery weight threshold
        const totalKg = totalWeightGrams / 1000;
        const deliveryLocked = totalKg > store.settings.deliveryWeightThresholdKg;
        const fulfillmentMethod: 'delivery' | 'pickup' =
          deliveryLocked || payload.fulfillmentMethod === 'pickup' ? 'pickup' : 'delivery';

        const zone =
          fulfillmentMethod === 'delivery'
            ? zoneMap.get(payload.deliveryZoneId || '') || store.deliveryZones[0]
            : undefined;
        const deliveryFeeUsd = fulfillmentMethod === 'delivery' ? zone?.feeUsd ?? 0 : 0;
        const internalEstimateTotalUsd = Math.round((itemsSubtotalUsd + deliveryFeeUsd) * 100) / 100;

        const paymentMethod: PaymentMethod =
          payload.paymentMethod === 'whish' && store.settings.whishEnabled ? 'whish' : 'cod';
        const paymentStatus: PaymentStatus =
          paymentMethod === 'whish' &&
          payload.whishAlreadySent &&
          (payload.whishReference?.trim() || payload.whishReceiptUrl)
            ? 'whish_pending_verification'
            : 'unpaid';

        const idBytes = new Uint8Array(3);
        crypto.getRandomValues(idBytes);
        const orderSuffix = Array.from(idBytes)
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('')
          .toUpperCase();

        const order: Order = {
          id: `PEY-${new Date().getFullYear()}-${orderSuffix}`,
          createdAt: new Date().toISOString(),
          status: 'new',
          placedWithPricesHidden: !store.settings.showPrices,
          fulfillmentMethod,
          paymentMethod,
          paymentStatus,
          whishReference: paymentMethod === 'whish' ? payload.whishReference?.trim() || undefined : undefined,
          whishReceiptUrl: paymentMethod === 'whish' ? payload.whishReceiptUrl || undefined : undefined,
          totalWeightGrams,
          items: verifiedItems,
          deliveryZoneId: zone?.id,
          deliveryFeeUsd,
          internalEstimateTotalUsd,
          customer: {
            name: payload.customer.name.trim(),
            phone: payload.customer.phone.trim(),
            email: payload.customer.email.trim(),
            area: payload.customer.area?.trim() || undefined,
            building: payload.customer.building?.trim() || undefined,
            floor: payload.customer.floor?.trim() || undefined,
            landmark: payload.customer.landmark?.trim() || undefined,
            mapsLink: payload.customer.mapsLink?.trim() || undefined,
            preferredDate: payload.customer.preferredDate || undefined,
            notes: payload.customer.notes?.trim() || undefined,
          },
        };

        await env.DB.prepare(
          `INSERT INTO orders (
            id, created_at, status, placed_with_prices_hidden, fulfillment_method,
            payment_method, payment_status, whish_reference, whish_receipt_url,
            total_weight_grams, items_json, delivery_zone_id, delivery_fee_usd,
            internal_estimate_total_usd, customer_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
          .bind(
            order.id,
            order.createdAt,
            order.status,
            order.placedWithPricesHidden ? 1 : 0,
            order.fulfillmentMethod,
            order.paymentMethod,
            order.paymentStatus,
            order.whishReference ?? null,
            order.whishReceiptUrl ?? null,
            order.totalWeightGrams,
            JSON.stringify(order.items),
            order.deliveryZoneId ?? null,
            order.deliveryFeeUsd,
            order.internalEstimateTotalUsd,
            JSON.stringify(order.customer),
          )
          .run();

        console.log(
          JSON.stringify({
            event: 'order_created',
            orderId: order.id,
            paymentMethod: order.paymentMethod,
            weightGrams: order.totalWeightGrams,
            totalUsd: order.internalEstimateTotalUsd,
          }),
        );

        ctx.waitUntil(dispatchOrderEmails(env, order, store.settings));

        return json({ order }, 201);
      }

      // ------------------------------------------------------------------
      // PUBLIC CONTACT FORM SUBMISSION: POST /api/contact
      // ------------------------------------------------------------------
      if (pathname === '/api/contact' && method === 'POST') {
        const body = (await request.json()) as {
          topic?: string;
          name?: string;
          phone?: string;
          email?: string;
          message?: string;
        };
        if (!body.name?.trim() || !body.phone?.trim() || !body.message?.trim()) {
          return json({ error: 'Name, phone, and message are required' }, 400);
        }
        const id = `INQ-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
        await env.DB.prepare(
          `INSERT INTO contact_inquiries (id, created_at, topic, name, phone, email, message, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'new')`,
        )
          .bind(
            id,
            new Date().toISOString(),
            body.topic || 'general',
            body.name.trim(),
            body.phone.trim(),
            body.email?.trim() || '',
            body.message.trim(),
          )
          .run();
        return json({ ok: true, id }, 201);
      }

      // ------------------------------------------------------------------
      // ADMIN AUTH ENDPOINTS
      // ------------------------------------------------------------------
      if (pathname === '/api/admin/status' && method === 'GET') {
        const authRec = await getAdminAuthRecord(env.DB);
        const configured = Boolean(authRec || env.ADMIN_PASSWORD);
        const secret = await getActiveSessionSecret(env);
        const session = configured ? await verifySessionFromRequest(request, secret) : null;
        return json({
          configured,
          authenticated: Boolean(session),
          email: session?.email || authRec?.email || env.ADMIN_EMAIL || 'info@challouf.com',
          database: 'cloudflare-d1',
          emailConfigured: Boolean(env.RESEND_API_KEY),
        });
      }

      if (pathname === '/api/admin/setup' && method === 'POST') {
        const existing = await getAdminAuthRecord(env.DB);
        if (existing || env.ADMIN_PASSWORD) {
          return json({ error: 'Admin account is already configured' }, 409);
        }
        const body = (await request.json()) as { email?: string; password?: string };
        const email = (body.email || 'info@challouf.com').trim().toLowerCase();
        const password = body.password || '';
        if (password.length < 8) {
          return json({ error: 'Password must be at least 8 characters' }, 400);
        }
        const salt = randomHex(16);
        const passwordHash = await hashPassword(password, salt);
        const sessionSecret = env.SESSION_SECRET || randomHex(32);

        await env.DB.prepare(
          `INSERT INTO admin_auth (id, email, password_hash, password_salt, session_secret, updated_at)
           VALUES (1, ?, ?, ?, ?, ?)`,
        )
          .bind(email, passwordHash, salt, sessionSecret, new Date().toISOString())
          .run();

        const cookie = await createSessionCookie(email, sessionSecret, isHttps);
        return json({ ok: true, email }, 201, { 'Set-Cookie': cookie });
      }

      if (pathname === '/api/admin/login' && method === 'POST') {
        const body = (await request.json()) as { email?: string; password?: string };
        const password = body.password || '';
        const authRec = await getAdminAuthRecord(env.DB);

        if (env.ADMIN_PASSWORD) {
          const ok = await timingSafeEqualStrings(password, env.ADMIN_PASSWORD);
          if (!ok) return json({ error: 'Invalid credentials' }, 401);
          const email = (body.email || env.ADMIN_EMAIL || 'info@challouf.com').trim();
          const secret = await getActiveSessionSecret(env);
          const cookie = await createSessionCookie(email, secret, isHttps);
          return json({ ok: true, email }, 200, { 'Set-Cookie': cookie });
        }

        if (!authRec) {
          return json({ error: 'Admin setup required' }, 409);
        }
        const candidateHash = await hashPassword(password, authRec.passwordSalt);
        const valid = await timingSafeEqualHex(candidateHash, authRec.passwordHash);
        if (!valid) {
          return json({ error: 'Invalid email or password' }, 401);
        }
        const cookie = await createSessionCookie(authRec.email, authRec.sessionSecret, isHttps);
        return json({ ok: true, email: authRec.email }, 200, { 'Set-Cookie': cookie });
      }

      if (pathname === '/api/admin/logout' && method === 'POST') {
        return json({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie(isHttps) });
      }

      // ------------------------------------------------------------------
      // PROTECTED ADMIN ROUTES (/api/admin/*)
      // ------------------------------------------------------------------
      if (pathname.startsWith('/api/admin/')) {
        const authResult = await requireAdmin(request, env);
        if (authResult instanceof Response) return authResult;

        if (pathname === '/api/admin/bootstrap' && method === 'GET') {
          const [store, orders, inquiries] = await Promise.all([
            loadPublicStoreData(env.DB),
            loadAllOrders(env.DB),
            loadAllInquiries(env.DB),
          ]);
          return json({ ...store, orders, inquiries });
        }

        if (pathname === '/api/admin/settings' && method === 'PUT') {
          const nextSettings = (await request.json()) as StoreSettings;
          await env.DB.prepare(
            'INSERT OR REPLACE INTO store_settings (id, settings_json, updated_at) VALUES (1, ?, ?)',
          )
            .bind(JSON.stringify(nextSettings), new Date().toISOString())
            .run();
          return json({ ok: true });
        }

        if (pathname === '/api/admin/delivery-zones' && method === 'PUT') {
          const zones = (await request.json()) as DeliveryZone[];
          await env.DB.batch([
            env.DB.prepare('DELETE FROM delivery_zones'),
            ...zones.map((z, idx) =>
              env.DB.prepare(
                `INSERT INTO delivery_zones (id, name_en, name_ar, areas_en, areas_ar, fee_usd, sort_order)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`,
              ).bind(z.id, z.name.en, z.name.ar, z.areas.en, z.areas.ar, z.feeUsd, idx + 1),
            ),
          ]);
          return json({ ok: true });
        }

        if (pathname === '/api/admin/categories' && method === 'PUT') {
          const c = (await request.json()) as Category;
          await env.DB.prepare(
            `INSERT OR REPLACE INTO categories (id, name_en, name_ar, desc_en, desc_ar, image_url, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
            .bind(
              c.id,
              c.name.en,
              c.name.ar,
              c.description?.en || '',
              c.description?.ar || '',
              c.imageUrl,
              c.sortOrder,
            )
            .run();
          return json({ ok: true });
        }

        if (pathname.startsWith('/api/admin/categories/') && method === 'DELETE') {
          const id = decodeURIComponent(pathname.slice('/api/admin/categories/'.length));
          await env.DB.prepare('DELETE FROM categories WHERE id = ?').bind(id).run();
          return json({ ok: true });
        }

        if (pathname === '/api/admin/subcategories' && method === 'PUT') {
          const s = (await request.json()) as Subcategory;
          await env.DB.prepare(
            `INSERT OR REPLACE INTO subcategories (id, category_id, name_en, name_ar, desc_en, desc_ar, default_selling_mode, image_url, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
            .bind(
              s.id,
              s.categoryId,
              s.name.en,
              s.name.ar,
              s.description.en,
              s.description.ar,
              s.defaultSellingMode,
              s.imageUrl,
              s.sortOrder,
            )
            .run();
          return json({ ok: true });
        }

        if (pathname.startsWith('/api/admin/subcategories/') && method === 'DELETE') {
          const id = decodeURIComponent(pathname.slice('/api/admin/subcategories/'.length));
          await env.DB.prepare('DELETE FROM subcategories WHERE id = ?').bind(id).run();
          return json({ ok: true });
        }

        if (pathname === '/api/admin/products' && method === 'PUT') {
          const p = (await request.json()) as Product;
          await env.DB.prepare(
            `INSERT OR REPLACE INTO products (
              id, category_id, subcategory_id, name_en, name_ar, desc_en, desc_ar,
              selling_mode, price_per_kg, piece_weight_grams, price_per_unit, unit_weight_grams,
              in_stock, image_url, gallery_json, variants_json, sku_code
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
            .bind(
              p.id,
              p.categoryId,
              p.subcategoryId,
              p.name.en,
              p.name.ar,
              p.description.en,
              p.description.ar,
              p.sellingMode,
              p.pricePerKg ?? null,
              p.pieceWeightGrams ?? null,
              p.pricePerUnit ?? null,
              p.unitWeightGrams ?? null,
              p.inStock ? 1 : 0,
              p.imageUrl,
              p.gallery ? JSON.stringify(p.gallery) : null,
              p.variants ? JSON.stringify(p.variants) : null,
              p.skuCode ?? null,
            )
            .run();
          return json({ ok: true });
        }

        if (pathname.startsWith('/api/admin/products/') && method === 'DELETE') {
          const id = decodeURIComponent(pathname.slice('/api/admin/products/'.length));
          await env.DB.prepare('DELETE FROM products WHERE id = ?').bind(id).run();
          return json({ ok: true });
        }

        if (pathname === '/api/admin/packaging' && method === 'PUT') {
          const p = (await request.json()) as PackagingOption;
          await env.DB.prepare(
            `INSERT OR REPLACE INTO packaging_options (id, name_en, name_ar, desc_en, desc_ar, surcharge_usd, image_url)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
            .bind(p.id, p.name.en, p.name.ar, p.description.en, p.description.ar, p.surchargeUsd, p.imageUrl)
            .run();
          return json({ ok: true });
        }

        if (pathname.startsWith('/api/admin/packaging/') && method === 'DELETE') {
          const id = decodeURIComponent(pathname.slice('/api/admin/packaging/'.length));
          await env.DB.prepare('DELETE FROM packaging_options WHERE id = ?').bind(id).run();
          return json({ ok: true });
        }

        const orderStatusMatch = pathname.match(/^\/api\/admin\/orders\/([^/]+)\/status$/);
        if (orderStatusMatch && method === 'PATCH') {
          const orderId = decodeURIComponent(orderStatusMatch[1]);
          const body = (await request.json()) as { status?: OrderStatus };
          if (!body.status) return json({ error: 'Missing status' }, 400);
          await env.DB.prepare('UPDATE orders SET status = ? WHERE id = ?')
            .bind(body.status, orderId)
            .run();
          return json({ ok: true });
        }

        const orderPayMatch = pathname.match(/^\/api\/admin\/orders\/([^/]+)\/payment$/);
        if (orderPayMatch && method === 'PATCH') {
          const orderId = decodeURIComponent(orderPayMatch[1]);
          const body = (await request.json()) as { paymentStatus?: PaymentStatus };
          if (!body.paymentStatus) return json({ error: 'Missing paymentStatus' }, 400);
          await env.DB.prepare('UPDATE orders SET payment_status = ? WHERE id = ?')
            .bind(body.paymentStatus, orderId)
            .run();
          return json({ ok: true });
        }

        const inqMatch = pathname.match(/^\/api\/admin\/inquiries\/([^/]+)$/);
        if (inqMatch && method === 'PATCH') {
          const id = decodeURIComponent(inqMatch[1]);
          const body = (await request.json()) as { status?: 'new' | 'replied' };
          await env.DB.prepare('UPDATE contact_inquiries SET status = ? WHERE id = ?')
            .bind(body.status || 'replied', id)
            .run();
          return json({ ok: true });
        }

        if (pathname === '/api/admin/whatsapp' && method === 'GET') {
          const phone = url.searchParams.get('phone') || '';
          const [messages, quota] = await Promise.all([
            loadWhatsappHistoryByPhone(env.DB, phone),
            getMonthlyWhatsappQuota(env.DB),
          ]);
          return json({
            phoneNormalized: normalizePhoneDigits(phone),
            cloudApiConfigured: Boolean(
              env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID,
            ),
            webhookUrl: `${url.origin}/api/webhooks/whatsapp`,
            quota,
            messages,
          });
        }

        if (pathname === '/api/admin/whatsapp/send' && method === 'POST') {
          const body = (await request.json()) as {
            phone?: string;
            orderId?: string;
            message?: string;
            forceManualLog?: boolean;
          };
          const normPhone = normalizePhoneDigits(body.phone || '');
          const text = body.message?.trim() || '';
          if (!normPhone || !text) {
            return json({ error: 'Phone and message are required' }, 400);
          }

          const cloudApiConfigured = Boolean(
            env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID,
          );
          let deliveryMode: 'cloud_api' | 'manual_log' = 'manual_log';
          let waMessageId: string | undefined;

          if (cloudApiConfigured && !body.forceManualLog) {
            // Hard server-side lock at 1,000 free monthly Cloud API messages to guarantee $0 surprise charges
            const currentQuota = await getMonthlyWhatsappQuota(env.DB);
            if (currentQuota.locked) {
              return json(
                {
                  error: `Monthly free WhatsApp API limit (${currentQuota.limit}) has been reached. Resets at ${currentQuota.resetsAt}.`,
                  code: 'WHATSAPP_QUOTA_REACHED',
                  quota: currentQuota,
                },
                429,
              );
            }

            const metaRes = await fetch(
              `https://graph.facebook.com/v21.0/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
              {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  messaging_product: 'whatsapp',
                  to: normPhone,
                  type: 'text',
                  text: { body: text },
                }),
              },
            );
            const metaData = (await metaRes.json().catch(() => ({}))) as {
              messages?: Array<{ id?: string }>;
              error?: { message?: string };
            };
            if (!metaRes.ok) {
              return json(
                { error: metaData.error?.message || 'WhatsApp Cloud API delivery failed' },
                502,
              );
            }
            deliveryMode = 'cloud_api';
            waMessageId = metaData.messages?.[0]?.id;
          }

          const saved = await saveWhatsappMessage(env.DB, {
            phoneNormalized: normPhone,
            orderId: body.orderId,
            direction: 'outbound',
            body: text,
            waMessageId,
            deliveryMode,
          });
          const nextQuota = await getMonthlyWhatsappQuota(env.DB);

          return json({
            ok: true,
            deliveryMode,
            quota: nextQuota,
            message: saved,
          });
        }

        if (pathname === '/api/admin/reset' && method === 'POST') {
          await seedCatalogToDatabase(env.DB, true);
          return json({ ok: true });
        }
      }

      return json({ error: 'Not found' }, 404);
    } catch (err) {
      console.error(JSON.stringify({ event: 'api_error', pathname, method, error: String(err) }));
      return json({ error: 'Internal server error' }, 500);
    }
  },
};
