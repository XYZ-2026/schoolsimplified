# Local resource management

## Start and test

Run from the directory containing package.json with Node.js 22.13 or newer. In PowerShell, enable administration for the current session only.

```powershell
npm install
$env:NODE_ENV = "development"
$env:ENABLE_DEV_ADMIN = "true"
npm run dev
```

Open [Manage resources](http://127.0.0.1:3000/admin/resources). Use `npm start` for a single run without the watcher. Alternatively set both variables in your ignored .env file. The default flag is false. Restart after changing settings. Use one server process per data directory.

Run the tests in a separate shell. They use temporary ports and isolated files.

```powershell
$env:ENABLE_DEV_ADMIN = "false"
$env:NODE_ENV = "development"
npm test
$env:NODE_ENV = "production"
npm test
```

The corrupt-storage tests deliberately log a storage warning. No Firebase credentials or additional dependencies are needed.

## API contract

All routes use `/api/v1/admin/resources` as their base. Use JSON for request bodies. Actions accept an empty body or `{}`. Responses contain `{success:true,data}`. Errors contain `{success:false,error:{code,message}}`.

| Method | Suffix | Success | Operation |
| --- | --- | --- | --- |
| GET | base | 200 | List managed resources |
| GET | /:id | 200 | Fetch one record by UUID |
| POST | base | 201 | Create a draft |
| PATCH | /:id | 200 | Update one or more writable fields |
| POST | /:id/submit-review | 200 | Draft → In review |
| POST | /:id/return-to-draft | 200 | In review → Draft |
| POST | /:id/publish | 200 | In review → Published |
| POST | /:id/archive | 200 | Published → Archived |

The list includes `pagination` with page, limit, total and totalPages, and `totals` with the unfiltered count per status. Use `?q=polynomials&board=CBSE&subject=mathematics&type=notes&status=In%20review&difficulty=Intermediate&sort=-updatedAt&page=1&limit=7`. All parameters are optional. Search matches a case-insensitive substring across title, description, topic, subject, chapter, category and board. Board takes the display label and subject takes a slug or full ID. Sort accepts title, createdAt or updatedAt with an optional minus for descending. Default order is descending updatedAt, with UUID tie breaks. Page starts at 1 and limit defaults to 20 with a maximum of 100.

Invalid input returns 400. Blocked local access returns 403. Missing records, disabled APIs and unsupported routes return 404. Invalid transitions and changes to fixed paths return 409. The JSON parser limits requests to 16 KiB (413). Unsupported write formats return 415. Unavailable storage returns 503. Check the list before repeating a create after an interrupted request.

## Metadata

Example POST payload

```json
{
  "title": "Polynomials essentials",
  "description": "Connect zeros of a polynomial with its coefficients.",
  "profileId": "/cbse/class-10",
  "subjectId": "/cbse/class-10/mathematics",
  "chapterId": "/cbse/class-10/mathematics/polynomials",
  "type": "notes",
  "year": 2026,
  "topic": "Zeros of a polynomial",
  "difficulty": "Intermediate",
  "access": "Free",
  "documentUrl": "/assets/sample.pdf"
}
```

- Required fields are title (1–120 characters), description (1–1000), profileId, subjectId, chapterId, type and year (integer 1000–9999). Obtain IDs from the [academic API](../academic-api.md). Use one of the 13 resource type IDs. NCERT solutions require CBSE.
- Optional fields are topic (up to 120 characters, default empty), difficulty (null by default, Easy, Intermediate or Advanced), access (Free by default or Paid) and documentUrl (null by default). Paid resources have no public document access. Use the [document API](../documents/README.md) to attach a real PDF.
- Profile, subject and chapter relationships are revalidated on every write. Board, grade, stream, track, medium, subject, chapter, category, academicYear, format and public path are derived. The server assigns the UUID, status and UTC ISO creation, update and publication timestamps. Publication time starts null and survives archival. Existing seed timestamps stay null. Unknown or server-controlled body fields are rejected.
- Draft PDFs may enter review without a document. Publication requires a validated attachment or the approved local sample. Return incomplete submissions to draft to fix them. The textbooks type is a Link with a null documentUrl and uses the existing sample link. The JSON API accepts no external URLs, file bytes or client-defined attachment metadata.
- In-review and archived records are read-only. Public edits immediately update the catalogue. Profile, subject, chapter and category become fixed on publication to keep public URLs stable. Archive is terminal. There is no deletion endpoint.

## Storage and public visibility

Only opted-in development opens `data/development/resources.json`. The Git-ignored file stores version 1 and a resources array outside the public and preview roots. A missing file starts an empty managed collection. Seed records stay separate and read-only. The JSON repository queues the complete read, validation and write transaction, flushes an exclusive temporary file in the same directory, renames it atomically and then replaces the in-memory snapshot. Reads during a write see the previous committed state.

On load, invalid JSON, schema errors, duplicate IDs or incompatible relationships disable management while the public seed remains available. Stop the server, preserve the damaged file, restore a known-good backup or repair it, and restart. External edits while running are unsupported. The adapter is for a single process and small local datasets.

Only published records join the public catalogue. A committed publish, public edit or archive increments a revision. The catalogue derives routes, counts, chapter categories and record lookups from the current snapshot. The next search or suggestion request rebuilds the shared index for that revision. Existing open pages need a refresh to see changes. Public IDs remain paths. The managed UUID is the final path segment. Archived paths stop resolving without erasing local bookmark or reader-position data.

## Access and migration

The development listener binds to 127.0.0.1 when enabled. The middleware checks the direct socket, loopback host, browser origin and fetch-site headers and rejects proxy forwarding headers. Keep it off shared systems and away from tunnels and reverse proxies. Local processes can use the API without authentication. Helmet remains active. In production the manager, preview assets and APIs are unavailable and runtime records are ignored.

Before production, replace the development gate with server-side Firebase token verification and explicit administrator permissions on every protected operation. Implement an approved database adapter with snapshot reads, transactional state checks and post-commit change notifications for catalogue and search consumers. Keep UUIDs, paths, timestamps and status semantics. The local [document storage adapter](../documents/README.md) supports development uploads. Production requires separate authorization, scanning and managed storage.

## Browser verification

In Chrome, open Resources, create a draft, reload, change the chapter, choose the sample PDF, save and preview. Submit, return to draft, resubmit and publish. Find the title in the chapter and search, open its details and PDF viewer, archive it and verify disappearance in both places. Restart Express using the same directory and reopen the admin record to verify its archived state. Also check navigation with unsaved changes, multiple pages, filtering and reset.

| Workflow | Desktop 1440 × 960 | Mobile 360 × 800 |
| --- | --- | --- |
| Draft preview | [Desktop](1440-preview.png) | [Mobile](360-preview.png) |
| In review | [Desktop](1440-review.png) | [Mobile](360-review.png) |
| Published list | [Desktop](1440-published.png) | [Mobile](360-published.png) |
| Student search | [Desktop](1440-search.png) | [Mobile](360-search.png) |
| Resource detail | [Desktop](1440-detail.png) | [Mobile](360-detail.png) |
| PDF.js viewer | [Desktop](1440-reader.png) | [Mobile](360-reader.png) |
| Archived after restart | [Desktop](1440-archived.png) | [Mobile](360-archived.png) |
