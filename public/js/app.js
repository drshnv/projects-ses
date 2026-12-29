import { state, api, esc, money, setCurrency, toast, syncBadges, cleanupPageEffects, closeModal } from './store.js';
import {
  renderHome, renderShop, renderProduct, renderBrands, renderBrandDetail,
  renderDrops, renderCollections, renderLookbook, renderCompare
} from './pages-shop.js';
import {
  renderLab3D, renderCart, renderCheckout, renderOrders, renderWishlist,
  renderAccount, renderJournal, renderAbout, renderContact
} from './pages-commerce.js';
import { renderLogin, renderSignup, renderAdmin } from './pages-auth-admin.js';

const appEl = document.getElementById('app');

async function router(pushUrl = null) {
  if (pushUrl) history.pushState({}, '', pushUrl);
  cleanupPageEffects();
  closeMobileNav();
  closeCartDrawer();
  closeSearchModal();

  const url = new URL(window.location.href);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const params = url.searchParams;

  // Highlight active nav link
  document.querySelectorAll('#mainNav a').forEach(a => {
    const href = a.getAttribute('href');
    a.classList.toggle('active', href === path || (href !== '/' && path.startsWith(href)));
  });

  appEl.innerHTML = `<div class="page-loader"><div class="loader-bar"></div></div>`;
  window.scrollTo({ top: 0, behavior: 'instant' });

  try {
    if (path === '/') await renderHome(appEl);
    else if (path === '/shop') await renderShop(appEl, params);
    else if (path.startsWith('/product/')) await renderProduct(appEl, decodeURIComponent(path.slice('/product/'.length)));
    else if (path === '/brands') await renderBrands(appEl);
    else if (path.startsWith('/brands/')) await renderBrandDetail(appEl, decodeURIComponent(path.slice('/brands/'.length)));
    else if (path === '/drops') await renderDrops(appEl);
    else if (path === '/3d-lab') await renderLab3D(appEl, params);
    else if (path === '/collections') await renderCollections(appEl);
    else if (path === '/lookbook') await renderLookbook(appEl);
    else if (path === '/compare') await renderCompare(appEl);
    else if (path === '/cart') await renderCart(appEl);
    else if (path === '/checkout') await renderCheckout(appEl);
    else if (path === '/orders') await renderOrders(appEl);
    else if (path === '/wishlist') await renderWishlist(appEl);
    else if (path === '/account') await renderAccount(appEl);
    else if (path === '/login') renderLogin(appEl);
    else if (path === '/signup') renderSignup(appEl);
    else if (path === '/journal') await renderJournal(appEl);
    else if (path === '/about') renderAbout(appEl);
    else if (path === '/contact') renderContact(appEl);
    else if (path === '/admin') await renderAdmin(appEl);
    else {
      appEl.innerHTML = `<div class="container" style="padding:80px 0;"><div class="empty-state"><h3>404 — Route Not Found</h3><p class="muted">That colorway left the archive.</p><a href="/" data-link class="btn btn-acid" style="margin-top:12px;">Back Home &rarr;</a></div></div>`;
    }
  } catch (err) {
    console.error(err);
    appEl.innerHTML = `<div class="container" style="padding:80px 0;"><div class="empty-state"><h3>Something glitched</h3><p class="muted">${esc(err.message)}</p><a href="/" data-link class="btn btn-dark" style="margin-top:12px;">Return Home</a></div></div>`;
  }
}

window.__navigate = (p) => router(p);
window.__rerenderCurrentRoute = () => router();

// Intercept [data-link] clicks globally
document.addEventListener('click', e => {
  const link = e.target.closest('a[data-link]');
  if (!link) return;
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || link.target === '_blank') return;
  e.preventDefault();
  const href = link.getAttribute('href');
  if (href) router(href);
});
window.addEventListener('popstate', () => router());

// ==================== CART DRAWER ====================
const cartDrawer = document.getElementById('cartDrawer');
const cartOverlay = document.getElementById('cartOverlay');

async function openCartDrawer() {
  cartDrawer.classList.add('open');
  cartOverlay.classList.add('open');
  let data;
  try {
    data = await api('/api/cart');
  } catch (err) {
    toast(err.message, 'error');
    return;
  }
  state.cartCount = data.itemCount;
  syncBadges();
  document.getElementById('drawerCountLabel').textContent = `${data.itemCount} ITEM${data.itemCount === 1 ? '' : 'S'}`;
  document.getElementById('drawerSubtotal').textContent = money(data.subtotal);
  document.getElementById('drawerShipFill').style.width = '100%';
  document.getElementById('drawerShipText').textContent = 'FREE standard shipping on all orders ✦';

  const body = document.getElementById('drawerItems');
  body.innerHTML = data.items.length ? data.items.map(it => `
    <div class="cart-line" style="grid-template-columns:72px 1fr auto;">
      <img src="${esc(it.image_url)}" style="width:72px;height:62px;" />
      <div>
        <div class="small"><strong>${esc(it.name)}</strong></div>
        <div class="mono small muted">${esc(it.brand_name)} · US ${esc(it.size_us)}</div>
        <div style="display:flex;gap:8px;align-items:center;margin-top:6px;">
          <div class="qty-box">
            <button type="button" class="js-dq" data-id="${it.id}" data-q="${it.quantity - 1}">−</button>
            <span>${it.quantity}</span>
            <button type="button" class="js-dq" data-id="${it.id}" data-q="${it.quantity + 1}">+</button>
          </div>
          <button type="button" class="mono small muted js-dr" data-id="${it.id}" style="background:none;border:none;cursor:pointer;">×</button>
        </div>
      </div>
      <strong>${money(it.price * it.quantity)}</strong>
    </div>
  `).join('') : `<div class="empty-state" style="padding:36px 16px;margin-top:16px;"><h3>Bag is empty</h3><p class="muted small">Hover any sneaker to quick-add your size.</p></div>`;

  body.querySelectorAll('.js-dq').forEach(b => b.addEventListener('click', async () => {
    try {
      await api(`/api/cart/${b.dataset.id}`, { method: 'PATCH', body: { quantity: Number(b.dataset.q) } });
      openCartDrawer();
    } catch (err) { toast(err.message, 'error'); }
  }));
  body.querySelectorAll('.js-dr').forEach(b => b.addEventListener('click', async () => {
    try {
      await api(`/api/cart/${b.dataset.id}`, { method: 'DELETE' });
      openCartDrawer();
    } catch (err) { toast(err.message, 'error'); }
  }));
}
function closeCartDrawer() {
  cartDrawer.classList.remove('open');
  cartOverlay.classList.remove('open');
}
window.__openCartDrawer = openCartDrawer;
document.getElementById('cartOpenBtn').addEventListener('click', openCartDrawer);
document.getElementById('cartCloseBtn').addEventListener('click', closeCartDrawer);
cartOverlay.addEventListener('click', closeCartDrawer);

