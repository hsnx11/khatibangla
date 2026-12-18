import { ok, auth, db, A, F } from "./firebase.js";
import { state, $, esc, url, t, acts, forms, chg, view, cartSave } from "./util.js";

export const STAFF = ["super_admin", "admin", "manager"];
const DEF = { name: "KhatiBangla", tagline: "খাঁটি পণ্য, খাঁটি বিশ্বাস", primary: "#1b8a3d", accent: "#ff7a00", logo: "", whatsapp: "", announce: "", heroTitle: "খাঁটি পণ্য, খাঁটি বিশ্বাস", heroSub: "সারা বাংলাদেশে ক্যাশ অন ডেলিভারি", heroImg: "", shipInside: 60, shipOutside: 120, freeOver: 1500, codMax: 0, guest: true, cod: true, bkashOn: false, bkashNo: "", nagadOn: false, nagadNo: "" };
const hex = c => /^#[0-9a-f]{3,8}$/i.test(c);

export function theme() {
  const s = state.s, r = document.documentElement;
  r.style.setProperty("--p", hex(s.primary) ? s.primary : DEF.primary);
  r.style.setProperty("--a", hex(s.accent) ? s.accent : DEF.accent);
  r.lang = state.lang; r.dataset.dark = localStorage.dark === "1" ? "1" : "";
  $("meta[name=theme-color]").content = hex(s.primary) ? s.primary : DEF.primary;
  if (url(s.logo)) $("link[rel=icon]").href = url(s.logo);
}

export function shell() {
  const s = state.s, staff = STAFF.includes(state.me?.role);
  $("#top").innerHTML = `${s.announce ? `<div class=ann>${esc(s.announce)}</div>` : ""}
  <header class=hd><a class=logo href="#/">${url(s.logo) ? `<img src="${url(s.logo)}" alt="" height=32>` : ""}<b>${esc(s.name)}</b></a>
  <form class=sf data-form=search role=search><input name=q type=search placeholder="${t("search")}" aria-label="${t("search")}" autocomplete=off><button aria-label="${t("search")}">🔍</button></form>
  <nav><button class=ic data-act=lang aria-label=Language>${state.lang === "bn" ? "EN" : "বাং"}</button><button class=ic data-act=dark aria-label="Dark mode">🌓</button>
  <a class=ic href="#/cart" aria-label="${t("cart")}">🛒<i id=cc>0</i></a>
  <a class=ic href="#/${state.me ? "account" : "login"}" aria-label="${t("account")}">👤</a>${staff ? `<a class=ic href="#/admin" aria-label=Admin>⚙️</a>` : ""}</nav></header>`;
  $("#foot").innerHTML = `<div class=ft><b>${esc(s.name)}</b><p>${esc(s.tagline)}</p><a href="#/track">${t("track")}</a> · <a href="#/orders">${t("orders")}</a>${s.whatsapp ? ` · <a rel=noopener href="https://wa.me/${esc(s.whatsapp.replace(/\D/g, ""))}">WhatsApp</a>` : ""}</div>`;
  cartSave();
}

async function route() {
  scrollTo(0, 0);
  const [p, q] = (location.hash.slice(1) || "/").split("?"), seg = p.split("/").filter(Boolean), qs = new URLSearchParams(q || "");
  view(`<div class=sk></div>`);
  try {
    if (seg[0] === "admin") return await (await import("./admin.js")).admin(seg, qs);
    const g = await import("./pages.js");
    const fn = { undefined: g.home, shop: g.shop, p: g.product, cart: g.cart, checkout: g.checkout, done: g.done, orders: g.orders, track: g.track, login: g.login, account: g.account }[seg[0]] || g.notFound;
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
  try {
    const [s, tr, c] = await Promise.all([F.getDoc(F.doc(db, "settings", "site")), F.getDoc(F.doc(db, "settings", "tr")), F.getDocs(F.collection(db, "categories"))]);
    state.s = { ...DEF, ...(s.data() || {}) }; state.tr = tr.data() || {};
    state.cats = c.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.order || 0) - (b.order || 0));
  } catch (e) { console.error(e); state.s = { ...DEF }; }
  theme(); addEventListener("hashchange", route);
  let key = null;
  A.onAuthStateChanged(auth, async u => {
    const k = u && !u.isAnonymous ? u.uid : "";
    state.user = u;
    if (k === key) return; // ignore anonymous guest-checkout sign-ins (don't re-render mid-checkout)
    key = k;
    state.me = k ? await ensureProfile(u).catch(e => (console.error(e), null)) : null;
    shell(); route();
  });
})();
