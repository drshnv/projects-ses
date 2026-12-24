import { state, esc, money, addToCart, toggleWishlist, toggleCompare } from './store.js';

export function renderProductCard(p) {
  const saved = state.wishlistIds.has(p.id);
  const onSale = p.compare_price && p.compare_price > p.price;
  const badgeClass = p.is_drop ? 'drop' : onSale ? 'sale' : '';
  const isStealth = /triple black|void black/i.test(`${p.name} ${p.colorway}`);
  const compared = state.compareSlugs.includes(p.slug);

  return `
    <article class="p-card reveal" data-tilt data-slug="${esc(p.slug)}">
      <div class="p-card-glare"></div>
      <div class="p-media">
        ${p.badge ? `<span class="p-badge ${badgeClass}">${esc(p.badge)}</span>` : ''}
        <div class="p-actions">
          <button type="button" class="p-icon js-wish ${saved ? 'active' : ''}" data-pid="${p.id}" title="Save to Wishlist" aria-label="Save">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="${saved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78Z"/></svg>
          </button>
          <button type="button" class="p-icon js-compare ${compared ? 'active' : ''}" data-slug="${esc(p.slug)}" title="Add to Compare" aria-label="Compare">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/></svg>
          </button>
        </div>
        <a href="/product/${esc(p.slug)}" data-link>
          <img src="${esc(p.image_url)}" alt="${esc(p.name)}" class="${isStealth ? 'img-stealth' : ''}" loading="lazy" />
        </a>
        ${!p.is_drop ? `
          <div class="p-quick-sizes">
            <div class="p-quick-label">Quick Add · US</div>
            <div class="p-quick-btns">
              ${['8','9','9.5','10','11'].map(sz => `<button type="button" class="js-quick-add" data-pid="${p.id}" data-size="${sz}">${sz}</button>`).join('')}
            </div>
          </div>
        ` : `
          <div class="p-quick-sizes">
            <div class="p-quick-label">Upcoming Drop</div>
            <a href="/drops" data-link class="btn btn-acid btn-sm btn-block">Lock Notify Alert &rarr;</a>
          </div>
        `}
      </div>
      <div class="p-info">
        <div class="p-top-row">
          <a href="/brands/${esc(p.brand_slug)}" data-link class="p-brand">${esc(p.brand_name)}</a>
          <span class="p-rating">★ ${Number(p.rating || 4.8).toFixed(1)}</span>
        </div>
        <a href="/product/${esc(p.slug)}" data-link class="p-name">${esc(p.name)}</a>
        <div class="p-color">${esc(p.colorway || p.category)}</div>
        <div class="p-bottom">
          <div class="p-price">
            ${money(p.price)}
            ${onSale ? `<span class="p-compare">${money(p.compare_price)}</span>` : ''}
          </div>
          <div class="p-dots" title="3D palette">
            <span style="background:${esc(p.primary_hex)}"></span>
            <span style="background:${esc(p.accent_hex)}"></span>
            <span style="background:${esc(p.outsole_hex)}"></span>
          </div>
        </div>
      </div>
    </article>
  `;
}

export function bindProductCardEvents(root) {
  root.querySelectorAll('.js-wish').forEach(btn => {
    btn.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      toggleWishlist(Number(btn.dataset.pid), btn);
    });
  });

  root.querySelectorAll('.js-compare').forEach(btn => {
    btn.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      toggleCompare(btn.dataset.slug);
      btn.classList.toggle('active', state.compareSlugs.includes(btn.dataset.slug));
    });
  });

  root.querySelectorAll('.js-quick-add').forEach(btn => {
    btn.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      addToCart(Number(btn.dataset.pid), btn.dataset.size, 1, true);
    });
  });

  // 3D Perspective Hover Tilt + Dynamic Specular Glare
  root.querySelectorAll('[data-tilt]').forEach(card => {
    card.addEventListener('mousemove', e => {
      const rect = card.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;
      const rx = (0.5 - y) * 10;
      const ry = (x - 0.5) * 10;
      card.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-4px)`;
      card.style.setProperty('--mx', `${x * 100}%`);
      card.style.setProperty('--my', `${y * 100}%`);
    });
    card.addEventListener('mouseleave', () => {
      card.style.transform = '';
    });
  });

  // Scroll Reveal Observer
  const obs = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (en.isIntersecting) {
        en.target.classList.add('in');
        obs.unobserve(en.target);
      }
    });
  }, { threshold: 0.08 });
  root.querySelectorAll('.reveal').forEach(el => obs.observe(el));
}

export function renderSizeGuideHtml() {
  return `
    <p class="muted small">STRIDE converts every silhouette live across US, UK, and EU lasts.</p>
    <div class="data-table-wrap">
      <table class="data-table">
        <thead><tr><th>US</th><th>UK</th><th>EU</th><th>Foot (cm)</th></tr></thead>
        <tbody>
          ${state.sizeTable.map((s, i) => `<tr><td><strong>${s.us}</strong></td><td>${s.uk}</td><td>${s.eu}</td><td>${(24 + i * 0.55).toFixed(1)}</td></tr>`).join('')}
        </tbody>
      </table>
    </div>
    <p class="small muted" style="margin-top:12px;">Tip: Size <strong>+0.5</strong> for Salomon XT-6 / ACS Pro. Size <strong>-0.5</strong> for Timberland 6-Inch &amp; Dr. Martens Jadon.</p>
  `;
}
