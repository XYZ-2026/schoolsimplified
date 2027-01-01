// Explicit opt-in test command. All requests are pinned to loopback.
const { test } = require("node:test");
const { randomUUID } = require("node:crypto");
const assert = require("node:assert/strict");
const { once } = require("node:events");

process.env.NODE_ENV = "development";
process.env.ENABLE_DEV_ADMIN = "false";
process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099";
const app = require("../src/app");

test("the Admin SDK verifies an emulator account and rejects invalid, expired and foreign tokens", async t => {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const url = "http://127.0.0.1:" + server.address().port + "/api/v1/auth/me";
  const signup = await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-school-simplified", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: randomUUID() + "@example.test", password: randomUUID() + "A1", returnSecureToken: true }),
  });
  assert.equal(signup.status, 200);
  const { idToken, localId, email } = await signup.json();
  const me = token => fetch(url, { headers: { authorization: "Bearer " + token, "x-user-id": "other", "x-role": "admin" } });
  const res = await me(idToken);
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).data, { uid: localId, email, displayName: null, emailVerified: false });

  // Emulator tokens are unsigned. Change one claim at a time for rejection tests only.
  const [header, payload] = idToken.split(".");
  const claims = JSON.parse(Buffer.from(payload, "base64url"));
  for (const change of [{ exp: 1 }, { aud: "demo-other" }, { iss: "https://securetoken.google.com/demo-other" }]) {
    const invalid = Buffer.from(JSON.stringify({ ...claims, ...change })).toString("base64url");
    assert.equal((await me(header + "." + invalid + ".")).status, 401);
  }
  assert.equal((await me("malformed.token.value")).status, 401);
});
