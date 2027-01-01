# PDF reader

Run `npm install` and `npm run dev` with Node 22.13.0 or newer. Try [Real Numbers study notes](http://localhost:3000/cbse/class-10/mathematics/real-numbers/notes/real-numbers-study-notes/preview) or [the worksheets entry](http://localhost:3000/cbse/class-10/mathematics/real-numbers/worksheets/real-numbers-worksheets/preview). Every mock PDF entry uses the same original two-page [sample study guide](../../public/assets/sample.pdf).

## Controls

- Previous, next, first and last use the loaded document's page count. Enter a page number and press Enter or leave the field. With focus on the document region, use Left, Right, Home and End. Up, Down, Page Up and Page Down scroll the region.
- The default fit-to-width mode responds to changes in available space. Fit to page shows the complete sheet. The percentage button resets to 100%. Use plus and minus for manual zoom between 10% and 400%. With document focus, +, - and 0 are keyboard shortcuts.
- On narrow screens use More document controls for the first and last pages, fitting, reset and opening a new tab. Escape closes that menu or exits fullscreen. An expanded layout provides a fallback when native fullscreen is unavailable.
- Download and Open PDF in new tab use the same bytes as the viewer. The bookmark and return controls use the catalogue's resource and chapter paths.

## Rendering and file boundaries

Express serves exactly two browser modules from the installed pdfjs-dist package. Both URLs are revalidated so library and worker updates travel together. No directory under node_modules is mounted. The viewer imports the renderer on demand. It sets GlobalWorkerOptions.workerSrc before calling getDocument. Helmet and its existing content security policy remain active.

The catalogue gives published PDF entries a documentUrl. The browser permits the exact local sample and [resource-bound PDF URLs](../documents/README.md). Draft previews use a separate admin-only endpoint. The browser validates the resource against the catalogue, fetches once with same-origin mode and rejects redirects. Express does not retrieve arbitrary URLs. The response is checked before parsing, and sample file actions use a temporary blob URL revoked on navigation or retry. Downloads and new tabs for uploaded documents request fresh server authorization. File contents are never written to app storage.

The reader renders the current page onto a fresh canvas with a device-pixel transform capped at 16 million pixels and 8192 pixels per side. Superseded tasks are cancelled. Old render results cannot replace newer pages. Document loading and page rendering each have a 25-second timeout. Cleanup destroys the PDF.js loading task and worker on page exit.

The PDF.js text layer supports selection where text is available. Scans may have no selectable text or accessible reading order. The interactive annotation layer allows internal page destinations only. External actions, embedded scripts, forms and attachments are excluded. Password entry, OCR, advanced fonts and codecs requiring additional assets, and arbitrary file uploads are outside this preview.

## Local reading state

The guest storage key is `academic:reading:<resource path>`. It contains the resource path, one-based page number, zoom (width, page or a numeric percentage) and last viewed time in milliseconds. It is saved after a successful render. The reader validates saved values against the current document. Invalid page numbers fall back to page one. The existing academic library still manages recent items and bookmarks. Clearing site data removes these positions.

When authenticated profiles are available, replace the reading-state calls in reader.js with a profile adapter keyed by verified student ID and a stable resource ID. Validate permissions and page bounds on the service, handle document revisions, and reconcile timestamps before merging device changes. Keep file bytes, credentials and temporary URLs out of profile metadata. Replace the local document resolver in pdf-source.mjs and the fetch policy together when authorized storage is ready. Review any required origin rules for that approved service. Do not use URL query parameters as document sources.

## Checks and screenshots

Run `npm test` for endpoint, module, catalogue and reader utility coverage. The browser checks used the existing sample, temporary local copies with an internal link or password, and controlled errors. The extra files are not served or part of the catalogue.

| Chrome viewport | Page 1 at fit width | Page 2 at fit page |
| --- | --- | --- |
| 360 × 640 | [View](reader-360.png) | [View](fit-360.png) |
| 390 × 844 | [View](reader-390.png) | [View](fit-390.png) |
| 768 × 1024 | [View](reader-768.png) | [View](fit-768.png) |
| 1440 × 900 | [View](reader-1440.png) | [View](fit-1440.png) |
