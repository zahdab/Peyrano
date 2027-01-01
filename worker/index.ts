import {
  clearOAuthStateCookie,
  clearSessionCookie,
  clearUserSessionCookie,
  createOAuthStateCookie,
  createSessionCookie,
  createUserSessionCookie,
  hashPassword,
  randomHex,
  readOAuthStateCookie,
  timingSafeEqualHex,
  timingSafeEqualStrings,
  verifySessionFromRequest,
  verifyUserSessionFromRequest,
} from './auth';
import {
  ensureDatabaseReady,
  findOrderById,
  findOrderByIdAndPhone,
  findUserByEmail,
  findUserById,
  getAdminAuthRecord,
  getMonthlyWhatsappQuota,
  loadAllInquiries,
  loadAllOrders,
  loadNotificationLogs,
  loadOrdersForUser,
  loadPublicStoreData,
  loadWhatsappHistoryByPhone,
  normalizePhoneDigits,
  saveNotificationLog,
  saveWhatsappMessage,
  seedCatalogToDatabase,
} from './db';
import type {
  CartItem,
  Category,
  ChocolateTypeId,
  CustomBoxOrderItem,
  DeliveryZone,
  Order,
  OrderPackingProgress,
  OrderStatus,
  PackagingOption,
  PaymentMethod,
  PaymentStatus,
  Product,
  StoreSettings,
  Subcategory,
  UnitBarOrderItem,
} from '../src/types';
import {
  computeSpecialtySimplifiedBoxPriceUsd,
  getBoxBuilders,
  resolveBoxQualityTier,
  resolveSubcategoryBoxBuilderId,
} from '../src/utils/boxBuilders';
import {
  computeSimplifiedBoxPriceUsd,
  getChocolateTypeOption,
  getDefaultChocolateType,
  getEffectivePricePerKg,
  getMaxFlavorsForBoxGrams,
  isSimplifiedBoxItem,
  isValidChocolateTypeId,
  supportsChocolateTypeSelection,
} from '../src/utils/chocolateTypes';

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
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  WHISH_CHANNEL?: string;
  WHISH_SECRET?: string;
  WHISH_WEBSITE_URL?: string;
  WHISH_ENV?: string;
}

function isWhishApiConfigured(env: WorkerEnv): boolean {
  return Boolean(env.WHISH_CHANNEL?.trim() && env.WHISH_SECRET?.trim());
}

function getWhishApiBaseUrl(env: WorkerEnv): string {
  return env.WHISH_ENV?.trim().toLowerCase() === 'sandbox'
    ? 'https://lb.sandbox.whish.money/itel-service/api'
    : 'https://whish.money/itel-service/api';
}

function getWhishHeaders(env: WorkerEnv, origin: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    channel: env.WHISH_CHANNEL!.trim(),
    secret: env.WHISH_SECRET!.trim(),
    websiteurl: (env.WHISH_WEBSITE_URL || origin).trim(),
  };
}

async function createWhishCollectSession(
  env: WorkerEnv,
  origin: string,
  order: Order,
  externalId: number,
): Promise<{ collectUrl: string }> {
  const base = getWhishApiBaseUrl(env);
  const res = await fetch(`${base}/payment/whish`, {
    method: 'POST',
    headers: getWhishHeaders(env, origin),
    body: JSON.stringify({
      amount: Number(order.internalEstimateTotalUsd.toFixed(2)),
      currency: 'USD',
      invoice: `Peyrano Chocolate Factory — Order ${order.id}`,
      externalId,
      successCallbackUrl: `${origin}/api/webhooks/whish?orderId=${encodeURIComponent(order.id)}&outcome=success`,
      failureCallbackUrl: `${origin}/api/webhooks/whish?orderId=${encodeURIComponent(order.id)}&outcome=failure`,
      successRedirectUrl: `${origin}/?whish_status=success&orderId=${encodeURIComponent(order.id)}`,
      failureRedirectUrl: `${origin}/?whish_status=failure&orderId=${encodeURIComponent(order.id)}`,
    }),
  });
  const payload = (await res.json().catch(() => ({}))) as {
    status?: boolean;
    code?: string | null;
    dialog?: { message?: string } | null;
    data?: { collectUrl?: string } | null;
  };
  const collectUrl = payload?.data?.collectUrl;
  if (!res.ok || !payload?.status || !collectUrl) {
    throw new Error(
      payload?.dialog?.message || payload?.code || `Whish API error (${res.status})`,
    );
  }
  return { collectUrl };
}

async function verifyWhishCollectStatus(
  env: WorkerEnv,
  origin: string,
  externalId: string,
): Promise<{ collectStatus: 'success' | 'failed' | 'pending'; raw: unknown }> {
  const base = getWhishApiBaseUrl(env);
  const numericExtId = /^\d+$/.test(externalId) ? Number(externalId) : externalId;
  const res = await fetch(`${base}/payment/collect/status`, {
    method: 'POST',
    headers: getWhishHeaders(env, origin),
    body: JSON.stringify({
      currency: 'USD',
      externalId: numericExtId,
    }),
  });
  const payload = (await res.json().catch(() => ({}))) as {
    status?: boolean;
    data?: { collectStatus?: string } | null;
  };
  const st = String(payload?.data?.collectStatus || '').toLowerCase();
  if (st === 'success') return { collectStatus: 'success', raw: payload };
  if (st === 'failed' || st === 'declined' || st === 'cancelled') {
    return { collectStatus: 'failed', raw: payload };
  }
  return { collectStatus: 'pending', raw: payload };
}

async function reconcileWhishOrderPayment(
  env: WorkerEnv,
  origin: string,
  orderId: string,
): Promise<{
  ok: boolean;
  collectStatus: 'success' | 'failed' | 'pending' | 'unconfigured';
  paymentStatus: PaymentStatus;
  order?: Order;
}> {
  const order = await findOrderById(env.DB, orderId);
  if (!order) {
    return { ok: false, collectStatus: 'failed', paymentStatus: 'unpaid' };
  }
  if (order.paymentStatus === 'whish_paid') {
    return { ok: true, collectStatus: 'success', paymentStatus: 'whish_paid', order };
  }
  if (!isWhishApiConfigured(env) || !order.whishExternalId) {
    return {
      ok: false,
      collectStatus: 'unconfigured',
      paymentStatus: order.paymentStatus,
      order,
    };
  }

  const check = await verifyWhishCollectStatus(env, origin, order.whishExternalId);
  if (check.collectStatus === 'success') {
    const autoRef = `WHISH-AUTO-${order.whishExternalId}`;
    await env.DB.prepare(
      'UPDATE orders SET payment_status = ?, whish_reference = COALESCE(whish_reference, ?) WHERE id = ?',
    )
      .bind('whish_paid', autoRef, order.id)
      .run();
    const updated: Order = {
      ...order,
      paymentStatus: 'whish_paid',
      whishReference: order.whishReference || autoRef,
    };
    return { ok: true, collectStatus: 'success', paymentStatus: 'whish_paid', order: updated };
  }

  return {
    ok: true,
    collectStatus: check.collectStatus,
    paymentStatus: order.paymentStatus,
    order,
  };
}

const ALLOWED_BOX_WEIGHTS_GRAMS = new Set([500, 1000, 1500, 2000]);
const DEFAULT_NOTIFICATION_EMAIL = 'peyrano.orders@gmail.com';
const DEFAULT_EMAIL_FROM = 'Peyrano Chocolate Factory <onboarding@resend.dev>';

