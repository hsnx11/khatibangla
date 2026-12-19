# KhatiBangla (খাঁটি বাংলা) — Phase 1

Static storefront + admin panel for GitHub Pages, powered by Firebase. No build step, no Node server.
Phase 1 works on the **free Firebase Spark plan**.

## What Phase 1 includes
Storefront (Bangla/English, dark mode, PWA), search + filters + sort, product pages with JSON-LD, cart (saved in the browser), guest or logged-in checkout with Cash on Delivery and manual bKash/Nagad (customer enters TrxID), 8 divisions / 64 districts, public order tracking, order history, email + Google login, roles, and an admin panel: dashboard, products (image compression, copy, delete), categories, orders (status timeline, payment verification, courier + consignment ID, printable invoice), users/roles, settings (logo, colors, shipping, payments, translations), activity log, demo data, JSON backup.

## Setup (about 20 minutes)

### 1. Create the Firebase project
1. Go to https://console.firebase.google.com → **Add project**.
2. **Build → Authentication → Get started.** Enable **Email/Password**, **Google** and **Anonymous** (Anonymous is used for guest checkout).
3. **Build → Firestore Database → Create database** (production mode, a region near you such as `asia-south1`).
4. Storage is optional. New projects need the Blaze plan for it, so leave `useStorage: false` for now.
5. **Project settings (gear) → Your apps → Web (`</>`)** → register an app → copy the `firebaseConfig`.

✅ Checkpoint: you have 6 values (apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId).

### 2. Fill in `config.js`
Paste the six values. This is the only file you ever edit.

### 3. Publish the security rules and indexes
Easiest: Firestore → **Rules** tab → paste all of `firestore.rules` → **Publish**.
Or with the CLI: `npm i -g firebase-tools`, `firebase login`, `firebase use --add`, `firebase deploy --only firestore`.
Indexes (`firestore.indexes.json`) deploy with the CLI command above. Without the CLI, the first time a page needs one, the browser console shows a link that creates it in one click.

### 4. Authorize your domain
Authentication → Settings → **Authorized domains** → add `YOURNAME.github.io` (and `khatibangla.com` later).

### 5. Deploy on GitHub Pages
1. Create a GitHub repo and push this folder to the `main` branch.
2. Repo → **Settings → Pages → Source: GitHub Actions**.
3. The workflow in `.github/workflows/deploy.yml` publishes the site. Your URL appears in the Actions run.

### 6. Become super admin — do this immediately
Open your site → 👤 → **Create account** with your email. **The first real account becomes `super_admin`.** A ⚙️ icon appears in the header. Do this before sharing the link.

### 7. Add content
⚙️ → **Settings** → **Load demo data** (64 products, 8 categories). Then set your name, logo, colors, shipping, bKash/Nagad numbers. Add your first real product under Products → + Add.

### 8. Custom domain (e.g. khatibangla.com)
Repo → Settings → Pages → **Custom domain** → enter it → tick **Enforce HTTPS**. At your registrar add four `A` records for `@`: 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153, and a `CNAME` for `www` → `YOURNAME.github.io`. HTTPS takes up to an hour to appear.

### 9. Backup and update
Settings → **Download backup (JSON)**. To update the site, replace files and push to `main`.

## Troubleshooting
| Problem | Fix |
|---|---|
| "Setup needed" screen | `config.js` is empty or has a typo. |
| Blank page / console says `permission-denied` | Rules not published (step 3). |
| Google login popup fails | Domain missing in Authorized domains (step 4). |
| `auth/operation-not-allowed` | Enable that provider in Authentication → Sign-in method (Anonymous too). |
| Console: "The query requires an index" | Click the link in the message and wait ~2 minutes. |
| Checkout fails right away | Anonymous sign-in is not enabled, or rules not published. |
| I registered but have no ⚙️ | Someone registered before you. In Firestore → `users/<your uid>` set `role` to `super_admin`. |
| Old version shows after an update | Hard refresh; the service worker is network-first so it updates on next load. |
| Product save fails with "too large" | Too many images stored in Firestore. Keep ≤3 images/product or use image URLs. |
| 404 on refresh | The site uses `#/` URLs on purpose, so GitHub Pages never returns 404. |

## Known Phase 1 limits (read this)
- **Prices are re-read from Firestore inside the checkout transaction, but the order total is computed in the browser.** True server-side recalculation needs Cloud Functions (Blaze plan). Admins see each total and delivery fee; verify unusual orders. Planned for Phase 2.
- **Stock rules** let a signed-in user only lower stock by ≤20 per write. A malicious user could still drain stock on purpose; Cloud Functions close this fully.
- **Free-plan images** are stored inside Firestore (≈30–40 KB each). Fine for a start; move to Storage or an image host as the catalog grows.
- Customer upazilas are typed, not picked from a list. Admin screens are English-only.
- Content Security Policy: add one at your domain/CDN level once you have one; a wrong meta CSP breaks Firebase login, so it is not shipped untested.

## More troubleshooting (Phases 2–4)
| Problem | Fix |
|---|---|
| `functions/not-found` or CORS error at checkout | Functions not deployed, or `functionsRegion` in `config.js` differs from `REGION` in `functions/index.js`. Or turn "server-side orders" off. |
| `permission-denied` on checkout after enabling server orders | Expected for old cached pages: hard refresh. Rules now block browser-created orders. |
| SSLCommerz page opens but order stays pending | IPN/URL: set "Public site URL" in Settings and check `SSL_LIVE`/store credentials; see Functions logs. |
| Coupon/wallet/points boxes missing | They only show when "Use server-side orders" is ticked. |
| Chat widget does not appear | "Show the chat widget" is off in Settings, or `config.js` was not redeployed. |
| Bot says "can't answer right now" | `aiProxyUrl` empty/wrong, origin not in `ALLOWED_ORIGIN`, or Gemini key/model invalid (check `npx wrangler tail`). |
| Seller cannot add products | Seller not approved (Admin → Sellers), or rules not republished. |
| "The query requires an index" | Run `firebase deploy --only firestore:indexes` or click the console link. |
Docs per phase: `PHASE2.md`, `PHASE3.md`, `PHASE4.md`; feature status: `FEATURES.md`.
