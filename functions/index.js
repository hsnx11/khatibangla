// KhatiBangla Cloud Functions — Phase 1-3 (needs the Firebase Blaze plan).
// All money logic lives here: prices, shipping, coupons, wallet, points, commissions, referrals, refunds, payments.
const functions = require("firebase-functions/v1");
const admin = require("firebase-admin");
const crypto = require("crypto");
admin.initializeApp();
const db = admin.firestore(), FV = admin.firestore.FieldValue;
const REGION = "us-central1"; // keep identical to functionsRegion in config.js
const fn = functions.region(REGION);
const fb = fn.runWith({ secrets: ["SSL_STORE_ID", "SSL_STORE_PASS", "SSL_LIVE"] });
const E = (c, m) => new functions.https.HttpsError(c, m);
const str = (v, n) => String(v ?? "").trim().slice(0, n);
const r2 = n => Math.round(n * 100) / 100;
const gw = () => (process.env.SSL_LIVE === "1" ? "https://securepay.sslcommerz.com" : "https://sandbox.sslcommerz.com");
const FNB = () => `https://${REGION}-${process.env.GCLOUD_PROJECT}.cloudfunctions.net`;
const BD = /^01[3-9]\d{8}$/;
const settings = async () => (await db.doc("settings/site").get()).data() || {};
const staff = async ctx => { if (!ctx.auth) throw E("unauthenticated", "Sign in first."); const u = (await db.doc(`users/${ctx.auth.uid}`).get()).data(); if (!u || !["super_admin", "admin", "manager"].includes(u.role)) throw E("permission-denied", "Staff only."); return u; };
const real = ctx => !!ctx.auth && ctx.auth.token.firebase.sign_in_provider !== "anonymous";
const led = (w, uid, kind, amount, note) => w.set(db.collection("ledger").doc(), { uid, kind, amount, note, at: FV.serverTimestamp() });
const tierOf = (s, spent) => (spent >= (+s.tierPlat || 1e12) ? "platinum" : spent >= (+s.tierGold || 1e12) ? "gold" : "silver");
const bonus = (s, t) => (t === "platinum" ? +s.bonusPlat || 0 : t === "gold" ? +s.bonusGold || 0 : 0);
function checkItems(d) { if (!Array.isArray(d.items) || !d.items.length || d.items.length > 30 || new Set(d.items.map(i => i.id)).size !== d.items.length) throw E("invalid-argument", "Invalid cart."); }

