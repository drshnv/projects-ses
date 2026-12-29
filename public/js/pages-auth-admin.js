import { state, CURRENCIES, api, esc, money, toast, syncBadges, openModal, navigate } from './store.js';

// Shared 2-Step Verification (6-digit Email OTP) Screen
function renderOtpStep(container, { pendingToken, email, purpose, devCode, mail }, onVerified) {
  let token = pendingToken;
  let currentDev = devCode;
  let seconds = 600;

  const isSignup = purpose === 'signup_verify';
  container.innerHTML = `
    <div class="auth-card auth-card-solo">
      <div class="eyebrow" style="background:rgba(216,255,42,0.22);border-color:var(--ink);">
        <span class="pulse"></span> STEP 2 OF 2 · EMAIL SECURITY
      </div>
      <h1>${isSignup ? 'Verify your email' : 'Two-step verification'}</h1>
      <p class="muted" style="margin:0 0 14px;">We sent a 6-digit code to <strong style="color:var(--ink);">${esc(email)}</strong> from <strong>strideculture3@gmail.com</strong>.</p>

      <div id="otpDevWrap">
        ${currentDev ? `
          <div class="dev-otp-banner">
            <strong>Local Dev Mode</strong> (no external SMTP host set yet):<br/>
            Your generated code is <strong class="mono" style="font-size:1.1rem;letter-spacing:0.15em;">${esc(currentDev)}</strong>
            <button type="button" class="btn btn-dark btn-sm" id="autoFillOtpBtn" style="margin-left:8px;">Auto-fill</button><br/>
            <span class="muted small">Check your email inbox once SMTP is configured for live delivery.</span>
          </div>
        ` : mail?.preview_url ? `
          <div class="dev-otp-banner">
            <strong>Live SMTP Sent!</strong> Open inbox preview: <a href="${esc(mail.preview_url)}" target="_blank" style="text-decoration:underline;font-weight:700;">View Email &rarr;</a>
          </div>
        ` : ''}
      </div>

      <form id="otpVerifyForm">
        <div class="otp-grid" id="otpBoxes">
          ${[0,1,2,3,4,5].map(i => `<input class="otp-box" type="text" inputmode="numeric" size="1" maxlength="1" data-idx="${i}" aria-label="Digit ${i+1}" />`).join('')}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;" class="small muted">
          <span>Expires in <strong class="mono" id="otpTimer" style="color:var(--ink);">10:00</strong></span>
          <button type="button" id="resendOtpBtn" style="background:none;border:none;text-decoration:underline;font-weight:700;cursor:pointer;color:var(--ink);">Resend code</button>
        </div>
        <button type="submit" class="btn btn-acid btn-lg btn-block" id="otpSubmitBtn">Verify &amp; Enter Vault &rarr;</button>
      </form>

      <button type="button" class="btn btn-outline btn-sm" id="otpBackBtn" style="margin-top:12px;align-self:flex-start;">&larr; Use a different account</button>
    </div>
  `;

  const boxes = [...container.querySelectorAll('.otp-box')];
  boxes[0]?.focus();
  boxes.forEach((box, idx) => {
    box.addEventListener('input', () => {
      box.value = box.value.replace(/\D/g, '').slice(0, 1);
      if (box.value && boxes[idx + 1]) boxes[idx + 1].focus();
    });
    box.addEventListener('keydown', e => {
      if (e.key === 'Backspace' && !box.value && boxes[idx - 1]) boxes[idx - 1].focus();
    });
    box.addEventListener('paste', e => {
      const txt = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 6);
      if (txt.length) {
        e.preventDefault();
        txt.split('').forEach((ch, i) => { if (boxes[i]) boxes[i].value = ch; });
        boxes[Math.min(5, txt.length - 1)]?.focus();
      }
    });
  });

  const bindAutoFill = () => {
    document.getElementById('autoFillOtpBtn')?.addEventListener('click', () => {
      if (!currentDev) return;
      String(currentDev).split('').forEach((ch, i) => { if (boxes[i]) boxes[i].value = ch; });
      boxes[5]?.focus();
    });
  };
  bindAutoFill();

  const timerId = setInterval(() => {
    seconds = Math.max(0, seconds - 1);
    const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
    const ss = String(seconds % 60).padStart(2, '0');
    const el = document.getElementById('otpTimer');
    if (el) el.textContent = `${mm}:${ss}`;
    else clearInterval(timerId);
  }, 1000);
  state.activeTimers.push(timerId);

  document.getElementById('resendOtpBtn').addEventListener('click', async () => {
    try {
      const res = await api('/api/auth/resend-otp', { method: 'POST', body: { pendingToken: token } });
      token = res.pendingToken;
      currentDev = res.devCode;
      seconds = 600;
      if (currentDev) {
        document.getElementById('otpDevWrap').innerHTML = `<div class="dev-otp-banner"><strong>Fresh code sent!</strong> Local dev code: <strong class="mono">${esc(currentDev)}</strong> <button type="button" class="btn btn-dark btn-sm" id="autoFillOtpBtn" style="margin-left:8px;">Auto-fill</button></div>`;
        bindAutoFill();
      }
      if (res.mail.status === 'SMTP_FAILED_LOGGED') {
        toast('Could not deliver email right now. Check server mail settings/logs.', 'error');
      } else {
        toast(`New verification code sent (${res.mail.status})`);
      }
    } catch (err) { toast(err.message, 'error'); }
  });

  document.getElementById('otpBackBtn').addEventListener('click', () => navigate('/login'));

  document.getElementById('otpVerifyForm').addEventListener('submit', async e => {
    e.preventDefault();
    const code = boxes.map(b => b.value).join('');
    if (code.length !== 6) return toast('Enter all 6 digits.', 'error');
    const btn = document.getElementById('otpSubmitBtn');
    btn.disabled = true; btn.textContent = 'Verifying...';
    try {
      const res = await api('/api/auth/verify-otp', { method: 'POST', body: { pendingToken: token, code } });
      clearInterval(timerId);
      state.user = res.user;
      syncBadges();
      toast(`Email verified! Welcome, ${res.user.name} ✓`);
      onVerified(res.user);
    } catch (err) {
      btn.disabled = false; btn.textContent = 'Verify & Enter Vault →';
      toast(err.message, 'error');
    }
  });
}

