const { test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const fs = require("node:fs/promises");
const { join } = require("node:path");
const { tmpdir } = require("node:os");
const { createHash } = require("node:crypto");
const { createApp } = require("../src/app");
const { uploadLimit } = require("../src/middleware/upload-validation");
const { approvedSource } = require("../public/js/pdf-source.mjs");

const admin = "/api/v1/admin/resources";
const pdf = require("node:fs").readFileSync(join(__dirname, "../public/assets/sample.pdf"));
const sha = buffer => createHash("sha256").update(buffer).digest("hex");
const draft = { title: "Document fixture", description: "Study guide", type: "notes", year: 2026,
  profileId: "/cbse/class-10", subjectId: "/cbse/class-10/mathematics",
  chapterId: "/cbse/class-10/mathematics/real-numbers" };

async function fixture(t, access = "Free") {
  const directory = await fs.mkdtemp(join(tmpdir(), "school-document-"));
  let server, base;
  async function close() {
    if (server) await new Promise(resolve => server.close(resolve));
  }
  t.after(async () => {
    await close();
    await fs.rm(directory, { recursive: true, force: true });
  });
  async function start(env = "development", enableAdmin = "true") {
    await close();
    server = createApp({ env, enableAdmin, directory, uploadMB: "1" }).listen(0, "127.0.0.1");
    await once(server, "listening");
    base = "http://127.0.0.1:" + server.address().port;
  }
  async function http(path, status = 200, options) {
    const response = await fetch(base + path, options);
    if (response.status !== status) {
      const details = response.headers.get("content-type")?.includes("json") ? await response.text() : "";
      assert.fail(path + " expected " + status + " got " + response.status + " " + details.slice(0, 180));
    }
    return response;
  }
  await start();
  const item = (await (await http(admin, 201, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...draft, access }) })).json()).data;
  const path = admin + "/" + item.id;
  const route = path + "/document";
  const delivery = "/api/v1/resources/" + item.id + "/document";
  const act = (name, code = 200) => http(path + "/" + name, code, { method: "POST" });
  async function upload(buffer = pdf, status = 201, name = "Guide.pdf", type = "application/pdf", extra) {
    const body = new FormData();
    body.append("document", new Blob([buffer], { type }), name);
    extra?.(body);
    const response = await http(route, status, { method: "POST", body });
    const json = await response.json();
    assert.equal(json.success, status === 201);
    if (status !== 201) assert.ok(json.error.code);
    return json.data;
  }
  return { item, path, route, delivery, start, http, upload, act, directory, base };
}

test("draft metadata, integrity, ranges, publication, restart, archival and isolation", async t => {
  const { item, path, route, delivery, http, start, upload, act, directory } = await fixture(t);
  const doc = await upload();
  assert.equal(doc.resourceId, item.id);
  assert.equal(doc.version, 1);
  assert.equal(doc.pages, 2);
  assert.equal(doc.size, pdf.length);
  assert.equal(doc.sha256, sha(pdf));
  assert.equal(doc.mimeType, "application/pdf");
  assert.equal(doc.filename, "Guide.pdf");
  assert.ok(Date.parse(doc.uploadedAt));
  assert.ok(!("storageId" in doc));
  assert.deepEqual((await (await http(route)).json()).data, doc);
  assert.equal((await (await http(path)).json()).data.document.storageId, undefined);
  await http(delivery, 404);
  const [file] = await fs.readdir(join(directory, "uploads"));
  await http("/data/development/uploads/" + file, 404);
  const preview = await http(route + "/preview");
  assert.deepEqual(Buffer.from(await preview.arrayBuffer()), pdf);
  await act("submit-review");
  await upload(pdf, 409);
  await http(route, 409, { method: "DELETE" });
  await http(delivery, 404);
  await act("publish");
  await upload(pdf, 409);
  await start();
  assert.deepEqual((await (await http(route)).json()).data, doc);
  const resource = (await (await http("/api/v1/resources/" + encodeURIComponent(item.path))).json()).data;
  assert.equal(approvedSource(resource), delivery);
  assert.equal(approvedSource({ ...resource, documentUrl: delivery.replace(item.id, doc.id) }), null);
  assert.equal(resource.documentName, doc.filename);
  const res = await http(delivery);
  assert.equal(res.headers.get("content-type"), "application/pdf");
  assert.match(res.headers.get("content-disposition"), /Guide.pdf/);
  assert.match(res.headers.get("cache-control"), /no-store/);
  assert.equal(sha(Buffer.from(await res.arrayBuffer())), doc.sha256);
  const part = await http(delivery, 206, { headers: { Range: "bytes=4-27" } });
  assert.equal(part.headers.get("content-range"), "bytes 4-27/" + pdf.length);
  assert.deepEqual(Buffer.from(await part.arrayBuffer()), pdf.subarray(4, 28));
  await http(delivery, 416, { headers: { Range: "bytes=9999999-" } });
  await http("/api/v1/resources/" + encodeURIComponent(item.path) + "/document");
  await start("production");
  await http(delivery, 404);
  await http(route + "/preview", 404);
  await http("/admin/resources/" + item.id + "/document", 404);
  await upload(pdf, 404);
  await start("development", "false");
  await http(delivery, 404);
  await http(route, 404);
  await start();
  await act("archive");
  await start();
  await http(delivery, 404);
  await http(item.path + "/preview", 404);
  await http(route, 409, { method: "DELETE" });
  assert.equal(sha(Buffer.from(await (await http(route + "/preview")).arrayBuffer())), doc.sha256);
});

