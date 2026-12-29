import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { db, hashPassword, verifyPassword, recalculateProductStock } from './db.js';
import { LOOKBOOK_ITEMS, COLLECTIONS, SIZE_TABLE } from './seed-data.js';
import {
  getSmtpConfig,
  saveSmtpConfig,
  provisionEtherealAccount,
  sendMail,
  buildOtpEmail,
  buildCustomBroadcastEmail,
  buildOrderConfirmationEmail,
  buildDropAlertEmail,
  buildCustomDesignEmail
} from './mailer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const THREE_DIR = path.join(ROOT, 'node_modules', 'three');

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '2mb' }));

// Cookie helpers
function parseCookies(header = '') {
  const out = {};
  header.split(';').forEach(part => {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      out[k] = v;
    }
  });
  return out;
}

app.use((req, res, next) => {
  const cookies = parseCookies(req.headers.cookie);
  let sid = cookies.stride_sid;
  if (!sid) {
    sid = crypto.randomBytes(18).toString('hex');
    res.cookie('stride_sid', sid, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 1000 * 60 * 60 * 24 * 60
    });
  }
  req.sessionKey = sid;

  req.user = null;
  const authToken = cookies.stride_auth;
  if (authToken) {
    const sess = db.prepare(`
      SELECT u.id, u.email, u.name, u.role, u.phone, u.address_json, u.email_verified, u.two_fa_enabled, u.created_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token = ? AND s.expires_at > datetime('now')
    `).get(authToken);
    if (sess) {
      req.user = {
        ...sess,
        email_verified: Boolean(sess.email_verified),
        two_fa_enabled: Boolean(sess.two_fa_enabled),
        address: safeJson(sess.address_json, {})
      };
    }
  }
  next();
});

function safeJson(str, fallback = null) {
  try {
    return str ? JSON.parse(str) : fallback;
  } catch {
    return fallback;
  }
}

function hydrateProduct(row) {
  if (!row) return null;
  return {
    ...row,
    style_tags: safeJson(row.style_tags_json, []),
    is_featured: Boolean(row.is_featured),
    is_drop: Boolean(row.is_drop)
  };
}

function getCartDetails(sessionKey, userId) {
  const rows = db.prepare(`
    SELECT c.id, c.product_id, c.size_us, c.quantity,
           p.slug, p.name, p.price, p.compare_price, p.image_url, p.colorway,
           p.primary_hex, p.secondary_hex, p.accent_hex, p.outsole_hex, p.shoe_style,
           b.name as brand_name, b.slug as brand_slug,
           v.stock as max_stock, v.size_eu, v.size_uk
    FROM cart_items c
    JOIN products p ON p.id = c.product_id
    JOIN brands b ON b.id = p.brand_id
    LEFT JOIN product_variants v ON v.product_id = c.product_id AND v.size_us = c.size_us
    WHERE c.session_key = ? OR (? IS NOT NULL AND c.user_id = ?)
    ORDER BY c.created_at DESC
  `).all(sessionKey, userId || null, userId || null);

  const subtotal = rows.reduce((sum, r) => sum + r.price * r.quantity, 0);
  const itemCount = rows.reduce((sum, r) => sum + r.quantity, 0);
  return { items: rows, subtotal: Number(subtotal.toFixed(2)), itemCount };
}

function calculatePromo(code, subtotal) {
  if (!code) return { valid: false, discount: 0, promo: null };
  const clean = String(code).trim().toUpperCase();
  const promo = db.prepare('SELECT * FROM promo_codes WHERE UPPER(code) = ? AND active = 1').get(clean);
  if (!promo) return { valid: false, error: 'Invalid or expired promo code.', discount: 0, promo: null };
  if (subtotal < promo.min_subtotal) {
    return { valid: false, error: `Minimum order $${promo.min_subtotal} USD required for ${promo.code}.`, discount: 0, promo: null };
  }
  let discount = promo.discount_type === 'percent' ? (subtotal * promo.value) / 100 : promo.value;
  discount = Math.min(discount, subtotal);
  return { valid: true, discount: Number(discount.toFixed(2)), promo };
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Forbidden' });
  }
  next();
}

// Static assets (including local Three.js vendor files)
if (fs.existsSync(THREE_DIR)) {
  app.use('/vendor/three', express.static(THREE_DIR));
}
app.use(express.static(PUBLIC_DIR));

// ==================== BOOTSTRAP ====================
app.get('/api/bootstrap', (req, res) => {
  const brands = db.prepare(`
    SELECT b.*, COUNT(p.id) as product_count
    FROM brands b
    LEFT JOIN products p ON p.brand_id = b.id
    GROUP BY b.id
    ORDER BY b.name ASC
  `).all();

  const categories = db.prepare(`
    SELECT category, COUNT(*) as count FROM products GROUP BY category ORDER BY count DESC
  `).all();

  const wishlistRows = db.prepare(`
    SELECT product_id FROM wishlist_items WHERE session_key = ? OR (? IS NOT NULL AND user_id = ?)
  `).all(req.sessionKey, req.user?.id || null, req.user?.id || null);

  const cart = getCartDetails(req.sessionKey, req.user?.id);
  const noticeRow = db.prepare('SELECT value FROM settings WHERE key = ?').get('store_notice');

  res.json({
    brands,
    categories,
    collections: COLLECTIONS,
    lookbook: LOOKBOOK_ITEMS,
    sizeTable: SIZE_TABLE,
    user: req.user,
    cartCount: cart.itemCount,
    wishlistIds: [...new Set(wishlistRows.map(w => w.product_id))],
    notice: noticeRow?.value || 'FREE STANDARD SHIPPING ON ALL ORDERS · USE CODE STRIDE10 FOR 10% OFF'
  });
});

// ==================== BRANDS ====================
app.get('/api/brands', (req, res) => {
  const brands = db.prepare(`
    SELECT b.*, COUNT(p.id) as product_count,
           MIN(p.price) as min_price, MAX(p.price) as max_price
    FROM brands b
    LEFT JOIN products p ON p.brand_id = b.id
    GROUP BY b.id
    ORDER BY b.name ASC
  `).all();
  res.json({ brands });
});

app.get('/api/brands/:slug', (req, res) => {
  const brand = db.prepare('SELECT * FROM brands WHERE slug = ?').get(req.params.slug);
  if (!brand) return res.status(404).json({ error: 'Brand not found' });
  const products = db.prepare(`
    SELECT p.*, b.name as brand_name, b.slug as brand_slug, b.accent_color as brand_accent
    FROM products p
    JOIN brands b ON b.id = p.brand_id
    WHERE b.id = ?
    ORDER BY p.is_featured DESC, p.rating DESC
  `).all(brand.id).map(hydrateProduct);
  res.json({ brand, products });
});

