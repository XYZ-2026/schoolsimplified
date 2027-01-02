# Academic API v1

Start Express with `npm run dev`. All paths below use the prefix `http://localhost:3000/api/v1`. The public catalogue is read-only. In opted-in development it includes [published managed records](resource-management/README.md), with chapter IDs in summaries and topic and access metadata in detail responses. The separate `GET /api/health` contract is unchanged.

## Identifiers and relationships

A board supports a set of classes. Each profile identifies one board, class, optional stream and medium combination. A subject belongs to a profile, a chapter to a subject and a resource to a chapter. A chapter's `number` is its sample sequence. Subject and chapter counts include only published resources.

- Board IDs are `cbse`, `icse`, `isc`, `maharashtra/ssc` and `maharashtra/hsc`. Classes accept `10` or `class-10`. Classes 9–12 are seeded. Classes 1–8 require additional profiles before they can be selected.
- Use stream IDs `science`, `commerce` and `arts` for senior classes. Omit stream for Classes 9–10. Medium values are `english` or `marathi`, case insensitive. Marathi is available for the Maharashtra boards.
- Profile, subject, chapter and resource IDs are their existing public paths, including the initial slash. Pass each ID through `encodeURIComponent` once for a path segment or use `URLSearchParams` for queries. A resource ID excludes `/preview`. Preserve these keys for bookmarks, recent items and reader positions.
- Profiles carry `key` (board ID), `grade`, `stream`, `medium`, display labels, state where applicable, academic year and syllabus metadata. The local seed uses 2026-27 as an illustrative year. `syllabus.sample` is true and `syllabus.reference` is null. The sample sequence has no official syllabus verification. Chapters have empty `topics` and records have a null `topicId` until topic data exists.

## Endpoints

All operations use GET. The profile filters are `board`, `class`, `stream` and `medium`. Omit unused filters. Blank, duplicate, unsupported and incompatible parameters return 400.

| Path | Parameters and result |
| --- | --- |
| `/boards` | Board IDs, names, state and supported profile combinations for selectors |
| `/boards/:boardId/classes` | Class IDs, slugs and names for one board |
| `/curriculum/streams` | Requires board and class. Returns applicable IDs and names, or an empty array for classes without streams |
| `/curriculum/mediums` | Requires board and class. Optional stream narrows available mediums |
| `/subjects` | Optional profile filters. Returns IDs, names, slugs, artwork keys, profile context, chapterCount and resourceCount |
| `/chapters` | Requires subject. Optional profile filters. Returns ordered chapters for one subject |
| `/chapters/:chapterId` | Optional subject and profile filters. Returns academic context, sequence, topics, resourceCount, categoryIds and categories |
| `/resource-types` | All 13 category IDs and display names listed in the [academic guide](academic/README.md) |
| `/resources` | Paginated published records. Accepts profile filters and the options below |
| `/resources/:resourceId` | One published record by encoded full ID |

Use full IDs or scoped slugs for subject and chapter. A chapter list or detail request that matches multiple contexts needs a more specific profile or full ID. The resource list can span matching profiles. An invalid relationship returns 400. A valid filter with no published matches returns an empty page.

### Resource options

| Parameter | Accepted values |
| --- | --- |
| `subject`, `chapter` | Slug or full ID |
| `type` | Category ID from `/resource-types`, e.g. `notes` |
| `difficulty` | Easy, Intermediate or Advanced, case insensitive |
| `academicYear` | Start year or consecutive year pair, e.g. `2026` or `2026-27` |
| `page`, `limit` | Positive integers. Defaults are 1 and 20. Maximums are 1,000,000 and 100 |
| `sort` | `default` uses stable catalogue order. `title`, `type` and `id` sort ascending. Prefix with `-` for descending. Ties use ascending ID |
| `view` | Omit for full records. `summary` returns IDs, labels and document action fields without the nested profile and detail fields |

