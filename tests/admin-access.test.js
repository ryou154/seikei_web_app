const test = require("node:test");
const assert = require("node:assert/strict");
const { requireAdmin } = require("../clinic-admin");

test("admin access requires the dedicated allowlist", async () => {
  const previousAdmin = process.env.CLINIC_ADMIN_EMAILS;
  const previousAllowed = process.env.AUTH_ALLOWED_EMAILS;
  try {
    delete process.env.CLINIC_ADMIN_EMAILS;
    process.env.AUTH_ALLOWED_EMAILS = "member@example.com";
    const authenticate = async () => ({ uid: "member", email: "member@example.com" });
    await assert.rejects(requireAdmin({}, authenticate), { status: 403 });
    process.env.CLINIC_ADMIN_EMAILS = "member@example.com";
    assert.equal((await requireAdmin({}, authenticate)).uid, "member");
  } finally {
    if (previousAdmin === undefined) delete process.env.CLINIC_ADMIN_EMAILS;
    else process.env.CLINIC_ADMIN_EMAILS = previousAdmin;
    if (previousAllowed === undefined) delete process.env.AUTH_ALLOWED_EMAILS;
    else process.env.AUTH_ALLOWED_EMAILS = previousAllowed;
  }
});
