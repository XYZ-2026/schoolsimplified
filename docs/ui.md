# School Simplified UI guide

See the [academic experience guide](experience/README.md) for the illustration inventory, chapter sequence, feedback states and mobile filter drawer.

See the [visual review and design tokens](polish/README.md) for the refined components and desktop and mobile comparisons.

Run `npm run dev` and open [/dev/](http://localhost:3000/dev/) to try the controls. Express mounts the files in `preview/` only when the application environment is development. Set `NODE_ENV=production` for deployment, including when using `npm start`. The start script alone does not select production.

## Adding a page

Use the document head in `public/index.html` as a starting point. Load global.css, components.css, layout.css and your page stylesheet in that order. Give the body a single `<div id="app"></div>` and load a page module with `type="module"`.

```js
import { mountLayout } from "/js/layout.js";
import { subjectCard } from "/js/components.js";

const main = mountLayout("Subjects", `
  <h1>Subjects</h1>
  <section class="stack">
    <h2>Science</h2>
    <div class="grid">${subjectCard("Physics", 14, "physics")}</div>
  </section>
`);
```

Call mountLayout once per document. It returns the main element and installs navigation, the guest menu, the breadcrumb, global search and dialog behavior. Template functions accept trusted local markup and display strings. Use DOM textContent for dynamic external values. Add icons in icons.js and navigation entries in layout.js. Entries without a link open a future-feature dialog. Tests is reserved for the assessment team.

The [account pages](auth/README.md) share the wordmark and use a standalone form layout. Open /dev/#auth-states in development to see all feedback examples.

Use the custom properties in global.css for color, radius and spacing. Use .row for wrapping actions, .stack for vertical groups and .grid for responsive cards. The bottom bar switches to a sidebar at 768px. The sidebar starts expanded at 1100px. The toggle changes it for the current page.

## Component reference

See [preview.js](../preview/preview.js) for markup and [main.js](../public/js/main.js) for event handling.

| Component | Usage |
| --- | --- |
| Buttons | Use a native button with .button, add .secondary for an outline or use .icon-button with an accessible name. Use disabled for unavailable actions. |
| Text, password and select | Wrap the native input or select in label.field with its visible label. Connect validation hints with aria-describedby and set aria-invalid. |
| Search | search() submits the q field to /search. The mobile search icon opens that page. |
| Subject | subjectCard(name, chapters, art, path, count) takes a subject illustration or icon key, destination and published resource count. Omit path for a preview placeholder. |
| Academic resources | See library.js for resourceCard with path, format, metadata and actions, plus the standalone bookmark button, filter controls and grouped lists. |
| Selectable card | Use a button.card and toggle aria-pressed. The selected border is 2px red. |
| PDF and resource | Wrap resourceCard({ title, subject, type, size, saved }) in .card.resource-list. Size is in MB. The .pdf indicator identifies the format. The bookmark button emits bookmarkchange after toggling aria-pressed. |
| Student profile | Use .card.profile with .avatar, a strong name and small class details. |
| Statistics | Use .card.stat with a text label followed by a strong value. |
| Tabs | tabs(labels, id) controls one dynamic panel with matching id, role="tabpanel", tabindex="0" and initial aria-labelledby="{id}-0". Listen for tabchange on the panel. event.detail contains the selected tab ID. Left, Right, Home and End activate tabs. |
| Breadcrumb | breadcrumbs(title) links home and marks the current page. The desktop header includes it automatically. |
| Dialog | A button with data-future="Feature name" opens the shared native dialog. Escape or Close returns focus. |
| Dropdown | dropdown(label, actions, name) takes trigger markup, button markup and an accessible name. Tab to actions. Escape, leaving the menu or choosing an action closes it. |
| Feedback | empty(message) provides a status message. Use .loading with role="status" and .error with role="alert" for dynamic failures. Reduced motion disables the spinner animation. |

## Reference screenshots

[360 × 640](screenshots/study-360.png) · [390 × 844](screenshots/study-390.png) · [768 × 1024](screenshots/study-768.png) · [1024 × 768](screenshots/study-1024.png) · [1440 × 900](screenshots/study-1440.png)

[Desktop preview](screenshots/preview-1440.png) · [Mobile preview](screenshots/preview-390.png)