// ==================== PRODUCTS ====================
app.get('/api/products', (req, res) => {
  const {
    brand, category, gender, tag, q, minPrice, maxPrice, size,
    featured, drop, sale, inStock, sort = 'trending', limit = 60, offset = 0
  } = req.query;

  const where = [];
  const params = [];

  if (brand && brand !== 'all') {
    where.push('b.slug = ?');
    params.push(String(brand));
  }
  if (category && category !== 'all') {
    where.push('LOWER(p.category) = LOWER(?)');
    params.push(String(category));
  }
  if (gender && gender !== 'all') {
    where.push('(LOWER(p.gender) = LOWER(?) OR LOWER(p.gender) = \'unisex\')');
    params.push(String(gender));
  }
  if (tag) {
    where.push('LOWER(p.style_tags_json) LIKE ?');
    params.push(`%${String(tag).toLowerCase()}%`);
  }
  if (q) {
    const like = `%${String(q).trim().toLowerCase()}%`;
    where.push('(LOWER(p.name) LIKE ? OR LOWER(b.name) LIKE ? OR LOWER(p.colorway) LIKE ? OR LOWER(p.category) LIKE ? OR LOWER(p.description) LIKE ?)');
    params.push(like, like, like, like, like);
  }
  if (minPrice && Number.isFinite(Number(minPrice))) {
    where.push('p.price >= ?');
    params.push(Number(minPrice));
  }
  if (maxPrice && Number.isFinite(Number(maxPrice))) {
    where.push('p.price <= ?');
    params.push(Number(maxPrice));
  }
  if (size) {
    where.push('EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.size_us = ? AND v.stock > 0)');
    params.push(String(size));
  }
  if (featured === '1' || featured === 'true') where.push('p.is_featured = 1');
  if (drop === '1' || drop === 'true') where.push('p.is_drop = 1');
  if (sale === '1' || sale === 'true') where.push('p.compare_price IS NOT NULL AND p.compare_price > p.price');
  if (inStock === '1' || inStock === 'true') where.push('p.stock_total > 0');

  const sortMap = {
    trending: 'p.is_featured DESC, p.review_count DESC',
    newest: 'p.release_date DESC, p.id DESC',
    price_asc: 'p.price ASC',
    price_desc: 'p.price DESC',
    rating: 'p.rating DESC, p.review_count DESC'
  };
  const orderBy = sortMap[sort] || sortMap.trending;
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const total = db.prepare(`SELECT COUNT(*) as c FROM products p JOIN brands b ON b.id = p.brand_id ${whereSql}`).get(...params).c;

  const rows = db.prepare(`
    SELECT p.*, b.name as brand_name, b.slug as brand_slug, b.accent_color as brand_accent
    FROM products p
    JOIN brands b ON b.id = p.brand_id
    ${whereSql}
    ORDER BY ${orderBy}
    LIMIT ? OFFSET ?
  `).all(...params, Math.min(Number(limit) || 60, 100), Number(offset) || 0).map(hydrateProduct);

  res.json({ products: rows, total });
});

app.get('/api/products/:slug', (req, res) => {
  const row = db.prepare(`
    SELECT p.*, b.name as brand_name, b.slug as brand_slug, b.accent_color as brand_accent,
           b.tagline as brand_tagline, b.country as brand_country, b.founded as brand_founded
    FROM products p
    JOIN brands b ON b.id = p.brand_id
    WHERE p.slug = ?
  `).get(req.params.slug);
  if (!row) return res.status(404).json({ error: 'Product not found' });

  const product = hydrateProduct(row);
  const variants = db.prepare('SELECT * FROM product_variants WHERE product_id = ? ORDER BY CAST(size_us AS REAL) ASC').all(product.id);
  const reviews = db.prepare('SELECT * FROM reviews WHERE product_id = ? ORDER BY created_at DESC').all(product.id);
  const related = db.prepare(`
    SELECT p.*, b.name as brand_name, b.slug as brand_slug
    FROM products p
    JOIN brands b ON b.id = p.brand_id
    WHERE p.id != ? AND (p.brand_id = ? OR p.category = ?)
    ORDER BY p.is_featured DESC, RANDOM()
    LIMIT 4
  `).all(product.id, product.brand_id, product.category).map(hydrateProduct);

  res.json({ product, variants, reviews, related });
});

app.post('/api/products/:slug/reviews', (req, res) => {
  const product = db.prepare('SELECT id FROM products WHERE slug = ?').get(req.params.slug);
  if (!product) return res.status(404).json({ error: 'Product not found' });

  const { author_name, rating, title, body } = req.body || {};
  const r = Math.min(5, Math.max(1, Number(rating) || 5));
  if (!title?.trim() || !body?.trim()) {
    return res.status(400).json({ error: 'Please include both a headline and review text.' });
  }
  const name = (author_name || req.user?.name || 'Verified Sneakerhead').trim().slice(0, 60);

  db.prepare(`
    INSERT INTO reviews (product_id, user_id, author_name, rating, title, body, verified)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `).run(product.id, req.user?.id || null, name, r, title.trim().slice(0, 120), body.trim().slice(0, 1000));

  const agg = db.prepare('SELECT AVG(rating) as avg_r, COUNT(*) as cnt FROM reviews WHERE product_id = ?').get(product.id);
  db.prepare('UPDATE products SET rating = ?, review_count = ? WHERE id = ?').run(Number(agg.avg_r.toFixed(1)), agg.cnt, product.id);

  const reviews = db.prepare('SELECT * FROM reviews WHERE product_id = ? ORDER BY created_at DESC').all(product.id);
  res.json({ ok: true, rating: Number(agg.avg_r.toFixed(1)), review_count: agg.cnt, reviews });
});

// ==================== COMPARE ====================
app.get('/api/compare', (req, res) => {
  const raw = String(req.query.slugs || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 4);
  if (!raw.length) return res.json({ products: [] });
  const placeholders = raw.map(() => '?').join(',');
  const rows = db.prepare(`
    SELECT p.*, b.name as brand_name, b.slug as brand_slug
    FROM products p
    JOIN brands b ON b.id = p.brand_id
    WHERE p.slug IN (${placeholders})
  `).all(...raw).map(hydrateProduct);
  res.json({ products: rows });
});

// ==================== DROPS & ALERTS ====================
app.get('/api/drops', (req, res) => {
  const drops = db.prepare(`
    SELECT p.*, b.name as brand_name, b.slug as brand_slug,
           (SELECT COUNT(*) FROM drop_alerts da WHERE da.product_id = p.id) as alert_count
    FROM products p
    JOIN brands b ON b.id = p.brand_id
    WHERE p.is_drop = 1
    ORDER BY p.drop_at ASC
  `).all().map(hydrateProduct);
  res.json({ drops });
});

app.post('/api/drops/alert', async (req, res) => {
  const { product_id, email, size_us = '10' } = req.body || {};
  if (!product_id || !email || !String(email).includes('@')) {
    return res.status(400).json({ error: 'Valid email and sneaker selection are required.' });
  }
  const product = db.prepare('SELECT p.*, b.name as brand_name FROM products p JOIN brands b ON b.id = p.brand_id WHERE p.id = ?').get(Number(product_id));
  if (!product) return res.status(404).json({ error: 'Drop product not found' });

  db.prepare(`
    INSERT INTO drop_alerts (product_id, email, size_us)
    VALUES (?, ?, ?)
    ON CONFLICT(product_id, email) DO UPDATE SET size_us = excluded.size_us
  `).run(product.id, String(email).trim().toLowerCase(), String(size_us));

  const mailResult = await sendMail({
    to: String(email).trim(),
    subject: `Drop Alert Locked: ${product.name} (US ${size_us})`,
    template: 'drop_alert',
    html: buildDropAlertEmail(product, size_us)
  });

  const count = db.prepare('SELECT COUNT(*) as c FROM drop_alerts WHERE product_id = ?').get(product.id).c;
  res.json({ ok: true, alert_count: count, mail: mailResult });
});