test("invalid uploads, path input and size limits leave no files or metadata", async t => {
  const { upload, http, directory, route } = await fixture(t);
  assert.equal(uploadLimit(), 25 * 1024 * 1024);
  assert.throws(() => uploadLimit("-1"));
  await upload(Buffer.alloc(0), 400);
  await upload(Buffer.from("not a PDF"), 400);
  await upload(pdf.subarray(0, 300), 400);
  await upload(Buffer.from("%PDF-1.7\nxref\nstartxref\n9\n%%EOF"), 400);
  await upload(pdf, 415, "Guide.pdf", "text/plain");
  for (const name of ["paper.doc", "../Guide.pdf", "C:\\private\\guide.pdf", "CON.pdf", ".hidden.pdf"]) {
    await upload(pdf, 400, name);
  }
  await upload(Buffer.alloc(1048577), 413);
  await upload(pdf, 400, "Guide.pdf", "application/pdf", body => body.append("extra", "no"));
  await upload(pdf, 400, "Guide.pdf", "application/pdf", body => body.append("other", new Blob([pdf]), "other.pdf"));
  await http(route, 415, { method: "POST", body: "bad" });
  await http(route, 403, { headers: { origin: "https://example.org" } });
  await http(route, 404);
  for (const folder of ["temporary", "uploads"]) assert.deepEqual(await fs.readdir(join(directory, folder)), []);
});

test("failed replacements preserve bytes, successful replacements and reattachments advance versions", async t => {
  const { upload, directory, route, http, start } = await fixture(t);
  const first = await upload();
  await upload(Buffer.from("%PDF-corrupt"), 400);
  assert.deepEqual((await (await http(route)).json()).data, first);
  const replacement = Buffer.concat([pdf, Buffer.from("\n")]);
  const second = await upload(replacement, 201, "Revision 2.pdf");
  assert.equal(second.version, 2);
  assert.notEqual(second.id, first.id);
  assert.equal(second.resourceId, first.resourceId);
  assert.equal(second.sha256, sha(replacement));
  assert.equal((await fs.readdir(join(directory, "uploads"))).length, 1);
  await http(route, 200, { method: "DELETE" });
  await http(route + "/preview", 404);
  assert.deepEqual(await fs.readdir(join(directory, "uploads")), []);
  await start();
  assert.equal((await upload()).version, 3);
});

test("paid documents have no public URL or viewer, admin retains the PDF", async t => {
  const { item, route, delivery, http, upload, act } = await fixture(t, "Paid");
  await upload();
  await act("submit-review");
  await act("publish");
  const resource = (await (await http("/api/v1/resources/" + encodeURIComponent(item.path))).json()).data;
  assert.equal(resource.documentUrl, null);
  assert.equal(resource.documentAvailable, false);
  assert.equal(resource.documentName, undefined);
  await http(delivery, 404);
  await http(item.path + "/preview", 404);
  await http(route + "/preview");
});

test("missing files or mismatched checksums block publication", async t => {
  const { upload, directory, act } = await fixture(t);
  await upload();
  await act("submit-review");
  const folder = join(directory, "uploads");
  const file = join(folder, (await fs.readdir(folder))[0]);
  await fs.writeFile(file, Buffer.alloc(pdf.length));
  await act("publish", 409);
  await fs.unlink(file);
  await act("publish", 409);
});

test("failed metadata commit rolls back staged replacement", async t => {
  const { directory, route, http, upload } = await fixture(t);
  const first = await upload();
  const metadata = join(directory, "resources.json");
  await fs.rename(metadata, metadata + ".backup");
  await fs.mkdir(metadata);
  await upload(pdf, 503);
  assert.deepEqual((await (await http(route)).json()).data, first);
  assert.deepEqual(await fs.readdir(join(directory, "temporary")), []);
  assert.equal((await fs.readdir(join(directory, "uploads"))).length, 1);
});

test("two concurrent streams occupy the slots and aborted transfers release them and clean staging", async t => {
  const { base, directory, route, upload } = await fixture(t);
  const { request } = require("node:http");
  const { setTimeout: delay } = require("node:timers/promises");
  const pending = [];
  try {
    for (let i = 0; i < 2; i++) {
      const req = request(base + route, { method: "POST", headers: {
        "Content-Length": "80000", "Content-Type": "multipart/form-data; boundary=fixture",
      } });
      pending.push(req);
      req.on("error", () => {});
      req.write('--fixture\r\nContent-Disposition: form-data; name="document"; filename="guide.pdf"\r\n');
      req.write("Content-Type: application/pdf\r\n\r\n");
      req.write(pdf);
    }
    const staged = async () => (await fs.readdir(join(directory, "temporary")).catch(() => [])).length;
    for (let i = 0; i < 100 && await staged() !== 2; i++) await delay(20);
    assert.equal(await staged(), 2);
    await upload(pdf, 429);
    for (const req of pending) req.destroy();
    for (let i = 0; i < 100 && await staged(); i++) await delay(20);
    assert.equal(await staged(), 0);
    assert.equal((await upload()).version, 1);
  } finally {
    for (const req of pending) req.destroy();
  }
});
