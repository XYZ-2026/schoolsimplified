# Student and resource management interfaces

Start with `npm run dev` from the repository root. Use [the component gallery](http://localhost:3000/dev/) for links to both workspaces. Both share the site's design tokens, responsive navigation and catalogue. The admin interface uses a separate navigation list and a black sidebar.

## Access and routes

The [Firebase Auth guide](../auth/README.md) covers verified student access and current dashboard screenshots. Student sign-in grants no administrator role. Admin and preview assets require a direct local development connection and return HTTP 404 in production. See the [management configuration](../resource-management/README.md).

The default port is 3000. The resource table links to persistent UUIDs. The following images show the original preview designs.

| Path | Page | Desktop | Mobile |
| --- | --- | --- | --- |
| `/dashboard` | Student dashboard | [1440 × 900](dashboard-1440.png) | [360 × 640](dashboard-360.png) |
| `/profile` | Profile and academic preferences | [1440 × 900](profile-1440.png) | [360 × 640](profile-360.png) |
| `/settings` | Settings | [1440 × 900](settings-1440.png) | [360 × 640](settings-360.png) |
| `/admin` | Overview | [1440 × 900](overview-1440.png) | [360 × 640](overview-360.png) |
| `/admin/resources` | Resource list | [1440 × 900](resources-1440.png) | [360 × 640](resources-360.png) |
| `/admin/resources/new` | Create a draft | [1440 × 900](upload-1440.png) | [360 × 640](upload-360.png) |
| `/admin/resources/:id/edit` | Edit metadata | [1440 × 900](edit-1440.png) | [360 × 640](edit-360.png) |
| `/admin/resources/:id/preview` | Read-only preview | [1440 × 900](preview-1440.png) | [360 × 640](preview-360.png) |
| `/admin/analytics` | Sample analytics | [1440 × 900](analytics-1440.png) | [360 × 640](analytics-360.png) |

Additional interaction screenshots

| Interaction | Desktop | Mobile |
| --- | --- | --- |
| Select a PDF | [File](file-1440.png) | [File](file-360.png) |
| Review unsaved metadata | [Preview](modal-1440.png) | [Preview](modal-360.png) |
| Confirm publication | [Dialog](publish-1440.png) | [Dialog](publish-360.png) |

## Data boundaries

- **Student** uses the verified Firebase identity and academic selections persisted by the [local student profile API](../profiles/README.md). Learning progress is unavailable. The original design screenshots above include retired demo data.
- **Browser-local data** — The existing academic library stores paths for bookmarks and recent items. It keeps last-opened dates for the most recent 30 paths. Older entries without timestamps omit the date. Profile edits use the same local academic selection as public browsing. The privacy switch hides the recent count and list on the dashboard while preserving browsing history. Notifications are inactive. Account settings link to password reset and logout.
- **Management** uses the [development API](../resource-management/README.md) for persistent records, transitions, search and pagination. The [document selector](../documents/README.md) supports PDF uploads and the approved sample. Paid documents are unavailable publicly.
- **Analytics** shows illustrative counts for published managed titles. No activity is tracked.

## Deferred integration checklist

| Area | Future connection |
| --- | --- |
| Identity and permissions | Connect verified consent and account events. Verify tokens and enforce student ownership and admin permissions server-side for every protected page, API and file operation before production access. |
| Student identity and settings | Add approved academic profile storage, preference synchronization and notification delivery. |
| Learning activity | Provide per-student bookmark and reading history synchronization, retention controls, reading positions and verified curricular completion data. Coordinate with the assessment team separately. |
| Catalogue and resource manager | Connect approved topic sources and migrate local metadata to a transactional database. |
| Editorial workflow | Enforce review permissions and access type. Add change history and audit records. |
| File pipeline | Add production authorization, malware scanning and managed storage. |
| Analytics | Define approved event collection, privacy, retention, aggregation, date ranges and authorized reporting endpoints. |

## Verification

Run `npm test` once in development and once with `NODE_ENV=production`. For browser checks, sign in to the emulator and complete onboarding, open a subject and two resources, bookmark one, and inspect the dashboard. Edit the board and class, then verify that returning to study resources shows that profile. In admin, exercise search, empty results, filter reset, sorting, pagination, sample document selection and the review workflow. Cancel one confirmation before accepting it. Verify that reloading retains saved changes and switching the analytics range changes the displayed counts.
