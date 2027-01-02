import settings from "../firebase-config.mjs";
const sdk = await import(settings.emulator ? "/vendor/firebase-auth-emulator.mjs" : "/vendor/firebase-auth.mjs");
const {
  getApps, initializeApp, initializeAuth, connectAuthEmulator,
  browserSessionPersistence, browserLocalPersistence, setPersistence,
  onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, sendEmailVerification, sendPasswordResetEmail, updateProfile, getIdToken, reload,
} = sdk;

const app = getApps().find(entry => entry.name === "[DEFAULT]") || initializeApp(settings.config);
const auth = initializeAuth(app, { persistence: [browserSessionPersistence, browserLocalPersistence] });
if (settings.emulator) connectAuthEmulator(auth, settings.emulator, { disableWarnings: true });

await auth.authStateReady();
const current = () => auth.currentUser;
export const initialUser = current();
const emulator = Boolean(settings.emulator);
const key = user => "student:" + app.options.projectId + ":" + user.uid + ":";

export function destination(user) {
  if (!user) return "/login";
  if (!user.emailVerified) return "/login?verify";
  return "/dashboard";
}

async function login({ email, password, remember }) {
  await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
  const { user } = await signInWithEmailAndPassword(auth, email, password);
  return user;
}

async function signup({ age, terms, fullName, email, password }) {
  if (!emulator || age !== "adult" || !terms) throw new Error("Registration unavailable");
  await setPersistence(auth, browserSessionPersistence);
  const { user } = await createUserWithEmailAndPassword(auth, email, password);
  await updateProfile(user, { displayName: fullName });
  await sendEmailVerification(user);
  return user;
}

async function reset(email) {
  try { await sendPasswordResetEmail(auth, email); }
  catch (error) {
    if (!["auth/user-not-found", "auth/user-disabled", "auth/invalid-credential"].includes(error.code)) throw error;
  }
}

async function finishSetup(user, name, profile) {
  if (!user?.emailVerified || user !== current()) throw new Error("Sign in again");
  if (name !== user.displayName) await updateProfile(user, { displayName: name });
  if (user !== current()) throw new Error("Sign in again");
  return profileRequest(user, "PUT", preferences(profile));
}

async function logout() {
  await signOut(auth);
  location.replace("/login");
}

async function verifiedAccount(user) {
  // The dashboard can display Firebase's own identity and local selections without server data.
  if (!settings.available) return null;
  const token = await getIdToken(user);
  const response = await fetch("/api/v1/auth/me", {
    headers: { Authorization: "Bearer " + token }, cache: "no-store", signal: AbortSignal.timeout(12000),
  });
  if (response.status === 401) {
    await logout();
    return null;
  }
  if (!response.ok) throw new Error("Account verification unavailable");
  const { data } = await response.json();
  if (user !== current() || data.uid !== user.uid || !data.emailVerified) throw new Error("Session changed");
  return data;
}

function preferences(profile) {
  return { board: profile.key, grade: profile.grade, stream: profile.stream || "", medium: profile.medium };
}

async function profileRequest(user, method = "GET", body) {
  if (!user || user !== current()) throw new Error("Sign in again.");
  const token = await getIdToken(user);
  const response = await fetch("/api/v1/students/me/profile", {
    method, headers: { Authorization: "Bearer " + token, ...(body && { "Content-Type": "application/json" }) },
    body: body ? JSON.stringify(body) : undefined, cache: "no-store", signal: AbortSignal.timeout(12000),
  });
  const result = await response.json();
  if (response.status === 401) {
    await logout();
    throw new Error("Sign in again.");
  }
  if (!response.ok || !result.success) throw new Error(result.error?.message || "Student profile unavailable.");
  if (user !== current()) throw new Error("Session changed. Sign in again.");
  return result.data;
}

export const authService = {
  current, emulator, login, signup, reset, logout, finishSetup, verifiedAccount,
  getProfile: user => profileRequest(user),
  savePreferences: (user, profile) => profileRequest(user, "PATCH", preferences(profile)),
  observe: callback => onAuthStateChanged(auth, callback),
  resend: () => sendEmailVerification(current()),
  async refresh() {
    const user = current();
    await reload(user);
    await getIdToken(user, true);
    return user;
  },
  scope: user => user ? key(user) : "academic:",
};
