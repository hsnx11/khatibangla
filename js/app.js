import { ok, auth, db, A, F } from "./firebase.js";
import { state, $, esc, url, t, acts, forms, chg, view, cartSave, call } from "./util.js";

export const STAFF = ["super_admin", "admin", "manager"];
const DEF = { name: "KhatiBangla", tagline: "খাঁটি পণ্য, খাঁটি বিশ্বাস", primary: "#1b8a3d", accent: "#ff7a00", logo: "", whatsapp: "", announce: "", heroTitle: "খাঁটি পণ্য, খাঁটি বিশ্বাস", heroSub: "সারা বাংলাদেশে ক্যাশ অন ডেলিভারি", heroImg: "", shipInside: 60, shipOutside: 120, freeOver: 1500, codMax: 0, guest: true, cod: true, bkashOn: false, bkashNo: "", nagadOn: false, nagadNo: "", font: "Hind Siliguri", radius: 12, cookieText: "আমরা আপনার অভিজ্ঞতা উন্নত করতে কুকি ব্যবহার করি।" };
const hex = c => /^#[0-9a-f]{3,8}$/i.test(c);

export function theme() {
  const s = state.s, r = document.documentElement;
  r.style.setProperty("--p", hex(s.primary) ? s.primary : DEF.primary);
  r.style.setProperty("--a", hex(s.accent) ? s.accent : DEF.accent);
  const f = ["Hind Siliguri", "Noto Sans Bengali"].includes(s.font) ? s.font : DEF.font;
  r.style.setProperty("--font", `"${f}"`); r.style.setProperty("--r", Math.min(24, Math.max(0, +s.radius || 0)) + "px");
  if (f !== DEF.font && !$("#fnt")) document.head.insertAdjacentHTML("beforeend", `<link id=fnt rel=stylesheet href="https://fonts.googleapis.com/css2?family=${f.replace(/ /g, "+")}:wght@400;600;700&display=swap">`);
  r.lang = state.lang; r.dataset.dark = localStorage.dark === "1" ? "1" : "";
  $("meta[name=theme-color]").content = hex(s.primary) ? s.primary : DEF.primary;
  if (url(s.logo)) $("link[rel=icon]").href = url(s.logo);
}