function resolveStaffEmailRecipients(settings: StoreSettings): string[] {
  const notif = settings.notificationEmail?.trim();
  if (notif && notif.includes('@') && notif.toLowerCase() !== 'info@pyrano.com') {
    return [notif];
  }
  return [DEFAULT_NOTIFICATION_EMAIL];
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
  const from = env.EMAIL_FROM?.trim() || DEFAULT_EMAIL_FROM;
  const staffRecipients = resolveStaffEmailRecipients(settings);

  if (!env.RESEND_API_KEY) {
    await saveNotificationLog(env.DB, {
      channel: 'email',
      kind: 'order_alert',
      recipient: staffRecipients.join(', '),
      summary: `Order ${order.id} (${order.customer.name} · $${order.internalEstimateTotalUsd.toFixed(2)}) — Resend API key not set`,
      status: 'logged',
    });
    return;
  }

  const itemsHtml = order.items
    .map((item) => {
      if (item.type === 'custom_box') {
        const builderLabel = item.boxBuilderName?.en || 'Assorted Box';
        const qualityTag = item.boxQualityTierLabel?.en ? ` · ${item.boxQualityTierLabel.en}` : '';
        const mshakkalTag = item.isMshakkal ? ' · MIXED BOX (House Mix)' : '';
        if (isSimplifiedBoxItem(item)) {
          const boxChoc =
            item.boxChocolateTypeLabel?.en ||
            getChocolateTypeOption(item.boxChocolateType)?.name.en ||
            '';
          const flv = item.flavors.map((f) => `<li>${f.nameSnapshot.en}</li>`).join('');
          return `<div style="margin-bottom:10px"><strong>${builderLabel} (${item.targetWeightGrams / 1000} kg${boxChoc ? ` · ${boxChoc}` : ''}${qualityTag}${mshakkalTag} · ${item.flavors.length} flavors)</strong><ul>${flv}</ul>${
            item.isGift ? `<em>Gift Note: ${item.giftMessage || 'Omit prices'}</em>` : ''
          }</div>`;
        }
        const flv = item.flavors
          .map((f) => {
            const chocTag = f.chocolateTypeLabel?.en ? ` [${f.chocolateTypeLabel.en}]` : '';
            const pcsTag = f.pieces ? `${f.pieces} pcs · ` : '';
            return `<li>${pcsTag}${f.grams}g &times; ${f.nameSnapshot.en}${chocTag}</li>`;
          })
          .join('');
        return `<div style="margin-bottom:10px"><strong>${builderLabel} (${item.targetWeightGrams}g${qualityTag})</strong><ul>${flv}</ul>${
          item.isGift ? `<em>Gift Note: ${item.giftMessage || 'Omit prices'}</em>` : ''
        }</div>`;
      }
      return `<p><strong>${item.quantity} &times; ${item.nameSnapshot.en}</strong>${item.variant ? ` (${item.variant})` : ''}</p>`;
    })
    .join('');

  const sendOne = async (to: string, subject: string, html: string): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from, to: [to], subject, html }),
      });
      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        console.error(JSON.stringify({ event: 'email_dispatch_http_error', to, status: res.status, errBody }));
        return { ok: false, error: errBody.slice(0, 160) || `HTTP ${res.status}` };
      }
      return { ok: true };
    } catch (err) {
      console.error(JSON.stringify({ event: 'email_dispatch_failed', to, error: String(err) }));
      return { ok: false, error: String(err) };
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

  if (order.customer.email && order.customer.email.includes('@')) {
    await sendOne(
      order.customer.email,
      `Peyrano Order Confirmation — ${order.id}`,
      `<h2>Thank you for your Peyrano order (${order.id})</h2>${itemsHtml}${customerPricing}<p>WhatsApp: ${settings.whatsappNumber}</p>`,
    );
  }

  const staffResults = await Promise.all(
    staffRecipients.map((recipient) =>
      sendOne(
        recipient,
        `[New Order] ${order.id} — ${order.customer.name} (${(order.totalWeightGrams / 1000).toFixed(2)} kg)`,
        `<h2>New Peyrano Order: ${order.id}</h2><p>Customer: ${order.customer.name} (${order.customer.phone})</p>${
          order.customer.isGiftRecipient
            ? `<p><strong>Gift Recipient:</strong> ${order.customer.recipientName || ''} (${order.customer.recipientPhone || ''})${order.customer.surpriseNoCall ? ' — SURPRISE (Do not call recipient ahead)' : ''}</p>`
            : ''
        }${order.customer.deliveryTimeSlot ? `<p><strong>Delivery Slot:</strong> ${order.customer.deliveryTimeSlot}</p>` : ''}${itemsHtml}${adminPricing}`,
      ),
    ),
  );

  const anySent = staffResults.some((r) => r.ok);
  const firstErr = staffResults.find((r) => !r.ok)?.error;
  await saveNotificationLog(env.DB, {
    channel: 'email',
    kind: 'order_alert',
    recipient: staffRecipients.join(', '),
    summary: anySent
      ? `Order ${order.id} alert emailed (${order.customer.name} · $${order.internalEstimateTotalUsd.toFixed(2)})`
      : `Order ${order.id} email failed: ${firstErr || 'Resend rejected request'}`,
    status: anySent ? 'sent' : 'failed',
  });
}

function getBeirutDayStartIso(now = new Date()): string {
  // Beirut is UTC+2 (standard); compute midnight Beirut in UTC
  const beirutMs = now.getTime() + 2 * 60 * 60 * 1000;
  const beirutDate = new Date(beirutMs);
  const startUtcMs =
    Date.UTC(beirutDate.getUTCFullYear(), beirutDate.getUTCMonth(), beirutDate.getUTCDate()) -
    2 * 60 * 60 * 1000;
  return new Date(startUtcMs).toISOString();
}

async function computeOperationalSnapshot(db: D1Database) {
  const [orders, store] = await Promise.all([loadAllOrders(db), loadPublicStoreData(db, true)]);
  const dayStart = getBeirutDayStartIso();
  const todayOrders = orders.filter((o) => o.createdAt >= dayStart);
  const activeOrders = orders.filter((o) => o.status !== 'cancelled');
  const pendingOrders = activeOrders.filter((o) => o.status !== 'completed');
  const newOrders = activeOrders.filter((o) => o.status === 'new');
  const whishPending = activeOrders.filter(
    (o) =>
      o.paymentMethod === 'whish' &&
      (o.paymentStatus === 'whish_pending_verification' || o.paymentStatus === 'unpaid'),
  );
  const whishPaidToday = todayOrders.filter((o) => o.paymentStatus === 'whish_paid');
  const codToday = todayOrders.filter((o) => o.paymentMethod === 'cod' && o.status !== 'cancelled');
  const todayRevenue = todayOrders
    .filter((o) => o.status !== 'cancelled')
    .reduce((s, o) => s + o.internalEstimateTotalUsd, 0);
  const todayKg =
    todayOrders
      .filter((o) => o.status !== 'cancelled')
      .reduce((s, o) => s + o.totalWeightGrams, 0) / 1000;

  return {
    settings: store.settings,
    todayCount: todayOrders.length,
    pendingCount: pendingOrders.length,
    newCount: newOrders.length,
    whishPendingCount: whishPending.length,
    whishPaidTodayCount: whishPaidToday.length,
    codTodayCount: codToday.length,
    todayRevenue: Math.round(todayRevenue * 100) / 100,
    todayKg: Math.round(todayKg * 100) / 100,
  };
}

async function sendPeriodicStaffWhatsappSummary(env: WorkerEnv) {
  const snap = await computeOperationalSnapshot(env.DB);
  const quota = await getMonthlyWhatsappQuota(env.DB);
  const staffNumbers = (
    snap.settings.staffWhatsappNumbers?.length
      ? snap.settings.staffWhatsappNumbers
      : [snap.settings.whatsappNumber]
  )
    .map((n) => normalizePhoneDigits(n))
    .filter(Boolean);

  const summaryText = [
    `📊 Peyrano Orders Summary / ملخص طلبات بيرانو`,
    `• Arrived Today (اليوم): ${snap.todayCount} orders ($${snap.todayRevenue.toFixed(2)} · ${snap.todayKg} kg)`,
    `• New Unconfirmed (جديدة): ${snap.newCount}`,
    `• Pending In Progress (قيد المتابعة): ${snap.pendingCount}`,
    `• Needs Whish Verify (تحقق ويش): ${snap.whishPendingCount}`,
    `• Free Monthly Alerts Remaining: ${Math.max(0, quota.remaining - staffNumbers.length)} / ${quota.limit}`,
  ].join('\n');

  if (quota.locked) {
    await saveNotificationLog(env.DB, {
      channel: 'whatsapp',
      kind: 'periodic_summary',
      recipient: staffNumbers.join(', ') || 'staff',
      summary: `Locked at ${quota.used}/${quota.limit} — resets ${quota.resetsAt}`,
      status: 'locked',
    });
    return { ok: false, locked: true, quota, summaryText };
  }

  const cloudConfigured = Boolean(env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID);
  if (!cloudConfigured) {
    await saveNotificationLog(env.DB, {
      channel: 'whatsapp',
      kind: 'periodic_summary',
      recipient: staffNumbers.join(', ') || 'staff',
      summary: summaryText,
      status: 'logged',
    });
    return { ok: true, mode: 'logged', quota, summaryText };
  }

  let sentCount = 0;
  for (const phone of staffNumbers) {
    const qNow = await getMonthlyWhatsappQuota(env.DB);
    if (qNow.locked) break;
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: phone,
          type: 'text',
          text: { body: summaryText },
        }),
      },
    );
    const data = (await res.json().catch(() => ({}))) as { messages?: Array<{ id?: string }> };
    if (res.ok) {
      sentCount += 1;
      await saveWhatsappMessage(env.DB, {
        phoneNormalized: phone,
        direction: 'outbound',
        body: summaryText,
        waMessageId: data.messages?.[0]?.id,
        deliveryMode: 'cloud_api',
      });
    }
  }

  const nextQuota = await getMonthlyWhatsappQuota(env.DB);
  await saveNotificationLog(env.DB, {
    channel: 'whatsapp',
    kind: 'periodic_summary',
    recipient: staffNumbers.join(', '),
    summary: summaryText,
    status: sentCount > 0 ? 'sent' : 'failed',
  });
  return { ok: sentCount > 0, mode: 'cloud_api', sentCount, quota: nextQuota, summaryText };
}