// ==================== DEDICATED LOGIN PAGE (/login) ====================
export function renderLogin(app) {
  if (state.user) return navigate(state.user.role === 'admin' ? '/admin' : '/account');

  app.innerHTML = `
    <div class="container">
      <div class="auth-shell" id="authShell">
        <div class="auth-art">
          <img src="/images/lookbook-1.jpg" alt="STRIDE Archive Login" />
          <div class="auth-art-scrim"></div>
          <div class="auth-art-copy">
            <span class="status-pill ok">2-STEP EMAIL SECURITY</span>
            <h2>Lock back into your rotation vault.</h2>
            <p style="color:#D4D4D8;max-width:380px;margin:0;">Every account supports 6-digit email OTP verification dispatched directly through our SMTP / MailBuster relay.</p>
          </div>
        </div>

        <div class="auth-card">
          <div class="mono small muted">// WELCOME BACK</div>
          <h1>Sign In</h1>
          <p class="muted small" style="margin:0 0 20px;">New here? <a href="/signup" data-link style="color:var(--ink);font-weight:700;text-decoration:underline;">Create an account with email 2FA &rarr;</a></p>

          <form id="loginPageForm" style="display:grid;gap:14px;">
            <div class="field"><label>Email Address</label><input class="input" type="email" name="email" required placeholder="you@domain.com" autocomplete="email" /></div>
            <div class="field">
              <label>Password</label>
              <div style="display:flex;gap:8px;">
                <input class="input" type="password" name="password" id="loginPwd" required placeholder="••••••••" autocomplete="current-password" />
                <button type="button" class="btn btn-outline btn-sm" id="toggleLoginPwd">Show</button>
              </div>
            </div>
            <button type="submit" class="btn btn-acid btn-lg btn-block" id="loginSubmitBtn">Continue &rarr;</button>
          </form>
        </div>
      </div>
    </div>
  `;

  document.getElementById('toggleLoginPwd').addEventListener('click', e => {
    const inp = document.getElementById('loginPwd');
    inp.type = inp.type === 'password' ? 'text' : 'password';
    e.target.textContent = inp.type === 'password' ? 'Show' : 'Hide';
  });

  document.getElementById('loginPageForm').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = document.getElementById('loginSubmitBtn');
    btn.disabled = true; btn.textContent = 'Checking...';
    try {
      const res = await api('/api/auth/login', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) });
      if (res.requires2FA) {
        toast(`2-Step code sent to ${res.email}`);
        const shell = document.getElementById('authShell');
        shell.style.gridTemplateColumns = '1fr';
        renderOtpStep(shell, res, user => navigate(user.role === 'admin' ? '/admin' : '/account'));
        return;
      }
      state.user = res.user;
      syncBadges();
      toast(`Welcome back, ${res.user.name} ✓`);
      navigate(res.user.role === 'admin' ? '/admin' : '/account');
    } catch (err) {
      btn.disabled = false; btn.textContent = 'Continue →';
      toast(err.message, 'error');
    }
  });
}

