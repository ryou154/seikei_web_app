const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  { webcrypto } = require("node:crypto");
const helper = () =>
  import(
    "data:text/javascript;base64," +
      fs
        .readFileSync(require.resolve("../clinic-partner-password-policy.js"))
        .toString("base64")
  );
test("temporary credentials use fresh cryptographic randomness and satisfy the first-login policy", async () => {
  const { temporaryPassword, validateNewPassword } = await helper();
  const passwords = new Set(
    Array.from({ length: 100 }, () => temporaryPassword(webcrypto)),
  );
  assert.equal(passwords.size, 100);
  for (const p of passwords) {
    assert.ok(p.length >= 28);
    assert.match(p, /[a-z]/);
    assert.match(p, /[A-Z]/);
    assert.match(p, /[0-9]/);
    assert.match(p, /[!]/);
    assert.equal(validateNewPassword(p, p), "");
  }
  assert.ok(validateNewPassword("short", "short"));
  assert.ok(validateNewPassword("long-enough-123", "different"));
});
