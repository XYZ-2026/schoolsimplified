# Academic browsing and dropdowns

The public study pages use the existing academic routes and server data. The study header displays the selected profile label and sample catalogue notice. The dashboard loads its own workspace stylesheet and does not load the academic refinements.

## Chrome screenshots

| Screen | Desktop | Mobile |
| --- | --- | --- |
| Study resources before | [1440 × 900](before-1440.png) | [360 × 640](before-360.png) |
| Study resources after | [1440 × 900](discovery-1440.png) | [360 × 640](discovery-360.png) |
| Expanded board selector | [1440 × 900](board-1440.png) | [360 × 640](board-360.png) |
| Subjects | [1440 × 900](subjects-1440.png) | [360 × 640](subjects-360.png) |
| Chapter listing | [1440 × 900](subject-1440.png) | [360 × 640](subject-360.png) |
| Chapter resource hub | [1440 × 900](chapter-1440.png) | [360 × 640](chapter-360.png) |
| Resource category | [1440 × 900](category-1440.png) | [360 × 640](category-360.png) |
| Resource details | [1440 × 900](detail-1440.png) | [360 × 640](detail-360.png) |
| Search results | [1440 × 900](search-1440.png) | [360 × 640](search-360.png) |

## Reusing the control

Call `enhanceSelects(root)` from `public/js/academic-select.js` after rendering a group of labelled single selects. Use the existing `label.field` markup with the visible label text first and a select child. The native select owns the value, disabled options, validation and form submission. The component dispatches bubbling input and change events when the value changes. After replacing controls, call `focusControl(select)` to focus the visible control. Keep native controls for multiple selection, forced colors and browsers without popover support.

The select-only combobox keeps DOM focus on its trigger. It tracks the highlighted option with aria-activedescendant and marks the committed value with aria-selected. Use Enter or Space to open and commit, arrows to navigate, Home or End to jump, or type a prefix. Escape dismisses without committing. Tab dismisses and moves focus. The popover opens above or below the field according to available space. Long lists scroll independently.

## Verification

Chrome checks covered widths of 360, 390, 768, 1024 and 1440 pixels. Checks included academic dependencies, category and sort changes, server search, resource details, PDF navigation, keyboard handling and reduced motion. Additional checks covered touch emulation, disabled options, validation and reset, and forced-colors native selection. The dashboard screenshots matched the previous UI at 360 and 1440 pixels with the same browser activity. Physical devices and screen readers were not tested.
