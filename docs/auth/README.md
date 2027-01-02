# Firebase Authentication

## Project status

The default web app targets **school-simplified-5da75**. The supplied web config lives in `src/config/firebase-admin.js`. Express returns only public Firebase options and runtime flags from `/js/firebase-config.mjs`. The browser initializes the modular Firebase app and Auth once per page through `public/js/services/auth.mjs`. There is no Analytics, Firestore or Cloud Storage initialization.

A read-only Firebase Auth project configuration request returned **HTTP 400 CONFIGURATION_NOT_FOUND**. Google provider status could not be confirmed. This workspace also had no configured Admin identity. No shared settings were changed. Live sign-in, email delivery and production signature verification remain unverified.

Before releasing, the project owners should do the following.

1. Confirm the web app, API key, project and Authentication setup in Firebase Console. Check the approved domains, API key restrictions, email templates and action links.
2. Keep self-registration disabled at the provider or enforce approved server-side eligibility before enabling a live sign-in provider. Public web keys cannot prevent direct calls to Firebase. The live app excludes registration and Google sign-in. The age selector routes minors to an informational screen and grants no access or consent.
3. Confirm Email/Password sign-in for already approved accounts. Google remains disabled pending provider confirmation and equivalent eligibility enforcement. Verify live delivery with authorized adults only.
4. Supply an approved server identity with the permissions needed to read account status. Use `GOOGLE_APPLICATION_CREDENTIALS` pointing outside this repository, or set `ENABLE_FIREBASE_ADC=true` for a managed Application Default Credentials identity. Never copy a private key into public assets or source control. Keep `FIREBASE_AUTH_EMULATOR_HOST` unset in production.

## Local verification

Use Node.js 22.13 or later. Run each shell in the project directory. The first shell installs dependencies and starts the Auth Emulator with synthetic data only.

```powershell
npm install
npx firebase-tools emulators:start --only auth --project demo-school-simplified
```

In the second shell run the backend integration check, then start the app.

```powershell
npm run test:auth
$env:NODE_ENV = "development"
$env:FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099"
$env:ENABLE_DEV_PROFILES = "true"
npm run dev
```

Open [signup](http://127.0.0.1:3000/signup). Choose the adult test flow and use fictional details with an example.test email. Confirm the password and acknowledge the terms. Open the verification link printed by the local emulator and select **I’ve verified my email** in the original tab. Choose the academic profile and finish setup. The emulator captures reset and verification requests locally. Keep action links private.

The server binds to loopback in emulator mode and rejects emulator configuration outside development. Firebase's [Auth Emulator guide](https://firebase.google.com/docs/emulator-suite/connect_auth) explains its unsigned test tokens. The local test project and browser storage are separate from the live project.

Run the main suites from a clean shell with the emulator setting unset.

```powershell
$env:NODE_ENV = "development"
npm test
$env:NODE_ENV = "production"
npm test
```

The install script builds the browser SDK with esbuild. Run `npm run build:auth` if install scripts were skipped. The live bundle contains no signup export. The second bundle, including account creation, is served only with the loopback emulator. Helmet keeps scripts same-origin and limits connections to the same origin and the two Firebase Auth endpoints or the local emulator.

## Routes and data boundaries

| Interface | Behavior |
| --- | --- |
| /login | Email/password login, Remember Me and verification or resend for an unverified account |
| /signup | Emulator-only adult registration with name, password confirmation and acknowledgement. Live registration closed |
| /forgot-password | Firebase reset request and generic feedback for registered and unknown addresses |
| /parental-consent | Informational screen with no contact collection |
| /onboarding | Verified accounts select a display name and an academic profile from the catalogue |
| /dashboard, /profile, /settings | Empty HTML shells with client guards. Signed-out visitors go to login and incomplete sessions go to onboarding |
| Log out | The account menu and settings call Firebase signOut, remove the tab selection and return to login |
| GET /api/v1/auth/me | Bearer ID token required. Returns only uid, email, displayName and emailVerified in the data field |

Firebase manages [local or session persistence](https://firebase.google.com/docs/auth/web/auth-state-persistence). The app waits for initial auth state, observes account changes and clears student pages before history restoration. Passwords and tokens are never written to application storage. Academic preferences persist by Firebase project and UID in the explicitly enabled local [student profile repository](../profiles/README.md). The display name is a Firebase Auth profile field. Bookmarks, browsing choices, recent paths and reading positions remain device-local and are separated by account from the existing guest keys. They are browser preferences, unsuitable for confidential records. Learning progress and notifications remain unavailable.

The client requests an ID token from Firebase for the protected endpoint when an Admin identity or emulator is configured. The Admin SDK calls [verifyIdToken](https://firebase.google.com/docs/auth/admin/verify-id-tokens) with revocation checks and validates the expected project and expiry. The server ignores browser identity and role headers. Missing or rejected credentials return 401. Requests requiring an unavailable verifier return 503. No server data is supplied in that case. The dashboard requires a successful profile read. Until production storage is approved, the protected profile interfaces show an unavailable state outside the enabled emulator environment. Administrative access stays separate and development-only.

## Test record

The development and production suites each passed 41 tests. The separate emulator test accepted a genuine emulator ID token and rejected malformed, expired, foreign-audience and wrong-issuer inputs. Live signed tokens require a configured project and approved identity.

Chrome checks at 1440 and 360 pixels covered guest redirects, the minor consent screen, signup, duplicate email, verification, onboarding, identity, refresh, logout, incorrect passwords, simulated network failure, duplicate submission prevention, reset requests, both persistence modes, search and PDF rendering. The screenshots use synthetic emulator accounts.

| Page | Desktop | Mobile |
| --- | --- | --- |
| Login | [1440px](firebase-login-1440.png) | [360px](firebase-login-360.png) |
| Authenticated dashboard | [1440px](firebase-dashboard-1440.png) | [360px](firebase-dashboard-360.png) |
