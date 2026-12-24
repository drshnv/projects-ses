import { state, api, esc, money, toast, addToCart, syncBadges, openModal, navigate } from './store.js';
import { renderProductCard, bindProductCardEvents } from './components.js';
import { Sneaker3DViewer } from './shoe3d.js';

// ==================== 10. 3D SNEAKER LAB (/3d-lab) ====================
export async function renderLab3D(app, params = new URLSearchParams()) {
  const { designs } = await api('/api/designs');
  const cfg = {
    name: 'STRIDE Blueprint High 01',
    silhouette: params.get('silhouette') || 'high',
    upper_hex: params.get('upper') || '#F4F3EF',
    midsole_hex: '#FFFFFF',
    accent_hex: params.get('accent') || '#D8FF2A',
    outsole_hex: '#141416',
    laces_hex: '#141416',
    material: 'suede',
    finish: 'metallic',
    lighting: 'blueprint',
    explode: 0
  };

  app.innerHTML = `
    <div class="container">
      <div class="page-head">
        <div class="section-kicker">// THREE.JS INTERACTIVE STUDIO</div>
        <h1>3D Sneaker Lab</h1>
        <p>Sculpt, paint, explode layers, switch lighting rigs, save custom builds to SQLite, and email yourself the spec sheet via MailBuster SMTP.</p>
      </div>

      <div class="lab-layout">
        <div class="lab-stage">
          <div class="hero-stage-badge">
            <span style="color:var(--acid);">● LIVE WEBGL</span>
            <span id="labSpecTag">${cfg.silhouette.toUpperCase()} · ${cfg.material.toUpperCase()} · ${cfg.finish.toUpperCase()}</span>
          </div>
          <div class="lab-canvas" id="labCanvas"></div>
          <div class="lab-toolbar">
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${['hero','side','top','heel','toe'].map(c => `<button type="button" class="filter-chip js-cam" data-cam="${c}" style="color:#fff;border-color:rgba(255,255,255,0.28);">${c.toUpperCase()}</button>`).join('')}
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <span class="filter-chip active">BLUEPRINT CAD 3D</span>
            </div>
          </div>
        </div>

        <aside class="lab-sidebar">
          <div class="field">
            <label>Build Name</label>
            <input class="input" id="labName" value="${esc(cfg.name)}" />
          </div>
          <div class="field">
            <label>Silhouette</label>
            <div class="chip-list" id="labSilhouettes">
              ${['runner','high','low','trail','boot'].map(s => `<button type="button" class="filter-chip ${cfg.silhouette===s?'active':''}" data-s="${s}">${s.toUpperCase()}</button>`).join('')}
            </div>
          </div>
          <div class="field">
            <label>Material / Finish</label>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <select class="select" id="labMaterial">
                <option value="mesh">Open Mesh</option>
                <option value="leather">Full Leather</option>
                <option value="suede">Brushed Suede</option>
                <option value="knit">Speed Knit</option>
              </select>
              <select class="select" id="labFinish">
                <option value="metallic">Metallic</option>
                <option value="matte">Matte</option>
                <option value="gloss">High Gloss</option>
              </select>
            </div>
          </div>
          <div class="field">
            <label>Exploded View: <strong id="explodePct">0%</strong></label>
            <input type="range" id="labExplode" min="0" max="1" step="0.02" value="0" style="width:100%;accent-color:var(--ink);" />
          </div>
          <div>
            <div class="mono small muted" style="margin-bottom:6px;">COLOR ZONES</div>
            <div class="color-picker-row"><span>Upper Body</span><input type="color" id="colUpper" value="${esc(cfg.upper_hex)}" /></div>
            <div class="color-picker-row"><span>Midsole Foam</span><input type="color" id="colMid" value="${esc(cfg.midsole_hex)}" /></div>
            <div class="color-picker-row"><span>Accent / Stripes</span><input type="color" id="colAccent" value="${esc(cfg.accent_hex)}" /></div>
            <div class="color-picker-row"><span>Outsole Lugs</span><input type="color" id="colOut" value="${esc(cfg.outsole_hex)}" /></div>
            <div class="color-picker-row" style="border:none;"><span>Laces</span><input type="color" id="colLaces" value="${esc(cfg.laces_hex)}" /></div>
          </div>
          <div style="display:grid;gap:8px;">
            <button type="button" class="btn btn-acid btn-block" id="labSaveBtn">Save Build to Database</button>
            <button type="button" class="btn btn-dark btn-block" id="labRandomBtn">Randomize Gen-Z Palette</button>
            <div style="display:flex;gap:6px;">
              <input class="input" type="email" id="labEmailInput" placeholder="email spec sheet..." value="${esc(state.user?.email || '')}" />
              <button type="button" class="btn btn-outline btn-sm" id="labEmailBtn">Send</button>
            </div>
          </div>
        </aside>
      </div>

      <section class="section">
        <div class="section-head"><div><div class="section-kicker">// VAULT BUILDS</div><h2>Saved 3D Prototypes (${designs.length})</h2></div></div>
        <div class="product-grid" id="savedDesignsGrid">
          ${designs.map(d => `
            <div class="panel" style="padding:16px;">
              <div style="display:flex;gap:6px;margin-bottom:10px;">
                ${[d.upper_hex, d.midsole_hex, d.accent_hex, d.outsole_hex].map(h => `<span style="flex:1;height:28px;border-radius:8px;background:${esc(h)};border:1px solid var(--line-strong);"></span>`).join('')}
              </div>
              <strong>${esc(d.name)}</strong>
              <div class="mono small muted" style="margin:4px 0 12px;">${esc(d.silhouette.toUpperCase())} · ${esc(d.material)} · ${esc(d.finish)}</div>
              <button type="button" class="btn btn-outline btn-sm btn-block js-load-design" data-d='${esc(JSON.stringify(d))}'>Load in 3D Stage</button>
            </div>
          `).join('')}
        </div>
      </section>
    </div>
  `;

  const viewer = new Sneaker3DViewer(document.getElementById('labCanvas'), {
    silhouette: cfg.silhouette, upper: cfg.upper_hex, midsole: cfg.midsole_hex,
    accent: cfg.accent_hex, outsole: cfg.outsole_hex, laces: cfg.laces_hex,
    material: cfg.material, finish: cfg.finish, lighting: cfg.lighting
  });
  state.activeViewers.push(viewer);

  const syncTag = () => {
    document.getElementById('labSpecTag').textContent = `${cfg.silhouette.toUpperCase()} · ${cfg.material.toUpperCase()} · ${cfg.finish.toUpperCase()}`;
  };

  app.querySelectorAll('#labSilhouettes button').forEach(btn => btn.addEventListener('click', () => {
    app.querySelectorAll('#labSilhouettes button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    cfg.silhouette = btn.dataset.s;
    viewer.update({ silhouette: cfg.silhouette });
    syncTag();
  }));
  document.getElementById('labMaterial').addEventListener('change', e => { cfg.material = e.target.value; viewer.update({ material: cfg.material }); syncTag(); });
  document.getElementById('labFinish').addEventListener('change', e => { cfg.finish = e.target.value; viewer.update({ finish: cfg.finish }); syncTag(); });
  document.getElementById('labExplode').addEventListener('input', e => {
    cfg.explode = Number(e.target.value);
    document.getElementById('explodePct').textContent = `${Math.round(cfg.explode * 100)}%`;
    viewer.update({ explode: cfg.explode });
  });

  [['colUpper','upper_hex','upper'], ['colMid','midsole_hex','midsole'], ['colAccent','accent_hex','accent'], ['colOut','outsole_hex','outsole'], ['colLaces','laces_hex','laces']].forEach(([id, ck, vk]) => {
    document.getElementById(id).addEventListener('input', e => {
      cfg[ck] = e.target.value;
      viewer.update({ [vk]: e.target.value });
    });
  });
  app.querySelectorAll('.js-cam').forEach(b => b.addEventListener('click', () => viewer.setCameraPreset(b.dataset.cam)));
  app.querySelectorAll('.js-light').forEach(b => b.addEventListener('click', () => {
    app.querySelectorAll('.js-light').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    cfg.lighting = b.dataset.light;
    viewer.applyLighting(cfg.lighting);
  }));

  document.getElementById('labRandomBtn').addEventListener('click', () => {
    const palettes = [
      ['#D4D6DC','#F4F3EF','#D8FF2A','#141416','#141416'],
      ['#18181B','#24242A','#FF3B1F','#0A0A0C','#FF3B1F'],
      ['#1E3A8A','#F5F2EA','#FACC15','#8B5A2B','#FFFFFF'],
      ['#4F5841','#1C1E1B','#F97316','#111111','#F97316'],
      ['#EAE4D8','#FFFFFF','#254BFF','#A87C4F','#254BFF'],
      ['#9333EA','#141418','#D8FF2A','#09090B','#D8FF2A']
    ];
    const [u,m,a,o,l] = palettes[Math.floor(Math.random() * palettes.length)];
    Object.assign(cfg, { upper_hex:u, midsole_hex:m, accent_hex:a, outsole_hex:o, laces_hex:l });
    document.getElementById('colUpper').value = u;
    document.getElementById('colMid').value = m;
    document.getElementById('colAccent').value = a;
    document.getElementById('colOut').value = o;
    document.getElementById('colLaces').value = l;
    viewer.update({ upper:u, midsole:m, accent:a, outsole:o, laces:l });
    toast('New colorway mixed ✦');
  });

  document.getElementById('labSaveBtn').addEventListener('click', async () => {
    cfg.name = document.getElementById('labName').value.trim() || 'Custom STRIDE Pair';
    try {
      await api('/api/designs', { method: 'POST', body: cfg });
      toast('Saved 3D build to SQLite vault ✓');
      renderLab3D(app, params);
    } catch (err) { toast(err.message, 'error'); }
  });

  document.getElementById('labEmailBtn').addEventListener('click', async () => {
    const email = document.getElementById('labEmailInput').value.trim();
    cfg.name = document.getElementById('labName').value.trim() || 'Custom STRIDE Pair';
    try {
      const res = await api('/api/designs/email', { method: 'POST', body: { email, design: cfg } });
      toast(`Spec sheet sent! (${res.mail.status})`);
    } catch (err) { toast(err.message, 'error'); }
  });

  app.querySelectorAll('.js-load-design').forEach(btn => btn.addEventListener('click', () => {
    const d = JSON.parse(btn.dataset.d);
    Object.assign(cfg, d);
    document.getElementById('labName').value = d.name;
    document.getElementById('colUpper').value = d.upper_hex;
    document.getElementById('colMid').value = d.midsole_hex;
    document.getElementById('colAccent').value = d.accent_hex;
    document.getElementById('colOut').value = d.outsole_hex;
    document.getElementById('colLaces').value = d.laces_hex;
    document.getElementById('labMaterial').value = d.material;
    document.getElementById('labFinish').value = d.finish;
    viewer.update({ silhouette:d.silhouette, upper:d.upper_hex, midsole:d.midsole_hex, accent:d.accent_hex, outsole:d.outsole_hex, laces:d.laces_hex, material:d.material, finish:d.finish });
    syncTag();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    toast(`Loaded "${d.name}"`);
  }));
}

// ==================== 11. CART (/cart) ====================
export async function renderCart(app) {
  const qs = state.promoCode ? `?promo=${encodeURIComponent(state.promoCode)}` : '';
  const data = await api(`/api/cart${qs}`);
  state.cartCount = data.itemCount;
  syncBadges();
  const remaining = Math.max(0, 150 - Math.max(0, data.subtotal - data.discount));

  app.innerHTML = `
    <div class="container">
      <div class="page-head">
        <div class="section-kicker">// SHOPPING BAG</div>
        <h1>Your Bag (${data.itemCount})</h1>
        <p>${remaining === 0 && data.itemCount > 0 ? 'FREE express shipping unlocked!' : `Add ${money(remaining)} more for FREE express shipping.`}</p>
      </div>

      ${data.items.length ? `
        <div class="two-col-layout">
          <div class="panel">
            ${data.items.map(it => `
              <div class="cart-line">
                <a href="/product/${esc(it.slug)}" data-link><img src="${esc(it.image_url)}" alt="${esc(it.name)}" /></a>
                <div>
                  <div class="mono small muted">${esc(it.brand_name)}</div>
                  <a href="/product/${esc(it.slug)}" data-link><strong>${esc(it.name)}</strong></a>
                  <div class="small muted">Size US ${esc(it.size_us)} (EU ${esc(it.size_eu || '-')}) · ${esc(it.colorway)}</div>
                  <div style="margin-top:8px;display:flex;gap:12px;align-items:center;">
                    <div class="qty-box">
                      <button type="button" class="js-qty" data-id="${it.id}" data-q="${it.quantity - 1}">−</button>
                      <span>${it.quantity}</span>
                      <button type="button" class="js-qty" data-id="${it.id}" data-q="${it.quantity + 1}">+</button>
                    </div>
                    <button type="button" class="mono small muted js-rm" data-id="${it.id}" style="background:none;border:none;cursor:pointer;text-decoration:underline;">Remove</button>
                  </div>
                </div>
                <div style="text-align:right;font-family:var(--font-display);font-weight:800;font-size:1.15rem;">
                  ${money(it.price * it.quantity)}
                </div>
              </div>
            `).join('')}
          </div>

          <div class="panel" style="position:sticky;top:90px;">
            <h3 style="font-family:var(--font-display);margin:0 0 14px;">Order Summary</h3>
            <form id="promoForm" style="display:flex;gap:8px;margin-bottom:14px;">
              <input class="input" name="code" placeholder="STRIDE10 / DROP20 / FIRST50" value="${esc(state.promoCode)}" />
              <button type="submit" class="btn btn-dark btn-sm">Apply</button>
            </form>
            ${data.promoError ? `<div class="small" style="color:var(--fire);margin-bottom:10px;">${esc(data.promoError)}</div>` : ''}
            ${data.promo ? `<div class="small" style="color:#16a34a;margin-bottom:10px;">Applied: <strong>${esc(data.promo.code)}</strong> (−${money(data.discount)})</div>` : ''}
            <div style="display:grid;gap:8px;font-size:0.94rem;padding:12px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line);">
              <div style="display:flex;justify-content:space-between;"><span class="muted">Subtotal</span><span>${money(data.subtotal)}</span></div>
              ${data.discount > 0 ? `<div style="display:flex;justify-content:space-between;color:#16a34a;"><span>Discount</span><span>−${money(data.discount)}</span></div>` : ''}
              <div style="display:flex;justify-content:space-between;"><span class="muted">Shipping</span><span>${data.shippingFee === 0 ? 'FREE' : money(data.shippingFee)}</span></div>
              <div style="display:flex;justify-content:space-between;"><span class="muted">Est. Tax (8%)</span><span>${money(data.tax)}</span></div>
            </div>
            <div style="display:flex;justify-content:space-between;font-family:var(--font-display);font-size:1.35rem;font-weight:800;margin:14px 0;">
              <span>Total</span><span>${money(data.total)}</span>
            </div>
            <a href="/checkout" data-link class="btn btn-acid btn-lg btn-block">Proceed to Checkout &rarr;</a>
          </div>
        </div>
      ` : `<div class="empty-state"><h3>Your bag is empty.</h3><p class="muted">Go find something dangerous for the rotation.</p><a href="/shop" data-link class="btn btn-dark" style="margin-top:14px;">Shop All Shoes &rarr;</a></div>`}
    </div>
  `;

  app.querySelectorAll('.js-qty').forEach(b => b.addEventListener('click', async () => {
    await api(`/api/cart/${b.dataset.id}`, { method: 'PATCH', body: { quantity: Number(b.dataset.q) } });
    renderCart(app);
  }));
  app.querySelectorAll('.js-rm').forEach(b => b.addEventListener('click', async () => {
    await api(`/api/cart/${b.dataset.id}`, { method: 'DELETE' });
    renderCart(app);
  }));
  document.getElementById('promoForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const code = new FormData(e.target).get('code').trim().toUpperCase();
    if (!code) { state.promoCode = ''; localStorage.removeItem('stride_promo'); return renderCart(app); }
    try {
      await api('/api/cart/promo', { method: 'POST', body: { code } });
      state.promoCode = code;
      localStorage.setItem('stride_promo', code);
      toast(`Promo ${code} applied ✓`);
    } catch (err) {
      toast(err.message, 'error');
    }
    renderCart(app);
  });
}

