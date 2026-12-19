// KhatiBangla — fill this ONCE. Firebase console → Project settings → Your apps → Web app → "firebaseConfig".
// Everything else (logo, colors, shipping, payments, products…) is controlled from the Admin panel.
export const config = {
  firebase: { apiKey: "", authDomain: "", projectId: "", storageBucket: "", messagingSenderId: "", appId: "" },
  // false = free Spark plan: images are compressed in the browser and stored inside Firestore.
  // true  = use Firebase Storage (new projects need the Blaze plan for Storage).
  useStorage: false,
  // Region of your Cloud Functions (Phase 2). Must match REGION in functions/index.js.
  functionsRegion: "us-central1",
  // URL of your KhatiBot AI proxy (workers/ai-proxy deployed to Cloudflare). The AI key is NEVER put here.
  aiProxyUrl: "",
};