// ==================== SEARCH COMMAND PALETTE ====================
const searchModal = document.getElementById('searchModal');
const cmdInput = document.getElementById('cmdSearchInput');
const cmdResults = document.getElementById('cmdResults');

async function runCmdSearch(q) {
  const res = await api(`/api/products?q=${encodeURIComponent(q)}&limit=8`);
  cmdResults.innerHTML = res.products.length ? res.products.map(p => `
    <a href="/product/${esc(p.slug)}" data-link class="cmd-item">
      <img src="${esc(p.image_url)}" alt="${esc(p.name)}" />
      <div style="flex:1;">
        <div><strong>${esc(p.name)}</strong></div>
        <div class="mono small muted">${esc(p.brand_name)} · ${esc(p.colorway)}</div>
      </div>
      <strong>${money(p.price)}</strong>
    </a>
  `).join('') : `<div class="muted small" style="padding:20px;text-align:center;">No sneakers found for "${esc(q)}"</div>`;
}
function openSearchModal() {
  searchModal.hidden = false;
  cmdInput.focus();
  runCmdSearch(cmdInput.value);
}
function closeSearchModal() { searchModal.hidden = true; }
document.getElementById('searchOpenBtn').addEventListener('click', openSearchModal);
document.getElementById('searchCloseBtn').addEventListener('click', closeSearchModal);
searchModal.addEventListener('click', e => { if (e.target === searchModal) closeSearchModal(); });
let sTimer;
cmdInput.addEventListener('input', () => { clearTimeout(sTimer); sTimer = setTimeout(() => runCmdSearch(cmdInput.value), 160); });
document.querySelectorAll('.cmd-quick-tags button').forEach(b => b.addEventListener('click', () => {
  cmdInput.value = b.dataset.q; runCmdSearch(b.dataset.q);
}));

document.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearchModal(); }
  if (e.key === 'Escape') { closeSearchModal(); closeCartDrawer(); closeModal(); }
});

// ==================== THEME / MOBILE / MODALS / FOOTER ====================
const savedTheme = localStorage.getItem('stride_theme') || 'light';
document.documentElement.setAttribute('data-theme', savedTheme);
document.getElementById('themeToggleBtn').addEventListener('click', () => {
  const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('stride_theme', next);
  toast(next === 'dark' ? 'ARCHIVE NIGHT mode on' : 'STUDIO LIGHT mode on');
});

function closeMobileNav() { document.getElementById('mobileNav').classList.remove('open'); }
document.getElementById('mobileMenuBtn').addEventListener('click', () => document.getElementById('mobileNav').classList.add('open'));
document.getElementById('mobileNavClose').addEventListener('click', closeMobileNav);
document.getElementById('genericModalClose').addEventListener('click', closeModal);
document.getElementById('genericModal').addEventListener('click', e => { if (e.target.id === 'genericModal') closeModal(); });

document.getElementById('footerNewsletterForm').addEventListener('submit', async e => {
  e.preventDefault();
  const email = new FormData(e.target).get('email');
  try {
    const res = await api('/api/newsletter', { method: 'POST', body: { email } });
    toast(res.message);
    e.target.reset();
  } catch (err) { toast(err.message, 'error'); }
});

// ==================== BOOT ====================
async function boot() {
  try {
    const data = await api('/api/bootstrap');
    state.brands = data.brands;
    state.categories = data.categories;
    state.collections = data.collections;
    state.lookbook = data.lookbook;
    state.sizeTable = data.sizeTable;
    state.user = data.user;
    state.cartCount = data.cartCount;
    state.wishlistIds = new Set(data.wishlistIds);
    const currSel = document.getElementById('currencySelect');
    const mobCurrSel = document.getElementById('mobileCurrencySelect');
    if (currSel) {
      currSel.value = state.currency;
      currSel.addEventListener('change', e => setCurrency(e.target.value));
    }
    if (mobCurrSel) {
      mobCurrSel.value = state.currency;
      mobCurrSel.addEventListener('change', e => setCurrency(e.target.value));
    }
    syncBadges();
    await router();
  } catch (err) {
    console.error(err);
    appEl.innerHTML = `<div class="container" style="padding:80px 0;"><div class="empty-state"><h3>Connection hiccup</h3><p class="muted">${esc(err.message)}</p><button type="button" class="btn btn-acid" style="margin-top:12px;" onclick="location.reload()">Retry</button></div></div>`;
  }
}
boot();
