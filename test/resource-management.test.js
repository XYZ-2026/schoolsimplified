const { test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const fs = require("node:fs/promises");
const { join } = require("node:path");
const { tmpdir } = require("node:os");
const { createApp } = require("../src/app");
const { localAccess } = require("../src/middleware/development-access");

const admin = "/api/v1/admin/resources";
const subjectId = "/cbse/class-10/mathematics";
const chapterId = subjectId + "/real-numbers";
const draft = { title: "Zephyrtest", description: "Divisibility", type: "lab-manuals",
  year: 2026, profileId: "/cbse/class-10", subjectId, chapterId };
const documentUrl = "/assets/sample.pdf";

async function fixture(t) {
  const directory = await fs.mkdtemp(join(tmpdir(), "school-admin-"));
  let server;
  async function close() {
    if (server) await new Promise(resolve => server.close(resolve));
  }
  t.after(async () => {
    await close();
    await fs.rm(directory, { force: true, recursive: true });
  });
  async function start(env = "development", enableAdmin = "true") {
    await close();
    server = createApp({ env, enableAdmin, directory }).listen(0, "127.0.0.1");
    await once(server, "listening");
  }
  const url = path => "http://127.0.0.1:" + server.address().port + path;
  async function api(path, status = 200, method = "GET", body, headers = {}) {
    const response = await fetch(url(path), { method, body: JSON.stringify(body),
      headers: { "Content-Type": "application/json", ...headers } });
    const payload = await response.json();
    assert.equal(response.status, status, path + " " + JSON.stringify(payload.error));
    assert.equal(payload.success, status < 400);
    if (status >= 400) assert.deepEqual(Object.keys(payload.error).sort(), ["code", "message"]);
    return payload;
  }
  const create = async (values = {}) => (await api(admin, 201, "POST", { ...draft, ...values })).data;
  return { start, url, api, create, directory };
}

test("opt-in, loopback, direct host and origin are required and production is isolated", async t => {
  const { api, start, url, create } = await fixture(t);
  await start("development", "false");
  await api(admin, 404);
  await start();
  for (const headers of [{ origin: "https://example.org" }, { "sec-fetch-site": "cross-site" },
    { "x-forwarded-for": "127.0.0.1" }]) await api(admin, 403, "POST", draft, headers);
  for (const [remoteAddress, host] of [["192.0.2.1", "localhost"], ["127.0.0.1", "localhost.example.org"]]) {
    localAccess({ socket: { remoteAddress }, get: key => key === "host" ? host : null }, {},
      error => assert.equal(error.status, 403));
  }
  const item = await create({ documentUrl });
  for (const action of ["submit-review", "publish"]) await api(admin + "/" + item.id + "/" + action, 200, "POST");
  assert.equal((await fetch(url("/data/development/resources.json"))).status, 404);
  await start("production");
  await api(admin, 404);
  await api(admin, 404, "POST", draft);
  for (const path of [item.path, "/admin", "/dev/workspace/admin.js"]) assert.equal((await fetch(url(path))).status, 404);
  assert.equal((await api("/api/v1/search?q=Zephyrtest")).pagination.total, 0);
});

test("rejects malformed, unknown, prohibited, incompatible and unapproved input", async t => {
  const { start, api, url, create } = await fixture(t);
  await start();
  for (const change of [{ title: "" }, { description: [] }, { subjectId: "/cbse/class-10/science" },
    { profileId: "/cbse/class-11/science" }, { chapterId: "../" }, { type: "bogus" }, { status: "Published" },
    { id: "x" }, { year: "2026" }, { access: "all" }, { topic: {} }, { updatedAt: null }, { private: true },
    { documentUrl: "https://example.org/doc.pdf" }, { documentUrl: "/assets/../sample.pdf" }]) {
    await api(admin, 400, "POST", { ...draft, ...change });
  }
  await api(admin, 400, "POST", {});
  await api(admin + "?page=0", 400);
  await api(admin + "?sort=path", 400);
  await api(admin + "?limit=1&limit=1", 400);
  await api(admin + "/%2F..%2F", 400);
  const bad = await fetch(url(admin), { method: "POST", headers: { "Content-Type": "application/json" }, body: "{" });
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).success, false);
  const item = await create();
  await api(admin + "/" + item.id, 400, "PATCH", { publishedAt: "yesterday" });
  await api(admin + "/" + item.id + "/submit-review", 400, "POST", { extra: 1 });
  await api(admin + "/" + item.id, 404, "DELETE");
});

