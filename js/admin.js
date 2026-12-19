// KhatiBangla Control Center (Phase 1: dashboard, products, categories, orders, users, settings, activity).
import { db, F } from "./firebase.js";
import { state, $, esc, url, num, tk, acts, forms, chg, toast, view, upload, resetCatalog, log, call } from "./util.js";
import { STAFF, theme, shell } from "./app.js";
import { DEFHOME } from "./pages.js";

const STATUS = ["pending", "confirmed", "packed", "handed", "shipped", "out", "delivered", "cancelled", "returned", "refunded"];
const SLABEL = { pending: "Pending", confirmed: "Confirmed", packed: "Packed", handed: "Handed to courier", shipped: "Shipped", out: "Out for delivery", delivered: "Delivered", cancelled: "Cancelled", returned: "Returned", refunded: "Refunded" };
const COURIERS = ["Pathao", "Steadfast", "RedX", "eCourier", "Paperfly"];
const ROLES = ["customer", "seller", "support", "content_editor", "manager", "admin", "super_admin"];
const col = n => F.collection(db, n);
const rows = s => s.docs.map(d => ({ id: d.id, ...d.data() }));

export async function admin(seg) {
  UNSUB?.(); UNSUB = null;
  const R = state.me?.role;
  if (!STAFF.includes(R) && !["seller", "support"].includes(R)) return view(`<div class=empty><h2>Admin access only</h2><a class=btn href="#/login?next=/admin">Login</a></div>`);
  const adm = ["super_admin", "admin"].includes(R), tab = seg[1] || (R === "seller" ? "products" : R === "support" ? "inbox" : "dash");
  const tabs = R === "support" ? [["inbox", "Chats"], ["support", "Support"], ["reviews", "Reviews & Q&A"]] : R === "seller" ? [["products", "My products"], ["sorders", "Orders"], ["earn", "Earnings"], ["shop", "Shop profile"]] : [["dash", "Dashboard"], ["products", "Products"], ["cats", "Categories"], ["orders", "Orders"], ["inbox", "Chats"], ["support", "Support"], ["reviews", "Reviews & Q&A"], ["reports", "Reports"], ...(adm ? [["bot", "KhatiBot"], ["coupons", "Coupons"], ["wallet", "Wallet"], ["sellers", "Sellers"], ["notify", "Notify"], ["home", "Homepage"], ["pages", "Pages"], ["users", "Users"], ["settings", "Settings"], ["logs", "Activity"]] : [])];
  if (!tabs.some(x => x[0] === tab)) return view("Not allowed");
  const editing = tab === "products" && seg[2];
  const body = editing ? await pform(seg[3] || "new") : await ({ dash, products, cats, orders, users, settings, logs, home: homeTab, pages: pagesTab, coupons, wallet: walletTab, sellers, notify, sorders, earn, shop: shopTab, inbox, support: supportTab, bot: botTab, reviews: reviewsTab, reports }[tab])(seg);
  view(`<nav class=adm>${tabs.map(([k, l]) => `<a href="#/admin/${k}" class="${k === tab ? "on" : ""}">${l}</a>`).join("")}</nav><div id=ab>${body || ""}</div>`);
  if (editing) drawImgs();
}

// ---------- Dashboard ----------
async function dash() {
  const [o, p] = await Promise.all([F.getDocs(F.query(col("orders"), F.orderBy("createdAt", "desc"), F.limit(300))), F.getDocs(F.query(col("products"), F.limit(300)))]);
  const O = o.docs.map(d => d.data()), P = rows(p), now = Date.now(), midnight = new Date().setHours(0, 0, 0, 0);
  const live = O.filter(x => !["cancelled", "refunded", "returned"].includes(x.status)), ms = x => x.createdAt?.toMillis?.() || now;
  const rev = from => live.filter(x => ms(x) >= from).reduce((a, x) => a + x.total, 0), cnt = from => O.filter(x => ms(x) >= from).length;
  const days = [...Array(7)].map((_, k) => { const s = midnight - (6 - k) * 864e5; return live.filter(x => ms(x) >= s && ms(x) < s + 864e5).reduce((a, x) => a + x.total, 0); }), mx = Math.max(...days, 1);
  const by = s => O.filter(x => x.status === s).length, low = P.filter(x => x.stock <= 5).sort((a, b) => a.stock - b.stock).slice(0, 10);
  const pend = O.filter(x => x.pay.method !== "cod" && !x.pay.verified && x.status !== "cancelled").length;
  return `<div class=kp><div><b>${tk(rev(midnight))}</b>Sales today (${cnt(midnight)} orders)</div><div><b>${tk(rev(now - 7 * 864e5))}</b>Last 7 days</div><div><b>${tk(rev(now - 30 * 864e5))}</b>Last 30 days</div><div><b>${by("pending")}</b>Pending orders</div><div><b>${pend}</b>Payments to verify</div><div><b>${by("confirmed") + by("packed")}</b>To ship</div><div><b>${P.length}</b>Products</div><div><b>${low.length}</b>Low / out of stock</div></div>
  <h3>Sales, last 7 days</h3><div class=bars>${days.map(v => `<i title="${tk(v)}" style="height:${(v / mx * 100).toFixed(0)}%"></i>`).join("")}</div>
  <small>Based on your latest 300 orders.</small><h3>Low stock</h3>${low.map(x => `<div class=rw><span>${esc(x.title)}</span><b>${x.stock}</b><a class="btn sm" href="#/admin/products/edit/${x.id}">Edit</a></div>`).join("") || "<p>All good.</p>"}`;
}

