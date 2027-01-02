const { test, before, after } = require("node:test");
const { once } = require("node:events");
const assert = require("node:assert/strict");
const app = require("../src/app");
const { createIndex, normalize } = require("../src/utils/search-index");
const { repository } = require("../src/repositories/catalog.repository.mjs");

let server, base;
before(async () => {
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = "http://127.0.0.1:" + server.address().port + "/api/v1/search";
});
after(() => server.close());

async function get(query, status = 200) {
  const res = await fetch(base + query);
  assert.equal(res.status, status, query);
  const body = await res.json();
  assert.equal(body.success, status === 200);
  if (status !== 200) assert.ok(body.error.code && body.error.message);
  return body;
}

test("exact title and complete phrase lead partial and cross-field matches", async () => {
  const result = await get("?q=real+numbers+study+notes");
  assert.equal(result.data[0].title, "Real Numbers · Study notes");
  const partial = await get("?q=ReAl+++nUmB");
  assert.ok(partial.pagination.total > 1);
  assert.ok(partial.data.every(r => r.chapter === "Real Numbers"));
  assert.equal((await get("?q=cbse+prime+math")).data[0].title, "Prime factorisation explained");
  const normalized = await get("?q=REAL..numbers-stuDY%20notes");
  assert.deepEqual(normalized.data, result.data);
  assert.deepEqual((await get("?q=real+numbers+study+notes")).data, result.data);
});

test("index ranks field tiers and preserves Marathi, combining marks and Unicode forms", async () => {
  const profiles = await repository.profiles();
  const sample = (await repository.searchRecords())[0];
  const variants = [
    { title: "Ruby" }, { title: "Ruby guide" }, { title: "Rubystone" },
    { chapter: "Rubystone" }, { subject: "Rubystone" }, { description: "Rubystone" },
    { topic: "मराठी गणित" }, { published: false, title: "Ruby" },
    { archived: true, title: "Ruby" }, { status: "archived", title: "Ruby" },
  ];
  const index = createIndex(variants.map(v => ({ ...sample, ...v })), profiles);
  assert.equal(index.rows.length, 7);
  const { rank, matches } = index.match("ＲＵＢＹ");
  assert.equal(matches.size, 6);
  const scores = index.rows.slice(0, 6).map(rank);
  for (let i = 1; i < scores.length; i++) assert.ok(scores[i - 1] > scores[i]);
  assert.equal(index.match("मराठी, गणि").matches.size, 1);
  assert.equal(normalize("  गणित!  "), "गणित");
  assert.equal(normalize("café"), normalize("café".normalize("NFD")));
});

test("filters, applied values and cascading counts precede pagination", async () => {
  const query = "?q=trigonometry&board=cbse&class=10&medium=english&subject=mathematics&chapter=trigonometry";
  const result = await get(query + "&type=worksheets&difficulty=easy&year=2026&limit=1");
  assert.equal(result.filters.year, "2026-27");
  assert.equal(result.pagination.total, 1);
  assert.equal(result.data[0].kind, "worksheets");
  assert.equal(result.facets.board.find(o => o.value === "cbse").count, 9);
  const arts = await get("?board=maharashtra%2Fhsc&class=12&stream=arts&medium=marathi&q=history");
  assert.ok(arts.data.length && arts.data.every(r => r.profile.medium === "Marathi" && r.subject === "History"));
  assert.equal((await get("?year=2024")).pagination.total, 0);
});

test("stable paging, title directions and out-of-range pages", async () => {
  for (const sort of ["relevance", "title", "-title", "type"]) {
    const query = "?q=trig&sort=" + sort;
    const first = await get(query + "&limit=10");
    const second = await get(query + "&limit=10&page=2");
    const all = await get(query);
    assert.deepEqual([...first.data, ...second.data], all.data);
    assert.deepEqual(await get(query), all);
    assert.equal(all.pagination.limit, 20);
    if (sort.endsWith("title")) {
      const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });
      for (let i = 1; i < all.data.length; i++) {
        const a = all.data[i - 1], b = all.data[i];
        const cmp = collator.compare(a.title, b.title);
        assert.ok(cmp ? (sort === "title" ? cmp < 0 : cmp > 0) : a.id < b.id);
      }
    }
  }
  const last = await get("?q=trigonometry&page=3");
  assert.deepEqual(last.data, []);
  assert.deepEqual(last.pagination, { page: 3, total: 33, limit: 20, totalPages: 2 });
});

test("suggestions deduplicate real labels, respect filters and enforce limits", async () => {
  const { data } = await get("/suggestions?q=trig&board=cbse&class=10");
  assert.equal(data[0], "Trigonometry");
  assert.ok(data.includes("Trigonometry · Worksheets"));
  assert.equal(new Set(data.map(normalize)).size, data.length);
  assert.ok(data.length <= 6);
  assert.equal((await get("/suggestions?q=trig&limit=2")).data.length, 2);
  assert.deepEqual((await get("/suggestions?q=trig&board=isc&stream=arts")).data, []);
  assert.deepEqual((await get("/suggestions?q=editorial")).data, []);
});

test("only published records are searchable, empty searches and misses are consistent", async () => {
  const { pagination, data } = await get("?limit=100");
  assert.equal(pagination.total, 1273);
  assert.ok(data.every(r => r.published));
  for (const q of ["editorial draft", "unknownword", "(.*)+", "मराठी"]) {
    const result = await get("?q=" + encodeURIComponent(q));
    assert.deepEqual(result.data, []);
    assert.equal(result.pagination.totalPages, 0);
  }
});

test("malformed, duplicate, overlong and incompatible inputs return structured 400 errors", async () => {
  for (const query of ["?q=" + "x".repeat(121), "?q=%00", "?q=x&q=y", "?year=2025-28",
    "?class=13", "?board=icse&class=12", "?board=cbse&medium=marathi", "?subject=history&chapter=real-numbers",
    "?page=-1", "?limit=101", "?sort=updated", "?published=false", "?type=unknown",
    "/suggestions", "/suggestions?q=trig&limit=11", "/suggestions?q=x&page=1"]) {
    await get(query, 400);
  }
});
