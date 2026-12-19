// KhatiBot widget (lazy-loaded only when enabled in Settings). The AI key never reaches the browser:
// the browser sends the question + a small context (shop info, knowledge, products) to YOUR proxy (workers/ai-proxy).
import { config } from "../config.js";
import { auth, db, A, F } from "./firebase.js";
import { state, $, esc, tk, pr, img, ti, acts, forms, toast, catalog, addCart, sha } from "./util.js";

const L = (en, bn) => (state.lang === "bn" ? bn : en);
let uid = "", cref = null, msgs = [], mode = "bot", busy = false, started = false, lead = false, KB = null, CAT = [], unsub = [];
const mcol = () => F.collection(db, "chats", uid, "msgs");
const bub = (r, h) => `<div class="bb ${r}">${h}</div>`;

export function initBot() {
  const s = state.s; if (!s.botOn || $("#bot")) return;
  document.body.insertAdjacentHTML("beforeend", `<button id=botbtn class=botb data-act=botopen aria-label="Chat">${esc(s.botAvatar || "💬")}</button><section id=bot class=botw hidden aria-label="Chat"><header><b>${esc(s.botAvatar || "💬")} ${esc(s.botName || "KhatiBot")}</b><button data-act=botclose aria-label=Close>✕</button></header><div id=bm class=bm aria-live=polite></div><div id=bq class=bq></div><form class=bf data-form=botsend><input name=m maxlength=500 autocomplete=off placeholder="${L("Type your message…", "মেসেজ লিখুন…")}" aria-label=Message><button class=btn aria-label=Send>➤</button></form></section>`);
  if (/^#[0-9a-f]{3,8}$/i.test(s.botColor || "")) document.documentElement.style.setProperty("--bot", s.botColor);
}

const inHours = () => {
  const s = state.s; if (!s.botHoursFrom || !s.botHoursTo) return true; // no hours set = agents always available
  const d = new Date(Date.now() + 6 * 36e5), cur = d.getUTCHours() * 60 + d.getUTCMinutes(), tm = x => { const [h, m] = x.split(":"); return +h * 60 + (+m || 0); }, a = tm(s.botHoursFrom), b = tm(s.botHoursTo);
  return a <= b ? cur >= a && cur < b : cur >= a || cur < b;
};

function msgHtml(m, isLast) {
  const cards = (m.pids || []).map(id => CAT.find(p => p.id === id)).filter(Boolean).slice(0, 4).map(p => `<div class=bc><img src="${img(p)}" alt="" width=48 height=48><div><a href="#/p/${esc(p.id)}" data-act=botclose>${esc(ti(p))}</a><b>${tk(pr(p))}</b></div><button class="btn sm" data-act=botadd data-id="${esc(p.id)}" ${p.stock > 0 ? "" : "disabled"} aria-label="Add to cart">🛒</button></div>`).join("");
  const fb = m.role === "bot" ? `<div class=fbk><button data-act=botfb data-id="${esc(m.id)}" data-v=1 aria-label="Helpful" ${m.fb === 1 ? "disabled" : ""}>👍</button><button data-act=botfb data-id="${esc(m.id)}" data-v=-1 aria-label="Not helpful" ${m.fb === -1 ? "disabled" : ""}>👎</button></div>` : "";
  const ops = isLast && m.role === "bot" && m.flag && mode !== "human" ? `<div class=rw style="flex-wrap:wrap;border:0;padding:4px 0"><button class="btn sm" data-act=bothuman>👤 ${L("Talk to a human", "মানুষের সাথে কথা বলুন")}</button><button class="btn sm alt" data-act=botlead>📞 ${L("Leave my number", "আমার নম্বর রাখুন")}</button>${m.flag === "ticket" ? `<a class="btn sm" href="#/support" data-act=botclose>🎫 ${L("Open a ticket", "টিকিট খুলুন")}</a>` : ""}</div>` : "";
  return bub(m.role, `${m.role === "agent" ? "👤 " : ""}${esc(m.text).replace(/\n/g, "<br>")}${cards}${fb}${ops}`);
}
function draw() {
  const el = $("#bm"); if (!el) return; const s = state.s;
  el.innerHTML = (msgs.length ? "" : bub("bot", esc(s.botWelcome || L("Hi! I'm KhatiBot. Ask me about products, prices, delivery or your order.", "আসসালামু আলাইকুম! আমি খাঁটিবট। পণ্য, দাম, ডেলিভারি বা অর্ডার নিয়ে জিজ্ঞেস করুন।")))) + msgs.map((m, i) => msgHtml(m, i === msgs.length - 1)).join("") + (busy ? `<div class="bb bot">…</div>` : "")
    + (lead ? `<form data-form=botlead class=bf style="flex-wrap:wrap"><input name=name placeholder="${L("Your name", "আপনার নাম")}" required maxlength=80><input name=phone placeholder="01XXXXXXXXX" required maxlength=11 inputmode=tel><button class=btn>OK</button></form>` : "");
  $("#bq").innerHTML = msgs.length ? "" : (s.botQuick || "").split(",").map(x => x.trim()).filter(Boolean).slice(0, 4).map(q => `<button class="btn sm alt" data-act=botq data-q="${esc(q)}">${esc(q)}</button>`).join("");
  el.scrollTop = el.scrollHeight;
}

async function start() {
  if (started && auth.currentUser?.uid === uid) return; unsub.forEach(u => u()); unsub = []; msgs = []; started = true;
  try {
    if (!auth.currentUser) await A.signInAnonymously(auth);
    uid = auth.currentUser.uid; cref = F.doc(db, "chats", uid);
    if (!(await F.getDoc(cref)).exists()) await F.setDoc(cref, { uid, name: state.me?.name || "", phone: state.me?.phone || "", status: "bot", last: "", updatedAt: F.serverTimestamp(), needsHuman: false });
    CAT = await catalog();
    unsub.push(F.onSnapshot(cref, s => { mode = s.data()?.status || "bot"; }));
    unsub.push(F.onSnapshot(F.query(mcol(), F.orderBy("at", "desc"), F.limit(40)), s => { msgs = s.docs.map(d => ({ id: d.id, ...d.data() })).reverse(); draw(); }));
  } catch (e) { started = false; console.error(e); toast("Chat unavailable"); }
}
const addMsg = (role, text, extra = {}) => F.addDoc(mcol(), { role, text: String(text).slice(0, 1500), at: F.serverTimestamp(), ...extra });

async function loadKB() { if (!KB) KB = await F.getDocs(F.query(F.collection(db, "kb"), F.limit(100))).then(s => s.docs.map(d => d.data())).catch(() => []); return KB; }
async function orderInfo(m) {
  const no = (m.toUpperCase().match(/KB[A-Z0-9]{9,}/) || [])[0]; if (!no) return "";
  const ph = (m.match(/01[3-9]\d{8}/) || [])[0]; let o = null;
  if (state.me) { const sn = await F.getDoc(F.doc(db, "orders", no)).catch(() => null); if (sn?.exists()) o = sn.data(); } // own orders only (rules)
  if (!o) {
    const tr = (await F.getDoc(F.doc(db, "tracks", no)).catch(() => null))?.data();
    if (!tr) return "Order not found.";
    if (!ph || tr.ph !== await sha(ph)) return "Order exists but the phone number is not verified. Ask the customer to send the phone number used for the order.";
    o = tr;
  }
  return `Order ${no}: status ${o.status}${o.courier ? `, courier ${o.courier} ${o.consignment}` : ""}${o.total ? `, total ৳${o.total}` : ""}`;
}
async function buildContext(m) {
  const s = state.s, w = m.toLowerCase().split(/\s+/).filter(x => x.length > 2), hit = (txt, ws) => ws.filter(x => txt.toLowerCase().includes(x)).length;
  let list = CAT; if (CAT.length > 150) list = CAT.map(p => [p, hit(`${p.title} ${p.titleBn || ""} ${(p.tags || []).join(" ")}`, w)]).sort((a, b) => b[1] - a[1]).slice(0, 40).map(x => x[0]);
  const prods = list.map(p => `${p.id}|${p.title}${p.titleBn ? "/" + p.titleBn : ""}|${state.cats.find(c => c.id === p.category)?.name || ""}|৳${pr(p)}|${p.stock > 0 ? "stock " + p.stock : "out of stock"}`).join("\n");
  const kb = await loadKB(), tone = kb.filter(k => k.type === "tone").map(k => k.body).join("\n"), rest = kb.filter(k => k.type !== "tone").map(k => [k, hit(`${k.title} ${k.body}`, w)]).sort((a, b) => b[1] - a[1]);
  let kbt = "", n = 0; for (const [k] of rest) { const x = `${k.title}: ${k.body}`.slice(0, 600) + "\n"; if (n + x.length > 4000) break; kbt += x; n += x.length; }
  const pays = [s.cod !== false && "Cash on delivery", s.bkashOn && "bKash", s.nagadOn && "Nagad", s.rocketOn && "Rocket", s.upayOn && "Upay", s.bankOn && "Bank transfer", s.sslczOn && "Online (SSLCommerz)"].filter(Boolean).join(", ");
  const info = `Shop: ${s.name}. Delivery: ৳${s.shipInside} inside Dhaka, ৳${s.shipOutside} outside${+s.freeOver ? `; free over ৳${s.freeOver}` : ""}. Payment: ${pays}.`, ord = await orderInfo(m);
  return [`SHOP INFO\n${info}`, tone && `TONE\n${tone}`, `KNOWLEDGE\n${kbt}`, `PRODUCTS (id|title|category|price|stock)\n${prods}`, ord && `ORDER\n${ord}`].filter(Boolean).join("\n\n").slice(0, 9000);
}
async function askAI(m, history) {
  if (!config.aiProxyUrl) throw Error("AI proxy not configured");
  const r = await fetch(config.aiProxyUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: m, history, context: await buildContext(m), lang: state.lang }) });
  if (!r.ok) throw Error("proxy " + r.status);
  return (await r.json()).text || "";
}
// The model may add tokens: [[p:ID]] product cards, [[UNSURE]], [[HUMAN]], [[TICKET]]. Product IDs are checked against the real catalog.
function parse(text) {
  const ids = [...text.matchAll(/\[\[p:([A-Za-z0-9]+)\]\]/g)].map(x => x[1]).slice(0, 4);
  return { text: text.replace(/\[\[[^\]]*\]\]/g, "").trim().slice(0, 1200), ids, flag: /\[\[UNSURE\]\]/.test(text) ? "unsure" : /\[\[HUMAN\]\]/.test(text) ? "human" : /\[\[TICKET\]\]/.test(text) ? "ticket" : "" };
}

