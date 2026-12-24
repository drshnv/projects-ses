export const CURRENCIES = {
  USD: { code: 'USD', symbol: '$', rate: 1,    locale: 'en-US', decimals: 2, label: 'USD $' },
  INR: { code: 'INR', symbol: '₹', rate: 84.5, locale: 'en-IN', decimals: 0, label: 'INR ₹' },
  EUR: { code: 'EUR', symbol: '€', rate: 0.92, locale: 'de-DE', decimals: 2, label: 'EUR €' },
  GBP: { code: 'GBP', symbol: '£', rate: 0.79, locale: 'en-GB', decimals: 2, label: 'GBP £' },
  JPY: { code: 'JPY', symbol: '¥', rate: 154,  locale: 'ja-JP', decimals: 0, label: 'JPY ¥' }
};

export const state = {
  brands: [],
  categories: [],
  collections: [],
  lookbook: [],
  sizeTable: [],
  user: null,
  cartCount: 0,
  wishlistIds: new Set(),
  compareSlugs: JSON.parse(localStorage.getItem('stride_compare') || '["nike-p6000-volt-chrome","salomon-xt6-moss-ember"]'),
  promoCode: localStorage.getItem('stride_promo') || '',
  currency: CURRENCIES[localStorage.getItem('stride_currency')] ? localStorage.getItem('stride_currency') : 'USD',
  activeViewers: [],
  activeTimers: []
};

export function cleanupPageEffects() {
  state.activeViewers.forEach(v => { try { v.destroy(); } catch {} });
  state.activeViewers = [];
  state.activeTimers.forEach(id => clearInterval(id));
  state.activeTimers = [];
}

export async function api(url, opts = {}) {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts,
    body: opts.body && typeof opts.body !== 'string' ? JSON.stringify(opts.body) : opts.body
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export function esc(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function money(usdAmount) {
  const c = CURRENCIES[state.currency] || CURRENCIES.USD;
  const converted = Number(usdAmount || 0) * c.rate;
  const isWhole = c.decimals === 0 || Math.abs(converted % 1) < 0.005;
  const formatted = new Intl.NumberFormat(c.locale, {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: c.decimals === 0 ? 0 : 2
  }).format(isWhole ? Math.round(converted) : converted);
  return `${c.symbol}${formatted}`;
}

export function setCurrency(code) {
  if (!CURRENCIES[code]) return;
  state.currency = code;
  localStorage.setItem('stride_currency', code);
  const d = document.getElementById('currencySelect');
  if (d) d.value = code;
  const m = document.getElementById('mobileCurrencySelect');
  if (m) m.value = code;
  toast(`Currency switched to ${CURRENCIES[code].label}`);
  if (window.__rerenderCurrentRoute) window.__rerenderCurrentRoute();
}

export function toast(msg, type = 'ok') {
  const stack = document.getElementById('toastStack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = `toast ${type === 'error' ? 'error' : ''}`;
  el.textContent = msg;
  stack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(10px)';
    setTimeout(() => el.remove(), 260);
  }, 3200);
}

export function syncBadges() {
  const c = document.getElementById('cartBadge');
  if (c) c.textContent = String(state.cartCount || 0);
  const w = document.getElementById('wishlistBadge');
  if (w) {
    const n = state.wishlistIds.size;
    w.textContent = String(n);
    w.hidden = n === 0;
  }
  const acct = document.getElementById('accountBtn');
  if (acct) {
    acct.title = state.user ? `${state.user.name} (${state.user.role})` : 'Account';
    acct.style.borderColor = state.user ? 'var(--acid)' : '';
  }
  const loginBtn = document.getElementById('headerLoginBtn');
  if (loginBtn) loginBtn.hidden = Boolean(state.user);
  const adminBtn = document.getElementById('headerAdminBtn');
  if (adminBtn) adminBtn.hidden = !(state.user && state.user.role === 'admin');
}

export function toggleCompare(slug) {
  const idx = state.compareSlugs.indexOf(slug);
  if (idx >= 0) {
    state.compareSlugs.splice(idx, 1);
    toast('Removed from Compare matrix');
  } else {
    if (state.compareSlugs.length >= 4) state.compareSlugs.shift();
    state.compareSlugs.push(slug);
    toast('Added to Compare matrix (/compare)');
  }
  localStorage.setItem('stride_compare', JSON.stringify(state.compareSlugs));
}

export async function addToCart(productId, sizeUs = '10', quantity = 1, openDrawer = true) {
  try {
    const res = await api('/api/cart', {
      method: 'POST',
      body: { product_id: productId, size_us: sizeUs, quantity }
    });
    state.cartCount = res.itemCount;
    syncBadges();
    toast(`Added US ${sizeUs} to bag ✓`);
    if (openDrawer && window.__openCartDrawer) window.__openCartDrawer();
  } catch (err) {
    toast(err.message, 'error');
  }
}

export async function toggleWishlist(productId, btn) {
  try {
    const res = await api('/api/wishlist/toggle', { method: 'POST', body: { product_id: productId } });
    state.wishlistIds = new Set(res.wishlistIds);
    syncBadges();
    if (btn) btn.classList.toggle('active', res.saved);
    toast(res.saved ? 'Saved to Grail Vault ♥' : 'Removed from Grail Vault');
  } catch (err) {
    toast(err.message, 'error');
  }
}

export function openModal(title, html) {
  const backdrop = document.getElementById('genericModal');
  document.getElementById('genericModalTitle').textContent = title;
  document.getElementById('genericModalBody').innerHTML = html;
  backdrop.hidden = false;
}

export function closeModal() {
  document.getElementById('genericModal').hidden = true;
}

export function navigate(path) {
  if (window.__navigate) window.__navigate(path);
  else window.location.href = path;
}