// ==================== WISHLIST ====================
app.get('/api/wishlist', (req, res) => {
  const items = db.prepare(`
    SELECT p.*, b.name as brand_name, b.slug as brand_slug, MAX(w.created_at) as saved_at
    FROM wishlist_items w
    JOIN products p ON p.id = w.product_id
    JOIN brands b ON b.id = p.brand_id
    WHERE w.session_key = ? OR (? IS NOT NULL AND w.user_id = ?)
    GROUP BY p.id
    ORDER BY saved_at DESC
  `).all(req.sessionKey, req.user?.id || null, req.user?.id || null).map(hydrateProduct);
  res.json({ items, totalValue: Number(items.reduce((s, x) => s + x.price, 0).toFixed(2)) });
});

app.post('/api/wishlist/toggle', (req, res) => {
  const productId = Number(req.body?.product_id);
  if (!productId) return res.status(400).json({ error: 'product_id required' });

  const existing = db.prepare(`
    SELECT id FROM wishlist_items WHERE product_id = ? AND (session_key = ? OR (? IS NOT NULL AND user_id = ?))
  `).get(productId, req.sessionKey, req.user?.id || null, req.user?.id || null);

  let saved;
  if (existing) {
    db.prepare('DELETE FROM wishlist_items WHERE id = ?').run(existing.id);
    saved = false;
  } else {
    db.prepare(`
      INSERT OR IGNORE INTO wishlist_items (session_key, user_id, product_id) VALUES (?, ?, ?)
    `).run(req.sessionKey, req.user?.id || null, productId);
    saved = true;
  }

  const ids = db.prepare(`
    SELECT DISTINCT product_id FROM wishlist_items WHERE session_key = ? OR (? IS NOT NULL AND user_id = ?)
  `).all(req.sessionKey, req.user?.id || null, req.user?.id || null).map(r => r.product_id);

  res.json({ ok: true, saved, wishlistIds: ids });
});

// ==================== CART ====================
app.get('/api/cart', (req, res) => {
  const cart = getCartDetails(req.sessionKey, req.user?.id);
  const promoCode = req.query.promo;
  const promoInfo = promoCode ? calculatePromo(promoCode, cart.subtotal) : { valid: false, discount: 0, promo: null };
  const afterDiscount = Math.max(0, cart.subtotal - promoInfo.discount);
  const shippingFee = 0;
  const tax = Number((afterDiscount * 0.08).toFixed(2));
  const total = Number((afterDiscount + shippingFee + tax).toFixed(2));
  res.json({
    ...cart,
    promo: promoInfo.valid ? promoInfo.promo : null,
    promoError: promoCode && !promoInfo.valid ? promoInfo.error : null,
    discount: promoInfo.discount,
    shippingFee,
    tax,
    total
  });
});

app.post('/api/cart', (req, res) => {
  const productId = Number(req.body?.product_id);
  const sizeUs = String(req.body?.size_us || '10');
  const quantity = Math.max(1, Math.min(10, Number(req.body?.quantity) || 1));

  const variant = db.prepare('SELECT * FROM product_variants WHERE product_id = ? AND size_us = ?').get(productId, sizeUs);
  if (!variant) return res.status(400).json({ error: 'Selected size is unavailable.' });
  if (variant.stock < 1) return res.status(400).json({ error: 'Selected size is sold out.' });

  const existing = db.prepare('SELECT id, quantity FROM cart_items WHERE session_key = ? AND product_id = ? AND size_us = ?').get(req.sessionKey, productId, sizeUs);
  if (existing) {
    const newQty = Math.min(variant.stock, existing.quantity + quantity);
    db.prepare('UPDATE cart_items SET quantity = ?, user_id = ? WHERE id = ?').run(newQty, req.user?.id || null, existing.id);
  } else {
    db.prepare(`
      INSERT INTO cart_items (session_key, user_id, product_id, size_us, quantity) VALUES (?, ?, ?, ?, ?)
    `).run(req.sessionKey, req.user?.id || null, productId, sizeUs, Math.min(variant.stock, quantity));
  }

  res.json({ ok: true, ...getCartDetails(req.sessionKey, req.user?.id) });
});

app.patch('/api/cart/:id', (req, res) => {
  const id = Number(req.params.id);
  const qty = Number(req.body?.quantity);
  if (!Number.isFinite(id) || !Number.isFinite(qty)) {
    return res.status(400).json({ error: 'Invalid cart update request.' });
  }
  const item = db.prepare(`
    SELECT c.id, c.product_id, c.size_us, v.stock
    FROM cart_items c
    LEFT JOIN product_variants v ON v.product_id = c.product_id AND v.size_us = c.size_us
    WHERE c.id = ? AND (c.session_key = ? OR (? IS NOT NULL AND c.user_id = ?))
  `).get(id, req.sessionKey, req.user?.id || null, req.user?.id || null);
  if (!item) return res.status(404).json({ error: 'Cart item not found.' });

  if (qty <= 0) {
    db.prepare('DELETE FROM cart_items WHERE id = ?').run(id);
  } else {
    const maxAllowed = Math.max(1, Math.min(10, Number(item.stock ?? 10)));
    const clamped = Math.min(maxAllowed, Math.floor(qty));
    db.prepare('UPDATE cart_items SET quantity = ? WHERE id = ?').run(clamped, id);
  }
  res.json({ ok: true, ...getCartDetails(req.sessionKey, req.user?.id) });
});

app.delete('/api/cart/:id', (req, res) => {
  db.prepare('DELETE FROM cart_items WHERE id = ? AND (session_key = ? OR (? IS NOT NULL AND user_id = ?))')
    .run(Number(req.params.id), req.sessionKey, req.user?.id || null, req.user?.id || null);
  res.json({ ok: true, ...getCartDetails(req.sessionKey, req.user?.id) });
});

app.post('/api/cart/promo', (req, res) => {
  const cart = getCartDetails(req.sessionKey, req.user?.id);
  const result = calculatePromo(req.body?.code, cart.subtotal);
  if (!result.valid) return res.status(400).json({ error: result.error });
  res.json({ ok: true, promo: result.promo, discount: result.discount });
});

// ==================== PAYMENTS (RAZORPAY) ====================
const CURRENCY_RATES = { USD: 1, INR: 84.5, EUR: 0.92, GBP: 0.79, JPY: 154 };

function getRazorpayCreds() {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  return { keyId, keySecret, enabled: Boolean(keyId && keySecret) };
}

function computeOrderTotals(req, promo_code, shipping_method = 'standard') {
  const cart = getCartDetails(req.sessionKey, req.user?.id);
  const promoInfo = promo_code ? calculatePromo(promo_code, cart.subtotal) : { valid: false, discount: 0, promo: null };
  const afterDiscount = Math.max(0, cart.subtotal - promoInfo.discount);
  const shippingFee = shipping_method === 'express' ? 24 : 0;
  const tax = Number((afterDiscount * 0.08).toFixed(2));
  const total = Number((afterDiscount + shippingFee + tax).toFixed(2));
  return { cart, promoInfo, shippingFee, tax, total };
}

