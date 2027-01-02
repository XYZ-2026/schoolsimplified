# Local PDF uploads and delivery

## Run locally

Use one Node process per development data directory. From the repository root in PowerShell run

```powershell
npm install
$env:NODE_ENV = "development"
$env:ENABLE_DEV_ADMIN = "true"
$env:PDF_UPLOAD_LIMIT_MB = "25"
npm run dev
```

Open [New resource](http://127.0.0.1:3000/admin/resources/new). Use only original or authorized study material. No Firebase credentials are needed for document management. The opt-in server listens on IPv4 loopback. Do not expose it over a tunnel or a proxy.

Choose a PDF resource category, complete the required fields and select or drop one PDF. **Upload PDF** saves the draft details first, then sends the file. A failed transfer can therefore leave a saved draft. Retry reuses the saved ID. The progress bar measures bytes transferred, followed by server validation. Cancellation is available during transmission. If the connection breaks after sending the file, reopen the draft and check the version before retrying.

Open **Preview PDF** to inspect the stored file with PDF.js. Replace or remove the attachment while the record is a draft. Submit for review and publish. If corrections are required during review, return to draft. An archived record retains its attachment for administrator preview. For the [resource management API](../resource-management/README.md), continue using JSON and omit the document fields for an upload. The existing approved sample reference remains available for demonstrations. Textbook links do not accept files.

## HTTP contracts

The first four routes require explicit local development administration. The last checks the currently published record on every request. All five operate on the development store and are absent in production.

| Method | Path | Response |
| --- | --- | --- |
| POST | /api/v1/admin/resources/:id/document | 201 with newly attached document metadata. A replacement gets a fresh document ID |
| GET | /api/v1/admin/resources/:id/document | 200 with uploaded metadata or 404 without an upload |
| GET | /api/v1/admin/resources/:id/document/preview | 200 or 206 PDF bytes for administrator review, including drafts and archives |
| DELETE | /api/v1/admin/resources/:id/document | 200 with null data. Draft only. Retains the resource and version counter |
| GET | /api/v1/resources/:id/document | 200 or 206 PDF bytes for published free resources only |

Admin IDs are resource UUIDs. The public endpoint accepts that UUID or the exact URL-encoded public path of the managed resource. Use the catalogue's documentUrl to open a document. Seed references continue using the local sample. The admin PDF.js page is /admin/resources/:id/document.

POST accepts multipart/form-data with a Content-Length and exactly one file named **document**. Extra fields and query parameters are rejected. Example with an existing draft

```powershell
curl.exe -F "document=@practice.pdf;type=application/pdf" "http://127.0.0.1:3000/api/v1/admin/resources/RESOURCE_UUID/document"
```

JSON responses use `{success:true,data}` or `{success:false,error:{code,message}}`. The document fields include id, resourceId, filename, mimeType, size in bytes, pages, sha256, uploadedAt in UTC and version. A separate storageId stays on the server. Resource JSON writes cannot set these fields. Public listings expose only the approved source and display name for available uploads.

Invalid input returns 400. Nonlocal admin access returns 403. Missing, unpublished, archived and paid files return 404 publicly. Locked edits or failed publication checks return 409. Missing multipart length returns 411. Size and media errors return 413 or 415. Unsatisfiable byte ranges return 416. A third concurrent upload returns 429. Storage or parser availability errors can return 503.

Delivery uses a file handle, PDF content type, inline disposition with an encoded filename, no-store caching, nosniff, sandbox policy and single byte-range support. Multiple ranges fall back to a full response. PDF.js currently fetches the entire document once for rendering. Downloads and new tabs request the controlled URL again. Archival cannot retract bytes already received.

## Validation and storage

PDF_UPLOAD_LIMIT_MB defaults to 25 and accepts whole numbers from 1 through 100. Each unit is 1,048,576 bytes. Multipart overhead is limited to an additional 16 KiB. The server allows two simultaneous uploads per process. Multer 2.5.0 writes only to a generated temporary filename. Names are normalized to NFC and restricted to a 180-byte display label with a PDF extension. Paths, reserved names and unsupported characters are rejected.

The server checks the declared MIME type, nonempty size, PDF header, final cross-reference offset and end marker. A worker runs the installed PDF.js parser with strict errors and walks every page's operator list. Encryption, detected JavaScript actions, XFA and embedded attachments are rejected. Validation has a 30-second timeout and a 256 MiB worker old-generation heap limit. Some complex documents can exceed these limits. The browser uses the existing renderer with scripting and interactive forms disabled.

```text
data/development/
  resources.json         Metadata, internal file references and version counters
  temporary/<uuid>.part  Pending transfers
  uploads/<uuid>.pdf     Private immutable file objects
```

The entire directory is ignored by Git and sits outside Express static roots. The original filename never determines the storage path. The service parses and hashes the staged file, rechecks draft status within the serialized transaction, moves the new object onto the same volume and commits the JSON snapshot by atomic rename. The old object remains intact until commit. If the metadata write fails, the new object is discarded. Temporary files are cleaned on failure or disconnect. Detaching preserves the version counter. The next successful upload increments it.

Publication revalidates the curriculum, requires an attachment or approved sample and checks the stored file. Upload checksums are verified on publication and each read, including ranges. A missing or altered PDF is unavailable. Only the published free record can supply a student PDF. Paid titles may remain discoverable with an unavailable access label. The sample guide itself is an existing public asset.

## Recovery and production requirements

Stop writes and back up resources.json and uploads together. Restrict backup access and verify the restored SHA-256 values before serving. Never restore private documents into public or preview folders. After a process crash or failed filesystem cleanup, inspect temporary files and compare generated storage identifiers with the last valid metadata snapshot. Reconcile unreferenced objects offline after taking a backup. Avoid automatic deletion when metadata may be damaged. Draft replacement keeps the current bytes only. Published files cannot be silently replaced. Future revisions should create a separately reviewed version, keep the existing publication available until approval, then switch the reference atomically with history and rollback.

**Format validation cannot establish that a file is malware-free.** Production requires verified administrator permissions, quarantine, malware scanning, resource isolation, quotas, audit records and retention controls. Keep paid delivery closed until the server verifies entitlement. Moving to Firebase Cloud Storage would replace the local stage, commit, open, confirm and discard operations in document-storage.service.js with private object operations. Use server-generated object keys, generation checks, scan status, integrity checks and compensating cleanup for failed metadata commits. Keep the authorization decision at delivery time and support range reads. No cloud storage integration is enabled.

## Verification

Run `node --test test/documents.test.js` for focused checks, `npm test` in development and production for regression coverage, and `npm audit` for dependency review. Both suites passed 48 tests on Node 24.18.0 and Express 5.3.0. The audit reported zero known vulnerabilities.

Chrome checks used original three-page and five-page worksheets. The workflow covered selection, failed transport and retry, private preview, rejection of an encrypted replacement, drag-and-drop replacement, removal, reattachment, publication, search, page navigation, selectable text, zoom, fullscreen, reading position after reload, byte-identical download, archive and restart. All browser tests used isolated data directories.

| Stage | Desktop 1440 × 960 | Mobile 360 × 800 |
| --- | --- | --- |
| Select a PDF | [Desktop](1440-selection.png) | [Mobile](360-selection.png) |
| Draft preview | [Desktop](1440-preview.png) | [Mobile](360-preview.png) |
| Replacement | [Desktop](1440-uploaded.png) | [Mobile](360-uploaded.png) |
| Student details | [Desktop](1440-detail.png) | [Mobile](360-detail.png) |
| Student reader | [Desktop](1440-reader.png) | [Mobile](360-reader.png) |
| Archived after restart | [Desktop](1440-archived.png) | [Mobile](360-archived.png) |