// ==================== 12. CHECKOUT (/checkout) ====================
export async function renderCheckout(app) {
  const qs = state.promoCode ? `?promo=${encodeURIComponent(state.promoCode)}` : '';
  const data = await api(`/api/cart${qs}`);
  if (!data.items.length) {
    app.innerHTML = `<div class="container" style="padding:60px 0;"><div class="empty-state"><h3>Nothing to check out yet.</h3><a href="/shop" data-link class="btn btn-dark" style="margin-top:12px;">Browse Shoes &rarr;</a></div></div>`;
    return;
  }

  app.innerHTML = `
    <div class="container">
      <div class="page-head">
        <div class="section-kicker">// ENCRYPTED CHECKOUT DEMO</div>
        <h1>Checkout</h1>
        <p>Completing your order writes directly to SQLite, decrements variant stock, and dispatches an HTML receipt via SMTP / MailBuster.</p>
      </div>
      <div class="two-col-layout">
        <form id="checkoutForm" class="panel" style="display:grid;gap:18px;">
          <h3 style="margin:0;font-family:var(--font-display);">1. Contact &amp; Shipping</h3>
          <div class="form-grid">
            <div class="field"><label>Full Name</label><input class="input" name="customer_name" required value="${esc(state.user?.name || '')}" placeholder="Zoe Nakamura" /></div>
            <div class="field"><label>Email (Receipt Sent Here)</label><input class="input" type="email" name="email" required value="${esc(state.user?.email || '')}" placeholder="you@domain.com" /></div>
            <div class="field full"><label>Street Address</label><input class="input" name="line1" required value="${esc(state.user?.address?.line1 || '')}" placeholder="420 Mercer Street" /></div>
            <div class="field"><label>City</label><input class="input" name="city" required value="${esc(state.user?.address?.city || '')}" placeholder="New York" /></div>
            <div class="field"><label>State / Postal Code</label><input class="input" name="zip" required value="${esc(state.user?.address?.zip || '')}" placeholder="NY 10012" /></div>
          </div>

          <h3 style="margin:8px 0 0;font-family:var(--font-display);">2. Delivery Speed</h3>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <label class="panel" style="padding:14px;cursor:pointer;display:flex;gap:8px;align-items:center;">
              <input type="radio" name="shipping_method" value="standard" checked />
              <div><strong>Standard (3–5 days)</strong><div class="small muted">${data.subtotal - data.discount >= 150 ? 'FREE' : money(12)}</div></div>
            </label>
            <label class="panel" style="padding:14px;cursor:pointer;display:flex;gap:8px;align-items:center;">
              <input type="radio" name="shipping_method" value="express" />
              <div><strong>Express Air (1–2 days)</strong><div class="small muted">${money(24)}</div></div>
            </label>
          </div>

          <h3 style="margin:8px 0 0;font-family:var(--font-display);">3. Payment (Demo Mode)</h3>
          <select class="select" name="payment_method">
            <option value="card_demo">Demo Visa •••• 4242</option>
            <option value="apple_pay_demo">Apple Pay Express (Demo)</option>
            <option value="cod_demo">Cash on Delivery</option>
          </select>

          <button type="submit" class="btn btn-acid btn-lg btn-block" id="placeOrderBtn">Place Order — ${money(data.total)} &rarr;</button>
        </form>

        <div class="panel">
          <h3 style="margin:0 0 12px;font-family:var(--font-display);">Bag (${data.itemCount})</h3>
          ${data.items.map(i => `
            <div style="display:flex;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line);">
              <img src="${esc(i.image_url)}" style="width:56px;height:46px;object-fit:cover;border-radius:8px;" />
              <div style="flex:1;"><div class="small"><strong>${esc(i.name)}</strong></div><div class="mono small muted">US ${esc(i.size_us)} × ${i.quantity}</div></div>
              <strong>${money(i.price * i.quantity)}</strong>
            </div>
          `).join('')}
          <div style="margin-top:14px;display:grid;gap:6px;" class="small">
            <div style="display:flex;justify-content:space-between;"><span class="muted">Subtotal</span><span>${money(data.subtotal)}</span></div>
            ${data.discount > 0 ? `<div style="display:flex;justify-content:space-between;color:#16a34a;"><span>Promo (${esc(state.promoCode)})</span><span>−${money(data.discount)}</span></div>` : ''}
            <div style="display:flex;justify-content:space-between;"><span class="muted">Tax</span><span>${money(data.tax)}</span></div>
            <div style="display:flex;justify-content:space-between;font-size:1.15rem;font-weight:800;border-top:1px solid var(--line);padding-top:8px;"><span>Total</span><span>${money(data.total)}</span></div>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('checkoutForm').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = document.getElementById('placeOrderBtn');
    btn.disabled = true; btn.textContent = 'Processing & Mailing...';
    const fd = Object.fromEntries(new FormData(e.target));
    try {
      const res = await api('/api/checkout', {
        method: 'POST',
        body: {
          customer_name: fd.customer_name,
          email: fd.email,
          shipping_method: fd.shipping_method,
          payment_method: fd.payment_method,
          promo_code: state.promoCode,
          address: { line1: fd.line1, city: fd.city, zip: fd.zip, country: 'USA' }
        }
      });
      state.cartCount = 0;
      state.promoCode = '';
      localStorage.removeItem('stride_promo');
      syncBadges();
      app.innerHTML = `
        <div class="container" style="padding:60px 0;">
          <div class="panel" style="max-width:680px;margin:0 auto;text-align:center;padding:42px;">
            <div class="status-pill ok" style="margin-bottom:14px;">ORDER CONFIRMED</div>
            <h1 style="font-family:var(--font-display);margin:0 0 8px;">Locked in, ${esc(res.order.customer_name)}.</h1>
            <p class="muted">Order Number: <strong style="color:var(--ink);font-family:var(--font-mono);">${esc(res.order.order_number)}</strong></p>
            <p class="small">Receipt status: <span class="status-pill ${res.mail.status}">${esc(res.mail.status)}</span> (${esc(res.mail.smtp_host)})</p>
            <div style="margin-top:24px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
              <a href="/orders" data-link class="btn btn-acid">Track Order Live &rarr;</a>
              <a href="/shop" data-link class="btn btn-outline">Keep Shopping</a>
            </div>
          </div>
        </div>
      `;
      toast(`Order ${res.order.order_number} placed ✓`);
    } catch (err) {
      btn.disabled = false; btn.textContent = `Place Order — ${money(data.total)} →`;
      toast(err.message, 'error');
    }
  });
}

// ==================== 13. ORDERS TRACKING (/orders) ====================
export async function renderOrders(app) {
  const { orders } = await api('/api/orders');
  const STEPS = ['CONFIRMED','AUTHENTICATED','PACKED','SHIPPED','DELIVERED'];

  const renderList = (list) => list.length ? list.map(o => {
    const idx = Math.max(0, STEPS.indexOf(o.status));
    return `
      <div class="panel" style="margin-bottom:18px;">
        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;align-items:center;">
          <div>
            <div class="mono small muted">${esc(o.created_at)}</div>
            <strong style="font-family:var(--font-display);font-size:1.3rem;">${esc(o.order_number)}</strong>
            <span class="muted small"> · ${esc(o.email)}</span>
          </div>
          <div style="display:flex;gap:10px;align-items:center;">
            <span class="status-pill ${esc(o.status)}">${esc(o.status)}</span>
            <strong style="font-family:var(--font-display);font-size:1.2rem;">${money(o.total)}</strong>
          </div>
        </div>
        <div class="stepper">
          ${STEPS.map((st, i) => `<div class="step-item ${i <= idx ? 'done' : ''}">${st}</div>`).join('')}
        </div>
        <div style="display:flex;gap:12px;flex-wrap:wrap;">
          ${o.items.map(it => `
            <div style="display:flex;gap:10px;align-items:center;background:var(--bg-card);padding:8px 12px;border-radius:12px;">
              <img src="${esc(it.image_url)}" style="width:44px;height:38px;object-fit:cover;border-radius:7px;" />
              <div class="small"><strong>${esc(it.product_name)}</strong><div class="mono small muted">US ${esc(it.size_us)} × ${it.quantity}</div></div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }).join('') : `<div class="empty-state"><h3>No orders found yet.</h3><p class="muted">Try looking up sample order <code>STR-2026-8410</code> with email <code>zoe@stride.local</code>.</p></div>`;

  app.innerHTML = `
    <div class="container">
      <div class="page-head">
        <div class="section-kicker">// REAL-TIME DISPATCH TRACKER</div>
        <h1>Orders &amp; Tracking</h1>
        <p>Track any order by ID &amp; email, or sign in to view your full purchase vault.</p>
      </div>
      <form id="orderLookupForm" class="panel" style="margin-bottom:24px;display:flex;gap:10px;flex-wrap:wrap;">
        <input class="input" name="order_number" placeholder="STR-2026-8410" style="flex:1;min-width:180px;" required />
        <input class="input" type="email" name="email" placeholder="zoe@stride.local" style="flex:1;min-width:200px;" required />
        <button class="btn btn-dark" type="submit">Track Order</button>
      </form>
      <div id="ordersList">${renderList(orders)}</div>
    </div>
  `;

  document.getElementById('orderLookupForm').addEventListener('submit', async e => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    const res = await api(`/api/orders?order_number=${encodeURIComponent(fd.order_number)}&email=${encodeURIComponent(fd.email)}`);
    document.getElementById('ordersList').innerHTML = renderList(res.orders);
  });
}

// ==================== 14. WISHLIST (/wishlist) ====================
export async function renderWishlist(app) {
  const { items, totalValue } = await api('/api/wishlist');
  app.innerHTML = `
    <div class="container">
      <div class="page-head">
        <div class="section-kicker">// SAVED GRAIL VAULT</div>
        <h1>Wishlist (${items.length})</h1>
        <p>Total vault value: <strong>${money(totalValue)}</strong> — persisted in SQLite for your session and account.</p>
      </div>
      ${items.length
        ? `<div class="product-grid">${items.map(renderProductCard).join('')}</div>`
        : `<div class="empty-state"><h3>Your vault is empty.</h3><p class="muted">Tap the heart icon on any sneaker to save it here.</p><a href="/shop" data-link class="btn btn-dark" style="margin-top:12px;">Explore Archive &rarr;</a></div>`}
    </div>
  `;
  bindProductCardEvents(app);
}

// ==================== 15. ACCOUNT & SECURITY (/account) ====================
export async function renderAccount(app) {
  if (!state.user) {
    return navigate('/login');
  }

  const [{ orders }, { designs }] = await Promise.all([api('/api/orders'), api('/api/designs')]);
  app.innerHTML = `
    <div class="container">
      <div class="page-head" style="display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:14px;">
        <div>
          <div class="section-kicker">// ${esc(state.user.role.toUpperCase())} ACCOUNT · ${state.user.email_verified ? 'EMAIL VERIFIED' : 'UNVERIFIED'}</div>
          <h1>${esc(state.user.name)}</h1>
          <p>${esc(state.user.email)}</p>
        </div>
        <div style="display:flex;gap:10px;">
          ${state.user.role === 'admin' ? `<a href="/admin" data-link class="btn btn-acid">Admin Command Center &rarr;</a>` : ''}
          <button type="button" class="btn btn-outline" id="logoutBtn">Log Out</button>
        </div>
      </div>

      <div class="two-col-layout" style="grid-template-columns:1fr 1fr;">
        <form class="panel" id="profileForm" style="display:grid;gap:12px;">
          <h3 style="margin:0;font-family:var(--font-display);">Profile &amp; Default Shipping</h3>
          <div class="field"><label>Name</label><input class="input" name="name" value="${esc(state.user.name)}" /></div>
          <div class="field"><label>Phone</label><input class="input" name="phone" value="${esc(state.user.phone || '')}" /></div>
          <div class="field"><label>Address</label><input class="input" name="line1" value="${esc(state.user.address?.line1 || '')}" /></div>
          <div class="form-grid">
            <div class="field"><label>City</label><input class="input" name="city" value="${esc(state.user.address?.city || '')}" /></div>
            <div class="field"><label>ZIP</label><input class="input" name="zip" value="${esc(state.user.address?.zip || '')}" /></div>
          </div>
          <button class="btn btn-dark" type="submit">Save Profile</button>
        </form>

        <div class="panel" style="display:grid;gap:14px;align-content:start;">
          <h3 style="margin:0;font-family:var(--font-display);">Security &amp; 2-Step Verification</h3>
          <label style="display:flex;justify-content:space-between;align-items:center;gap:12px;background:var(--bg-card);padding:14px 16px;border-radius:14px;cursor:pointer;">
            <div>
              <strong>Email 2-Step OTP</strong>
              <div class="small muted">Require a 6-digit email code every time you sign in.</div>
            </div>
            <input type="checkbox" id="toggle2faCheck" ${state.user.two_fa_enabled ? 'checked' : ''} style="width:20px;height:20px;accent-color:var(--ink);" />
          </label>
          <div class="spec-grid" style="margin:4px 0;">
            <div class="spec-box"><span>Orders</span><strong>${orders.length}</strong></div>
            <div class="spec-box"><span>Saved 3D Builds</span><strong>${designs.length}</strong></div>
          </div>
          <a href="/orders" data-link class="btn btn-outline btn-block">View Orders &rarr;</a>
          <a href="/3d-lab" data-link class="btn btn-acid btn-block">Open 3D Sneaker Lab &rarr;</a>
        </div>
      </div>
    </div>
  `;

  document.getElementById('toggle2faCheck').addEventListener('change', async e => {
    try {
      const res = await api('/api/auth/toggle-2fa', { method: 'POST', body: { enabled: e.target.checked } });
      state.user = res.user;
      toast(e.target.checked ? 'Email 2-Step Verification ENABLED ✓' : 'Email 2-Step Verification disabled');
    } catch (err) { toast(err.message, 'error'); }
  });
  document.getElementById('logoutBtn').addEventListener('click', async () => {
    await api('/api/auth/logout', { method: 'POST' });
    state.user = null;
    syncBadges();
    toast('Signed out');
    navigate('/login');
  });
  document.getElementById('profileForm').addEventListener('submit', async e => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    const res = await api('/api/auth/profile', { method: 'PATCH', body: { name: fd.name, phone: fd.phone, address: { line1: fd.line1, city: fd.city, zip: fd.zip, country: 'USA' } } });
    state.user = res.user;
    toast('Profile updated ✓');
  });
}

// ==================== 16. JOURNAL (/journal) ====================
export async function renderJournal(app) {
  const { articles } = await api('/api/articles');
  app.innerHTML = `
    <div class="container">
      <div class="page-head">
        <div class="section-kicker">// CULTURE, FIT &amp; DESIGN</div>
        <h1>STRIDE Journal</h1>
        <p>Stories straight from the database — Y2K runners, gorpcore stress tests, sizing cheat sheets, and 3D lab notes.</p>
      </div>
      <div class="article-grid">
        ${articles.map(a => `
          <article class="article-card js-article" data-slug="${esc(a.slug)}">
            <img src="${esc(a.image_url)}" alt="${esc(a.title)}" loading="lazy" />
            <div class="article-body">
              <div class="mono small" style="color:var(--fire);">${esc(a.category)} · ${esc(a.read_time)}</div>
              <h3>${esc(a.title)}</h3>
              <p class="small muted" style="margin:0;">${esc(a.excerpt)}</p>
              <div class="mono small muted" style="margin-top:auto;padding-top:10px;">By ${esc(a.author)} · ${esc(a.published_at)}</div>
            </div>
          </article>
        `).join('')}
      </div>
    </div>
  `;
  app.querySelectorAll('.js-article').forEach(card => card.addEventListener('click', async () => {
    const { article: a } = await api(`/api/articles/${encodeURIComponent(card.dataset.slug)}`);
    openModal(a.title, `
      <img src="${esc(a.image_url)}" style="width:100%;max-height:300px;object-fit:cover;border-radius:14px;margin-bottom:16px;" />
      <div class="mono small muted" style="margin-bottom:12px;">${esc(a.category)} · BY ${esc(a.author)} · ${esc(a.published_at)}</div>
      <div style="white-space:pre-line;line-height:1.7;color:var(--ink-soft);">${esc(a.body)}</div>
    `);
  }));
}

// ==================== 17. ABOUT (/about) ====================
export function renderAbout(app) {
  app.innerHTML = `
    <div class="container">
      <div class="page-head">
        <div class="section-kicker">// THE ARCHIVE MANIFESTO</div>
        <h1>Built for rotation obsessives.</h1>
        <p>STRIDE brings 14 iconic footwear brands together under one brutalist roof — complete with live 3D inspection, SQLite inventory, and MailBuster SMTP dispatch.</p>
      </div>
      <div class="bento-grid" style="margin-bottom:36px;">
        <div class="bento-card wide dark">
          <span class="bento-meta">5-POINT LEGIT CHECK</span>
          <div class="bento-brand-title">ZERO FAKES. ZERO GUESSWORK.</div>
          <p style="color:#A1A1AA;margin:6px 0 0;">UV stitching scans, material spectrometry, box label kerning audit, insole density verification, and tamper-proof serialized NFC tags on every single pair.</p>
        </div>
        <div class="bento-card acid">
          <span class="bento-meta" style="color:#0A0A0C;">REAL-TIME STACK</span>
          <div class="bento-brand-title">THREE.JS</div>
          <p class="small" style="margin:4px 0 0;">Offline-ready procedural 3D shoe lab with exploded layers.</p>
        </div>
        <div class="bento-card">
          <span class="bento-meta">DATABASE</span>
          <div class="bento-brand-title">SQLITE</div>
          <p class="small muted" style="margin:4px 0 0;">18 normalized tables powering orders, variants, reviews, designs &amp; email logs.</p>
        </div>
      </div>
      <div class="panel">
        <h2 style="font-family:var(--font-display);margin:0 0 12px;">Global Hubs</h2>
        <div class="form-grid" style="grid-template-columns:repeat(3,1fr);">
          <div><strong>NEW YORK</strong><p class="small muted">420 Mercer St, SoHo · Open 11–8</p></div>
          <div><strong>TOKYO</strong><p class="small muted">6-14-5 Jingumae, Shibuya · Open 11–9</p></div>
          <div><strong>LONDON</strong><p class="small muted">52 Redchurch St, Shoreditch · Open 10–7</p></div>
        </div>
      </div>
    </div>
  `;
}

// ==================== 18. CONTACT (/contact) ====================
export function renderContact(app) {
  app.innerHTML = `
    <div class="container">
      <div class="page-head">
        <div class="section-kicker">// CONCIERGE &amp; SUPPORT</div>
        <h1>Hit Our Line</h1>
        <p>Every message saves to SQLite and fires an automated acknowledgement email via SMTP / MailBuster.</p>
      </div>
      <div class="two-col-layout" style="grid-template-columns:1fr 1fr;">
        <form class="panel" id="contactForm" style="display:grid;gap:14px;">
          <div class="field"><label>Name</label><input class="input" name="name" required value="${esc(state.user?.name || '')}" /></div>
          <div class="field"><label>Email</label><input class="input" type="email" name="email" required value="${esc(state.user?.email || '')}" /></div>
          <div class="field"><label>Topic</label><select class="select" name="topic"><option>Order Status</option><option>Sizing &amp; Fit</option><option>Authenticity Check</option><option>3D Lab Collab</option><option>Wholesale</option></select></div>
          <div class="field"><label>Message</label><textarea class="textarea" rows="4" name="message" required placeholder="Tell us what you need..."></textarea></div>
          <button class="btn btn-acid btn-lg" type="submit">Send Message &rarr;</button>
        </form>
        <div class="panel">
          <h3 style="font-family:var(--font-display);margin:0 0 14px;">Quick FAQ</h3>
          <div style="display:grid;gap:14px;" class="small">
            <div><strong>How fast do orders ship?</strong><p class="muted" style="margin:4px 0 0;">Pairs pass authentication within 24 hours and ship express (free $150+).</p></div>
            <div><strong>How do I hook up MailBuster SMTP?</strong><p class="muted" style="margin:4px 0 0;">Sign in as <code>admin@stride.local</code> / <code>admin123</code>, open <a href="/admin" data-link style="text-decoration:underline;font-weight:700;">/admin</a> → SMTP / MailBuster tab, enter your SMTP host/port/credentials, and click Send Test Ping.</p></div>
            <div><strong>Which promo codes work right now?</strong><p class="muted" style="margin:4px 0 0;"><code>STRIDE10</code> (10% off), <code>DROP20</code> (20% off $200+), <code>FIRST50</code> ($50 off $250+).</p></div>
          </div>
        </div>
      </div>
    </div>
  `;
  document.getElementById('contactForm').addEventListener('submit', async e => {
    e.preventDefault();
    try {
      const res = await api('/api/contact', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) });
      toast(`Message sent! Ack email: ${res.mail.status}`);
      e.target.reset();
    } catch (err) { toast(err.message, 'error'); }
  });
}

// ==================== 19. ADMIN & MAILBUSTER CONSOLE (/admin) ====================
export async function renderAdmin(app) {
  if (!state.user || state.user.role !== 'admin') {
    app.innerHTML = `
      <div class="container" style="padding:60px 0;">
        <div class="empty-state" style="max-width:520px;margin:0 auto;">
          <h3>Admin Console Locked</h3>
          <p class="muted">Sign in with demo admin credentials: <code>admin@stride.local</code> / <code>admin123</code></p>
          <a href="/account" data-link class="btn btn-acid" style="margin-top:14px;">Go to Sign In &rarr;</a>
        </div>
      </div>
    `;
    return;
  }

  let activeTab = 'overview';

  async function draw() {
    const [ov, ordRes, emailRes, smtp, promoRes, msgRes, prodRes] = await Promise.all([
      api('/api/admin/overview'),
      api('/api/admin/orders'),
      api('/api/admin/emails'),
      api('/api/admin/smtp'),
      api('/api/admin/promos'),
      api('/api/admin/messages'),
      api('/api/products?limit=60')
    ]);

    let tabBody = '';
    if (activeTab === 'overview') {
      tabBody = `
        <div class="kpi-grid">
          <div class="kpi-card"><span>Revenue</span><strong>${money(ov.kpis.revenue)}</strong></div>
          <div class="kpi-card"><span>Orders</span><strong>${ov.kpis.orders}</strong></div>
          <div class="kpi-card"><span>Sneakers in DB</span><strong>${ov.kpis.products}</strong></div>
          <div class="kpi-card"><span>Emails Logged</span><strong>${ov.kpis.emails}</strong></div>
        </div>
        <div class="two-col-layout" style="grid-template-columns:1.2fr 0.8fr;">
          <div class="panel">
            <h3 style="margin:0 0 12px;font-family:var(--font-display);">Recent Orders</h3>
            <div class="data-table-wrap">
              <table class="data-table">
                <thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th></tr></thead>
                <tbody>
                  ${ov.recentOrders.map(o => `<tr><td class="mono">${esc(o.order_number)}</td><td>${esc(o.customer_name)}</td><td><strong>${money(o.total)}</strong></td><td><span class="status-pill ${esc(o.status)}">${esc(o.status)}</span></td></tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>
          <div class="panel">
            <h3 style="margin:0 0 12px;font-family:var(--font-display);">Low Stock Alerts</h3>
            ${ov.lowStock.map(p => `<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--line);" class="small"><span><strong>${esc(p.name)}</strong><br/><span class="muted">${esc(p.brand_name)}</span></span><span class="status-pill warn">${p.stock_total} left</span></div>`).join('')}
          </div>
        </div>
      `;
    } else if (activeTab === 'orders') {
      tabBody = `
        <div class="panel data-table-wrap">
          <table class="data-table">
            <thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Status (Emails User)</th></tr></thead>
            <tbody>
              ${ordRes.orders.map(o => `
                <tr>
                  <td class="mono"><strong>${esc(o.order_number)}</strong></td>
                  <td>${esc(o.customer_name)}<br/><span class="small muted">${esc(o.email)}</span></td>
                  <td class="small">${o.items.map(i => `${esc(i.product_name)} (${esc(i.size_us)})`).join('<br/>')}</td>
                  <td><strong>${money(o.total)}</strong></td>
                  <td>
                    <select class="select select-sm js-ord-status" data-id="${o.id}">
                      ${['CONFIRMED','AUTHENTICATED','PACKED','SHIPPED','DELIVERED','CANCELLED'].map(st => `<option value="${st}" ${o.status===st?'selected':''}>${st}</option>`).join('')}
                    </select>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    } else if (activeTab === 'catalog') {
      tabBody = `
        <form class="panel" id="addProdForm" style="margin-bottom:20px;">
          <h3 style="margin:0 0 12px;font-family:var(--font-display);">+ Add New Shoe to SQLite</h3>
          <div class="form-grid" style="grid-template-columns:repeat(4,1fr);">
            <input class="input" name="name" placeholder="Shoe Name" required />
            <select class="select" name="brand_id">${state.brands.map(b => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}</select>
            <input class="input" type="number" name="price" placeholder="Price ($)" required />
            <select class="select" name="shoe_style"><option value="runner">Runner 3D</option><option value="high">High 3D</option><option value="low">Low 3D</option><option value="trail">Trail 3D</option><option value="boot">Boot 3D</option></select>
          </div>
          <button class="btn btn-acid btn-sm" type="submit" style="margin-top:12px;">Create Sneaker</button>
        </form>
        <div class="panel data-table-wrap">
          <table class="data-table">
            <thead><tr><th>SKU</th><th>Model</th><th>Brand</th><th>Price</th><th>Stock</th><th></th></tr></thead>
            <tbody>
              ${prodRes.products.map(p => `<tr><td class="mono small">${esc(p.sku)}</td><td><strong>${esc(p.name)}</strong></td><td>${esc(p.brand_name)}</td><td>${money(p.price)}</td><td>${p.stock_total}</td><td><button type="button" class="btn btn-outline btn-sm js-del-prod" data-id="${p.id}">Delete</button></td></tr>`).join('')}
            </tbody>
          </table>
        </div>
      `;
    } else if (activeTab === 'smtp') {
      tabBody = `
        <div class="two-col-layout" style="grid-template-columns:0.9fr 1.1fr;">
          <div class="panel">
            <h3 style="margin:0 0 6px;font-family:var(--font-display);">SMTP / MailBuster Relay</h3>
            <p class="small muted" style="margin:0 0 14px;">Supports MailBuster SMTP (<code>smtp.mailbuster.com:587</code>), local Mailpit (<code>127.0.0.1:1025</code>), or Mailtrap. Leave host blank to use the built-in Outbox Inspector.</p>
            <form id="smtpForm" style="display:grid;gap:10px;">
              <div class="field"><label>SMTP Host</label><input class="input" name="host" value="${esc(smtp.host)}" placeholder="smtp.mailbuster.com or 127.0.0.1" /></div>
              <div class="form-grid">
                <div class="field"><label>Port</label><input class="input" type="number" name="port" value="${smtp.port}" /></div>
                <div class="field"><label>Secure (SSL 465)</label><select class="select" name="secure"><option value="false" ${!smtp.secure?'selected':''}>false (STARTTLS)</option><option value="true" ${smtp.secure?'selected':''}>true (TLS)</option></select></div>
              </div>
              <div class="field"><label>SMTP Username</label><input class="input" name="user" value="${esc(smtp.user)}" placeholder="MailBuster API / SMTP user" /></div>
              <div class="field"><label>SMTP Password / Key</label><input class="input" type="password" name="pass" value="${esc(smtp.pass)}" placeholder="Leave blank for local catcher" /></div>
              <div class="field"><label>From Address</label><input class="input" name="from" value="${esc(smtp.from)}" /></div>
              <button class="btn btn-dark" type="submit">Save SMTP Config</button>
            </form>
            <hr style="border:none;border-top:1px solid var(--line);margin:18px 0;" />
            <form id="smtpTestForm" style="display:flex;gap:8px;">
              <input class="input" type="email" name="to" value="${esc(state.user.email)}" required />
              <button class="btn btn-acid" type="submit">Send Test Ping</button>
            </form>
          </div>

          <div class="panel">
            <h3 style="margin:0 0 12px;font-family:var(--font-display);">Live Outbox Inspector (${emailRes.emails.length})</h3>
            <div class="data-table-wrap">
              <table class="data-table">
                <thead><tr><th>Recipient</th><th>Subject</th><th>Status</th><th></th></tr></thead>
                <tbody>
                  ${emailRes.emails.map(em => `
                    <tr>
                      <td class="small">${esc(em.recipient)}</td>
                      <td class="small"><strong>${esc(em.subject)}</strong><br/><span class="muted">${esc(em.smtp_host)}</span></td>
                      <td><span class="status-pill ${esc(em.status)}">${esc(em.status)}</span></td>
                      <td><button type="button" class="btn btn-outline btn-sm js-view-email" data-id="${em.id}">Preview</button></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
    } else if (activeTab === 'promos') {
      tabBody = `
        <div class="two-col-layout" style="grid-template-columns:1fr 1fr;">
          <div class="panel">
            <h3 style="margin:0 0 12px;font-family:var(--font-display);">Promo Codes</h3>
            ${promoRes.promos.map(pr => `<div style="display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--line);"><div><strong class="mono">${esc(pr.code)}</strong><div class="small muted">${esc(pr.description)}</div></div><span class="status-pill ok">${pr.discount_type==='percent'?pr.value+'%':'$'+pr.value} OFF</span></div>`).join('')}
            <form id="promoCreateForm" style="display:grid;gap:10px;margin-top:16px;">
              <input class="input" name="code" placeholder="NEWCODE25" required />
              <div class="form-grid">
                <select class="select" name="discount_type"><option value="percent">Percent %</option><option value="fixed">Fixed $</option></select>
                <input class="input" type="number" name="value" placeholder="Value" required />
              </div>
              <input class="input" type="number" name="min_subtotal" placeholder="Min subtotal ($)" value="0" />
              <input class="input" name="description" placeholder="Short description" />
              <button class="btn btn-acid btn-sm" type="submit">Add / Update Code</button>
            </form>
          </div>
          <div class="panel">
            <h3 style="margin:0 0 12px;font-family:var(--font-display);">Contact Messages (${msgRes.messages.length})</h3>
            ${msgRes.messages.length ? msgRes.messages.map(m => `<div style="padding:10px 0;border-bottom:1px solid var(--line);" class="small"><strong>${esc(m.name)}</strong> <span class="muted">(${esc(m.email)}) · ${esc(m.topic)}</span><p style="margin:4px 0 0;">${esc(m.message)}</p></div>`).join('') : '<p class="muted small">No messages yet.</p>'}
          </div>
        </div>
      `;
    }

    app.innerHTML = `
      <div class="container">
        <div class="page-head">
          <div class="section-kicker">// ADMIN &amp; MAILBUSTER CONTROL</div>
          <h1>Command Center</h1>
          <p>Manage inventory, orders, promos, and live SMTP / MailBuster email delivery.</p>
        </div>
        <div class="tabs">
          ${[['overview','Overview'],['orders','Orders'],['catalog','Catalog CRUD'],['smtp','SMTP / MailBuster'],['promos','Promos &amp; Inbox']].map(([k, lbl]) => `<button type="button" class="tab-btn ${activeTab===k?'active':''} js-tab" data-tab="${k}">${lbl}</button>`).join('')}
        </div>
        ${tabBody}
      </div>
    `;

    app.querySelectorAll('.js-tab').forEach(b => b.addEventListener('click', () => { activeTab = b.dataset.tab; draw(); }));
    app.querySelectorAll('.js-ord-status').forEach(sel => sel.addEventListener('change', async () => {
      const res = await api(`/api/admin/orders/${sel.dataset.id}`, { method: 'PATCH', body: { status: sel.value } });
      toast(`Order updated → ${sel.value} (Mail: ${res.mail.status})`);
      draw();
    }));
    document.getElementById('addProdForm')?.addEventListener('submit', async e => {
      e.preventDefault();
      await api('/api/admin/products', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) });
      toast('Sneaker added to SQLite ✓');
      draw();
    });
    app.querySelectorAll('.js-del-prod').forEach(b => b.addEventListener('click', async () => {
      await api(`/api/admin/products/${b.dataset.id}`, { method: 'DELETE' });
      toast('Product deleted');
      draw();
    }));
    document.getElementById('smtpForm')?.addEventListener('submit', async e => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target));
      fd.secure = fd.secure === 'true';
      fd.port = Number(fd.port);
      await api('/api/admin/smtp', { method: 'POST', body: fd });
      toast('SMTP / MailBuster configuration saved ✓');
      draw();
    });
    document.getElementById('smtpTestForm')?.addEventListener('submit', async e => {
      e.preventDefault();
      const to = new FormData(e.target).get('to');
      const res = await api('/api/admin/smtp/test', { method: 'POST', body: { to } });
      toast(`Test ping result: ${res.mail.status}`);
      draw();
    });
    app.querySelectorAll('.js-view-email').forEach(b => b.addEventListener('click', async () => {
      const { email } = await api(`/api/admin/emails/${b.dataset.id}`);
      openModal(`Email Preview: ${email.subject}`, `
        <div class="mono small muted" style="margin-bottom:10px;">
          To: ${esc(email.recipient)} · Status: <strong>${esc(email.status)}</strong><br/>
          Host: ${esc(email.smtp_host)} · ${esc(email.smtp_response || '')}
          ${email.error_text ? `<br/><span style="color:var(--fire);">Error: ${esc(email.error_text)}</span>` : ''}
        </div>
        <iframe class="email-preview-frame" srcdoc="${esc(email.html_body || '')}"></iframe>
      `);
    }));
    document.getElementById('promoCreateForm')?.addEventListener('submit', async e => {
      e.preventDefault();
      await api('/api/admin/promos', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) });
      toast('Promo code saved ✓');
      draw();
    });
  }

  await draw();
}
