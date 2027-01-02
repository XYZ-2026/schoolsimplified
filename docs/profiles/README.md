# Student academic profiles

## Local setup

In the project directory, run the Auth Emulator in one terminal.

```powershell
npm install
npx firebase-tools emulators:start --only auth --project demo-school-simplified
```

In another terminal run

```powershell
$env:NODE_ENV = "development"
$env:FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099"
$env:ENABLE_DEV_PROFILES = "true"
npm run dev
```

Open http://127.0.0.1:3000/login and sign in with a synthetic verified emulator account. Complete the existing onboarding process. Future sign-ins restore the profile. The profile and settings pages use the same catalogue choices and server API. Profile changes appear on the dashboard on navigation or reload. The public browsing and bookmarks features remain device-local.

## Model and API

A complete record in data/development/student-profiles.json contains the following fields.

| Field | Meaning |
| --- | --- |
| uid | Verified Firebase UID |
| projectId | Verified Firebase token audience |
| board | Catalogue board key, e.g. cbse |
| grade | Integer class |
| stream | Catalogue stream key or empty string where inapplicable |
| medium | Catalogue medium label |
| profileId | Server-derived catalogue path |
| onboardingComplete | true after a successful write |
| createdAt, updatedAt | Server UTC ISO timestamps |

Firebase supplies the name and email. The repository does not store them or age information.

All three methods use /api/v1/students/me/profile with a Firebase ID token in the Authorization Bearer header. The verified token determines the record key. The existing Firebase verification middleware requires a valid token with the expected project and expiry, and the routes require verified email.

| Method | Result |
| --- | --- |
| GET | 200 with the stored profile, or data containing onboardingComplete:false and profileId:null |
| PUT | 200 after creating or updating a complete profile |
| PATCH | 200 after merging permitted fields into the existing profile and validating the resulting combination |

PUT expects a JSON object with board, grade, stream and medium. PATCH accepts any nonempty subset of those fields. For a board or class change submit all dependent fields needed for a valid combination. Identity, timestamps, profileId, status and unknown fields are rejected. Valid combinations come from the existing academic catalogue. PATCH before onboarding returns 409. Invalid preferences return 400, missing or rejected authentication returns 401, unverified email returns 403 and unavailable storage returns 503. Responses use the existing success/data or success/error envelopes and private no-store caching.

## Persistence and isolation

The flag is disabled by default. Express creates the repository only in development with explicit opt-in and the dedicated loopback Auth Emulator. The emulator listener and request middleware restrict access to loopback and reject forwarded or cross-origin requests. Production and live Firebase development receive PROFILE_UNAVAILABLE. There is no public profile listing or arbitrary UID route.

The ignored JSON file is outside static roots. A single server process owns the directory, queues read-modify-write operations, flushes a temporary file and atomically renames it before swapping the committed map. Failed writes retain the last snapshot. Invalid storage remains untouched and profile operations return 503. Stop the server and restore a valid backup before restarting. If the emulator itself is restarted without exporting accounts, its synthetic account UIDs may change. Use the emulator's approved import/export workflow when keeping test identities across emulator restarts.

For future production, replace the asynchronous get and transact adapter with a team-approved database supporting atomic per-user updates and access controls. Establish verified consent and eligibility, minimal data retention, deletion and account recovery policies and approved server credentials before enabling production persistence. The temporary repository is solely for synthetic emulator records.

## Verification

Run npm test in development and production with the emulator variable unset. With the Auth Emulator running, use npm run test:profiles and npm run test:auth. Browser tests used verified synthetic accounts, separate browser contexts and a restarted Express server on the same data directory.

| Screen | Desktop 1440 | Mobile 360 |
| --- | --- | --- |
| Onboarding | [View](1440-onboarding.png) | [View](360-onboarding.png) |
| Dashboard | [View](1440-dashboard.png) | [View](360-dashboard.png) |
| Preferences | [View](1440-preferences.png) | [View](360-preferences.png) |
| Updated dashboard | [View](1440-updated.png) | [View](360-updated.png) |
