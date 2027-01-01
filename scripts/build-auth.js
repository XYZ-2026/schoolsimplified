const { buildSync } = require("esbuild");
const path = require("node:path");

for (const emulator of [false, true]) {
  buildSync({
    absWorkingDir: path.resolve(__dirname, ".."),
    stdin: {
      contents: `export { initializeApp, getApps } from "firebase/app";
        export { initializeAuth, ${emulator ? "connectAuthEmulator, createUserWithEmailAndPassword," : ""}
          signInWithEmailAndPassword, signOut, sendPasswordResetEmail, sendEmailVerification,
          onAuthStateChanged, updateProfile, setPersistence, getIdToken, reload,
          browserLocalPersistence, browserSessionPersistence } from "firebase/auth";`,
      resolveDir: path.resolve(__dirname, ".."),
    },
    bundle: true, minify: true, platform: "browser", format: "esm",
    outfile: emulator ? "build/firebase-auth-emulator.mjs" : "public/vendor/firebase-auth.mjs",
  });
}
