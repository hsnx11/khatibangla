# KhatiBangla — Phase 3 setup

This folder contains Phases 1–3. **Everything money-related in Phase 3 runs in Cloud Functions, so it needs the Blaze plan and "Use server-side orders" ON** (see PHASE2.md, step 3). Without that, the storefront still works as in Phase 1/2 and these features stay hidden.

## What's new
- **Coupons** (Admin → Coupons): percent, fixed or free-shipping; minimum order, max discount, expiry, total-use limit, one use per customer, first-order only, single category. Checked on the server.
- **Wallet**: balance, history, top-up requests (customer sends money + TrxID, you approve), admin adjustments, refund-to-wallet from any order, pay part of an order with the wallet.
- **Loyalty**: points earned when an order is *delivered*, redeemable at checkout (value and max % set by you); Silver / Gold / Platinum by lifetime spend with bonus-point percentages; daily check-in points.
- **Referral**: each customer gets a link (`yoursite.com/?ref=CODE`). Both sides get a wallet bonus after the new customer's first delivered order.
- **Multi-vendor** (Settings → enable): "Become a seller" page with private KYC upload → you approve → seller dashboard (own products, orders with their net after commission, earnings, payout requests, shop profile) and a public store page (`#/shop?seller=ID`). Seller products need your approval before going live. Commission = per seller → per category (`commission` field on a category document) → global default. Orders are split per seller automatically.
- **Notifications**: automatic order-status messages + broadcast messages (Admin → Notify), shown in Account. Newsletter subscribers CSV export.
- **Product feed** for Facebook/Google catalog: `https://REGION-PROJECT_ID.cloudfunctions.net/feed`.
- **Users**: block/unblock; wallet and points visible.

## Steps
1. `firebase deploy --only firestore,functions` (new rules, indexes, functions).
2. Admin → Settings → set **Multi-vendor**, **commission**, **loyalty/referral** values.
3. Create a coupon, then try an order: Checkout shows a coupon box, wallet and points once you have a balance.
4. Seller test: register a second account → `#/sell` → approve it under Admin → Sellers → log in as the seller → add a product → approve it under Admin → Products.

## Limits and honest notes
- Not tested against a live Firebase project; run a full test order (coupon + wallet + points, then mark Delivered, then Cancelled on another) before real money.
- Customers cannot cancel their own orders yet; you cancel in Admin → Orders (wallet/points are returned automatically, stock too).
- Seller payouts are **requests you pay manually** (bKash/bank) and mark as paid; the balance check is shown to you, not enforced by rules.
- Seller marking "packed/shipped" is informational; the customer-facing order status is still yours.
- Editing a product as a seller sends it back to review. Sellers can change only stock/price of a live product without review (via rules), but the form always re-submits for review.
- Not built yet: gift cards, buy-X-get-Y/bundles, spin-the-wheel, email/SMS campaigns, FCM push, abandoned-cart recovery, seller KYC beyond one image, per-seller shipping, a sitemap.xml generator.
- Catalog feed only lists products with an https image URL (not Firestore-stored images).
