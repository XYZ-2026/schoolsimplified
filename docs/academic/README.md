# Academic catalogue

This is a UI fixture. Topic names, chapter positions, categories and resource counts illustrate navigation. They do not describe an official or complete syllabus. The medium selector models the academic profile. It does not translate the interface or the study guide.

## Routes

All pages support direct GET requests and reloads. The [server seed](../../src/data/catalog.mjs) defines the valid paths. The [browser adapter](../../public/js/catalog.mjs) resolves them using the [academic APIs](../academic-api.md). Unknown combinations return 404.

| Path | Purpose |
| --- | --- |
| `/` | Discovery. Optional profile parameter holds an encoded profile path. The initial default is CBSE Class 10. |
| `/subjects` | Subjects for the last local profile |
| `/search?q=Trigonometry` | [Server search](../search/README.md) supports board, class, stream, medium, subject, chapter, type, difficulty and year. |
| `/bookmarks`, `/recent` | Browser-local collections accessible from the sidebar and avatar menu |
| `/{profile}` | Explicit profile and its subjects |
| `/{profile}/{subject}` | Ordered sample chapters with in-page search |
| `/{profile}/{subject}/{chapter}` | Chapter hub with available categories |
| `/{profile}/{subject}/{chapter}/{category}` | Published resources in one category |
| `/{profile}/{subject}/{chapter}/{category}/{resource}` | Resource details |
| `/{profile}/{subject}/{chapter}/{category}/{resource}/preview` | PDF.js reader for published PDF items |
| `/assets/sample.pdf` | Original two-page example study guide used for every download and sample textbook link |

Profiles start with the board prefix and `class-{number}`. Append `/science`, `/commerce` or `/arts` for Classes 11–12. For Maharashtra, append `/marathi` after class or stream for Marathi medium. English is the default.

| Prefix | Classes | Example |
| --- | --- | --- |
| cbse | 9–12 | /cbse/class-10/mathematics/real-numbers/notes |
| icse | 9–10 | /icse/class-9/mathematics |
| isc | 11–12 | /isc/class-12/arts/history |
| maharashtra/ssc | 9–10 | /maharashtra/ssc/class-10/mathematics |
| maharashtra/hsc | 11–12 | /maharashtra/hsc/class-11/commerce/marathi/accountancy |

Category slugs are notes, ncert, questions, past-papers, sample-papers, worksheets, formulas, question-banks, revision, textbooks, mind-maps, lab-manuals and answer-keys. Only populated categories have routes. Lists accept sort values default, title or type and a limit for incremental display.

To print every generated route from the repository root, run

```sh
node --input-type=module -e "import {routes} from './src/data/catalog.mjs'; for (const path of routes.keys()) console.log(path)"
```

## Data and behavior

The board table supplies valid grades and mediums. Topic templates supply subjects and chapters for each stream. Express exposes only published fixtures in counts, lists, details and routes. Search requests one result page at a time.

The [PDF.js reader](../reader/README.md) renders the shared study guide. Bookmarks and local reading positions use resource paths, so preserve those paths or migrate keys when changing the data source.

## Screenshots

| Page | Desktop | Mobile |
| --- | --- | --- |
| Discovery | [1440 × 900](discovery-1440.png) | [360 × 640](discovery-360.png) |
| Subject listing | [1440 × 900](subjects-1440.png) | [360 × 640](subjects-360.png) |
| Subject detail | [1440 × 900](subject-1440.png) | [360 × 640](subject-360.png) |
| Chapter hub | [1440 × 900](chapter-1440.png) | [360 × 640](chapter-360.png) |
| Category | [1440 × 900](category-1440.png) | [360 × 640](category-360.png) |
| Resource detail | [1440 × 900](detail-1440.png) | [360 × 640](detail-360.png) |
| Search | [1440 × 900](../search/results-1440.png) | [360 × 800](../search/results-360.png) |
| Reader | [1440 × 900](../reader/reader-1440.png) | [360 × 640](../reader/reader-360.png) |