Records include `id`, `profileId`, `title`, `subject`, `chapter`, `kind` (category ID), `type` (label), nullable difficulty, format, publication flag and approved `documentUrl`. Full records add the public path, profile, subject and chapter IDs, chapter path, topic ID, academic year, sample description, `documentAvailable` and nullable `createdAt`, `updatedAt` and `publishedAt`. The seed has no recorded timestamps. Seed PDFs share `/assets/sample.pdf`. Uploaded public PDFs use the [controlled delivery route](documents/README.md) and include a display filename in `documentName`. Paid and link entries have no public document URL. Clients cannot override the source.

## Example requests and responses

```http
GET /api/v1/boards/maharashtra%2Fssc/classes
```

```json
{"success":true,"data":[{"id":9,"slug":"class-9","name":"Class 9"},{"id":10,"slug":"class-10","name":"Class 10"}]}
```

```http
GET /api/v1/resources?board=cbse&class=10&chapter=real-numbers&type=notes&limit=1&page=3
```

```json
{"success":true,"data":[],"pagination":{"page":3,"limit":1,"total":2,"totalPages":2}}
```

```http
GET /api/v1/resources/unknown
```

```json
{"success":false,"error":{"code":"RESOURCE_NOT_FOUND","message":"The requested resource was not found."}}
```

Missing and unpublished resources have the same 404 response. Invalid filters use 400 with `INVALID_QUERY`. Unknown v1 paths and unsupported methods use 404 with `ROUTE_NOT_FOUND`. Unexpected errors return a generic 500. All v1 errors use the same envelope.

Further examples to try after starting the server

```http
GET /api/v1/boards
GET /api/v1/curriculum/streams?board=isc&class=12
GET /api/v1/curriculum/mediums?board=maharashtra%2Fhsc&class=11&stream=science
GET /api/v1/subjects?board=isc&class=12&stream=arts&medium=english
GET /api/v1/chapters?board=cbse&class=10&subject=mathematics
GET /api/v1/chapters/%2Fcbse%2Fclass-10%2Fmathematics%2Freal-numbers
GET /api/v1/resource-types
GET /api/v1/resources?board=cbse&class=10&subject=mathematics&chapter=real-numbers&type=worksheets&difficulty=easy&academicYear=2026-27&sort=title
GET /api/v1/resources/%2Fcbse%2Fclass-10%2Fmathematics%2Freal-numbers%2Fnotes%2Fprime-factorisation-explained
```

## Storage and migration

1. `src/data/catalog.mjs` and `resources.mjs` generate local fixtures and public routes. `src/repositories/catalog.repository.mjs` maps them to flat records and filters publication before sorting, counting and paging.
2. `src/app.js` injects the repository into `createCatalogService`. The service checks academic relationships, resolves context and restricts document sources. Routes select allowed parameters, middleware validates them and controllers format JSON.
3. To switch storage, implement the same asynchronous repository methods. Return public profile and type arrays from `profiles()` and `types()`, validate public paths with `hasRoute(path)`, and supply `subjects(profileIds, subject)`, `chapters(profileIds, subject, chapter)` and `resource(id)`. Return null for unavailable records. Implement `resources({ profileIds, subject, chapter, type, difficulty, academicYear, sort, offset, limit })` returning `{ items, total }` before applying the page limit to the count.
4. Preserve public IDs separately from internal database keys. Store a stable sequence, index profile and publication filters, enforce publication in route, count and record queries, and return only public fields. Keep credentials server-side. Inject the approved adapter in `src/app.js` and run `npm test` against equivalent fixtures. Controllers and browser URLs stay unchanged.

## Browser integration

`public/js/services/academic-api.mjs` owns transport, timeouts and paginated reads. `public/js/catalog.mjs` adapts API data for existing screens. Profile selectors use the combinations returned by boards. Discovery loads one profile, chapter pages fetch chapter summaries and the reader requests a resource by ID. Collections resolve saved paths on demand. Failed reads show a retry action.

The [search APIs](search/README.md) handle matching, ranking, suggestions and paging. The development editor still scans published summaries for picker options and disposable examples. Onboarding uses public profile choices. Account persistence, authorization, uploads and live storage remain separate future work.
