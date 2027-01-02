const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs/promises");
const { join } = require("node:path");
const { tmpdir } = require("node:os");
const { once } = require("node:events");
process.env.NODE_ENV = "development";
process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099";
process.env.ENABLE_DEV_PROFILES = "false";
const { createApp } = require("../src/app");
const { getAuth } = require("firebase-admin/auth");
const { initializeApp } = require("firebase-admin/app");

test("verified student profiles persist, validate and isolate concurrent writes", async t => {
  const directory = await fs.mkdtemp(join(tmpdir(), "school-profile-"));
  let server, url;
  async function start(enableProfiles = "true") {
    if (server) await new Promise(r => server.close(r));
    server = createApp({ env: "development", enableProfiles, enableAdmin: "false", directory }).listen(0, "127.0.0.1");
    await once(server, "listening");
    url = "http://127.0.0.1:" + server.address().port + "/api/v1/students/me/profile";
  }
  t.after(async () => { await new Promise(r => server.close(r)); await fs.rm(directory, { recursive: true, force: true }); });
  const auth = getAuth(initializeApp({ projectId: "demo-school-simplified" }, "profile-test"));
  async function account(emailVerified = true) {
    const email = randomUUID() + "@example.test", password = randomUUID() + "A1";
    await auth.createUser({ email, password, emailVerified, displayName: "Synthetic Adult" });
    const res = await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-school-simplified", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password, returnSecureToken: true }),
    });
    assert.equal(res.status, 200);
    return (await res.json()).idToken;
  }
  const [a,b] = await Promise.all([account(), account()]);
  const call = async (token, status = 200, method = "GET", body, suffix = "") => {
    const response = await fetch(url + suffix, { method, headers: { ...(token && { Authorization: "Bearer " + token }),
      "Content-Type": "application/json" }, body: JSON.stringify(body) });
    assert.equal(response.status, status);
    return (await response.json()).data;
  };
  const initial = { board: "cbse", grade: 10, stream: "", medium: "English" };
  await start("false");
  await call(a, 503);
  await start();
  await call(null, 401);
  await call(await account(false), 403);
  assert.equal((await fetch(url, { headers: { Authorization: "Bearer " + a, Origin: "https://example.test" } })).status, 403);
  await call("invalid.token.value", 401);
  const [header,payload] = a.split(".");
  const claims = JSON.parse(Buffer.from(payload,"base64url"));
  for (const change of [{ exp: 1 }, { aud: "demo-other" }]) {
    await call(header+"."+Buffer.from(JSON.stringify({...claims,...change})).toString("base64url")+".",401);
  }
  assert.equal((await call(a)).onboardingComplete,false);
  await call(a,409,"PATCH",{grade:9});
  for (const bad of [{board:"icse",grade:12},{stream:"science"},{medium:"Marathi"},{uid:"other"},{projectId:"other"}]) {
    await call(a,400,"PUT",{...initial,...bad});
  }
  const first = await call(a,200,"PUT",initial);
  assert.equal(first.profileId,"/cbse/class-10");
  assert.equal(first.projectId,"demo-school-simplified");
  assert.equal((await call(b)).onboardingComplete,false);
  await call(b,400,"PUT",{...initial,uid:first.uid});
  await call(a,400,"GET",undefined,"?uid="+first.uid);
  const changed = {board:"maharashtra/hsc",grade:11,stream:"commerce",medium:"Marathi"};
  const second = await call(a,200,"PATCH",changed);
  assert.equal(second.createdAt, first.createdAt);
  assert.equal(second.profileId,"/maharashtra/hsc/class-11/commerce/marathi");
  await Promise.all([call(a,200,"PATCH",{grade:12}),call(a,200,"PATCH",{medium:"English"}),call(b,200,"PUT",initial)]);
  await start();
  const restored = await call(a);
  assert.equal(restored.grade,12);
  assert.equal(restored.medium,"English");
  assert.equal((await call(b)).profileId,first.profileId);
  const stored = await fs.readFile(join(directory,"student-profiles.json"),"utf8");
  assert.doesNotMatch(stored, /example\.test|Synthetic Adult/);
  await fs.writeFile(join(directory,"student-profiles.json"),"{");
  await start();
  await call(a,503);
  await call(a,503,"PUT",initial);
  assert.equal(await fs.readFile(join(directory,"student-profiles.json"),"utf8"),"{");
});
