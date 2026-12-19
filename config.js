// KhatiBangla — fill this ONCE. Firebase console → Project settings → Your apps → Web app → "firebaseConfig".
// Everything else (logo, colors, shipping, payments, products…) is controlled from the Admin panel.
export const config = {
  firebase: { apiKey: "AIzaSyAXc1Pnz7J4CnvLC7CAegAsQ0721XFuSPM", authDomain: "fortheweb-1.firebaseapp.com", projectId: "fortheweb-1", storageBucket: "fortheweb-1.firebasestorage.app", messagingSenderId: "473509550933", appId: "1:473509550933:web:8a02479354b9d1b5b76ddc" },
  // false = free Spark plan: images are compressed in the browser and stored inside Firestore.
  // true  = use Firebase Storage (new projects need the Blaze plan for Storage).
  useStorage: false,
  // Region of your Cloud Functions (Phase 2). Must match REGION in functions/index.js.
  functionsRegion: "us-central1",
  // URL of your KhatiBot AI proxy (workers/ai-proxy deployed to Cloudflare). The AI key is NEVER put here.
  aiProxyUrl: "",
};
