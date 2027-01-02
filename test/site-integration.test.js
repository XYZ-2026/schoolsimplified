const { test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createApp } = require("../src/app");

test("remote school pages and content APIs coexist with the ticket portal", async t => {
  const server = createApp({ env: "development", enableAdmin: "false", enableProfiles: "false" }).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port;
  for (const page of ["/home", "/academics", "/resources", "/about", "/contact"]) {
    const response = await fetch(base + page);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /src="\/js\/site.js"/);
  }
  assert.match(await (await fetch(base)).text(), /\/js\/main.js/);
  for (const type of ["announcements", "events", "subjects", "resources"]) {
    const response = await fetch(base + "/api/" + type);
    assert.equal(response.status, 200);
    const { items, total } = await response.json();
    assert.ok(items.length > 0);
    assert.equal(items.length, total);
  }
  const filtered = await (await fetch(base + "/api/subjects?q=mathematics")).json();
  assert.ok(filtered.items.some(item => item.id === "mathematics"));
  assert.equal((await fetch(base + "/api/v1/boards")).status, 200);
  assert.equal((await fetch(base + "/missing-page")).status, 404);
});

test("remote contact and newsletter submissions retain validated local storage behavior", async t => {
  const fs = require("node:fs/promises");
  const { join } = require("node:path");
  const directory = await fs.mkdtemp(join(require("node:os").tmpdir(), "school-site-"));
  const server = createApp({ env: "production", submissionsDirectory: directory }).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await fs.rm(directory, { recursive: true, force: true });
  });
  const base = "http://127.0.0.1:" + server.address().port;
  const send = (route, body) => fetch(base + "/api/" + route, { method: "POST",
    headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  assert.equal((await send("contact", { email: "bad" })).status, 400);
  assert.equal((await send("newsletter", { email: "bad" })).status, 400);
  const results = await Promise.all([
    send("contact", { name: "Synthetic Adult", email: "synthetic@example.test", role: "Guardian", message: "Synthetic test message." }),
    send("newsletter", { email: "synthetic@example.test" }),
    send("newsletter", { email: "synthetic2@example.test" }),
  ]);
  assert.deepEqual(results.map(res => res.status), [201, 201, 201]);
  const letters = JSON.parse(await fs.readFile(join(directory, "newsletter.json"), "utf8"));
  assert.equal(letters.length, 2);
  assert.equal(JSON.parse(await fs.readFile(join(directory, "inquiries.json"), "utf8")).length, 1);
});
