import { config } from "../config.js";
import { db, F, FN, fn } from "./firebase.js";

export const state = { lang: localStorage.lang || "bn", s: {}, tr: {}, user: null, me: null, cats: [], cart: JSON.parse(localStorage.cart || "[]") };
export const acts = {}, forms = {}, chg = {};
export const $ = (q, r = document) => r.querySelector(q);
export const view = h => { $("#app").innerHTML = h; };
// Escape ALL user/admin-supplied text before putting it in HTML.
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const url = u => /^(https:\/\/|data:image\/)/.test(u || "") ? u : "";
const BN = "০১২৩৪৫৬৭৮৯";
export const num = n => state.lang === "bn" ? String(n).replace(/\d/g, d => BN[d]) : String(n);
export const tk = n => "৳" + num(Math.round(n).toLocaleString("en-US"));
export const pr = p => p.salePrice > 0 && p.salePrice < p.price ? p.salePrice : p.price;
export const disc = p => pr(p) < p.price ? Math.round(100 - pr(p) / p.price * 100) : 0;
export const ph = e => "data:image/svg+xml," + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 400'><rect width='400' height='400' fill='#e8f5e9'/><text x='200' y='245' font-size='140' text-anchor='middle'>${e || "🛍️"}</text></svg>`);
export const img = (p, i = 0) => url(p.images?.[i]) || ph(p.emoji);
export const nm = x => (state.lang === "bn" && x.nameBn) || x.name;
export const ti = x => (state.lang === "bn" && x.titleBn) || x.title;

const D = {
  en: { shop: "Shop", cart: "Cart", orders: "My orders", track: "Track order", login: "Login", logout: "Logout", account: "Account", search: "Search products…", add: "Add to cart", buy: "Buy now", out: "Out of stock", left: "Only {n} left", inStock: "In stock", cats: "Categories", featured: "Featured", newArrivals: "New arrivals", bestSellers: "Best sellers", under499: "Under ৳499", all: "See all", subtotal: "Subtotal", shipping: "Delivery charge", freeShip: "You get free delivery!", freeLeft: "Add {n} more for free delivery", total: "Total", checkout: "Checkout", place: "Place order", name: "Full name", phone: "Mobile number", email: "Email", pass: "Password", division: "Division", district: "District", area: "Upazila / area", address: "Full address", pay: "Payment", cod: "Cash on delivery", trx: "Transaction ID (TrxID)", sender: "Number you sent from", sendTo: "Send money to", note: "Note (optional)", cartEmpty: "Your cart is empty", remove: "Remove", qty: "Quantity", more: "Show more", orderNo: "Order number", notFound: "Nothing found", register: "Create account", google: "Continue with Google", forgot: "Forgot password?", related: "Related products", sort: "Sort", rel: "Relevance", new: "Newest", pop: "Popular", lo: "Price: low to high", hi: "Price: high to low", stockOnly: "In stock only", filter: "Filter", min: "Min ৳", max: "Max ৳", share: "Share", wa: "Order on WhatsApp", placed: "Order placed!", placedMsg: "Save your order number to track it.", err: "Something went wrong. Please try again.", added: "Added to cart", badPhone: "Enter a valid mobile number (01XXXXXXXXX)", payInfo: "Enter the TrxID and the sender number", unavail: "This product is no longer available", codMax: "Cash on delivery is not available for this amount", noOrders: "No orders yet", trackBtn: "Track", courier: "Courier", copy: "Link copied", save: "Save changes", saved: "Saved", sell: "Become a seller", coupon: "Coupon code", apply: "Apply", wallet: "Wallet", points: "Points", discount: "Discount", st_pending: "Pending", st_confirmed: "Confirmed", st_packed: "Packed", st_handed: "Handed to courier", st_shipped: "Shipped", st_out: "Out for delivery", st_delivered: "Delivered", st_cancelled: "Cancelled", st_returned: "Returned", st_refunded: "Refunded" },
  bn: { shop: "কেনাকাটা", cart: "কার্ট", orders: "আমার অর্ডার", track: "অর্ডার ট্র্যাক", login: "লগইন", logout: "লগআউট", account: "অ্যাকাউন্ট", search: "পণ্য খুঁজুন…", add: "কার্টে নিন", buy: "এখনই কিনুন", out: "স্টক নেই", left: "মাত্র {n}টি আছে", inStock: "স্টকে আছে", cats: "ক্যাটাগরি", featured: "বিশেষ পণ্য", newArrivals: "নতুন পণ্য", bestSellers: "সেরা বিক্রিত", under499: "৪৯৯ টাকার মধ্যে", all: "সব দেখুন", subtotal: "সাবটোটাল", shipping: "ডেলিভারি চার্জ", freeShip: "আপনি ফ্রি ডেলিভারি পাচ্ছেন!", freeLeft: "ফ্রি ডেলিভারির জন্য আরও {n} যোগ করুন", total: "সর্বমোট", checkout: "চেকআউট", place: "অর্ডার করুন", name: "পুরো নাম", phone: "মোবাইল নম্বর", email: "ইমেইল", pass: "পাসওয়ার্ড", division: "বিভাগ", district: "জেলা", area: "উপজেলা / এলাকা", address: "বিস্তারিত ঠিকানা", pay: "পেমেন্ট", cod: "ক্যাশ অন ডেলিভারি", trx: "ট্রানজেকশন আইডি (TrxID)", sender: "যে নম্বর থেকে পাঠিয়েছেন", sendTo: "এই নম্বরে সেন্ড মানি করুন", note: "নোট (ঐচ্ছিক)", cartEmpty: "আপনার কার্ট খালি", remove: "মুছুন", qty: "পরিমাণ", more: "আরও দেখুন", orderNo: "অর্ডার নম্বর", notFound: "কিছু পাওয়া যায়নি", register: "নতুন অ্যাকাউন্ট", google: "Google দিয়ে চালিয়ে যান", forgot: "পাসওয়ার্ড ভুলে গেছেন?", related: "সম্পর্কিত পণ্য", sort: "সাজান", rel: "প্রাসঙ্গিক", new: "নতুন", pop: "জনপ্রিয়", lo: "দাম: কম থেকে বেশি", hi: "দাম: বেশি থেকে কম", stockOnly: "শুধু স্টকে আছে", filter: "ফিল্টার", min: "সর্বনিম্ন ৳", max: "সর্বোচ্চ ৳", share: "শেয়ার", wa: "হোয়াটসঅ্যাপে অর্ডার", placed: "অর্ডার সম্পন্ন!", placedMsg: "ট্র্যাক করতে অর্ডার নম্বরটি সংরক্ষণ করুন।", err: "কিছু ভুল হয়েছে, আবার চেষ্টা করুন", added: "কার্টে যোগ হয়েছে", badPhone: "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)", payInfo: "TrxID ও প্রেরকের নম্বর দিন", unavail: "পণ্যটি এখন পাওয়া যাচ্ছে না", codMax: "এই অঙ্কে ক্যাশ অন ডেলিভারি প্রযোজ্য নয়", noOrders: "এখনো কোনো অর্ডার নেই", trackBtn: "ট্র্যাক করুন", courier: "কুরিয়ার", copy: "লিংক কপি হয়েছে", save: "সংরক্ষণ করুন", saved: "সংরক্ষিত", sell: "বিক্রেতা হোন", coupon: "কুপন কোড", apply: "প্রয়োগ", wallet: "ওয়ালেট", points: "পয়েন্ট", discount: "ছাড়", st_pending: "পেন্ডিং", st_confirmed: "কনফার্মড", st_packed: "প্যাকড", st_handed: "কুরিয়ারে হস্তান্তর", st_shipped: "শিপড", st_out: "ডেলিভারির পথে", st_delivered: "ডেলিভারড", st_cancelled: "বাতিল", st_returned: "ফেরত", st_refunded: "রিফান্ড" },
};
// Admin can override any text via Settings → Translations (JSON stored in settings/tr).
export const t = k => state.tr[state.lang]?.[k] ?? D[state.lang][k] ?? D.en[k] ?? k;