// ---------- Products ----------
let IMG = [];
async function products() {
  const mine = state.me.role === "seller", L = rows(await F.getDocs(mine ? F.query(col("products"), F.where("sellerId", "==", state.user.uid), F.limit(150)) : F.query(col("products"), F.orderBy("createdAt", "desc"), F.limit(150)))).sort((a, b) => (b.status === "pending") - (a.status === "pending"));
  return `<div class=sh><h2>Products (${L.length})</h2><a class=btn href="#/admin/products/new">+ Add</a></div>${L.map(p => `<div class=rw><span>${esc(p.title)}<br><small>${tk(p.salePrice > 0 ? p.salePrice : p.price)} · stock ${p.stock} · ${esc(p.status)}</small></span>${p.status === "pending" && !mine ? `<button class="btn sm alt" data-act=approve data-id="${p.id}">Approve</button>` : ""}<a class="btn sm" href="#/admin/products/edit/${p.id}">Edit</a><button class="btn sm alt" data-act=dup data-id="${p.id}">Copy</button><button class="btn sm red" data-act=delp data-id="${p.id}" aria-label=Delete>✕</button></div>`).join("")}`;
}
acts.delp = async el => { if (!confirm("Delete this product?")) return; await F.deleteDoc(F.doc(db, "products", el.dataset.id)); resetCatalog(); log("product deleted", el.dataset.id); admin(["admin", "products"]); };
acts.dup = async el => { const s = await F.getDoc(F.doc(db, "products", el.dataset.id)), d = s.data(); await F.addDoc(col("products"), { ...d, title: d.title + " (copy)", status: "draft", sold: 0, createdAt: F.serverTimestamp() }); resetCatalog(); toast("Copied as draft"); admin(["admin", "products"]); };
async function pform(id) {
  let p = { status: state.me.role === "seller" ? "pending" : "published", images: [], tags: [], stock: 0, price: 0, salePrice: 0 };
  if (id !== "new") { const s = await F.getDoc(F.doc(db, "products", id)); if (!s.exists()) return "Not found"; p = { id, ...s.data() }; }
  IMG = [...(p.images || [])];
  const o = (v, a) => v === a ? "selected" : "";
  return `<h2>${id === "new" ? "New" : "Edit"} product</h2><form data-form=prod data-id="${esc(id)}" class=fm>
  <label>Title (English)<input name=title required maxlength=150 value="${esc(p.title)}"></label><label>Title (বাংলা)<input name=titleBn maxlength=150 value="${esc(p.titleBn)}"></label>
  <label>Category<select name=category required>${state.cats.map(c => `<option value="${esc(c.id)}" ${o(c.id, p.category)}>${esc(c.name)}</option>`).join("")}</select></label>
  <div class=two><label>Price ৳<input name=price type=number min=0 step=1 required value="${p.price}"></label><label>Sale price ৳ (0 = none)<input name=salePrice type=number min=0 value="${p.salePrice || 0}"></label></div>
  <div class=two><label>Stock<input name=stock type=number min=0 step=1 required value="${p.stock}"></label><label>SKU<input name=sku maxlength=40 value="${esc(p.sku)}"></label></div>
  <label>Tags (comma separated)<input name=tags value="${esc((p.tags || []).join(", "))}"></label><label>Emoji shown when there is no image<input name=emoji maxlength=4 value="${esc(p.emoji)}"></label>
  <label>Description<textarea name=desc rows=6 maxlength=5000>${esc(p.desc)}</textarea></label>
  <label>Status<select name=status>${(state.me.role === "seller" ? ["pending", "draft"] : ["published", "draft", "hidden", "pending"]).map(s => `<option ${o(s, p.status)}>${s}</option>`).join("")}</select></label>
  <label class=ck><input type=checkbox name=featured ${p.featured ? "checked" : ""}> Featured on homepage</label>
  <label>Add images (auto-compressed to WebP)<input type=file id=files accept="image/*" multiple></label><div id=imgs class=th></div>
  <label>Or image URLs (https, one per line)<textarea name=urls rows=2></textarea></label><button class=btn>Save product</button></form>`;
}
function drawImgs() { const b = $("#imgs"); if (b) b.innerHTML = IMG.map((u, i) => `<div><img src="${url(u)}" alt="" width=60 height=60><br><button type=button class="x" data-act=imgfirst data-i=${i} title="Make first">★</button><button type=button class=x data-act=imgdel data-i=${i} title=Remove>✕</button></div>`).join(""); }
acts.imgfirst = el => { const [x] = IMG.splice(+el.dataset.i, 1); IMG.unshift(x); drawImgs(); };
acts.imgdel = el => { IMG.splice(+el.dataset.i, 1); drawImgs(); };
forms.prod = async f => {
  const d = Object.fromEntries(new FormData(f)), id = f.dataset.id, b = $("button:not([type=button])", f); b.disabled = true;
  try {
    const up = await Promise.all([...$("#files").files].map(x => upload(x, "products")));
    const doc = { title: d.title.trim(), titleBn: d.titleBn.trim(), category: d.category, price: +d.price, salePrice: +d.salePrice || 0, stock: Math.max(0, +d.stock | 0), sku: d.sku.trim(), tags: d.tags.split(",").map(x => x.trim().toLowerCase()).filter(Boolean).slice(0, 20), emoji: d.emoji.trim(), desc: d.desc, status: d.status, featured: !!d.featured, images: [...IMG, ...up, ...(d.urls || "").split("\n").map(x => x.trim()).filter(url)].slice(0, 6) };
    if (doc.salePrice >= doc.price) doc.salePrice = 0;
    if (state.me.role === "seller") { const sh = (await F.getDoc(F.doc(db, "sellers", state.user.uid))).data() || {}; doc.sellerId = state.user.uid; doc.sellerName = sh.shop || ""; if (doc.status !== "draft") doc.status = "pending"; } // sellers can never publish
    if (id === "new") await F.addDoc(col("products"), { ...doc, sold: 0, createdAt: F.serverTimestamp() }); else await F.updateDoc(F.doc(db, "products", id), doc);
    resetCatalog(); log(id === "new" ? "product created" : "product updated", doc.title); toast("Saved"); location.hash = "/admin/products";
  } catch (e) { console.error(e); toast(e.message); b.disabled = false; }
};

// ---------- Categories ----------
async function loadCats() { state.cats = rows(await F.getDocs(col("categories"))).sort((a, b) => (a.order || 0) - (b.order || 0)); }
async function cats() {
  const row = c => `<form data-form=cat data-id="${esc(c.id || "")}" class=rw><input name=icon value="${esc(c.icon)}" size=2 maxlength=4 style="max-width:56px" aria-label=Icon><input name=name required placeholder=Name value="${esc(c.name)}"><input name=nameBn placeholder="বাংলা" value="${esc(c.nameBn)}"><input name=order type=number value="${c.order || 0}" style="max-width:64px" aria-label=Order><button class="btn sm">Save</button>${c.id ? `<button type=button class="btn sm red" data-act=delcat data-id="${esc(c.id)}">✕</button>` : ""}</form>`;
  return `<h2>Categories</h2>${state.cats.map(row).join("")}<h3>Add new</h3>${row({})}`;
}
forms.cat = async f => { const d = Object.fromEntries(new FormData(f)), doc = { name: d.name.trim(), nameBn: d.nameBn.trim(), icon: d.icon.trim(), order: +d.order || 0 }; try { f.dataset.id ? await F.updateDoc(F.doc(db, "categories", f.dataset.id), doc) : await F.addDoc(col("categories"), doc); await loadCats(); log("category saved", doc.name); admin(["admin", "cats"]); } catch (e) { toast(e.message); } };
acts.delcat = async el => { if (!confirm("Delete category? Products keep their category id.")) return; await F.deleteDoc(F.doc(db, "categories", el.dataset.id)); await loadCats(); admin(["admin", "cats"]); };