async function dispatchPackingCompletedAlert(
  env: WorkerEnv,
  order: Order,
  settings: StoreSettings,
  packedBy: string,
  packingNotes?: string,
) {
  const recipients = resolveStaffEmailRecipients(settings);
  const summaryText = `Order ${order.id} (${order.customer.name} · ${(order.totalWeightGrams / 1000).toFixed(2)} kg) packed by ${packedBy || 'Box Packer'}${packingNotes ? ` — Note: ${packingNotes}` : ''}. Status updated to Ready / Out for Delivery.`;

  if (!env.RESEND_API_KEY) {
    await saveNotificationLog(env.DB, {
      channel: 'email',
      kind: 'packing_completed',
      recipient: recipients.join(', '),
      summary: summaryText,
      status: 'logged',
    });
    return;
  }

  const from = env.EMAIL_FROM?.trim() || DEFAULT_EMAIL_FROM;
  const html = `
    <h2>Order Packed &amp; Ready — ${order.id}</h2>
    <p><strong>Customer:</strong> ${order.customer.name}</p>
    <p><strong>Packed By:</strong> ${packedBy || 'Box Packer'}</p>
    <p><strong>Total Weight:</strong> ${(order.totalWeightGrams / 1000).toFixed(2)} kg</p>
    <p><strong>Fulfillment:</strong> ${order.fulfillmentMethod === 'pickup' ? 'Tayyouneh Showroom Pickup' : `Delivery (${order.customer.area || ''})`}</p>
    ${packingNotes ? `<p><strong>Packer Note:</strong> ${packingNotes}</p>` : ''}
    <p><strong>Order Status:</strong> Automatically updated to <strong>Ready / Out for Delivery</strong>.</p>
  `;

  let delivered = false;
  for (const to of recipients) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [to],
          subject: `[Peyrano Packed ✓] Order ${order.id} ready (${packedBy || 'Packer'})`,
          html,
        }),
      });
      if (res.ok) delivered = true;
    } catch {
      // keep non-fatal
    }
  }

  await saveNotificationLog(env.DB, {
    channel: 'email',
    kind: 'packing_completed',
    recipient: recipients.join(', '),
    summary: summaryText,
    status: delivered ? 'sent' : 'failed',
  });
}

function sanitizeOrderForPublicPacking(
  order: Order,
  store: Awaited<ReturnType<typeof loadPublicStoreData>>,
) {
  const zone = store.deliveryZones.find((z) => z.id === order.deliveryZoneId);
  const prodMap = new Map(store.products.map((p) => [p.id, p]));
  const referencedProducts: Record<
    string,
    {
      id: string;
      imageUrl: string;
      pieceWeightGrams?: number;
      defaultChocolateType?: ChocolateTypeId;
      categoryId: string;
      subcategoryId: string;
    }
  > = {};

  // Strip all prices from the public packer view
  const sanitizedItems = order.items.map((item) => {
    if (item.type === 'custom_box') {
      return {
        ...item,
        packagingSurchargeUsd: 0,
        computedSubtotalUsd: 0,
        flavors: item.flavors.map((f) => {
          const p = prodMap.get(f.productId);
          if (p) {
            referencedProducts[p.id] = {
              id: p.id,
              imageUrl: p.imageUrl,
              pieceWeightGrams: p.pieceWeightGrams,
              defaultChocolateType: p.defaultChocolateType,
              categoryId: p.categoryId,
              subcategoryId: p.subcategoryId,
            };
          }
          return {
            ...f,
            imageUrl: f.imageUrl || p?.imageUrl,
            unitPricePer100g: 0,
          };
        }),
      };
    }
    const p = prodMap.get(item.productId);
    if (p) {
      referencedProducts[p.id] = {
        id: p.id,
        imageUrl: p.imageUrl,
        pieceWeightGrams: p.pieceWeightGrams,
        defaultChocolateType: p.defaultChocolateType,
        categoryId: p.categoryId,
        subcategoryId: p.subcategoryId,
      };
    }
    return {
      ...item,
      imageUrl: item.imageUrl || p?.imageUrl,
      unitPriceUsd: 0,
      computedSubtotalUsd: 0,
    };
  });

  return {
    order: {
      id: order.id,
      createdAt: order.createdAt,
      status: order.status,
      fulfillmentMethod: order.fulfillmentMethod,
      totalWeightGrams: order.totalWeightGrams,
      deliveryZoneName: zone?.name,
      items: sanitizedItems,
      packing: order.packing || { checkedKeys: [] },
      customer: {
        name: order.customer.name,
        area: order.customer.area,
        preferredDate: order.customer.preferredDate,
        notes: order.customer.notes,
      },
    },
    products: Object.values(referencedProducts),
  };
}

async function sendEndOfDayEmailSummary(env: WorkerEnv) {
  const snap = await computeOperationalSnapshot(env.DB);
  const recipients = resolveStaffEmailRecipients(snap.settings);
  const dateLabel = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const summaryLine = `End-of-Day (${dateLabel}): ${snap.todayCount} orders arrived ($${snap.todayRevenue.toFixed(2)}, ${snap.todayKg} kg) | Pending: ${snap.pendingCount} | Whish Verify: ${snap.whishPendingCount}`;

  if (!env.RESEND_API_KEY) {
    await saveNotificationLog(env.DB, {
      channel: 'email',
      kind: 'eod_summary',
      recipient: recipients.join(', '),
      summary: `${summaryLine} (Resend API key not configured)`,
      status: 'logged',
    });
    return { ok: true, mode: 'logged', summary: summaryLine, recipients };
  }

  const from = env.EMAIL_FROM?.trim() || DEFAULT_EMAIL_FROM;
  const html = `
    <h2>Peyrano Chocolate Factory — End-of-Day Order Summary (${dateLabel})</h2>
    <ul>
      <li><strong>Total Orders Arrived Today:</strong> ${snap.todayCount}</li>
      <li><strong>Today's Revenue:</strong> $${snap.todayRevenue.toFixed(2)}</li>
      <li><strong>Total Chocolate Weight Sold Today:</strong> ${snap.todayKg} kg</li>
      <li><strong>Whish Paid Today:</strong> ${snap.whishPaidTodayCount} | <strong>Cash / COD Today:</strong> ${snap.codTodayCount}</li>
      <li><strong>Still Pending / In Progress:</strong> ${snap.pendingCount} (${snap.newCount} new)</li>
      <li><strong>Awaiting Whish Verification:</strong> ${snap.whishPendingCount}</li>
    </ul>
  `;

  let delivered = false;
  let lastError = '';
  for (const to of recipients) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [to],
          subject: `[Peyrano EOD Summary] ${dateLabel} — ${snap.todayCount} Orders ($${snap.todayRevenue.toFixed(2)})`,
          html,
        }),
      });
      if (res.ok) {
        delivered = true;
      } else {
        const bodyText = await res.text().catch(() => '');
        try {
          const parsed = JSON.parse(bodyText) as { message?: string; error?: string };
          lastError = parsed.message || parsed.error || `Resend HTTP ${res.status}`;
        } catch {
          lastError = bodyText.slice(0, 200) || `Resend HTTP ${res.status}`;
        }
      }
    } catch (err) {
      lastError = String(err);
    }
  }

  await saveNotificationLog(env.DB, {
    channel: 'email',
    kind: 'eod_summary',
    recipient: recipients.join(', '),
    summary: delivered ? summaryLine : `${summaryLine} — Error: ${lastError || 'Resend rejected request'}`,
    status: delivered ? 'sent' : 'failed',
  });

  return {
    ok: delivered,
    mode: 'resend',
    summary: summaryLine,
    recipients,
    ...(delivered ? {} : { error: lastError || 'Resend rejected the email request' }),
  };
}

