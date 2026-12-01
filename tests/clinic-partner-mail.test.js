const test = require("node:test"),
  assert = require("node:assert/strict");
const { createPartnerMailer, loginUrl } = require("../clinic-partner-mail");
const { createPartnerService } = require("../clinic-partner-service");
const { database } = require("./helpers/clinic-partner-memory");
const identity = { uid: "test-user", email: "verified@example.invalid" };
const application = {
  clinicName: "テストクリニック",
  name: "担当者",
  phone: "0000000000",
  officialUrl: "https://example.invalid/",
  email: "attacker@example.invalid",
};
test("unconfigured mail is queued atomically with the application and never reports sent", async () => {
  const db = database();
  let calls = 0;
  const service = createPartnerService(db, {
    mailer: { configured: false, send: async () => calls++ },
  });
  const result = await service.apply(identity, application);
  assert.equal(result.loginEmail.status, "awaiting_configuration");
  assert.equal(calls, 0);
  const job = db.values.get(
    "clinicPartnerMail/" + result.application.loginEmailJobId,
  );
  assert.equal(job.email, identity.email);
  assert.equal(job.status, "awaiting_configuration");
  assert.ok(!JSON.stringify(job).includes("password"));
  await assert.rejects(
    service.apply(identity, application),
    (e) => e.status === 429,
  );
});
test("SMTP failures preserve the application and retry safely without sending twice", async () => {
  const db = database();
  let fails = true,
    calls = 0;
  const service = createPartnerService(db, {
    mailer: {
      configured: true,
      send: async (m) => {
        calls++;
        assert.equal(m.email, identity.email);
        if (fails) throw Error("SMTP credentials must not leak");
      },
    },
  });
  const result = await service.apply(identity, application);
  assert.equal(result.loginEmail.status, "failed");
  assert.equal(result.application.status, "pending");
  await assert.rejects(
    service.sendLoginEmail(identity.uid),
    (e) => e.status === 429,
  );
  const path = "clinicPartnerMail/" + result.application.loginEmailJobId;
  db.values.get(path).lastAttemptAt = "2000-01-01T00:00:00Z";
  fails = false;
  const responses = await Promise.all([
    service.sendLoginEmail(identity.uid),
    service.sendLoginEmail(identity.uid),
  ]);
  assert.ok(responses.some((r) => r.status === "sent"));
  assert.equal(calls, 2);
  assert.equal((await service.sendLoginEmail(identity.uid)).status, "sent");
  assert.equal(calls, 2);
});
test("configured notices use a fixed safe login URL, TLS and the verified recipient", async () => {
  let options, payload;
  const env = {
    CLINIC_PARTNER_MAIL_ENABLED: "true",
    CLINIC_PARTNER_LOGIN_URL: "https://app.example/clinic-partner-login.html",
    CLINIC_PARTNER_MAIL_FROM: "support@app.example",
    CLINIC_PARTNER_SMTP_HOST: "smtp.example",
    CLINIC_PARTNER_SMTP_USER: "user",
    CLINIC_PARTNER_SMTP_PASSWORD: "secret",
  };
  const mailer = createPartnerMailer(env, (o) => {
    options = o;
    return {
      sendMail: async (p) => {
        payload = p;
        return { accepted: [p.to], rejected: [] };
      },
    };
  });
  await mailer.send({
    email: identity.email,
    clinicName: application.clinicName,
  });
  assert.equal(options.requireTLS, true);
  assert.equal(options.port, 587);
  assert.equal(payload.to, identity.email);
  assert.ok(payload.text.includes(env.CLINIC_PARTNER_LOGIN_URL));
  assert.ok(!payload.text.includes("secret"));
  assert.equal(
    loginUrl("http://attacker.example/clinic-partner-login.html"),
    null,
  );
  assert.equal(
    loginUrl(
      "https://app.example/clinic-partner-login.html?next=https://evil.example",
    ),
    null,
  );
  assert.equal(
    createPartnerMailer({ ...env, CLINIC_PARTNER_MAIL_ENABLED: "false" })
      .configured,
    false,
  );
  await assert.rejects(
    mailer.send({
      email: "user@example.invalid\r\nBcc:evil@example.invalid",
      clinicName: "x",
    }),
  );
});