// ---------- Orders ----------
let ORD = [];
async function orders(_, qs = new URLSearchParams(location.hash.split("?")[1] || "")) {
  const st = qs.get("status") || "";
  ORD = (await F.getDocs(F.query(col("orders"), ...(st ? [F.where("status", "==", st)] : []), F.orderBy("createdAt", "desc"), F.limit(60)))).docs.map(d => d.data());
  return `<h2>Orders</h2><select data-chg=ofilter aria-label=Filter><option value="">All statuses</option>${STATUS.map(s => `<option value=${s} ${s === st ? "selected" : ""}>${SLABEL[s]}</option>`).join("")}</select>
  ${ORD.map(o => `<div class=oc><div><b>${esc(o.no)}</b> · ${esc(new Date(o.createdAt?.toMillis?.() || Date.now()).toLocaleString())}</div><div>${esc(o.name)} · ${esc(o.phone)}<br><small>${esc(o.address.line)}, ${esc(o.address.area)}, ${esc(o.address.district)}</small></div>
  <div>${o.items.map(i => `${esc(i.title)} × ${i.qty}`).join("<br>")}</div><b>${tk(o.total)} <small>(incl. ${tk(o.shipping)} delivery)</small></b>${o.discount ? `<div>Coupon ${esc(o.coupon)}: −${tk(o.discount)}</div>` : ""}${o.walletUsed || o.pointsValue ? `<div>Paid with wallet ${tk(o.walletUsed || 0)} · points ${tk(o.pointsValue || 0)}</div>` : ""}
  <div>${esc(o.pay.method.toUpperCase())}${o.pay.method !== "cod" ? ` · TrxID <b>${esc(o.pay.trx)}</b> from ${esc(o.pay.sender)} · ${o.pay.verified ? "✅ verified" : `<button class="btn sm" data-act=verify data-no="${esc(o.no)}">Mark verified</button>`}` : ""}</div>${o.note ? `<div>Note: ${esc(o.note)}</div>` : ""}
  <select data-chg=ost data-no="${esc(o.no)}" aria-label=Status>${STATUS.map(s => `<option value=${s} ${s === o.status ? "selected" : ""}>${SLABEL[s]}</option>`).join("")}</select>
  <form data-form=courier data-no="${esc(o.no)}" class=rw><select name=courier>${["", ...COURIERS].map(c => `<option ${c === o.courier ? "selected" : ""}>${c}</option>`).join("")}</select><input name=consignment placeholder="Consignment ID" maxlength=40 value="${esc(o.consignment)}"><button class="btn sm">Save</button></form>
  <button class="btn sm alt" data-act=print data-no="${esc(o.no)}">🖨 Invoice</button>${state.s.serverOrders ? ` <button class="btn sm" data-act=refundw data-no="${esc(o.no)}">↩ Refund to wallet</button>` : ""}</div>`).join("") || "<p>No orders.</p>"}`;
}
chg.ofilter = el => { location.hash = "/admin/orders" + (el.value ? "?status=" + el.value : ""); };
chg.ost = async el => {
  const o = ORD.find(x => x.no === el.dataset.no), s = el.value;
  if (!o || o.status === s) return;
  if (o.status === "cancelled") { toast("Cancelled orders can't be reopened"); el.value = o.status; return; }
  const b = F.writeBatch(db), ev = { s, at: Date.now() };
  b.update(F.doc(db, "orders", o.no), { status: s, timeline: F.arrayUnion(ev) });
  b.update(F.doc(db, "tracks", o.no), { status: s, timeline: F.arrayUnion(ev) });
  if (s === "cancelled") o.items.forEach(i => b.update(F.doc(db, "products", i.id), { stock: F.increment(i.qty), sold: F.increment(-i.qty) })); // put stock back
  try { await b.commit(); o.status = s; log("order status", `${o.no} → ${s}`); toast("Updated"); resetCatalog(); } catch (e) { toast(e.message); el.value = o.status; }
};
forms.courier = async f => { const no = f.dataset.no, v = { courier: f.courier.value, consignment: f.consignment.value.trim() }, b = F.writeBatch(db); b.update(F.doc(db, "orders", no), v); b.update(F.doc(db, "tracks", no), v); try { await b.commit(); log("courier", `${no} ${v.courier} ${v.consignment}`); toast("Saved"); } catch (e) { toast(e.message); } };
acts.verify = async el => { await F.updateDoc(F.doc(db, "orders", el.dataset.no), { "pay.verified": true }); log("payment verified", el.dataset.no); admin(["admin", "orders"]); };
acts.print = el => {
  const o = ORD.find(x => x.no === el.dataset.no), w = open("", "_blank");
  w.document.write(`<title>${esc(o.no)}</title><style>body{font:14px sans-serif;max-width:640px;margin:20px auto}td,th{padding:4px 8px;text-align:left;border-bottom:1px solid #ddd}</style><h2>${esc(state.s.name)} — Invoice ${esc(o.no)}</h2><p>${esc(o.name)}<br>${esc(o.phone)}<br>${esc(o.address.line)}, ${esc(o.address.area)}, ${esc(o.address.district)}, ${esc(o.address.division)}</p><table width=100%><tr><th>Item</th><th>Qty</th><th>Price</th></tr>${o.items.map(i => `<tr><td>${esc(i.title)}</td><td>${i.qty}</td><td>৳${i.price * i.qty}</td></tr>`).join("")}<tr><td colspan=2>Delivery</td><td>৳${o.shipping}</td></tr><tr><th colspan=2>Total</th><th>৳${o.total}</th></tr></table><p>Payment: ${esc(o.pay.method)} ${esc(o.pay.trx)}</p>`);
  w.document.close(); w.print();
};

// ---------- Users ----------
async function users() {
  const L = rows(await F.getDocs(F.query(col("users"), F.limit(100))));
  return `<h2>Users</h2>${L.map(u => `<div class=rw><span>${esc(u.name || u.email)}<br><small>${esc(u.email)} · ৳${u.wallet || 0} · ${u.points || 0} pts</small></span><label class=ck><input type=checkbox data-chg=blk data-id="${u.id}" ${u.blocked ? "checked" : ""}>🚫</label><select data-chg=role data-id="${u.id}" aria-label=Role>${ROLES.filter(r => r !== "super_admin" || state.me.role === "super_admin").map(r => `<option ${r === u.role ? "selected" : ""}>${r}</option>`).join("")}</select></div>`).join("")}<small>Roles seller / support / content_editor are saved now; their dashboards arrive in later phases.</small>`;
}
chg.role = async el => { try { await F.updateDoc(F.doc(db, "users", el.dataset.id), { role: el.value }); log("role changed", `${el.dataset.id} → ${el.value}`); toast("Saved"); } catch (e) { toast(e.message); } };

// ---------- Settings ----------
const WAL = [["bkash", "bKash"], ["nagad", "Nagad"], ["rocket", "Rocket"], ["upay", "Upay"]];
const FIELDS = [["_", "Brand & theme", "h"], ["name", "Site name"], ["tagline", "Tagline"], ["siteUrl", "Public site URL (https://yourdomain.com — no trailing slash)"], ["logo", "Logo URL (or upload below)"], ["primary", "Primary color", "color"], ["accent", "Accent color", "color"], ["font", "Font: Hind Siliguri or Noto Sans Bengali"], ["radius", "Corner roundness (px, 0–24)", "number"],
  ["_", "Storefront", "h"], ["announce", "Announcement bar text (empty = hidden)"], ["heroTitle", "Default banner title (used when the homepage hero has no slides)"], ["heroSub", "Default banner subtitle"], ["heroImg", "Default banner image URL (https)"], ["whatsapp", "WhatsApp number (e.g. 8801XXXXXXXXX)"], ["waFloat", "Floating WhatsApp button", "checkbox"], ["cookieText", "Cookie banner text"], ["maintenance", "Maintenance mode (only staff can browse)", "checkbox"], ["maintMsg", "Maintenance message"],
  ["_", "Offer popup", "h"], ["popupOn", "Show popup (once per visit, after 10s or on exit intent)", "checkbox"], ["popupTitle", "Popup title"], ["popupText", "Popup text"], ["popupLink", "Popup button link (https:// or #/shop)"], ["popupImg", "Popup image URL (https)"],
  ["_", "Footer & social", "h"], ["fb", "Facebook URL"], ["ig", "Instagram URL"], ["yt", "YouTube URL"], ["tt", "TikTok URL"],
  ["_", "Tracking (loads only after the visitor accepts cookies)", "h"], ["ga4", "Google Analytics 4 ID (G-XXXXXXX)"], ["pixel", "Meta Pixel ID (digits)"],
  ["_", "Delivery & checkout", "h"], ["shipInside", "Delivery inside Dhaka (৳)", "number"], ["shipOutside", "Delivery outside Dhaka (৳)", "number"], ["freeOver", "Free delivery over (৳, 0 = off)", "number"], ["codMax", "Max COD order (৳, 0 = no limit)", "number"], ["codNewMax", "Max COD for first-time customers (৳, 0 = off; needs server orders)", "number"], ["guest", "Allow guest checkout", "checkbox"], ["cod", "Cash on delivery", "checkbox"],
  ["_", "Payment methods", "h"], ...WAL.flatMap(([k, l]) => [[k + "On", `Accept ${l} (customer enters TrxID)`, "checkbox"], [k + "No", `${l} merchant number`]]), ["bankOn", "Accept bank transfer", "checkbox"], ["bankInfo", "Bank details shown to the customer"],
  ["_", "Online payments (needs Cloud Functions, Blaze plan)", "h"], ["serverOrders", "Use server-side orders (Cloud Functions deployed)", "checkbox"], ["sslczOn", "SSLCommerz online payment (bKash / Nagad / cards)", "checkbox"],
  ["_", "Multi-vendor (needs server orders)", "h"], ["multiVendor", "Enable multi-vendor marketplace", "checkbox"], ["commissionPct", "Default commission (%)", "number"],
  ["_", "Loyalty, wallet & referral (needs server orders)", "h"], ["earnPer100", "Points earned per ৳100 spent", "number"], ["redeemValue", "Value of 1 point (৳)", "number"], ["maxRedeemPct", "Max % of an order payable with points", "number"], ["tierGold", "Gold tier: lifetime spend (৳)", "number"], ["tierPlat", "Platinum tier: lifetime spend (৳)", "number"], ["bonusGold", "Gold bonus points (%)", "number"], ["bonusPlat", "Platinum bonus points (%)", "number"], ["refBonusNew", "Referral: wallet bonus for the new customer (৳)", "number"], ["refBonusRef", "Referral: wallet reward for the referrer (৳)", "number"], ["checkinPoints", "Daily check-in points (0 = off)", "number"],
  ["_", "KhatiBot (AI assistant — needs the proxy, see PHASE4.md)", "h"], ["botOn", "Show the chat widget", "checkbox"], ["botName", "Bot name"], ["botAvatar", "Bot avatar (an emoji)"], ["botColor", "Bot color", "color"], ["botWelcome", "Welcome message"], ["botQuick", "Quick-reply buttons (comma separated, max 4)"], ["botHoursFrom", "Human agents available from (HH:MM Dhaka time, empty = always)"], ["botHoursTo", "…until (HH:MM)"]];
