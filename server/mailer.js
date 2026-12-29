import nodemailer from 'nodemailer';
import { db } from './db.js';

export function getSmtpConfig() {
  const rows = db.prepare('SELECT key, value FROM settings WHERE key LIKE ? OR key = ?').all('smtp_%', 'brevo_api_key');
  const map = {};
  for (const r of rows) map[r.key] = r.value;

  return {
    brevoKey: (map.brevo_api_key || process.env.BREVO_API_KEY || '').trim(),
    host: (map.smtp_host || process.env.SMTP_HOST || 'smtp.gmail.com').trim(),
    port: Number(map.smtp_port || process.env.SMTP_PORT || 465),
    secure: String(map.smtp_secure ?? process.env.SMTP_SECURE ?? 'true').toLowerCase() === 'true',
    user: (map.smtp_user || process.env.SMTP_USER || 'strideculture3@gmail.com').trim(),
    pass: (map.smtp_pass || process.env.SMTP_PASS || '').replace(/\s+/g, '').trim(),
    from: (map.smtp_from || process.env.SMTP_FROM || 'STRIDE Culture <strideculture3@gmail.com>').trim()
  };
}

function escHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseFromHeader(fromStr) {
  const clean = String(fromStr || '').trim().replace(/^["']|["']$/g, '').trim();
  const m = clean.match(/^(.*?)<([^>]+)>$/);
  if (m) return { name: m[1].trim().replace(/^["']|["']$/g, '') || 'STRIDE Culture', email: m[2].trim() };
  return { name: 'STRIDE Culture', email: clean || 'strideculture3@gmail.com' };
}

export function saveSmtpConfig(cfg) {
  const upsert = db.prepare(`
    INSERT INTO settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `);
  const entries = {
    smtp_host: String(cfg.host ?? '').trim(),
    smtp_port: String(cfg.port ?? 465),
    smtp_secure: cfg.secure ? 'true' : 'false',
    smtp_user: String(cfg.user ?? '').trim(),
    smtp_from: String(cfg.from || 'STRIDE Culture <strideculture3@gmail.com>').trim()
  };
  if (cfg.pass !== undefined && cfg.pass !== '••••••••') {
    entries.smtp_pass = String(cfg.pass).replace(/\s+/g, '');
  }
  if (cfg.brevoKey !== undefined && cfg.brevoKey !== '••••••••') {
    entries.brevo_api_key = String(cfg.brevoKey).trim();
  }
  for (const [k, v] of Object.entries(entries)) upsert.run(k, v);
  return getSmtpConfig();
}

export async function provisionEtherealAccount() {
  const account = await nodemailer.createTestAccount();
  const saved = saveSmtpConfig({
    host: account.smtp.host,
    port: account.smtp.port,
    secure: account.smtp.secure,
    user: account.user,
    pass: account.pass,
    from: `STRIDE Dispatch <${account.user}>`
  });
  return { ...saved, webUrl: account.web };
}

function wrapEmailLayout(title, preheader, bodyHtml) {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${title}</title>
</head>
<body style="margin:0;padding:24px;background:#EFECE6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0A0A0A;">
  <div style="display:none;max-height:0;overflow:hidden;">${preheader}</div>
  <div style="max-width:600px;margin:0 auto;background:#0A0A0C;color:#F4F3EF;border-radius:18px;overflow:hidden;border:1px solid #242429;">
    <div style="padding:22px 28px;border-bottom:1px solid #1E1E24;">
      <table width="100%" cellpadding="0" cellspacing="0"><tr>
        <td><span style="font-size:22px;font-weight:900;letter-spacing:0.14em;color:#F4F3EF;">STRIDE <span style="color:#D8FF2A;">//</span></span></td>
        <td align="right"><span style="font-size:10px;letter-spacing:0.14em;color:#9CA3AF;text-transform:uppercase;">DISPATCH RELAY</span></td>
      </tr></table>
    </div>
    <div style="padding:30px 28px;">
      ${bodyHtml}
    </div>
    <div style="padding:18px 28px;background:#111115;border-top:1px solid #1E1E24;font-size:11px;color:#8E8E98;line-height:1.6;">
      Dispatched from <strong>STRIDE Archive Security &amp; Drop Desk</strong>.<br/>
      Compatible with MailBuster SMTP, Gmail App Password SMTP, Mailpit, and Ethereal live test inboxes.
    </div>
  </div>
</body>
</html>`;
}

export async function sendMail({ to, subject, template = 'generic', html, text, preheader = '' }) {
  const cfg = getSmtpConfig();
  const fullHtml = html.startsWith('<!DOCTYPE') ? html : wrapEmailLayout(subject, preheader || subject, html);

  let status = 'OUTBOX_PREVIEW';
  let smtpResponse = 'Saved to SQLite Outbox Inspector (set BREVO_API_KEY in Render Environment Variables for live delivery)';
  let errorText = null;
  let previewUrl = null;
  let usedHost = cfg.brevoKey ? 'api.brevo.com (HTTPS)' : (cfg.host ? `${cfg.host}:${cfg.port}` : 'unconfigured');

  if (cfg.brevoKey) {
    // 1. Brevo HTTPS API (Port 443 — works 100% on Render Free & localhost!)
    try {
      const sender = parseFromHeader(cfg.from);
      const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'accept': 'application/json',
          'content-type': 'application/json',
          'api-key': cfg.brevoKey
        },
        body: JSON.stringify({
          sender,
          to: [{ email: to }],
          subject,
          htmlContent: fullHtml,
          textContent: text || subject
        })
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(json.message || `Brevo HTTP ${resp.status}`);
      status = 'SENT_BREVO';
      smtpResponse = `Delivered via Brevo HTTPS API (messageId: ${json.messageId || 'ok'})`;
    } catch (err) {
      status = 'SMTP_FAILED_LOGGED';
      errorText = err.message || String(err);
      smtpResponse = 'Brevo HTTPS delivery failed; email preserved in Outbox Inspector';
      console.error('[MAILER ERROR - BREVO]', { to, subject, error: errorText });
    }
  } else {
    const isGmail = /gmail\.com/i.test(cfg.host);
    const canSendLive = Boolean(cfg.host && (!isGmail || cfg.pass) && (!cfg.user || cfg.pass));

    if (canSendLive) {
      try {
        const transportOpts = isGmail
          ? {
              service: 'gmail',
              auth: { user: cfg.user, pass: cfg.pass },
              connectionTimeout: 10000,
              greetingTimeout: 10000
            }
          : {
              host: cfg.host,
              port: cfg.port,
              secure: cfg.secure,
              connectionTimeout: 10000,
              greetingTimeout: 10000
            };
        if (!isGmail) {
          if (cfg.user || cfg.pass) transportOpts.auth = { user: cfg.user, pass: cfg.pass };
          else transportOpts.ignoreTLS = true;
        }
        const transporter = nodemailer.createTransport(transportOpts);
        const info = await transporter.sendMail({
          from: cfg.from,
          to,
          subject,
          text: text || subject,
          html: fullHtml
        });
        status = 'SENT_SMTP';
        previewUrl = nodemailer.getTestMessageUrl(info) || null;
        smtpResponse = previewUrl
          ? `Sent! Live preview: ${previewUrl}`
          : (info.response || `MessageId: ${info.messageId}`);
      } catch (err) {
        status = 'SMTP_FAILED_LOGGED';
        errorText = err.message || String(err);
        smtpResponse = 'SMTP delivery failed; email preserved in Outbox Inspector';
        console.error('[MAILER ERROR - SMTP]', { to, subject, host: cfg.host, port: cfg.port, error: errorText });
      }
    }
  }

  const res = db.prepare(`
    INSERT INTO email_logs (recipient, subject, template, status, smtp_host, smtp_response, error_text, html_body)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    to,
    subject,
    template,
    status,
    usedHost,
    smtpResponse,
    errorText,
    fullHtml
  );

  return {
    id: Number(res.lastInsertRowid),
    status,
    smtp_host: usedHost,
    smtp_response: smtpResponse,
    preview_url: previewUrl,
    error: errorText
  };
}

export function buildOtpEmail({ name = 'Member', code, purpose = 'signup_verify' }) {
  const safeName = escHtml(name);
  const safeCode = escHtml(code);
  const isSignup = purpose === 'signup_verify';
  const badge = isSignup ? 'EMAIL VERIFICATION' : '2-STEP LOGIN CODE';
  const heading = isSignup ? 'Verify your email to activate your vault.' : 'Confirm your STRIDE sign-in.';
  const intro = isSignup
    ? `Welcome, ${safeName}. Enter the 6-digit verification code below to confirm your email and unlock drops, saved 3D builds, and order tracking.`
    : `Hi ${safeName}, a sign-in attempt was started for your account. Enter the 6-digit security code below to finish logging in.`;

  return `
    <div style="display:inline-block;background:#D8FF2A;color:#0A0A0C;padding:4px 12px;border-radius:999px;font-size:11px;font-weight:800;letter-spacing:0.1em;margin-bottom:16px;">${badge}</div>
    <h1 style="margin:0 0 10px;font-size:24px;color:#FFFFFF;line-height:1.2;">${heading}</h1>
    <p style="margin:0 0 22px;color:#B4B4BC;font-size:14px;line-height:1.6;">${intro}</p>
    <div style="background:#15151B;border:1px solid #2B2B36;border-radius:14px;padding:24px;text-align:center;margin:0 0 22px;">
      <div style="font-size:10px;color:#9CA3AF;letter-spacing:0.16em;text-transform:uppercase;margin-bottom:10px;">ONE-TIME VERIFICATION CODE</div>
      <div style="font-family:'Courier New',monospace;font-size:40px;font-weight:900;letter-spacing:0.32em;color:#D8FF2A;padding-left:0.32em;">${safeCode}</div>
      <div style="font-size:12px;color:#8E8E98;margin-top:12px;">Expires in <strong>10 minutes</strong> · Do not share this code</div>
    </div>
    <p style="margin:0;font-size:12px;color:#8E8E98;line-height:1.5;">Didn't request this code? You can safely ignore this email — your account stays locked.</p>
  `;
}

export function buildCustomBroadcastEmail({ badge = 'STRIDE DISPATCH', headline, body, ctaLabel, ctaUrl }) {
  const safeBody = escHtml(body || '').replace(/\n/g, '<br/>');
  const safeUrl = /^https?:\/\//i.test(String(ctaUrl || '')) ? escHtml(ctaUrl) : '';
  return `
    <div style="display:inline-block;background:#D8FF2A;color:#0A0A0C;padding:4px 12px;border-radius:999px;font-size:11px;font-weight:800;letter-spacing:0.1em;margin-bottom:14px;">${escHtml(badge)}</div>
    <h1 style="margin:0 0 12px;font-size:26px;color:#FFFFFF;line-height:1.18;">${escHtml(headline)}</h1>
    <div style="color:#C4C4CC;font-size:15px;line-height:1.65;margin-bottom:22px;">${safeBody}</div>
    ${ctaLabel && safeUrl ? `<a href="${safeUrl}" style="display:inline-block;background:#D8FF2A;color:#0A0A0C;text-decoration:none;font-weight:800;padding:12px 24px;border-radius:999px;font-size:13px;">${escHtml(ctaLabel)} &rarr;</a>` : ''}
  `;
}

export function buildOrderConfirmationEmail(order, items) {
  const rows = items.map(it => `
    <tr>
      <td style="padding:10px 0;border-bottom:1px solid #222;color:#F4F3EF;">
        <strong>${escHtml(it.product_name)}</strong><br/>
        <span style="font-size:12px;color:#9CA3AF;">${escHtml(it.brand_name)} · US ${escHtml(it.size_us)} × ${Number(it.quantity)}</span>
      </td>
      <td style="padding:10px 0;border-bottom:1px solid #222;text-align:right;color:#F4F3EF;font-weight:700;">
        $${(Number(it.unit_price) * Number(it.quantity)).toFixed(2)}
      </td>
    </tr>
  `).join('');

  return `
    <div style="display:inline-block;background:#D8FF2A;color:#0A0A0A;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:800;letter-spacing:0.1em;margin-bottom:14px;">ORDER CONFIRMED</div>
    <h1 style="margin:0 0 8px;font-size:26px;color:#FFFFFF;">We locked your pairs, ${escHtml(order.customer_name)}.</h1>
    <p style="margin:0 0 20px;color:#A1A1AA;font-size:14px;line-height:1.5;">Order <strong style="color:#D8FF2A;">${escHtml(order.order_number)}</strong> is queued for our 5-point authentication bench.</p>
    <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">${rows}</table>
    <div style="background:#141416;border:1px solid #232327;border-radius:12px;padding:14px 16px;font-size:13px;line-height:1.8;">
      <div style="display:flex;justify-content:space-between;"><span style="color:#9CA3AF;">Subtotal</span><span>$${Number(order.subtotal).toFixed(2)}</span></div>
      ${order.discount > 0 ? `<div style="display:flex;justify-content:space-between;"><span style="color:#D8FF2A;">Discount (${order.promo_code || ''})</span><span style="color:#D8FF2A;">-$${Number(order.discount).toFixed(2)}</span></div>` : ''}
      <div style="display:flex;justify-content:space-between;"><span style="color:#9CA3AF;">Shipping</span><span>${order.shipping_fee === 0 ? 'FREE' : '$' + Number(order.shipping_fee).toFixed(2)}</span></div>
      <div style="display:flex;justify-content:space-between;"><span style="color:#9CA3AF;">Estimated Tax</span><span>$${Number(order.tax).toFixed(2)}</span></div>
      <div style="display:flex;justify-content:space-between;border-top:1px solid #2A2A2F;margin-top:8px;padding-top:8px;font-size:16px;font-weight:800;"><span>Total</span><span style="color:#D8FF2A;">$${Number(order.total).toFixed(2)}</span></div>
    </div>
    <p style="margin:18px 0 0;font-size:12px;color:#9CA3AF;">Track status live anytime on <a href="${process.env.SITE_URL || 'http://localhost:3000'}/orders" style="color:#D8FF2A;">STRIDE Order Tracker</a>.</p>
  `;
}

export function buildDropAlertEmail(product, sizeUs) {
  return `
    <div style="display:inline-block;background:#FF3B1F;color:#FFFFFF;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:800;letter-spacing:0.1em;margin-bottom:14px;">DROP ALERT ACTIVE</div>
    <h1 style="margin:0 0 8px;font-size:24px;color:#FFFFFF;">You’re on the list for ${product.name}.</h1>
    <p style="margin:0 0 18px;color:#A1A1AA;font-size:14px;">Size locked: <strong style="color:#D8FF2A;">US ${sizeUs}</strong> · Retail: <strong>$${Number(product.price).toFixed(0)}</strong></p>
    <div style="background:#141416;border:1px solid #232327;border-radius:12px;padding:16px;">
      <div style="font-size:12px;color:#9CA3AF;text-transform:uppercase;letter-spacing:0.08em;">Colorway</div>
      <div style="font-size:15px;font-weight:700;margin-top:4px;">${product.colorway}</div>
      <div style="font-size:12px;color:#9CA3AF;margin-top:12px;">Scheduled Release: <strong style="color:#FFF;">${product.drop_at ? new Date(product.drop_at).toUTCString() : 'TBA'}</strong></div>
    </div>
  `;
}

export function buildCustomDesignEmail(design) {
  const swatch = (label, hex) => {
    const safeHex = /^#[0-9a-fA-F]{3,8}$/.test(String(hex || '')) ? hex : '#888888';
    return `
    <div style="display:inline-block;margin-right:10px;margin-bottom:10px;background:#1A1A1D;padding:8px 12px;border-radius:10px;border:1px solid #2A2A2E;font-size:12px;">
      <span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${safeHex};border:1px solid #555;vertical-align:middle;margin-right:6px;"></span>
      ${escHtml(label)}: <strong>${escHtml(safeHex)}</strong>
    </div>`;
  };
  return `
    <div style="display:inline-block;background:#D8FF2A;color:#0A0A0A;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:800;letter-spacing:0.1em;margin-bottom:14px;">3D LAB SPEC SHEET</div>
    <h1 style="margin:0 0 8px;font-size:24px;color:#FFFFFF;">${escHtml(design.name)}</h1>
    <p style="margin:0 0 18px;color:#A1A1AA;font-size:14px;">Silhouette: <strong style="color:#FFF;text-transform:uppercase;">${escHtml(design.silhouette)}</strong> · Material: <strong style="color:#FFF;text-transform:uppercase;">${escHtml(design.material)}</strong> · Finish: <strong style="color:#FFF;text-transform:uppercase;">${escHtml(design.finish)}</strong></p>
    <div>
      ${swatch('Upper', design.upper_hex)}
      ${swatch('Midsole', design.midsole_hex)}
      ${swatch('Accent', design.accent_hex)}
      ${swatch('Outsole', design.outsole_hex)}
      ${swatch('Laces', design.laces_hex)}
    </div>
    <p style="margin:14px 0 0;font-size:12px;color:#9CA3AF;">Saved in your STRIDE Account Vault. Re-open anytime in /3d-lab.</p>
  `;
}
