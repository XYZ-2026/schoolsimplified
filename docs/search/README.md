# Academic search

Run `npm run dev` and open [the search page](http://localhost:3000/search?q=trigonometry&board=cbse&class=10). Run `npm test` for API, catalogue and reader coverage.

## HTTP contract

`GET /api/v1/search` returns one page of published [resource records](../academic-api.md), applied filters, counts and pagination. An omitted or blank query browses all eligible records. Pass each parameter once.

| Parameter | Accepted values |
| --- | --- |
| q | Up to 120 UTF-16 code units. All query words must match token prefixes somewhere in the record |
| board, class, stream, medium | Catalogue IDs such as cbse, 10, science and english. Omit stream for Classes 9–10 |
| subject, chapter | Slug or encoded full path within the selected profile |
| type, difficulty, year | Category ID, Easy/Intermediate/Advanced and a start year or consecutive pair such as 2026-27 |
| page, limit | Page 1–1,000,000 and size 1–100. Defaults are 1 and 20 |
| sort | `relevance` by default, `title` ascending, `-title` descending or `type` for the existing category sort |

`GET /api/v1/search?q=trigonometry&board=cbse&class=10&page=1&limit=20` returns nine records. The metadata excerpt below omits the data and facets arrays.

```json
{
  "success": true,
  "pagination": { "page": 1, "limit": 20, "total": 9, "totalPages": 1 },
  "filters": { "q": "trigonometry", "board": "cbse", "class": 10, "sort": "relevance" }
}
```

Each key in `facets` holds options such as `{"value":"cbse","label":"CBSE","count":9}`. Counts use the query and preceding selectors in board, class, stream, medium, subject, chapter, type, difficulty and year order. This keeps alternative branches available. The result total applies all filters before paging. An out-of-range page returns 200 with an empty data array and the requested page. Zero matches yields zero total pages.

`GET /api/v1/search/suggestions?q=trig&board=cbse&class=10&limit=3` accepts the same academic filters and requires a nonblank query. It defaults to six suggestions and allows up to ten. Page and sort are unsupported.

```json
{"success":true,"data":["Trigonometry","Trigonometry · Worksheets","Trigonometry · Answer keys"]}
```

Suggestions use real chapter, topic, subject, title and category labels. Prefixes at the beginning of a label rank above other word boundaries. Normalized duplicates collapse into one label.

Invalid combinations, duplicate parameters, unsupported keys, invalid sorting and excessive lengths return 400. For example, `GET /api/v1/search?limit=101` returns

```json
{"success":false,"error":{"code":"INVALID_QUERY","message":"Invalid limit."}}
```

## Ranking and storage

The first valid request builds a shared in-memory index from the catalogue repository. Only published, non-archived records are eligible. Unicode NFKC normalization, lowercasing and punctuation splitting retain letters, combining marks and numbers. Search intersects word-prefix matches across title, chapter, topic, subject, description, category, board, class, stream, medium, year and difficulty. User text never becomes an executable regular expression.

Ranking prioritizes exact normalized titles, whole phrases within a field, title word hits, chapter or topic hits, subject hits and description or category hits, in that order. Ascending resource ID resolves ties. Update sorting is unavailable because the demonstration records have no genuine timestamps.

Restart Express after changing fixtures. Filter counts scan indexed rows and prefix lookup scans the vocabulary. The [local resource manager](../resource-management/README.md) increments a revision on publication, public edits and archival. Search and suggestions rebuild the shared index lazily on the next request. Preserve the same validation, visibility, document-source and ordering guarantees.

## Browser behavior

The page requests a single result page and optional suggestions. Inputs wait 300 ms for results and 150 ms for suggestions. New input cancels stale requests. Arrow keys select suggestions, Enter accepts and Escape dismisses. URL state survives refresh and history traversal. Older links using display labels, `grade=Class+10` or `sort=default` are translated by the page. The application stores no student search history. Shareable URLs can appear in browser history.

| Chrome viewport | Filtered results | Suggestions |
| --- | --- | --- |
| Desktop 1440 × 900 | [Results](results-1440.png) | [Suggestions](suggestions-1440.png) |
| Mobile 360 × 800 | [Results](results-360.png) | [Suggestions](suggestions-360.png) |

## Measured performance

Windows, Node.js 24.18.0, Intel Core Ultra 5 125H, 1,273 published records. The first HTTP request for trigonometry took 66.42 ms including index creation. For each row a Node client in the Express process made 10 warm-up requests followed by 100 sequential requests over IPv4 loopback. Timings cover fetch through JSON parsing. Values are the 50th and 95th sorted observations. Browser debounce, rendering and external network latency are excluded.

| Request under `/api/v1/search` | Median | p95 |
| --- | ---: | ---: |
| First page without filters | 15.42 ms | 16.62 ms |
| `?q=trigonometry` | 15.47 ms | 17.30 ms |
| `?q=trigonometry&board=cbse&class=10` | 15.40 ms | 16.98 ms |
| `?q=real+numbers+study+notes` | 15.39 ms | 16.48 ms |
| `/suggestions?q=trig` | 15.47 ms | 16.36 ms |

These local timings describe sequential requests on the demonstration dataset. Concurrent production capacity remains unmeasured.