async function settings() {
  const s = state.s, tr = (await F.getDoc(F.doc(db, "settings", "tr"))).data() || {};
  return `<h2>Settings</h2><form data-form=settings class=fm>${FIELDS.map(([k, l, ty]) => ty === "h" ? `<h3>${l}</h3>` : ty === "checkbox" ? `<label class=ck><input type=checkbox name=${k} ${s[k] ? "checked" : ""}> ${l}</label>` : `<label>${l}<input name=${k} type=${ty || "text"} value="${esc(s[k])}"></label>`).join("")}
  <label>Upload logo<input type=file id=logofile accept="image/*"></label>
  <label>Translations override (JSON, e.g. {"bn":{"add":"কার্টে দিন"},"en":{"add":"Add"}})<textarea name=tr rows=4>${esc(JSON.stringify(tr))}</textarea></label><button class=btn>Save settings</button></form>
  <h3>Data</h3><p><button class=btn data-act=demo>Load demo data</button> <button class="btn red" data-act=demoreset>Remove demo data</button> <button class="btn alt" data-act=backup>Download backup (JSON)</button></p>`;
}
forms.settings = async f => {
  const d = {}, b = $("button:not([type=button])", f); b.disabled = true;
  try {
    for (const [k, , ty] of FIELDS) if (ty !== "h") d[k] = ty === "checkbox" ? f[k].checked : ty === "number" ? +f[k].value || 0 : f[k].value.trim();
    if (f.querySelector("#logofile").files[0]) d.logo = await upload(f.querySelector("#logofile").files[0], "brand");
    const tr = JSON.parse(f.tr.value || "{}");
    await F.setDoc(F.doc(db, "settings", "site"), d, { merge: true }); await F.setDoc(F.doc(db, "settings", "tr"), tr);
    Object.assign(state.s, d); state.tr = tr; theme(); shell(); log("settings saved"); toast("Saved");
  } catch (e) { toast(e.message); }
  b.disabled = false;
};
acts.demo = async () => { toast("Loading…"); try { await (await import("./demo.js")).loadDemo(); await loadCats(); shell(); toast("Demo data loaded"); } catch (e) { toast(e.message); } };
acts.demoreset = async () => { if (!confirm("Remove all demo products and categories?")) return; try { await (await import("./demo.js")).resetDemo(); await loadCats(); toast("Removed"); } catch (e) { toast(e.message); } };
acts.backup = async () => {
  const out = {}; for (const c of ["categories", "products", "settings"]) out[c] = (await F.getDocs(col(c))).docs.map(d => ({ id: d.id, ...d.data() }));
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(out)], { type: "application/json" })); a.download = `khatibangla-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
};

// ---------- Activity log ----------
async function logs() {
  const L = rows(await F.getDocs(F.query(col("logs"), F.orderBy("at", "desc"), F.limit(100))));
  return `<h2>Activity</h2>${L.map(l => `<div class=rw><span><b>${esc(l.a)}</b> ${esc(l.d)}<br><small>${esc(l.name)} · ${esc(l.at?.toDate?.().toLocaleString() || "")}</small></span></div>`).join("") || "<p>Nothing yet.</p>"}`;
}

// ---------- Homepage builder ----------
const TYPES = {
  hero: [["slides", "Slides — one per line:  desktop image URL | mobile image URL | link", "area", 1]],
  cats: [],
  products: [["src", "Products: featured / new / best / sale / price / cat"], ["value", "Max price (for price) or category id (for cat)"], ["limit", "How many (default 8)", "number"], ["until", "Flash sale ends (optional, e.g. 2026-12-31T23:59) — shows countdown + sold bar"]],
  banner: [["img", "Banner image URL", "", 1], ["imgM", "Mobile image URL (optional)", "", 1], ["link", "Link (https:// or #/shop?cat=ID)"]],
  video: [["url", "YouTube link"]],
  testimonials: [["items", "One per line:  Name | What they said", "area"]],
  newsletter: [],
};
let SEC = [];
const collect = () => {
  const d = new FormData($("form[data-form=home]"));
  SEC = SEC.map((x, k) => { const o = { type: x.type, on: d.has(`${k}_on`), title: d.get(`${k}_title`) || "", from: d.get(`${k}_from`) || "", to: d.get(`${k}_to`) || "" }; TYPES[x.type].forEach(([f]) => { o[f] = d.get(`${k}_${f}`) ?? ""; }); if (x.type === "products") o.limit = +o.limit || 8; return o; });
};
const drawHome = () => `<h2>Homepage builder</h2><p><small>Sections show top to bottom. Use “Show from / until” to schedule. Image fields take an https URL or an uploaded file.</small></p><form data-form=home class=fm>${SEC.map((x, k) => `<fieldset><legend><b>${k + 1}. ${x.type}</b></legend>
  <label class=ck><input type=checkbox name="${k}_on" ${x.on !== false ? "checked" : ""}> Visible</label><label>Title (text, or a translation key)<input name="${k}_title" maxlength=80 value="${esc(x.title)}"></label>
  ${TYPES[x.type].map(([f, l, ty, im]) => `<label>${l}${ty === "area" ? `<textarea name="${k}_${f}" rows=3>${esc(x[f])}</textarea>` : `<input name="${k}_${f}" type=${ty || "text"} value="${esc(x[f])}">`}${im ? `<input type=file accept="image/*" data-chg=bimg>` : ""}</label>`).join("")}
  <div class=two><label>Show from<input type=datetime-local name="${k}_from" value="${esc(x.from)}"></label><label>Show until<input type=datetime-local name="${k}_to" value="${esc(x.to)}"></label></div>
  <div class=rw><button type=button class="btn sm" data-act=sup data-i=${k} aria-label="Move up">↑</button><button type=button class="btn sm" data-act=sdn data-i=${k} aria-label="Move down">↓</button><button type=button class="btn sm red" data-act=sdel data-i=${k}>Remove</button></div></fieldset>`).join("")}
  <label>New section type<select id=newsec>${Object.keys(TYPES).map(t => `<option>${t}</option>`).join("")}</select></label><button type=button class="btn alt" data-act=sadd>+ Add section</button><button class=btn>Save homepage</button></form>`;
async function homeTab() { SEC = (state.home?.sections?.length ? state.home.sections : DEFHOME).map(x => ({ ...x })); return drawHome(); }
const redraw = () => { $("#ab").innerHTML = drawHome(); };
acts.sup = el => { collect(); const i = +el.dataset.i; if (i > 0) [SEC[i - 1], SEC[i]] = [SEC[i], SEC[i - 1]]; redraw(); };
acts.sdn = el => { collect(); const i = +el.dataset.i; if (i < SEC.length - 1) [SEC[i + 1], SEC[i]] = [SEC[i], SEC[i + 1]]; redraw(); };
acts.sdel = el => { collect(); SEC.splice(+el.dataset.i, 1); redraw(); };
acts.sadd = () => { collect(); SEC.push({ type: $("#newsec").value, on: true }); redraw(); };
chg.bimg = async el => { if (!el.files[0]) return; try { const u = await upload(el.files[0], "banner"), t = el.closest("label").querySelector("input:not([type=file]),textarea"); t.value = t.tagName === "TEXTAREA" ? (t.value ? t.value + "\n" : "") + u : u; toast("Image added — click Save"); } catch (e) { toast(e.message); } };
forms.home = async () => { collect(); try { await F.setDoc(F.doc(db, "settings", "home"), { sections: SEC }); state.home = { sections: SEC }; log("homepage saved"); toast("Saved"); } catch (e) { toast(e.message); } };

// ---------- Pages (Terms, Privacy, Refund, Shipping…) ----------
async function pagesTab() {
  const L = rows(await F.getDocs(col("pages")));
  const row = p => `<form data-form=page class=fm style="margin-bottom:16px"><label>Address (a-z, 0-9, -) → #/page/<i>address</i><input name=slug required pattern="[a-z0-9\\-]{2,40}" value="${esc(p.id)}" ${p.id ? "readonly" : ""}></label><label>Title<input name=title required maxlength=100 value="${esc(p.title)}"></label><label>Text (plain text, new lines kept)<textarea name=body rows=6 maxlength=20000>${esc(p.body)}</textarea></label><div class=rw><button class="btn sm">Save</button>${p.id ? `<button type=button class="btn sm red" data-act=delpage data-id="${esc(p.id)}">Delete</button>` : ""}</div></form>`;
  return `<h2>Pages</h2><p><small>Pages appear as links in the footer.</small></p>${L.map(row).join("")}<h3>New page</h3>${row({})}`;
}
const reloadPages = async () => { state.pages = rows(await F.getDocs(col("pages"))).map(p => ({ id: p.id, title: p.title })); shell(); admin(["admin", "pages"]); };
forms.page = async f => { try { await F.setDoc(F.doc(db, "pages", f.slug.value), { title: f.title.value.trim(), body: f.body.value }); log("page saved", f.slug.value); await reloadPages(); } catch (e) { toast(e.message); } };
acts.delpage = async el => { if (!confirm("Delete this page?")) return; await F.deleteDoc(F.doc(db, "pages", el.dataset.id)); log("page deleted", el.dataset.id); await reloadPages(); };

