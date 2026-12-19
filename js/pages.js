// Customer storefront pages.
import { auth, db, A, F, FN, fn } from "./firebase.js";
import { state, $, esc, url, t, num, tk, pr, disc, img, ph, nm, ti, acts, forms, chg, toast, view, setMeta, sha, cartSave, addCart, catalog, call, upload } from "./util.js";
import { BD } from "./bd.js";

const card = p => cardx(p);
const cardx = (p, bar) => { const d = disc(p); return `<article class=card><a href="#/p/${esc(p.id)}"><div class=im><img loading=lazy decoding=async width=300 height=300 src="${img(p)}" alt="${esc(ti(p))}">${d ? `<em>-${num(d)}%</em>` : ""}${p.stock <= 0 ? `<u>${t("out")}</u>` : ""}</div><h3>${esc(ti(p))}</h3></a><div class=pr><b>${tk(pr(p))}</b>${d ? `<s>${tk(p.price)}</s>` : ""}</div>${bar ? `<div class=fs title="sold"><div style="width:${Math.min(100, Math.round((p.sold || 0) / (((p.sold || 0) + p.stock) || 1) * 100))}%"></div></div>` : ""}<button class="btn sm" data-act=add data-id="${esc(p.id)}" ${p.stock <= 0 ? "disabled" : ""}>${t("add")}</button></article>`; };
const ts = p => p.createdAt?.seconds || 0;

