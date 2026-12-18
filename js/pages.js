// Customer storefront pages.
import { auth, db, A, F } from "./firebase.js";
import { state, $, esc, url, t, num, tk, pr, disc, img, ph, nm, ti, acts, forms, chg, toast, view, setMeta, sha, cartSave, addCart, catalog } from "./util.js";
import { BD } from "./bd.js";

const card = p => { const d = disc(p); return `<article class=card><a href="#/p/${esc(p.id)}"><div class=im><img loading=lazy decoding=async width=300 height=300 src="${img(p)}" alt="${esc(ti(p))}">${d ? `<em>-${num(d)}%</em>` : ""}${p.stock <= 0 ? `<u>${t("out")}</u>` : ""}</div><h3>${esc(ti(p))}</h3></a><div class=pr><b>${tk(pr(p))}</b>${d ? `<s>${tk(p.price)}</s>` : ""}</div><button class="btn sm" data-act=add data-id="${esc(p.id)}" ${p.stock <= 0 ? "disabled" : ""}>${t("add")}</button></article>`; };
const ts = p => p.createdAt?.seconds || 0;

export async function home() {
  const all = await catalog(), s = state.s;
  const sec = (k, l, q) => l.length ? `<section><div class=sh><h2>${t(k)}</h2>${q ? `<a href="#/shop?${q}">${t("all")} ›</a>` : ""}</div><div class=grid>${l.slice(0, 8).map(card).join("")}</div></section>` : "";
  view(`<div class=hero>${url(s.heroImg) ? `<img class=bg src="${url(s.heroImg)}" alt="">` : ""}<div><h1>${esc(s.heroTitle)}</h1><p>${esc(s.heroSub)}</p><a class="btn alt" href="#/shop">${t("shop")}</a></div></div>
  <div class=cats>${state.cats.map(c => `<a href="#/shop?cat=${esc(c.id)}"><span>${esc(c.icon || "🛍️")}</span>${esc(nm(c))}</a>`).join("")}</div>
  ${sec("featured", all.filter(p => p.featured))}${sec("newArrivals", [...all].sort((a, b) => ts(b) - ts(a)), "sort=new")}${sec("bestSellers", [...all].sort((a, b) => (b.sold || 0) - (a.sold || 0)), "sort=pop")}${sec("under499", all.filter(p => pr(p) <= 499 && p.stock > 0), "max=499")}
  ${all.length ? "" : `<div class=empty><p>${t("notFound")}</p></div>`}`);
  setMeta("", s.tagline, { "@context": "https://schema.org", "@type": "Organization", name: s.name, url: location.origin + location.pathname });
}