// ONE pricing routine used by both quote (preview) and placeOrder (inside the transaction). `get` = reader (tx.get or plain get).
async function calc(get, d, s, uid, isReal) {
  const snaps = await Promise.all(d.items.map(i => get(db.doc(`products/${str(i.id, 60).replace(/\//g, "")}`))));
  let sub = 0;
  const items = snaps.map((sn, k) => {
    const q = Math.floor(+d.items[k].q);
    if (!(q >= 1 && q <= 20)) throw E("invalid-argument", "Invalid quantity.");
    if (!sn.exists || sn.data().status !== "published") throw E("failed-precondition", "A product is no longer available.");
    const p = sn.data(); if (p.stock < q) throw E("failed-precondition", `${p.title}: only ${p.stock} left.`);
    const price = p.salePrice > 0 && p.salePrice < p.price ? p.salePrice : p.price; sub += price * q;
    return { id: sn.id, title: p.title, titleBn: p.titleBn || "", price, qty: q, image: /^https:/.test(p.images?.[0] || "") ? p.images[0] : "", emoji: p.emoji || "", sellerId: p.sellerId || "", sellerName: p.sellerName || "", category: p.category || "" };
  });
  const fo = +s.freeOver || 0, dist = str((d.address || {}).district, 40);
  let shipping = fo && sub >= fo ? 0 : dist === "Dhaka" ? +s.shipInside || 0 : +s.shipOutside || 0, disc = 0, code = "";
  if (d.coupon) {
    code = str(d.coupon, 30).toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    const bad = m => E("failed-precondition", `Coupon: ${m}`), cs = await get(db.doc(`coupons/${code || "-"}`)), c = cs.data();
    if (!cs.exists || c.active === false) throw bad("invalid code");
    if (c.expires && Date.parse(c.expires) < Date.now()) throw bad("expired");
    if (+c.maxUses > 0 && (c.used || 0) >= +c.maxUses) throw bad("fully used");
    if (sub < (+c.min || 0)) throw bad(`minimum order ৳${c.min}`);
    if ((await get(db.doc(`coupons/${code}/uses/${uid}`))).exists) throw bad("you already used it");
    if (c.firstOrder && !(await get(db.collection("orders").where("uid", "==", uid).limit(1))).empty) throw bad("first order only");
    const base = c.cat ? items.filter(i => i.category === c.cat).reduce((x, i) => x + i.price * i.qty, 0) : sub;
    if (c.cat && !base) throw bad("not valid for these products");
    if (c.type === "shipping") shipping = 0; else disc = r2(Math.min(base, c.type === "percent" ? Math.min(base * c.value / 100, +c.maxDiscount || Infinity) : +c.value || 0));
  }
  const u = isReal ? ((await get(db.doc(`users/${uid}`))).data() || {}) : {};
  if (u.blocked) throw E("permission-denied", "This account is blocked.");
  const after = sub - disc + shipping, rv = +s.redeemValue || 0;
  let ptsUsed = 0, ptsValue = 0, walletUsed = 0;
  if (isReal && rv > 0 && +d.points > 0) { ptsUsed = Math.max(0, Math.min(Math.floor(+d.points), Math.floor(u.points || 0), Math.floor((sub - disc) * (+s.maxRedeemPct || 0) / 100 / rv))); ptsValue = r2(ptsUsed * rv); }
  if (isReal && d.useWallet) walletUsed = r2(Math.max(0, Math.min(u.wallet || 0, after - ptsValue)));
  // Multi-vendor: split by seller, commission = seller override → category override → global default.
  const sellers = {}, cats = {}, groups = {};
  await Promise.all([...new Set(items.map(i => i.sellerId).filter(Boolean))].map(async id => { sellers[id] = (await get(db.doc(`sellers/${id}`))).data() || {}; }));
  await Promise.all([...new Set(items.filter(i => i.sellerId).map(i => i.category))].map(async c => { cats[c] = (await get(db.doc(`categories/${c || "-"}`))).data() || {}; }));
  items.filter(i => i.sellerId).forEach(i => {
    const g = (groups[i.sellerId] ||= { sellerId: i.sellerId, shop: sellers[i.sellerId].shop || i.sellerName, items: [], subtotal: 0, commission: 0 });
    const pct = +(sellers[i.sellerId].commission ?? cats[i.category]?.commission ?? s.commissionPct ?? 0) || 0, line = i.price * i.qty;
    g.items.push({ id: i.id, title: i.title, qty: i.qty, price: i.price }); g.subtotal += line; g.commission = r2(g.commission + line * pct / 100);
  });
  return { snaps, items, groups, sub, shipping, disc, code, ptsUsed, ptsValue, walletUsed, total: r2(after - ptsValue - walletUsed) };
}

exports.quote = fb.https.onCall(async (d, ctx) => {
  d = d || {}; checkItems(d);
  const c = await calc(r => r.get(), d, await settings(), ctx.auth?.uid || "anon", real(ctx));
  return { sub: c.sub, shipping: c.shipping, disc: c.disc, ptsValue: c.ptsValue, walletUsed: c.walletUsed, total: c.total };
});

