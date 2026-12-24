# STRIDE // Multi-Brand Footwear Archive & 3D Drop Lab

A local full-stack Gen-Z sneaker & footwear commercial storefront covering **14 global brands**, **19 routed pages**, an interactive **Three.js 3D Sneaker Lab**, a normalized **SQLite database (18 tables)**, and **SMTP / MailBuster mailing** with a built-in live Outbox HTML Inspector.

## Quick Start

```bash
npm install
npm start
```

Open **http://localhost:3000** in your browser.

To reset and re-seed the SQLite database (`data/stride.db`):

```bash
npm run seed
```

## Demo Accounts

- **Admin Console & MailBuster Inspector (`/admin`)**: `admin@stride.local` / `admin123`
- **Customer Account (`/account`)**: `zoe@stride.local` / `stride123`
- **Sample Order Lookup (`/orders`)**: `STR-2026-8410` + `zoe@stride.local`

## Promo Codes

- `STRIDE10` — 10% off your entire order
- `DROP20` — 20% off orders $200+
- `FIRST50` — $50 off orders $250+

## All 19 Pages

1. `/` — Home (live 3D hero shoe, colorway swapper, explode toggle, trending tilt cards, countdown banner, brand bento, editorial lookbook)
2. `/shop` — All Shoes Catalog (SQLite filtering by brand, category, size, price, sale, drop, sort, grid/list)
3. `/product/:slug` — Product Detail (Studio Photo ↔ Live 3D Spin toggle, US/UK/EU matrix, size guide, verified reviews)
4. `/brands` — All 14 Brands Directory (Nike, Jordan, Adidas, New Balance, ASICS, Salomon, Puma, On Running, Hoka, Vans, Converse, Reebok, Timberland, Dr. Martens)
5. `/brands/:slug` — Dynamic Brand Flagship Page
6. `/drops` — Drops Calendar (live countdown timers + SMTP Drop Alert signup)
7. `/3d-lab` — Interactive Three.js 3D Sneaker Lab (5 silhouettes, 5 color zones, materials, finishes, exploded view, lighting rigs, save to DB, email spec sheet)
8. `/collections` — 6 Curated Style Edits (Y2K Chrome, Gorpcore & Trail, Terrace Classics, Basketball Heritage, Minimalist Cream, Triple Black Lab)
9. `/lookbook` — Editorial AW26 Street Lookbook with shop-the-fit links
10. `/compare` — Side-by-side Spec Comparison Matrix (up to 4 pairs)
11. `/cart` — Shopping Bag with live promo code validation & free shipping progress
12. `/checkout` — Checkout (creates SQLite order, decrements variant stock, sends HTML confirmation email)
13. `/orders` — Order Tracking & History with 5-step progress stepper
14. `/wishlist` — Saved Grail Vault persisted in DB
15. `/account` — Real Auth (scrypt hashed passwords + HTTP-only session cookies), profile editor, saved 3D builds
16. `/journal` — Culture & Buying Guides loaded from SQLite with full reader modal
17. `/about` — Archive Manifesto & 5-Point Legit Check
18. `/contact` — FAQ + Contact form persisted in DB with SMTP ack email
19. `/admin` — Command Center (KPIs, Order Status Manager, Catalog CRUD, Promo Codes, Contact Inbox, **SMTP / MailBuster Config + Test Ping + Live Email Previewer**)

## SMTP / MailBuster Setup

Configure either in `.env` (see `.env.example`) **or live inside `/admin` → SMTP / MailBuster tab**:

- **MailBuster SMTP**: Set `SMTP_HOST=smtp.mailbuster.com`, `SMTP_PORT=587`, `SMTP_SECURE=false`, plus your `SMTP_USER` and `SMTP_PASS`.
- **Local SMTP Catcher (Mailpit / MailHog)**: Set `SMTP_HOST=127.0.0.1`, `SMTP_PORT=1025`, leave user/pass blank.
- **Zero-Config Preview Mode**: Leave `SMTP_HOST` blank — every transactional email (orders, drop alerts, welcome, newsletter, 3D spec sheets, contact acks, status updates) is rendered and logged in the SQLite `email_logs` table so you can preview the exact HTML inside `/admin`.

## Tech Stack

- **Runtime**: Node.js (`v25+`) with built-in `node:sqlite` (`DatabaseSync`)
- **Backend**: Express 4 + Nodemailer 6 + `crypto.scryptSync` auth
- **3D Engine**: Three.js (served locally from `/vendor/three` — works 100% offline!)
- **Frontend**: Vanilla ES Modules, brutalist editorial CSS design system, Light/Dark mode, 3D perspective tilt hover cards, Command Palette (`Ctrl+K`)