acts.approve = async el => { await F.updateDoc(F.doc(db, "products", el.dataset.id), { status: "published" }); resetCatalog(); log("product approved", el.dataset.id); admin(["admin", "products"]); };
acts.refundw = el => { const a = +prompt("Refund amount (৳) to the customer's wallet?"); if (a > 0) call("refundToWallet", { no: el.dataset.no, amount: a }).then(() => toast("Refunded to wallet")).catch(e => toast(e.message)); };
chg.blk = async el => { try { await F.updateDoc(F.doc(db, "users", el.dataset.id), { blocked: el.checked }); log(el.checked ? "user blocked" : "user unblocked", el.dataset.id); } catch (e) { toast(e.message); el.checked = !el.checked; } };

// ---------- Coupons ----------
async function coupons() {
  const L = rows(await F.getDocs(F.query(col("coupons"), F.limit(100))));
  const row = c => `<form data-form=coupon class=fm style="margin-bottom:14px"><div class=two><label>Code<input name=code required maxlength=30 pattern="[A-Za-z0-9_\\-]{3,30}" value="${esc(c.id)}" ${c.id ? "readonly" : ""} style="text-transform:uppercase"></label><label>Type<select name=type>${["percent", "fixed", "shipping"].map(x => `<option ${x === c.type ? "selected" : ""}>${x}</option>`).join("")}</select></label></div>
  <div class=two><label>Value (% or ৳)<input name=value type=number min=0 value="${c.value || 0}"></label><label>Max discount ৳ (percent, 0 = none)<input name=maxDiscount type=number min=0 value="${c.maxDiscount || 0}"></label></div>
  <div class=two><label>Min order ৳<input name=min type=number min=0 value="${c.min || 0}"></label><label>Total uses (0 = unlimited)<input name=maxUses type=number min=0 value="${c.maxUses || 0}"></label></div>
  <div class=two><label>Expires<input name=expires type=datetime-local value="${esc(c.expires)}"></label><label>Only category id (optional)<input name=cat value="${esc(c.cat)}"></label></div>
  <label class=ck><input type=checkbox name=firstOrder ${c.firstOrder ? "checked" : ""}> First order only</label><label class=ck><input type=checkbox name=active ${c.active !== false ? "checked" : ""}> Active</label>${c.id ? `<small>Used ${c.used || 0} times · one use per customer</small>` : ""}
  <div class=rw><button class="btn sm">Save</button>${c.id ? `<button type=button class="btn sm red" data-act=delcoupon data-id="${esc(c.id)}">Delete</button>` : ""}</div></form>`;
  return `<h2>Coupons</h2><p><small>Validated on the server at checkout (server orders must be on).</small></p>${L.map(row).join("")}<h3>New coupon</h3>${row({})}`;
}
forms.coupon = async f => { const d = Object.fromEntries(new FormData(f)), code = d.code.trim().toUpperCase(); try { await F.setDoc(F.doc(db, "coupons", code), { type: d.type, value: +d.value || 0, maxDiscount: +d.maxDiscount || 0, min: +d.min || 0, maxUses: +d.maxUses | 0, expires: d.expires || "", cat: d.cat.trim(), firstOrder: !!d.firstOrder, active: !!d.active }, { merge: true }); log("coupon saved", code); admin(["admin", "coupons"]); } catch (e) { toast(e.message); } };
acts.delcoupon = async el => { if (confirm("Delete coupon?")) { await F.deleteDoc(F.doc(db, "coupons", el.dataset.id)); admin(["admin", "coupons"]); } };

// ---------- Wallet & points (admin) ----------
async function walletTab() {
  const tp = rows(await F.getDocs(F.query(col("topups"), F.where("status", "==", "pending"), F.limit(50))));
  return `<h2>Wallet & points</h2><form data-form=wadj class=fm><label>Customer email<input name=email type=email required></label><div class=two><label>Type<select name=kind><option>wallet</option><option>points</option></select></label><label>Amount (+ add / − remove)<input name=amount type=number step=1 required></label></div><label>Note<input name=note required maxlength=100></label><button class=btn>Apply</button></form>
  <h3>Top-up requests</h3>${tp.map(x => `<div class=rw><span>৳${x.amount} · ${esc(x.method)} · TrxID ${esc(x.trx)}<br><small>${esc(x.uid)}</small></span><button class="btn sm" data-act=tpok data-id="${x.id}">Approve</button><button class="btn sm red" data-act=tpno data-id="${x.id}">Reject</button></div>`).join("") || "<p>None pending.</p>"}`;
}
forms.wadj = async f => { try { const u = rows(await F.getDocs(F.query(col("users"), F.where("email", "==", f.email.value.trim()), F.limit(1))))[0]; if (!u) return toast("No user with that email"); await call("adjustWallet", { uid: u.id, kind: f.kind.value, amount: +f.amount.value, note: f.note.value }); toast("Done"); f.reset(); } catch (e) { toast(e.message); } };
acts.tpok = el => call("approveTopup", { id: el.dataset.id, approve: true }).then(() => admin(["admin", "wallet"])).catch(e => toast(e.message));
acts.tpno = el => call("approveTopup", { id: el.dataset.id, approve: false }).then(() => admin(["admin", "wallet"])).catch(e => toast(e.message));

