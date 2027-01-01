const { test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");

// An isolated test process must never use a developer's real credential or emulator.
delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
delete process.env.ENABLE_FIREBASE_ADC;
const { createApp } = require("../src/app");
const { firebaseSettings } = require("../src/config/firebase-admin");

async function listen(t) {
  const server = createApp({ env: "production" }).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  return (path, headers) => fetch("http://127.0.0.1:" + server.address().port + path, { headers });
}

test("student routes serve private-data-free shells and the local Firebase SDK under Helmet", async t => {
  const get = await listen(t);
  for (const path of ["/dashboard", "/profile", "/settings"]) {
    const res = await get(path);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("cache-control"), /no-store/);
    const body = await res.text();
    assert.match(body, /\/js\/student.js/);
    assert.doesNotMatch(body, /Aarav|@example|\/dev\//);
    const csp = res.headers.get("content-security-policy");
    assert.match(csp, /script-src 'self';/);
    assert.match(csp, /connect-src 'self' https:\/\/identitytoolkit.googleapis.com https:\/\/securetoken.googleapis.com/);
    assert.doesNotMatch(csp, /9099/);
  }
  assert.equal((await get("/vendor/firebase-auth.mjs")).status, 200);
  assert.equal((await get("/vendor/firebase-auth-emulator.mjs")).status, 404);
  const sdk = await (await get("/vendor/firebase-auth.mjs")).text();
  assert.doesNotMatch(sdk, /as createUserWithEmailAndPassword/);
  const settings = await (await get("/js/firebase-config.mjs")).text();
  assert.match(settings, /school-simplified-5da75/);
  assert.doesNotMatch(settings, /private_key|service_account|client_email|demo-school/);
  assert.equal((await get("/api/v1/admin/resources")).status, 404);
});

test("missing and malformed credentials return 401, missing server identity fails closed", async t => {
  const get = await listen(t);
  for (const authorization of ["", "Basic abc", "Bearer invalid", "Bearer malformed.token.value"]) {
    const res = await get("/api/v1/auth/me?uid=test&role=admin", { authorization, "x-user-id": "test" });
    assert.equal(res.status, 401);
    assert.match(res.headers.get("cache-control"), /no-store/);
    assert.equal((await res.json()).error.code, "UNAUTHORIZED");
  }
  const blocked = await get("/api/v1/auth/me", { authorization: "Bearer e30.e30.AA" });
  assert.equal(blocked.status, 503);
  assert.equal((await blocked.json()).error.code, "AUTH_UNAVAILABLE");
});

test("emulator accepts only the dedicated development loopback project", () => {
  process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099";
  assert.throws(() => firebaseSettings(false));
  assert.equal(firebaseSettings(true).client.config.projectId, "demo-school-simplified");
  process.env.FIREBASE_AUTH_EMULATOR_HOST = "example.test:9099";
  assert.throws(() => firebaseSettings(true));
  delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
});