async function finalizeOrder(req, { customer_name, email, phone, address, payment_method, payment_ref = null, currency_code = 'USD', promo_code, shipping_method = 'standard' }) {
  const { cart, promoInfo, shippingFee, tax, total } = computeOrderTotals(req, promo_code, shipping_method);
  if (!cart.items.length) throw new Error('Your bag is empty.');

  const orderNumber = `STR-2026-${Math.floor(1000 + Math.random() * 8999)}`;
  const orderRes = db.prepare(`
    INSERT INTO orders (
      order_number, user_id, session_key, email, customer_name, shipping_json,
      payment_method, payment_ref, currency_code, promo_code, subtotal, discount, shipping_fee, tax, total, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CONFIRMED')
  `).run(
    orderNumber,
    req.user?.id || null,
    req.sessionKey,
    email.trim().toLowerCase(),
    customer_name.trim(),
    JSON.stringify({ ...address, phone: phone || '' }),
    payment_method,
    payment_ref,
    currency_code,
    promoInfo.valid ? promoInfo.promo.code : null,
    cart.subtotal,
    promoInfo.discount,
    shippingFee,
    tax,
    total
  );
  const orderId = Number(orderRes.lastInsertRowid);

  const insertItem = db.prepare(`
    INSERT INTO order_items (order_id, product_id, product_name, brand_name, size_us, quantity, unit_price, image_url, colorway)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const orderItems = [];
  for (const it of cart.items) {
    insertItem.run(orderId, it.product_id, it.name, it.brand_name, it.size_us, it.quantity, it.price, it.image_url, it.colorway);
    db.prepare('UPDATE product_variants SET stock = MAX(0, stock - ?) WHERE product_id = ? AND size_us = ?')
      .run(it.quantity, it.product_id, it.size_us);
    recalculateProductStock(it.product_id);
    orderItems.push({ ...it, product_name: it.name, unit_price: it.price });
  }

  if (promoInfo.valid) {
    db.prepare('UPDATE promo_codes SET usage_count = usage_count + 1 WHERE code = ?').run(promoInfo.promo.code);
  }

  db.prepare('DELETE FROM cart_items WHERE session_key = ? OR (? IS NOT NULL AND user_id = ?)')
    .run(req.sessionKey, req.user?.id || null, req.user?.id || null);

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  const mailResult = await sendMail({
    to: email.trim(),
    subject: `Order Confirmed: ${orderNumber} — STRIDE Culture`,
    template: 'order_confirmation',
    html: buildOrderConfirmationEmail(order, orderItems)
  });

  return { order: { ...order, shipping: safeJson(order.shipping_json, {}), items: orderItems }, mail: mailResult };
}

app.get('/api/payments/config', (req, res) => {
  const { keyId, enabled } = getRazorpayCreds();
  const upiId = (process.env.UPI_ID || '').trim();
  res.json({
    razorpayEnabled: enabled,
    keyId: enabled ? keyId : null,
    mode: keyId.startsWith('rzp_live_') ? 'live' : 'test',
    upiId: upiId || null
  });
});

app.post('/api/payments/razorpay/order', async (req, res) => {
  const { keyId, keySecret, enabled } = getRazorpayCreds();
  if (!enabled) return res.status(400).json({ error: 'Razorpay keys are not configured yet on the server.' });

  const { promo_code, shipping_method = 'standard', currency = 'INR' } = req.body || {};
  const { cart, total } = computeOrderTotals(req, promo_code, shipping_method);
  if (!cart.items.length) return res.status(400).json({ error: 'Your bag is empty.' });

  const code = CURRENCY_RATES[currency] ? currency : 'INR';
  const converted = total * CURRENCY_RATES[code];
  // Razorpay expects amount in smallest currency unit (paise/cents; JPY is zero-decimal but Razorpay min unit is ×100 or integer)
  const amountSubunit = code === 'JPY' ? Math.round(converted) : Math.round(converted * 100);

  try {
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${auth}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        amount: Math.max(100, amountSubunit),
        currency: code,
        receipt: `STR-${Date.now()}`
      })
    });
    const data = await rzpRes.json().catch(() => ({}));
    if (!rzpRes.ok) {
      console.error('[RAZORPAY ORDER ERROR]', data);
      return res.status(502).json({ error: data.error?.description || 'Failed to create Razorpay order.' });
    }
    res.json({ ok: true, key_id: keyId, order_id: data.id, amount: data.amount, currency: data.currency });
  } catch (err) {
    console.error('[RAZORPAY ERROR]', err);
    res.status(502).json({ error: err.message || 'Razorpay connection failed.' });
  }
});

app.post('/api/payments/razorpay/verify', async (req, res) => {
  const { keySecret, enabled } = getRazorpayCreds();
  if (!enabled) return res.status(400).json({ error: 'Razorpay is not configured.' });

  const {
    razorpay_order_id, razorpay_payment_id, razorpay_signature,
    customer_name, email, phone, address, promo_code, shipping_method = 'standard', currency = 'INR'
  } = req.body || {};

  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return res.status(400).json({ error: 'Incomplete Razorpay payment verification payload.' });
  }
  if (!customer_name?.trim() || !email?.includes('@') || !address?.line1 || !address?.city) {
    return res.status(400).json({ error: 'Shipping details missing.' });
  }

  // Constant-time HMAC-SHA256 verification
  const expected = crypto.createHmac('sha256', keySecret)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');
  const sigBuf = Buffer.from(String(razorpay_signature));
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    console.error('[RAZORPAY SIGNATURE MISMATCH]', { razorpay_order_id, razorpay_payment_id });
    return res.status(400).json({ error: 'Payment signature verification failed.' });
  }

  try {
    const result = await finalizeOrder(req, {
      customer_name, email, phone, address,
      payment_method: 'razorpay',
      payment_ref: razorpay_payment_id,
      currency_code: CURRENCY_RATES[currency] ? currency : 'INR',
      promo_code, shipping_method
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ==================== CHECKOUT & ORDERS ====================
app.post('/api/checkout', async (req, res) => {
  const { customer_name, email, phone, address, payment_method = 'cod', payment_ref = null, promo_code, shipping_method = 'standard', currency = 'USD' } = req.body || {};
  if (!customer_name?.trim() || !email?.includes('@') || !address?.line1 || !address?.city) {
    return res.status(400).json({ error: 'Please complete your name, valid email, and shipping address.' });
  }
  try {
    const cleanRef = payment_ref
      ? String(payment_ref).trim().slice(0, 80)
      : (payment_method === 'cod' ? null : `STR-${payment_method.toUpperCase()}-${Math.floor(100000 + Math.random() * 899999)}`);
    const result = await finalizeOrder(req, {
      customer_name, email, phone, address, payment_method,
      payment_ref: cleanRef,
      currency_code: CURRENCY_RATES[currency] ? currency : 'USD',
      promo_code, shipping_method
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/orders', (req, res) => {
  const { order_number, email } = req.query;
  let orders = [];
  if (order_number && email) {
    orders = db.prepare('SELECT * FROM orders WHERE UPPER(order_number) = UPPER(?) AND LOWER(email) = LOWER(?)').all(String(order_number).trim(), String(email).trim());
  } else if (req.user) {
    orders = db.prepare('SELECT * FROM orders WHERE user_id = ? OR LOWER(email) = LOWER(?) ORDER BY created_at DESC').all(req.user.id, req.user.email);
  } else {
    orders = db.prepare('SELECT * FROM orders WHERE session_key = ? ORDER BY created_at DESC').all(req.sessionKey);
  }

  const enriched = orders.map(o => ({
    ...o,
    shipping: safeJson(o.shipping_json, {}),
    items: db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(o.id)
  }));
  res.json({ orders: enriched });
});

// ==================== AUTH ====================
function issueSession(res, userId) {
  const token = crypto.randomBytes(24).toString('hex');
  const expires = new Date(Date.now() + 1000 * 60 * 60 * 24 * 14).toISOString().replace('T', ' ').slice(0, 19);
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, userId, expires);
  res.cookie('stride_auth', token, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 1000 * 60 * 60 * 24 * 14
  });
}

function hashOtp(code) {
  return crypto.createHash('sha256').update(String(code) + (process.env.SESSION_SECRET || 'stride')).digest('hex');
}

async function createAndSendOtp(user, purpose = 'login_2fa') {
  const code = String(crypto.randomInt(100000, 999999));
  const pendingToken = crypto.randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString().replace('T', ' ').slice(0, 19);

  // Invalidate prior unused OTPs for same user & purpose
  db.prepare('UPDATE otp_codes SET used = 1 WHERE user_id = ? AND purpose = ? AND used = 0').run(user.id, purpose);
  db.prepare(`
    INSERT INTO otp_codes (user_id, pending_token, purpose, code_hash, expires_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(user.id, pendingToken, purpose, hashOtp(code), expiresAt);

  const mail = await sendMail({
    to: user.email,
    subject: purpose === 'signup_verify'
      ? `Your STRIDE Email Verification Code: ${code}`
      : `Your STRIDE 2-Step Login Code: ${code}`,
    template: purpose,
    preheader: `Use code ${code} within 10 minutes.`,
    html: buildOtpEmail({ name: user.name, code, purpose })
  });

  const cfgSmtp = getSmtpConfig();
  const hasLiveMailer = Boolean(cfgSmtp.brevoKey || (cfgSmtp.host && (!/gmail\.com/i.test(cfgSmtp.host) || cfgSmtp.pass)));
  const devMode = !hasLiveMailer && process.env.NODE_ENV !== 'production';
  return {
    pendingToken,
    mail,
    expiresIn: 600,
    devCode: devMode ? code : undefined
  };
}

function publicUser(row) {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    phone: row.phone || '',
    email_verified: Boolean(row.email_verified),
    two_fa_enabled: Boolean(row.two_fa_enabled),
    address: safeJson(row.address_json, {})
  };
}

app.post('/api/auth/register', async (req, res) => {
  const { name, email, password, enable_2fa = true } = req.body || {};
  if (!name?.trim() || !email?.includes('@') || String(password || '').length < 6) {
    return res.status(400).json({ error: 'Name, valid email, and password (6+ chars) required.' });
  }
  const cleanEmail = email.trim().toLowerCase();
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
  if (exists) return res.status(409).json({ error: 'An account with this email already exists.' });

  const info = db.prepare(`
    INSERT INTO users (email, name, password_hash, role, email_verified, two_fa_enabled)
    VALUES (?, ?, ?, 'customer', 0, ?)
  `).run(cleanEmail, name.trim(), hashPassword(password), enable_2fa ? 1 : 0);
  const userId = Number(info.lastInsertRowid);
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);

  const otp = await createAndSendOtp(userRow, 'signup_verify');
  res.json({
    ok: true,
    requires2FA: true,
    purpose: 'signup_verify',
    email: cleanEmail,
    pendingToken: otp.pendingToken,
    expiresIn: otp.expiresIn,
    mail: otp.mail,
    devCode: otp.devCode
  });
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body || {};
  const row = db.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)').get(String(email || '').trim());
  if (!row || !verifyPassword(String(password || ''), row.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  // Trigger email 2-step verification if enabled OR email not yet verified
  if (row.two_fa_enabled || !row.email_verified) {
    const purpose = !row.email_verified ? 'signup_verify' : 'login_2fa';
    const otp = await createAndSendOtp(row, purpose);
    return res.json({
      ok: true,
      requires2FA: true,
      purpose,
      email: row.email,
      pendingToken: otp.pendingToken,
      expiresIn: otp.expiresIn,
      mail: otp.mail,
      devCode: otp.devCode
    });
  }

  db.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").run(row.id);
  issueSession(res, row.id);
  res.json({ ok: true, requires2FA: false, user: publicUser(row) });
});

app.post('/api/auth/verify-otp', async (req, res) => {
  const { pendingToken, code } = req.body || {};
  const cleanCode = String(code || '').replace(/\D/g, '');
  if (!pendingToken || cleanCode.length !== 6) {
    return res.status(400).json({ error: 'Enter the full 6-digit verification code.' });
  }

  const record = db.prepare('SELECT * FROM otp_codes WHERE pending_token = ? AND used = 0').get(String(pendingToken));
  if (!record) return res.status(400).json({ error: 'Verification session expired or already used. Please retry.' });

  const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);
  if (record.expires_at < nowIso) {
    db.prepare('UPDATE otp_codes SET used = 1 WHERE id = ?').run(record.id);
    return res.status(400).json({ error: 'Code expired. Click Resend Code for a fresh one.' });
  }
  if (record.attempts >= 5) {
    db.prepare('UPDATE otp_codes SET used = 1 WHERE id = ?').run(record.id);
    return res.status(429).json({ error: 'Too many invalid attempts. Request a new code.' });
  }

  if (hashOtp(cleanCode) !== record.code_hash) {
    db.prepare('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?').run(record.id);
    return res.status(401).json({ error: `Incorrect code. ${4 - record.attempts} attempt(s) remaining.` });
  }

  db.prepare('UPDATE otp_codes SET used = 1 WHERE id = ?').run(record.id);
  db.prepare("UPDATE users SET email_verified = 1, last_login_at = datetime('now') WHERE id = ?").run(record.user_id);

  // Merge guest items into verified user
  db.prepare('UPDATE cart_items SET user_id = ? WHERE session_key = ?').run(record.user_id, req.sessionKey);
  db.prepare('UPDATE wishlist_items SET user_id = ? WHERE session_key = ?').run(record.user_id, req.sessionKey);
  db.prepare('UPDATE custom_designs SET user_id = ? WHERE session_key = ?').run(record.user_id, req.sessionKey);

  issueSession(res, record.user_id);
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(record.user_id);

  let welcomeMail = null;
  if (record.purpose === 'signup_verify') {
    welcomeMail = await sendMail({
      to: userRow.email,
      subject: 'Welcome to STRIDE — Email Verified ✓',
      template: 'welcome',
      html: `<div style="display:inline-block;background:#D8FF2A;color:#0A0A0C;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:800;margin-bottom:14px;">VERIFIED MEMBER</div><h1 style="margin:0 0 8px;">Your vault is live, ${userRow.name}.</h1><p style="color:#B4B4BC;">Email verified with 2-step security enabled. Use code <strong style="color:#D8FF2A;">STRIDE10</strong> for 10% off your first pickup.</p>`
    });
  }

  res.json({ ok: true, user: publicUser(userRow), mail: welcomeMail });
});