// ---------- Sellers (admin): approval, KYC, commission, payouts ----------
async function sellers() {
  const [ss, so, po] = await Promise.all([F.getDocs(F.query(col("sellers"), F.limit(100))), F.getDocs(F.query(col("sellerOrders"), F.orderBy("createdAt", "desc"), F.limit(500))), F.getDocs(F.query(col("payouts"), F.orderBy("at", "desc"), F.limit(100)))]);
  const S = rows(ss), O = rows(so), P = rows(po), bal = id => O.filter(x => x.sellerId === id && x.status === "delivered").reduce((a, x) => a + x.net, 0) - P.filter(x => x.sellerId === id && x.status !== "rejected").reduce((a, x) => a + x.amount, 0);
  return `<h2>Sellers</h2>${S.map(x => `<div class=oc><div><b>${esc(x.shop)}</b> <span class=badge>${esc(x.status)}</span> · ${esc(x.phone)}</div><small>${esc(x.address)} · payout: ${esc(x.payout)}</small><div>Balance to pay: <b>${tk(bal(x.id))}</b></div>
  <form data-form=scom data-id="${esc(x.id)}" class=rw><input name=c type=number step="0.1" min=0 max=100 placeholder="Commission % (empty = default)" value="${x.commission ?? ""}"><button class="btn sm">Save</button></form>
  <div class=rw><button class="btn sm alt" data-act=kyc data-id="${esc(x.id)}">View KYC</button>${x.status !== "approved" ? `<button class="btn sm" data-act=sok data-id="${esc(x.id)}">Approve</button>` : ""}${x.status !== "rejected" ? `<button class="btn sm red" data-act=sno data-id="${esc(x.id)}">Reject</button>` : ""}</div><div id="k${esc(x.id)}"></div></div>`).join("") || "<p>No applications.</p>"}
  <h3>Payout requests</h3>${P.map(x => `<div class=rw><span>${esc(x.sellerId.slice(0, 6))}… ৳${x.amount} · ${esc(x.account)} · <b>${esc(x.status)}</b></span>${x.status === "pending" ? `<button class="btn sm" data-act=pay data-id="${x.id}">Mark paid</button><button class="btn sm red" data-act=prej data-id="${x.id}">Reject</button>` : ""}</div>`).join("") || "<p>None.</p>"}`;
}
forms.scom = async f => { try { await F.updateDoc(F.doc(db, "sellers", f.dataset.id), { commission: f.c.value === "" ? F.deleteField() : +f.c.value }); log("commission set", f.dataset.id); toast("Saved"); } catch (e) { toast(e.message); } };
acts.kyc = async el => { const s = await F.getDoc(F.doc(db, "kyc", el.dataset.id)); $("#k" + el.dataset.id).innerHTML = (s.data()?.docs || []).map(u => `<img src="${url(u)}" alt="KYC" style="max-width:100%">`).join("") || "No document."; };
const setSeller = (id, status) => async () => {
  const u = (await F.getDoc(F.doc(db, "users", id))).data() || {}, b = F.writeBatch(db);
  b.update(F.doc(db, "sellers", id), { status });
  if (status === "approved" && u.role === "customer") b.update(F.doc(db, "users", id), { role: "seller" });
  if (status === "rejected" && u.role === "seller") b.update(F.doc(db, "users", id), { role: "customer" });
  try { await b.commit(); log("seller " + status, id); admin(["admin", "sellers"]); } catch (e) { toast(e.message); }
};
acts.sok = el => setSeller(el.dataset.id, "approved")(); acts.sno = el => setSeller(el.dataset.id, "rejected")();
const setPayout = (id, status) => F.updateDoc(F.doc(db, "payouts", id), { status }).then(() => { log("payout " + status, id); admin(["admin", "sellers"]); }).catch(e => toast(e.message));
acts.pay = el => setPayout(el.dataset.id, "paid"); acts.prej = el => setPayout(el.dataset.id, "rejected");

// ---------- Notifications + subscriber export ----------
async function notify() { return `<h2>Notify customers</h2><form data-form=notif class=fm><label>Title<input name=title required maxlength=80></label><label>Message<textarea name=body required maxlength=300 rows=3></textarea></label><button class=btn>Send to all customers</button></form><small>Customers see it in Account → Notifications. Order status updates are sent automatically.</small><h3>Newsletter subscribers</h3><button class="btn alt" data-act=subs>Download CSV</button>`; }
forms.notif = async f => { try { await F.addDoc(col("notifications"), { uid: "all", title: f.title.value.trim(), body: f.body.value.trim(), at: F.serverTimestamp() }); log("notification sent", f.title.value); f.reset(); toast("Sent"); } catch (e) { toast(e.message); } };
acts.subs = async () => {
  const s = await F.getDocs(F.query(col("subscribers"), F.limit(5000))), cell = v => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["email\n" + s.docs.map(d => cell(d.data().email)).join("\n")], { type: "text/csv" })); a.download = "subscribers.csv"; a.click();
};

// ---------- Seller dashboard ----------
async function sorders() {
  const L = rows(await F.getDocs(F.query(col("sellerOrders"), F.where("sellerId", "==", state.user.uid), F.orderBy("createdAt", "desc"), F.limit(50))));
  return `<h2>Orders</h2>${L.map(o => `<div class=oc><div><b>${esc(o.no)}</b> <span class=badge>${esc(o.status)}</span></div><div>${esc(o.customer.name)} · ${esc(o.customer.phone)}<br><small>${esc(o.customer.address)}</small></div><div>${o.items.map(i => `${esc(i.title)} × ${i.qty}`).join("<br>")}</div><b>${tk(o.subtotal)} <small>(your net ${tk(o.net)} after ${tk(o.commission)} commission)</small></b>
  <form data-form=sord data-id="${esc(o.id)}" class=rw><select name=sstatus>${["pending", "packed", "handed", "shipped"].map(s => `<option ${s === o.sstatus ? "selected" : ""}>${s}</option>`).join("")}</select><input name=consignment placeholder="Courier / consignment ID" maxlength=40 value="${esc(o.consignment)}"><button class="btn sm">Save</button></form></div>`).join("") || "<p>No orders yet.</p>"}`;
}
forms.sord = async f => { try { await F.updateDoc(F.doc(db, "sellerOrders", f.dataset.id), { sstatus: f.sstatus.value, consignment: f.consignment.value.trim() }); toast("Saved"); } catch (e) { toast(e.message); } };
async function earn() {
  const uid = state.user.uid, [so, po, sh] = await Promise.all([F.getDocs(F.query(col("sellerOrders"), F.where("sellerId", "==", uid), F.orderBy("createdAt", "desc"), F.limit(500))), F.getDocs(F.query(col("payouts"), F.where("sellerId", "==", uid), F.orderBy("at", "desc"), F.limit(50))), F.getDoc(F.doc(db, "sellers", uid))]);
  const O = rows(so), P = rows(po), done = O.filter(x => x.status === "delivered").reduce((a, x) => a + x.net, 0), pend = O.filter(x => !["delivered", "cancelled", "returned", "refunded"].includes(x.status)).reduce((a, x) => a + x.net, 0), taken = P.filter(x => x.status !== "rejected").reduce((a, x) => a + x.amount, 0);
  return `<h2>Earnings</h2><div class=kp><div><b>${tk(done - taken)}</b>Available to withdraw</div><div><b>${tk(pend)}</b>In progress</div><div><b>${tk(done)}</b>Total earned</div><div><b>${tk(taken)}</b>Withdrawn / requested</div></div>
  <form data-form=payout class=fm style="margin-top:12px"><label>Withdraw ৳<input name=amount type=number min=1 max=${Math.max(0, Math.floor(done - taken))} required></label><button class=btn>Request payout</button></form><small>Paid to: ${esc(sh.data()?.payout)} · the admin reviews each request.</small>
  <h3>History</h3>${P.map(x => `<div class=rw><span>৳${x.amount}</span><b>${esc(x.status)}</b></div>`).join("") || "<p>None.</p>"}`;
}
forms.payout = async f => { try { const sh = (await F.getDoc(F.doc(db, "sellers", state.user.uid))).data(); await F.addDoc(col("payouts"), { sellerId: state.user.uid, amount: +f.amount.value, account: sh.payout, status: "pending", at: F.serverTimestamp() }); toast("Requested"); admin(["admin", "earn"]); } catch (e) { toast(e.message); } };
async function shopTab() {
  const x = (await F.getDoc(F.doc(db, "sellers", state.user.uid))).data() || {};
  return `<h2>Shop profile</h2><p>Status: <span class=badge>${esc(x.status)}</span> · <a href="#/shop?seller=${state.user.uid}">View my store</a></p><form data-form=shopf class=fm><label>Shop name<input name=shop required maxlength=60 value="${esc(x.shop)}"></label><label>Phone<input name=phone maxlength=11 value="${esc(x.phone)}"></label><label>Address<input name=address maxlength=200 value="${esc(x.address)}"></label><label>About<textarea name=about rows=3 maxlength=500>${esc(x.about)}</textarea></label><label>Payout account<input name=payout maxlength=120 value="${esc(x.payout)}"></label><button class=btn>Save</button></form>`;
}
forms.shopf = async f => { try { await F.updateDoc(F.doc(db, "sellers", state.user.uid), { shop: f.shop.value.trim(), phone: f.phone.value.trim(), address: f.address.value.trim(), about: f.about.value.trim(), payout: f.payout.value.trim() }); toast("Saved"); } catch (e) { toast(e.message); } };