// ==================== DEDICATED SIGNUP PAGE (/signup) ====================
export function renderSignup(app) {
  if (state.user) return navigate('/account');

  app.innerHTML = `
    <div class="container">
      <div class="auth-shell" id="signupShell">
        <div class="auth-art">
          <img src="/images/lookbook-2.jpg" alt="STRIDE Archive Signup" />
          <div class="auth-art-scrim"></div>
          <div class="auth-art-copy">
            <span class="status-pill ok">FREE DROP ACCESS</span>
            <h2>Verify once. Never miss a drop.</h2>
            <p style="color:#D4D4D8;max-width:380px;margin:0;">Creating an account triggers a real 6-digit email verification code via STRIDE Dispatch before unlocking your vault + code <code>STRIDE10</code>.</p>
          </div>
        </div>

        <div class="auth-card">
          <div class="mono small muted">// STEP 1 OF 2 · CREATE ACCOUNT</div>
          <h1>Join STRIDE</h1>
          <p class="muted small" style="margin:0 0 20px;">Already have an account? <a href="/login" data-link style="color:var(--ink);font-weight:700;text-decoration:underline;">Sign in &rarr;</a></p>

          <form id="signupPageForm" style="display:grid;gap:14px;">
            <div class="field"><label>Full Name</label><input class="input" name="name" required placeholder="Alex Rivera" /></div>
            <div class="field"><label>Email Address</label><input class="input" type="email" name="email" required placeholder="you@domain.com" /></div>
            <div class="field">
              <label>Password (min 6 chars)</label>
              <input class="input" type="password" name="password" id="signupPwd" required minlength="6" placeholder="Create strong password" />
              <div style="height:5px;background:var(--bg-card);border-radius:999px;margin-top:6px;overflow:hidden;"><div id="pwdStrengthBar" style="height:100%;width:0%;background:var(--fire);transition:all 0.2s ease;"></div></div>
            </div>
            <label style="display:flex;gap:10px;align-items:center;font-size:0.86rem;background:var(--bg-card);padding:12px 14px;border-radius:12px;cursor:pointer;">
              <input type="checkbox" name="enable_2fa" checked />
              <span><strong>Enable 2-Step Verification on every login</strong><br/><span class="muted small">Sends a 6-digit OTP to your email each time you sign in.</span></span>
            </label>
            <button type="submit" class="btn btn-acid btn-lg btn-block" id="signupSubmitBtn">Send Verification Code &rarr;</button>
          </form>
        </div>
      </div>
    </div>
  `;

  document.getElementById('signupPwd').addEventListener('input', e => {
    const v = e.target.value;
    let score = 0;
    if (v.length >= 6) score += 35;
    if (/[A-Z]/.test(v) || /\d/.test(v)) score += 35;
    if (/[^a-zA-Z0-9]/.test(v) || v.length >= 10) score += 30;
    const bar = document.getElementById('pwdStrengthBar');
    bar.style.width = `${score}%`;
    bar.style.background = score >= 70 ? '#16a34a' : score >= 35 ? '#f59e0b' : '#ff3b1f';
  });

  document.getElementById('signupPageForm').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = document.getElementById('signupSubmitBtn');
    btn.disabled = true; btn.textContent = 'Sending 6-digit code...';
    const fd = Object.fromEntries(new FormData(e.target));
    fd.enable_2fa = Boolean(e.target.querySelector('[name="enable_2fa"]').checked);
    try {
      const res = await api('/api/auth/register', { method: 'POST', body: fd });
      toast(`Verification code sent to ${res.email}`);
      const shell = document.getElementById('signupShell');
      shell.style.gridTemplateColumns = '1fr';
      renderOtpStep(shell, res, () => navigate('/account'));
    } catch (err) {
      btn.disabled = false; btn.textContent = 'Send Verification Code →';
      toast(err.message, 'error');
    }
  });
}