exports.placeOrder = fb.https.onCall(async (d, ctx) => {
  if (!ctx.auth) throw E("unauthenticated", "Please try again.");
  d = d || {}; const uid = ctx.auth.uid, isReal = real(ctx), a = d.address || {}, pay = d.pay || {}, method = str(pay.method, 10), name = str(d.name, 80), phone = str(d.phone, 11);
  if (!name || !BD.test(phone)) throw E("invalid-argument", "Invalid name or phone number.");
  checkItems(d);
  const s = await settings(), allowed = { cod: s.cod !== false, bkash: s.bkashOn, nagad: s.nagadOn, rocket: s.rocketOn, upay: s.upayOn, bank: s.bankOn, sslcz: s.sslczOn };
  if (!allowed[method]) throw E("failed-precondition", "This payment method is not available.");
  if (!["cod", "sslcz"].includes(method) && !str(pay.trx, 30)) throw E("invalid-argument", "Transaction ID required.");
  if (["bkash", "nagad", "rocket", "upay"].includes(method) && !BD.test(str(pay.sender, 11))) throw E("invalid-argument", "Sender number required.");
  const sig = d.items.map(i => `${i.id}:${i.q}`).sort().join(",");
  const recent = await db.collection("orders").where("uid", "==", uid).where("createdAt", ">", new Date(Date.now() - 5 * 60e3)).orderBy("createdAt", "desc").get();
  if (recent.docs.some(o => o.data().sig === sig)) throw E("already-exists", "This order was already placed a moment ago.");
  const no = "KB" + [...crypto.randomBytes(9)].map(b => (b % 36).toString(36)).join("").toUpperCase();
  const order = await db.runTransaction(async tx => {
    const c = await calc(r => tx.get(r), d, s, uid, isReal), prev = await tx.get(db.collection("orders").where("uid", "==", uid).limit(1));
    if (method === "cod" && +s.codMax > 0 && c.total > +s.codMax) throw E("failed-precondition", "Cash on delivery is not available for this amount.");
    if (method === "cod" && +s.codNewMax > 0 && c.total > +s.codNewMax && prev.empty) throw E("failed-precondition", "For your first order, please pay online or by bKash/Nagad for this amount.");
    const address = { division: str(a.division, 30), district: str(a.district, 40), area: str(a.area, 80), line: str(a.line, 250) }, ts = [{ s: "pending", at: Date.now() }];
    const o = { no, uid, sig, name, phone, address, items: c.items.map(({ category, sellerName, ...i }) => i), subtotal: c.sub, shipping: c.shipping, discount: c.disc, coupon: c.code, walletUsed: c.walletUsed, pointsUsed: c.ptsUsed, pointsValue: c.ptsValue, total: c.total, pay: { method, trx: str(pay.trx, 30), sender: str(pay.sender, 11), verified: c.total === 0 }, note: str(d.note, 200), status: "pending", courier: "", consignment: "", timeline: ts, createdAt: FV.serverTimestamp() };
    c.snaps.forEach((sn, k) => tx.update(sn.ref, { stock: FV.increment(-c.items[k].qty), sold: FV.increment(c.items[k].qty) }));
    if (isReal && (c.walletUsed || c.ptsUsed)) { tx.set(db.doc(`users/${uid}`), { wallet: FV.increment(-c.walletUsed), points: FV.increment(-c.ptsUsed) }, { merge: true }); if (c.walletUsed) led(tx, uid, "wallet", -c.walletUsed, `Order ${no}`); if (c.ptsUsed) led(tx, uid, "points", -c.ptsUsed, `Order ${no}`); }
    if (c.code) { tx.update(db.doc(`coupons/${c.code}`), { used: FV.increment(1) }); tx.set(db.doc(`coupons/${c.code}/uses/${uid}`), { no, at: FV.serverTimestamp() }); }
    Object.values(c.groups).forEach(g => tx.set(db.doc(`sellerOrders/${no}_${g.sellerId}`), { no, sellerId: g.sellerId, shop: g.shop, items: g.items, subtotal: g.subtotal, commission: g.commission, net: r2(g.subtotal - g.commission), status: "pending", sstatus: "pending", consignment: "", customer: { name, phone, address: `${address.line}, ${address.area}, ${address.district}` }, createdAt: FV.serverTimestamp() }));
    tx.set(db.doc(`orders/${no}`), o);
    tx.set(db.doc(`tracks/${no}`), { ph: crypto.createHash("sha256").update(phone).digest("hex"), status: "pending", timeline: ts, courier: "", consignment: "" });
    return o;
  });
  if (method !== "sslcz" || !order.total) return { no };
  if (!s.siteUrl) throw E("failed-precondition", "Site URL is not set in Settings.");
  const r = await fetch(`${gw()}/gwprocess/v4/api.php`, { method: "POST", body: new URLSearchParams({ store_id: process.env.SSL_STORE_ID, store_passwd: process.env.SSL_STORE_PASS, total_amount: String(order.total), currency: "BDT", tran_id: no, success_url: `${FNB()}/sslResult?r=ok`, fail_url: `${FNB()}/sslResult?r=fail`, cancel_url: `${FNB()}/sslResult?r=fail`, ipn_url: `${FNB()}/sslIpn`, cus_name: name, cus_email: "customer@example.com", cus_add1: order.address.line || "N/A", cus_city: order.address.district || "Dhaka", cus_country: "Bangladesh", cus_phone: phone, shipping_method: "Courier", num_of_item: String(order.items.length), product_name: `Order ${no}`, product_category: "General", product_profile: "general", ship_name: name, ship_add1: order.address.line || "N/A", ship_city: order.address.district || "Dhaka", ship_postcode: "1000", ship_country: "Bangladesh" }) });
  const j = await r.json().catch(() => ({}));
  if (!j.GatewayPageURL) throw E("internal", "Payment gateway is unavailable. Your order is saved; please contact us.");
  return { no, gateway: j.GatewayPageURL };
});

