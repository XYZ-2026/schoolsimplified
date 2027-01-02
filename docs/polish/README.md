# School Simplified visual review

The comparison uses the same Chrome viewport, demo catalogue, two bookmarked resources and browser-local reading list for each version. Select a screenshot to see it at its original size. The phone captures show the first 640 pixels of the scrollable page.

| Screen | Desktop 1440 × 900 | Mobile 360 × 640 |
| --- | --- | --- |
| Academic discovery | [Before](before/discovery-1440.png) · [After](after/discovery-1440.png) | [Before](before/discovery-360.png) · [After](after/discovery-360.png) |
| Subject listing | [Before](before/subjects-1440.png) · [After](after/subjects-1440.png) | [Before](before/subjects-360.png) · [After](after/subjects-360.png) |
| Chapter resources | [Before](before/chapter-1440.png) · [After](after/chapter-1440.png) | [Before](before/chapter-360.png) · [After](after/chapter-360.png) |
| Search results | [Before](before/search-1440.png) · [After](after/search-1440.png) | [Before](before/search-360.png) · [After](after/search-360.png) |
| Login | [Before](before/login-1440.png) · [After](after/login-1440.png) | [Before](before/login-360.png) · [After](after/login-360.png) |
| Student dashboard | [Before](before/dashboard-1440.png) · [After](after/dashboard-1440.png) | [Before](before/dashboard-360.png) · [After](after/dashboard-360.png) |
| PDF reader | [Before](before/reader-1440.png) · [After](after/reader-1440.png) | [Before](before/reader-360.png) · [After](after/reader-360.png) |
| Admin resource management | [Before](before/admin-1440.png) · [After](after/admin-1440.png) | [Before](before/admin-360.png) · [After](after/admin-360.png) |

## Design tokens

The shared properties live in `public/css/global.css`. The palette remains #C8102E, #111111 and #FFFFFF with neutral surfaces and red tints.

| Property | Use |
| --- | --- |
| `--shadow-low` | Quiet separation for cards and lists |
| `--shadow-raised` | Interactive elevation, the document surface and reader messages |
| `--shadow-overlay` | Menus, suggestions, dialogs and standalone access forms |
| `--focus-halo` | Translucent red outer ring alongside the keyboard outline |
| `--radius-default` | 8px for standard controls |
| `--radius-card` | 16px for resource lists, subjects and grouped panels |
| `--radius-feature` | 24px for the welcome panel, profile feature and larger access forms |
| `--radius-pill` | 999px for filters, search, status and category labels |
| `--quick`, `--motion`, `--reveal` | 150, 200 and 240 ms for feedback, movement and entrances |

The larger radii and circular icon treatments are intentional exceptions to the 8px default. Cards retain their dark outlines and selected cards retain their 2px red border. The progress ring and bars show illustrative data. Bookmark and recent counts still reflect browser activity.

## Checks

- Chrome viewport checks covered 360 × 640, 390 × 844, 768 × 1024, 1024 × 768 and 1440 × 900. All eight screens fit within each viewport width.
- Tested sidebar and mobile navigation, bookmarking, academic navigation, keyboard suggestions, filtering, password visibility, admin dialog cancellation and reduced-motion styles.
- Checked the PDF text layer, next page, zoom, fullscreen and restored page after reload. Rendering and storage logic are unchanged.
- All 31 tests passed with `npm test`. No unexpected console errors appeared during the Chrome checks.

Viewport emulation covers responsive layout. Physical-device tests and a full accessibility audit remain outside these checks.
