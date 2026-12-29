# STRIDE Culture // Multi-Brand Footwear Archive & 3D Lab

[![Live Demo](https://img.shields.io/badge/LIVE%20DEMO-stride--culture.onrender.com-D8FF2A?style=for-the-badge&labelColor=0A0A0C)](https://stride-culture.onrender.com/)
[![Node.js](https://img.shields.io/badge/Node.js-22.5%2B-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Three.js](https://img.shields.io/badge/Three.js-3D%20Blueprint%20Lab-000000?style=for-the-badge&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-003B57?style=for-the-badge&logo=sqlite&logoColor=white)](https://nodejs.org/api/sqlite.html)

**STRIDE Culture** is a full-stack, Gen-Z editorial sneaker and footwear commerce platform featuring **14 global brands**, an interactive **Three.js Blueprint CAD 3D Sneaker Lab**, **multi-currency switching (`USD`, `INR`, `EUR`, `GBP`, `JPY`)**, **email 2-step OTP verification**, **free standard shipping**, and a built-in **UPI / QR, Card, Netbanking, & Razorpay-ready checkout**.

### 🌐 Live Site
**Visit now:** [https://stride-culture.onrender.com/](https://stride-culture.onrender.com/)

*(Hosted on Render Free — the first visit after inactivity may take ~30–60 seconds to wake up.)*

---

## Key Features

- **14 Iconic Brands** — Nike, Jordan, Adidas, New Balance, ASICS, Salomon, Puma, On Running, Hoka, Vans, Converse, Reebok, Timberland, and Dr. Martens.
- **Interactive 3D Sneaker Lab (`/3d-lab`)** — Powered locally by **Three.js** in a signature **Blueprint CAD wireframe** style (`high`, `runner`, `low`, `trail`, `boot` silhouettes), 5 customizable color zones, material finishes, camera presets, **exploded-view layer slider**, saveable builds, and email spec sheets.
- **Global Currency Selector** — Switch the entire storefront instantly between **USD (`$`)**, **INR (`₹`)**, **EUR (`€`)**, **GBP (`£`)**, and **JPY (`¥`)** with preference persisted in `localStorage`.
- **Responsive Across Devices** — Fluid brutalist-editorial UI engineered for desktop, laptop, tablet, and mobile (`360px+`), with 3D perspective tilt hover cards, touch-friendly quick-add size bars, `Ctrl+K` Command Palette search, Light Studio / Dark Archive mode toggle, and slide-over bag drawer.
- **Email 2-Step Verification (2FA / OTP)** — Dedicated `/login` and `/signup` pages with hashed 6-digit email OTP verification, countdown timer, paste support, and per-account 2FA toggle inside `/account`. Powered by **Brevo HTTPS Email API** (port `443`, works seamlessly on Render Free) with Gmail/SMTP fallback.
- **Checkout & Payments** — Multi-method checkout with **Free Standard Delivery (3–5 days)** on every order, promo codes (`STRIDE10`, `DROP20`, `FIRST50`), **STRIDE Pay** modal (**UPI / QR**, **Card**, **Netbanking**), Cash on Delivery, and optional **Razorpay Standard Checkout** (`HMAC-SHA256` verified).
- **18-Table SQLite Database** — Auto-created and seeded on startup using Node's built-in `node:sqlite` (`DatabaseSync`) with zero native compilation.

---

## Pages Overview

| Category | Routes |
|---|---|
| **Discovery** | `/` (Home), `/shop`, `/product/:slug`, `/brands`, `/brands/:slug`, `/drops`, `/collections`, `/lookbook`, `/compare` |
| **Studio & Shopping** | `/3d-lab`, `/cart`, `/checkout`, `/orders`, `/wishlist` |
| **Account & Content** | `/login`, `/signup`, `/account`, `/journal`, `/about`, `/contact` |

---

## Run Locally

```bash
git clone https://github.com/drshnv/projects-ses.git
cd projects-ses
npm install
cp .env.example .env
npm start
```

Open **http://localhost:3000** in your browser.

To reset and re-seed the local SQLite database (`data/stride.db`):

```bash
npm run seed
```

---

## Environment Variables

Configure these in `.env` (locally) or in **Render → Dashboard → Environment**:

| Variable | Description |
|---|---|
| `PORT` | Server port (Render sets this automatically; local default `3000`) |
| `NODE_VERSION` | `24` (Node `22.5+` required for built-in `node:sqlite`) |
| `SESSION_SECRET` | Random secret string for session/OTP hashing |
| `BREVO_API_KEY` | Brevo HTTPS API key (`xkeysib-...`) for live emails on Render Free |
| `SMTP_FROM` | Verified sender identity (e.g. `STRIDE Culture <you@gmail.com>`) |
| `UPI_ID` | *(Optional)* Personal UPI ID for live scannable `upi://pay` QR codes |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | *(Optional)* Razorpay credentials for live gateway checkout |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | *(Optional)* Fallback SMTP relay for local/VPS hosts |

---

## Tech Stack

- **Runtime:** Node.js (`v22.5+` / `v24+`) with built-in `node:sqlite`
- **Backend:** Express 4, Nodemailer 6, `crypto.scryptSync` + HMAC-SHA256
- **3D Engine:** Three.js (served locally from `/vendor/three`)
- **Frontend:** Vanilla ES Modules, custom CSS design system (`Syne`, `Space Grotesk`, `JetBrains Mono`)
- **Hosting & Mail:** Render (`render.yaml`) + Brevo HTTPS API