// ---------- Live chat inbox (AI → human takeover) ----------
let UNSUB = null;
async function inbox(seg) {
  if (seg[2]) return chatThread(seg[2]);
  const L = rows(await F.getDocs(F.query(col("chats"), F.orderBy("updatedAt", "desc"), F.limit(40)))).sort((a, b) => (b.needsHuman === true) - (a.needsHuman === true));
  return `<h2>Live chats</h2>${L.map(c => `<div class=rw><a href="#/admin/inbox/${esc(c.id)}" style="flex:1"><b>${esc(c.name || "Guest")}</b> ${esc(c.phone)}<br><small>${esc(c.last)}</small></a><span class=badge>${c.needsHuman ? "🔔 wants a human" : esc(c.status)}</span></div>`).join("") || "<p>No chats yet.</p>"}`;
}
async function chatThread(id) {
  const canned = rows(await F.getDocs(col("canned")));
  setTimeout(() => { UNSUB = F.onSnapshot(F.query(F.collection(db, "chats", id, "msgs"), F.orderBy("at", "asc"), F.limit(100)), s => { const el = $("#th"); if (!el) return; el.innerHTML = s.docs.map(d => d.data()).map(m => `<div class="bb ${esc(m.role)}">${esc(m.text)}</div>`).join(""); el.scrollTop = el.scrollHeight; }); }, 0);
  return `<h2>Chat</h2><div id=th class=bm style="height:340px;border:1px solid var(--bd);border-radius:12px"></div><form data-form=agent data-id="${esc(id)}" class=fm style="margin-top:8px"><select data-chg=canned aria-label="Canned replies"><option value="">Canned replies…</option>${canned.map(c => `<option value="${esc(c.text)}">${esc(c.title)}</option>`).join("")}</select><textarea name=text required maxlength=1500 rows=2></textarea><div class=rw><button class="btn sm">Send</button><button type=button class="btn sm alt" data-act=tobot data-id="${esc(id)}">Return to bot</button></div></form>`;
}
chg.canned = el => { const t = $("form[data-form=agent] textarea, form[data-form=sreply] textarea"); if (t && el.value) t.value = el.value; };
forms.agent = async f => { try { const id = f.dataset.id; await F.addDoc(F.collection(db, "chats", id, "msgs"), { role: "agent", text: f.text.value.trim(), at: F.serverTimestamp() }); await F.updateDoc(F.doc(db, "chats", id), { last: f.text.value.trim().slice(0, 100), status: "human", needsHuman: false, updatedAt: F.serverTimestamp() }); f.text.value = ""; } catch (e) { toast(e.message); } };
acts.tobot = async el => { await F.updateDoc(F.doc(db, "chats", el.dataset.id), { status: "bot", needsHuman: false }); toast("Bot is back on"); };

// ---------- Support tickets ----------
async function supportTab(seg) {
  if (seg[2]) {
    const id = seg[2], sn = await F.getDoc(F.doc(db, "tickets", id)); if (!sn.exists()) return "Not found";
    const x = sn.data(), rp = rows(await F.getDocs(F.query(F.collection(db, "tickets", id, "replies"), F.orderBy("at", "asc"), F.limit(100)))), canned = rows(await F.getDocs(col("canned")));
    return `<h2>${esc(x.subject)} <span class=badge>${esc(x.status)}</span></h2><small>Customer: ${esc(x.uid)}</small>${rp.map(r => `<div class="bb ${r.by === "staff" ? "agent" : "user"}" style="max-width:100%;margin:6px 0">${esc(r.text)}</div>`).join("")}
    <form data-form=sreply data-id="${esc(id)}" class=fm style="margin-top:8px"><select data-chg=canned aria-label="Canned replies"><option value="">Canned replies…</option>${canned.map(c => `<option value="${esc(c.text)}">${esc(c.title)}</option>`).join("")}</select><textarea name=text required maxlength=2000 rows=3></textarea><label>Set status<select name=status>${["pending", "open", "closed"].map(s => `<option>${s}</option>`).join("")}</select></label><button class=btn>Send reply</button></form>`;
  }
  const L = rows(await F.getDocs(F.query(col("tickets"), F.orderBy("updatedAt", "desc"), F.limit(50))));
  return `<h2>Support tickets</h2>${L.map(x => `<div class=rw><a href="#/admin/support/${esc(x.id)}" style="flex:1"><b>${esc(x.subject)}</b><br><small>last: ${esc(x.lastBy)}</small></a><span class=badge>${esc(x.status)}</span></div>`).join("") || "<p>No tickets.</p>"}`;
}
forms.sreply = async f => { try { const id = f.dataset.id, bt = F.writeBatch(db), now = F.serverTimestamp(); bt.set(F.doc(F.collection(db, "tickets", id, "replies")), { by: "staff", text: f.text.value.trim(), at: now }); bt.update(F.doc(db, "tickets", id), { status: f.status.value, lastBy: "staff", updatedAt: now }); await bt.commit(); log("ticket reply", id); admin(["admin", "support", id]); } catch (e) { toast(e.message); } };

