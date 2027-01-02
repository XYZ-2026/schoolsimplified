const { test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
const { createApp } = require("../src/app");

test("student profile storage is disabled without the emulator, including production", async t => {
  for (const env of ["development", "production"]) {
    const server = createApp({ env, enableProfiles: "true" }).listen(0,"127.0.0.1");
    await once(server,"listening");
    try {
      for (const method of ["GET","PUT","PATCH"]) {
        const res = await fetch("http://127.0.0.1:" + server.address().port + "/api/v1/students/me/profile", {method});
        assert.equal(res.status,503);
        assert.match(res.headers.get("cache-control"),/no-store/);
        assert.equal((await res.json()).error.code,"PROFILE_UNAVAILABLE");
      }
    } finally { await new Promise(r => server.close(r)); }
  }
});
