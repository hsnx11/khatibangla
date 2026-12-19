# KhatiBangla — final feature checklist

## ✅ Implemented
**Storefront:** Bangla/English (admin-editable text), dark mode, PWA, mobile-first, homepage builder (hero slider desktop/mobile, categories, product rows, flash sale + countdown, banners, video, testimonials, newsletter, scheduling), announcement bar, offer popup (timed + exit intent), cookie banner, floating WhatsApp, maintenance mode, search/filters/sort, product pages (gallery, stock warning, seller, reviews, Q&A, share, WhatsApp order, JSON-LD), cart (free-shipping bar), guest checkout, BD divisions/districts, order tracking by ID+phone, status timeline, courier + consignment ID, invoice print, editable pages (Terms/Privacy/…).
**Accounts:** email + Google login, email verification, reset password, roles enforced by rules, first user = super admin, block/unblock, wallet, loyalty points, tiers, referral, daily check-in, notifications.
**Payments:** COD, bKash/Nagad/Rocket/Upay (manual TrxID), bank transfer, SSLCommerz, COD limits, duplicate-order detection.
**Marketing:** coupons, flash sale, newsletter + CSV, broadcast notifications, Facebook/Google feed, GA4 + Meta Pixel (after consent).
**Multi-vendor:** seller registration + private KYC, approval, product approval queue, commission rules, split orders, seller dashboard, earnings, payout requests, public store page.
**Admin:** dashboard, products (compression, copy), categories, orders (verify payment, courier, refund to wallet), users/roles, settings (brand, theme, font, shipping, payments, loyalty, bot), activity log, demo data, backup, reports + CSV, chat inbox, tickets, canned replies, KB manager, moderation.
**AI:** KhatiBot with secure proxy, product cards, order status, lead capture, human takeover, hours logic, unanswered-questions report.
**Security:** role-based Firestore + Storage rules, server-side pricing (Cloud Functions), atomic stock, output escaping, no secrets in the browser, CORS-locked proxy.

## 💳 Needs an extra paid service or key
Firebase **Blaze** plan (Cloud Functions: server-side orders, coupons, wallet, loyalty, multi-vendor, SSLCommerz, feed) · SSLCommerz merchant account · Gemini API key (free tier available) · custom domain · (later) SMS/email providers.

## 🧱 Limited by GitHub Pages (workarounds used)
No server rewrites → `#/` URLs (no 404 on refresh). No server-rendered meta/OG tags → client-side meta + JSON-LD; social previews for product links are generic. No dynamic sitemap.xml → not generated (submit the catalog feed to Google/Facebook). Secrets cannot live in the site → Worker/Functions.

## ❌ Not built
Product variants (size/color), compare, wishlist, back-in-stock/price alerts, Banglish/typo-tolerant site search, voice search, bulk pricing, EMI display, gift cards, bundles/BXGY, spin-the-wheel, VIP perks beyond bonus points, email/SMS campaigns, FCM push, abandoned-cart recovery, phone OTP and Facebook login, admin 2FA, session "logout everywhere", reCAPTCHA/Turnstile, store locator, blog, returns/exchange module, purchase orders/warehouses/barcodes, bulk CSV import, WYSIWYG editor, direct bKash/Nagad/aamarPay APIs, courier APIs, image/vision chat, data export/delete self-service, per-seller shipping, profit report.