// ---------- KhatiBot: knowledge base, unanswered questions, leads, canned replies ----------
async function botTab() {
  const [kb, un, ld, cn] = await Promise.all([F.getDocs(F.query(col("kb"), F.limit(100))), F.getDocs(F.query(col("unanswered"), F.orderBy("at", "desc"), F.limit(30))), F.getDocs(F.query(col("leads"), F.orderBy("at", "desc"), F.limit(30))), F.getDocs(col("canned"))]);
  const krow = k => `<form data-form=kb data-id="${esc(k.id || "")}" class=fm style="margin-bottom:12px"><div class=two><label>Title / question<input name=title required maxlength=120 value="${esc(k.title)}"></label><label>Type<select name=type>${["faq", "policy", "tone"].map(x => `<option ${x === k.type ? "selected" : ""}>${x}</option>`).join("")}</select></label></div><label>Answer / text (tone = how the bot should speak)<textarea name=body required rows=3 maxlength=1500>${esc(k.body)}</textarea></label><div class=rw><button class="btn sm">Save</button>${k.id ? `<button type=button class="btn sm red" data-act=delkb data-id="${esc(k.id)}">Delete</button>` : ""}</div></form>`;
  return `<h2>KhatiBot knowledge</h2><p><small>Add FAQs, policies (returns, delivery) and a tone note. The bot answers only from this + your catalog.</small></p>${rows(kb).map(krow).join("")}<h3>Add entry</h3><div id=newkb>${krow({})}</div>
  <h3>Unanswered questions</h3>${rows(un).map(x => `<div class=rw><span>${esc(x.q)}</span><button class="btn sm" data-act=kbfill data-q="${esc(x.q)}">Answer</button><button class="btn sm red" data-act=delun data-id="${esc(x.id)}" aria-label=Dismiss>✕</button></div>`).join("") || "<p>None 🎉</p>"}
  <h3>Leads (bot could not help)</h3>${rows(ld).map(x => `<div class=rw><span><b>${esc(x.name)}</b> ${esc(x.phone)}<br><small>${esc(x.q)}</small></span><button class="btn sm red" data-act=delld data-id="${esc(x.id)}" aria-label=Delete>✕</button></div>`).join("") || "<p>None.</p>"}
  <h3>Canned replies (chat & tickets)</h3>${rows(cn).map(c => `<div class=rw><span><b>${esc(c.title)}</b><br><small>${esc(c.text)}</small></span><button class="btn sm red" data-act=delcn data-id="${esc(c.id)}" aria-label=Delete>✕</button></div>`).join("")}
  <form data-form=canned class=fm><label>Title<input name=title required maxlength=60></label><label>Text<textarea name=text required rows=2 maxlength=1000></textarea></label><button class="btn sm">Add canned reply</button></form>`;
}
forms.kb = async f => { const d = { title: f.title.value.trim(), type: f.type.value, body: f.body.value.trim() }; try { f.dataset.id ? await F.updateDoc(F.doc(db, "kb", f.dataset.id), d) : await F.addDoc(col("kb"), d); log("kb saved", d.title); admin(["admin", "bot"]); } catch (e) { toast(e.message); } };
forms.canned = async f => { try { await F.addDoc(col("canned"), { title: f.title.value.trim(), text: f.text.value.trim() }); admin(["admin", "bot"]); } catch (e) { toast(e.message); } };
const del = (c, back) => async el => { await F.deleteDoc(F.doc(db, c, el.dataset.id)); admin(["admin", back]); };
acts.delkb = del("kb", "bot"); acts.delun = del("unanswered", "bot"); acts.delld = del("leads", "bot"); acts.delcn = del("canned", "bot");
acts.kbfill = el => { const f = $("#newkb form"); f.title.value = el.dataset.q; f.scrollIntoView(); f.body.focus(); };

// ---------- Review & Q&A moderation ----------
async function reviewsTab() {
  const [rv, qs] = await Promise.all([F.getDocs(F.query(col("reviews"), F.where("status", "==", "pending"), F.limit(50))), F.getDocs(F.query(col("questions"), F.where("status", "==", "pending"), F.limit(50)))]);
  return `<h2>Pending reviews</h2>${rows(rv).map(r => `<div class=oc><div><span class=stars>${"★".repeat(r.rating)}</span> <b>${esc(r.name)}</b> <small>on ${esc(r.productId)}</small></div><div>${esc(r.text)}</div><div class=rw><button class="btn sm" data-act=rvok data-id="${esc(r.id)}">Approve</button><button class="btn sm red" data-act=rvdel data-id="${esc(r.id)}">Delete</button></div></div>`).join("") || "<p>None.</p>"}
  <h2>Pending questions</h2>${rows(qs).map(q => `<form data-form=qans data-id="${esc(q.id)}" class=oc><div><b>${esc(q.name)}</b>: ${esc(q.q)} <small>on ${esc(q.productId)}</small></div><textarea name=a required rows=2 maxlength=500 placeholder="Your answer (it is published together with the question)"></textarea><div class=rw><button class="btn sm">Answer & publish</button><button type=button class="btn sm red" data-act=qdel data-id="${esc(q.id)}">Delete</button></div></form>`).join("") || "<p>None.</p>"}`;
}
acts.rvok = async el => { await F.updateDoc(F.doc(db, "reviews", el.dataset.id), { status: "approved" }); log("review approved", el.dataset.id); admin(["admin", "reviews"]); };
acts.rvdel = del("reviews", "reviews"); acts.qdel = del("questions", "reviews");
forms.qans = async f => { try { await F.updateDoc(F.doc(db, "questions", f.dataset.id), { a: f.a.value.trim(), status: "approved" }); log("question answered", f.dataset.id); admin(["admin", "reviews"]); } catch (e) { toast(e.message); } };

// ---------- Reports ----------
let RO = [];
async function reports() {
  const [o, p] = await Promise.all([F.getDocs(F.query(col("orders"), F.orderBy("createdAt", "desc"), F.limit(500))), F.getDocs(F.query(col("products"), F.limit(300)))]);
  RO = o.docs.map(d => d.data());
  const cat = Object.fromEntries(rows(p).map(x => [x.id, x.category])), cname = id => state.cats.find(c => c.id === id)?.name || id || "?";
  const live = RO.filter(x => !["cancelled", "refunded", "returned"].includes(x.status)), now = Date.now(), ms = x => x.createdAt?.toMillis?.() || now, mid = new Date().setHours(0, 0, 0, 0);
  const days = [...Array(30)].map((_, k) => { const s = mid - (29 - k) * 864e5; return live.filter(x => ms(x) >= s && ms(x) < s + 864e5).reduce((a, x) => a + x.total, 0); }), mx = Math.max(...days, 1);
  const agg = (kf, lf) => { const m = new Map(); live.forEach(x => x.items.forEach(i => { const k = kf(i), e = m.get(k) || { l: lf(i), q: 0, r: 0 }; e.q += i.qty; e.r += i.price * i.qty; m.set(k, e); })); return [...m.values()].sort((a, b) => b.r - a.r).slice(0, 10); };
  const cust = new Map(); live.forEach(x => cust.set(x.phone, { l: `${x.name} · ${x.phone}`, r: (cust.get(x.phone)?.r || 0) + x.total }));
  const tbl = (t, a, f = x => `${x.q} sold · ${tk(x.r)}`) => `<h3>${t}</h3>${a.map(x => `<div class=rw><span>${esc(x.l)}</span><b>${f(x)}</b></div>`).join("") || "<p>—</p>"}`, by = {};
  RO.forEach(x => { by[x.status] = (by[x.status] || 0) + 1; });
  return `<h2>Reports</h2><h3>Revenue, last 30 days</h3><div class=bars>${days.map(v => `<i title="${tk(v)}" style="height:${(v / mx * 100).toFixed(0)}%"></i>`).join("")}</div><small>Total ${tk(days.reduce((a, b) => a + b, 0))} · based on your latest 500 orders</small>
  <h3>Orders by status</h3>${Object.entries(by).map(([k, v]) => `<span class=badge>${esc(k)}: ${v}</span> `).join("")}${tbl("Top products", agg(i => i.id, i => i.title))}${tbl("Top categories", agg(i => cat[i.id] || "?", i => cname(cat[i.id])))}${tbl("Top customers", [...cust.values()].sort((a, b) => b.r - a.r).slice(0, 10), x => tk(x.r))}
  <p><button class="btn alt" data-act=ocsv>Download orders CSV</button></p><small>Traffic sources and live visitors: use Google Analytics (add the GA4 ID in Settings).</small>`;
}
acts.ocsv = () => {
  const c = v => `"${String(v ?? "").replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const head = "order,date,name,phone,district,items,subtotal,shipping,discount,total,payment,status";
  const rowsCsv = RO.map(o => [o.no, new Date(o.createdAt?.toMillis?.() || 0).toISOString().slice(0, 10), o.name, o.phone, o.address?.district, o.items.map(i => `${i.title} x${i.qty}`).join("; "), o.subtotal, o.shipping, o.discount || 0, o.total, o.pay?.method, o.status].map(c).join(","));
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([head + "\n" + rowsCsv.join("\n")], { type: "text/csv" })); a.download = "orders.csv"; a.click();
};
