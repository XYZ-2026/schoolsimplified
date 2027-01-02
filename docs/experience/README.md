# School Simplified · Academic experience

## Before and after

Chrome screenshots use a 1440 × 900 desktop and a 360 × 640 phone viewport. The desktop and mobile pairs use the same routes and catalogue data.

| Page | Desktop | Mobile |
| --- | --- | --- |
| Subject and chapter order | [Before](before-subject-1440.png) · [After](subject-1440.png) | [Before](before-subject-360.png) · [After](subject-360.png) |
| Chapter resource hub | [Before](before-chapter-1440.png) · [After](chapter-1440.png) | [Before](before-chapter-360.png) · [After](chapter-360.png) |
| Search | [Before](before-search-1440.png) · [After](search-1440.png) | [Before](before-search-360.png) · [After](search-360.png) |
| Empty bookmarks | [Before](before-bookmarks-1440.png) · [After](bookmarks-1440.png) | [Before](before-bookmarks-360.png) · [After](bookmarks-360.png) |

## Mobile filter drawer

[Open the drawer](drawer-360.png) → [Select a board](drawer-board-360.png) → [Review the count](selected-360.png) → [Apply filters](filtered-360.png)

The demonstration starts at `/search?q=trigonometry&sort=title&limit=5&page=2`. Selecting CBSE and Class 10 narrows 33 resources to nine. Apply commits the selection, preserves the query, sort and page size, and starts at the first page. Clear filters resets the draft. Close or Escape discards it. The dialog reuses the existing controls, obtains counts and dependent choices from the same search API, and restores focus to the opener.

## Additional screenshots

| View | Desktop | Mobile |
| --- | --- | --- |
| Expanded chapter | [View](expanded-1440.png) | [View](expanded-360.png) |
| Science stream | [View](science-1440.png) | [View](science-360.png) |
| Commerce stream | [View](commerce-1440.png) | [View](commerce-360.png) |
| Arts stream | [View](arts-1440.png) | [View](arts-360.png) |
| Subject grid and filters | [View](loading-subjects-1440.png) | [View](loading-subjects-360.png) |
| Chapter timeline | [View](loading-chapters-1440.png) | [View](loading-chapters-360.png) |
| Resource list | [View](loading-resources-1440.png) | [View](loading-resources-360.png) |
| Pending search | [View](loading-search-1440.png) | [View](loading-search-360.png) |
| Empty category | [View](empty-category-1440.png) | [View](empty-category-360.png) |
| No matches | [View](no-results-1440.png) | [View](no-results-360.png) |
| Failed catalogue request | [View](error-1440.png) | [View](error-360.png) |
| Bookmark notification | [View](toast-1440.png) | [View](toast-360.png) |
| Filtered search | [View](filtered-1440.png) | [View](filtered-360.png) |

[Collapsed navigation tooltip](sidebar-1440.png) · [Mobile resource actions](detail-actions-360.png)

The browser test held real requests pending to capture skeletons. It intercepted responses to exercise the unavailable catalogue and empty category. No delay or failure fixture is shipped in the application.

## Illustration inventory

[View all 19 illustrations](illustrations.png)

The image paths below are relative to `public/assets/images/`. The existing four illustrations are reused. The new SVGs live in `subjects/`. Selection uses the subject name across boards and preserves the catalogue identifiers.

| Subject | Illustration | File |
| --- | --- | --- |
| Mathematics | Coordinate graph | math.svg |
| Science | Microscope | subjects/science.svg |
| Physics | Atom | physics.svg |
| Chemistry | Flask and test tube | chemistry.svg |
| English | Open book | book.svg |
| Accountancy | Ledger and calculator | subjects/accountancy.svg |
| Business Studies | Briefcase | subjects/business-studies.svg |
| Economics | Rising graph and rupee | subjects/economics.svg |
| History | Classical building | subjects/history.svg |
| Geography | Globe | subjects/geography.svg |
| Political Science | Ballot box | subjects/political-science.svg |

Additional artwork is ready for Biology (leaf and DNA), Computer Science (laptop), Commerce (storefront), Sociology (social network), Psychology (brain), Hindi (letter and speech bubble) and Marathi (notebook and pencil). Their filenames are biology.svg, computer-science.svg, commerce.svg, sociology.svg, psychology.svg, hindi.svg and marathi.svg in the subjects directory. The fallback is subjects/generic.svg, a graduation cap. These assets add no new courses.

## Behavior and verification

- The chapter sequence follows the server response. Each list item exposes its stable chapter ID for a future completion adapter. No progress is inferred from visits. Category totals use only published records.
- Ctrl+K or Command+K focuses search. When the search field is hidden, the shortcut opens the existing search route and focuses the input. Collapsed navigation labels work with pointer hover and keyboard focus.
- The toast uses a polite live region and one dismissible message. A failed storage write restores the previous bookmark state. Download feedback acknowledges the request. Copy feedback waits for the Clipboard API. Reading preference feedback follows a successful PDF render and storage attempt.
- Chrome checks at 360 × 640, 390 × 844, 768 × 1024, 1024 × 768 and 1440 × 900 covered navigation, search, responsive layout, bookmarks, recent activity and PDF page restoration. Touch emulation covered draft selection, apply, clear and dismissal. Additional checks covered keyboard focus, reduced motion, storage failure, catalogue retry and a denied clipboard.
- The dashboard matched its previous screenshots pixel for pixel at 360 and 1440 pixels with identical local activity. The workspace layout and dashboard files remain unchanged.
- Physical devices, other browser engines and assistive technology speech output were not tested. The successful copy path was exercised with an isolated clipboard stub. The download action was verified through Chrome's download event.