// ---- Homepage builder renderer: sections come from Firestore settings/home (Admin → Homepage). ----
export const DEFHOME = [{ type: "hero" }, { type: "cats" }, { type: "products", title: "featured", src: "featured" }, { type: "products", title: "newArrivals", src: "new" }, { type: "products", title: "bestSellers", src: "best" }, { type: "products", title: "under499", src: "price", value: 499 }];
const lns = s => String(s || "").split("\n").map(x => x.trim()).filter(Boolean);
const safeLink = l => /^(https:\/\/|#)/.test(l || "") ? l : "#/shop";
const live = x => x.on !== false && (!x.from || Date.parse(x.from) <= Date.now()) && (!x.to || Date.parse(x.to) >= Date.now());
const pick = (all, x) => {
  let l = [...all];
  if (x.src === "featured") l = l.filter(p => p.featured); else if (x.src === "new") l.sort((a, b) => ts(b) - ts(a)); else if (x.src === "best") l.sort((a, b) => (b.sold || 0) - (a.sold || 0));
  else if (x.src === "price") l = l.filter(p => pr(p) <= +x.value && p.stock > 0); else if (x.src === "cat") l = l.filter(p => p.category === x.value); else if (x.src === "sale") l = l.filter(p => disc(p) > 0).sort((a, b) => disc(b) - disc(a));
  return l.slice(0, +x.limit || 8);
};
const pic = (i, m, alt = "", eager) => `<picture>${url(m) ? `<source media="(max-width:759px)" srcset="${url(m)}">` : ""}<img src="${url(i)}" alt="${esc(alt)}" loading=${eager ? "eager" : "lazy"}></picture>`;
const R = {
  hero: x => {
    const sl = lns(x.slides).map(l => l.split("|").map(v => v.trim())).filter(a => url(a[0])), s = state.s;
    return sl.length ? `<div class=sld>${sl.map(([i, m, l], k) => `<a href="${esc(safeLink(l))}">${pic(i, m, "", !k)}</a>`).join("")}</div>`
      : `<div class=hero>${url(s.heroImg) ? `<img class=bg src="${url(s.heroImg)}" alt="">` : ""}<div><h1>${esc(s.heroTitle)}</h1><p>${esc(s.heroSub)}</p><a class="btn alt" href="#/shop">${t("shop")}</a></div></div>`;
  },
  cats: () => `<div class=cats>${state.cats.map(c => `<a href="#/shop?cat=${esc(c.id)}"><span>${esc(c.icon || "🛍️")}</span>${esc(nm(c))}</a>`).join("")}</div>`,
  products: (x, all) => {
    if (x.until && Date.parse(x.until) < Date.now()) return ""; // flash sale ended → section hides itself
    const l = pick(all, x); if (!l.length) return "";
    return `<section><div class=sh><h2>${esc(t(x.title || "shop"))}</h2>${x.until ? `<span class=cd data-until="${esc(x.until)}"></span>` : ""}</div><div class=grid>${l.map(p => cardx(p, !!x.until)).join("")}</div></section>`;
  },
  banner: x => url(x.img) ? `<a class=bn href="${esc(safeLink(x.link))}">${pic(x.img, x.imgM, x.title)}</a>` : "",
  video: x => { const m = (x.url || "").match(/(?:v=|youtu\.be\/|embed\/)([\w-]{11})/); return m ? `<section><div class=sh><h2>${esc(t(x.title || ""))}</h2></div><iframe class=vid loading=lazy src="https://www.youtube-nocookie.com/embed/${m[1]}" title="${esc(x.title)}" allowfullscreen></iframe></section>` : ""; },
  testimonials: x => { const l = lns(x.items).map(v => v.split("|")); return l.length ? `<section><div class=sh><h2>${esc(t(x.title || ""))}</h2></div><div class=tm>${l.map(([n, tx]) => `<blockquote>“${esc(tx || "")}”<br><b>— ${esc(n)}</b></blockquote>`).join("")}</div></section>` : ""; },
  newsletter: x => `<section class=nl><h2>${esc(t(x.title || "Newsletter"))}</h2><form data-form=news><input name=email type=email required maxlength=120 placeholder="${t("email")}" aria-label="${t("email")}"><button class=btn>OK</button></form></section>`,
};
let CD;
const tick = () => document.querySelectorAll(".cd").forEach(e => { const ms = Date.parse(e.dataset.until) - Date.now(), p = n => String(n).padStart(2, "0"); e.textContent = ms > 0 ? `⏰ ${Math.floor(ms / 864e5)}d ${p(Math.floor(ms / 36e5) % 24)}:${p(Math.floor(ms / 6e4) % 60)}:${p(Math.floor(ms / 1e3) % 60)}` : ""; });
forms.news = async f => { try { if (!auth.currentUser) await A.signInAnonymously(auth); await F.addDoc(F.collection(db, "subscribers"), { email: f.email.value.trim(), at: F.serverTimestamp() }); f.reset(); toast(t("saved")); } catch { toast(t("err")); } };
export async function home() {
  const all = await catalog(), s = state.s, secs = (state.home?.sections?.length ? state.home.sections : DEFHOME).filter(live);
  view(secs.map(x => (R[x.type] || (() => ""))(x, all)).join("") || `<div class=empty>${t("notFound")}</div>`);
  clearInterval(CD); CD = setInterval(tick, 1000); tick();
  setMeta("", s.tagline, { "@context": "https://schema.org", "@type": "Organization", name: s.name, url: location.origin + location.pathname });
}

export async function page(seg) {
  const sn = await F.getDoc(F.doc(db, "pages", seg[1] || "-"));
  if (!sn.exists()) return notFound();
  const p = sn.data(); view(`<h1>${esc(p.title)}</h1><div>${esc(p.body).replace(/\n/g, "<br>")}</div>`); setMeta(p.title, (p.body || "").slice(0, 150));
}

let PL = [], PN = 0;
acts.more = () => { $("#g").insertAdjacentHTML("beforeend", PL.slice(PN, PN + 24).map(card).join("")); PN += 24; $("#more").hidden = PN >= PL.length; };
export async function shop(_, qs) {
  const all = await catalog(), g = k => qs.get(k) || "", q = g("q").toLowerCase().trim(), cat = g("cat"), mn = +g("min") || 0, mx = +g("max") || 1e9, so = g("sort") || "rel", st = g("stock");
  const l = all.filter(p => (!cat || p.category === cat) && (!g("seller") || p.sellerId === g("seller")) && pr(p) >= mn && pr(p) <= mx && (!st || p.stock > 0) && (!q || q.split(/\s+/).every(w => `${p.title} ${p.titleBn || ""} ${(p.tags || []).join(" ")} ${p.sku || ""}`.toLowerCase().includes(w))));
  const S = { new: (a, b) => ts(b) - ts(a), pop: (a, b) => (b.sold || 0) - (a.sold || 0), lo: (a, b) => pr(a) - pr(b), hi: (a, b) => pr(b) - pr(a) };
  if (S[so]) l.sort(S[so]);
  const sel = (a, b) => a === b ? "selected" : "", sh = g("seller") ? (await F.getDoc(F.doc(db, "sellers", g("seller")))).data() : null;
  view(`${sh ? `<h1>🏬 ${esc(sh.shop)}</h1><p>${esc(sh.about)}</p>` : ""}<form data-form=filter class=flt><input type=hidden name=seller value="${esc(g("seller"))}"><input name=q type=search value="${esc(g("q"))}" placeholder="${t("search")}"><select name=cat aria-label="${t("cats")}"><option value="">${t("cats")}</option>${state.cats.map(c => `<option value="${esc(c.id)}" ${sel(cat, c.id)}>${esc(nm(c))}</option>`).join("")}</select>
  <input name=min type=number min=0 placeholder="${t("min")}" value="${mn || ""}"><input name=max type=number min=0 placeholder="${t("max")}" value="${mx < 1e9 ? mx : ""}">
  <select name=sort aria-label="${t("sort")}">${["rel", "new", "pop", "lo", "hi"].map(k => `<option value=${k} ${sel(so, k)}>${t(k)}</option>`).join("")}</select>
  <label class=ck><input type=checkbox name=stock value=1 ${st ? "checked" : ""}> ${t("stockOnly")}</label><button class=btn>${t("filter")}</button></form>
  <p>${num(l.length)} ✓</p><div class=grid id=g></div><button class="btn block" id=more hidden data-act=more>${t("more")}</button>`);
  setMeta(t("shop"), "");
  PL = l; PN = 0;
  if (l.length) acts.more(); else $("#g").innerHTML = `<div class=empty>${t("notFound")}</div>`;
}
forms.filter = f => { const p = new URLSearchParams(); for (const [k, v] of new FormData(f)) if (v) p.set(k, v); location.hash = "/shop?" + p; };

acts.add = async el => { const p = (await catalog()).find(x => x.id === el.dataset.id); if (p && p.stock > 0) addCart(p.id, 1, Math.min(p.stock, 20)); };
acts.thumb = el => { $("#main").src = el.src; };
acts.add2 = el => { const q = Math.max(1, +$("#qty").value | 0); addCart(el.dataset.id, q, Math.min(+el.dataset.max, 20)); };
acts.buy = el => { acts.add2(el); location.hash = "/checkout"; };
acts.copy = () => navigator.clipboard?.writeText(location.href).then(() => toast(t("copy")));

export async function product(seg) {
  const sn = await F.getDoc(F.doc(db, "products", seg[1] || "-"));
  if (!sn.exists()) return notFound();
  const p = { id: sn.id, ...sn.data() }, d = disc(p), imgs = (p.images || []).map(url).filter(Boolean), wa = (state.s.whatsapp || "").replace(/\D/g, "");
  if (!imgs.length) imgs.push(ph(p.emoji));
  const rel = (await catalog()).filter(x => x.category === p.category && x.id !== p.id).slice(0, 4);
  const link = encodeURIComponent(location.href), max = Math.min(p.stock, 20);
  view(`<div class=pd><div><img id=main class=main src="${imgs[0]}" alt="${esc(ti(p))}" width=600 height=600><div class=th>${imgs.length > 1 ? imgs.map(u => `<img loading=lazy src="${u}" alt="" data-act=thumb width=60 height=60>`).join("") : ""}</div></div>
  <div><h1>${esc(ti(p))}</h1><div class="pr big"><b>${tk(pr(p))}</b>${d ? `<s>${tk(p.price)}</s><em>-${num(d)}%</em>` : ""}</div>
  ${p.stock <= 0 ? `<p class=bad>${t("out")}</p>` : p.stock <= 5 ? `<p class=warn>${t("left").replace("{n}", num(p.stock))}</p>` : `<p class=good>${t("inStock")}</p>`}
  ${p.sku ? `<small>SKU: ${esc(p.sku)}</small>` : ""}${p.sellerId ? `<p>🏬 <a href="#/shop?seller=${esc(p.sellerId)}">${esc(p.sellerName || "Store")}</a></p>` : ""}
  ${p.stock > 0 ? `<label class=ck>${t("qty")} <input id=qty type=number min=1 max=${max} value=1 style="width:80px"></label>
  <div class=bar><button class=btn data-act=add2 data-id="${esc(p.id)}" data-max=${p.stock}>${t("add")}</button><button class="btn alt" data-act=buy data-id="${esc(p.id)}" data-max=${p.stock}>${t("buy")}</button></div>` : ""}
  ${wa ? `<p><a class="btn sm" rel=noopener target=_blank href="https://wa.me/${wa}?text=${encodeURIComponent(ti(p) + " " + location.href)}">💬 ${t("wa")}</a></p>` : ""}
  <p>${t("share")}: <a rel=noopener target=_blank href="https://wa.me/?text=${link}">WhatsApp</a> · <a rel=noopener target=_blank href="https://www.facebook.com/sharer/sharer.php?u=${link}">Facebook</a> · <a href="#" data-act=copy onclick="return false">Link</a></p>
  <p>${esc(p.desc).replace(/\n/g, "<br>")}</p></div></div>
  ${rel.length ? `<div class=sh><h2>${t("related")}</h2></div><div class=grid>${rel.map(card).join("")}</div>` : ""}`);
  reviewsBox(p).catch(() => {});
  setMeta(ti(p), (p.desc || "").slice(0, 150), { "@context": "https://schema.org", "@type": "Product", name: p.title, image: imgs.filter(u => u.startsWith("https")), sku: p.sku || undefined, description: (p.desc || "").slice(0, 300), offers: { "@type": "Offer", priceCurrency: "BDT", price: pr(p), availability: p.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock" } });
}

const lines = async () => { const all = await catalog(); return state.cart.map(i => ({ i, p: all.find(p => p.id === i.id) })).filter(x => x.p); };
const redo = async () => { cartSave(); await cart(); };
acts.inc = async el => { const x = (await lines()).find(l => l.i.id === el.dataset.id); if (x) { x.i.q = Math.min(x.i.q + 1, x.p.stock, 20); redo(); } };
acts.dec = async el => { const i = state.cart.find(l => l.id === el.dataset.id); if (i && i.q > 1) i.q--; redo(); };
acts.rm = el => { state.cart = state.cart.filter(i => i.id !== el.dataset.id); redo(); };

export async function cart() {
  const L = await lines(); state.cart = L.map(x => x.i); cartSave();
  if (!L.length) return view(`<div class=empty><p>${t("cartEmpty")}</p><a class=btn href="#/shop">${t("shop")}</a></div>`);
  const sub = L.reduce((a, { i, p }) => a + pr(p) * i.q, 0), fo = +state.s.freeOver || 0;
  view(`<h1>${t("cart")}</h1>${L.map(({ i, p }) => `<div class=ln><img src="${img(p)}" alt="" width=64 height=64><div><a href="#/p/${esc(p.id)}">${esc(ti(p))}</a><b>${tk(pr(p))}</b></div><div class=q><button data-act=dec data-id="${esc(p.id)}" aria-label="-">−</button><span>${num(i.q)}</span><button data-act=inc data-id="${esc(p.id)}" aria-label="+">+</button></div><button class=x data-act=rm data-id="${esc(p.id)}" aria-label="${t("remove")}">✕</button></div>`).join("")}
  ${fo ? `<div class=fs><div style="width:${Math.min(100, sub / fo * 100).toFixed(0)}%"></div></div><p>${sub >= fo ? t("freeShip") : t("freeLeft").replace("{n}", tk(fo - sub))}</p>` : ""}
  <div class=sum><span>${t("subtotal")}</span><b>${tk(sub)}</b></div><a class="btn block" href="#/checkout">${t("checkout")}</a>`);
}

let SUB = 0;
const shipFor = (dist, sub) => { const s = state.s, fo = +s.freeOver || 0; return fo && sub >= fo ? 0 : dist === "Dhaka" ? +s.shipInside : +s.shipOutside; };
const calc = () => { const f = $("form[data-form=order]"); if (!f) return; const sh = shipFor(f.district.value, SUB); $("#sum").innerHTML = `<div class=sum><span>${t("subtotal")}</span><span>${tk(SUB)}</span></div><div class=sum><span>${t("shipping")}</span><span>${sh ? tk(sh) : t("freeShip")}</span></div><div class=sum><b>${t("total")}</b><b>${tk(SUB + sh)}</b></div>`; };
chg.div = el => { $("#dist").innerHTML = BD[el.value].map(d => `<option>${esc(d)}</option>`).join(""); chg.dist(); };
const qpay = f => ({ items: state.cart.map(i => ({ id: i.id, q: i.q })), address: { district: f.district.value }, coupon: f.coupon?.value.trim() || "", useWallet: !!f.useWallet?.checked, points: +f.points?.value || 0 });
async function quote() {
  const f = $("form[data-form=order]"); if (!f) return;
  try {
    const r = await call("quote", qpay(f)), row = (l, v) => `<div class=sum><span>${l}</span><span>${v}</span></div>`;
    $("#sum").innerHTML = row(t("subtotal"), tk(r.sub)) + row(t("shipping"), r.shipping ? tk(r.shipping) : t("freeShip")) + (r.disc ? row(t("discount"), "−" + tk(r.disc)) : "") + (r.ptsValue ? row(t("points"), "−" + tk(r.ptsValue)) : "") + (r.walletUsed ? row(t("wallet"), "−" + tk(r.walletUsed)) : "") + `<div class=sum><b>${t("total")}</b><b>${tk(r.total)}</b></div>`;
  } catch (e) { toast(e.message); if (f.coupon) f.coupon.value = ""; calc(); }
}
acts.apply = quote;
chg.dist = () => state.s.serverOrders ? quote() : calc();
const WAL = [["bkash", "bKash"], ["nagad", "Nagad"], ["rocket", "Rocket"], ["upay", "Upay"]];
chg.pay = el => { const v = el.value, man = !["cod", "sslcz"].includes(v); $("#man").hidden = !man; $("#trx").required = man; $("#snd").required = WAL.some(w => w[0] === v); $("#snd").parentElement.hidden = v === "bank"; $("#mn").textContent = man ? (v === "bank" ? el.dataset.no : `${t("sendTo")}: ${el.dataset.no} (${el.dataset.l})`) : ""; };

export async function checkout() {
  const L = await lines(); state.cart = L.map(x => x.i); cartSave();
  if (!L.length) { location.hash = "/cart"; return; }
  if (!state.s.guest && !state.me) { location.hash = "/login?next=/checkout"; return; }
  const s = state.s, me = state.me || {}, divs = Object.keys(BD);
  SUB = L.reduce((a, { i, p }) => a + pr(p) * i.q, 0);
  const pays = [["cod", t("cod"), s.cod, ""], ...WAL.map(([k, l]) => [k, l, s[k + "On"], s[k + "No"]]), ["bank", "Bank transfer", s.bankOn, s.bankInfo], ["sslcz", "Pay online (bKash / Nagad / card)", s.sslczOn && s.serverOrders, ""]].filter(x => x[2]);
  const extra = s.serverOrders ? `<div class=rw><input name=coupon placeholder="${t("coupon")}" maxlength=30 autocomplete=off><button type=button class="btn sm" data-act=apply>${t("apply")}</button></div>${me.wallet > 0 ? `<label class=ck><input type=checkbox name=useWallet data-chg=dist> ${t("wallet")}: ${tk(me.wallet)}</label>` : ""}${me.points > 0 && +s.redeemValue > 0 ? `<label>${t("points")} (${num(me.points)} × ${tk(s.redeemValue)})<input name=points type=number min=0 max=${me.points | 0} data-chg=dist></label>` : ""}` : "";
  view(`<h1>${t("checkout")}</h1><form data-form=order class=fm>
  <label>${t("name")}<input name=name required maxlength=80 value="${esc(me.name)}" autocomplete=name></label>
  <label>${t("phone")}<input name=phone required inputmode=tel pattern="01[3-9][0-9]{8}" maxlength=11 placeholder=01XXXXXXXXX value="${esc(me.phone)}" autocomplete=tel></label>
  <div class=two><label>${t("division")}<select name=division data-chg=div required>${divs.map(d => `<option>${d}</option>`).join("")}</select></label><label>${t("district")}<select name=district id=dist data-chg=dist required>${BD[divs[0]].map(d => `<option>${esc(d)}</option>`).join("")}</select></label></div>
  <label>${t("area")}<input name=area required maxlength=80></label>
  <label>${t("address")}<textarea name=line required maxlength=250 rows=3></textarea></label>
  <fieldset><legend>${t("pay")}</legend>${pays.map((x, k) => `<label class=ck><input type=radio name=pay value=${x[0]} data-chg=pay data-no="${esc(x[3])}" data-l="${esc(x[1])}" ${k ? "" : "checked"}> ${x[1]}</label>`).join("") || "—"}
  <div id=man hidden><p id=mn></p><label>${t("trx")}<input name=trx id=trx maxlength=30></label><label>${t("sender")}<input name=sender id=snd inputmode=tel maxlength=11></label></div></fieldset>
  ${extra}<label>${t("note")}<input name=note maxlength=200></label><div id=sum></div><button class=btn type=submit>${t("place")}</button></form>`);
  chg.dist(); const r = $("[name=pay]:checked"); if (r) chg.pay(r);
}

forms.order = async f => {
  const d = Object.fromEntries(new FormData(f)), s = state.s, btn = $("button[type=submit]", f), bd = /^01[3-9]\d{8}$/;
  if (!bd.test(d.phone)) return toast(t("badPhone"));
  const wal = WAL.some(w => w[0] === d.pay), man = !["cod", "sslcz"].includes(d.pay);
  if (man && (!(d.trx || "").trim() || (wal && !bd.test(d.sender || "")))) return toast(t("payInfo")); 
  btn.disabled = true; // blocks accidental double-submit
  try {
    if (!auth.currentUser) await A.signInAnonymously(auth);
    if (s.serverOrders) { // Phase 2: Cloud Function recalculates prices, shipping, stock and (optionally) opens the SSLCommerz page.
      const r = await FN.httpsCallable(fn, "placeOrder")({ items: state.cart.map(i => ({ id: i.id, q: i.q })), name: d.name, phone: d.phone, address: { division: d.division, district: d.district, area: d.area, line: d.line }, pay: { method: d.pay, trx: d.trx || "", sender: d.sender || "" }, note: d.note || "", coupon: (d.coupon || "").trim(), useWallet: !!d.useWallet, points: +d.points || 0 });
      state.cart = []; cartSave();
      if (r.data.gateway) { location.href = r.data.gateway; return; }
      location.hash = "/done/" + r.data.no; return;
    }
    const uid = auth.currentUser.uid, no = "KB" + Array.from(crypto.getRandomValues(new Uint8Array(9)), b => (b % 36).toString(36)).join("").toUpperCase(), hp = await sha(d.phone);
    // One atomic transaction: re-read live prices + stock, decrement stock, create order + tracking doc.
    await F.runTransaction(db, async tx => {
      const snaps = await Promise.all(state.cart.map(i => tx.get(F.doc(db, "products", i.id)))); let sub = 0;
      const items = snaps.map((sn, k) => {
        const i = state.cart[k];
        if (!sn.exists()) throw Error(t("unavail"));
        const p = sn.data();
        if (p.status !== "published") throw Error(t("unavail"));
        if (p.stock < i.q) throw Error(`${ti(p)}: ${t("left").replace("{n}", num(p.stock))}`);
        sub += pr(p) * i.q;
        return { id: sn.id, title: p.title, titleBn: p.titleBn || "", price: pr(p), qty: i.q, image: /^https:/.test(p.images?.[0] || "") ? p.images[0] : "", emoji: p.emoji || "" };
      });
      const ship = shipFor(d.district, sub), total = sub + ship;
      if (d.pay === "cod" && +s.codMax > 0 && total > +s.codMax) throw Error(t("codMax"));
      snaps.forEach((sn, k) => tx.update(sn.ref, { stock: sn.data().stock - state.cart[k].q, sold: (sn.data().sold || 0) + state.cart[k].q }));
      tx.set(F.doc(db, "orders", no), { no, uid, name: d.name.trim(), phone: d.phone, address: { division: d.division, district: d.district, area: d.area.trim(), line: d.line.trim() }, items, subtotal: sub, shipping: ship, total, pay: { method: d.pay, trx: (d.trx || "").trim(), sender: d.sender || "", verified: false }, note: d.note || "", status: "pending", courier: "", consignment: "", timeline: [{ s: "pending", at: Date.now() }], createdAt: F.serverTimestamp() });
      tx.set(F.doc(db, "tracks", no), { ph: hp, status: "pending", timeline: [{ s: "pending", at: Date.now() }], courier: "", consignment: "" });
    });
    state.cart = []; cartSave(); location.hash = "/done/" + no;
  } catch (e) { console.error(e); toast(e.message || t("err")); btn.disabled = false; }
};

export const timeline = o => `<ol class=tl>${(o.timeline || []).map(x => `<li><b>${t("st_" + x.s)}</b> <small>${esc(new Date(x.at).toLocaleString())}</small></li>`).join("")}</ol>${o.courier ? `<p>${t("courier")}: <b>${esc(o.courier)}</b> ${esc(o.consignment)}</p>` : ""}`;

export function done(seg) {
  const no = seg[1] || "";
  view(`<div class=empty><h1>✅ ${t("placed")}</h1><p>${t("placedMsg")}</p><h2>${t("orderNo")}: ${esc(no)}</h2><a class=btn href="#/track">${t("track")}</a> <a class="btn alt" href="#/">${t("shop")}</a></div>`);
}

export async function orders() {
  if (!state.me) { location.hash = "/login?next=/orders"; return; }
  const s = await F.getDocs(F.query(F.collection(db, "orders"), F.where("uid", "==", state.user.uid), F.orderBy("createdAt", "desc"), F.limit(30)));
  view(`<h1>${t("orders")}</h1>` + (s.empty ? `<div class=empty>${t("noOrders")}</div>` : s.docs.map(d => { const o = d.data(); return `<div class=oc><div><b>${esc(o.no)}</b> <span class=badge>${t("st_" + o.status)}</span></div>${o.items.map(i => `<div>${esc(ti(i))} × ${num(i.qty)}</div>`).join("")}<b>${t("total")}: ${tk(o.total)}</b>${timeline(o)}</div>`; }).join("")));
}

forms.track = async f => {
  const no = f.no.value.trim().toUpperCase(), box = $("#tr");
  try {
    const sn = await F.getDoc(F.doc(db, "tracks", no.replace(/[^A-Z0-9]/g, "") || "-")), o = sn.data();
    box.innerHTML = o && o.ph === await sha(f.phone.value.trim()) ? `<p><b>${esc(no)}</b> <span class=badge>${t("st_" + o.status)}</span></p>${timeline(o)}` : `<div class=empty>${t("notFound")}</div>`;
  } catch { box.innerHTML = `<div class=empty>${t("notFound")}</div>`; }
};
export function track() {
  view(`<h1>${t("track")}</h1><form data-form=track class=fm><label>${t("orderNo")}<input name=no required maxlength=20 placeholder=KBXXXXXXXXX></label><label>${t("phone")}<input name=phone required inputmode=tel maxlength=11></label><button class=btn>${t("trackBtn")}</button></form><div id=tr></div>`);
}

let NEXT = "/";
const fail = e => toast((e.code || e.message || "").replace("auth/", "").replace(/-/g, " "));
forms.login = f => A.signInWithEmailAndPassword(auth, f.email.value, f.pass.value).catch(fail);
forms.register = async f => {
  try { state.pendingName = f.name.value.trim(); const c = await A.createUserWithEmailAndPassword(auth, f.email.value, f.pass.value); A.sendEmailVerification(c.user).catch(() => {}); } catch (e) { fail(e); }
};
acts.google = () => A.signInWithPopup(auth, new A.GoogleAuthProvider()).catch(fail);
acts.forgot = () => { const e = $("#le").value; if (!e) return toast(t("email")); A.sendPasswordResetEmail(auth, e).then(() => toast("✉️ " + e)).catch(fail); };
export function login(_, qs) {
  NEXT = /^\/[a-z]/i.test(qs.get("next") || "") ? qs.get("next") : "/";
  if (state.me) { location.hash = NEXT; return; }
  view(`<h1>${t("login")}</h1><form data-form=login class=fm><label>${t("email")}<input id=le name=email type=email required autocomplete=email></label><label>${t("pass")}<input name=pass type=password required minlength=6 autocomplete=current-password></label><button class=btn>${t("login")}</button><button type=button class="btn alt" data-act=google>${t("google")}</button><a href="#" data-act=forgot onclick="return false">${t("forgot")}</a></form>
  <details style="margin-top:16px"><summary><b>${t("register")}</b></summary><form data-form=register class=fm><label>${t("name")}<input name=name required maxlength=80></label><label>${t("email")}<input name=email type=email required></label><label>${t("pass")}<input name=pass type=password required minlength=6 autocomplete=new-password></label><button class=btn>${t("register")}</button></form></details>`);
}

forms.profile = async f => { try { await F.updateDoc(F.doc(db, "users", state.user.uid), { name: f.name.value.trim(), phone: f.phone.value.trim() }); Object.assign(state.me, { name: f.name.value.trim(), phone: f.phone.value.trim() }); toast(t("saved")); } catch (e) { toast(t("err")); } };
export async function account() {
  if (!state.me) { location.hash = "/login"; return; }
  if (state.s.serverOrders) state.me = (await F.getDoc(F.doc(db, "users", state.user.uid))).data() || state.me;
  const m = state.me;
  view(`<h1>${t("account")}</h1><p>${esc(m.email)} <span class=badge>${esc(m.role)}</span></p><form data-form=profile class=fm><label>${t("name")}<input name=name maxlength=80 value="${esc(m.name)}"></label><label>${t("phone")}<input name=phone maxlength=11 inputmode=tel value="${esc(m.phone)}"></label><button class=btn>${t("save")}</button></form><p><a class=btn href="#/orders">${t("orders")}</a> <button class="btn red" data-act=logout>${t("logout")}</button></p>`);
  if (state.s.serverOrders) await walletBox();
}

export function notFound() { view(`<div class=empty><h1>404</h1><p>${t("notFound")}</p><a class=btn href="#/">${t("shop")}</a></div>`); }

// ---- Wallet, points, referral, check-in, notifications (account page; needs server orders) ----
acts.checkin = () => call("checkin").then(r => toast("+" + r.points + " " + t("points"))).catch(e => toast(e.message));
acts.refcode = () => call("getRefCode").then(r => { $("#rc").textContent = location.origin + location.pathname + "?ref=" + r.code; }).catch(e => toast(e.message));
forms.topup = async f => { try { await F.addDoc(F.collection(db, "topups"), { uid: state.user.uid, amount: +f.amount.value, method: f.method.value, trx: f.trx.value.trim().slice(0, 30), status: "pending", at: F.serverTimestamp() }); f.reset(); toast(t("saved")); } catch (e) { toast(t("err")); } };
async function walletBox() {
  const uid = state.user.uid, m = state.me, q = (c, w) => F.getDocs(F.query(F.collection(db, c), F.where("uid", "==", w), F.orderBy("at", "desc"), F.limit(15)));
  const [lg, n1, n2] = await Promise.all([q("ledger", uid), q("notifications", uid), q("notifications", "all")]);
  const notes = [...n1.docs, ...n2.docs].map(d => d.data()).sort((a, b) => (b.at?.seconds || 0) - (a.at?.seconds || 0)).slice(0, 10), s = state.s;
  $("#app").insertAdjacentHTML("beforeend", `<h2>${t("wallet")}: ${tk(m.wallet || 0)}</h2><p>${t("points")}: <b>${num(m.points || 0)}</b> · <span class=badge>${esc(m.tier || "silver")}</span></p>
  <p>${+s.checkinPoints > 0 ? `<button class="btn sm" data-act=checkin>✅ Daily check-in (+${num(s.checkinPoints)})</button> ` : ""}<button class="btn sm alt" data-act=refcode>🎁 Invite friends</button></p><p id=rc></p>
  <details><summary><b>Add money to wallet</b></summary><form data-form=topup class=fm><label>Amount ৳<input name=amount type=number min=10 max=50000 required></label><label>Sent via<select name=method><option>bKash</option><option>Nagad</option><option>Rocket</option><option>Upay</option><option>Bank</option></select></label><label>TrxID<input name=trx required maxlength=30></label><button class=btn>Request top-up</button></form><small>Admin approves after checking the payment.</small></details>
  <h3>Notifications</h3>${notes.map(n => `<p><b>${esc(n.title)}</b> — ${esc(n.body)}</p>`).join("") || "<p>—</p>"}
  <h3>History</h3>${lg.docs.map(d => d.data()).map(l => `<div class=rw><span>${esc(l.note)}</span><b>${l.amount > 0 ? "+" : ""}${num(l.amount)} ${esc(l.kind)}</b></div>`).join("") || "<p>—</p>"}`);
}

// ---- Seller registration (multi-vendor) ----
export async function sell() {
  if (!state.s.multiVendor) return notFound();
  if (!state.me) { location.hash = "/login?next=/sell"; return; }
  const sn = await F.getDoc(F.doc(db, "sellers", state.user.uid));
  if (sn.exists()) { const x = sn.data(); return view(`<h1>🏬 ${esc(x.shop)}</h1><p><span class=badge>${esc(x.status)}</span></p>${x.status === "approved" ? `<a class=btn href="#/admin">Open seller dashboard</a>` : "<p>We are reviewing your application.</p>"}`); }
  view(`<h1>${t("sell")}</h1><form data-form=sell class=fm><label>Shop name<input name=shop required maxlength=60></label><label>Phone<input name=phone required maxlength=11 inputmode=tel></label><label>Address<input name=address required maxlength=200></label><label>About your shop<textarea name=about maxlength=500 rows=3></textarea></label><label>Payout account (bKash/Nagad number or bank details)<input name=payout required maxlength=120></label><label>NID / trade licence photo (private — only admins can see it)<input type=file name=kyc accept="image/*" required></label><button class=btn>Apply</button></form>`);
}
forms.sell = async f => {
  const b = $("button", f); b.disabled = true;
  try {
    const doc = await upload(f.kyc.files[0], "kyc", true), uid = state.user.uid, bt = F.writeBatch(db);
    bt.set(F.doc(db, "sellers", uid), { shop: f.shop.value.trim(), about: f.about.value.trim(), phone: f.phone.value.trim(), address: f.address.value.trim(), payout: f.payout.value.trim(), status: "pending", at: F.serverTimestamp() });
    bt.set(F.doc(db, "kyc", uid), { docs: [doc], at: F.serverTimestamp() });
    await bt.commit(); toast(t("saved")); sell();
  } catch (e) { toast(e.message); b.disabled = false; }
};

// ---- Reviews + Q&A (shown after moderation) ----
async function reviewsBox(p) {
  const q = c => F.getDocs(F.query(F.collection(db, c), F.where("productId", "==", p.id), F.where("status", "==", "approved"), F.limit(20)));
  const [rv, qs] = await Promise.all([q("reviews"), q("questions")]);
  if (!location.hash.includes("/p/" + p.id)) return; // user already navigated away
  const R = rv.docs.map(d => d.data()), avg = R.length ? R.reduce((a, x) => a + x.rating, 0) / R.length : 0, star = n => "★".repeat(n) + "☆".repeat(5 - n);
  $("#app").insertAdjacentHTML("beforeend", `<section><h2>Reviews ${R.length ? `<span class=stars>${star(Math.round(avg))}</span> ${num(avg.toFixed(1))} (${num(R.length)})` : ""}</h2>
  ${R.map(x => `<div class=rw style="display:block"><span class=stars>${star(x.rating)}</span> <b>${esc(x.name)}</b><br>${esc(x.text)}</div>`).join("") || "<p>—</p>"}
  ${state.me ? `<details><summary><b>Write a review</b></summary><form data-form=rev data-id="${esc(p.id)}" class=fm><label>Rating<select name=rating>${[5, 4, 3, 2, 1].map(n => `<option value=${n}>${star(n)}</option>`).join("")}</select></label><label>Your review<textarea name=text required maxlength=500 rows=3></textarea></label><button class=btn>Submit</button></form></details>` : `<p><a href="#/login?next=/p/${esc(p.id)}">${t("login")}</a></p>`}
  <h2>Questions & answers</h2>${qs.docs.map(d => d.data()).map(x => `<div class=rw style="display:block"><b>Q:</b> ${esc(x.q)}<br><b>A:</b> ${esc(x.a)}</div>`).join("") || "<p>—</p>"}
  ${state.me ? `<details><summary><b>Ask a question</b></summary><form data-form=qst data-id="${esc(p.id)}" class=fm><label>Your question<textarea name=q required maxlength=300 rows=2></textarea></label><button class=btn>Ask</button></form></details>` : ""}</section>`);
}
forms.rev = async f => { try { await F.addDoc(F.collection(db, "reviews"), { productId: f.dataset.id, uid: state.user.uid, name: (state.me.name || "Customer").slice(0, 40), rating: +f.rating.value, text: f.text.value.trim(), status: "pending", at: F.serverTimestamp() }); f.reset(); toast("Thanks! Your review will appear after approval."); } catch { toast(t("err")); } };
forms.qst = async f => { try { await F.addDoc(F.collection(db, "questions"), { productId: f.dataset.id, uid: state.user.uid, name: (state.me.name || "Customer").slice(0, 40), q: f.q.value.trim(), a: "", status: "pending", at: F.serverTimestamp() }); f.reset(); toast("Thanks! We will answer soon."); } catch { toast(t("err")); } };

// ---- Support tickets ----
export async function support(seg) {
  if (!state.me) { location.hash = "/login?next=/support"; return; }
  if (seg[1]) return ticket(seg[1]);
  const s = await F.getDocs(F.query(F.collection(db, "tickets"), F.where("uid", "==", state.user.uid), F.orderBy("updatedAt", "desc"), F.limit(30)));
  view(`<h1>Support</h1><form data-form=tnew class=fm><label>Subject<input name=subject required maxlength=120></label><label>Message (include your order number if it is about an order)<textarea name=text required maxlength=2000 rows=4></textarea></label><button class=btn>Open ticket</button></form>
  <h3>My tickets</h3>${s.docs.map(d => { const x = d.data(); return `<div class=rw><a href="#/support/${d.id}"><b>${esc(x.subject)}</b></a><span class=badge>${esc(x.status)}</span></div>`; }).join("") || "<p>—</p>"}`);
}
forms.tnew = async f => {
  const b = $("button", f); b.disabled = true;
  try {
    const tr = F.doc(F.collection(db, "tickets")), bt = F.writeBatch(db), now = F.serverTimestamp();
    bt.set(tr, { uid: state.user.uid, subject: f.subject.value.trim(), status: "open", at: now, updatedAt: now, lastBy: "user" });
    bt.set(F.doc(F.collection(tr, "replies")), { by: "user", text: f.text.value.trim(), at: now });
    await bt.commit(); location.hash = "/support/" + tr.id;
  } catch (e) { toast(t("err")); b.disabled = false; }
};
async function ticket(id) {
  const tr = await F.getDoc(F.doc(db, "tickets", id)); if (!tr.exists()) return notFound();
  const x = tr.data(), rp = await F.getDocs(F.query(F.collection(db, "tickets", id, "replies"), F.orderBy("at", "asc"), F.limit(100)));
  view(`<h1>${esc(x.subject)} <span class=badge>${esc(x.status)}</span></h1>${rp.docs.map(d => d.data()).map(r => `<div class="bb ${r.by === "staff" ? "agent" : "user"}" style="max-width:100%;margin-bottom:6px">${esc(r.text)}</div>`).join("")}
  ${x.status === "closed" ? "<p>This ticket is closed. Open a new one if you need more help.</p>" : `<form data-form=treply data-id="${esc(id)}" class=fm style="margin-top:10px"><textarea name=text required maxlength=2000 rows=3></textarea><button class=btn>Reply</button></form><button class="btn sm alt" data-act=tclose data-id="${esc(id)}">Close ticket</button>`}`);
}
forms.treply = async f => { try { const id = f.dataset.id, bt = F.writeBatch(db), now = F.serverTimestamp(); bt.set(F.doc(F.collection(db, "tickets", id, "replies")), { by: "user", text: f.text.value.trim(), at: now }); bt.update(F.doc(db, "tickets", id), { status: "open", updatedAt: now, lastBy: "user" }); await bt.commit(); ticket(id); } catch { toast(t("err")); } };
acts.tclose = async el => { await F.updateDoc(F.doc(db, "tickets", el.dataset.id), { status: "closed", updatedAt: F.serverTimestamp(), lastBy: "user" }).catch(() => {}); ticket(el.dataset.id); };