// ==================== UPGRADED ADMIN COMMAND CENTER (/admin) ====================
export async function renderAdmin(app) {
  if (!state.user || state.user.role !== 'admin') {
    app.innerHTML = `
      <div class="container" style="padding:80px 0;">
        <div class="empty-state auth-card-solo">
          <h3>404 — Route Not Found</h3>
          <p class="muted">That page doesn't exist in the archive.</p>
          <a href="/" data-link class="btn btn-acid" style="margin-top:12px;">Back Home &rarr;</a>
        </div>
      </div>
    `;
    return;
  }

  let activeTab = 'overview';
  let composePrefillTo = '';

  const navItems = [
    ['overview', 'Overview'],
    ['users', 'Users & 2FA'],
    ['orders', 'Orders'],
    ['catalog', 'Catalog CRUD'],
    ['compose', 'Send Email ✦'],
    ['smtp', 'SMTP & Sender'],
    ['outbox', 'Outbox Inspector'],
    ['promos', 'Promos & Support']
  ];

  async function draw() {
    const [ov, usersRes, ordRes, emailRes, smtp, promoRes, msgRes, prodRes] = await Promise.all([
      api('/api/admin/overview'),
      api('/api/admin/users'),
      api('/api/admin/orders'),
      api('/api/admin/emails'),
      api('/api/admin/smtp'),
      api('/api/admin/promos'),
      api('/api/admin/messages'),
      api('/api/products?limit=60')
    ]);

    const maxBrandStock = Math.max(1, ...ov.brandsBreakdown.map(b => b.stock));
    let content = '';

    if (activeTab === 'overview') {
      content = `
        <div class="kpi-grid">
          <div class="kpi-card"><span>Revenue</span><strong>${money(ov.kpis.revenue)}</strong></div>
          <div class="kpi-card"><span>Orders</span><strong>${ov.kpis.orders}</strong></div>
          <div class="kpi-card"><span>Users</span><strong>${ov.kpis.users}</strong></div>
          <div class="kpi-card"><span>Emails Sent</span><strong>${ov.kpis.emails}</strong></div>
        </div>
        <div class="two-col-wide-left">
          <div class="panel">
            <h3 style="margin:0 0 14px;font-family:var(--font-display);">Recent Orders</h3>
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
            <h3 style="margin:0 0 14px;font-family:var(--font-display);">Inventory by Brand</h3>
            <div class="bar-chart">
              ${ov.brandsBreakdown.slice(0, 8).map(b => `
                <div class="bar-row">
                  <span style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(b.name)}</span>
                  <div class="bar-track"><div class="bar-fill" style="width:${(b.stock/maxBrandStock)*100}%;"></div></div>
                  <span class="mono small muted" style="text-align:right;">${b.stock}</span>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      `;
    } else if (activeTab === 'users') {
      content = `
        <div class="panel data-table-wrap">
          <h3 style="margin:0 0 14px;font-family:var(--font-display);">Registered Users &amp; 2FA Controls (${usersRes.users.length})</h3>
          <table class="data-table">
            <thead><tr><th>User</th><th>Role</th><th>Verified</th><th>2-Step OTP</th><th>Orders</th><th></th></tr></thead>
            <tbody>
              ${usersRes.users.map(u => `
                <tr>
                  <td><strong>${esc(u.name)}</strong><br/><span class="small muted">${esc(u.email)}</span></td>
                  <td>
                    <select class="select select-sm js-u-role" data-id="${u.id}">
                      <option value="customer" ${u.role==='customer'?'selected':''}>customer</option>
                      <option value="admin" ${u.role==='admin'?'selected':''}>admin</option>
                    </select>
                  </td>
                  <td><button type="button" class="status-pill ${u.email_verified?'ok':'warn'} js-u-ver" data-id="${u.id}" data-val="${u.email_verified?0:1}" style="cursor:pointer;">${u.email_verified?'VERIFIED':'PENDING'}</button></td>
                  <td><button type="button" class="status-pill ${u.two_fa_enabled?'ok':''} js-u-2fa" data-id="${u.id}" data-val="${u.two_fa_enabled?0:1}" style="cursor:pointer;">${u.two_fa_enabled?'ON':'OFF'}</button></td>
                  <td class="mono">${u.order_count}</td>
                  <td><button type="button" class="btn btn-acid btn-sm js-u-mail" data-email="${esc(u.email)}">Email</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    } else if (activeTab === 'orders') {
      content = `
        <div class="panel data-table-wrap">
          <h3 style="margin:0 0 14px;font-family:var(--font-display);">Orders &amp; Auto-Email Dispatch (${ordRes.orders.length})</h3>
          <table class="data-table">
            <thead><tr><th>Order</th><th>Customer</th><th>Pairs</th><th>Total</th><th>Status</th></tr></thead>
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
      const inrRate = CURRENCIES.INR.rate;
      content = `
        <form class="panel" id="addProdForm" style="margin-bottom:20px;">
          <h3 style="margin:0 0 12px;font-family:var(--font-display);">+ Add New Shoe <span class="mono small muted">(Enter price in INR ₹)</span></h3>
          <div class="form-grid-4">
            <input class="input" name="name" placeholder="Shoe Name" required />
            <select class="select" name="brand_id">${state.brands.map(b => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}</select>
            <input class="input" type="number" step="1" name="price_inr" placeholder="Price (₹ INR)" required />
            <select class="select" name="shoe_style"><option value="runner">Runner 3D</option><option value="high">High 3D</option><option value="low">Low 3D</option><option value="trail">Trail 3D</option><option value="boot">Boot 3D</option></select>
          </div>
          <div style="display:flex;align-items:center;gap:12px;margin-top:12px;flex-wrap:wrap;">
            <button class="btn btn-acid btn-sm" type="submit">Create Sneaker</button>
            <span class="mono small muted" id="addProdUsdHint">Stored rate: ₹${inrRate} = $1 USD (auto-converts to all currencies)</span>
          </div>
        </form>
        <div class="panel data-table-wrap">
          <table class="data-table">
            <thead><tr><th>SKU</th><th>Model</th><th>Brand</th><th>Price</th><th>Stock</th><th>Actions</th></tr></thead>
            <tbody>
              ${prodRes.products.map(p => `
                <tr>
                  <td class="mono small">${esc(p.sku)}</td>
                  <td><strong>${esc(p.name)}</strong></td>
                  <td>${esc(p.brand_name)}</td>
                  <td><strong>₹${Math.round(p.price * inrRate).toLocaleString('en-IN')}</strong><br/><span class="mono small muted">$${Number(p.price).toFixed(2)}</span></td>
                  <td>${p.stock_total}</td>
                  <td style="display:flex;gap:6px;">
                    <button type="button" class="btn btn-outline btn-sm js-edit-prod" data-p='${esc(JSON.stringify({id:p.id,name:p.name,price:p.price,compare_price:p.compare_price,badge:p.badge,category:p.category,shoe_style:p.shoe_style}))}'>Edit</button>
                    <button type="button" class="btn btn-outline btn-sm js-del-prod" data-id="${p.id}">Del</button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    } else if (activeTab === 'compose') {
      content = `
        <div class="two-col-even">
          <form class="panel" id="emailComposeForm" style="display:grid;gap:12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <h3 style="margin:0;font-family:var(--font-display);">Send Email to User</h3>
              <span class="status-pill ok">From: ${esc(smtp.from)}</span>
            </div>
            <div class="field">
              <label>Quick Preset</label>
              <div class="chip-list">
                <button type="button" class="filter-chip js-preset" data-b="EXCLUSIVE DROP" data-s="Early Access: Air Volt P-6000 Restock" data-h="Your private link is live." data-m="Sizes US 8–12 just restocked in the vault before public drop. Use code STRIDE10 for 10% off today." data-cta="Shop Now">Drop Invite</button>
                <button type="button" class="filter-chip js-preset" data-b="PROMO ALERT" data-s="20% Off Orders $200+ — DROP20" data-h="48 Hours Only: 20% Off." data-m="Grab Salomon, Jordan, New Balance, or ASICS grails and apply DROP20 at checkout." data-cta="Claim 20% Off">Promo Blast</button>
                <button type="button" class="filter-chip js-preset" data-b="SECURITY NOTICE" data-s="Turn on 2-Step Email Verification" data-h="Keep your sneaker vault locked." data-m="Enable 2-Step OTP verification in your STRIDE Account settings so every login requires a 6-digit email code." data-cta="Open Security">Security</button>
              </div>
            </div>
            <div class="field">
              <label>Recipient (Pick user, broadcast, or type email)</label>
              <select class="select" id="composeRecipientSel" style="margin-bottom:6px;">
                <option value="">Select target...</option>
                <option value="__ALL_USERS__">ALL REGISTERED USERS (${usersRes.users.length})</option>
                <option value="__ALL_SUBSCRIBERS__">ALL NEWSLETTER SUBSCRIBERS</option>
                ${usersRes.users.map(u => `<option value="${esc(u.email)}">${esc(u.name)} — ${esc(u.email)}</option>`).join('')}
              </select>
              <input class="input" name="to" id="composeTo" required value="${esc(composePrefillTo || 'zoe@stride.local')}" placeholder="user@example.com" />
            </div>
            <div class="field"><label>Badge Label</label><input class="input" name="badge" id="cmpBadge" value="STRIDE DISPATCH" /></div>
            <div class="field"><label>Email Subject</label><input class="input" name="subject" id="cmpSubject" required value="Early Access: Exclusive Drop Inside" /></div>
            <div class="field"><label>Headline</label><input class="input" name="headline" id="cmpHeadline" value="You got first dibs on this drop." /></div>
            <div class="field"><label>Message Body</label><textarea class="textarea" rows="5" name="body" id="cmpBody" required>Hey sneakerhead,\n\nWe unlocked early vault access for your account. Pair it with promo code STRIDE10 at checkout.</textarea></div>
            <div class="form-grid">
              <div class="field"><label>Button Label</label><input class="input" name="ctaLabel" id="cmpCtaLabel" value="Shop Archive" /></div>
              <div class="field"><label>Button URL</label><input class="input" name="ctaUrl" id="cmpCtaUrl" value="http://localhost:3000/shop" /></div>
            </div>
            <button type="submit" class="btn btn-acid btn-lg" id="sendCustomEmailBtn">Send Branded Email &rarr;</button>
          </form>

          <div class="panel">
            <h3 style="margin:0 0 10px;font-family:var(--font-display);">Live HTML Preview</h3>
            <p class="small muted" style="margin:0 0 12px;">Relay: <strong>${esc(smtp.host || 'Outbox Inspector (configure SMTP in next tab for live delivery)')}</strong></p>
            <div id="composePreviewBox" style="background:#0A0A0C;color:#F4F3EF;border-radius:16px;padding:24px;border:1px solid #242429;"></div>
          </div>
        </div>
      `;
    } else if (activeTab === 'smtp') {
      content = `
        <div class="two-col-even">
          <div class="panel">
            <h3 style="margin:0 0 6px;font-family:var(--font-display);">Sender Email &amp; SMTP Relay</h3>
            <p class="small muted" style="margin:0 0 14px;">Pre-configured for <strong>strideculture3@gmail.com</strong> (Gmail SMTP <code>smtp.gmail.com:465</code>). Paste your <strong>16-character Google App Password</strong> below and save to send real emails instantly!</p>
            <div class="dev-otp-banner" style="font-size:0.8rem;">
              <strong>Recommended for Render Free (Port 443 — Never Blocked!):</strong><br/>
              1. Free signup at <strong>brevo.com</strong> (300 emails/day free, no domain needed)<br/>
              2. Verify <strong>strideculture3@gmail.com</strong> under <em>Senders</em><br/>
              3. Copy API Key (<code>xkeysib-...</code>) &amp; paste in <strong>Brevo API Key</strong> below (or <code>BREVO_API_KEY</code> on Render).
            </div>
            <form id="smtpForm" style="display:grid;gap:10px;">
              <div class="field"><label>Sender Identity ("From" Email)</label><input class="input" name="from" value="${esc(smtp.from)}" placeholder="STRIDE Culture <strideculture3@gmail.com>" /></div>
              <div class="field"><label>Brevo HTTPS API Key (Works on Render Free!)</label><input class="input" type="password" name="brevoKey" value="${esc(smtp.brevoKey || '')}" placeholder="xkeysib-..." /></div>
              <div class="field"><label>SMTP Host (Fallback when no Brevo key)</label><input class="input" name="host" value="${esc(smtp.host)}" placeholder="smtp.gmail.com" /></div>
              <div class="form-grid">
                <div class="field"><label>Port</label><input class="input" type="number" name="port" value="${smtp.port}" /></div>
                <div class="field"><label>Secure SSL/TLS</label><select class="select" name="secure"><option value="false" ${!smtp.secure?'selected':''}>false (587 STARTTLS)</option><option value="true" ${smtp.secure?'selected':''}>true (465 SSL)</option></select></div>
              </div>
              <div class="field"><label>SMTP Username / Email</label><input class="input" name="user" value="${esc(smtp.user)}" placeholder="strideculture3@gmail.com" /></div>
              <div class="field"><label>Gmail App Password (16 chars)</label><input class="input" type="password" name="pass" value="${esc(smtp.pass)}" placeholder="xxxx xxxx xxxx xxxx" /></div>
              <button class="btn btn-dark" type="submit">Save Sender &amp; SMTP Config</button>
            </form>
          </div>

          <div class="panel" style="display:grid;gap:16px;align-content:start;">
            <div>
              <h3 style="margin:0 0 6px;font-family:var(--font-display);">1-Click Real SMTP Test Inbox</h3>
              <p class="small muted" style="margin:0 0 12px;">Don’t have MailBuster credentials handy? Auto-provision a genuine working Nodemailer Ethereal sender email &amp; inbox with live web preview URLs.</p>
              <button type="button" class="btn btn-acid btn-block" id="etherealBtn">Auto-Create New Sender Email (Ethereal) ✦</button>
              <div id="etherealInfo" class="small" style="margin-top:8px;"></div>
            </div>
            <hr style="border:none;border-top:1px solid var(--line);width:100%;" />
            <div>
              <h4 style="margin:0 0 8px;font-family:var(--font-mono);font-size:12px;">SEND TEST PING</h4>
              <form id="smtpTestForm" style="display:flex;gap:8px;">
                <input class="input" type="email" name="to" value="${esc(state.user.email)}" required />
                <button class="btn btn-dark" type="submit">Test</button>
              </form>
            </div>
          </div>
        </div>
      `;
    } else if (activeTab === 'outbox') {
      content = `
        <div class="panel data-table-wrap">
          <h3 style="margin:0 0 14px;font-family:var(--font-display);">Sent &amp; Queued Email Logs (${emailRes.emails.length})</h3>
          <table class="data-table">
            <thead><tr><th>Recipient</th><th>Subject</th><th>Template</th><th>Status</th><th>Preview</th></tr></thead>
            <tbody>
              ${emailRes.emails.map(em => `
                <tr>
                  <td class="small">${esc(em.recipient)}</td>
                  <td class="small"><strong>${esc(em.subject)}</strong><br/><span class="muted">${esc(em.smtp_host)}</span></td>
                  <td><span class="status-pill">${esc(em.template)}</span></td>
                  <td><span class="status-pill ${esc(em.status)}">${esc(em.status)}</span></td>
                  <td><button type="button" class="btn btn-outline btn-sm js-view-email" data-id="${em.id}">View HTML</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    } else if (activeTab === 'promos') {
      content = `
        <div class="two-col-even">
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
              <button class="btn btn-acid btn-sm" type="submit">Save Code</button>
            </form>
          </div>
          <div class="panel">
            <h3 style="margin:0 0 12px;font-family:var(--font-display);">Support Inbox (${msgRes.messages.length})</h3>
            ${msgRes.messages.length ? msgRes.messages.map(m => `<div style="padding:10px 0;border-bottom:1px solid var(--line);" class="small"><strong>${esc(m.name)}</strong> <span class="muted">(${esc(m.email)}) · ${esc(m.topic)}</span><p style="margin:4px 0 0;">${esc(m.message)}</p></div>`).join('') : '<p class="muted small">No messages yet.</p>'}
          </div>
        </div>
      `;
    }

    app.innerHTML = `
      <div class="container">
        <div class="admin-shell">
          <aside class="admin-rail">
            <div class="admin-rail-brand">STRIDE // COMMAND CENTER</div>
            ${navItems.map(([k, lbl]) => `
              <button type="button" class="admin-nav-btn ${activeTab===k?'active':''} js-adm-nav" data-tab="${k}">
                <span>${lbl}</span>
                ${k === 'outbox' ? `<span class="pill">${emailRes.emails.length}</span>` : k === 'users' ? `<span class="pill">${usersRes.users.length}</span>` : ''}
              </button>
            `).join('')}
          </aside>
          <div>${content}</div>
        </div>
      </div>
    `;

    // Bind Navigation
    app.querySelectorAll('.js-adm-nav').forEach(b => b.addEventListener('click', () => { activeTab = b.dataset.tab; draw(); }));

    // Bind Users
    app.querySelectorAll('.js-u-role').forEach(sel => sel.addEventListener('change', async () => {
      await api(`/api/admin/users/${sel.dataset.id}`, { method: 'PATCH', body: { role: sel.value } });
      toast('User role updated ✓');
    }));
    app.querySelectorAll('.js-u-ver').forEach(b => b.addEventListener('click', async () => {
      await api(`/api/admin/users/${b.dataset.id}`, { method: 'PATCH', body: { email_verified: b.dataset.val === '1' } });
      toast('Verification status updated'); draw();
    }));
    app.querySelectorAll('.js-u-2fa').forEach(b => b.addEventListener('click', async () => {
      await api(`/api/admin/users/${b.dataset.id}`, { method: 'PATCH', body: { two_fa_enabled: b.dataset.val === '1' } });
      toast('User 2FA toggled'); draw();
    }));
    app.querySelectorAll('.js-u-mail').forEach(b => b.addEventListener('click', () => {
      composePrefillTo = b.dataset.email; activeTab = 'compose'; draw();
    }));

    // Bind Orders
    app.querySelectorAll('.js-ord-status').forEach(sel => sel.addEventListener('change', async () => {
      try {
        const res = await api(`/api/admin/orders/${sel.dataset.id}`, { method: 'PATCH', body: { status: sel.value } });
        toast(`Order → ${sel.value} (Mail: ${res.mail.status})`); draw();
      } catch (err) { toast(err.message, 'error'); }
    }));

    // Bind Catalog CRUD (INR ₹ input -> auto-converted to base USD in DB)
    const inrRate = CURRENCIES.INR.rate;
    const addPriceInput = document.querySelector('#addProdForm [name="price_inr"]');
    const addUsdHint = document.getElementById('addProdUsdHint');
    addPriceInput?.addEventListener('input', () => {
      const v = Number(addPriceInput.value);
      if (addUsdHint) {
        addUsdHint.textContent = v > 0
          ? `₹${Math.round(v).toLocaleString('en-IN')} = $${(v / inrRate).toFixed(2)} USD base`
          : `Stored rate: ₹${inrRate} = $1 USD (auto-converts to all currencies)`;
      }
    });
    document.getElementById('addProdForm')?.addEventListener('submit', async e => {
      e.preventDefault();
      try {
        const fd = Object.fromEntries(new FormData(e.target));
        fd.price = Number((Number(fd.price_inr) / inrRate).toFixed(2));
        delete fd.price_inr;
        await api('/api/admin/products', { method: 'POST', body: fd });
        toast('Sneaker added (INR saved) ✓'); draw();
      } catch (err) { toast(err.message, 'error'); }
    });
    app.querySelectorAll('.js-del-prod').forEach(b => b.addEventListener('click', async () => {
      try {
        await api(`/api/admin/products/${b.dataset.id}`, { method: 'DELETE' });
        toast('Sneaker deleted'); draw();
      } catch (err) { toast(err.message, 'error'); }
    }));
    app.querySelectorAll('.js-edit-prod').forEach(b => b.addEventListener('click', () => {
      const p = JSON.parse(b.dataset.p);
      const priceInr = Math.round(p.price * inrRate);
      const compareInr = p.compare_price ? Math.round(p.compare_price * inrRate) : '';
      openModal(`Edit: ${p.name}`, `
        <form id="editProdModalForm" style="display:grid;gap:12px;">
          <div class="field"><label>Name</label><input class="input" name="name" value="${esc(p.name)}" required /></div>
          <div class="form-grid">
            <div class="field">
              <label>Price (₹ INR)</label>
              <input class="input" type="number" step="1" name="price_inr" id="editPriceInr" value="${priceInr}" required />
              <span class="mono small muted" id="editUsdPreview">= $${Number(p.price).toFixed(2)} USD base</span>
            </div>
            <div class="field">
              <label>Compare / MRP (₹ INR)</label>
              <input class="input" type="number" step="1" name="compare_inr" value="${compareInr}" placeholder="Optional" />
            </div>
          </div>
          <div class="form-grid">
            <div class="field"><label>Badge</label><input class="input" name="badge" value="${esc(p.badge || '')}" /></div>
            <div class="field"><label>Restock (+units/size)</label><input class="input" type="number" name="add_stock" value="0" /></div>
          </div>
          <button type="submit" class="btn btn-acid">Save Changes</button>
        </form>
      `);
      document.getElementById('editPriceInr')?.addEventListener('input', e => {
        const v = Number(e.target.value);
        const hint = document.getElementById('editUsdPreview');
        if (hint && v > 0) hint.textContent = `= $${(v / inrRate).toFixed(2)} USD base`;
      });
      document.getElementById('editProdModalForm').addEventListener('submit', async e => {
        e.preventDefault();
        try {
          const fd = Object.fromEntries(new FormData(e.target));
          const payload = {
            name: fd.name,
            price: Number((Number(fd.price_inr) / inrRate).toFixed(2)),
            compare_price: fd.compare_inr ? Number((Number(fd.compare_inr) / inrRate).toFixed(2)) : null,
            badge: fd.badge,
            add_stock: Number(fd.add_stock) || 0
          };
          await api(`/api/admin/products/${p.id}`, { method: 'PATCH', body: payload });
          document.getElementById('genericModal').hidden = true;
          toast(`Updated → ₹${Math.round(Number(fd.price_inr)).toLocaleString('en-IN')} ✓`); draw();
        } catch (err) { toast(err.message, 'error'); }
      });
    }));

    // Bind Email Composer Live Preview
    const updatePreview = () => {
      const box = document.getElementById('composePreviewBox');
      if (!box) return;
      const badge = document.getElementById('cmpBadge').value;
      const headline = document.getElementById('cmpHeadline').value;
      const body = document.getElementById('cmpBody').value;
      const cta = document.getElementById('cmpCtaLabel').value;
      box.innerHTML = `
        <div style="font-weight:900;letter-spacing:0.14em;padding-bottom:14px;border-bottom:1px solid #1E1E24;margin-bottom:18px;">STRIDE <span style="color:#D8FF2A;">//</span></div>
        <span style="display:inline-block;background:#D8FF2A;color:#0A0A0C;padding:4px 10px;border-radius:999px;font-size:10px;font-weight:800;margin-bottom:12px;">${esc(badge)}</span>
        <h2 style="margin:0 0 10px;color:#fff;">${esc(headline)}</h2>
        <div style="color:#C4C4CC;font-size:0.9rem;line-height:1.6;white-space:pre-line;margin-bottom:18px;">${esc(body)}</div>
        ${cta ? `<span style="display:inline-block;background:#D8FF2A;color:#0A0A0C;font-weight:800;padding:10px 20px;border-radius:999px;font-size:12px;">${esc(cta)} &rarr;</span>` : ''}
      `;
    };
    if (activeTab === 'compose') {
      updatePreview();
      ['cmpBadge','cmpHeadline','cmpBody','cmpCtaLabel'].forEach(id => document.getElementById(id)?.addEventListener('input', updatePreview));
      document.getElementById('composeRecipientSel').addEventListener('change', e => {
        if (e.target.value) document.getElementById('composeTo').value = e.target.value;
      });
      app.querySelectorAll('.js-preset').forEach(btn => btn.addEventListener('click', () => {
        document.getElementById('cmpBadge').value = btn.dataset.b;
        document.getElementById('cmpSubject').value = btn.dataset.s;
        document.getElementById('cmpHeadline').value = btn.dataset.h;
        document.getElementById('cmpBody').value = btn.dataset.m;
        document.getElementById('cmpCtaLabel').value = btn.dataset.cta;
        updatePreview();
      }));
      document.getElementById('emailComposeForm').addEventListener('submit', async e => {
        e.preventDefault();
        const btn = document.getElementById('sendCustomEmailBtn');
        btn.disabled = true; btn.textContent = 'Dispatching...';
        try {
          const res = await api('/api/admin/email/send', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) });
          toast(`Dispatched ${res.sentCount} email(s) (${res.results[0]?.status}) ✓`);
          activeTab = 'outbox'; draw();
        } catch (err) {
          btn.disabled = false; btn.textContent = 'Send Branded Email →';
          toast(err.message, 'error');
        }
      });
    }

    // Bind SMTP & Ethereal
    document.getElementById('smtpForm')?.addEventListener('submit', async e => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target));
      fd.secure = fd.secure === 'true'; fd.port = Number(fd.port);
      await api('/api/admin/smtp', { method: 'POST', body: fd });
      toast('Sender & SMTP config saved ✓'); draw();
    });
    document.getElementById('etherealBtn')?.addEventListener('click', async e => {
      e.target.disabled = true; e.target.textContent = 'Creating real SMTP account...';
      try {
        const res = await api('/api/admin/smtp/ethereal', { method: 'POST' });
        toast(`New sender created: ${res.smtp.user} ✓`);
        document.getElementById('etherealInfo').innerHTML = `Created! Web Inbox: <a href="${esc(res.webUrl)}" target="_blank" style="text-decoration:underline;font-weight:700;">${esc(res.webUrl)}</a>`;
        setTimeout(draw, 1200);
      } catch (err) {
        e.target.disabled = false; e.target.textContent = 'Auto-Create New Sender Email (Ethereal) ✦';
        toast(err.message, 'error');
      }
    });
    document.getElementById('smtpTestForm')?.addEventListener('submit', async e => {
      e.preventDefault();
      const res = await api('/api/admin/smtp/test', { method: 'POST', body: { to: new FormData(e.target).get('to') } });
      toast(`Test ping: ${res.mail.status}`);
      if (res.mail.preview_url) window.open(res.mail.preview_url, '_blank');
      draw();
    });

    // Bind Outbox & Promos
    app.querySelectorAll('.js-view-email').forEach(b => b.addEventListener('click', async () => {
      const { email } = await api(`/api/admin/emails/${b.dataset.id}`);
      openModal(email.subject, `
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
      toast('Promo saved ✓'); draw();
    });
  }

  await draw();
}
