const { test } = require("node:test");
const assert = require("node:assert/strict");
const nodemailer = require("nodemailer");
const { load } = require("cheerio");
const { verificationRecipient } = require("../auth-server");
const { createVerificationMailer } = require("../verification-mail");

const settings = {
  VERIFICATION_SITE_ORIGIN: "https://app.example",
  VERIFICATION_SMTP_HOST: "smtp.example",
  VERIFICATION_SMTP_PORT: "587",
  VERIFICATION_SMTP_USER: "test",
  VERIFICATION_SMTP_PASSWORD: "fixture",
  VERIFICATION_FROM: "noreply@example.com"
};
const claims = { uid: "test", email: "member@example.com", email_verified: false, firebase: { sign_in_provider: "password" } };
const request = { headers: { authorization: "Bearer test" }, body: { to: "other@example.com", url: "https://other.example" } };

test("verification mail is restricted to the live unverified password account, including revocation checks", async () => {
  await assert.rejects(verificationRecipient({headers:{}}), {status:401});
  const lookup = async uid => {
    assert.equal(uid, claims.uid);
    return {email:claims.email, emailVerified:false};
  };
  const verify = async (token, revoked) => {
    assert.equal(token, "test");
    assert.equal(revoked, true);
    return claims;
  };
  assert.equal(await verificationRecipient(request, verify, lookup), claims.email);
  for (const changes of [{uid:""}, {email_verified:true}, {firebase:{sign_in_provider:"google.com"}}]) {
    await assert.rejects(verificationRecipient(request, async () => ({...claims,...changes}), lookup), {status:403});
  }
  for (const changes of [{email:"new@example.com"}, {emailVerified:true}, {disabled:true}]) {
    await assert.rejects(verificationRecipient(request, verify, async () => ({email:claims.email,...changes})), {status:403});
  }
});

function setup({link, failure, previous} = {}) {
  const sent = [];
  const tx = {
    get: async () => ({data: () => previous}),
    set: (ref, data) => {
      assert.match(ref, /^[a-f0-9]{64}$/);
      previous = {...data, expiresAt: {toMillis: () => Number(data.expiresAt)}};
    }
  };
  const db = {collection: () => ({doc:name => name}), runTransaction: fn => fn(tx)};
  const send = createVerificationMailer(db, settings, {
    recipient: async () => claims.email,
    generate: async email => {
      assert.equal(email, claims.email);
      return link || "https://project.firebaseapp.com/__/auth/action?mode=verifyEmail&oobCode=one-time&apiKey=public";
    },
    transport: options => {
      assert.equal(options.requireTLS, true);
      assert.equal(options.port, 587);
      return {sendMail: async msg => { if (failure) throw new Error("private provider info"); sent.push(msg); }};
    }
  });
  return {sent, send};
}

test("mobile HTML button, visible URL and plain text carry the same private verification link", async () => {
  const {send, sent} = setup();
  assert.equal(await send(request), 200);
  const [msg] = sent;
  const expected = "https://app.example/verify-email.html#mode=verifyEmail&oobCode=one-time";
  const $ = load(msg.html);
  assert.equal($("a").length, 2);
  assert.equal($("a").first().text(), "メールアドレスを確認する");
  assert.equal($("a").last().text(), expected);
  for (const element of $("a")) assert.equal($(element).attr("href"), expected);
  assert.ok(msg.text.includes(expected));
  assert.equal(msg.to.address, claims.email);
  assert.doesNotMatch(msg.html + msg.text, /other\.example|apiKey|member@example/);
  const transport = nodemailer.createTransport({streamTransport:true, buffer:true});
  const mail = await transport.sendMail(msg);
  assert.deepEqual(mail.envelope.to, [claims.email]);
  assert.match(mail.message.toString(), /multipart\/alternative/);
});

test("duplicate sends, daily limit and provider failures are handled without exposing codes", async () => {
  const {send, sent} = setup();
  assert.equal(await send(request), 200);
  assert.equal(await send(request), 429);
  assert.equal(sent.length, 1);
  const limited = setup({previous:{expiresAt:{toMillis:()=>Date.now()+100000},count:5,sentAt:0}});
  assert.equal(await limited.send(request), 429);
  assert.equal(limited.sent.length, 0);
  const wrong = setup({link:"https://example.com/?mode=resetPassword&oobCode=abc"});
  assert.equal(await wrong.send(request), 503);
  assert.equal(wrong.sent.length, 0);
  assert.equal(await setup({failure:true}).send(request), 503);
  assert.equal(createVerificationMailer(null, {}), null);
  assert.throws(() => createVerificationMailer(null, {...settings, VERIFICATION_SITE_ORIGIN:"http://example.com"}));
});