forms.botsend = async f => {
  const m = f.m.value.trim().slice(0, 500); if (!m || busy) return; f.m.value = "";
  await start(); if (!uid) return;
  const hist = msgs.filter(x => x.role !== "agent").slice(-8).map(x => ({ r: x.role === "user" ? "user" : "model", t: x.text }));
  try {
    await addMsg("user", m); await F.updateDoc(cref, { last: m.slice(0, 100), updatedAt: F.serverTimestamp() });
    if (mode === "human") return; // a human agent is handling this chat
    busy = true; draw();
    let out; try { out = parse(await askAI(m, hist)); } catch (e) { console.error(e); out = { text: L("Sorry, I can't answer right now. Would you like to talk to a person?", "দুঃখিত, এখন উত্তর দিতে পারছি না। আপনি কি কারো সাথে কথা বলতে চান?"), ids: [], flag: "human" }; }
    await addMsg("bot", out.text || "…", { pids: out.ids, flag: out.flag });
    if (out.flag === "unsure") F.addDoc(F.collection(db, "unanswered"), { q: m, at: F.serverTimestamp() }).catch(() => {}); // feeds the "unanswered questions" report
  } catch (e) { toast(e.message); } finally { busy = false; draw(); }
};
forms.botlead = async f => {
  if (!/^01[3-9]\d{8}$/.test(f.phone.value)) return toast(L("Enter a valid mobile number", "সঠিক মোবাইল নম্বর দিন"));
  const q = [...msgs].reverse().find(x => x.role === "user")?.text || "";
  try { await F.addDoc(F.collection(db, "leads"), { name: f.name.value.trim(), phone: f.phone.value, q: q.slice(0, 300), at: F.serverTimestamp() }); lead = false; await addMsg("bot", L("Thank you! We will contact you soon.", "ধন্যবাদ! আমরা শীঘ্রই যোগাযোগ করব।")); } catch { toast("Error"); }
};
acts.botopen = async () => { $("#bot").hidden = false; $("#botbtn").hidden = true; draw(); await start(); $("#bf input")?.focus(); };
acts.botclose = () => { $("#bot").hidden = true; $("#botbtn").hidden = false; };
acts.botq = el => forms.botsend({ m: { value: el.dataset.q } });
acts.botadd = async el => { const p = CAT.find(x => x.id === el.dataset.id); if (p && p.stock > 0) addCart(p.id, 1, Math.min(p.stock, 20)); };
acts.botfb = el => F.updateDoc(F.doc(db, "chats", uid, "msgs", el.dataset.id), { fb: +el.dataset.v }).catch(() => {});
acts.botlead = () => { lead = true; draw(); };
acts.bothuman = async () => {
  const s = state.s;
  if (!inHours()) { await addMsg("bot", L(`Our agents are offline right now (${s.botHoursFrom}–${s.botHoursTo}, Dhaka time). Please leave your number and we will call you.`, `আমাদের এজেন্টরা এখন অফলাইনে (${s.botHoursFrom}–${s.botHoursTo}, ঢাকার সময়)। আপনার নম্বর রেখে যান, আমরা কল করব।`)); lead = true; return draw(); }
  await F.updateDoc(cref, { status: "human", needsHuman: true, updatedAt: F.serverTimestamp() });
  await addMsg("bot", L("A human agent will reply here soon. Please wait.", "একজন এজেন্ট শীঘ্রই এখানে উত্তর দেবেন, অনুগ্রহ করে অপেক্ষা করুন।"));
};
