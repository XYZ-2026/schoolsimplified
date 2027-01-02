const { test } = require("node:test");
const assert = require("node:assert/strict");

test("registration rejects incomplete, malformed and mismatched fields", async () => {
  const { fieldError, passwordError } = await import("../public/js/auth/validation.mjs");
  assert.ok(fieldError({ name: "fullName", value: "   ", dataset: { required: "Required" } }));
  assert.ok(fieldError({ name: "email", value: "abc@domain", validity: {} }));
  assert.ok(fieldError({ type: "checkbox", checked: false }));
  for (const weak of ["Short1", "password", "12345678"]) assert.ok(passwordError(weak));
  assert.equal(passwordError("Example1"), "");
  const form = { elements: { password: { value: "Example1" } } };
  assert.ok(fieldError({ name: "confirm", value: "Example2", form }));
  assert.equal(fieldError({ name: "confirm", value: "Example1", form }), "");
});

test("onboarding choices resolve every catalogue profile without duplicated board data", async () => {
  const { profiles } = await import("../src/data/catalog.mjs");
  const { academicFields, resolveProfile } = await import("../public/js/services/student-profile.mjs");
  for (const profile of profiles) {
    const selection = {};
    for (const key of ["board", "grade", "track", "medium"]) {
      const field = academicFields(selection, profiles).find(item => item.key === key);
      if (!field) continue;
      assert.ok(field.values.includes(String(profile[key])));
      selection[key] = String(profile[key]);
    }
    assert.equal(Boolean(selection.track), profile.grade >= 11);
    assert.equal(resolveProfile(selection, profiles), profile);
  }
});

test("invalid credentials are generic and Firebase failures use safe messages", async () => {
  const { failure } = await import("../public/js/auth/validation.mjs");
  for (const code of ["auth/wrong-password", "auth/user-not-found", "auth/invalid-credential"]) {
    assert.equal(failure({ code }), "invalidCredentials");
  }
  assert.equal(failure({ code: "auth/network-request-failed" }), "networkError");
  assert.equal(failure({ code: "auth/email-already-in-use" }), "accountExists");
  assert.equal(failure({ code: "auth/configuration-not-found" }), "unavailable");
});