app.post('/api/auth/resend-otp', async (req, res) => {
  const { pendingToken } = req.body || {};
  const record = db.prepare('SELECT * FROM otp_codes WHERE pending_token = ? AND used = 0').get(String(pendingToken || ''));
  if (!record) return res.status(400).json({ error: 'Verification session expired. Please sign in again.' });
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(record.user_id);
  if (!userRow) return res.status(404).json({ error: 'User not found' });
  if (record.purpose === 'signup_verify' && userRow.email_verified) {
    return res.status(400).json({ error: 'Email is already verified. Please sign in.' });
  }

  const otp = await createAndSendOtp(userRow, record.purpose);
  res.json({ ok: true, pendingToken: otp.pendingToken, expiresIn: otp.expiresIn, mail: otp.mail, devCode: otp.devCode });
});

app.post('/api/auth/toggle-2fa', (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Sign in required' });
  const enabled = req.body?.enabled ? 1 : 0;
  db.prepare('UPDATE users SET two_fa_enabled = ? WHERE id = ?').run(enabled, req.user.id);
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({ ok: true, user: publicUser(updated) });
});

app.post('/api/auth/logout', (req, res) => {
  const cookies = parseCookies(req.headers.cookie);
  if (cookies.stride_auth) db.prepare('DELETE FROM sessions WHERE token = ?').run(cookies.stride_auth);
  res.clearCookie('stride_auth');
  res.json({ ok: true });
});

