# KhatiBangla — Phase 4 setup (KhatiBot, support, reviews, reports)

This folder contains Phases 1–4. The AI key is never in the website code: the browser talks to a small proxy that you deploy once.

## 1. Deploy the AI proxy (Cloudflare Workers — free tier, works on the Firebase Spark plan)
1. Get a Gemini API key (free tier) at https://aistudio.google.com/apikey.
2. Install Node.js, then: `cd workers/ai-proxy && npx wrangler login`.
3. Edit `wrangler.toml`: set `ALLOWED_ORIGIN` to your site(s), comma separated, e.g. `https://khatibangla.com,https://YOURNAME.github.io`. Only these origins can call the proxy.
4. `npx wrangler secret put GEMINI_API_KEY` (paste the key), then `npx wrangler deploy`.
5. Copy the printed `https://khatibangla-ai.YOURNAME.workers.dev` URL into `config.js` → `aiProxyUrl`.
6. Admin → Settings → **KhatiBot** → tick "Show the chat widget". Optional: name, avatar, color, welcome text, quick replies, agent hours (Dhaka time).
7. Model: default `gemini-2.0-flash`. If Google retires it, add `MODEL = "…"` under `[vars]` in `wrangler.toml` and redeploy.
8. Optional durable rate limit: create a KV namespace, bind it as `RL` in `wrangler.toml`. (A per-minute in-memory limit is always on.)
*Using Firebase Cloud Functions instead?* The proxy is ~60 lines; port `workers/ai-proxy/index.js` to an `onRequest` function and keep the key in a Functions secret. Not shipped (the Worker needs no paid plan).

## 2. Publish rules, indexes
`firebase deploy --only firestore` (or paste `firestore.rules` in the console). New indexes: tickets, and earlier ones.

## 3. Teach the bot
Admin → KhatiBot: add FAQs, policies (returns, delivery areas, warranty) and one "tone" entry (e.g. "Friendly, short, use ভাই/আপু"). The bot answers only from this + your live catalog + delivery/payment settings. Check **Unanswered questions** weekly; click **Answer** to turn them into entries.

## What KhatiBot does
- Replies in Bangla, English and Banglish, 24/7.
- Shows real product cards (image, price, add-to-cart); recommends by budget/need; compares; checks stock and price. For catalogs over 150 products it sends only the ~40 best keyword matches.
- Order status: for logged-in customers' own orders, or order number + phone number typed in the chat (phone is verified by hash).
- Unsure → saves the question to "Unanswered", offers *Talk to a human*, *Leave my number* (lead), or *Open a ticket*.
- Human takeover: Admin → Chats shows 🔔 chats; reply live (canned replies supported); "Return to bot" when done. Outside the hours you set, the bot collects a phone number instead.
- Saves chat history, 👍/👎 feedback, typing indicator.
- Safety: the system prompt lives only in the proxy and refuses to reveal itself, other customers' data, admin info or keys; input length and history are capped; CORS is locked to your origins; model output tokens are validated against the real catalog.

## Also in Phase 4
- **Support tickets**: customers (`#/support`) open and reply; staff answer under Admin → Support. The `support` role sees only Chats, Support and Reviews.
- **Reviews & Q&A**: customers submit on the product page; they appear only after you approve (Admin → Reviews & Q&A). Answer questions there.
- **Reports**: 30-day revenue, orders by status, top products/categories/customers, orders CSV.

## Limits
- Image upload / "find similar product from a photo" is not built.
- The bot cannot start a return itself; it hands off to a ticket (there is no returns module yet).
- Reviews are not tied to purchases (no "verified buyer" badge). Chat transcripts include whatever customers type; mention this in your privacy page.
- Reports use your latest 500 orders; profit needs cost prices (not stored). Traffic sources, live visitors and conversion rate come from Google Analytics.
- Not tested against live Firebase/Gemini; test the bot with real questions before launch.
