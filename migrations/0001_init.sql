-- Peyrano Chocolate Factory — Production D1 Relational Schema

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  desc_en TEXT DEFAULT '',
  desc_ar TEXT DEFAULT '',
  image_url TEXT DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS subcategories (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  desc_en TEXT DEFAULT '',
  desc_ar TEXT DEFAULT '',
  default_selling_mode TEXT NOT NULL DEFAULT 'box_filling',
  image_url TEXT DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS products (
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
);

CREATE INDEX IF NOT EXISTS idx_products_subcategory ON products(subcategory_id);
CREATE INDEX IF NOT EXISTS idx_products_mode ON products(selling_mode);

CREATE TABLE IF NOT EXISTS packaging_options (
  id TEXT PRIMARY KEY,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  desc_en TEXT DEFAULT '',
  desc_ar TEXT DEFAULT '',
  surcharge_usd REAL NOT NULL DEFAULT 0,
  image_url TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS delivery_zones (
  id TEXT PRIMARY KEY,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  areas_en TEXT DEFAULT '',
  areas_ar TEXT DEFAULT '',
  fee_usd REAL NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS store_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  settings_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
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
);

CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

CREATE TABLE IF NOT EXISTS contact_inquiries (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  topic TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT DEFAULT '',
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new'
);

CREATE TABLE IF NOT EXISTS media_blobs (
  id TEXT PRIMARY KEY,
  content_type TEXT NOT NULL,
  data_base64 TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_auth (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  session_secret TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS whatsapp_messages (
  id TEXT PRIMARY KEY,
  phone_normalized TEXT NOT NULL,
  order_id TEXT,
  direction TEXT NOT NULL,
  body TEXT NOT NULL,
  wa_message_id TEXT,
  delivery_mode TEXT NOT NULL DEFAULT 'cloud_api',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_wa_phone_created ON whatsapp_messages(phone_normalized, created_at ASC);

CREATE TABLE IF NOT EXISTS users (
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
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

CREATE TABLE IF NOT EXISTS notification_logs (
  id TEXT PRIMARY KEY,
  channel TEXT NOT NULL,
  kind TEXT NOT NULL,
  recipient TEXT NOT NULL,
  summary TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notif_created ON notification_logs(created_at DESC);