// Never trust the browser redirect: ask SSLCommerz whether the payment is real and matches the order.
async function settle(valId, no) {
  const q = new URLSearchParams({ val_id: valId, store_id: process.env.SSL_STORE_ID, store_passwd: process.env.SSL_STORE_PASS, format: "json" });
  const v = await (await fetch(`${gw()}/validator/api/validationserverAPI.php?${q}`)).json();
  if (!["VALID", "VALIDATED"].includes(v.status)) return false;
  const ref = db.doc(`orders/${no}`), sn = await ref.get(); if (!sn.exists) return false;
  const o = sn.data();
  if (v.tran_id !== no || ![+v.amount, +v.currency_amount].some(x => Math.abs(x - o.total) < 0.01)) return false;
  if (o.pay.verified) return true;
  const ev = { s: "confirmed", at: Date.now() }, b = db.batch();
  b.update(ref, { "pay.verified": true, "pay.trx": str(v.bank_tran_id, 40), status: "confirmed", timeline: FV.arrayUnion(ev) });
  b.update(db.doc(`tracks/${no}`), { status: "confirmed", timeline: FV.arrayUnion(ev) });
  await b.commit(); return true;
}
exports.sslResult = fb.https.onRequest(async (req, res) => {
  const s = await settings(), site = String(s.siteUrl || "").replace(/\/$/, ""), b = req.body || {};
  const ok = req.query.r === "ok" && b.val_id && b.tran_id && (await settle(String(b.val_id), String(b.tran_id)).catch(() => false));
  res.redirect(303, ok ? `${site}/#/done/${encodeURIComponent(b.tran_id)}` : `${site}/#/cart`);
});
exports.sslIpn = fb.https.onRequest(async (req, res) => { const b = req.body || {}; if (b.val_id && b.tran_id) await settle(String(b.val_id), String(b.tran_id)).catch(() => {}); res.status(200).send("OK"); });