function escapeHtmlAttr(val: string): string {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function serveSeoEnhancedHtml(
  request: Request,
  env: WorkerEnv,
  url: URL,
): Promise<Response> {
  if (!env.ASSETS) return new Response('Not found', { status: 404 });
  const assetRes = await env.ASSETS.fetch(request);
  const contentType = assetRes.headers.get('content-type') || '';
  if (!contentType.includes('text/html')) return assetRes;

  const { pathname } = url;
  const origin = url.origin;
  let title = 'Peyrano Chocolate Factory — Beirut Boutique (Est. 1996)';
  let description =
    'Handcrafted Belgian couverture, Lebanese malban, stuffed dates & bespoke 0.5–2 kg chocolate boxes crafted in Tayyouneh, Beirut since 1996.';
  let imageUrl = `${origin}/media/peyrano_cover_a8c50d.webp`;
  let jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: 'Peyrano Chocolate Factory (Challouf Establishment)',
    url: origin,
    image: imageUrl,
    telephone: '+96171455565',
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'Tayyouneh',
      addressLocality: 'Beirut',
      addressCountry: 'LB',
    },
  };

  try {
    if (pathname.startsWith('/p/')) {
      const productId = decodeURIComponent(pathname.slice('/p/'.length));
      await ensureDatabaseReady(env.DB);
      const store = await loadPublicStoreData(env.DB, false);
      const prod = store.products.find(
        (p) =>
          p.id === productId ||
          (p.skuCode && p.skuCode.toLowerCase() === productId.toLowerCase()),
      );
      if (prod) {
        title = `${prod.name.en} | Peyrano Chocolate Factory`;
        description = prod.description.en || description;
        imageUrl = prod.imageUrl.startsWith('http') ? prod.imageUrl : `${origin}${prod.imageUrl}`;
        const price =
          prod.sellingMode === 'unit_bar'
            ? prod.pricePerUnit ?? 0
            : getEffectivePricePerKg(prod, store.settings) / 10;
        jsonLd = {
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: prod.name.en,
          description,
          image: [imageUrl],
          sku: prod.skuCode || prod.id,
          brand: { '@type': 'Brand', name: 'Peyrano Chocolate Factory' },
          ...(store.settings.showPrices && price > 0
            ? {
                offers: {
                  '@type': 'Offer',
                  priceCurrency: 'USD',
                  price: price.toFixed(2),
                  availability: prod.inStock
                    ? 'https://schema.org/InStock'
                    : 'https://schema.org/OutOfStock',
                  url: `${origin}/p/${encodeURIComponent(prod.id)}`,
                },
              }
            : {}),
        };
      }
    } else if (pathname === '/build-box') {
      title = 'Build Your Custom Chocolate Box | Peyrano Chocolate Factory';
      description =
        'Compose a custom 0.5 kg, 1 kg, 1.5 kg, or 2 kg Beirut chocolate box from 215+ Belgian & Peyrano handcrafted flavors.';
    } else if (pathname === '/catalog') {
      title = 'Complete Chocolate Catalog | Peyrano Chocolate Factory';
      description =
        'Explore 215+ handcrafted chocolates, Belgian pralines, stuffed dates, malban, mlabbas & event platters from Peyrano Beirut.';
    } else if (pathname === '/about') {
      title = 'Our Story Since 1996 | Peyrano Chocolate Factory';
    } else if (pathname === '/contact') {
      title = 'Contact & Tayyouneh Showroom | Peyrano Chocolate Factory';
    }
  } catch {
    // Keep default metadata if DB lookup fails
  }

  const rawHtml = await assetRes.text();
  const seoBlock = [
    `<meta name="description" content="${escapeHtmlAttr(description)}" />`,
    `<meta property="og:type" content="${pathname.startsWith('/p/') ? 'product' : 'website'}" />`,
    `<meta property="og:site_name" content="Peyrano Chocolate Factory" />`,
    `<meta property="og:title" content="${escapeHtmlAttr(title)}" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(description)}" />`,
    `<meta property="og:image" content="${escapeHtmlAttr(imageUrl)}" />`,
    `<meta property="og:url" content="${escapeHtmlAttr(url.href)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtmlAttr(title)}" />`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(description)}" />`,
    `<meta name="twitter:image" content="${escapeHtmlAttr(imageUrl)}" />`,
    `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>`,
  ].join('\n    ');

  const updatedHtml = rawHtml
    .replace(/<title>[^<]*<\/title>/i, `<title>${escapeHtmlAttr(title)}</title>`)
    .replace(/<\/head>/i, `    ${seoBlock}\n  </head>`);

  const headers = new Headers(assetRes.headers);
  headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');
  return new Response(updatedHtml, { status: assetRes.status, headers });
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method.toUpperCase();
    const isHttps = url.protocol === 'https:';

    // Dynamic robots.txt & sitemap.xml for SEO
    if (pathname === '/robots.txt' && method === 'GET') {
      const body = [
        'User-agent: *',
        'Allow: /',
        'Disallow: /admin',
        'Disallow: /pack/',
        'Disallow: /api/',
        `Sitemap: ${url.origin}/sitemap.xml`,
      ].join('\n');
      return new Response(body, {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }

    if (pathname === '/sitemap.xml' && method === 'GET') {
      try {
        await ensureDatabaseReady(env.DB);
        const store = await loadPublicStoreData(env.DB, false);
        const staticPaths = ['/', '/build-box', '/catalog', '/about', '/contact', '/privacy', '/terms'];
        const collectionPaths = store.subcategories.map(
          (s) => `/catalog?collection=${encodeURIComponent(s.id)}`,
        );
        const productPaths = store.products.map((p) => `/p/${encodeURIComponent(p.id)}`);
        const urls = [...staticPaths, ...collectionPaths, ...productPaths]
          .map((p) => `  <url><loc>${escapeHtmlAttr(`${url.origin}${p}`)}</loc></url>`)
          .join('\n');
        const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`;
        return new Response(xml, {
          status: 200,
          headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, max-age=3600',
          },
        });
      } catch {
        return new Response('Sitemap unavailable', { status: 500 });
      }
    }

    // Serve static SPA assets (with Worker-injected SEO/Open Graph meta on HTML routes)
    if (!pathname.startsWith('/api/') && !pathname.startsWith('/uploads/')) {
      if (method === 'GET' && !pathname.startsWith('/assets/') && !pathname.startsWith('/media/')) {
        return serveSeoEnhancedHtml(request, env, url);
      }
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
      // WHISH MONEY SERVER-TO-SERVER CALLBACK & PUBLIC VERIFICATION
      // ------------------------------------------------------------------
      if (pathname === '/api/webhooks/whish' && (method === 'GET' || method === 'POST')) {
        let orderId = url.searchParams.get('orderId') || '';
        if (!orderId && method === 'POST') {
          const body = (await request.json().catch(() => ({}))) as {
            orderId?: string;
            externalId?: string | number;
          };
          orderId = String(body.orderId || '');
          if (!orderId && body.externalId) {
            const row = await env.DB.prepare('SELECT id FROM orders WHERE whish_external_id = ?')
              .bind(String(body.externalId))
              .first<{ id: string }>();
            if (row?.id) orderId = row.id;
          }
        }
        if (orderId) {
          await reconcileWhishOrderPayment(env, url.origin, orderId);
        }
        return json({ ok: true });
      }

      if (pathname === '/api/payments/whish/verify' && method === 'POST') {
        const body = (await request.json().catch(() => ({}))) as { orderId?: string };
        const orderId = (body.orderId || '').trim();
        if (!orderId) return json({ error: 'orderId is required' }, 400);
        const result = await reconcileWhishOrderPayment(env, url.origin, orderId);
        if (!result.order) return json({ error: 'Order not found' }, 404);
        return json({
          ok: result.ok,
          collectStatus: result.collectStatus,
          paymentStatus: result.paymentStatus,
          orderId: result.order.id,
          whishReference: result.order.whishReference,
        });
      }

      // ------------------------------------------------------------------
      // PUBLIC ONLINE PACKING FORM (NO ADMIN LOGIN — GATED BY ORDER TOKEN)
      // GET   /api/pack/:orderId/:token
      // PATCH /api/pack/:orderId/:token/progress
      // POST  /api/pack/:orderId/:token/complete
      // ------------------------------------------------------------------
      const publicPackMatch = pathname.match(
        /^\/api\/pack\/([^/]+)\/([^/]+)(?:\/(progress|complete))?$/,
      );
      if (publicPackMatch) {
        const orderId = decodeURIComponent(publicPackMatch[1]);
        const token = decodeURIComponent(publicPackMatch[2]);
        const action = publicPackMatch[3] || '';

        const order = await findOrderById(env.DB, orderId);
        if (
          !order ||
          !order.packingToken ||
          !(await timingSafeEqualStrings(token, order.packingToken))
        ) {
          return json({ error: 'Invalid or expired packing slip link' }, 404);
        }

        if (!action && method === 'GET') {
          const store = await loadPublicStoreData(env.DB, true);
          return json(sanitizeOrderForPublicPacking(order, store));
        }

        if (action === 'progress' && method === 'PATCH') {
          const body = (await request.json()) as Partial<OrderPackingProgress>;
          const prev = order.packing || { checkedKeys: [] };
          const nextPacking: OrderPackingProgress = {
            ...prev,
            checkedKeys: Array.isArray(body.checkedKeys)
              ? body.checkedKeys.map(String).slice(0, 500)
              : prev.checkedKeys,
            modificationsConfirmed:
              typeof body.modificationsConfirmed === 'boolean'
                ? body.modificationsConfirmed
                : prev.modificationsConfirmed,
            packedBy:
              typeof body.packedBy === 'string' ? body.packedBy.trim().slice(0, 80) : prev.packedBy,
            packingNotes:
              typeof body.packingNotes === 'string'
                ? body.packingNotes.trim().slice(0, 400)
                : prev.packingNotes,
          };

          // Automatically move 'new' or 'confirmed' orders into 'preparing' once packer starts checking items
          const shouldAutoPrepare =
            nextPacking.checkedKeys.length > 0 &&
            (order.status === 'new' || order.status === 'confirmed');
          const nextStatus: OrderStatus = shouldAutoPrepare ? 'preparing' : order.status;

          await env.DB.prepare('UPDATE orders SET packing_json = ?, status = ? WHERE id = ?')
            .bind(JSON.stringify(nextPacking), nextStatus, order.id)
            .run();

          return json({ ok: true, status: nextStatus, packing: nextPacking });
        }

        if (action === 'complete' && method === 'POST') {
          const body = (await request.json().catch(() => ({}))) as Partial<OrderPackingProgress>;
          const prev = order.packing || { checkedKeys: [] };
          const packedBy = (body.packedBy ?? prev.packedBy ?? '').trim().slice(0, 80);
          const packingNotes = (body.packingNotes ?? prev.packingNotes ?? '').trim().slice(0, 400);
          const packedAt = new Date().toISOString();

          const nextPacking: OrderPackingProgress = {
            checkedKeys: Array.isArray(body.checkedKeys)
              ? body.checkedKeys.map(String).slice(0, 500)
              : prev.checkedKeys,
            modificationsConfirmed: true,
            packedBy: packedBy || undefined,
            packedAt,
            packingNotes: packingNotes || undefined,
          };

          // Advance status to 'ready_or_delivering' unless already completed/cancelled
          const nextStatus: OrderStatus =
            order.status === 'completed' || order.status === 'cancelled'
              ? order.status
              : 'ready_or_delivering';

          await env.DB.prepare('UPDATE orders SET packing_json = ?, status = ? WHERE id = ?')
            .bind(JSON.stringify(nextPacking), nextStatus, order.id)
            .run();

          const store = await loadPublicStoreData(env.DB, true);
          ctx.waitUntil(
            dispatchPackingCompletedAlert(
              env,
              { ...order, status: nextStatus, packing: nextPacking },
              store.settings,
              packedBy,
              packingNotes || undefined,
            ),
          );

          return json({ ok: true, status: nextStatus, packing: nextPacking });
        }

        return json({ error: 'Method not allowed' }, 405);
      }

      // ------------------------------------------------------------------
      // PUBLIC STOREFRONT BOOTSTRAP: GET /api/store
      // ------------------------------------------------------------------
      if (pathname === '/api/store' && method === 'GET') {
        const store = await loadPublicStoreData(env.DB);
        return json({
          ...store,
          whishApiConfigured: isWhishApiConfigured(env),
          whishEnv: env.WHISH_ENV?.trim().toLowerCase() === 'sandbox' ? 'sandbox' : 'production',
        });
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
        if (!payload.customer?.name?.trim() || !payload.customer?.phone?.trim()) {
          return json({ error: 'Name and phone / WhatsApp number are required' }, 400);
        }

        const store = await loadPublicStoreData(env.DB);
        if (store.settings.catalogOnlyMode) {
          return json(
            {
              error:
                'Online ordering is currently disabled — the storefront is in Catalogue-Only Mode.',
              code: 'CATALOG_ONLY_MODE',
            },
            403,
          );
        }
        const prodMap = new Map(store.products.map((p) => [p.id, p]));
        const subMap = new Map(store.subcategories.map((s) => [s.id, s]));
        const allBuilders = getBoxBuilders(store.settings);
        const pkgMap = new Map(store.packagingOptions.map((p) => [p.id, p]));
        const zoneMap = new Map(store.deliveryZones.map((z) => [z.id, z]));

        const verifiedItems: CartItem[] = [];
        let totalWeightGrams = 0;
        let itemsSubtotalUsd = 0;

        for (const raw of payload.items) {
          if (raw.type === 'custom_box') {
            const targetGrams = Math.round(Number(raw.targetWeightGrams || 0));
            if (!ALLOWED_BOX_WEIGHTS_GRAMS.has(targetGrams)) {
              return json({ error: 'Allowed box sizes are 0.5 kg, 1 kg, 1.5 kg, and 2 kg' }, 400);
            }

            // SIMPLIFIED ASSORTMENT MODE: Box Builder + Box Size + (Optional Chocolate Type) + Up to 7/12/15/18 Flavors
            if (raw.builderMode === 'simplified_flavors') {
              const maxFlavors = getMaxFlavorsForBoxGrams(targetGrams);
              const rawFlavors = Array.isArray(raw.flavors) ? raw.flavors : [];
              const seenIds = new Set<string>();
              const matchedProds: Product[] = [];

              for (const f of rawFlavors) {
                if (seenIds.has(f.productId)) continue;
                const dbProd = prodMap.get(f.productId);
                if (
                  !dbProd ||
                  dbProd.sellingMode !== 'box_filling' ||
                  !dbProd.inStock ||
                  dbProd.status === 'inactive' ||
                  dbProd.status === 'out_of_stock'
                ) {
                  return json({ error: `Unavailable flavor: ${f.productId}` }, 400);
                }
                seenIds.add(dbProd.id);
                matchedProds.push(dbProd);
              }

              if (matchedProds.length === 0) {
                return json({ error: 'Please select at least 1 flavor for your box' }, 400);
              }
              if (matchedProds.length > maxFlavors) {
                return json(
                  {
                    error: `A ${targetGrams / 1000} kg box allows up to ${maxFlavors} flavors`,
                  },
                  400,
                );
              }

              // Resolve the assigned Box Builder (explicit or inferred from first flavor's subcategory)
              const firstSub = subMap.get(matchedProds[0].subcategoryId);
              const inferredBuilderId = firstSub
                ? resolveSubcategoryBoxBuilderId(firstSub, allBuilders)
                : allBuilders[0]?.id;
              const activeBuilder =
                allBuilders.find((b) => b.id === raw.boxBuilderId) ||
                allBuilders.find((b) => b.id === inferredBuilderId) ||
                allBuilders[0];

              const usesChocTier = activeBuilder ? activeBuilder.usesChocolateTypeTier : true;
              let chocOpt: ReturnType<typeof getChocolateTypeOption> | undefined;
              if (usesChocTier) {
                const chocId = raw.boxChocolateType;
                if (!chocId || !isValidChocolateTypeId(chocId)) {
                  return json({ error: 'Please select a valid chocolate type for your box' }, 400);
                }
                chocOpt = getChocolateTypeOption(chocId);
              }
              const selectedQualityTier = usesChocTier
                ? undefined
                : resolveBoxQualityTier(activeBuilder, raw.boxQualityTierId);

              const verifiedFlavors: CustomBoxOrderItem['flavors'] = matchedProds.map((dbProd) => ({
                productId: dbProd.id,
                nameSnapshot: dbProd.name,
                chocolateType: chocOpt?.id,
                chocolateTypeLabel: chocOpt?.name,
                defaultChocolateType: chocOpt?.id,
                isChocolateCustomized: false,
                pieces: 0,
                pieceWeightGrams: Math.max(1, Number(dbProd.pieceWeightGrams || 18)),
                grams: 0,
                unitPricePer100g: 0,
                imageUrl: dbProd.imageUrl,
              }));

              const boxContentsCost =
                usesChocTier && chocOpt
                  ? computeSimplifiedBoxPriceUsd(targetGrams, chocOpt.id, store.settings)
                  : computeSpecialtySimplifiedBoxPriceUsd(
                      targetGrams,
                      matchedProds,
                      activeBuilder || { usesChocolateTypeTier: false, fixedPricePerKg: undefined },
                      undefined,
                      selectedQualityTier?.id,
                    );
              const pkg = pkgMap.get(raw.packagingId) || store.packagingOptions[0];
              const pkgSurcharge = pkg?.surchargeUsd ?? 0;
              const computedSubtotalUsd = Math.round((boxContentsCost + pkgSurcharge) * 100) / 100;
              totalWeightGrams += targetGrams;
              itemsSubtotalUsd += computedSubtotalUsd;
              verifiedItems.push({
                type: 'custom_box',
                boxId: raw.boxId || `box-${crypto.randomUUID().slice(0, 8)}`,
                boxBuilderId: activeBuilder?.id,
                boxBuilderName: activeBuilder?.name,
                builderMode: 'simplified_flavors',
                isMshakkal: Boolean(raw.isMshakkal),
                boxChocolateType: chocOpt?.id,
                boxChocolateTypeLabel: chocOpt?.name,
                boxQualityTierId: selectedQualityTier?.id,
                boxQualityTierLabel: selectedQualityTier?.name,
                maxFlavorCount: maxFlavors,
                targetWeightGrams: targetGrams,
                actualWeightGrams: targetGrams,
                flavors: verifiedFlavors,
                packagingId: pkg?.id || 'pkg-standard',
                packagingNameSnapshot: pkg?.name,
                packagingSurchargeUsd: pkgSurcharge,
                isGift: Boolean(raw.isGift),
                giftMessage: raw.isGift ? raw.giftMessage?.trim() : undefined,
                computedSubtotalUsd,
              });
              continue;
            }

            const firstPwProd = (raw.flavors || []).length > 0 ? prodMap.get(raw.flavors[0].productId) : undefined;
            const firstPwSub = firstPwProd ? subMap.get(firstPwProd.subcategoryId) : undefined;
            const inferredPwBuilderId = firstPwSub
              ? resolveSubcategoryBoxBuilderId(firstPwSub, allBuilders)
              : undefined;
            const matchedBuilder =
              allBuilders.find((b) => b.id === raw.boxBuilderId) ||
              (inferredPwBuilderId ? allBuilders.find((b) => b.id === inferredPwBuilderId) : undefined);
            const matchedQualityTier = resolveBoxQualityTier(matchedBuilder, raw.boxQualityTierId);

            const verifiedFlavors: CustomBoxOrderItem['flavors'] = [];
            let filled = 0;
            let boxContentsCost = 0;
            let maxPieceWeight = 20;
            for (const f of raw.flavors || []) {
              const dbProd = prodMap.get(f.productId);
              if (
                !dbProd ||
                dbProd.sellingMode !== 'box_filling' ||
                !dbProd.inStock ||
                dbProd.status === 'inactive' ||
                dbProd.status === 'out_of_stock'
              ) {
                return json({ error: `Unavailable flavor: ${f.productId}` }, 400);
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
              const isCustomizable = supportsChocolateTypeSelection(dbProd);
              const defaultChocId = isCustomizable ? getDefaultChocolateType(dbProd) : undefined;
              const chocOpt =
                getChocolateTypeOption(f.chocolateType) ||
                (defaultChocId ? getChocolateTypeOption(defaultChocId) : undefined);
              const effectivePricePerKg = matchedQualityTier
                ? matchedQualityTier.pricePerKg
                : getEffectivePricePerKg(
                    dbProd,
                    store.settings,
                    chocOpt?.id,
                  );
              const unitPricePer100g = effectivePricePerKg / 10;
              filled += actualGrams;
              boxContentsCost += unitPricePer100g * (actualGrams / 100);
              verifiedFlavors.push({
                productId: dbProd.id,
                nameSnapshot: dbProd.name,
                chocolateType: chocOpt?.id as ChocolateTypeId | undefined,
                chocolateTypeLabel: chocOpt?.name,
                defaultChocolateType: defaultChocId,
                isChocolateCustomized: Boolean(
                  chocOpt?.id && defaultChocId && chocOpt.id !== defaultChocId,
                ),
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
              boxBuilderId: matchedBuilder?.id,
              boxBuilderName: matchedBuilder?.name,
              boxQualityTierId: matchedQualityTier?.id,
              boxQualityTierLabel: matchedQualityTier?.name,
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
        const useWhishAutoApi =
          paymentMethod === 'whish' &&
          isWhishApiConfigured(env) &&
          store.settings.showPrices &&
          internalEstimateTotalUsd > 0;
        const whishExternalNumericId = useWhishAutoApi
          ? Number(`${Date.now()}${Math.floor(100 + Math.random() * 899)}`)
          : undefined;
        const paymentStatus: PaymentStatus = useWhishAutoApi
          ? 'whish_pending_verification'
          : paymentMethod === 'whish' &&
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

        const sessionSecret = await getActiveSessionSecret(env);
        const signedInUser = await verifyUserSessionFromRequest(request, sessionSecret);

        const order: Order = {
          id: `PEY-${new Date().getFullYear()}-${orderSuffix}`,
          userId: signedInUser?.id,
          createdAt: new Date().toISOString(),
          status: 'new',
          placedWithPricesHidden: !store.settings.showPrices,
          fulfillmentMethod,
          paymentMethod,
          paymentStatus,
          whishExternalId: whishExternalNumericId ? String(whishExternalNumericId) : undefined,
          whishReference: paymentMethod === 'whish' ? payload.whishReference?.trim() || undefined : undefined,
          whishReceiptUrl: paymentMethod === 'whish' ? payload.whishReceiptUrl || undefined : undefined,
          packingToken: randomHex(12),
          totalWeightGrams,
          items: verifiedItems,
          deliveryZoneId: zone?.id,
          deliveryFeeUsd,
          internalEstimateTotalUsd,
          customer: {
            name: payload.customer.name.trim(),
            phone: payload.customer.phone.trim(),
            email: payload.customer.email?.trim() || undefined,
            area: payload.customer.area?.trim() || undefined,
            building: payload.customer.building?.trim() || undefined,
            floor: payload.customer.floor?.trim() || undefined,
            landmark: payload.customer.landmark?.trim() || undefined,
            mapsLink: payload.customer.mapsLink?.trim() || undefined,
            preferredDate: payload.customer.preferredDate || undefined,
            deliveryTimeSlot: payload.customer.deliveryTimeSlot?.trim() || undefined,
            isGiftRecipient: Boolean(payload.customer.isGiftRecipient),
            recipientName: payload.customer.isGiftRecipient
              ? payload.customer.recipientName?.trim() || undefined
              : undefined,
            recipientPhone: payload.customer.isGiftRecipient
              ? payload.customer.recipientPhone?.trim() || undefined
              : undefined,
            surpriseNoCall: Boolean(
              payload.customer.isGiftRecipient && payload.customer.surpriseNoCall,
            ),
            notes: payload.customer.notes?.trim() || undefined,
          },
        };

        let whishCollectUrl: string | undefined;
        if (useWhishAutoApi && whishExternalNumericId) {
          const whishSession = await createWhishCollectSession(
            env,
            url.origin,
            order,
            whishExternalNumericId,
          );
          whishCollectUrl = whishSession.collectUrl;
        }

        await env.DB.prepare(
          `INSERT INTO orders (
            id, created_at, status, placed_with_prices_hidden, fulfillment_method,
            payment_method, payment_status, whish_external_id, whish_reference, whish_receipt_url,
            packing_token, packing_json,
            total_weight_grams, items_json, delivery_zone_id, delivery_fee_usd,
            internal_estimate_total_usd, customer_json, user_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
          .bind(
            order.id,
            order.createdAt,
            order.status,
            order.placedWithPricesHidden ? 1 : 0,
            order.fulfillmentMethod,
            order.paymentMethod,
            order.paymentStatus,
            order.whishExternalId ?? null,
            order.whishReference ?? null,
            order.whishReceiptUrl ?? null,
            order.packingToken ?? null,
            null,
            order.totalWeightGrams,
            JSON.stringify(order.items),
            order.deliveryZoneId ?? null,
            order.deliveryFeeUsd,
            order.internalEstimateTotalUsd,
            JSON.stringify(order.customer),
            order.userId ?? null,
          )
          .run();

        console.log(
          JSON.stringify({
            event: 'order_created',
            orderId: order.id,
            paymentMethod: order.paymentMethod,
            whishAutoApi: useWhishAutoApi,
            weightGrams: order.totalWeightGrams,
            totalUsd: order.internalEstimateTotalUsd,
          }),
        );

        ctx.waitUntil(dispatchOrderEmails(env, order, store.settings));

        return json({ order, whishCollectUrl }, 201);
      }

      // ------------------------------------------------------------------
      // CUSTOMER ACCOUNTS, GOOGLE SSO & ORDER TRACKING
      // ------------------------------------------------------------------
      if (pathname === '/api/auth/me' && method === 'GET') {
        const secret = await getActiveSessionSecret(env);
        const session = await verifyUserSessionFromRequest(request, secret);
        const user = session ? await findUserById(env.DB, session.id) : null;
        return json({
          authenticated: Boolean(user),
          user,
          googleSsoEnabled: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
        });
      }

      if (pathname === '/api/auth/register' && method === 'POST') {
        const body = (await request.json()) as {
          email?: string;
          password?: string;
          name?: string;
          phone?: string;
        };
        const email = (body.email || '').trim().toLowerCase();
        const name = (body.name || '').trim();
        const password = body.password || '';
        if (!email.includes('@') || !name) {
          return json({ error: 'Name and valid email are required' }, 400);
        }
        if (password.length < 6) {
          return json({ error: 'Password must be at least 6 characters' }, 400);
        }
        const existing = await findUserByEmail(env.DB, email);
        if (existing) {
          return json({ error: 'An account with this email already exists' }, 409);
        }
        const id = `usr-${crypto.randomUUID().slice(0, 12)}`;
        const salt = randomHex(16);
        const passwordHash = await hashPassword(password, salt);
        const createdAt = new Date().toISOString();
        await env.DB.prepare(
          `INSERT INTO users (id, email, name, phone, provider, password_hash, password_salt, created_at)
           VALUES (?, ?, ?, ?, 'email', ?, ?, ?)`,
        )
          .bind(id, email, name, (body.phone || '').trim(), passwordHash, salt, createdAt)
          .run();

        const secret = await getActiveSessionSecret(env);
        const cookie = await createUserSessionCookie({ id, email, name }, secret, isHttps);
        return json(
          {
            ok: true,
            user: { id, email, name, phone: (body.phone || '').trim(), provider: 'email', createdAt },
          },
          201,
          { 'Set-Cookie': cookie },
        );
      }

      if (pathname === '/api/auth/login' && method === 'POST') {
        const body = (await request.json()) as { email?: string; password?: string };
        const email = (body.email || '').trim().toLowerCase();
        const password = body.password || '';
        const existing = await findUserByEmail(env.DB, email);
        if (!existing || !existing.passwordHash || !existing.passwordSalt) {
          return json({ error: 'Invalid email or password' }, 401);
        }
        const candidateHash = await hashPassword(password, existing.passwordSalt);
        if (!(await timingSafeEqualHex(candidateHash, existing.passwordHash))) {
          return json({ error: 'Invalid email or password' }, 401);
        }
        const secret = await getActiveSessionSecret(env);
        const cookie = await createUserSessionCookie(
          { id: existing.id, email: existing.email, name: existing.name },
          secret,
          isHttps,
        );
        return json(
          {
            ok: true,
            user: {
              id: existing.id,
              email: existing.email,
              name: existing.name,
              phone: existing.phone,
              avatarUrl: existing.avatarUrl,
              provider: existing.provider,
              createdAt: existing.createdAt,
            },
          },
          200,
          { 'Set-Cookie': cookie },
        );
      }

      if (pathname === '/api/auth/logout' && method === 'POST') {
        return json({ ok: true }, 200, { 'Set-Cookie': clearUserSessionCookie(isHttps) });
      }

      if (pathname === '/api/auth/google' && method === 'GET') {
        if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
          return Response.redirect(`${url.origin}/account?sso=not_configured`, 302);
        }
        const state = randomHex(16);
        const redirectUri = `${url.origin}/api/auth/google/callback`;
        const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
        authUrl.searchParams.set('client_id', env.GOOGLE_CLIENT_ID);
        authUrl.searchParams.set('redirect_uri', redirectUri);
        authUrl.searchParams.set('response_type', 'code');
        authUrl.searchParams.set('scope', 'openid email profile');
        authUrl.searchParams.set('state', state);
        authUrl.searchParams.set('prompt', 'select_account');
        return new Response(null, {
          status: 302,
          headers: {
            Location: authUrl.toString(),
            'Set-Cookie': createOAuthStateCookie(state, isHttps),
          },
        });
      }

      if (pathname === '/api/auth/google/callback' && method === 'GET') {
        if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
          return Response.redirect(`${url.origin}/account?sso=not_configured`, 302);
        }
        const code = url.searchParams.get('code') || '';
        const state = url.searchParams.get('state') || '';
        const expectedState = readOAuthStateCookie(request);
        if (!code || !state || !expectedState || !(await timingSafeEqualStrings(state, expectedState))) {
          return Response.redirect(`${url.origin}/account?sso=error`, 302);
        }

        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            code,
            client_id: env.GOOGLE_CLIENT_ID,
            client_secret: env.GOOGLE_CLIENT_SECRET,
            redirect_uri: `${url.origin}/api/auth/google/callback`,
            grant_type: 'authorization_code',
          }),
        });
        const tokenData = (await tokenRes.json().catch(() => ({}))) as { access_token?: string };
        if (!tokenRes.ok || !tokenData.access_token) {
          return Response.redirect(`${url.origin}/account?sso=error`, 302);
        }

        const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        });
        const profile = (await profileRes.json().catch(() => ({}))) as {
          sub?: string;
          email?: string;
          name?: string;
          picture?: string;
        };
        if (!profileRes.ok || !profile.email) {
          return Response.redirect(`${url.origin}/account?sso=error`, 302);
        }

        const email = profile.email.trim().toLowerCase();
        let existing = await findUserByEmail(env.DB, email);
        let userId = existing?.id;
        const userName = profile.name?.trim() || email.split('@')[0];

        if (!existing) {
          userId = `usr-${crypto.randomUUID().slice(0, 12)}`;
          await env.DB.prepare(
            `INSERT INTO users (id, email, name, avatar_url, provider, provider_sub, created_at)
             VALUES (?, ?, ?, ?, 'google', ?, ?)`,
          )
            .bind(userId, email, userName, profile.picture || '', profile.sub || '', new Date().toISOString())
            .run();
        } else if (profile.picture && !existing.avatarUrl) {
          await env.DB.prepare('UPDATE users SET avatar_url = ? WHERE id = ?')
            .bind(profile.picture, existing.id)
            .run();
        }

        const secret = await getActiveSessionSecret(env);
        const userCookie = await createUserSessionCookie(
          { id: userId!, email, name: existing?.name || userName },
          secret,
          isHttps,
        );
        const headers = new Headers({ Location: `${url.origin}/account` });
        headers.append('Set-Cookie', userCookie);
        headers.append('Set-Cookie', clearOAuthStateCookie(isHttps));
        return new Response(null, { status: 302, headers });
      }

      if (pathname === '/api/orders/mine' && method === 'GET') {
        const secret = await getActiveSessionSecret(env);
        const session = await verifyUserSessionFromRequest(request, secret);
        if (!session) return json({ error: 'Sign in required' }, 401);
        const orders = await loadOrdersForUser(env.DB, session.id, session.email);
        return json({ orders });
      }

      if (pathname === '/api/orders/track' && method === 'GET') {
        const id = url.searchParams.get('id') || '';
        const phone = url.searchParams.get('phone') || '';
        if (!id.trim() || !phone.trim()) {
          return json({ error: 'Order ID and phone number are required' }, 400);
        }
        const order = await findOrderByIdAndPhone(env.DB, id, phone);
        if (!order) {
          return json({ error: 'No matching order found for that ID and phone number' }, 404);
        }
        return json({ order });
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
          const [store, orders, inquiries, notificationLogs, whatsappQuota] = await Promise.all([
            loadPublicStoreData(env.DB, true),
            loadAllOrders(env.DB),
            loadAllInquiries(env.DB),
            loadNotificationLogs(env.DB),
            getMonthlyWhatsappQuota(env.DB),
          ]);
          return json({
            ...store,
            orders,
            inquiries,
            notificationLogs,
            whatsappQuota,
            whishApiConfigured: isWhishApiConfigured(env),
            whishEnv: env.WHISH_ENV?.trim().toLowerCase() === 'sandbox' ? 'sandbox' : 'production',
          });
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
            `INSERT OR REPLACE INTO subcategories (id, category_id, name_en, name_ar, desc_en, desc_ar, default_selling_mode, box_builder_id, image_url, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
            .bind(
              s.id,
              s.categoryId,
              s.name.en,
              s.name.ar,
              s.description.en,
              s.description.ar,
              s.defaultSellingMode,
              s.defaultSellingMode === 'box_filling' ? s.boxBuilderId || null : null,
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
          const productStatus =
            p.status === 'inactive' || p.status === 'out_of_stock' || p.status === 'active'
              ? p.status
              : p.inStock
                ? 'active'
                : 'out_of_stock';
          const defaultChocType =
            p.defaultChocolateType && isValidChocolateTypeId(p.defaultChocolateType)
              ? p.defaultChocolateType
              : null;
          // Auto-sync price_per_kg from chocolate type pricing for chocolate-type pieces
          const currentStore = await loadPublicStoreData(env.DB, true);
          const resolvedPricePerKg =
            p.sellingMode === 'box_filling' && supportsChocolateTypeSelection(p)
              ? getEffectivePricePerKg(
                  { ...p, defaultChocolateType: defaultChocType || undefined },
                  currentStore.settings,
                )
              : p.pricePerKg ?? null;
          await env.DB.prepare(
            `INSERT OR REPLACE INTO products (
              id, category_id, subcategory_id, name_en, name_ar, desc_en, desc_ar,
              selling_mode, price_per_kg, piece_weight_grams, price_per_unit, unit_weight_grams,
              in_stock, product_status, default_chocolate_type, image_url, gallery_json, variants_json, sku_code
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
              resolvedPricePerKg,
              p.pieceWeightGrams ?? null,
              p.pricePerUnit ?? null,
              p.unitWeightGrams ?? null,
              productStatus === 'active' ? 1 : 0,
              productStatus,
              defaultChocType,
              p.imageUrl,
              p.gallery ? JSON.stringify(p.gallery) : null,
              p.variants ? JSON.stringify(p.variants) : null,
              p.skuCode ?? null,
            )
            .run();
          return json({ ok: true });
        }

        if (pathname === '/api/admin/products/bulk-status' && method === 'POST') {
          const body = (await request.json().catch(() => ({}))) as {
            ids?: unknown;
            status?: string;
          };
          if (body.status !== 'active' && body.status !== 'inactive') {
            return json({ error: 'status must be active or inactive' }, 400);
          }
          const ids = Array.isArray(body.ids)
            ? Array.from(
                new Set(
                  body.ids
                    .map((v) => String(v || '').trim())
                    .filter(Boolean),
                ),
              ).slice(0, 500)
            : [];
          if (ids.length === 0) {
            return json({ ok: true, updatedCount: 0 });
          }
          const inStockVal = body.status === 'active' ? 1 : 0;
          const statements: D1PreparedStatement[] = [];
          const CHUNK = 50;
          for (let i = 0; i < ids.length; i += CHUNK) {
            const slice = ids.slice(i, i + CHUNK);
            const placeholders = slice.map(() => '?').join(', ');
            statements.push(
              env.DB.prepare(
                `UPDATE products SET product_status = ?, in_stock = ? WHERE id IN (${placeholders})`,
              ).bind(body.status, inStockVal, ...slice),
            );
          }
          const results = await env.DB.batch(statements);
          const updatedCount = results.reduce((sum, r) => sum + (r.meta?.changes ?? 0), 0);
          return json({ ok: true, status: body.status, updatedCount });
        }

        if (pathname.startsWith('/api/admin/products/') && method === 'DELETE') {
          const id = decodeURIComponent(pathname.slice('/api/admin/products/'.length));
          await env.DB.prepare('DELETE FROM products WHERE id = ?').bind(id).run();
          return json({ ok: true });
        }

        const subStatusMatch = pathname.match(/^\/api\/admin\/subcategories\/([^/]+)\/status$/);
        if (subStatusMatch && method === 'POST') {
          const subcategoryId = decodeURIComponent(subStatusMatch[1]);
          const body = (await request.json().catch(() => ({}))) as { status?: string };
          if (body.status !== 'active' && body.status !== 'inactive') {
            return json({ error: 'status must be active or inactive' }, 400);
          }
          const inStockVal = body.status === 'active' ? 1 : 0;
          const res = await env.DB.prepare(
            'UPDATE products SET product_status = ?, in_stock = ? WHERE subcategory_id = ?',
          )
            .bind(body.status, inStockVal, subcategoryId)
            .run();
          return json({
            ok: true,
            subcategoryId,
            status: body.status,
            updatedCount: res.meta?.changes ?? 0,
          });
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

        const orderPackingLinkMatch = pathname.match(/^\/api\/admin\/orders\/([^/]+)\/packing-link$/);
        if (orderPackingLinkMatch && method === 'POST') {
          const orderId = decodeURIComponent(orderPackingLinkMatch[1]);
          const order = await findOrderById(env.DB, orderId);
          if (!order) return json({ error: 'Order not found' }, 404);
          let token = order.packingToken;
          if (!token) {
            token = randomHex(12);
            await env.DB.prepare('UPDATE orders SET packing_token = ? WHERE id = ?')
              .bind(token, order.id)
              .run();
          }
          return json({
            ok: true,
            token,
            url: `${url.origin}/pack/${encodeURIComponent(order.id)}/${encodeURIComponent(token)}`,
          });
        }

        const orderVerifyWhishMatch = pathname.match(/^\/api\/admin\/orders\/([^/]+)\/verify-whish$/);
        if (orderVerifyWhishMatch && method === 'POST') {
          const orderId = decodeURIComponent(orderVerifyWhishMatch[1]);
          const result = await reconcileWhishOrderPayment(env, url.origin, orderId);
          return json(
            {
              ok: result.ok,
              collectStatus: result.collectStatus,
              paymentStatus: result.paymentStatus,
              order: result.order,
              ...(result.ok
                ? {}
                : { error: `Whish verification returned status: ${result.collectStatus}` }),
            },
            result.ok ? 200 : 400,
          );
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
          return json(
            {
              error:
                'Direct WhatsApp Cloud API chat replies are disabled to preserve the 1,000 free monthly messages for automated staff order summaries. Reply directly via the free WhatsApp phone app.',
              code: 'CHAT_SEND_DISABLED',
            },
            403,
          );
        }

        if (pathname === '/api/admin/notifications/whatsapp-summary' && method === 'POST') {
          const result = await sendPeriodicStaffWhatsappSummary(env);
          const logs = await loadNotificationLogs(env.DB);
          return json({ ...result, notificationLogs: logs }, result.locked ? 429 : 200);
        }

        if (pathname === '/api/admin/notifications/eod-email' && method === 'POST') {
          const result = await sendEndOfDayEmailSummary(env);
          const logs = await loadNotificationLogs(env.DB);
          return json({ ...result, notificationLogs: logs });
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

  // Cloudflare Workers Hourly Cron: Periodic Staff WhatsApp Summaries + End-of-Day info@pyrano.com Email
  async scheduled(_controller: ScheduledController, env: WorkerEnv, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      (async () => {
        try {
          await ensureDatabaseReady(env.DB);
          const snap = await computeOperationalSnapshot(env.DB);
          const now = new Date();
          const beirutHour = (now.getUTCHours() + 2) % 24;

          const interval = Math.max(1, Math.min(12, snap.settings.whatsappSummaryIntervalHours ?? 4));
          if (
            snap.settings.whatsappSummaryEnabled !== false &&
            beirutHour >= 9 &&
            beirutHour <= 21 &&
            (beirutHour - 9) % interval === 0 &&
            (snap.pendingCount > 0 || snap.todayCount > 0)
          ) {
            await sendPeriodicStaffWhatsappSummary(env);
          }

          const eodHour = snap.settings.eodSummaryHourBeirut ?? 21;
          if (snap.settings.eodSummaryEnabled !== false && beirutHour === eodHour) {
            await sendEndOfDayEmailSummary(env);
          }
        } catch (err) {
          console.error(JSON.stringify({ event: 'cron_error', error: String(err) }));
        }
      })(),
    );
  },
};
