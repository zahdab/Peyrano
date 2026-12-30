import {
  INITIAL_CATEGORIES,
  INITIAL_DELIVERY_ZONES,
  INITIAL_PACKAGING_OPTIONS,
  INITIAL_PRODUCTS,
  INITIAL_SETTINGS,
  INITIAL_SUBCATEGORIES,
  inferDefaultPieceWeightGrams,
} from '../src/data/seedData';
import type {
  Category,
  ChocolateTypeId,
  DeliveryZone,
  NotificationLogRecord,
  Order,
  OrderPackingProgress,
  OrderStatus,
  PackagingOption,
  PaymentStatus,
  Product,
  ProductStatus,
  StoreData,
  StoreSettings,
  Subcategory,
  UserAccount,
} from '../src/types';
import {
  DEFAULT_BOX_BUILDERS,
  DEFAULT_SUBCATEGORY_BUILDER_MAP,
} from '../src/utils/boxBuilders';
import { isValidChocolateTypeId } from '../src/utils/chocolateTypes';

export interface ContactInquiry {
  id: string;
  createdAt: string;
  topic: string;
  name: string;
  phone: string;
  email: string;
  message: string;
  status: 'new' | 'replied';
}

export interface AdminAuthRecord {
  email: string;
  passwordHash: string;
  passwordSalt: string;
  sessionSecret: string;
}

export interface WhatsappMessageRecord {
  id: string;
  phoneNormalized: string;
  orderId?: string;
  direction: 'inbound' | 'outbound';
  body: string;
  waMessageId?: string;
  deliveryMode: 'cloud_api' | 'manual_log';
  createdAt: string;
}

export interface WhatsappQuotaStatus {
  used: number;
  limit: number;
  remaining: number;
  locked: boolean;
  resetsAt: string;
}

export const WHATSAPP_MONTHLY_FREE_LIMIT = 1000;

export async function getMonthlyWhatsappQuota(
  db: D1Database,
  limit = WHATSAPP_MONTHLY_FREE_LIMIT,
): Promise<WhatsappQuotaStatus> {
  const now = new Date();
  const monthStartIso = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0),
  ).toISOString();
  const resetsAt = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0),
  ).toISOString();

  const row = await db
    .prepare(
      `SELECT COUNT(*) as c FROM whatsapp_messages
       WHERE direction = 'outbound' AND delivery_mode = 'cloud_api' AND created_at >= ?`,
    )
    .bind(monthStartIso)
    .first<{ c: number }>();

  const used = Number(row?.c ?? 0);
  const remaining = Math.max(0, limit - used);
  return {
    used,
    limit,
    remaining,
    locked: used >= limit,
    resetsAt,
  };
}

