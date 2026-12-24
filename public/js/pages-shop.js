import { state, api, esc, money, toast, addToCart, toggleWishlist, toggleCompare, openModal } from './store.js';
import { renderProductCard, bindProductCardEvents, renderSizeGuideHtml } from './components.js';
import { Sneaker3DViewer } from './shoe3d.js';

function formatCountdown(targetIso) {
  const diff = Math.max(0, new Date(targetIso).getTime() - Date.now());
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  return {
    d: String(d).padStart(2, '0'),
    h: String(h).padStart(2, '0'),
    m: String(m).padStart(2, '0'),
    s: String(s).padStart(2, '0')
  };
}

// ==================== 1. HOME (/) ====================
export async function renderHome(app) {
  const [featRes, dropRes] = await Promise.all([
    api('/api/products?featured=1&limit=8'),
    api('/api/drops')
  ]);
  const featured = featRes.products;
  const nextDrop = dropRes.drops[0];

  app.innerHTML = `
    <section class="hero">
      <div class="container hero-grid">
        <div class="hero-copy">
          <div class="eyebrow"><span class="pulse"></span> AW26 ARCHIVE · 14 GLOBAL BRANDS LIVE</div>
          <h1>ROTATE <span class="highlight">EVERY</span><br/>SILHOUETTE.</h1>
          <p class="hero-sub">Nike, Jordan, Adidas, New Balance, ASICS, Salomon, Puma, On, Hoka, Vans, Converse, Reebok, Timberland &amp; Dr. Martens — all 5-point verified, inspectable in real-time 3D, shipped straight to your door.</p>
          <div class="hero-ctas">
            <a href="/shop" data-link class="btn btn-dark btn-lg">Shop All Drops &rarr;</a>
            <a href="/3d-lab" data-link class="btn btn-acid btn-lg">Open 3D Lab ✦</a>
            <a href="/drops" data-link class="btn btn-outline btn-lg">Release Calendar</a>
          </div>
          <div class="hero-stats">
            <div><strong>14</strong><span>Iconic Brands</span></div>
            <div><strong>360°</strong><span>Interactive 3D</span></div>
            <div><strong>100%</strong><span>Legit Checked</span></div>
          </div>
        </div>

        <div class="hero-stage">
          <div class="hero-stage-badge">
            <span style="color:var(--acid);">● LIVE 3D</span>
            <span>DRAG TO ORBIT · SCROLL TO ZOOM</span>
          </div>
          <div class="hero-3d-canvas" id="hero3dCanvas"></div>
          <div class="hero-stage-controls">
            <div>
              <div class="mono small" style="color:var(--acid);">AIR VOLT P-6000 // LAB</div>
              <div style="font-size:0.8rem;color:#A1A1AA;">Swap live colorway &amp; silhouette</div>
            </div>
            <div class="swatch-row">
              <button class="swatch-dot active" data-style="high" data-u="#F4F3EF" data-a="#D8FF2A" data-o="#141416" style="background:linear-gradient(135deg,#F4F3EF,#D8FF2A);" title="Blueprint High"></button>
              <button class="swatch-dot" data-style="runner" data-u="#D4D6DC" data-a="#D8FF2A" data-o="#141416" style="background:linear-gradient(135deg,#D4D6DC,#D8FF2A);" title="Runner Wireframe"></button>
              <button class="swatch-dot" data-style="trail" data-u="#5F664D" data-a="#EA580C" data-o="#171717" style="background:linear-gradient(135deg,#5F664D,#EA580C);" title="Moss Gorp Trail"></button>
              <button class="swatch-dot" data-style="low" data-u="#1F4ED8" data-a="#FFFFFF" data-o="#9B6B3B" style="background:linear-gradient(135deg,#1F4ED8,#9B6B3B);" title="Cobalt Terrace Low"></button>
              <button type="button" class="btn btn-acid btn-sm" id="heroExplodeBtn">Explode</button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <div class="brand-marquee">
      <div class="brand-marquee-track">
        ${[...state.brands, ...state.brands].map(b => `<a href="/brands/${esc(b.slug)}" data-link>${esc(b.name.toUpperCase())}</a>`).join('')}
      </div>
    </div>

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div>
            <div class="section-kicker">// TRENDING ROTATION</div>
            <h2>Hover to tilt. Click to lock.</h2>
          </div>
          <a href="/shop" data-link class="btn btn-outline">Explore All Pairs &rarr;</a>
        </div>
        <div class="product-grid">${featured.map(renderProductCard).join('')}</div>
      </div>
    </section>

    ${nextDrop ? `
      <section class="section-tight">
        <div class="container">
          <div class="drop-banner reveal">
            <div>
              <div class="eyebrow" style="background:rgba(255,59,31,0.2);border-color:var(--fire);color:#fff;">
                <span class="pulse"></span> NEXT LIMITED RELEASE
              </div>
              <h2 style="font-family:var(--font-display);font-size:clamp(2rem,4vw,3.3rem);line-height:1;margin:0 0 10px;">${esc(nextDrop.name)}</h2>
              <p style="color:#C4C4CC;max-width:480px;margin:0;">${esc(nextDrop.brand_name)} · ${esc(nextDrop.colorway)} · Retail <strong>${money(nextDrop.price)}</strong></p>
              <div class="countdown-row" id="heroCountdown" data-target="${esc(nextDrop.drop_at)}">
                <div class="cd-box"><strong data-k="d">00</strong><span>DAYS</span></div>
                <div class="cd-box"><strong data-k="h">00</strong><span>HRS</span></div>
                <div class="cd-box"><strong data-k="m">00</strong><span>MIN</span></div>
                <div class="cd-box"><strong data-k="s">00</strong><span>SEC</span></div>
              </div>
              <div style="display:flex;gap:10px;flex-wrap:wrap;">
                <a href="/drops" data-link class="btn btn-acid">Notify Me via MailBuster SMTP &rarr;</a>
                <a href="/product/${esc(nextDrop.slug)}" data-link class="btn btn-outline" style="color:#fff;border-color:rgba(255,255,255,0.3);">Inspect Specs</a>
              </div>
            </div>
            <div style="border-radius:20px;overflow:hidden;border:1px solid rgba(255,255,255,0.14);">
              <img src="${esc(nextDrop.image_url)}" alt="${esc(nextDrop.name)}" style="width:100%;aspect-ratio:4/3;object-fit:cover;" />
            </div>
          </div>
        </div>
      </section>
    ` : ''}

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div>
            <div class="section-kicker">// BRAND DIRECTORY BENTO</div>
            <h2>Every brand that matters.</h2>
          </div>
          <a href="/brands" data-link class="btn btn-outline">All 14 Brands &rarr;</a>
        </div>
        <div class="bento-grid">
          <a href="/brands/nike" data-link class="bento-card wide dark reveal">
            <span class="bento-meta">USA · EST 1964</span>
            <div class="bento-brand-title">NIKE // AIR ARCHIVE</div>
            <p style="margin:6px 0 0;color:#A1A1AA;">Y2K chrome runners &amp; vintage court lows.</p>
          </a>
          <a href="/brands/salomon" data-link class="bento-card reveal">
            <span class="bento-meta">FRANCE · TRAIL</span>
            <div class="bento-brand-title">SALOMON</div>
          </a>
          <a href="/3d-lab" data-link class="bento-card acid reveal">
            <span class="bento-meta" style="color:#0A0A0C;">INTERACTIVE WEBGL</span>
            <div class="bento-brand-title">3D LAB ✦</div>
            <p style="margin:4px 0 0;font-size:0.85rem;">Customize 5 zones &amp; email your spec.</p>
          </a>
          <a href="/brands/jordan" data-link class="bento-card reveal">
            <span class="bento-meta">COURT GRAILS</span>
            <div class="bento-brand-title">JORDAN</div>
          </a>
          <a href="/brands/new-balance" data-link class="bento-card reveal">
            <span class="bento-meta">MADE IN USA</span>
            <div class="bento-brand-title">NB 990v6</div>
          </a>
          <a href="/brands/adidas" data-link class="bento-card wide reveal">
            <span class="bento-meta">GERMANY · EST 1949</span>
            <div class="bento-brand-title">ADIDAS ORIGINALS</div>
            <p style="margin:6px 0 0;opacity:0.75;">Terrace cobalt suede &amp; monochrome knit speed.</p>
          </a>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div>
            <div class="section-kicker">// AW26 STREET EDITORIAL</div>
            <h2>Shot on concrete. Shop the fit.</h2>
          </div>
          <a href="/lookbook" data-link class="btn btn-outline">Full Lookbook &rarr;</a>
        </div>
        <div class="lookbook-grid">
          ${state.lookbook.map(lk => `
            <div class="look-card reveal">
              <img src="${esc(lk.image_url)}" alt="${esc(lk.title)}" loading="lazy" />
              <div class="look-overlay">
                <span class="mono small" style="color:var(--acid);">${esc(lk.season)}</span>
                <h3>${esc(lk.title)}</h3>
                <p class="small" style="margin:0;color:#E4E4E7;">${esc(lk.caption)}</p>
                <div class="look-chips">
                  ${lk.product_slugs.map(sl => `<a href="/product/${esc(sl)}" data-link>Shop ${esc(sl.split('-')[0].toUpperCase())} &rarr;</a>`).join('')}
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    </section>

    <section class="section-tight">
      <div class="container">
        <div class="panel reveal" style="background:var(--acid);color:#0A0A0C;border-color:#0A0A0C;display:flex;justify-content:space-between;align-items:center;gap:24px;flex-wrap:wrap;padding:34px;">
          <div>
            <div class="mono small" style="font-weight:700;">// ZERO SPAM · REAL SMTP RELAY</div>
            <h2 style="font-family:var(--font-display);font-size:clamp(1.7rem,3vw,2.5rem);margin:4px 0 6px;">Get early drop links + code STRIDE10.</h2>
            <p style="margin:0;opacity:0.85;">Integrated with MailBuster / SMTP — inspect live rendered emails in <code>/admin</code>.</p>
          </div>
          <form id="homeNewsForm" style="display:flex;gap:8px;flex-wrap:wrap;min-width:min(420px,100%);">
            <input class="input" type="email" name="email" placeholder="you@domain.com" required style="flex:1;background:#fff;border-color:#0A0A0C;border-radius:999px;color:#0A0A0C;" />
            <button class="btn btn-dark" type="submit">Lock In &rarr;</button>
          </form>
        </div>
      </div>
    </section>
  `;

  bindProductCardEvents(app);

  // Mount Hero 3D Sneaker Viewer
  const canvasHost = document.getElementById('hero3dCanvas');
  if (canvasHost) {
    try {
      const viewer = new Sneaker3DViewer(canvasHost, {
        silhouette: 'high', upper: '#F4F3EF', midsole: '#FFFFFF',
        accent: '#D8FF2A', outsole: '#141416', laces: '#141416',
        material: 'suede', finish: 'metallic', lighting: 'blueprint'
      });
      state.activeViewers.push(viewer);

      let exploded = false;
      app.querySelectorAll('.hero-stage-controls .swatch-dot').forEach(dot => {
        dot.addEventListener('click', () => {
          app.querySelectorAll('.hero-stage-controls .swatch-dot').forEach(d => d.classList.remove('active'));
          dot.classList.add('active');
          viewer.update({
            silhouette: dot.dataset.style,
            upper: dot.dataset.u,
            accent: dot.dataset.a,
            outsole: dot.dataset.o
          });
        });
      });
      document.getElementById('heroExplodeBtn')?.addEventListener('click', e => {
        exploded = !exploded;
        viewer.update({ explode: exploded ? 1 : 0 });
        e.target.textContent = exploded ? 'Assemble' : 'Explode';
      });
    } catch (err) {
      canvasHost.innerHTML = `<img src="/images/hero-runner.jpg" alt="Hero Runner" style="width:100%;height:100%;object-fit:cover;" />`;
    }
  }

  // Hero Countdown Timer
  const cdEl = document.getElementById('heroCountdown');
  if (cdEl) {
    const tick = () => {
      const t = formatCountdown(cdEl.dataset.target);
      ['d','h','m','s'].forEach(k => {
        const node = cdEl.querySelector(`[data-k="${k}"]`);
        if (node) node.textContent = t[k];
      });
    };
    tick();
    state.activeTimers.push(setInterval(tick, 1000));
  }

  document.getElementById('homeNewsForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const email = new FormData(e.target).get('email');
    try {
      const res = await api('/api/newsletter', { method: 'POST', body: { email } });
      toast(res.message);
      e.target.reset();
    } catch (err) { toast(err.message, 'error'); }
  });
}

// ==================== 2. SHOP ALL (/shop) ====================
export async function renderShop(app, params = new URLSearchParams()) {
  const filters = {
    brand: params.get('brand') || 'all',
    category: params.get('category') || 'all',
    tag: params.get('tag') || '',
    q: params.get('q') || '',
    sort: params.get('sort') || 'trending',
    size: params.get('size') || '',
    maxPrice: params.get('maxPrice') || '260',
    sale: params.get('sale') || '',
    drop: params.get('drop') || ''
  };

  app.innerHTML = `
    <div class="container">
      <div class="page-head">
        <div class="section-kicker">// MULTI-BRAND ARCHIVE</div>
        <h1>All Footwear</h1>
        <p>Filter live across SQLite inventory — ${state.brands.length} global brands, real US/UK/EU stock, instant sorting.</p>
      </div>
      <div class="shop-layout">
        <aside class="filter-panel">
          <div class="filter-group">
            <h4>Search</h4>
            <input class="input" id="fSearch" placeholder="Model, colorway, brand..." value="${esc(filters.q)}" />
          </div>
          <div class="filter-group">
            <h4>Brand</h4>
            <select class="select" id="fBrand">
              <option value="all">All Brands (${state.brands.length})</option>
              ${state.brands.map(b => `<option value="${esc(b.slug)}" ${filters.brand === b.slug ? 'selected' : ''}>${esc(b.name)} (${b.product_count})</option>`).join('')}
            </select>
          </div>
          <div class="filter-group">
            <h4>Category</h4>
            <div class="chip-list" id="fCats">
              <button type="button" class="filter-chip ${filters.category === 'all' ? 'active' : ''}" data-cat="all">All</button>
              ${state.categories.map(c => `<button type="button" class="filter-chip ${filters.category.toLowerCase() === c.category.toLowerCase() ? 'active' : ''}" data-cat="${esc(c.category)}">${esc(c.category)}</button>`).join('')}
            </div>
          </div>
          <div class="filter-group">
            <h4>US Size In Stock</h4>
            <div class="chip-list" id="fSizes">
              ${['','7','8','8.5','9','9.5','10','10.5','11','12'].map(sz => `<button type="button" class="filter-chip ${filters.size === sz ? 'active' : ''}" data-size="${sz}">${sz || 'Any'}</button>`).join('')}
            </div>
          </div>
          <div class="filter-group">
            <h4>Max Price: <strong id="fPriceVal">${money(filters.maxPrice)}</strong></h4>
            <input type="range" min="80" max="260" step="10" id="fPrice" value="${esc(filters.maxPrice)}" style="width:100%;accent-color:var(--ink);" />
          </div>
          <div class="filter-group" style="display:flex;gap:8px;flex-direction:column;">
            <label style="display:flex;gap:8px;align-items:center;font-size:0.86rem;cursor:pointer;">
              <input type="checkbox" id="fSale" ${filters.sale === '1' ? 'checked' : ''} /> On Sale Only
            </label>
            <label style="display:flex;gap:8px;align-items:center;font-size:0.86rem;cursor:pointer;">
              <input type="checkbox" id="fDrop" ${filters.drop === '1' ? 'checked' : ''} /> Upcoming Drops
            </label>
          </div>
          <button type="button" class="btn btn-outline btn-sm btn-block" id="fReset">Reset Filters</button>
        </aside>

        <div>
          <div class="shop-toolbar">
            <div class="mono small muted" id="shopCountLabel">Loading inventory...</div>
            <div style="display:flex;gap:10px;align-items:center;">
              <select class="select select-sm" id="fSort">
                <option value="trending" ${filters.sort === 'trending' ? 'selected' : ''}>Sort: Trending</option>
                <option value="newest" ${filters.sort === 'newest' ? 'selected' : ''}>Sort: Newest</option>
                <option value="price_asc" ${filters.sort === 'price_asc' ? 'selected' : ''}>Price: Low &rarr; High</option>
                <option value="price_desc" ${filters.sort === 'price_desc' ? 'selected' : ''}>Price: High &rarr; Low</option>
                <option value="rating" ${filters.sort === 'rating' ? 'selected' : ''}>Top Rated</option>
              </select>
              <button type="button" class="icon-btn" id="viewGridBtn" title="Grid View">⊞</button>
              <button type="button" class="icon-btn" id="viewListBtn" title="List View">☰</button>
            </div>
          </div>
          <div class="product-grid grid-3" id="shopGrid"></div>
        </div>
      </div>
    </div>
  `;

  async function loadProducts() {
    const qs = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => { if (v && v !== 'all') qs.set(k, v); });
    const res = await api(`/api/products?${qs.toString()}`);
    const grid = document.getElementById('shopGrid');
    const lbl = document.getElementById('shopCountLabel');
    lbl.textContent = `${res.total} PAIR${res.total === 1 ? '' : 'S'} MATCHING${filters.tag ? ` · TAG: ${filters.tag}` : ''}`;
    grid.innerHTML = res.products.length
      ? res.products.map(renderProductCard).join('')
      : `<div class="empty-state" style="grid-column:1/-1;"><h3>No kicks match that filter.</h3><p class="muted">Try clearing one filter or browsing all 14 brands.</p></div>`;
    bindProductCardEvents(grid);
  }

  let debounce;
  document.getElementById('fSearch').addEventListener('input', e => {
    clearTimeout(debounce);
    debounce = setTimeout(() => { filters.q = e.target.value; loadProducts(); }, 220);
  });
  document.getElementById('fBrand').addEventListener('change', e => { filters.brand = e.target.value; loadProducts(); });
  document.getElementById('fSort').addEventListener('change', e => { filters.sort = e.target.value; loadProducts(); });
  document.getElementById('fPrice').addEventListener('input', e => {
    filters.maxPrice = e.target.value;
    document.getElementById('fPriceVal').textContent = money(e.target.value);
    loadProducts();
  });
  document.getElementById('fSale').addEventListener('change', e => { filters.sale = e.target.checked ? '1' : ''; loadProducts(); });
  document.getElementById('fDrop').addEventListener('change', e => { filters.drop = e.target.checked ? '1' : ''; loadProducts(); });

  app.querySelectorAll('#fCats button').forEach(btn => btn.addEventListener('click', () => {
    app.querySelectorAll('#fCats button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    filters.category = btn.dataset.cat;
    loadProducts();
  }));
  app.querySelectorAll('#fSizes button').forEach(btn => btn.addEventListener('click', () => {
    app.querySelectorAll('#fSizes button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    filters.size = btn.dataset.size;
    loadProducts();
  }));
  document.getElementById('fReset').addEventListener('click', () => {
    Object.assign(filters, { brand:'all', category:'all', tag:'', q:'', sort:'trending', size:'', maxPrice:'260', sale:'', drop:'' });
    renderShop(app, new URLSearchParams());
  });
  document.getElementById('viewGridBtn').addEventListener('click', () => document.getElementById('shopGrid').classList.remove('list-view'));
  document.getElementById('viewListBtn').addEventListener('click', () => document.getElementById('shopGrid').classList.add('list-view'));

  await loadProducts();
}

// ==================== 3. PRODUCT DETAIL (/product/:slug) ====================
export async function renderProduct(app, slug) {
  const { product: p, variants, reviews, related } = await api(`/api/products/${encodeURIComponent(slug)}`);
  const isStealth = /triple black|void black/i.test(`${p.name} ${p.colorway}`);
  let selectedSize = variants.find(v => v.stock > 0)?.size_us || '10';
  let sizeUnit = 'US';
  let viewer = null;

  app.innerHTML = `
    <div class="container" style="padding-top:26px;">
      <div class="mono small muted" style="margin-bottom:18px;">
        <a href="/" data-link>HOME</a> / <a href="/shop" data-link>SHOP</a> / <a href="/brands/${esc(p.brand_slug)}" data-link>${esc(p.brand_name.toUpperCase())}</a> / <span style="color:var(--ink);">${esc(p.sku)}</span>
      </div>

      <div class="pdp-grid">
        <div>
          <div class="pdp-viewer">
            <img id="pdpPhoto" src="${esc(p.image_url)}" alt="${esc(p.name)}" class="${isStealth ? 'img-stealth' : ''}" />
            <div id="pdp3d" class="pdp-3d-box" hidden></div>
            <div class="pdp-mode-toggle">
              <button type="button" class="active" id="modePhotoBtn">STUDIO PHOTO</button>
              <button type="button" id="mode3dBtn">3D SPIN ✦</button>
            </div>
          </div>

          <div class="spec-grid" style="margin-top:20px;">
            <div class="spec-box"><span>Cushioning Tech</span><strong>${esc(p.cushioning || 'Performance Foam')}</strong></div>
            <div class="spec-box"><span>Upper Material</span><strong>${esc(p.upper_material || 'Leather / Mesh')}</strong></div>
            <div class="spec-box"><span>Weight</span><strong>${p.weight_g} g</strong></div>
            <div class="spec-box"><span>Heel-to-Toe Drop</span><strong>${p.drop_mm} mm</strong></div>
          </div>
        </div>

        <div class="panel">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <a href="/brands/${esc(p.brand_slug)}" data-link class="mono small" style="color:var(--fire);font-weight:700;letter-spacing:0.12em;">${esc(p.brand_name.toUpperCase())} · ${esc(p.category.toUpperCase())}</a>
            <span class="status-pill ok">★ ${Number(p.rating).toFixed(1)} (${p.review_count})</span>
          </div>
          <h1 style="font-family:var(--font-display);font-size:clamp(1.8rem,3vw,2.6rem);line-height:1.05;margin:0 0 10px;">${esc(p.name)}</h1>
          <div class="muted" style="margin-bottom:14px;">${esc(p.colorway)}</div>
          <div style="display:flex;align-items:baseline;gap:12px;margin-bottom:18px;">
            <span style="font-family:var(--font-display);font-size:2rem;font-weight:800;">${money(p.price)}</span>
            ${p.compare_price && p.compare_price > p.price ? `<span class="p-compare" style="font-size:1.1rem;">${money(p.compare_price)}</span>` : ''}
            <span class="mono small muted">${p.stock_total} total units in archive</span>
          </div>

          <p style="color:var(--ink-soft);margin:0 0 22px;">${esc(p.description)}</p>

          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <span class="mono small"><strong>SELECT SIZE</strong> (<span id="sizeUnitLabel">US</span>)</span>
            <div style="display:flex;gap:8px;align-items:center;">
              ${['US','UK','EU'].map(u => `<button type="button" class="filter-chip ${u==='US'?'active':''} js-unit" data-u="${u}">${u}</button>`).join('')}
              <button type="button" class="mono small" id="openSizeGuideBtn" style="border:none;background:none;text-decoration:underline;cursor:pointer;">Size Guide</button>
            </div>
          </div>

          <div class="size-matrix" id="pdpSizes">
            ${variants.map(v => `
              <button type="button" class="size-btn ${v.size_us === selectedSize ? 'active' : ''}" data-us="${v.size_us}" data-uk="${v.size_uk}" data-eu="${v.size_eu}" ${v.stock <= 0 ? 'disabled' : ''}>
                <span class="sz-val">${v.size_us}</span>
                <small>${v.stock > 0 ? `${v.stock} left` : 'OUT'}</small>
              </button>
            `).join('')}
          </div>

          <div style="display:grid;grid-template-columns:1fr auto auto;gap:10px;margin-top:20px;">
            ${p.is_drop ? `
              <a href="/drops" data-link class="btn btn-fire btn-lg">Lock Drop Alert &rarr;</a>
            ` : `
              <button type="button" class="btn btn-acid btn-lg" id="pdpAddBtn">Add to Bag — ${money(p.price)}</button>
            `}
            <button type="button" class="icon-btn ${state.wishlistIds.has(p.id) ? 'active' : ''}" id="pdpWishBtn" style="width:48px;height:48px;" title="Save to Wishlist">♥</button>
            <button type="button" class="icon-btn" id="pdpCompareBtn" style="width:48px;height:48px;" title="Compare">⇄</button>
          </div>

          <div style="margin-top:18px;padding-top:16px;border-top:1px solid var(--line);display:grid;gap:8px;" class="small muted">
            <div>✓ 5-point UV &amp; material legit check included</div>
            <div>✓ Free express shipping on orders ${money(150)}+</div>
            <div>✓ Instant SMTP / MailBuster order confirmation receipt</div>
            <div><a href="/3d-lab?silhouette=${esc(p.shoe_style)}&upper=${encodeURIComponent(p.primary_hex)}&accent=${encodeURIComponent(p.accent_hex)}" data-link style="color:var(--ink);font-weight:700;text-decoration:underline;">Remix this colorway in 3D Sneaker Lab &rarr;</a></div>
          </div>
        </div>
      </div>

      <!-- Reviews -->
      <section class="section">
        <div class="two-col-layout">
          <div>
            <div class="section-kicker">// VERIFIED ROTATION REVIEWS</div>
            <h2 style="font-family:var(--font-display);margin:0 0 18px;">Community Feedback (${reviews.length})</h2>
            <div id="reviewsList" style="display:grid;gap:12px;">
              ${reviews.map(r => `
                <div class="panel" style="padding:18px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                    <strong>${esc(r.author_name)}</strong>
                    <span class="mono small" style="color:var(--fire);">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</span>
                  </div>
                  <div style="font-weight:700;margin-bottom:4px;">${esc(r.title)}</div>
                  <p class="muted small" style="margin:0;">${esc(r.body)}</p>
                </div>
              `).join('')}
            </div>
          </div>
          <div class="panel">
            <h3 style="font-family:var(--font-display);margin:0 0 12px;">Drop a Review</h3>
            <form id="reviewForm" style="display:grid;gap:12px;">
              <div class="field"><label>Your Name</label><input class="input" name="author_name" placeholder="${esc(state.user?.name || 'Alex K.')}" value="${esc(state.user?.name || '')}" /></div>
              <div class="field"><label>Rating</label><select class="select" name="rating"><option value="5">5 — Instant Grail</option><option value="4">4 — Solid Rotation</option><option value="3">3 — Decent</option><option value="2">2 — Meh</option><option value="1">1 — Return</option></select></div>
              <div class="field"><label>Headline</label><input class="input" name="title" placeholder="Unreal comfort out the box" required /></div>
              <div class="field"><label>Details</label><textarea class="textarea" rows="3" name="body" placeholder="Fit, material finish, comfort..." required></textarea></div>
              <button class="btn btn-dark" type="submit">Post Verified Review</button>
            </form>
          </div>
        </div>
      </section>

      <section class="section-tight">
        <div class="section-head">
          <div><div class="section-kicker">// PAIRINGS</div><h2>More Like This</h2></div>
        </div>
        <div class="product-grid">${related.map(renderProductCard).join('')}</div>
      </section>
    </div>
  `;

  bindProductCardEvents(app);

  // Mode toggle Photo <-> Live 3D
  const photoEl = document.getElementById('pdpPhoto');
  const box3d = document.getElementById('pdp3d');
  document.getElementById('modePhotoBtn').addEventListener('click', e => {
    e.target.classList.add('active');
    document.getElementById('mode3dBtn').classList.remove('active');
    photoEl.hidden = false; box3d.hidden = true;
  });
  document.getElementById('mode3dBtn').addEventListener('click', e => {
    e.target.classList.add('active');
    document.getElementById('modePhotoBtn').classList.remove('active');
    photoEl.hidden = true; box3d.hidden = false;
    if (!viewer) {
      viewer = new Sneaker3DViewer(box3d, {
        silhouette: p.shoe_style || 'runner',
        upper: p.primary_hex,
        midsole: p.secondary_hex,
        accent: p.accent_hex,
        outsole: p.outsole_hex,
        laces: p.secondary_hex,
        material: p.shoe_style === 'trail' ? 'suede' : p.shoe_style === 'high' ? 'leather' : 'mesh',
        finish: /chrome|silver/i.test(p.colorway) ? 'metallic' : 'matte',
        lighting: 'blueprint'
      });
      state.activeViewers.push(viewer);
    } else {
      viewer.onResize();
    }
  });

  // Size selection + US/UK/EU toggle
  app.querySelectorAll('.js-unit').forEach(btn => btn.addEventListener('click', () => {
    app.querySelectorAll('.js-unit').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    sizeUnit = btn.dataset.u;
    document.getElementById('sizeUnitLabel').textContent = sizeUnit;
    app.querySelectorAll('#pdpSizes .size-btn').forEach(sb => {
      sb.querySelector('.sz-val').textContent = sb.dataset[sizeUnit.toLowerCase()];
    });
  }));
  app.querySelectorAll('#pdpSizes .size-btn').forEach(btn => btn.addEventListener('click', () => {
    app.querySelectorAll('#pdpSizes .size-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    selectedSize = btn.dataset.us;
  }));

  document.getElementById('openSizeGuideBtn').addEventListener('click', () => openModal('US / UK / EU Size Matrix', renderSizeGuideHtml()));
  document.getElementById('pdpAddBtn')?.addEventListener('click', () => addToCart(p.id, selectedSize, 1, true));
  document.getElementById('pdpWishBtn')?.addEventListener('click', e => toggleWishlist(p.id, e.currentTarget));
  document.getElementById('pdpCompareBtn')?.addEventListener('click', () => toggleCompare(p.slug));

  document.getElementById('reviewForm').addEventListener('submit', async e => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    try {
      await api(`/api/products/${encodeURIComponent(p.slug)}/reviews`, { method: 'POST', body: fd });
      toast('Review published ✓');
      renderProduct(app, p.slug);
    } catch (err) { toast(err.message, 'error'); }
  });
}

// ==================== 4. BRANDS DIRECTORY (/brands) ====================
export async function renderBrands(app) {
  const { brands } = await api('/api/brands');
  app.innerHTML = `
    <div class="container">
      <div class="page-head">
        <div class="section-kicker">// 14 GLOBAL HOUSES</div>
        <h1>Every Brand Archive</h1>
        <p>From Oregon Air cushioning to French Alpine shells and British Goodyear-welted platforms — pick a house to explore.</p>
      </div>
      <div class="bento-grid" style="grid-template-columns:repeat(auto-fill,minmax(270px,1fr));">
        ${brands.map(b => `
          <a href="/brands/${esc(b.slug)}" data-link class="bento-card reveal" style="border-top:4px solid ${esc(b.accent_color)};min-height:210px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span class="bento-meta">${esc(b.country)} · ${b.founded}</span>
              <span class="status-pill">${b.product_count} pairs</span>
            </div>
            <div>
              <div class="bento-brand-title">${esc(b.name)}</div>
              <p class="small muted" style="margin:6px 0 0;">${esc(b.tagline)}</p>
            </div>
            <div class="mono small" style="opacity:0.75;">${esc(b.category_focus)} &rarr;</div>
          </a>
        `).join('')}
      </div>
    </div>
  `;
  bindProductCardEvents(app);
}

// ==================== 5. BRAND FLAGSHIP (/brands/:slug) ====================
export async function renderBrandDetail(app, slug) {
  const { brand: b, products } = await api(`/api/brands/${encodeURIComponent(slug)}`);
  app.innerHTML = `
    <div class="container">
      <div class="page-head" style="border-bottom:3px solid ${esc(b.accent_color)};">
        <div class="section-kicker">// ${esc(b.country)} · ESTABLISHED ${b.founded}</div>
        <h1>${esc(b.name)}</h1>
        <p>${esc(b.description)}</p>
        <div style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap;">
          <span class="status-pill ok">${products.length} IN ARCHIVE</span>
          <span class="status-pill">${esc(b.category_focus)}</span>
          <a href="/brands" data-link class="btn btn-outline btn-sm">&larr; All Brands</a>
        </div>
      </div>
      <div class="product-grid grid-3">${products.map(renderProductCard).join('')}</div>
    </div>
  `;
  bindProductCardEvents(app);
}

// ==================== 6. DROPS CALENDAR (/drops) ====================
export async function renderDrops(app) {
  const { drops } = await api('/api/drops');
  app.innerHTML = `
    <div class="container">
      <div class="page-head">
        <div class="section-kicker">// RELEASE CALENDAR &amp; SMTP ALERTS</div>
        <h1>Upcoming Drops</h1>
        <p>Lock in your size below. Alerts save directly to our SQLite database and dispatch a confirmation email via SMTP / MailBuster.</p>
      </div>
      <div style="display:grid;gap:24px;">
        ${drops.map(d => `
          <div class="drop-banner reveal" style="padding:28px;">
            <div>
              <div style="display:flex;gap:8px;align-items:center;margin-bottom:8px;">
                <span class="status-pill ok">${esc(d.brand_name)}</span>
                <span class="mono small" style="color:#A1A1AA;">${d.alert_count} MEMBERS WATCHING</span>
              </div>
              <h2 style="font-family:var(--font-display);font-size:clamp(1.6rem,3vw,2.4rem);margin:0 0 6px;">${esc(d.name)}</h2>
              <p class="small" style="color:#C4C4CC;margin:0 0 12px;">${esc(d.colorway)} · Retail <strong>${money(d.price)}</strong></p>
              <div class="countdown-row js-cd" data-target="${esc(d.drop_at)}">
                <div class="cd-box"><strong data-k="d">00</strong><span>DAYS</span></div>
                <div class="cd-box"><strong data-k="h">00</strong><span>HRS</span></div>
                <div class="cd-box"><strong data-k="m">00</strong><span>MIN</span></div>
                <div class="cd-box"><strong data-k="s">00</strong><span>SEC</span></div>
              </div>
              <form class="js-drop-alert" data-pid="${d.id}" style="display:flex;gap:8px;flex-wrap:wrap;max-width:520px;">
                <input class="input" type="email" name="email" placeholder="your@email.com" value="${esc(state.user?.email || '')}" required style="flex:1;min-width:200px;background:rgba(255,255,255,0.08);color:#fff;border-color:rgba(255,255,255,0.2);" />
                <select class="select select-sm" name="size_us" style="background:#141418;color:#fff;border-color:rgba(255,255,255,0.2);">
                  ${state.sizeTable.map(s => `<option value="${s.us}" ${s.us==='10'?'selected':''}>US ${s.us}</option>`).join('')}
                </select>
                <button class="btn btn-acid" type="submit">Notify Me &rarr;</button>
              </form>
            </div>
            <div style="border-radius:18px;overflow:hidden;border:1px solid rgba(255,255,255,0.14);">
              <a href="/product/${esc(d.slug)}" data-link><img src="${esc(d.image_url)}" alt="${esc(d.name)}" style="width:100%;aspect-ratio:4/3;object-fit:cover;" /></a>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;

  bindProductCardEvents(app);
  const tickAll = () => {
    app.querySelectorAll('.js-cd').forEach(el => {
      const t = formatCountdown(el.dataset.target);
      ['d','h','m','s'].forEach(k => { el.querySelector(`[data-k="${k}"]`).textContent = t[k]; });
    });
  };
  tickAll();
  state.activeTimers.push(setInterval(tickAll, 1000));

  app.querySelectorAll('.js-drop-alert').forEach(form => {
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(form));
      try {
        const res = await api('/api/drops/alert', {
          method: 'POST',
          body: { product_id: Number(form.dataset.pid), email: fd.email, size_us: fd.size_us }
        });
        toast(`Alert locked! Mail status: ${res.mail.status}`);
        renderDrops(app);
      } catch (err) { toast(err.message, 'error'); }
    });
  });
}

// ==================== 7. COLLECTIONS (/collections) ====================
export async function renderCollections(app) {
  app.innerHTML = `
    <div class="container">
      <div class="page-head">
        <div class="section-kicker">// CURATED STYLE EDITS</div>
        <h1>Collections</h1>
        <p>Six aesthetic lanes hand-picked by our editorial team — jump straight into any filtered archive.</p>
      </div>
      <div class="product-grid grid-3">
        ${state.collections.map(c => `
          <a href="/shop?tag=${encodeURIComponent(c.tag)}" data-link class="p-card reveal" data-tilt>
            <div class="p-card-glare"></div>
            <div class="p-media" style="aspect-ratio:4/3;">
              <span class="p-badge" style="background:${esc(c.accent)};color:#0A0A0C;">EDIT</span>
              <img src="${esc(c.image)}" alt="${esc(c.title)}" loading="lazy" />
            </div>
            <div class="p-info">
              <div class="p-name" style="font-family:var(--font-display);font-size:1.35rem;">${esc(c.title)}</div>
              <p class="small muted" style="margin:4px 0 10px;">${esc(c.subtitle)}</p>
              <span class="mono small" style="font-weight:700;">Explore Edit &rarr;</span>
            </div>
          </a>
        `).join('')}
      </div>
    </div>
  `;
  bindProductCardEvents(app);
}

// ==================== 8. LOOKBOOK (/lookbook) ====================
export async function renderLookbook(app) {
  const { products } = await api('/api/products?limit=40');
  const bySlug = Object.fromEntries(products.map(p => [p.slug, p]));
  app.innerHTML = `
    <div class="container">
      <div class="page-head">
        <div class="section-kicker">// AW26 EDITORIAL CAMPAIGN</div>
        <h1>Lookbook</h1>
        <p>Street-tested styling from Tokyo, Seoul, and London. Hover any frame to shop the featured pairs.</p>
      </div>
      <div class="lookbook-grid" style="margin-bottom:44px;">
        ${state.lookbook.map(lk => `
          <div class="look-card reveal">
            <img src="${esc(lk.image_url)}" alt="${esc(lk.title)}" />
            <div class="look-overlay">
              <span class="mono small" style="color:var(--acid);">${esc(lk.season)}</span>
              <h3>${esc(lk.title)}</h3>
              <p class="small" style="margin:0;color:#E4E4E7;">${esc(lk.caption)}</p>
              <div class="look-chips">
                ${lk.product_slugs.map(sl => bySlug[sl] ? `<a href="/product/${esc(sl)}" data-link>${esc(bySlug[sl].name)} — ${money(bySlug[sl].price)}</a>` : '').join('')}
              </div>
            </div>
          </div>
        `).join('')}
      </div>
      <div class="section-head"><div><div class="section-kicker">// FEATURED IN LOOKBOOK</div><h2>Shop Every Pair</h2></div></div>
      <div class="product-grid grid-3">${state.lookbook.flatMap(l => l.product_slugs).map(s => bySlug[s]).filter(Boolean).filter((v,i,a)=>a.findIndex(x=>x.id===v.id)===i).map(renderProductCard).join('')}</div>
    </div>
  `;
  bindProductCardEvents(app);
}

// ==================== 9. COMPARE (/compare) ====================
export async function renderCompare(app) {
  const { products: all } = await api('/api/products?limit=50');
  const slugs = state.compareSlugs.slice(0, 4);
  const { products: selected } = slugs.length
    ? await api(`/api/compare?slugs=${encodeURIComponent(slugs.join(','))}`)
    : { products: [] };
  const maxW = Math.max(400, ...selected.map(p => p.weight_g));
  const maxP = Math.max(250, ...selected.map(p => p.price));

  app.innerHTML = `
    <div class="container">
      <div class="page-head">
        <div class="section-kicker">// SIDE-BY-SIDE SPEC MATRIX</div>
        <h1>Compare Silhouettes</h1>
        <p>Inspect weight, cushioning, drop height, upper materials, and retail value across up to 4 pairs.</p>
      </div>

      <div class="panel" style="margin-bottom:22px;display:flex;gap:12px;align-items:center;flex-wrap:wrap;">
        <select class="select" id="cmpAddSel" style="max-width:340px;">
          <option value="">+ Add a sneaker to compare...</option>
          ${all.map(p => `<option value="${esc(p.slug)}">${esc(p.brand_name)} — ${esc(p.name)} (${money(p.price)})</option>`).join('')}
        </select>
        <button type="button" class="btn btn-acid" id="cmpAddBtn">Add Pair</button>
        <button type="button" class="btn btn-outline btn-sm" id="cmpClearBtn">Clear All</button>
      </div>

      ${selected.length ? `
        <div class="panel data-table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Specification</th>
                ${selected.map(p => `
                  <th style="min-width:210px;">
                    <img src="${esc(p.image_url)}" alt="${esc(p.name)}" style="width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:12px;margin-bottom:8px;" />
                    <div class="mono small" style="color:var(--fire);">${esc(p.brand_name)}</div>
                    <a href="/product/${esc(p.slug)}" data-link style="font-size:1rem;color:var(--ink);">${esc(p.name)}</a>
                    <button type="button" class="btn btn-outline btn-sm js-cmp-rm" data-slug="${esc(p.slug)}" style="margin-top:8px;">Remove</button>
                  </th>
                `).join('')}
              </tr>
            </thead>
            <tbody>
              <tr><td><strong>Retail Price</strong></td>${selected.map(p => `<td><strong>${money(p.price)}</strong><div class="compare-bar-track"><div class="compare-bar-fill" style="width:${(p.price/maxP)*100}%;"></div></div></td>`).join('')}</tr>
              <tr><td><strong>Weight</strong></td>${selected.map(p => `<td>${p.weight_g} g<div class="compare-bar-track"><div class="compare-bar-fill" style="background:var(--cobalt);width:${(p.weight_g/maxW)*100}%;"></div></div></td>`).join('')}</tr>
              <tr><td><strong>Heel Drop</strong></td>${selected.map(p => `<td>${p.drop_mm} mm</td>`).join('')}</tr>
              <tr><td><strong>Cushioning</strong></td>${selected.map(p => `<td>${esc(p.cushioning)}</td>`).join('')}</tr>
              <tr><td><strong>Upper Material</strong></td>${selected.map(p => `<td>${esc(p.upper_material)}</td>`).join('')}</tr>
              <tr><td><strong>Category</strong></td>${selected.map(p => `<td>${esc(p.category)}</td>`).join('')}</tr>
              <tr><td><strong>Rating</strong></td>${selected.map(p => `<td>★ ${Number(p.rating).toFixed(1)} (${p.review_count})</td>`).join('')}</tr>
              <tr><td><strong>Action</strong></td>${selected.map(p => `<td><button type="button" class="btn btn-dark btn-sm js-cmp-bag" data-pid="${p.id}">Add US 10</button></td>`).join('')}</tr>
            </tbody>
          </table>
        </div>
      ` : `<div class="empty-state"><h3>No pairs selected.</h3><p class="muted">Pick up to 4 shoes above or tap the compare icon on any card.</p></div>`}
    </div>
  `;

  document.getElementById('cmpAddBtn').addEventListener('click', () => {
    const val = document.getElementById('cmpAddSel').value;
    if (!val) return;
    if (!state.compareSlugs.includes(val)) {
      if (state.compareSlugs.length >= 4) state.compareSlugs.shift();
      state.compareSlugs.push(val);
      localStorage.setItem('stride_compare', JSON.stringify(state.compareSlugs));
    }
    renderCompare(app);
  });
  document.getElementById('cmpClearBtn').addEventListener('click', () => {
    state.compareSlugs = [];
    localStorage.setItem('stride_compare', '[]');
    renderCompare(app);
  });
  app.querySelectorAll('.js-cmp-rm').forEach(b => b.addEventListener('click', () => {
    state.compareSlugs = state.compareSlugs.filter(s => s !== b.dataset.slug);
    localStorage.setItem('stride_compare', JSON.stringify(state.compareSlugs));
    renderCompare(app);
  }));
  app.querySelectorAll('.js-cmp-bag').forEach(b => b.addEventListener('click', () => addToCart(Number(b.dataset.pid), '10', 1, true)));
}