// Order status changes → notify customer, mirror status to seller parts, award points/referral on delivery, unwind on cancel/return.
exports.onOrder = fn.firestore.document("orders/{no}").onUpdate(async (ch, ctx) => {
  const b = ch.before.data(), o = ch.after.data(), no = ctx.params.no, ref = ch.after.ref;
  if (b.status === o.status) return;
  const s = await settings();
  await db.collection("notifications").add({ uid: o.uid, title: `Order ${no}`, body: `Status: ${o.status}`, at: FV.serverTimestamp() });
  const sos = await db.collection("sellerOrders").where("no", "==", no).get();
  if (!sos.empty) { const bt = db.batch(); sos.forEach(x => bt.update(x.ref, { status: o.status })); await bt.commit(); }
  if (o.status === "delivered") await db.runTransaction(async tx => {
    const x = (await tx.get(ref)).data(); if (x.awarded) return;
    const uref = db.doc(`users/${o.uid}`), us = await tx.get(uref);
    if (!us.exists) return tx.update(ref, { awarded: true, earned: 0 });
    const u = us.data(), rs = u.referredBy && !u.refRewarded ? await tx.get(db.doc(`users/${u.referredBy}`)) : null;
    const val = r2(o.total + (o.walletUsed || 0) + (o.pointsValue || 0)), spent = (u.spent || 0) + val;
    const earn = Math.floor((o.subtotal - (o.discount || 0)) / 100 * (+s.earnPer100 || 0) * (1 + bonus(s, u.tier || "silver") / 100)), up = { spent: FV.increment(val), tier: tierOf(s, spent) };
    if (earn) { up.points = FV.increment(earn); led(tx, o.uid, "points", earn, `Order ${no}`); }
    if (rs?.exists) {
      up.refRewarded = true;
      if (+s.refBonusNew) { up.wallet = FV.increment(+s.refBonusNew); led(tx, o.uid, "wallet", +s.refBonusNew, "Referral welcome bonus"); }
      if (+s.refBonusRef) { tx.set(rs.ref, { wallet: FV.increment(+s.refBonusRef) }, { merge: true }); led(tx, rs.id, "wallet", +s.refBonusRef, "Referral reward"); }
    }
    tx.set(uref, up, { merge: true }); tx.update(ref, { awarded: true, earned: earn });
  });
  if (["cancelled", "returned", "refunded"].includes(o.status)) await db.runTransaction(async tx => {
    const x = (await tx.get(ref)).data(); if (x.unwound) return;
    const us = await tx.get(db.doc(`users/${o.uid}`)); tx.update(ref, { unwound: true });
    if (!us.exists) return;
    const up = {};
    if (!x.awarded) { if (o.walletUsed) { up.wallet = FV.increment(o.walletUsed); led(tx, o.uid, "wallet", o.walletUsed, `Refund ${no}`); } if (o.pointsUsed) { up.points = FV.increment(o.pointsUsed); led(tx, o.uid, "points", o.pointsUsed, `Refund ${no}`); } }
    else if (x.earned) { up.points = FV.increment(-x.earned); led(tx, o.uid, "points", -x.earned, `Reversed ${no}`); }
    if (Object.keys(up).length) tx.set(us.ref, up, { merge: true });
  });
});

exports.adjustWallet = fn.https.onCall(async (d, ctx) => {
  await staff(ctx); const uid = str(d?.uid, 60), kind = d.kind === "points" ? "points" : "wallet", amount = r2(+d.amount);
  if (!uid || !amount || Math.abs(amount) > 100000) throw E("invalid-argument", "Bad amount.");
  const ref = db.doc(`users/${uid}`); if (!(await ref.get()).exists) throw E("not-found", "No such user.");
  const b = db.batch(); b.set(ref, { [kind]: FV.increment(amount) }, { merge: true }); led(b, uid, kind, amount, str(d.note, 100) || "Admin adjustment"); await b.commit(); return { ok: true };
});
exports.refundToWallet = fn.https.onCall(async (d, ctx) => {
  await staff(ctx); const no = str(d?.no, 20), amount = r2(+d.amount);
  await db.runTransaction(async tx => {
    const os = await tx.get(db.doc(`orders/${no}`)); if (!os.exists) throw E("not-found", "No such order.");
    const o = os.data(), us = await tx.get(db.doc(`users/${o.uid}`));
    if (!us.exists) throw E("failed-precondition", "Guest orders can't be refunded to a wallet.");
    if (!(amount > 0) || (o.refundedToWallet || 0) + amount > o.total) throw E("invalid-argument", "Amount exceeds what the customer paid.");
    tx.update(os.ref, { refundedToWallet: FV.increment(amount) }); tx.set(us.ref, { wallet: FV.increment(amount) }, { merge: true }); led(tx, o.uid, "wallet", amount, `Refund ${no}`);
  });
  return { ok: true };
});
exports.approveTopup = fn.https.onCall(async (d, ctx) => {
  await staff(ctx);
  await db.runTransaction(async tx => {
    const ts = await tx.get(db.doc(`topups/${str(d?.id, 40)}`)); if (!ts.exists || ts.data().status !== "pending") throw E("failed-precondition", "Not pending.");
    const t = ts.data(); tx.update(ts.ref, { status: d.approve ? "approved" : "rejected" });
    if (d.approve) { tx.set(db.doc(`users/${t.uid}`), { wallet: FV.increment(t.amount) }, { merge: true }); led(tx, t.uid, "wallet", t.amount, `Top-up ${t.method}`); }
  });
  return { ok: true };
});

