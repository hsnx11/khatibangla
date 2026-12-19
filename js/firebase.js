import { config } from "../config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import * as A from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import * as FN from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";
import * as F from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
export const ok = !!config.firebase.apiKey;
export const app = initializeApp(ok ? config.firebase : { apiKey: "x", projectId: "x", appId: "x" });
export const auth = A.getAuth(app);
// Offline cache = fewer reads and a faster site on slow networks.
export const db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
export const fn = FN.getFunctions(app, config.functionsRegion || "us-central1");
export { A, F, FN };