let PL = [], PN = 0;
acts.more = () => { $("#g").insertAdjacentHTML("beforeend", PL.slice(PN, PN + 24).map(card).join("")); PN += 24; $("#more").hidden = PN >= PL.length; };
export async function shop(_, qs) {
  const all = await catalog(), g = k => qs.get(k) || "", q = g("q").toLowerCase().trim(), cat = g("cat"), mn = +g("min") || 0, mx = +g("max") || 1e9, so = g("sort") || "rel", st = g("stock");
  const l = all.filter(p => (!cat || p.category === cat) && pr(p) >= mn && pr(p) <= mx && (!st || p.stock > 0) && (!q || q.split(/\s+/).every(w => `${p.title} ${p.titleBn || ""} ${(p.tags || []).join(" ")} ${p.sku || ""}`.toLowerCase().includes(w))));
  const S = { new: (a, b) => ts(b) - ts(a), pop: (a, b) => (b.sold || 0) - (a.sold || 0), lo: (a, b) => pr(a) - pr(b), hi: (a, b) => pr(b) - pr(a) };
  if (S[so]) l.sort(S[so]);
  const sel = (a, b) => a === b ? "selected" : "";
  view(`<form data-form=filter class=flt><input name=q type=search value="${esc(g("q"))}" placeholder="${t("search")}"><select name=cat aria-label="${t("cats")}"><option value="">${t("cats")}</option>${state.cats.map(c => `<option value="${esc(c.id)}" ${sel(cat, c.id)}>${esc(nm(c))}</option>`).join("")}</select>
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
  ${p.sku ? `<small>SKU: ${esc(p.sku)}</small>` : ""}
  ${p.stock > 0 ? `<label class=ck>${t("qty")} <input id=qty type=number min=1 max=${max} value=1 style="width:80px"></label>
  <div class=bar><button class=btn data-act=add2 data-id="${esc(p.id)}" data-max=${p.stock}>${t("add")}</button><button class="btn alt" data-act=buy data-id="${esc(p.id)}" data-max=${p.stock}>${t("buy")}</button></div>` : ""}
  ${wa ? `<p><a class="btn sm" rel=noopener target=_blank href="https://wa.me/${wa}?text=${encodeURIComponent(ti(p) + " " + location.href)}">💬 ${t("wa")}</a></p>` : ""}
  <p>${t("share")}: <a rel=noopener target=_blank href="https://wa.me/?text=${link}">WhatsApp</a> · <a rel=noopener target=_blank href="https://www.facebook.com/sharer/sharer.php?u=${link}">Facebook</a> · <a href="#" data-act=copy onclick="return false">Link</a></p>
  <p>${esc(p.desc).replace(/\n/g, "<br>")}</p></div></div>
  ${rel.length ? `<div class=sh><h2>${t("related")}</h2></div><div class=grid>${rel.map(card).join("")}</div>` : ""}`);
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
chg.div = el => { $("#dist").innerHTML = BD[el.value].map(d => `<option>${esc(d)}</option>`).join(""); calc(); };
chg.dist = calc;
chg.pay = el => { const man = el.value !== "cod"; $("#man").hidden = !man; $("#trx").required = man; $("#snd").required = man; $("#mn").textContent = man ? `${t("sendTo")}: ${el.dataset.no} (${el.dataset.l})` : ""; };

export async function checkout() {
  const L = await lines(); state.cart = L.map(x => x.i); cartSave();
  if (!L.length) { location.hash = "/cart"; return; }
  if (!state.s.guest && !state.me) { location.hash = "/login?next=/checkout"; return; }
  const s = state.s, me = state.me || {}, divs = Object.keys(BD);
  SUB = L.reduce((a, { i, p }) => a + pr(p) * i.q, 0);
  const pays = [["cod", t("cod"), s.cod, ""], ["bkash", "bKash", s.bkashOn, s.bkashNo], ["nagad", "Nagad", s.nagadOn, s.nagadNo]].filter(x => x[2]);
  view(`<h1>${t("checkout")}</h1><form data-form=order class=fm>
  <label>${t("name")}<input name=name required maxlength=80 value="${esc(me.name)}" autocomplete=name></label>
  <label>${t("phone")}<input name=phone required inputmode=tel pattern="01[3-9][0-9]{8}" maxlength=11 placeholder=01XXXXXXXXX value="${esc(me.phone)}" autocomplete=tel></label>
  <div class=two><label>${t("division")}<select name=division data-chg=div required>${divs.map(d => `<option>${d}</option>`).join("")}</select></label><label>${t("district")}<select name=district id=dist data-chg=dist required>${BD[divs[0]].map(d => `<option>${esc(d)}</option>`).join("")}</select></label></div>
  <label>${t("area")}<input name=area required maxlength=80></label>
  <label>${t("address")}<textarea name=line required maxlength=250 rows=3></textarea></label>
  <fieldset><legend>${t("pay")}</legend>${pays.map((x, k) => `<label class=ck><input type=radio name=pay value=${x[0]} data-chg=pay data-no="${esc(x[3])}" data-l=${x[1]} ${k ? "" : "checked"}> ${x[1]}</label>`).join("") || "—"}
  <div id=man hidden><p id=mn></p><label>${t("trx")}<input name=trx id=trx maxlength=30></label><label>${t("sender")}<input name=sender id=snd inputmode=tel maxlength=11></label></div></fieldset>
  <label>${t("note")}<input name=note maxlength=200></label><div id=sum></div><button class=btn type=submit>${t("place")}</button></form>`);
  calc(); const r = $("[name=pay]:checked"); if (r) chg.pay(r);
}

forms.order = async f => {
  const d = Object.fromEntries(new FormData(f)), s = state.s, btn = $("button[type=submit]", f), bd = /^01[3-9]\d{8}$/;
  if (!bd.test(d.phone)) return toast(t("badPhone"));
  if (d.pay !== "cod" && (!(d.trx || "").trim() || !bd.test(d.sender || ""))) return toast(t("payInfo"));
  btn.disabled = true; // blocks accidental double-submit
  try {
    if (!auth.currentUser) await A.signInAnonymously(auth);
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
export function account() {
  if (!state.me) { location.hash = "/login"; return; }
  const m = state.me;
  view(`<h1>${t("account")}</h1><p>${esc(m.email)} <span class=badge>${esc(m.role)}</span></p><form data-form=profile class=fm><label>${t("name")}<input name=name maxlength=80 value="${esc(m.name)}"></label><label>${t("phone")}<input name=phone maxlength=11 inputmode=tel value="${esc(m.phone)}"></label><button class=btn>${t("save")}</button></form><p><a class=btn href="#/orders">${t("orders")}</a> <button class="btn red" data-act=logout>${t("logout")}</button></p>`);
}

export function notFound() { view(`<div class=empty><h1>404</h1><p>${t("notFound")}</p><a class=btn href="#/">${t("shop")}</a></div>`); }