app.get('/api/auth/me', (req, res) => {
  res.json({ user: req.user });
});

app.patch('/api/auth/profile', (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Sign in required' });
  const { name, phone, address } = req.body || {};
  db.prepare('UPDATE users SET name = ?, phone = ?, address_json = ? WHERE id = ?')
    .run((name || req.user.name).trim(), (phone || '').trim(), JSON.stringify(address || req.user.address || {}), req.user.id);
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({ ok: true, user: publicUser(updated) });
});

// ==================== 3D CUSTOM DESIGNS ====================
app.get('/api/designs', (req, res) => {
  const designs = db.prepare(`
    SELECT * FROM custom_designs
    WHERE session_key = ? OR (? IS NOT NULL AND user_id = ?) OR session_key = 'seed-zoe'
    ORDER BY created_at DESC
    LIMIT 24
  `).all(req.sessionKey, req.user?.id || null, req.user?.id || null);
  res.json({ designs });
});

app.post('/api/designs', (req, res) => {
  const { name, silhouette, upper_hex, midsole_hex, accent_hex, outsole_hex, laces_hex, material, finish } = req.body || {};
  if (!name?.trim()) return res.status(400).json({ error: 'Give your custom sneaker a name.' });
  const info = db.prepare(`
    INSERT INTO custom_designs (user_id, session_key, name, silhouette, upper_hex, midsole_hex, accent_hex, outsole_hex, laces_hex, material, finish)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    req.user?.id || null, req.sessionKey, name.trim().slice(0, 60),
    silhouette || 'runner', upper_hex || '#D4D6DC', midsole_hex || '#F5F4EE',
    accent_hex || '#D8FF2A', outsole_hex || '#111111', laces_hex || '#111111',
    material || 'mesh', finish || 'matte'
  );
  const design = db.prepare('SELECT * FROM custom_designs WHERE id = ?').get(Number(info.lastInsertRowid));
  res.json({ ok: true, design });
});

app.delete('/api/designs/:id', (req, res) => {
  db.prepare('DELETE FROM custom_designs WHERE id = ? AND (session_key = ? OR (? IS NOT NULL AND user_id = ?))')
    .run(Number(req.params.id), req.sessionKey, req.user?.id || null, req.user?.id || null);
  res.json({ ok: true });
});

app.post('/api/designs/email', async (req, res) => {
  const { email, design } = req.body || {};
  if (!email?.includes('@') || !design) return res.status(400).json({ error: 'Valid email and design required.' });
  const mail = await sendMail({
    to: email.trim(),
    subject: `Your 3D Sneaker Spec: ${design.name || 'Custom Build'} — STRIDE Lab`,
    template: 'design_spec',
    html: buildCustomDesignEmail(design)
  });
  res.json({ ok: true, mail });
});

// ==================== ARTICLES ====================
app.get('/api/articles', (req, res) => {
  const articles = db.prepare('SELECT * FROM articles ORDER BY published_at DESC').all();
  res.json({ articles });
});

app.get('/api/articles/:slug', (req, res) => {
  const article = db.prepare('SELECT * FROM articles WHERE slug = ?').get(req.params.slug);
  if (!article) return res.status(404).json({ error: 'Article not found' });
  res.json({ article });
});

// ==================== NEWSLETTER & CONTACT ====================
app.post('/api/newsletter', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email.includes('@')) return res.status(400).json({ error: 'Enter a valid email address.' });
  db.prepare('INSERT OR IGNORE INTO newsletter_subscribers (email) VALUES (?)').run(email);
  const mail = await sendMail({
    to: email,
    subject: 'You’re in — 10% Off Code STRIDE10 Inside',
    template: 'newsletter',
    html: `<div style="display:inline-block;background:#D8FF2A;color:#0A0A0A;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:800;margin-bottom:14px;">DROP LIST ACTIVE</div><h1 style="margin:0 0 8px;">First dibs on every drop.</h1><p style="color:#A1A1AA;">You’re locked into weekly restock alerts, 3D lab releases, and private sales. Use code <strong style="color:#D8FF2A;font-size:16px;">STRIDE10</strong> at checkout.</p>`
  });
  res.json({ ok: true, message: 'Subscribed! Code STRIDE10 sent to your inbox.', mail });
});

app.post('/api/contact', async (req, res) => {
  const { name, email, topic = 'General', message } = req.body || {};
  if (!name?.trim() || !email?.includes('@') || !message?.trim()) {
    return res.status(400).json({ error: 'Name, email, and message are required.' });
  }
  db.prepare('INSERT INTO contact_messages (name, email, topic, message) VALUES (?, ?, ?, ?)')
    .run(name.trim(), email.trim().toLowerCase(), topic, message.trim());
  const mail = await sendMail({
    to: email.trim(),
    subject: `STRIDE Support Received: ${topic}`,
    template: 'contact_ack',
    html: `<h2 style="margin:0 0 10px;">Got your note, ${name.trim()}.</h2><p style="color:#A1A1AA;">Our sneaker specialists logged your <strong>${topic}</strong> inquiry and will reply shortly.</p><blockquote style="border-left:3px solid #D8FF2A;margin:16px 0;padding:8px 14px;color:#DDD;">${message.trim().slice(0, 400)}</blockquote>`
  });
  res.json({ ok: true, mail });
});

// ==================== ADMIN & MAILBUSTER SMTP ====================
app.get('/api/admin/overview', requireAdmin, (req, res) => {
  const revenue = db.prepare('SELECT COALESCE(SUM(total), 0) as total, COUNT(*) as count FROM orders').get();
  const productCount = db.prepare('SELECT COUNT(*) as c FROM products').get().c;
  const userCount = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
  const subscriberCount = db.prepare('SELECT COUNT(*) as c FROM newsletter_subscribers').get().c;
  const emailCount = db.prepare('SELECT COUNT(*) as c FROM email_logs').get().c;
  const designCount = db.prepare('SELECT COUNT(*) as c FROM custom_designs').get().c;
  const lowStock = db.prepare(`
    SELECT p.id, p.name, p.sku, p.stock_total, b.name as brand_name
    FROM products p JOIN brands b ON b.id = p.brand_id
    ORDER BY p.stock_total ASC LIMIT 6
  `).all();
  const recentOrders = db.prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT 8').all();
  const brandsBreakdown = db.prepare(`
    SELECT b.name, COUNT(p.id) as count, COALESCE(SUM(p.stock_total), 0) as stock
    FROM brands b LEFT JOIN products p ON p.brand_id = b.id
    GROUP BY b.id ORDER BY count DESC
  `).all();

  res.json({
    kpis: {
      revenue: Number(revenue.total.toFixed(2)),
      orders: revenue.count,
      products: productCount,
      users: userCount,
      subscribers: subscriberCount,
      emails: emailCount,
      designs: designCount
    },
    lowStock,
    recentOrders,
    brandsBreakdown
  });
});

app.get('/api/admin/orders', requireAdmin, (req, res) => {
  const orders = db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all().map(o => ({
    ...o,
    shipping: safeJson(o.shipping_json, {}),
    items: db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(o.id)
  }));
  res.json({ orders });
});

app.patch('/api/admin/orders/:id', requireAdmin, async (req, res) => {
  const { status } = req.body || {};
  const allowed = ['CONFIRMED', 'AUTHENTICATED', 'PACKED', 'SHIPPED', 'DELIVERED', 'CANCELLED'];
  if (!allowed.includes(status)) return res.status(400).json({ error: 'Invalid status' });

  db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, Number(req.params.id));
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(Number(req.params.id));
  if (!order) return res.status(404).json({ error: 'Order not found' });

  const mail = await sendMail({
    to: order.email,
    subject: `Order ${order.order_number} Update: ${status}`,
    template: 'order_status',
    html: `<div style="display:inline-block;background:#D8FF2A;color:#0A0A0A;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:800;margin-bottom:14px;">STATUS UPDATE</div><h1 style="margin:0 0 8px;">Order ${order.order_number} is now ${status}.</h1><p style="color:#A1A1AA;">Check live progress anytime at ${process.env.SITE_URL || 'http://localhost:3000'}/orders.</p>`
  });

  res.json({ ok: true, order, mail });
});

app.post('/api/admin/products', requireAdmin, (req, res) => {
  const b = req.body || {};
  const priceNum = Number(b.price);
  if (!b.name?.trim() || !b.brand_id || !Number.isFinite(priceNum) || priceNum <= 0) {
    return res.status(400).json({ error: 'Valid name, brand, and positive price are required.' });
  }
  const brandExists = db.prepare('SELECT id FROM brands WHERE id = ?').get(Number(b.brand_id));
  if (!brandExists) return res.status(400).json({ error: 'Selected brand does not exist.' });
  const slug = (b.slug || b.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + Math.floor(100 + Math.random() * 899);
  const sku = b.sku || `STR-${Math.floor(1000 + Math.random() * 8999)}`;

  const info = db.prepare(`
    INSERT INTO products (
      slug, sku, brand_id, name, category, gender, price, compare_price, badge,
      colorway, primary_hex, secondary_hex, accent_hex, outsole_hex, shoe_style,
      weight_g, cushioning, upper_material, drop_mm, description, image_url,
      is_featured, is_drop, stock_total
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    slug, sku, Number(b.brand_id), b.name.trim(), b.category || 'Lifestyle', b.gender || 'Unisex',
    Number(b.price), b.compare_price ? Number(b.compare_price) : null, b.badge || 'NEW',
    b.colorway || 'Custom Edition', b.primary_hex || '#D4D6DC', b.secondary_hex || '#F4F3EF',
    b.accent_hex || '#D8FF2A', b.outsole_hex || '#141414', b.shoe_style || 'runner',
    Number(b.weight_g) || 330, b.cushioning || 'Dual EVA Foam', b.upper_material || 'Mesh / Suede',
    Number(b.drop_mm) || 8, b.description || 'Added directly via STRIDE Admin Console.',
    b.image_url || '/images/hero-runner.jpg', b.is_featured ? 1 : 0, b.is_drop ? 1 : 0, 0
  );
  const pid = Number(info.lastInsertRowid);
  const insertVar = db.prepare('INSERT INTO product_variants (product_id, size_us, size_uk, size_eu, stock) VALUES (?, ?, ?, ?, ?)');
  for (const s of SIZE_TABLE) insertVar.run(pid, s.us, s.uk, s.eu, Number(b.default_stock) || 6);
  recalculateProductStock(pid);

  const created = db.prepare('SELECT * FROM products WHERE id = ?').get(pid);
  res.json({ ok: true, product: hydrateProduct(created) });
});

app.patch('/api/admin/products/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Product not found' });
  const b = req.body || {};
  const priceVal = b.price !== undefined ? Number(b.price) : existing.price;
  if (!Number.isFinite(priceVal) || priceVal <= 0) {
    return res.status(400).json({ error: 'Price must be a positive number.' });
  }
  db.prepare(`
    UPDATE products SET name = ?, price = ?, compare_price = ?, category = ?, badge = ?, shoe_style = ?
    WHERE id = ?
  `).run(
    (b.name || existing.name).trim(),
    priceVal,
    b.compare_price && Number(b.compare_price) > 0 ? Number(b.compare_price) : null,
    b.category || existing.category,
    b.badge !== undefined ? b.badge : existing.badge,
    b.shoe_style || existing.shoe_style,
    id
  );
  if (b.add_stock) {
    db.prepare('UPDATE product_variants SET stock = MAX(0, stock + ?) WHERE product_id = ?').run(Number(b.add_stock), id);
    recalculateProductStock(id);
  }
  res.json({ ok: true, product: hydrateProduct(db.prepare('SELECT * FROM products WHERE id = ?').get(id)) });
});

