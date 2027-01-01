const { before, after, test } = require("node:test");
const { once } = require("node:events");
const assert = require("node:assert/strict");
const app = require("../src/app");
const { profiles, resources, drafts, categories } = require("../src/data/catalog.mjs");

let server, base;
before(async () => {
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = "http://127.0.0.1:" + server.address().port;
});
after(() => server.close());

async function request(path, status = 200, options) {
  const response = await fetch(base + "/api/v1/" + path, options);
  assert.equal(response.status, status, path);
  const body = await response.json();
  assert.equal(body.success, status === 200, path);
  if (!body.success) {
    assert.deepEqual(Object.keys(body.error).sort(), ["code", "message"]);
    assert.ok(body.error.message && body.error.code);
    assert.equal(body.data, undefined);
  }
  return body;
}

test("board and class identifiers preserve every supported profile", async () => {
  const { data } = await request("boards");
  assert.deepEqual(data.map(b => b.id), ["cbse", "icse", "isc", "maharashtra/ssc", "maharashtra/hsc"]);
  assert.deepEqual(data.flatMap(b => b.profiles.map(p => p.id)), profiles.map(p => p.path));
  for (const board of data) {
    const classes = await request("boards/" + encodeURIComponent(board.id) + "/classes");
    assert.deepEqual(classes.data.map(c => c.id), [...new Set(board.profiles.map(p => p.grade))]);
  }
  await request("boards/missing/classes", 404);
});

test("streams and mediums respect class and board eligibility", async () => {
  const streams = await request("curriculum/streams?board=isc&class=class-12");
  assert.deepEqual(streams.data.map(s => s.id), ["science", "commerce", "arts"]);
  assert.deepEqual((await request("curriculum/streams?board=icse&class=9")).data, []);
  const mediums = await request("curriculum/mediums?board=maharashtra%2Fhsc&class=11&stream=arts");
  assert.deepEqual(mediums.data.map(m => m.id), ["english", "marathi"]);
  await request("curriculum/streams?board=isc", 400);
  await request("curriculum/mediums?board=cbse&class=10&stream=science", 400);
});

test("profile subjects and ordered chapters count published resources only", async () => {
  for (const p of profiles) {
    const query = new URLSearchParams({ board: p.key, class: p.grade, medium: p.medium });
    if (p.stream) query.set("stream", p.stream);
    const subjects = (await request("subjects?" + query)).data;
    assert.deepEqual(subjects.map(s => [s.id, s.chapterCount, s.resourceCount]),
      p.subjects.map(s => [s.path, s.chapters.length, s.items.length]));
  }
  const chapters = (await request("chapters?board=cbse&class=10&subject=mathematics")).data;
  assert.equal(chapters[0].slug, "real-numbers");
  assert.deepEqual(chapters.map(c => c.number), chapters.map((_, i) => i + 1));
  const chapter = (await request("chapters/" + encodeURIComponent(chapters[0].id))).data;
  assert.equal(chapter.profile.id, "/cbse/class-10");
  assert.ok(chapter.categories.some(t => t.id === "notes"));
  await request("chapters?subject=mathematics", 400);
  await request("chapters/real-numbers?subject=science", 404);
  await request("chapters/missing", 404);
});

test("categories, combined filters, document metadata and empty pages", async () => {
  const types = (await request("resource-types")).data;
  assert.equal(types.length, 13);
  assert.deepEqual(types.map(t => t.id), Object.keys(categories));
  const result = await request("resources?board=cbse&class=10&medium=english&subject=mathematics"
    + "&chapter=real-numbers&type=worksheets&difficulty=easy&academicYear=2026-27");
  assert.equal(result.pagination.total, 1);
  const item = result.data[0];
  assert.equal(item.kind, "worksheets");
  assert.equal(item.difficulty, "Easy");
  assert.equal(item.documentUrl, "/assets/sample.pdf");
  assert.equal(item.documentAvailable, true);
  assert.deepEqual((await request("resources/" + encodeURIComponent(item.id))).data, item);
  const link = (await request("resources?type=textbooks&limit=1")).data[0];
  assert.equal(link.documentAvailable, false);
  assert.equal(link.documentUrl, null);
  assert.deepEqual(await request("resources?academicYear=2025"), {
    success: true, data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
  });
});

test("published pages cover every public ID in order and drafts have no public route", async () => {
  const ids = [];
  for (let page = 1; page <= Math.ceil(resources.length / 100); page++) {
    const { data, pagination } = await request("resources?limit=100&view=summary&page=" + page);
    assert.deepEqual(pagination, { page, limit: 100, total: resources.length, totalPages: Math.ceil(resources.length / 100) });
    assert.ok(data.every(item => item.published && !item.profile));
    ids.push(...data.map(item => item.id));
  }
  assert.deepEqual(ids, resources.map(r => r.path));
  assert.ok(drafts.length && drafts.every(d => !ids.includes(d.path)));
  const draft = drafts[0].path;
  const missing = await request("resources/unknown", 404);
  assert.deepEqual(await request("resources/" + encodeURIComponent(draft), 404), missing);
  for (const path of [draft, draft + "/preview", "/src/data/catalog.mjs"]) {
    assert.equal((await fetch(base + path)).status, 404);
  }
});

test("sort order has stable ID tie breaks across page boundaries", async () => {
  for (const sort of ["title", "-title", "type", "-id"]) {
    const query = "resources?sort=" + sort;
    const first = (await request(query + "&limit=5")).data;
    const second = (await request(query + "&limit=5&page=2")).data;
    const all = (await request(query + "&limit=10")).data;
    assert.deepEqual([...first, ...second], all);
    const field = sort.replace("-", "");
    for (let i = 1; i < all.length; i++) {
      const a = all[i - 1], b = all[i];
      const cmp = a[field].localeCompare(b[field], "en");
      assert.ok(cmp ? (sort.startsWith("-") ? cmp > 0 : cmp < 0) : a.id < b.id);
    }
  }
});

test("reject malformed filters, incompatible relationships, URL overrides and writes", async () => {
  for (const query of ["page=0", "page=2.5", "page=1&page=2", "limit=101", "sort=random", "class=13",
    "board=", "board=unknown", "board=isc&class=9", "board=cbse&medium=marathi", "stream=other",
    "board=icse&stream=science", "subject=science&chapter=real-numbers", "subject=missing",
    "chapter=missing", "difficulty=unknown", "academicYear=2026-29", "type=unknown", "view=drafts",
    "documentUrl=https://example.org", "published=false"]) {
    await request("resources?" + query, 400);
  }
  await request("resources/%ZZ", 400);
  await request("resources/%2Fetc%2F..", 400);
  await request("resources", 404, { method: "POST" });
  await request("resources", 400, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{" });
});
