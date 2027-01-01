const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const app = require("../src/app");

let server, base;
before(async () => {
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = "http://127.0.0.1:" + server.address().port;
});
after(() => {
  server.close();
  server.closeIdleConnections?.();
});

test("homepage and local assets are served with security headers", async () => {
  for (const [path, type] of [
    ["/", "text/html"],
    ["/css/global.css", "text/css"],
    ["/css/components.css", "text/css"],
    ["/css/layout.css", "text/css"],
    ["/css/study.css", "text/css"],
    ["/css/reader.css", "text/css"],
    ["/assets/icons/book.svg", "image/svg+xml"],
    ["/assets/images/math.svg", "image/svg+xml"],
    ["/assets/images/physics.svg", "image/svg+xml"],
    ["/assets/images/chemistry.svg", "image/svg+xml"],
    ["/js/layout.js", "javascript"],
    ["/js/icons.js", "javascript"],
    ["/js/components.js", "javascript"],
    ["/js/main.js", "javascript"],
    ["/js/reader.js", "javascript"],
    ["/js/pdf-source.mjs", "javascript"],
    ["/js/pdf-renderer.js", "javascript"],
  ]) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200);
    assert.ok(response.headers.get("content-type").includes(type));
    assert.ok(response.headers.has("content-security-policy"));
    assert.ok((await response.text()).length);
  }
  assert.equal((await fetch(base + "/server.js")).status, 404);
});

test("only development serves the component preview", async () => {
  const expected = app.get("env") === "development" ? 200 : 404;
  for (const path of ["/dev/", "/dev/preview.js", "/dev/preview.css"]) {
    assert.equal((await fetch(base + path)).status, expected);
  }
  assert.equal((await fetch(base + "/preview/index.html")).status, 404);
});

test("health returns the portal contract", async () => {
  const response = await fetch(base + "/api/health");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    status: "ok", service: "Academic Resource Portal", version: require("../package.json").version,
  });
});

test("PDF.js serves only the matching local browser build and worker with Helmet", async () => {
  const fs = require("node:fs/promises");
  const path = require("node:path");
  const build = path.dirname(require.resolve("pdfjs-dist"));
  for (const module of ["pdf.min.mjs", "pdf.worker.min.mjs"]) {
    const response = await fetch(base + "/vendor/pdfjs/" + module);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /javascript/);
    assert.match(response.headers.get("content-security-policy"), /script-src 'self'/);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), await fs.readFile(path.join(build, module)));
  }
  for (const url of ["/node_modules/pdfjs-dist/build/pdf.mjs", "/vendor/pdfjs/package.json",
    "/vendor/pdfjs/pdf.sandbox.min.mjs", "/vendor/pdfjs/pdf.worker.mjs.map"]) {
    assert.equal((await fetch(base + url)).status, 404);
  }
});

test("resource management and preview assets stay development-only", async () => {
  const dev = app.get("env") === "development";
  for (const path of [
    "/admin", "/admin/resources", "/admin/resources/new",
    "/admin/resources/1/edit", "/admin/resources/2/preview", "/admin/analytics",
    "/dev/workspace/index.html", "/dev/workspace/admin.js", "/dev/workspace/records.js",
    "/dev/workspace/student.js", "/dev/workspace/workspace.css",
  ]) {
    const response = await fetch(base + path);
    assert.equal(response.status, dev ? 200 : 404, path);
    if (dev) assert.match(response.headers.get("cache-control"), /no-store/);
  }
  assert.equal((await fetch(base + "/admin/resources", { method: "POST" })).status, 404);
  assert.equal((await fetch(base + "/preview/workspace/admin.js")).status, 404);
  const mode = await fetch(base + "/js/environment.js");
  assert.equal(await mode.text(), `export const development = ${dev};`);
});

test("account pages support direct URLs and prohibit native form submission", async () => {
  for (const path of ["/login", "/signup", "/forgot-password", "/onboarding", "/parental-consent"]) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get("content-security-policy"), /form-action 'none'/);
    assert.match(await response.text(), /src="\/js\/auth\/index.js"/);
    assert.equal((await fetch(base + path, { method: "POST" })).status, 404);
  }
});

test("academic deep links load directly and unknown paths stay 404", async () => {
  const chapter = "/cbse/class-10/mathematics/real-numbers";
  for (const path of [
    "/subjects", "/search?q=Trigonometry", "/recent", "/bookmarks",
    "/maharashtra/ssc/class-10/mathematics", "/maharashtra/hsc/class-11/commerce/marathi",
    "/isc/class-12/arts/history", "/icse/class-9", chapter, chapter + "/notes",
    chapter + "/notes/prime-factorisation-explained",
    chapter + "/notes/prime-factorisation-explained/preview",
  ]) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200, path);
    assert.match(await response.text(), /src="\/js\/main.js"/);
  }
  for (const invalid of ["/icse/class-12", chapter + "/lab-manuals", chapter + "/notes/draft"]) {
    assert.equal((await fetch(base + invalid)).status, 404);
  }
  const download = await fetch(base + "/assets/sample.pdf");
  assert.equal(download.headers.get("content-type"), "application/pdf");
  assert.equal((await download.text()).slice(0, 5), "%PDF-");
});

test("published catalogue links resolve across profiles, subjects, chapters and formats", async () => {
  const { profiles, resources, routes, categories } = await import("../src/data/catalog.mjs");
  const { approvedSource, samplePDF } = await import("../public/js/pdf-source.mjs");
  assert.deepEqual(new Set(resources.map(item => item.kind)), new Set(Object.keys(categories)));
  assert.equal(new Set(resources.map(item => item.path)).size, resources.length);
  for (const profile of profiles) {
    assert.equal(Boolean(profile.stream), profile.grade >= 11);
    assert.equal(routes.get(profile.path).profile, profile);
    for (const subject of profile.subjects) {
      assert.equal(routes.get(subject.path).subject, subject);
      for (const chapter of subject.chapters) {
        assert.equal(routes.get(chapter.path).chapter, chapter);
        for (const item of chapter.items) {
          assert.equal(item.published, true);
          assert.equal(routes.get(chapter.path + "/" + item.kind).kind, item.kind);
          assert.equal(routes.get(item.path).resource, item);
          assert.equal(routes.has(item.path + "/preview"), item.format === "PDF");
          assert.equal(approvedSource(item), item.format === "PDF" ? samplePDF : null);
          if (item.kind === "ncert") assert.equal(profile.board, "CBSE");
        }
      }
    }
  }
});

test("unknown API routes and malformed JSON return safe errors", async () => {
  const missing = await fetch(base + "/api/missing");
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), { error: "API route not found" });
  const invalid = await fetch(base + "/api/missing", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: "{",
  });
  assert.equal(invalid.status, 400);
  assert.deepEqual(await invalid.json(), { error: "Bad Request" });
});