app.delete('/api/admin/products/:id', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM products WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

app.get('/api/admin/users', requireAdmin, (req, res) => {
  const users = db.prepare(`
    SELECT u.id, u.email, u.name, u.role, u.phone, u.email_verified, u.two_fa_enabled, u.last_login_at, u.created_at,
           (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id OR LOWER(o.email) = LOWER(u.email)) as order_count
    FROM users u ORDER BY u.created_at DESC
  `).all();
  res.json({ users: users.map(u => ({ ...u, email_verified: Boolean(u.email_verified), two_fa_enabled: Boolean(u.two_fa_enabled) })) });
});

app.patch('/api/admin/users/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!u) return res.status(404).json({ error: 'User not found' });
  const { role, email_verified, two_fa_enabled } = req.body || {};
  db.prepare('UPDATE users SET role = ?, email_verified = ?, two_fa_enabled = ? WHERE id = ?').run(
    role === 'admin' || role === 'customer' ? role : u.role,
    email_verified !== undefined ? (email_verified ? 1 : 0) : u.email_verified,
    two_fa_enabled !== undefined ? (two_fa_enabled ? 1 : 0) : u.two_fa_enabled,
    id
  );
  res.json({ ok: true });
});

app.post('/api/admin/smtp/ethereal', requireAdmin, async (req, res) => {
  try {
    const acc = await provisionEtherealAccount();
    res.json({ ok: true, smtp: { ...acc, pass: '••••••••', hasPass: true }, webUrl: acc.webUrl });
  } catch (err) {
    res.status(500).json({ error: `Could not provision Ethereal inbox (check internet): ${err.message}` });
  }
});

