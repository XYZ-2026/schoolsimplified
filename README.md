# School Simplified

School Simplified (schools.collegesimplified.com) is an academic resource portal for Classes 9–12 across multiple school boards, with room to expand to Classes 1–12. Browse the sample catalogue or try [searching for Trigonometry](http://localhost:3000/search?q=Trigonometry). Bookmarks, the last academic profile and up to 30 recent resources are stored in this browser when local storage is available.

## Local development

Use Node.js 22.13.0 or newer and npm. A supported LTS release is recommended. Run these commands from the directory containing package.json.

```sh
npm install
npm run dev
```

Open [localhost:3000](http://localhost:3000). Nodemon restarts the server when backend source files change. Refresh the browser after editing static files. Stop with Ctrl+C.

- `npm start` runs the server once without a watcher.
- `npm test` runs HTTP tests on a temporary local port using Node's test runner.

Open [the component preview](http://localhost:3000/dev/) in development. See the [UI guide](docs/ui.md) for reusable components, keyboard controls and screenshots.

The [student dashboard](http://localhost:3000/dashboard), profile and settings require a verified Firebase login and onboarding. Academic browsing remains public. Enable synthetic profile persistence with the local Firebase Auth Emulator and `ENABLE_DEV_PROFILES=true`. See [student profile setup](docs/profiles/README.md).

For local resource management, set `NODE_ENV=development` and `ENABLE_DEV_ADMIN=true` in .env, restart and open the [resource manager](http://127.0.0.1:3000/admin/resources). This binds the server to IPv4 loopback regardless of HOST. See the [admin API, workflow, storage and screenshots](docs/resource-management/README.md).

Use [login](http://localhost:3000/login) for existing approved accounts. See the [Firebase setup, emulator tests, screenshots and live configuration blockers](docs/auth/README.md). Live signup is closed. Installing packages builds the browser modules automatically.

With local administration enabled, upload a PDF from a draft editor. The [document guide](docs/documents/README.md) covers the 25 MB default limit, replacement, private preview, delivery and backups.

Open [the PDF reader](http://localhost:3000/cbse/class-10/mathematics/real-numbers/notes/real-numbers-study-notes/preview). The [reader guide](docs/reader/README.md) covers local PDF.js assets, controls, stored preferences, screenshots and source restrictions.

## Configuration

Optionally copy `.env.example` to `.env` and set `PORT` (default 3000) and `NODE_ENV` (development by default). Existing environment variables take precedence. The optional `HOST` defaults to all IPv4 interfaces. Use `HOST=127.0.0.1` for local-only access. Use HTTPS in production.

Explicitly set `NODE_ENV=production` before deployment. Running `npm start` alone leaves the default development environment in effect. Keep the preview directory outside any public static deployment. Express serves it only in development.

Keep credentials outside the repository. The tracked empty file named `Firebase Creds` must stay empty.

## Stack and layout

HTML5, CSS3 and vanilla JavaScript run in the browser. Node.js and Express serve the site. Helmet sets security headers, cors allows public health checks and dotenv loads local settings.

```text
server.js             Environment, HTTP listener and shutdown
src/app.js            Express middleware and routing
src/routes/           Health and academic API routes
src/middleware/       Error handlers and academic request validation
src/config/           Future configuration
src/controllers/      HTTP handlers and response envelopes
src/services/         Academic relationships and publication checks
src/repositories/     Asynchronous catalogue adapter
src/data/             Demonstration curriculum and resource fixtures
src/utils/            Shared helpers
public/index.html     Academic browsing entry point
public/css/           Tokens, components, layout and study page styles
public/js/            Shared layout, components, icons and study page module
preview/              Development-only UI examples
preview/workspace/    Local resource management
docs/                 UI guide and viewport screenshots
public/assets/        Images, icons and original two-page sample PDF
public/pages/auth/    Firebase access and onboarding page shell
public/pages/student/ Student dashboard, profile and settings shell
public/js/auth/       Form presentation, validation, feedback and onboarding steps
public/js/services/   Academic API client, Firebase authentication and student profile helpers
test/                 HTTP integration tests
data/development/     Ignored local metadata, PDF uploads and staging files
```

## HTTP endpoints

| Request | Response |
| --- | --- |
| GET / | Academic discovery and sample resource list |
| GET /login, /signup, /forgot-password | Email login, registration restrictions and password reset |
| GET /onboarding, /parental-consent | Student setup and consent requirement |
| GET /subjects, /search, /bookmarks, /recent | Profile subjects, filtered results and local collections |
| GET /{profile}/… | [Academic routes and mock data](docs/academic/README.md) |
| GET /vendor/pdfjs/pdf.min.mjs, /vendor/pdfjs/pdf.worker.min.mjs | Browser library and worker from the pinned pdfjs-dist installation |
| GET /dev/ | Component preview in development, otherwise 404 |
| GET /dashboard, /profile, /settings | Guarded student interfaces |
| GET /admin, /admin/resources, /admin/resources/new | Development-only overview, list and draft form |
| GET /admin/resources/:id/edit, /admin/resources/:id/preview | Development-only editor and metadata preview |
| GET /admin/analytics | Development-only illustrative analytics |
| GET /js/environment.js | Public navigation flag with no credentials or authorization decisions |
| POST, GET, DELETE /api/v1/admin/resources/:id/document | [Draft upload, metadata and removal](docs/documents/README.md) |
| GET /api/v1/admin/resources/:id/document/preview | Private PDF stream for local administration |
| GET /api/v1/resources/:id/document | Published free document with HTTP range support |
| GET, PUT, PATCH /api/v1/students/me/profile | Authenticated academic profile in opted-in emulator development |
| GET /api/v1/auth/me | Verified Firebase identity with a bearer ID token |
| GET /api/health | 200 with `{"status":"ok","service":"Academic Resource Portal","version":"1.0.0"}` |
| GET /api/v1/search, /api/v1/search/suggestions | [Ranked academic results, filter counts and autocomplete](docs/search/README.md) |
| GET, POST, PATCH /api/v1/admin/resources/… | [Opt-in local admin API](docs/resource-management/README.md) |
| GET /api/v1/* | [Read-only curriculum and resource APIs](docs/academic-api.md) |
| Unknown API path outside v1 | 404 with `{"error":"API route not found"}` |

## Academic structure

Board → Class → Stream (where applicable) → Subject → Chapter → Resource

Classes without streams can link directly to subjects. Keep curriculum and assessment logic in separate services, expose their routes through src/app.js and place shared navigation code in public/js/layout.js.

PDF.js renders approved uploaded PDFs and the local sample in the public academic reader. The local Firebase Auth Emulator supports testing without live credentials. Firestore and Cloud Storage remain deferred.

## License

MIT

## School overview and subject hubs

The latest remote school homepage is available at /home, with /academics and /resources for its seven subject hubs and searchable resource library, and /about and /contact for the academic desk. The ticket portal remains at /. The legacy pages share css/styles.css and js/site.js. The updated data/site-data.json supplies GET /api/announcements, /api/events, /api/subjects and /api/resources using the original filters and response shape. The inherited contact and newsletter routes retain their validated submission behavior, with serialized atomic writes under the ignored data/submissions directory. These forms are separate from the protected student profile repository.

The separate redesign_school_homepage branch retains its independent redesign history.
