// KhatiBangla Control Center (Phase 1: dashboard, products, categories, orders, users, settings, activity).
import { db, F } from "./firebase.js";
import { state, $, esc, url, num, tk, acts, forms, chg, toast, view, upload, resetCatalog, log } from "./util.js";
import { STAFF, theme, shell } from "./app.js";

const STATUS = ["pending", "confirmed", "packed", "handed", "shipped", "out", "delivered", "cancelled", "returned", "refunded"];
const SLABEL = { pending: "Pending", confirmed: "Confirmed", packed: "Packed", handed: "Handed to courier", shipped: "Shipped", out: "Out for delivery", delivered: "Delivered", cancelled: "Cancelled", returned: "Returned", refunded: "Refunded" };
const COURIERS = ["Pathao", "Steadfast", "RedX", "eCourier", "Paperfly"];
const ROLES = ["customer", "seller", "support", "content_editor", "manager", "admin", "super_admin"];
const col = n => F.collection(db, n);
const rows = s => s.docs.map(d => ({ id: d.id, ...d.data() }));

export async function admin(seg) {
  const R = state.me?.role;
  if (!STAFF.includes(R)) return view(`<div class=empty><h2>Admin access only</h2><a class=btn href="#/login?next=/admin">Login</a></div>`);
  const adm = ["super_admin", "admin"].includes(R), tab = seg[1] || "dash";
  const tabs = [["dash", "Dashboard"], ["products", "Products"], ["cats", "Categories"], ["orders", "Orders"], ...(adm ? [["users", "Users"], ["settings", "Settings"], ["logs", "Activity"]] : [])];
  if (!tabs.some(x => x[0] === tab)) return view("Not allowed");
  const editing = tab === "products" && seg[2];
  const body = editing ? await pform(seg[3] || "new") : await ({ dash, products, cats, orders, users, settings, logs }[tab])(seg);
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
  const L = rows(await F.getDocs(F.query(col("products"), F.orderBy("createdAt", "desc"), F.limit(150))));
  return `<div class=sh><h2>Products (${L.length})</h2><a class=btn href="#/admin/products/new">+ Add</a></div>${L.map(p => `<div class=rw><span>${esc(p.title)}<br><small>${tk(p.salePrice > 0 ? p.salePrice : p.price)} · stock ${p.stock} · ${esc(p.status)}</small></span><a class="btn sm" href="#/admin/products/edit/${p.id}">Edit</a><button class="btn sm alt" data-act=dup data-id="${p.id}">Copy</button><button class="btn sm red" data-act=delp data-id="${p.id}" aria-label=Delete>✕</button></div>`).join("")}`;
}
acts.delp = async el => { if (!confirm("Delete this product?")) return; await F.deleteDoc(F.doc(db, "products", el.dataset.id)); resetCatalog(); log("product deleted", el.dataset.id); admin(["admin", "products"]); };
acts.dup = async el => { const s = await F.getDoc(F.doc(db, "products", el.dataset.id)), d = s.data(); await F.addDoc(col("products"), { ...d, title: d.title + " (copy)", status: "draft", sold: 0, createdAt: F.serverTimestamp() }); resetCatalog(); toast("Copied as draft"); admin(["admin", "products"]); };
async function pform(id) {
  let p = { status: "published", images: [], tags: [], stock: 0, price: 0, salePrice: 0 };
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
  <label>Status<select name=status>${["published", "draft", "hidden"].map(s => `<option ${o(s, p.status)}>${s}</option>`).join("")}</select></label>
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
  <div>${o.items.map(i => `${esc(i.title)} × ${i.qty}`).join("<br>")}</div><b>${tk(o.total)} <small>(incl. ${tk(o.shipping)} delivery)</small></b>
  <div>${esc(o.pay.method.toUpperCase())}${o.pay.method !== "cod" ? ` · TrxID <b>${esc(o.pay.trx)}</b> from ${esc(o.pay.sender)} · ${o.pay.verified ? "✅ verified" : `<button class="btn sm" data-act=verify data-no="${esc(o.no)}">Mark verified</button>`}` : ""}</div>${o.note ? `<div>Note: ${esc(o.note)}</div>` : ""}
  <select data-chg=ost data-no="${esc(o.no)}" aria-label=Status>${STATUS.map(s => `<option value=${s} ${s === o.status ? "selected" : ""}>${SLABEL[s]}</option>`).join("")}</select>
  <form data-form=courier data-no="${esc(o.no)}" class=rw><select name=courier>${["", ...COURIERS].map(c => `<option ${c === o.courier ? "selected" : ""}>${c}</option>`).join("")}</select><input name=consignment placeholder="Consignment ID" maxlength=40 value="${esc(o.consignment)}"><button class="btn sm">Save</button></form>
  <button class="btn sm alt" data-act=print data-no="${esc(o.no)}">🖨 Invoice</button></div>`).join("") || "<p>No orders.</p>"}`;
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
  return `<h2>Users</h2>${L.map(u => `<div class=rw><span>${esc(u.name || u.email)}<br><small>${esc(u.email)}</small></span><select data-chg=role data-id="${u.id}" aria-label=Role>${ROLES.filter(r => r !== "super_admin" || state.me.role === "super_admin").map(r => `<option ${r === u.role ? "selected" : ""}>${r}</option>`).join("")}</select></div>`).join("")}<small>Roles seller / support / content_editor are saved now; their dashboards arrive in later phases.</small>`;
}
chg.role = async el => { try { await F.updateDoc(F.doc(db, "users", el.dataset.id), { role: el.value }); log("role changed", `${el.dataset.id} → ${el.value}`); toast("Saved"); } catch (e) { toast(e.message); } };