// Referral: every user gets a code; a new customer (no orders yet) claims a friend's code once.
exports.getRefCode = fn.https.onCall(async (d, ctx) => {
  if (!real(ctx)) throw E("unauthenticated", "Please log in.");
  const ref = db.doc(`users/${ctx.auth.uid}`), u = (await ref.get()).data() || {}; if (u.refCode) return { code: u.refCode };
  for (let i = 0; i < 5; i++) {
    const code = [...crypto.randomBytes(6)].map(b => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[b % 31]).join("");
    if (!(await db.doc(`refs/${code}`).get()).exists) { await db.doc(`refs/${code}`).set({ uid: ctx.auth.uid }); await ref.set({ refCode: code }, { merge: true }); return { code }; }
  }
  throw E("internal", "Try again.");
});
exports.claimReferral = fn.https.onCall(async (d, ctx) => {
  if (!real(ctx)) throw E("unauthenticated", "Please log in.");
  const code = str(d?.code, 10).toUpperCase(), ref = db.doc(`users/${ctx.auth.uid}`), u = (await ref.get()).data();
  if (!u || u.referredBy) return { ok: false };
  const rs = await db.doc(`refs/${code}`).get(); if (!rs.exists || rs.data().uid === ctx.auth.uid) return { ok: false };
  if (!(await db.collection("orders").where("uid", "==", ctx.auth.uid).limit(1).get()).empty) return { ok: false };
  await ref.set({ referredBy: rs.data().uid }, { merge: true }); return { ok: true };
});
exports.checkin = fn.https.onCall(async (d, ctx) => {
  if (!real(ctx)) throw E("unauthenticated", "Please log in.");
  const s = await settings(), pts = Math.floor(+s.checkinPoints || 0); if (pts <= 0) throw E("failed-precondition", "Daily check-in is off.");
  const today = new Date(Date.now() + 6 * 36e5).toISOString().slice(0, 10), ref = db.doc(`users/${ctx.auth.uid}`);
  await db.runTransaction(async tx => { const u = (await tx.get(ref)).data() || {}; if (u.lastCheckin === today) throw E("already-exists", "Already checked in today."); tx.set(ref, { points: FV.increment(pts), lastCheckin: today }, { merge: true }); led(tx, ctx.auth.uid, "points", pts, "Daily check-in"); });
  return { points: pts };
});

// Facebook / Google Merchant catalog feed: https://REGION-PROJECT.cloudfunctions.net/feed
exports.feed = fn.https.onRequest(async (req, res) => {
  const s = await settings(), site = String(s.siteUrl || "").replace(/\/$/, ""), x = v => String(v ?? "").replace(/[<>&'"]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" }[c]));
  const q = await db.collection("products").where("status", "==", "published").limit(1000).get();
  const it = q.docs.filter(d => /^https:/.test(d.data().images?.[0] || "")).map(d => { const p = d.data(), price = p.salePrice > 0 && p.salePrice < p.price ? p.salePrice : p.price; return `<item><g:id>${x(d.id)}</g:id><title>${x(p.title)}</title><description>${x((p.desc || p.title).slice(0, 500))}</description><link>${x(`${site}/#/p/${d.id}`)}</link><g:image_link>${x(p.images[0])}</g:image_link><g:price>${price.toFixed(2)} BDT</g:price><g:availability>${p.stock > 0 ? "in stock" : "out of stock"}</g:availability><g:condition>new</g:condition><g:brand>${x(s.name || "KhatiBangla")}</g:brand></item>`; });
  res.set("Content-Type", "application/xml").set("Cache-Control", "public, max-age=3600").send(`<?xml version="1.0"?><rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>${x(s.name)}</title><link>${x(site)}</link><description>${x(s.tagline)}</description>${it.join("")}</channel></rss>`);
});