app.post('/api/admin/email/send', requireAdmin, async (req, res) => {
  const { to, subject, headline, badge = 'STRIDE DISPATCH', body, ctaLabel, ctaUrl } = req.body || {};
  if (!subject?.trim() || !body?.trim()) {
    return res.status(400).json({ error: 'Subject and message body are required.' });
  }
  let recipients = [];
  if (to === '__ALL_USERS__') {
    recipients = db.prepare('SELECT email FROM users').all().map(r => r.email);
  } else if (to === '__ALL_SUBSCRIBERS__') {
    recipients = db.prepare('SELECT email FROM newsletter_subscribers').all().map(r => r.email);
  } else {
    recipients = String(to || '').split(',').map(s => s.trim()).filter(s => s.includes('@'));
  }
  if (!recipients.length) return res.status(400).json({ error: 'No valid recipient email(s) found.' });

  const html = buildCustomBroadcastEmail({
    badge,
    headline: headline?.trim() || subject.trim(),
    body: body.trim(),
    ctaLabel: ctaLabel?.trim(),
    ctaUrl: ctaUrl?.trim()
  });

  const results = [];
  for (const r of recipients.slice(0, 25)) {
    results.push({ recipient: r, ...(await sendMail({ to: r, subject: subject.trim(), template: 'admin_custom', html })) });
  }
  res.json({ ok: true, sentCount: results.length, results });
});

app.get('/api/admin/messages', requireAdmin, (req, res) => {
  res.json({ messages: db.prepare('SELECT * FROM contact_messages ORDER BY created_at DESC').all() });
});

app.get('/api/admin/promos', requireAdmin, (req, res) => {
  res.json({ promos: db.prepare('SELECT * FROM promo_codes ORDER BY code ASC').all() });
});

app.post('/api/admin/promos', requireAdmin, (req, res) => {
  const { code, discount_type = 'percent', value = 10, min_subtotal = 0, description = '' } = req.body || {};
  if (!code?.trim()) return res.status(400).json({ error: 'Promo code required.' });
  const clean = code.trim().toUpperCase();
  db.prepare(`
    INSERT INTO promo_codes (code, discount_type, value, min_subtotal, description, active)
    VALUES (?, ?, ?, ?, ?, 1)
    ON CONFLICT(code) DO UPDATE SET discount_type=excluded.discount_type, value=excluded.value, min_subtotal=excluded.min_subtotal, description=excluded.description, active=1
  `).run(clean, discount_type, Number(value), Number(min_subtotal), description);
  res.json({ ok: true, promos: db.prepare('SELECT * FROM promo_codes ORDER BY code ASC').all() });
});

app.get('/api/admin/emails', requireAdmin, (req, res) => {
  const emails = db.prepare('SELECT id, recipient, subject, template, status, smtp_host, smtp_response, error_text, created_at FROM email_logs ORDER BY created_at DESC LIMIT 80').all();
  res.json({ emails });
});

app.get('/api/admin/emails/:id', requireAdmin, (req, res) => {
  const email = db.prepare('SELECT * FROM email_logs WHERE id = ?').get(Number(req.params.id));
  if (!email) return res.status(404).json({ error: 'Email log not found' });
  res.json({ email });
});

app.get('/api/admin/smtp', requireAdmin, (req, res) => {
  const cfg = getSmtpConfig();
  res.json({
    ...cfg,
    pass: cfg.pass ? '••••••••' : '',
    hasPass: Boolean(cfg.pass),
    brevoKey: cfg.brevoKey ? '••••••••' : '',
    hasBrevoKey: Boolean(cfg.brevoKey)
  });
});

app.post('/api/admin/smtp', requireAdmin, (req, res) => {
  const saved = saveSmtpConfig(req.body || {});
  res.json({
    ok: true,
    smtp: {
      ...saved,
      pass: saved.pass ? '••••••••' : '',
      hasPass: Boolean(saved.pass),
      brevoKey: saved.brevoKey ? '••••••••' : '',
      hasBrevoKey: Boolean(saved.brevoKey)
    }
  });
});

app.post('/api/admin/smtp/test', requireAdmin, async (req, res) => {
  const to = String(req.body?.to || req.user.email).trim();
  if (!to.includes('@')) return res.status(400).json({ error: 'Valid recipient email required.' });
  const mail = await sendMail({
    to,
    subject: 'STRIDE SMTP / MailBuster Test Ping ✓',
    template: 'smtp_test',
    html: `<div style="display:inline-block;background:#D8FF2A;color:#0A0A0A;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:800;margin-bottom:14px;">SMTP TEST OK</div><h1 style="margin:0 0 8px;">Mail relay is wired up.</h1><p style="color:#A1A1AA;">If you see this in your MailBuster / Mailpit / SMTP inbox (or right inside the Outbox Inspector), STRIDE transactional mailing is ready for checkout orders, drop alerts, and 3D spec sheets.</p><p style="font-size:12px;color:#888;margin-top:16px;">Timestamp: ${new Date().toISOString()}</p>`
  });
  res.json({ ok: true, mail });
});

// Global JSON error handler (prevents raw HTML stack traces breaking fetch().json())
app.use((err, req, res, _next) => {
  console.error('[SERVER ERROR]', err.message || err);
  if (req.path.startsWith('/api/')) {
    return res.status(err.status || 500).json({ error: err.status === 400 ? 'Malformed JSON payload.' : 'Internal server error.' });
  }
  res.status(500).send('Internal server error.');
});

// SPA fallback for all client routes (18+ pages!)
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'API route not found' });
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n  STRIDE // Multi-Brand Footwear Archive`);
  console.log(`  Local URL : http://localhost:${PORT}`);
  console.log(`  Database  : data/stride.db (SQLite)`);
  const rzp = getRazorpayCreds();
  console.log(`  SMTP Mode : ${getSmtpConfig().brevoKey ? 'Brevo HTTPS API (port 443)' : (getSmtpConfig().host || 'Built-in Outbox Preview')}`);
  console.log(`  Razorpay  : ${rzp.enabled ? (rzp.keyId.startsWith('rzp_live_') ? 'LIVE mode' : 'TEST mode') + ' (' + rzp.keyId.slice(0, 12) + '...)' : 'DISABLED (add RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET)'}\n`);
});