// ---------- Settings ----------
const FIELDS = [["name", "Site name"], ["tagline", "Tagline"], ["logo", "Logo URL (or upload below)"], ["primary", "Primary color", "color"], ["accent", "Accent color", "color"], ["announce", "Announcement bar text (empty = hidden)"], ["heroTitle", "Homepage banner title"], ["heroSub", "Homepage banner subtitle"], ["heroImg", "Homepage banner image URL (https)"], ["whatsapp", "WhatsApp number (e.g. 8801XXXXXXXXX)"], ["shipInside", "Delivery inside Dhaka (৳)", "number"], ["shipOutside", "Delivery outside Dhaka (৳)", "number"], ["freeOver", "Free delivery over (৳, 0 = off)", "number"], ["codMax", "Max COD order (৳, 0 = no limit)", "number"], ["guest", "Allow guest checkout", "checkbox"], ["cod", "Cash on delivery", "checkbox"], ["bkashOn", "Accept bKash (manual TrxID)", "checkbox"], ["bkashNo", "bKash merchant number"], ["nagadOn", "Accept Nagad (manual TrxID)", "checkbox"], ["nagadNo", "Nagad merchant number"]];
async function settings() {
  const s = state.s, tr = (await F.getDoc(F.doc(db, "settings", "tr"))).data() || {};
  return `<h2>Settings</h2><form data-form=settings class=fm>${FIELDS.map(([k, l, ty]) => ty === "checkbox" ? `<label class=ck><input type=checkbox name=${k} ${s[k] ? "checked" : ""}> ${l}</label>` : `<label>${l}<input name=${k} type=${ty || "text"} value="${esc(s[k])}"></label>`).join("")}
  <label>Upload logo<input type=file id=logofile accept="image/*"></label>
  <label>Translations override (JSON, e.g. {"bn":{"add":"কার্টে দিন"},"en":{"add":"Add"}})<textarea name=tr rows=4>${esc(JSON.stringify(tr))}</textarea></label><button class=btn>Save settings</button></form>
  <h3>Data</h3><p><button class=btn data-act=demo>Load demo data</button> <button class="btn red" data-act=demoreset>Remove demo data</button> <button class="btn alt" data-act=backup>Download backup (JSON)</button></p>`;
}
forms.settings = async f => {
  const d = {}, b = $("button:not([type=button])", f); b.disabled = true;
  try {
    for (const [k, , ty] of FIELDS) d[k] = ty === "checkbox" ? f[k].checked : ty === "number" ? +f[k].value || 0 : f[k].value.trim();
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