test("review, return, publication, edits and archival synchronize all public reads and survive restarts", async t => {
  const { start, api, create, url } = await fixture(t);
  await start();
  const item = await create();
  const path = admin + "/" + item.id;
  const detail = "/api/v1/resources/" + encodeURIComponent(item.path);
  const act = async (name, code = 200) => (await api(path + "/" + name, code, "POST", {})).data;
  const search = async q => (await api("/api/v1/search?q=" + q)).pagination.total;
  const suggest = async q => (await api("/api/v1/search/suggestions?q=" + q)).data;
  const counts = async () => [
    (await api("/api/v1/subjects?board=cbse&class=10")).data.find(s => s.id === subjectId).resourceCount,
    (await api("/api/v1/chapters/" + encodeURIComponent(chapterId))).data.resourceCount,
    (await api("/api/v1/resources?chapter=" + encodeURIComponent(chapterId))).pagination.total,
  ];
  const base = await counts();
  assert.equal(item.status, "Draft");
  assert.equal(item.publishedAt, null);
  await api(detail, 404);
  assert.equal(await search("Zephyrtest"), 0);
  await act("publish", 409);
  await act("archive", 409);
  assert.equal((await act("submit-review")).status, "In review");
  await api(detail, 404);
  await act("publish", 400);
  await api(path, 409, "PATCH", { documentUrl });
  await act("return-to-draft");
  await api(path, 200, "PATCH", { documentUrl, access: "Paid", topic: "Factors" });
  await act("submit-review");
  const live = await act("publish");
  assert.ok(Date.parse(live.publishedAt) >= Date.parse(item.createdAt));
  assert.equal(live.id, item.id);
  assert.equal((await api(detail)).data.documentUrl, null);
  assert.equal((await fetch(url(item.path + "/preview"))).status, 404);
  await api(path, 200, "PATCH", { access: "Free" });
  assert.equal((await api(detail)).data.documentUrl, documentUrl);
  assert.deepEqual(await counts(), base.map(n => n + 1));
  for (const route of [item.path, item.path + "/preview", chapterId + "/lab-manuals"]) {
    assert.equal((await fetch(url(route))).status, 200);
  }
  assert.equal(await search("Zephyrtest"), 1);
  assert.deepEqual(await suggest("Zephyr"), ["Zephyrtest"]);
  await api(path, 409, "PATCH", { type: "notes" });
  await api(path, 400, "PATCH", { documentUrl: null });
  await api(path, 200, "PATCH", { title: "Auroratest", description: "Eclipticunique" });
  assert.equal(await search("Zephyrtest"), 0);
  assert.equal(await search("Eclipticunique"), 1);
  assert.deepEqual(await suggest("Auroratest"), ["Auroratest"]);
  await start();
  assert.equal((await api(detail)).data.title, "Auroratest");
  await act("return-to-draft", 409);
  assert.equal((await act("archive")).publishedAt, live.publishedAt);
  await act("archive", 409);
  await api(path, 409, "PATCH", { title: "No change" });
  await api(detail, 404);
  assert.deepEqual(await counts(), base);
  assert.equal(await search("Auroratest"), 0);
  assert.deepEqual(await suggest("Auroratest"), []);
  for (const route of [item.path, item.path + "/preview", chapterId + "/lab-manuals"]) {
    assert.equal((await fetch(url(route))).status, 404);
  }
  await start();
  assert.equal((await api(path)).data.status, "Archived");
  await api(detail, 404);
});

test("concurrent creates and patches persist without lost updates, with sorted filtered pages", async t => {
  const { start, create, api, directory } = await fixture(t);
  await start();
  const items = await Promise.all(Array.from({ length: 10 }, (_, i) => create({ title: "Alpha " + i })));
  assert.equal(new Set(items.map(r => r.id)).size, 10);
  const path = admin + "/" + items[0].id;
  await Promise.all([{ topic: "Example" }, { access: "Paid" }].map(change => api(path, 200, "PATCH", change)));
  await start();
  const row = (await api(path)).data;
  assert.equal(row.topic, "Example");
  assert.equal(row.access, "Paid");
  const result = await api(admin + "?q=alpha&subject=mathematics&board=CBSE&status=Draft&sort=title&page=2&limit=3");
  assert.deepEqual(result.pagination, { total: 10, totalPages: 4, page: 2, limit: 3 });
  assert.deepEqual(result.data.map(r => r.title), ["Alpha 3", "Alpha 4", "Alpha 5"]);
  assert.deepEqual(await fs.readdir(directory), ["resources.json"]);
});

test("corrupt storage stays untouched while the seed catalogue remains available", async t => {
  const { start, directory, api } = await fixture(t);
  const file = join(directory, "resources.json");
  for (const value of ["{", JSON.stringify({ version: 1, resources: [{ status: "Published" }] })]) {
    await fs.writeFile(file, value);
    await start();
    await api(admin, 503);
    await api(admin, 503, "POST", draft);
    assert.ok((await api("/api/v1/resources")).pagination.total > 0);
    assert.equal(await fs.readFile(file, "utf8"), value);
  }
});

test("all 13 types resolve from the catalogue and only textbook links publish without PDFs", async t => {
  const { start, create, api } = await fixture(t);
  await start();
  const types = (await api("/api/v1/resource-types")).data;
  assert.equal(types.length, 13);
  for (const { id: type, name } of types) {
    const item = await create({ type, documentUrl: type === "textbooks" ? null : documentUrl });
    assert.equal(item.category, name);
    const path = admin + "/" + item.id;
    await api(path + "/submit-review", 200, "POST");
    await api(path + "/publish", 200, "POST");
    const { data } = await api("/api/v1/resources/" + encodeURIComponent(item.path));
    assert.equal(data.documentAvailable, type !== "textbooks");
    assert.equal(data.format, type === "textbooks" ? "Link" : "PDF");
  }
  await api(admin, 400, "POST", { ...draft, type: "textbooks", documentUrl });
  await api(admin, 400, "POST", { ...draft, type: "ncert", profileId: "/icse/class-10",
    subjectId: "/icse/class-10/mathematics", chapterId: "/icse/class-10/mathematics/real-numbers" });
});

test("two simultaneous review submissions commit exactly one transition", async t => {
  const { start, create, api, url } = await fixture(t);
  await start();
  const item = await create();
  const path = admin + "/" + item.id;
  const submit = () => fetch(url(path + "/submit-review"), { method: "POST" });
  const responses = await Promise.all([submit(), submit()]);
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);
  assert.equal((await api(path)).data.status, "In review");
  assert.equal((await api("/api/v1/search?q=Zephyrtest")).pagination.total, 0);
  await api(admin + "?board=unknown", 400);
  await api(admin + "?subject=unknown", 400);
});
