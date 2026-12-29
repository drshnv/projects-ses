import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { BRANDS, PRODUCTS, ARTICLES, SIZE_TABLE } from './seed-data.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'stride.db');

fs.mkdirSync(DATA_DIR, { recursive: true });

if (process.argv.includes('--reset') && fs.existsSync(DB_PATH)) {
  fs.unlinkSync(DB_PATH);
  for (const suffix of ['-wal', '-shm']) {
    if (fs.existsSync(DB_PATH + suffix)) fs.unlinkSync(DB_PATH + suffix);
  }
  console.log('Reset existing database:', DB_PATH);
}

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, keyHex] = stored.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS brands (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      country TEXT,
      founded INTEGER,
      tagline TEXT,
      description TEXT,
      accent_color TEXT DEFAULT '#0A0A0A',
      logo_text TEXT,
      category_focus TEXT
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      sku TEXT UNIQUE NOT NULL,
      brand_id INTEGER NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      gender TEXT DEFAULT 'Unisex',
      price REAL NOT NULL,
      compare_price REAL,
      rating REAL DEFAULT 4.8,
      review_count INTEGER DEFAULT 0,
      badge TEXT,
      release_date TEXT,
      colorway TEXT,
      primary_hex TEXT DEFAULT '#EAEAEA',
      secondary_hex TEXT DEFAULT '#FFFFFF',
      accent_hex TEXT DEFAULT '#D8FF2A',
      outsole_hex TEXT DEFAULT '#141414',
      shoe_style TEXT DEFAULT 'runner',
      weight_g INTEGER DEFAULT 320,
      cushioning TEXT,
      upper_material TEXT,
      drop_mm INTEGER DEFAULT 8,
      description TEXT,
      image_url TEXT,
      style_tags_json TEXT DEFAULT '[]',
      is_featured INTEGER DEFAULT 0,
      is_drop INTEGER DEFAULT 0,
      drop_at TEXT,
      stock_total INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS product_variants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      size_us TEXT NOT NULL,
      size_uk TEXT NOT NULL,
      size_eu TEXT NOT NULL,
      stock INTEGER DEFAULT 0,
      UNIQUE(product_id, size_us)
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT DEFAULT 'customer',
      phone TEXT DEFAULT '',
      address_json TEXT DEFAULT '{}',
      email_verified INTEGER DEFAULT 0,
      two_fa_enabled INTEGER DEFAULT 1,
      last_login_at TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS otp_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      pending_token TEXT UNIQUE NOT NULL,
      purpose TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      attempts INTEGER DEFAULT 0,
      used INTEGER DEFAULT 0,
      expires_at TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_key TEXT NOT NULL,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      size_us TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      UNIQUE(session_key, product_id, size_us)
    );

    CREATE TABLE IF NOT EXISTS wishlist_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_key TEXT NOT NULL,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      created_at TEXT DEFAULT (datetime('now')),
      UNIQUE(session_key, product_id)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT UNIQUE NOT NULL,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      session_key TEXT,
      email TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      shipping_json TEXT NOT NULL,
      payment_method TEXT DEFAULT 'card_demo',
      promo_code TEXT,
      subtotal REAL NOT NULL,
      discount REAL DEFAULT 0,
      shipping_fee REAL DEFAULT 0,
      tax REAL DEFAULT 0,
      total REAL NOT NULL,
      status TEXT DEFAULT 'CONFIRMED',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      brand_name TEXT NOT NULL,
      size_us TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit_price REAL NOT NULL,
      image_url TEXT,
      colorway TEXT
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      author_name TEXT NOT NULL,
      rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      verified INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS drop_alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      size_us TEXT DEFAULT '10',
      created_at TEXT DEFAULT (datetime('now')),
      UNIQUE(product_id, email)
    );

    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      topic TEXT DEFAULT 'General',
      message TEXT NOT NULL,
      status TEXT DEFAULT 'OPEN',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS promo_codes (
      code TEXT PRIMARY KEY,
      discount_type TEXT NOT NULL,
      value REAL NOT NULL,
      min_subtotal REAL DEFAULT 0,
      description TEXT,
      active INTEGER DEFAULT 1,
      usage_count INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS custom_designs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      session_key TEXT NOT NULL,
      name TEXT NOT NULL,
      silhouette TEXT DEFAULT 'runner',
      upper_hex TEXT NOT NULL,
      midsole_hex TEXT NOT NULL,
      accent_hex TEXT NOT NULL,
      outsole_hex TEXT NOT NULL,
      laces_hex TEXT NOT NULL,
      material TEXT DEFAULT 'mesh',
      finish TEXT DEFAULT 'matte',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS articles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      category TEXT,
      author TEXT,
      read_time TEXT,
      excerpt TEXT,
      body TEXT,
      image_url TEXT,
      published_at TEXT
    );

    CREATE TABLE IF NOT EXISTS email_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipient TEXT NOT NULL,
      subject TEXT NOT NULL,
      template TEXT DEFAULT 'generic',
      status TEXT NOT NULL,
      smtp_host TEXT,
      smtp_response TEXT,
      error_text TEXT,
      html_body TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_products_brand ON products(brand_id);
    CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
    CREATE INDEX IF NOT EXISTS idx_cart_session ON cart_items(session_key);
    CREATE INDEX IF NOT EXISTS idx_wishlist_session ON wishlist_items(session_key);
    CREATE INDEX IF NOT EXISTS idx_orders_email ON orders(email);
    CREATE INDEX IF NOT EXISTS idx_email_logs_created ON email_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_otp_pending ON otp_codes(pending_token);
  `);

  // Safe migration for existing databases missing new 2FA columns
  const cols = db.prepare('PRAGMA table_info(users)').all().map(c => c.name);
  if (!cols.includes('email_verified')) db.exec('ALTER TABLE users ADD COLUMN email_verified INTEGER DEFAULT 1');
  if (!cols.includes('two_fa_enabled')) db.exec('ALTER TABLE users ADD COLUMN two_fa_enabled INTEGER DEFAULT 0');
  if (!cols.includes('last_login_at')) db.exec('ALTER TABLE users ADD COLUMN last_login_at TEXT');

  // Safe migration for Razorpay payment references on orders
  const ordCols = db.prepare('PRAGMA table_info(orders)').all().map(c => c.name);
  if (!ordCols.includes('payment_ref')) db.exec('ALTER TABLE orders ADD COLUMN payment_ref TEXT');
  if (!ordCols.includes('currency_code')) db.exec("ALTER TABLE orders ADD COLUMN currency_code TEXT DEFAULT 'USD'");
}

function seedIfEmpty() {
  const existingBrands = db.prepare('SELECT COUNT(*) as c FROM brands').get().c;
  if (existingBrands > 0) return;

  const insertBrand = db.prepare(`
    INSERT INTO brands (slug, name, country, founded, tagline, description, accent_color, logo_text, category_focus)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const brandIds = {};
  for (const b of BRANDS) {
    const info = insertBrand.run(b.slug, b.name, b.country, b.founded, b.tagline, b.description, b.accent_color, b.logo_text, b.category_focus);
    brandIds[b.slug] = Number(info.lastInsertRowid);
  }

  const insertProduct = db.prepare(`
    INSERT INTO products (
      slug, sku, brand_id, name, category, gender, price, compare_price,
      rating, review_count, badge, release_date, colorway,
      primary_hex, secondary_hex, accent_hex, outsole_hex, shoe_style,
      weight_g, cushioning, upper_material, drop_mm, description,
      image_url, style_tags_json, is_featured, is_drop, drop_at, stock_total
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertVariant = db.prepare(`
    INSERT INTO product_variants (product_id, size_us, size_uk, size_eu, stock)
    VALUES (?, ?, ?, ?, ?)
  `);

  const insertReview = db.prepare(`
    INSERT INTO reviews (product_id, author_name, rating, title, body, verified)
    VALUES (?, ?, ?, ?, ?, 1)
  `);

  const seedReviews = [
    ['Alex K.', 5, 'Unreal in-hand finish', 'Colorway hits way harder under daylight than on screen. True to size and comfy right out the box for 10+ hours.'],
    ['Sienna M.', 5, 'Straight into daily rotation', 'Wore these straight off the flight — zero break-in, packaging came double-boxed with the STRIDE legit tag.'],
    ['Jaden R.', 4, 'Clean silhouette, crisp materials', 'Material quality is top-tier. Slight snugness with thick socks so size up half if you prefer extra toe room.']
  ];

  const productIds = {};
  PRODUCTS.forEach((p, idx) => {
    let stockTotal = 0;
    const variantRows = SIZE_TABLE.map((sz, sIdx) => {
      const stock = p.is_drop ? ((idx + sIdx) % 3 === 0 ? 4 : 2) : Math.max(0, ((idx * 7 + sIdx * 5) % 11) + 2);
      stockTotal += stock;
      return { ...sz, stock };
    });

    const info = insertProduct.run(
      p.slug, p.sku, brandIds[p.brand_slug], p.name, p.category, p.gender,
      p.price, p.compare_price, p.rating, p.review_count, p.badge, p.release_date,
      p.colorway, p.primary_hex, p.secondary_hex, p.accent_hex, p.outsole_hex,
      p.shoe_style, p.weight_g, p.cushioning, p.upper_material, p.drop_mm,
      p.description, p.image_url, JSON.stringify(p.style_tags || []),
      p.is_featured, p.is_drop, p.drop_at, stockTotal
    );
    const pid = Number(info.lastInsertRowid);
    productIds[p.slug] = pid;

    for (const vr of variantRows) {
      insertVariant.run(pid, vr.us, vr.uk, vr.eu, vr.stock);
    }

    const r1 = seedReviews[idx % seedReviews.length];
    const r2 = seedReviews[(idx + 1) % seedReviews.length];
    insertReview.run(pid, r1[0], r1[1], r1[2], r1[3]);
    insertReview.run(pid, r2[0], r2[1], r2[2], r2[3]);
  });

  // Users
  const insertUser = db.prepare(`
    INSERT INTO users (email, name, password_hash, role, phone, address_json)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const adminRes = insertUser.run(
    'admin@stride.local',
    'STRIDE Admin',
    hashPassword('admin123'),
    'admin',
    '+1 (555) 010-9900',
    JSON.stringify({ line1: '420 Mercer Street', city: 'New York', state: 'NY', zip: '10012', country: 'USA' })
  );
  const zoeRes = insertUser.run(
    'zoe@stride.local',
    'Zoe Nakamura',
    hashPassword('stride123'),
    'customer',
    '+1 (555) 239-4410',
    JSON.stringify({ line1: '88 Abbot Kinney Blvd', city: 'Los Angeles', state: 'CA', zip: '90291', country: 'USA' })
  );
  const zoeId = Number(zoeRes.lastInsertRowid);
  void adminRes;

  // Promo codes
  const insertPromo = db.prepare(`
    INSERT INTO promo_codes (code, discount_type, value, min_subtotal, description, active, usage_count)
    VALUES (?, ?, ?, ?, ?, 1, ?)
  `);
  insertPromo.run('STRIDE10', 'percent', 10, 0, '10% off your entire sneaker order', 42);
  insertPromo.run('DROP20', 'percent', 20, 200, '20% off orders $200+', 19);
  insertPromo.run('FIRST50', 'fixed', 50, 250, '$50 off archive grails $250+', 11);

  // Articles
  const insertArticle = db.prepare(`
    INSERT INTO articles (slug, title, category, author, read_time, excerpt, body, image_url, published_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const a of ARTICLES) {
    insertArticle.run(a.slug, a.title, a.category, a.author, a.read_time, a.excerpt, a.body, a.image_url, a.published_at);
  }

  // Sample Orders
  const insertOrder = db.prepare(`
    INSERT INTO orders (order_number, user_id, session_key, email, customer_name, shipping_json, payment_method, promo_code, subtotal, discount, shipping_fee, tax, total, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertOrderItem = db.prepare(`
    INSERT INTO order_items (order_id, product_id, product_name, brand_name, size_us, quantity, unit_price, image_url, colorway)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const o1 = insertOrder.run(
    'STR-2026-8410', zoeId, 'seed-zoe', 'zoe@stride.local', 'Zoe Nakamura',
    JSON.stringify({ line1: '88 Abbot Kinney Blvd', city: 'Los Angeles', state: 'CA', zip: '90291', country: 'USA' }),
    'card_demo', 'STRIDE10', 385, 38.5, 0, 27.72, 374.22, 'SHIPPED'
  );
  insertOrderItem.run(Number(o1.lastInsertRowid), productIds['nike-p6000-volt-chrome'], 'Air Volt P-6000 Chrome', 'Nike', '9', 1, 165, '/images/hero-runner.png', 'Metallic Silver / Acid Lime / Obsidian');
  insertOrderItem.run(Number(o1.lastInsertRowid), productIds['salomon-xt6-moss-ember'], 'XT-6 Gore-Tex "Moss Ember"', 'Salomon', '9', 1, 220, '/images/trail-gorp.png', 'Olive Moss / Phantom / Burnt Orange');

  const o2 = insertOrder.run(
    'STR-2026-8411', null, 'seed-guest', 'kai.chen@example.com', 'Kai Chen',
    JSON.stringify({ line1: '1908 Mission St', city: 'San Francisco', state: 'CA', zip: '94103', country: 'USA' }),
    'apple_pay_demo', null, 210, 0, 0, 16.80, 226.80, 'AUTHENTICATED'
  );
  insertOrderItem.run(Number(o2.lastInsertRowid), productIds['jordan-1-high-obsidian-bred'], 'Retro High OG "Bred Lab"', 'Jordan', '10.5', 1, 210, '/images/high-bred.png', 'Black / Varsity Crimson / Sail');

  // Sample Custom 3D Builds
  const insertDesign = db.prepare(`
    INSERT INTO custom_designs (user_id, session_key, name, silhouette, upper_hex, midsole_hex, accent_hex, outsole_hex, laces_hex, material, finish)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertDesign.run(zoeId, 'seed-zoe', 'Acid Tokyo Runner', 'runner', '#D4D6DC', '#F5F4EE', '#D8FF2A', '#111111', '#111111', 'mesh', 'metallic');
  insertDesign.run(zoeId, 'seed-zoe', 'Cobalt Archive High', 'high', '#1E3A8A', '#F3F1EA', '#FF3B1F', '#141414', '#FFFFFF', 'leather', 'matte');
  insertDesign.run(null, 'seed-guest', 'Moss Stealth Trail', 'trail', '#4D5540', '#1E1E20', '#EA580C', '#0A0A0A', '#EA580C', 'suede', 'matte');

  // Sample Newsletter + Drop Alerts
  db.prepare('INSERT INTO newsletter_subscribers (email) VALUES (?)').run('zoe@stride.local');
  db.prepare('INSERT INTO drop_alerts (product_id, email, size_us) VALUES (?, ?, ?)').run(productIds['asics-gel-kayano-14-cyber'], 'zoe@stride.local', '9');

  // Sample Email Log
  db.prepare(`
    INSERT INTO email_logs (recipient, subject, template, status, smtp_host, smtp_response, error_text, html_body)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'zoe@stride.local',
    'Order STR-2026-8410 Shipped — STRIDE Dispatch',
    'order_confirmation',
    'OUTBOX_PREVIEW',
    'unconfigured (MailBuster ready)',
    'Logged to SQLite Mail Outbox Inspector',
    null,
    `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;background:#0A0A0A;color:#F4F3EF;padding:28px;border-radius:16px;"><div style="font-weight:900;font-size:22px;letter-spacing:0.12em;">STRIDE <span style="color:#D8FF2A;">//</span></div><h2 style="margin:18px 0 6px;">Your grails are en route.</h2><p style="color:#B5B5B0;">Order <strong>STR-2026-8410</strong> passed our 5-point legit check and shipped via express courier.</p><div style="background:#171717;padding:14px;border-radius:10px;margin:16px 0;"><p style="margin:0;">Air Volt P-6000 Chrome (US 9) — $165</p><p style="margin:6px 0 0;">XT-6 Gore-Tex "Moss Ember" (US 9) — $220</p></div><p style="color:#D8FF2A;font-weight:700;">Total Paid: $374.22</p></div>`
  );

  // Default SMTP Settings (ready for MailBuster / Mailpit / Mailtrap)
  const insertSetting = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)');
  insertSetting.run('smtp_host', process.env.SMTP_HOST || 'smtp.gmail.com');
  insertSetting.run('smtp_port', process.env.SMTP_PORT || '465');
  insertSetting.run('smtp_secure', process.env.SMTP_SECURE || 'true');
  insertSetting.run('smtp_user', process.env.SMTP_USER || 'strideculture3@gmail.com');
  insertSetting.run('smtp_pass', process.env.SMTP_PASS || '');
  insertSetting.run('smtp_from', process.env.SMTP_FROM || 'STRIDE Culture <strideculture3@gmail.com>');
  insertSetting.run('store_notice', 'FREE EXPRESS SHIPPING $150+ · USE CODE STRIDE10 FOR 10% OFF');
  db.prepare("UPDATE users SET email_verified = 1, two_fa_enabled = 0 WHERE email IN ('admin@stride.local','zoe@stride.local')").run();
}

initSchema();
seedIfEmpty();

export function recalculateProductStock(productId) {
  const row = db.prepare('SELECT COALESCE(SUM(stock), 0) as total FROM product_variants WHERE product_id = ?').get(productId);
  db.prepare('UPDATE products SET stock_total = ? WHERE id = ?').run(row.total, productId);
  return row.total;
}

if (process.argv.includes('--reset')) {
  console.log('Seed complete. Brands:', db.prepare('SELECT COUNT(*) as c FROM brands').get().c, 'Products:', db.prepare('SELECT COUNT(*) as c FROM products').get().c);
}
