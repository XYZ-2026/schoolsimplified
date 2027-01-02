const { initializeApp, getApps, applicationDefault } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");

const web = {
  apiKey: "AIzaSyDlw8Dn5ezPbLlZLoAdJJI_Yj_pW8_kGgA",
  authDomain: "school-simplified-5da75.firebaseapp.com",
  projectId: "school-simplified-5da75",
  storageBucket: "school-simplified-5da75.firebasestorage.app",
  messagingSenderId: "924069293897",
  appId: "1:924069293897:web:97c377ca34dc30cb29b498",
  measurementId: "G-1W7NGMVHB7",
};

function firebaseSettings(development) {
  const host = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  // Admin reads the emulator setting process-wide and accepts unsigned emulator tokens.
  if (host && (!development || host !== "127.0.0.1:9099")) {
    throw new Error("The Auth Emulator requires development mode and 127.0.0.1:9099.");
  }
  const config = host ? { apiKey: "demo-school-simplified", projectId: "demo-school-simplified",
    appId: "1:123456789:web:demo" } : web;
  const available = Boolean(host || process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.ENABLE_FIREBASE_ADC === "true");
  const client = { config, emulator: host ? "http://" + host : null, available };
  async function verify(token) {
    if (!available || (process.env.FIREBASE_AUTH_EMULATOR_HOST || "") !== (host || "")) {
      throw new Error("Verifier unavailable");
    }
    const name = config.projectId;
    const app = getApps().find(entry => entry.name === name) || initializeApp({
      projectId: name, ...(!host && { credential: applicationDefault() }),
    }, name);
    const claims = await getAuth(app).verifyIdToken(token, true);
    if (claims.aud !== name || claims.iss !== "https://securetoken.google.com/" + name
      || !claims.uid || !Number.isInteger(claims.exp) || claims.exp <= Date.now() / 1000) {
      throw Object.assign(new Error("Invalid token"), { code: "auth/invalid-id-token" });
    }
    return claims;
  }
  return { client, verify };
}

module.exports = { firebaseSettings };