export function shell() {
  const s = state.s, staff = STAFF.includes(state.me?.role) || ["seller", "support"].includes(state.me?.role);
  $("#top").innerHTML = `${s.announce ? `<div class=ann>${esc(s.announce)}</div>` : ""}
  <header class=hd><a class=logo href="#/">${url(s.logo) ? `<img src="${url(s.logo)}" alt="" height=32>` : ""}<b>${esc(s.name)}</b></a>
  <form class=sf data-form=search role=search><input name=q type=search placeholder="${t("search")}" aria-label="${t("search")}" autocomplete=off><button aria-label="${t("search")}">🔍</button></form>
  <nav><button class=ic data-act=lang aria-label=Language>${state.lang === "bn" ? "EN" : "বাং"}</button><button class=ic data-act=dark aria-label="Dark mode">🌓</button>
  <a class=ic href="#/cart" aria-label="${t("cart")}">🛒<i id=cc>0</i></a>
  <a class=ic href="#/${state.me ? "account" : "login"}" aria-label="${t("account")}">👤</a>${staff ? `<a class=ic href="#/admin" aria-label=Admin>⚙️</a>` : ""}</nav></header>`;
  const so = [["fb", "Facebook"], ["ig", "Instagram"], ["yt", "YouTube"], ["tt", "TikTok"]].filter(([k]) => /^https:\/\//.test(s[k] || "")).map(([k, l]) => `<a rel=noopener target=_blank href="${esc(s[k])}">${l}</a>`).join(" · "), wa = (s.whatsapp || "").replace(/\D/g, "");
  $("#foot").innerHTML = `<div class=ft><b>${esc(s.name)}</b><p>${esc(s.tagline)}</p><a href="#/track">${t("track")}</a> · <a href="#/orders">${t("orders")}</a> · <a href="#/support">Support</a>${s.multiVendor ? ` · <a href="#/sell">${t("sell")}</a>` : ""}${(state.pages || []).map(p => ` · <a href="#/page/${esc(p.id)}">${esc(p.title)}</a>`).join("")}${so ? `<p>${so}</p>` : ""}</div>${s.waFloat && wa ? `<a class=wf rel=noopener target=_blank href="https://wa.me/${wa}" aria-label=WhatsApp>💬</a>` : ""}${localStorage.consent ? "" : `<div class=ckb role=dialog><span>${esc(s.cookieText)}</span><button class="btn sm" data-act=cookie data-v=1>OK</button><button class="btn sm alt" data-act=cookie data-v=0 aria-label=Decline>✕</button></div>`}`;
  cartSave();
}

async function route() {
  scrollTo(0, 0);
  const [p, q] = (location.hash.slice(1) || "/").split("?"), seg = p.split("/").filter(Boolean), qs = new URLSearchParams(q || "");
  view(`<div class=sk></div>`); loadTrackers(); trackView();
  if (state.s.maintenance && !STAFF.includes(state.me?.role) && !["login", "admin"].includes(seg[0])) return view(`<div class=empty><h1>🛠️</h1><p>${esc(state.s.maintMsg || "We will be back soon.")}</p></div>`);
  try {
    if (seg[0] === "admin") return await (await import("./admin.js")).admin(seg, qs);
    const g = await import("./pages.js");
    const fn = { undefined: g.home, shop: g.shop, p: g.product, cart: g.cart, checkout: g.checkout, done: g.done, orders: g.orders, page: g.page, sell: g.sell, support: g.support, track: g.track, login: g.login, account: g.account }[seg[0]] || g.notFound;
    await fn(seg, qs);
  } catch (e) { console.error(e); view(`<div class=empty><p>${t("err")}</p></div>`); }
}

// First real account to sign up becomes super_admin (enforced by firestore.rules, write-once marker).
async function ensureProfile(u) {
  const ref = F.doc(db, "users", u.uid);
  let s = await F.getDoc(ref);
  if (!s.exists()) {
    const first = !(await F.getDoc(F.doc(db, "meta", "bootstrap"))).exists(), b = F.writeBatch(db);
    if (first) b.set(F.doc(db, "meta", "bootstrap"), { uid: u.uid, at: F.serverTimestamp() });
    b.set(ref, { name: state.pendingName || u.displayName || "", email: u.email || "", phone: "", role: first ? "super_admin" : "customer", createdAt: F.serverTimestamp() });
    await b.commit(); s = await F.getDoc(ref);
  }
  return s.data();
}

// Analytics loads ONLY after the visitor accepts cookies; IDs come from Admin → Settings.
function loadTrackers() {
  const s = state.s; if (localStorage.consent !== "1" || window._kbt) return; window._kbt = 1;
  if (/^G-[A-Z0-9]{4,}$/.test(s.ga4 || "")) { const e = document.createElement("script"); e.async = 1; e.src = "https://www.googletagmanager.com/gtag/js?id=" + s.ga4; document.head.append(e); window.dataLayer = window.dataLayer || []; window.gtag = function () { dataLayer.push(arguments); }; gtag("js", new Date()); gtag("config", s.ga4, { send_page_view: false }); }
  if (/^\d{6,20}$/.test(s.pixel || "")) { (function (f, b, e, v, n, t, s) { if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); }; if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = "2.0"; n.queue = []; t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s); })(window, document, "script", "https://connect.facebook.net/en_US/fbevents.js"); fbq("init", s.pixel); }
}
const trackView = () => { window.gtag && gtag("event", "page_view", { page_location: location.href }); window.fbq && fbq("track", "PageView"); };
acts.cookie = el => { localStorage.consent = el.dataset.v; $(".ckb")?.remove(); loadTrackers(); trackView(); };
// Offer popup: once per visit, after 10s or on exit intent (desktop). Fully controlled from Settings.
function popup() {
  const s = state.s; if (!s.popupOn || sessionStorage.popped) return;
  const show = () => { if (sessionStorage.popped) return; sessionStorage.popped = 1; const l = /^(https:\/\/|#)/.test(s.popupLink || "") ? s.popupLink : "#/shop"; document.body.insertAdjacentHTML("beforeend", `<div class=pop id=pop role=dialog aria-modal=true><div>${url(s.popupImg) ? `<img src="${url(s.popupImg)}" alt="" width=300>` : ""}<h2>${esc(s.popupTitle)}</h2><p>${esc(s.popupText)}</p><a class=btn href="${esc(l)}" data-act=popclose>${esc(t("shop"))}</a> <button class="btn sm alt" data-act=popclose>✕</button></div></div>`); };
  setTimeout(show, 10000); document.addEventListener("mouseout", e => { if (e.clientY <= 0 && !e.relatedTarget) show(); });
}
acts.popclose = () => $("#pop")?.remove();
acts.lang = () => { state.lang = state.lang === "bn" ? "en" : "bn"; localStorage.lang = state.lang; theme(); shell(); route(); };
acts.dark = () => { localStorage.dark = localStorage.dark === "1" ? "0" : "1"; theme(); };
acts.logout = () => A.signOut(auth).then(() => { location.hash = "/"; });
forms.search = f => { location.hash = "/shop?q=" + encodeURIComponent(f.q.value.trim()); };
document.addEventListener("click", e => { const el = e.target.closest("[data-act]"); if (el && acts[el.dataset.act]) acts[el.dataset.act](el, e); });
document.addEventListener("change", e => { const f = chg[e.target.dataset.chg]; if (f) f(e.target); });
document.addEventListener("submit", e => { const n = e.target.dataset.form; if (n && forms[n]) { e.preventDefault(); forms[n](e.target); } });

(async function boot() {
  if (!ok) return view(`<div class=empty><h2>Setup needed</h2><p>Open <code>config.js</code> and paste your Firebase web-app keys (README step 2).</p></div>`);
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
  const rf = new URLSearchParams(location.search).get("ref"); if (rf && /^[A-Z0-9]{4,10}$/i.test(rf)) localStorage.ref = rf.toUpperCase();
  try {
    const [s, tr, c, h, pg] = await Promise.all([F.getDoc(F.doc(db, "settings", "site")), F.getDoc(F.doc(db, "settings", "tr")), F.getDocs(F.collection(db, "categories")), F.getDoc(F.doc(db, "settings", "home")), F.getDocs(F.collection(db, "pages"))]);
    state.home = h.data() || {}; state.pages = pg.docs.map(d => ({ id: d.id, title: d.data().title }));
    state.s = { ...DEF, ...(s.data() || {}) }; state.tr = tr.data() || {};
    state.cats = c.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.order || 0) - (b.order || 0));
  } catch (e) { console.error(e); state.s = { ...DEF }; }
  theme(); popup(); if (state.s.botOn) import("./bot.js").then(m => m.initBot()); addEventListener("hashchange", route);
  let key = null;
  A.onAuthStateChanged(auth, async u => {
    const k = u && !u.isAnonymous ? u.uid : "";
    state.user = u;
    if (k === key) return; // ignore anonymous guest-checkout sign-ins (don't re-render mid-checkout)
    key = k;
    state.me = k ? await ensureProfile(u).catch(e => (console.error(e), null)) : null;
    if (state.me && localStorage.ref) call("claimReferral", { code: localStorage.ref }).catch(() => {}).finally(() => localStorage.removeItem("ref"));
    shell(); route();
  });
})();
