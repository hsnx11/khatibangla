# KhatiBangla — Phase 2 setup

Phase 2 is already inside this folder (it contains Phase 1 + Phase 2). Re-publish rules and push to GitHub as before.

## What's new
- **Homepage builder** (Admin → Homepage): add, remove, reorder and schedule sections: hero slider (separate desktop/mobile images), category icons, product rows (featured/new/best/sale/price/category), flash sale with live countdown + sold bar, banners, YouTube video, testimonials, newsletter signup.
- **Pages** (Admin → Pages): Terms, Privacy, Refund, Shipping… shown in the footer.
- **Settings**, now grouped: brand/theme/font/roundness, announcement bar, offer popup (timed + exit-intent), floating WhatsApp, cookie banner, maintenance mode, social links, GA4 + Meta Pixel (load only after cookie consent), delivery rules, first-order COD limit.
- **Payments**: COD, bKash, Nagad, Rocket, Upay (manual TrxID), bank transfer, and **SSLCommerz** online payment.
- **Cloud Functions** (`functions/`): server-side order totals, stock, COD rules, duplicate-order detection, SSLCommerz session + verified payment confirmation.

## Steps
1. **Rules:** publish the new `firestore.rules` (Firestore → Rules → Publish, or `firebase deploy --only firestore`).
2. **Homepage / Pages / Settings:** nothing to deploy. Open Admin and use them. Subscribers from the newsletter box are in Firestore → `subscribers`.
3. **Server-side orders (optional, Blaze plan):**
   1. Upgrade the Firebase project to **Blaze** (pay-as-you-go; small shops usually stay within the free quota).
   2. `cd functions && npm install && cd ..`
   3. Secrets (use any value if you don't use SSLCommerz yet; `SSL_LIVE` is `0` for sandbox, `1` for live):
      `firebase functions:secrets:set SSL_STORE_ID`, `SSL_STORE_PASS`, `SSL_LIVE`
   4. `firebase deploy --only functions,firestore`
   5. If you changed the region, set the same value in `config.js` (`functionsRegion`) and `functions/index.js` (`REGION`).
   6. Admin → Settings: set **Public site URL**, tick **Use server-side orders**. From now on the rules block browser-created orders, so prices and totals can only come from the function.
4. **SSLCommerz:** create a sandbox account, copy Store ID and password into the secrets, tick **SSLCommerz online payment** in Settings. In the SSLCommerz merchant panel set the IPN URL to `https://REGION-PROJECT_ID.cloudfunctions.net/sslIpn`. Test in sandbox, then set `SSL_LIVE` to `1` with live credentials and redeploy.

## Limits and honest notes
- Without Blaze, keep "server-side orders" OFF; Phase 1 browser checkout keeps working (with the Phase 1 limits). I have no free equivalent for server-side totals; Cloudflare Workers can't safely write to Firestore without a service-account setup, so I didn't ship one.
- SSLCommerz is the only online gateway included. Direct bKash/Nagad/aamarPay APIs are not built yet.
- An SSLCommerz order whose payment fails stays "pending / unpaid". Cancel it in Admin → Orders (stock is returned).
- GTM and TikTok Pixel are not included (GA4 + Meta Pixel only).
- Hero and banner images uploaded on the free plan are small data-URLs. For sharp banners paste an https image URL (or use Storage).
- Pages are plain text, not a rich-text editor.
- Not yet tested against a live Firebase project or the live SSLCommerz API; test in sandbox first.