export const toast = m => { const e = document.createElement("div"); e.className = "toast"; e.setAttribute("role", "status"); e.textContent = m; document.body.append(e); setTimeout(() => e.remove(), 3200); };
export const sha = async s => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, "0")).join("");

export function setMeta(title, desc = "", ld) {
  document.title = title ? `${title} | ${state.s.name}` : `${state.s.name} — ${state.s.tagline}`;
  $("meta[name=description]").content = desc || state.s.tagline || "";
  let s = $("#ld");
  if (!ld) return s?.remove();
  if (!s) { s = document.createElement("script"); s.id = "ld"; s.type = "application/ld+json"; document.head.append(s); }
  s.textContent = JSON.stringify(ld);
}

export const cartSave = () => { localStorage.cart = JSON.stringify(state.cart); const c = $("#cc"); if (c) c.textContent = num(state.cart.reduce((a, i) => a + i.q, 0)); };
export const addCart = (id, q = 1, max = 20) => { const i = state.cart.find(x => x.id === id); i ? i.q = Math.min(max, i.q + q) : state.cart.push({ id, q: Math.min(max, q) }); cartSave(); toast(t("added")); };

// Published catalog is fetched once per visit (1 query) and searched/filtered in the browser.
let cat = null;
export const resetCatalog = () => (cat = null);
export async function catalog() {
  if (cat) return cat;
  const s = await F.getDocs(F.query(F.collection(db, "products"), F.where("status", "==", "published"), F.limit(300)));
  return (cat = s.docs.map(d => ({ id: d.id, ...d.data() })));
}

// Resize + convert to WebP in the browser before upload (saves data on slow networks).
async function compress(file, max, q) {
  const b = await createImageBitmap(file), r = Math.min(1, max / Math.max(b.width, b.height)), c = document.createElement("canvas");
  c.width = Math.round(b.width * r); c.height = Math.round(b.height * r);
  c.getContext("2d").drawImage(b, 0, 0, c.width, c.height);
  return new Promise(res => c.toBlob(res, "image/webp", q));
}
export async function upload(file, folder, inline) { // inline=true forces private data-URL storage (used for KYC)
  if (config.useStorage && !inline) {
    const [{ getStorage, ref, uploadBytes, getDownloadURL }, { app }] = await Promise.all([import("https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js"), import("./firebase.js")]);
    const r = ref(getStorage(app), `public/${folder}/${Date.now()}.webp`);
    await uploadBytes(r, await compress(file, 1200, .82), { contentType: "image/webp" });
    return getDownloadURL(r);
  }
  const blob = await compress(file, 640, .7);
  return new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });
}

// Audit trail: who did what, when (visible to admins in Admin → Activity).
export const log = (a, d = "") => F.addDoc(F.collection(db, "logs"), { a, d: String(d).slice(0, 200), by: state.user?.uid || "", name: state.me?.name || state.me?.email || "", at: F.serverTimestamp() }).catch(() => {});

export const call = (n, d) => FN.httpsCallable(fn, n)(d).then(r => r.data);