export function normalizePhoneDigits(raw: string): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) return digits.slice(2);
  // Normalize 8-digit Lebanese local numbers (e.g. 71455565 or 03512908) to 961...
  if (digits.length === 8 && /^(3|70|71|76|78|79|81|03)/.test(digits)) {
    return digits.startsWith('0') ? `961${digits.slice(1)}` : `961${digits}`;
  }
  if (digits.length === 7 && digits.startsWith('3')) {
    return `961${digits}`;
  }
  return digits;
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name_en TEXT NOT NULL,
    name_ar TEXT NOT NULL,
    desc_en TEXT DEFAULT '',
    desc_ar TEXT DEFAULT '',
    image_url TEXT DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS subcategories (
    id TEXT PRIMARY KEY,
    category_id TEXT NOT NULL,
    name_en TEXT NOT NULL,
    name_ar TEXT NOT NULL,
    desc_en TEXT DEFAULT '',
    desc_ar TEXT DEFAULT '',
    default_selling_mode TEXT NOT NULL DEFAULT 'box_filling',
    box_builder_id TEXT,
    image_url TEXT DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    category_id TEXT NOT NULL,
    subcategory_id TEXT NOT NULL,
    name_en TEXT NOT NULL,
    name_ar TEXT NOT NULL,
    desc_en TEXT DEFAULT '',
    desc_ar TEXT DEFAULT '',
    selling_mode TEXT NOT NULL DEFAULT 'box_filling',
    price_per_kg REAL,
    piece_weight_grams REAL,
    price_per_unit REAL,
    unit_weight_grams INTEGER,
    in_stock INTEGER NOT NULL DEFAULT 1,
    product_status TEXT NOT NULL DEFAULT 'active',
    default_chocolate_type TEXT,
    image_url TEXT DEFAULT '',
    gallery_json TEXT,
    variants_json TEXT,
    sku_code TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_products_subcategory ON products(subcategory_id)`,
  `CREATE TABLE IF NOT EXISTS packaging_options (
    id TEXT PRIMARY KEY,
    name_en TEXT NOT NULL,
    name_ar TEXT NOT NULL,
    desc_en TEXT DEFAULT '',
    desc_ar TEXT DEFAULT '',
    surcharge_usd REAL NOT NULL DEFAULT 0,
    image_url TEXT DEFAULT ''
  )`,
  `CREATE TABLE IF NOT EXISTS delivery_zones (
    id TEXT PRIMARY KEY,
    name_en TEXT NOT NULL,
    name_ar TEXT NOT NULL,
    areas_en TEXT DEFAULT '',
    areas_ar TEXT DEFAULT '',
    fee_usd REAL NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS store_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    settings_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    placed_with_prices_hidden INTEGER NOT NULL DEFAULT 0,
    fulfillment_method TEXT NOT NULL,
    payment_method TEXT NOT NULL DEFAULT 'cod',
    payment_status TEXT NOT NULL DEFAULT 'unpaid',
    whish_external_id TEXT,
    whish_reference TEXT,
    whish_receipt_url TEXT,
    packing_token TEXT,
    packing_json TEXT,
    total_weight_grams INTEGER NOT NULL,
    items_json TEXT NOT NULL,
    delivery_zone_id TEXT,
    delivery_fee_usd REAL NOT NULL DEFAULT 0,
    internal_estimate_total_usd REAL NOT NULL DEFAULT 0,
    customer_json TEXT NOT NULL,
    user_id TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS contact_inquiries (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    topic TEXT NOT NULL,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT DEFAULT '',
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new'
  )`,
  `CREATE TABLE IF NOT EXISTS media_blobs (
    id TEXT PRIMARY KEY,
    content_type TEXT NOT NULL,
    data_base64 TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS admin_auth (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    email TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    session_secret TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS whatsapp_messages (
    id TEXT PRIMARY KEY,
    phone_normalized TEXT NOT NULL,
    order_id TEXT,
    direction TEXT NOT NULL,
    body TEXT NOT NULL,
    wa_message_id TEXT,
    delivery_mode TEXT NOT NULL DEFAULT 'cloud_api',
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_wa_phone_created ON whatsapp_messages(phone_normalized, created_at ASC)`,
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    phone TEXT DEFAULT '',
    avatar_url TEXT DEFAULT '',
    provider TEXT NOT NULL DEFAULT 'email',
    provider_sub TEXT,
    password_hash TEXT,
    password_salt TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)`,
  `CREATE TABLE IF NOT EXISTS notification_logs (
    id TEXT PRIMARY KEY,
    channel TEXT NOT NULL,
    kind TEXT NOT NULL,
    recipient TEXT NOT NULL,
    summary TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_notif_created ON notification_logs(created_at DESC)`,
];

let readyPromise: Promise<void> | null = null;

export async function ensureDatabaseReady(db: D1Database): Promise<void> {
  if (!readyPromise) {
    readyPromise = (async () => {
      // Execute schema DDL idempotently
      await db.batch(SCHEMA_STATEMENTS.map((sql) => db.prepare(sql)));

      // Live auto-migrations for existing D1 databases
      for (const alterSql of [
        'ALTER TABLE subcategories ADD COLUMN box_builder_id TEXT',
        'ALTER TABLE products ADD COLUMN piece_weight_grams REAL',
        "ALTER TABLE products ADD COLUMN product_status TEXT NOT NULL DEFAULT 'active'",
        'ALTER TABLE products ADD COLUMN default_chocolate_type TEXT',
        'ALTER TABLE orders ADD COLUMN user_id TEXT',
        'ALTER TABLE orders ADD COLUMN whish_external_id TEXT',
        'ALTER TABLE orders ADD COLUMN packing_token TEXT',
        'ALTER TABLE orders ADD COLUMN packing_json TEXT',
      ]) {
        try {
          await db.prepare(alterSql).run();
        } catch {
          // Column already exists
        }
      }

      const settingsRow = await db
        .prepare('SELECT id FROM store_settings WHERE id = 1')
        .first<{ id: number }>();

      if (!settingsRow) {
        await seedCatalogToDatabase(db, false);
      }
    })().catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  return readyPromise;
}

export async function seedCatalogToDatabase(
  db: D1Database,
  wipeExisting = true,
): Promise<void> {
  if (wipeExisting) {
    await db.batch([
      db.prepare('DELETE FROM products'),
      db.prepare('DELETE FROM subcategories'),
      db.prepare('DELETE FROM categories'),
      db.prepare('DELETE FROM packaging_options'),
      db.prepare('DELETE FROM delivery_zones'),
      db.prepare('DELETE FROM store_settings'),
    ]);
  }

  const now = new Date().toISOString();
  const stmts: D1PreparedStatement[] = [];

  for (const c of INITIAL_CATEGORIES) {
    stmts.push(
      db
        .prepare(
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
        ),
    );
  }

  for (const s of INITIAL_SUBCATEGORIES) {
    const defaultBuilderId =
      s.defaultSellingMode === 'box_filling'
        ? s.boxBuilderId || DEFAULT_SUBCATEGORY_BUILDER_MAP[s.id] || 'builder-chocolate'
        : null;
    stmts.push(
      db
        .prepare(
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
          defaultBuilderId,
          s.imageUrl,
          s.sortOrder,
        ),
    );
  }

  for (const p of INITIAL_PACKAGING_OPTIONS) {
    stmts.push(
      db
        .prepare(
          `INSERT OR REPLACE INTO packaging_options (id, name_en, name_ar, desc_en, desc_ar, surcharge_usd, image_url)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          p.id,
          p.name.en,
          p.name.ar,
          p.description.en,
          p.description.ar,
          p.surchargeUsd,
          p.imageUrl,
        ),
    );
  }

  INITIAL_DELIVERY_ZONES.forEach((z, idx) => {
    stmts.push(
      db
        .prepare(
          `INSERT OR REPLACE INTO delivery_zones (id, name_en, name_ar, areas_en, areas_ar, fee_usd, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(z.id, z.name.en, z.name.ar, z.areas.en, z.areas.ar, z.feeUsd, idx + 1),
    );
  });

  stmts.push(
    db
      .prepare(
        `INSERT OR REPLACE INTO store_settings (id, settings_json, updated_at) VALUES (1, ?, ?)`,
      )
      .bind(JSON.stringify(INITIAL_SETTINGS), now),
  );

  await db.batch(stmts);

  // Batch products in chunks of 50 to stay well within D1 batch limits
  const chunkSize = 50;
  for (let i = 0; i < INITIAL_PRODUCTS.length; i += chunkSize) {
    const chunk = INITIAL_PRODUCTS.slice(i, i + chunkSize);
    await db.batch(
      chunk.map((p) =>
        db
          .prepare(
            `INSERT OR REPLACE INTO products (
              id, category_id, subcategory_id, name_en, name_ar, desc_en, desc_ar,
              selling_mode, price_per_kg, piece_weight_grams, price_per_unit, unit_weight_grams,
              in_stock, product_status, image_url, gallery_json, variants_json, sku_code
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
            p.status || (p.inStock ? 'active' : 'out_of_stock'),
            p.imageUrl,
            p.gallery ? JSON.stringify(p.gallery) : null,
            p.variants ? JSON.stringify(p.variants) : null,
            p.skuCode ?? null,
          ),
      ),
    );
  }
}

export async function loadPublicStoreData(
  db: D1Database,
  includeInactive = false,
): Promise<Omit<StoreData, 'orders'>> {
  const [cats, subs, prods, pkgs, zones, settingsRow] = await Promise.all([
    db.prepare('SELECT * FROM categories ORDER BY sort_order ASC').all<Record<string, unknown>>(),
    db.prepare('SELECT * FROM subcategories ORDER BY sort_order ASC').all<Record<string, unknown>>(),
    db.prepare('SELECT * FROM products').all<Record<string, unknown>>(),
    db.prepare('SELECT * FROM packaging_options').all<Record<string, unknown>>(),
    db.prepare('SELECT * FROM delivery_zones ORDER BY sort_order ASC').all<Record<string, unknown>>(),
    db.prepare('SELECT settings_json FROM store_settings WHERE id = 1').first<{ settings_json: string }>(),
  ]);

  const categories: Category[] = (cats.results || []).map((r) => ({
    id: String(r.id),
    name: { en: String(r.name_en || ''), ar: String(r.name_ar || '') },
    description:
      r.desc_en || r.desc_ar
        ? { en: String(r.desc_en || ''), ar: String(r.desc_ar || '') }
        : undefined,
    imageUrl: String(r.image_url || ''),
    sortOrder: Number(r.sort_order || 0),
  }));

  const subcategories: Subcategory[] = (subs.results || []).map((r) => {
    const id = String(r.id);
    const mode: Subcategory['defaultSellingMode'] =
      r.default_selling_mode === 'unit_bar' ? 'unit_bar' : 'box_filling';
    const rawBuilderId = r.box_builder_id ? String(r.box_builder_id) : undefined;
    return {
      id,
      categoryId: String(r.category_id),
      name: { en: String(r.name_en || ''), ar: String(r.name_ar || '') },
      description: { en: String(r.desc_en || ''), ar: String(r.desc_ar || '') },
      defaultSellingMode: mode,
      boxBuilderId:
        mode === 'box_filling'
          ? rawBuilderId || DEFAULT_SUBCATEGORY_BUILDER_MAP[id] || 'builder-chocolate'
          : undefined,
      imageUrl: String(r.image_url || ''),
      sortOrder: Number(r.sort_order || 0),
    };
  });

  const products: Product[] = (prods.results || [])
    .map((r) => {
      const sellingMode: Product['sellingMode'] =
        r.selling_mode === 'unit_bar' ? 'unit_bar' : 'box_filling';
      const subId = String(r.subcategory_id);
      const nameEn = String(r.name_en || '');
      const rawStatus = String(r.product_status || '');
      const status: ProductStatus =
        rawStatus === 'inactive' || rawStatus === 'out_of_stock' || rawStatus === 'active'
          ? rawStatus
          : Number(r.in_stock) === 1
            ? 'active'
            : 'out_of_stock';
      return {
        id: String(r.id),
        categoryId: String(r.category_id),
        subcategoryId: subId,
        name: { en: nameEn, ar: String(r.name_ar || '') },
        description: { en: String(r.desc_en || ''), ar: String(r.desc_ar || '') },
        sellingMode,
        pricePerKg: r.price_per_kg != null ? Number(r.price_per_kg) : undefined,
        pieceWeightGrams:
          sellingMode === 'box_filling'
            ? r.piece_weight_grams != null
              ? Number(r.piece_weight_grams)
              : inferDefaultPieceWeightGrams(subId, nameEn)
            : undefined,
        pricePerUnit: r.price_per_unit != null ? Number(r.price_per_unit) : undefined,
        unitWeightGrams: r.unit_weight_grams != null ? Number(r.unit_weight_grams) : undefined,
        inStock: status === 'active',
        status,
        defaultChocolateType:
          r.default_chocolate_type && isValidChocolateTypeId(String(r.default_chocolate_type))
            ? (String(r.default_chocolate_type) as ChocolateTypeId)
            : undefined,
        imageUrl: String(r.image_url || ''),
        gallery: r.gallery_json ? (JSON.parse(String(r.gallery_json)) as string[]) : undefined,
        variants: r.variants_json ? (JSON.parse(String(r.variants_json)) as string[]) : undefined,
        skuCode: r.sku_code ? String(r.sku_code) : undefined,
      };
    })
    .filter((p) => includeInactive || p.status !== 'inactive');

  const packagingOptions: PackagingOption[] = (pkgs.results || []).map((r) => ({
    id: String(r.id),
    name: { en: String(r.name_en || ''), ar: String(r.name_ar || '') },
    description: { en: String(r.desc_en || ''), ar: String(r.desc_ar || '') },
    surchargeUsd: Number(r.surcharge_usd || 0),
    imageUrl: String(r.image_url || ''),
  }));

  const deliveryZones: DeliveryZone[] = (zones.results || []).map((r) => ({
    id: String(r.id),
    name: { en: String(r.name_en || ''), ar: String(r.name_ar || '') },
    areas: { en: String(r.areas_en || ''), ar: String(r.areas_ar || '') },
    feeUsd: Number(r.fee_usd || 0),
  }));

  const parsedSettings = settingsRow
    ? (JSON.parse(settingsRow.settings_json) as Partial<StoreSettings>)
    : null;

  const normalizeLegacyAdminEmail = (val?: string) =>
    val &&
    val.trim().toLowerCase() !== 'info@pyrano.com' &&
    val.trim().toLowerCase() !== 'peyrano.orders@gmail.com'
      ? val.trim()
      : INITIAL_SETTINGS.adminEmail;

  const normalizeLegacyNotificationEmail = (val?: string) =>
    val && val.trim().toLowerCase() !== 'info@pyrano.com'
      ? val.trim()
      : INITIAL_SETTINGS.notificationEmail!;

  const settings: StoreSettings = parsedSettings
    ? {
        ...INITIAL_SETTINGS,
        ...parsedSettings,
        adminEmail: normalizeLegacyAdminEmail(parsedSettings.adminEmail),
        notificationEmail: normalizeLegacyNotificationEmail(parsedSettings.notificationEmail),
        boxBuilders:
          Array.isArray(parsedSettings.boxBuilders) && parsedSettings.boxBuilders.length > 0
            ? parsedSettings.boxBuilders
            : DEFAULT_BOX_BUILDERS,
        chocolateTypePrices: {
          ...INITIAL_SETTINGS.chocolateTypePrices!,
          ...(parsedSettings.chocolateTypePrices || {}),
        },
        siteMedia: {
          ...INITIAL_SETTINGS.siteMedia,
          ...(parsedSettings.siteMedia || {}),
        },
      }
    : INITIAL_SETTINGS;

  return { categories, subcategories, products, packagingOptions, deliveryZones, settings };
}

export async function loadAllOrders(db: D1Database): Promise<Order[]> {
  const res = await db
    .prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT 1000')
    .all<Record<string, unknown>>();
  return (res.results || []).map(mapOrderRow);
}

function mapOrderRow(r: Record<string, unknown>): Order {
  let packing: OrderPackingProgress | undefined;
  if (r.packing_json) {
    try {
      packing = JSON.parse(String(r.packing_json)) as OrderPackingProgress;
    } catch {
      packing = undefined;
    }
  }
  return {
    id: String(r.id),
    userId: r.user_id ? String(r.user_id) : undefined,
    createdAt: String(r.created_at),
    status: String(r.status) as OrderStatus,
    placedWithPricesHidden: Number(r.placed_with_prices_hidden) === 1,
    fulfillmentMethod: r.fulfillment_method === 'pickup' ? 'pickup' : 'delivery',
    paymentMethod: r.payment_method === 'whish' ? 'whish' : 'cod',
    paymentStatus: String(r.payment_status) as PaymentStatus,
    whishExternalId: r.whish_external_id ? String(r.whish_external_id) : undefined,
    whishReference: r.whish_reference ? String(r.whish_reference) : undefined,
    whishReceiptUrl: r.whish_receipt_url ? String(r.whish_receipt_url) : undefined,
    packingToken: r.packing_token ? String(r.packing_token) : undefined,
    packing,
    totalWeightGrams: Number(r.total_weight_grams || 0),
    items: JSON.parse(String(r.items_json || '[]')),
    deliveryZoneId: r.delivery_zone_id ? String(r.delivery_zone_id) : undefined,
    deliveryFeeUsd: Number(r.delivery_fee_usd || 0),
    internalEstimateTotalUsd: Number(r.internal_estimate_total_usd || 0),
    customer: JSON.parse(String(r.customer_json || '{}')),
  };
}

export async function loadOrdersForUser(
  db: D1Database,
  userId: string,
  email: string,
): Promise<Order[]> {
  const all = await loadAllOrders(db);
  const normEmail = email.trim().toLowerCase();
  return all.filter(
    (o) =>
      o.userId === userId ||
      (normEmail && (o.customer.email || '').trim().toLowerCase() === normEmail),
  );
}

export async function findOrderById(db: D1Database, orderId: string): Promise<Order | null> {
  const row = await db
    .prepare('SELECT * FROM orders WHERE UPPER(id) = UPPER(?)')
    .bind(orderId.trim())
    .first<Record<string, unknown>>();
  if (!row) return null;
  return mapOrderRow(row);
}

export async function findOrderByIdAndPhone(
  db: D1Database,
  orderId: string,
  phone: string,
): Promise<Order | null> {
  const row = await db
    .prepare('SELECT * FROM orders WHERE UPPER(id) = UPPER(?)')
    .bind(orderId.trim())
    .first<Record<string, unknown>>();
  if (!row) return null;
  const order = mapOrderRow(row);
  const a = normalizePhoneDigits(order.customer.phone);
  const b = normalizePhoneDigits(phone);
  if (!a || !b || (a !== b && !a.endsWith(b.slice(-7)) && !b.endsWith(a.slice(-7)))) {
    return null;
  }
  return order;
}

export async function findUserByEmail(
  db: D1Database,
  email: string,
): Promise<(UserAccount & { passwordHash?: string; passwordSalt?: string }) | null> {
  const row = await db
    .prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)')
    .bind(email.trim())
    .first<Record<string, unknown>>();
  if (!row) return null;
  return {
    id: String(row.id),
    email: String(row.email),
    name: String(row.name),
    phone: row.phone ? String(row.phone) : undefined,
    avatarUrl: row.avatar_url ? String(row.avatar_url) : undefined,
    provider: row.provider === 'google' ? 'google' : 'email',
    createdAt: String(row.created_at),
    passwordHash: row.password_hash ? String(row.password_hash) : undefined,
    passwordSalt: row.password_salt ? String(row.password_salt) : undefined,
  };
}

export async function findUserById(db: D1Database, id: string): Promise<UserAccount | null> {
  const row = await db
    .prepare('SELECT id, email, name, phone, avatar_url, provider, created_at FROM users WHERE id = ?')
    .bind(id)
    .first<Record<string, unknown>>();
  if (!row) return null;
  return {
    id: String(row.id),
    email: String(row.email),
    name: String(row.name),
    phone: row.phone ? String(row.phone) : undefined,
    avatarUrl: row.avatar_url ? String(row.avatar_url) : undefined,
    provider: row.provider === 'google' ? 'google' : 'email',
    createdAt: String(row.created_at),
  };
}

export async function saveNotificationLog(
  db: D1Database,
  entry: Omit<NotificationLogRecord, 'id' | 'createdAt'>,
): Promise<NotificationLogRecord> {
  const rec: NotificationLogRecord = {
    id: `ntf-${crypto.randomUUID().slice(0, 10)}`,
    ...entry,
    createdAt: new Date().toISOString(),
  };
  await db
    .prepare(
      `INSERT INTO notification_logs (id, channel, kind, recipient, summary, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(rec.id, rec.channel, rec.kind, rec.recipient, rec.summary, rec.status, rec.createdAt)
    .run();
  return rec;
}

export async function loadNotificationLogs(db: D1Database): Promise<NotificationLogRecord[]> {
  const res = await db
    .prepare('SELECT * FROM notification_logs ORDER BY created_at DESC LIMIT 60')
    .all<Record<string, unknown>>();
  return (res.results || []).map((r) => ({
    id: String(r.id),
    channel: r.channel === 'whatsapp' ? 'whatsapp' : 'email',
    kind:
      r.kind === 'eod_summary'
        ? 'eod_summary'
        : r.kind === 'order_alert'
          ? 'order_alert'
          : r.kind === 'packing_completed'
            ? 'packing_completed'
            : 'periodic_summary',
    recipient: String(r.recipient || ''),
    summary: String(r.summary || ''),
    status:
      r.status === 'sent' || r.status === 'locked' || r.status === 'failed'
        ? r.status
        : 'logged',
    createdAt: String(r.created_at),
  }));
}

export async function loadAllInquiries(db: D1Database): Promise<ContactInquiry[]> {
  const res = await db
    .prepare('SELECT * FROM contact_inquiries ORDER BY created_at DESC LIMIT 200')
    .all<Record<string, unknown>>();
  return (res.results || []).map((r) => ({
    id: String(r.id),
    createdAt: String(r.created_at),
    topic: String(r.topic),
    name: String(r.name),
    phone: String(r.phone),
    email: String(r.email || ''),
    message: String(r.message),
    status: r.status === 'replied' ? 'replied' : 'new',
  }));
}

export async function getAdminAuthRecord(db: D1Database): Promise<AdminAuthRecord | null> {
  const row = await db
    .prepare('SELECT email, password_hash, password_salt, session_secret FROM admin_auth WHERE id = 1')
    .first<Record<string, unknown>>();
  if (!row) return null;
  return {
    email: String(row.email),
    passwordHash: String(row.password_hash),
    passwordSalt: String(row.password_salt),
    sessionSecret: String(row.session_secret),
  };
}

export async function loadWhatsappHistoryByPhone(
  db: D1Database,
  rawPhone: string,
): Promise<WhatsappMessageRecord[]> {
  const norm = normalizePhoneDigits(rawPhone);
  if (!norm) return [];
  const res = await db
    .prepare(
      'SELECT * FROM whatsapp_messages WHERE phone_normalized = ? ORDER BY created_at ASC LIMIT 200',
    )
    .bind(norm)
    .all<Record<string, unknown>>();
  return (res.results || []).map((r) => ({
    id: String(r.id),
    phoneNormalized: String(r.phone_normalized),
    orderId: r.order_id ? String(r.order_id) : undefined,
    direction: r.direction === 'inbound' ? 'inbound' : 'outbound',
    body: String(r.body || ''),
    waMessageId: r.wa_message_id ? String(r.wa_message_id) : undefined,
    deliveryMode: r.delivery_mode === 'manual_log' ? 'manual_log' : 'cloud_api',
    createdAt: String(r.created_at),
  }));
}

export async function saveWhatsappMessage(
  db: D1Database,
  msg: Omit<WhatsappMessageRecord, 'id' | 'createdAt'> & { createdAt?: string },
): Promise<WhatsappMessageRecord> {
  const rec: WhatsappMessageRecord = {
    id: `wa-${crypto.randomUUID().slice(0, 12)}`,
    phoneNormalized: normalizePhoneDigits(msg.phoneNormalized),
    orderId: msg.orderId,
    direction: msg.direction,
    body: msg.body,
    waMessageId: msg.waMessageId,
    deliveryMode: msg.deliveryMode,
    createdAt: msg.createdAt || new Date().toISOString(),
  };
  await db
    .prepare(
      `INSERT INTO whatsapp_messages (
        id, phone_normalized, order_id, direction, body, wa_message_id, delivery_mode, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      rec.id,
      rec.phoneNormalized,
      rec.orderId ?? null,
      rec.direction,
      rec.body,
      rec.waMessageId ?? null,
      rec.deliveryMode,
      rec.createdAt,
    )
    .run();
  return rec;
}
