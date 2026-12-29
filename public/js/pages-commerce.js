import { state, CURRENCIES, api, esc, money, toast, addToCart, syncBadges, openModal, navigate } from './store.js';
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
  const remaining = 0;

  app.innerHTML = `
    <div class="container">
      <div class="page-head">
        <div class="section-kicker">// SHOPPING BAG</div>
        <h1>Your Bag (${data.itemCount})</h1>
        <p>Standard delivery is <strong>FREE on every order</strong>.</p>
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
    try {
      await api(`/api/cart/${b.dataset.id}`, { method: 'PATCH', body: { quantity: Number(b.dataset.q) } });
      renderCart(app);
    } catch (err) { toast(err.message, 'error'); }
  }));
  app.querySelectorAll('.js-rm').forEach(b => b.addEventListener('click', async () => {
    try {
      await api(`/api/cart/${b.dataset.id}`, { method: 'DELETE' });
      renderCart(app);
    } catch (err) { toast(err.message, 'error'); }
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
  const [data, payCfg] = await Promise.all([
    api(`/api/cart${qs}`),
    api('/api/payments/config').catch(() => ({ razorpayEnabled: false, mode: 'test' }))
  ]);
  if (!data.items.length) {
    app.innerHTML = `<div class="container" style="padding:60px 0;"><div class="empty-state"><h3>Nothing to check out yet.</h3><a href="/shop" data-link class="btn btn-dark" style="margin-top:12px;">Browse Shoes &rarr;</a></div></div>`;
    return;
  }

  const showConfirmation = (res) => {
    state.cartCount = 0;
    state.promoCode = '';
    localStorage.removeItem('stride_promo');
    syncBadges();
    app.innerHTML = `
      <div class="container" style="padding:60px 0;">
        <div class="panel auth-card-solo" style="max-width:680px;text-align:center;padding:42px;">
          <div class="status-pill ok" style="margin-bottom:14px;">ORDER CONFIRMED</div>
          <h1 style="font-family:var(--font-display);margin:0 0 8px;">Locked in, ${esc(res.order.customer_name)}.</h1>
          <p class="muted">Order Number: <strong style="color:var(--ink);font-family:var(--font-mono);">${esc(res.order.order_number)}</strong></p>
          ${res.order.payment_ref ? `<p class="small">Payment Ref: <code class="mono">${esc(res.order.payment_ref)}</code></p>` : ''}
          <p class="small">Receipt status: <span class="status-pill ${esc(res.mail.status)}">${esc(res.mail.status)}</span></p>
          <div style="margin-top:24px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
            <a href="/orders" data-link class="btn btn-acid">Track Order Live &rarr;</a>
            <a href="/shop" data-link class="btn btn-outline">Keep Shopping</a>
          </div>
        </div>
      </div>
    `;
    toast(`Order ${res.order.order_number} confirmed ✓`);
  };

  app.innerHTML = `
    <div class="container">
      <div class="page-head">
        <div class="section-kicker">// ENCRYPTED CHECKOUT · ${payCfg.razorpayEnabled ? `RAZORPAY ${payCfg.mode.toUpperCase()}` : 'COD & DEMO'}</div>
        <h1>Checkout</h1>
        <p>Pay securely via ${payCfg.razorpayEnabled ? '<strong>Razorpay (UPI, GPay, PhonePe, Cards, Netbanking)</strong> or ' : ''}Cash on Delivery. Instant HTML receipt sent from <strong>strideculture3@gmail.com</strong>.</p>
      </div>
      <div class="two-col-layout">
        <form id="checkoutForm" class="panel" style="display:grid;gap:18px;">
          <h3 style="margin:0;font-family:var(--font-display);">1. Contact &amp; Shipping</h3>
          <div class="form-grid">
            <div class="field"><label>Full Name</label><input class="input" name="customer_name" required value="${esc(state.user?.name || '')}" placeholder="Your Name" /></div>
            <div class="field"><label>Email (Receipt Sent Here)</label><input class="input" type="email" name="email" required value="${esc(state.user?.email || '')}" placeholder="you@domain.com" /></div>
            <div class="field"><label>Phone (For UPI / Courier)</label><input class="input" type="tel" name="phone" value="${esc(state.user?.phone || '')}" placeholder="+91 98765 43210" /></div>
            <div class="field"><label>City</label><input class="input" name="city" required value="${esc(state.user?.address?.city || '')}" placeholder="Mumbai" /></div>
            <div class="field full"><label>Street Address</label><input class="input" name="line1" required value="${esc(state.user?.address?.line1 || '')}" placeholder="Street, Flat / Building" /></div>
            <div class="field"><label>State / Postal Code</label><input class="input" name="zip" required value="${esc(state.user?.address?.zip || '')}" placeholder="400001" /></div>
          </div>

          <h3 style="margin:8px 0 0;font-family:var(--font-display);">2. Delivery Speed</h3>
          <div class="delivery-grid">
            <label class="panel" style="padding:14px;cursor:pointer;display:flex;gap:8px;align-items:center;">
              <input type="radio" name="shipping_method" value="standard" checked />
              <div><strong>Standard (3–5 days)</strong><div class="small muted">FREE</div></div>
            </label>
            <label class="panel" style="padding:14px;cursor:pointer;display:flex;gap:8px;align-items:center;">
              <input type="radio" name="shipping_method" value="express" />
              <div><strong>Express Air (1–2 days)</strong><div class="small muted">${money(24)}</div></div>
            </label>
          </div>

          <h3 style="margin:8px 0 0;font-family:var(--font-display);">3. Payment Method</h3>
          <div style="display:grid;gap:10px;">
            ${payCfg.razorpayEnabled ? `
              <label class="panel" style="padding:14px;cursor:pointer;display:flex;gap:10px;align-items:center;border-color:var(--ink);">
                <input type="radio" name="payment_method" value="razorpay" checked />
                <div><strong>Razorpay Secure (${esc(payCfg.mode.toUpperCase())})</strong><div class="small muted">UPI · GPay · PhonePe · Paytm · Visa / Mastercard / RuPay · Netbanking</div></div>
              </label>
            ` : `
              <label class="panel" style="padding:14px;cursor:pointer;display:flex;gap:10px;align-items:center;border-color:var(--ink);">
                <input type="radio" name="payment_method" value="stride_pay" checked />
                <div><strong>UPI / QR, Card &amp; Netbanking</strong><div class="small muted">STRIDE Pay Gateway · GPay · PhonePe · Paytm · Visa / RuPay · Zero setup</div></div>
              </label>
            `}
            <label class="panel" style="padding:14px;cursor:pointer;display:flex;gap:10px;align-items:center;">
              <input type="radio" name="payment_method" value="cod" />
              <div><strong>Cash on Delivery (COD)</strong><div class="small muted">Pay when your verified pair arrives</div></div>
            </label>
          </div>

          <button type="submit" class="btn btn-acid btn-lg btn-block" id="placeOrderBtn">Pay ${money(data.total)} &rarr;</button>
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
            <div style="display:flex;justify-content:space-between;"><span class="muted">Shipping</span><span id="coShipFee">FREE</span></div>
            <div style="display:flex;justify-content:space-between;"><span class="muted">Tax</span><span>${money(data.tax)}</span></div>
            <div style="display:flex;justify-content:space-between;font-size:1.15rem;font-weight:800;border-top:1px solid var(--line);padding-top:8px;"><span>Total (${esc(state.currency)})</span><span id="coTotalVal">${money(data.total)}</span></div>
          </div>
        </div>
      </div>
    </div>
  `;

  let activeTotalUsd = data.total;
  const syncShippingTotal = () => {
    const sel = document.querySelector('#checkoutForm [name="shipping_method"]:checked');
    const shipUsd = sel?.value === 'express' ? 24 : 0;
    activeTotalUsd = Number((data.total + shipUsd).toFixed(2));
    const shipEl = document.getElementById('coShipFee');
    const totalEl = document.getElementById('coTotalVal');
    const payBtn = document.getElementById('placeOrderBtn');
    if (shipEl) shipEl.textContent = shipUsd === 0 ? 'FREE' : money(shipUsd);
    if (totalEl) totalEl.textContent = money(activeTotalUsd);
    if (payBtn && !payBtn.disabled) payBtn.textContent = `Pay ${money(activeTotalUsd)} →`;
  };
  app.querySelectorAll('#checkoutForm [name="shipping_method"]').forEach(r => r.addEventListener('change', syncShippingTotal));

  document.getElementById('checkoutForm').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = document.getElementById('placeOrderBtn');
    const fd = Object.fromEntries(new FormData(e.target));
    const resetBtn = () => { btn.disabled = false; btn.textContent = `Pay ${money(activeTotalUsd)} →`; };
    const commonPayload = {
      customer_name: fd.customer_name,
      email: fd.email,
      phone: fd.phone || '',
      shipping_method: fd.shipping_method,
      promo_code: state.promoCode,
      currency: state.currency,
      address: { line1: fd.line1, city: fd.city, zip: fd.zip, country: state.currency === 'INR' ? 'India' : 'USA' }
    };

    btn.disabled = true; btn.textContent = 'Preparing payment...';

    if (fd.payment_method === 'razorpay' && payCfg.razorpayEnabled) {
      try {
        if (!window.Razorpay) {
          await new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = 'https://checkout.razorpay.com/v1/checkout.js';
            s.onload = resolve;
            s.onerror = () => reject(new Error('Could not load Razorpay checkout SDK.'));
            document.head.appendChild(s);
          });
        }
        const rzpOrder = await api('/api/payments/razorpay/order', {
          method: 'POST',
          body: { promo_code: state.promoCode, shipping_method: fd.shipping_method, currency: state.currency }
        });
        const rzp = new window.Razorpay({
          key: rzpOrder.key_id,
          amount: rzpOrder.amount,
          currency: rzpOrder.currency,
          name: 'STRIDE Culture',
          description: `Footwear Order (${data.itemCount} item${data.itemCount === 1 ? '' : 's'})`,
          order_id: rzpOrder.order_id,
          prefill: { name: fd.customer_name, email: fd.email, contact: fd.phone || '' },
          theme: { color: '#0A0A0C' },
          config: rzpOrder.currency === 'INR' ? {
            display: {
              blocks: {
                upi: { name: 'Pay via UPI', instruments: [{ method: 'upi' }] },
                other: { name: 'Cards, Netbanking & Wallets', instruments: [{ method: 'card' }, { method: 'netbanking' }, { method: 'wallet' }] }
              },
              sequence: ['block.upi', 'block.other'],
              preferences: { show_default_blocks: true }
            }
          } : undefined,
          modal: { ondismiss: () => { resetBtn(); toast('Payment cancelled', 'error'); } },
          handler: async (response) => {
            btn.textContent = 'Verifying payment...';
            try {
              const verified = await api('/api/payments/razorpay/verify', {
                method: 'POST',
                body: { ...commonPayload, ...response }
              });
              showConfirmation(verified);
            } catch (err) {
              resetBtn();
              toast(err.message, 'error');
            }
          }
        });
        rzp.on('payment.failed', (resp) => {
          resetBtn();
          toast(resp.error?.description || 'Payment failed', 'error');
        });
        rzp.open();
      } catch (err) {
        resetBtn();
        toast(err.message, 'error');
      }
      return;
    }

    if (fd.payment_method === 'stride_pay') {
      resetBtn();
      openStridePayModal({
        totalUsd: activeTotalUsd,
        upiId: payCfg.upiId || 'strideculture@upi',
        isLiveUpi: Boolean(payCfg.upiId),
        email: fd.email,
        onCancel: () => toast('Payment cancelled', 'error'),
        onConfirm: async (method, ref) => {
          const res = await api('/api/checkout', {
            method: 'POST',
            body: { ...commonPayload, payment_method: method, payment_ref: ref }
          });
          showConfirmation(res);
        }
      });
      return;
    }

    try {
      const res = await api('/api/checkout', {
        method: 'POST',
        body: { ...commonPayload, payment_method: fd.payment_method }
      });
      showConfirmation(res);
    } catch (err) {
      resetBtn();
      toast(err.message, 'error');
    }
  });
}

function openStridePayModal({ totalUsd, upiId, isLiveUpi, email, onConfirm, onCancel }) {
  const inrAmt = Math.round(totalUsd * (CURRENCIES.INR?.rate || 84.5));
  const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent('STRIDE Culture')}&am=${inrAmt}&cu=INR&tn=${encodeURIComponent('STRIDE Footwear Order')}`;
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(upiUri)}`;
  let tab = 'upi';
  let selectedBank = 'HDFC Bank';

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.style.zIndex = '260';

  const close = (cancelled = false) => {
    backdrop.remove();
    if (cancelled && onCancel) onCancel();
  };

  const renderInner = () => {
    let bodyHtml = '';
    if (tab === 'upi') {
      bodyHtml = `
        <div class="qr-frame"><img src="${qrUrl}" alt="UPI QR Code" /></div>
        <div class="upi-apps">
          <span class="upi-app-chip">GPay</span>
          <span class="upi-app-chip">PhonePe</span>
          <span class="upi-app-chip">Paytm</span>
          <span class="upi-app-chip">BHIM</span>
        </div>
        <p class="small muted" style="text-align:center;margin:0 0 12px;">
          ${isLiveUpi ? `Scan with any UPI app to pay <strong>₹${inrAmt.toLocaleString('en-IN')}</strong> to <code>${esc(upiId)}</code>` : `Sandbox QR preview · Payee: <code>${esc(upiId)}</code> (₹${inrAmt.toLocaleString('en-IN')})`}
        </p>
        <div class="field" style="margin-bottom:10px;">
          <label>Enter UPI ID or 12-digit UTR Ref</label>
          <input class="input" id="spUpiInput" placeholder="${isLiveUpi ? 'Enter UTR after paying (e.g. 4361...)' : 'yourname@okaxis'}" value="${isLiveUpi ? '' : 'demo@okaxis'}" />
        </div>
        <button type="button" class="btn btn-acid btn-lg btn-block" id="spPayUpiBtn">${isLiveUpi ? 'I Have Paid — Confirm Order →' : `Pay ${money(totalUsd)} via UPI →`}</button>
        <p class="small muted" style="text-align:center;margin:10px 0 0;font-size:0.75rem;">${isLiveUpi ? 'Order confirmation email sent immediately after submitting.' : 'Sandbox payment — no real money is debited.'}</p>
      `;
    } else if (tab === 'card') {
      bodyHtml = `
        <form id="spCardForm" style="display:grid;gap:10px;">
          <div class="field"><label>Card Number</label><input class="input mono" id="spCardNum" maxlength="19" placeholder="4242 4242 4242 4242" value="4242 4242 4242 4242" required /></div>
          <div class="form-grid">
            <div class="field"><label>Expiry</label><input class="input mono" maxlength="5" placeholder="12/28" value="12/28" required /></div>
            <div class="field"><label>CVV</label><input class="input mono" maxlength="4" placeholder="123" value="123" required /></div>
          </div>
          <div class="field"><label>Name on Card</label><input class="input" placeholder="CARDHOLDER NAME" required value="STRIDE MEMBER" /></div>
          <button type="submit" class="btn btn-acid btn-lg btn-block">Pay ${money(totalUsd)} with Card →</button>
          <p class="small muted" style="text-align:center;margin:0;font-size:0.75rem;">Sandbox test card — no real charge.</p>
        </form>
      `;
    } else {
      const banks = ['HDFC Bank', 'ICICI Bank', 'State Bank (SBI)', 'Axis Bank', 'Kotak Mahindra', 'Punjab National'];
      bodyHtml = `
        <div class="bank-grid">
          ${banks.map(b => `<button type="button" class="bank-btn ${b===selectedBank?'active':''}" data-bank="${esc(b)}">${esc(b)}</button>`).join('')}
        </div>
        <button type="button" class="btn btn-acid btn-lg btn-block" id="spPayBankBtn">Pay ${money(totalUsd)} via ${esc(selectedBank)} →</button>
        <p class="small muted" style="text-align:center;margin:10px 0 0;font-size:0.75rem;">Sandbox Netbanking — instant simulated authorization.</p>
      `;
    }

    backdrop.innerHTML = `
      <div class="pay-modal" role="dialog" aria-label="STRIDE Pay Checkout">
        <div class="pay-modal-head">
          <div>
            <div class="pay-brand">STRIDE PAY <span style="color:var(--acid);">//</span></div>
            <div class="mono small" style="color:#A1A1AA;">${esc(email)}</div>
          </div>
          <div style="text-align:right;display:flex;align-items:center;gap:12px;">
            <div class="pay-amount">${money(totalUsd)}</div>
            <button type="button" class="icon-btn" id="spCloseBtn" style="color:#fff;border-color:rgba(255,255,255,0.25);">&times;</button>
          </div>
        </div>
        <div class="pay-tabs">
          <button type="button" class="pay-tab ${tab==='upi'?'active':''}" data-t="upi">UPI / QR</button>
          <button type="button" class="pay-tab ${tab==='card'?'active':''}" data-t="card">CARD</button>
          <button type="button" class="pay-tab ${tab==='bank'?'active':''}" data-t="bank">NETBANKING</button>
        </div>
        <div class="pay-body">${bodyHtml}</div>
      </div>
    `;

    backdrop.querySelector('#spCloseBtn').addEventListener('click', () => close(true));
    backdrop.querySelectorAll('.pay-tab').forEach(b => b.addEventListener('click', () => { tab = b.dataset.t; renderInner(); }));
    backdrop.querySelectorAll('.bank-btn').forEach(b => b.addEventListener('click', () => { selectedBank = b.dataset.bank; renderInner(); }));

    const runPayment = async (method, ref, label) => {
      backdrop.querySelector('.pay-body').innerHTML = `
        <div class="pay-processing">
          <div class="pay-spinner"></div>
          <strong style="font-family:var(--font-display);font-size:1.2rem;">${esc(label)}</strong>
          <p class="small muted" style="margin:6px 0 0;">Securing your order &amp; sending receipt...</p>
        </div>
      `;
      await new Promise(r => setTimeout(r, 1500));
      try {
        await onConfirm(method, ref);
        close(false);
      } catch (err) {
        toast(err.message, 'error');
        renderInner();
      }
    };

    backdrop.querySelector('#spPayUpiBtn')?.addEventListener('click', () => {
      const val = backdrop.querySelector('#spUpiInput').value.trim();
      if (!val) return toast(isLiveUpi ? 'Enter your UTR reference number.' : 'Enter a UPI ID (e.g. name@okaxis).', 'error');
      const ref = isLiveUpi ? `UTR-${val}` : `UPI-${Math.floor(100000 + Math.random() * 899999)}`;
      runPayment('upi', ref, 'Verifying UPI payment...');
    });
    backdrop.querySelector('#spCardForm')?.addEventListener('submit', e => {
      e.preventDefault();
      runPayment('card', `CARD-${Math.floor(100000 + Math.random() * 899999)}`, 'Authorizing card...');
    });
    backdrop.querySelector('#spPayBankBtn')?.addEventListener('click', () => {
      runPayment('netbanking', `NB-${selectedBank.slice(0, 4).toUpperCase()}-${Math.floor(100000 + Math.random() * 899999)}`, `Connecting to ${selectedBank}...`);
    });
  };

  renderInner();
  document.body.appendChild(backdrop);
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
        <input class="input" name="order_number" placeholder="STR-2026-8410" style="flex:1 1 180px;min-width:0;" required />
        <input class="input" type="email" name="email" placeholder="zoe@stride.local" style="flex:1 1 200px;min-width:0;" required />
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

      <div class="two-col-even">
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
        <div class="form-grid-3">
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
      <div class="two-col-even">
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
            <div><strong>Can I return or exchange a pair?</strong><p class="muted" style="margin:4px 0 0;">Unworn pairs with the STRIDE verification tag intact qualify for 14-day hassle-free exchanges.</p></div>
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
