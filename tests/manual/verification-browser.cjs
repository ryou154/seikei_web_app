// Uses the application's Firebase SDK in a new browser profile. Only the two
// public SDK modules are downloaded. No accounts are created or emails sent.
const { readFileSync } = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { webkit, chromium } = require("playwright-core");
const { createVerificationMailer } = require("../../verification-mail");
const { database } = require("../helpers/clinic-partner-memory");
const root = path.resolve(__dirname, "../..");
const origin = "https://app.example";
const config = { projectId: "demo-verification", authDomain: "demo-verification.firebaseapp.com", apiKey: "test-key", appId: "test-app" };
const sdkUrls = readFileSync(path.join(root, "auth-core.js"), "utf8").match(/https:\/\/www\.gstatic\.com\/firebasejs\/[\d.]+\/firebase-(app|auth)\.js/g);
const assets = new Set(["register.html", "login.html", "login-page.js", "auth-core.js", "verify-email.html",
  "verify-email.js", "navigation.js", "navigation.css", "style.css", "plan-policy.js", "profile-avatar.js"]);

async function exercise(browser, sdk, flow) {
  const paste = flow === "paste";
  const smtp = flow === "button";
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const user = { localId: "demo", email: "mobile@example.com", emailVerified: false, passwordHash: "test" };
  const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const token = verified => encode({alg:"none"}) + "." + encode({sub:user.localId, iat:now, exp:now+3600, email_verified:verified}) + ".test";
  const errors = [];
  let actionUrl;
  let emailHtml;
  const send = createVerificationMailer(database(), {
    VERIFICATION_SITE_ORIGIN: origin, VERIFICATION_SMTP_HOST:"mail.example",
    VERIFICATION_SMTP_USER:"fixture", VERIFICATION_SMTP_PASSWORD:"fixture", VERIFICATION_FROM:"test@example.com"
  }, {
    recipient: async () => user.email,
    generate: async () => "https://demo-verification.firebaseapp.com/__/auth/action?mode=verifyEmail&oobCode=fixture",
    transport: () => ({sendMail: async mail => { emailHtml = mail.html; }})
  });
  context.setDefaultTimeout(8000);
  context.on("page", page => page.on("pageerror", error => errors.push(error.message)));
  await context.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-headers": request.headers()["access-control-request-headers"] || "*" };
    const respond = json => route.fulfill({ headers, json });
    if (request.method() === "OPTIONS") return respond({});
    if (sdk.has(url.href)) return route.fulfill({headers, contentType:"application/javascript",body:sdk.get(url.href)});
    if (url.origin === origin) {
      const file = url.pathname.slice(1);
      if (assets.has(file)) return route.fulfill({path:path.join(root, file)});
      if (file === "api/firebase-config") {
        if (smtp) headers["X-Verification-Mail"] = "smtp";
        return respond(config);
      }
      if (file === "api/verification-email" && smtp) {
        if (request.headers().authorization !== "Bearer " + token(false)) errors.push("Missing registration token");
        return route.fulfill({status:await send(request), json:{}});
      }
      if (file === "api/session") {
        if (!user.emailVerified || request.headers().authorization !== "Bearer " + token(true)) {
          errors.push("Tried to access the site with an unverified token");
          return route.fulfill({status:403,json:{}});
        }
        return respond({uid:user.localId});
      }
      if (file === "api/plan-catalog") return respond({});
      if (file === "api/account/avatar") return respond({avatar:null, initialized:false});
      if (file === "api/account/plan") return respond({plan:{planType:"free"}});
      if (file === "home.html") return route.fulfill({contentType:"text/html",
        body:'<main id="app-content" hidden>Home</main><script type="module" src="/auth-core.js"></script>'});
    }
    if (url.hostname === "securetoken.googleapis.com") {
      return respond({access_token:token(user.emailVerified),refresh_token:"test",expires_in:"3600",user_id:user.localId});
    }
    if (url.hostname === "identitytoolkit.googleapis.com") {
      const data = request.postDataJSON() || {};
      switch (url.pathname.split(":").pop()) {
        case "signUp": return respond({...user, idToken:token(false), refreshToken:"test",expiresIn:"3600"});
        case "lookup": return respond({users:[user]});
        case "sendOobCode":
          if (data.continueUrl !== origin + "/verify-email.html?confirmed=1") errors.push("Unexpected return URL");
          actionUrl = "/verify-email.html?mode=verifyEmail&oobCode=fixture&apiKey=test-key&continueUrl=" + encodeURIComponent(data.continueUrl);
          return respond({email:user.email});
        case "resetPassword": return respond({requestType:"VERIFY_EMAIL",email:user.email});
        case "update":
          if (data.oobCode === "fixture") user.emailVerified = true;
          return respond(user);
        default: errors.push(url.pathname);
      }
    }
    return route.abort();
  });
  const registration = await context.newPage();
  try {
    await registration.goto(origin + "/register.html");
    await registration.waitForSelector("#auth-controls:enabled");
    await registration.locator("#terms-document").evaluate(el => { el.scrollTop = el.scrollHeight; });
    await registration.fill("#auth-email", user.email);
    await registration.fill("#auth-password", "Test-password-123");
    await registration.check("#terms-agreement");
    await registration.tap("#email-register");
    await registration.getByText("確認メールを送りました。", {exact:false}).waitFor();
    assert.ok(smtp ? emailHtml && !actionUrl : actionUrl && !emailHtml);
    const confirmation = paste ? registration : await context.newPage();
    if (smtp) {
      await confirmation.setContent('<meta name="viewport" content="width=device-width">' + emailHtml);
      const button = confirmation.getByRole("link", { name: "メールアドレスを確認する" });
      assert.ok((await button.boundingBox()).height >= 44);
      assert.ok(await confirmation.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await button.tap();
    } else if (paste) {
      await registration.tap("#verification-actions summary");
      await registration.fill("#verification-url", origin + actionUrl);
      await registration.tap("#verification-paste button");
    } else {
      await confirmation.goto(origin + actionUrl);
    }
    await confirmation.getByText("ログインが完了したので", {exact:false}).waitFor();
    assert.equal(confirmation.url(), origin + "/verify-email.html");
    assert.equal(await confirmation.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await confirmation.waitForURL(origin + "/home.html");
    await confirmation.waitForSelector("#app-content");
    if (!paste) {
      await registration.bringToFront();
      await registration.evaluate(() => window.dispatchEvent(new Event("focus")));
      await registration.waitForURL(origin + "/home.html");
      await registration.waitForSelector("#app-content");
    }
    assert.deepEqual(errors, []);
    console.log("PASS", flow);
  } catch (error) {
    for (const page of context.pages()) {
      console.error(new URL(page.url()).pathname, await page.locator("#auth-status, #verification-status").allTextContents());
    }
    console.error(errors);
    throw error;
  } finally {
    await context.close();
  }
}

async function main() {
  const sdk = new Map();
  for (const url of sdkUrls) {
    const response = await fetch(url, {signal:AbortSignal.timeout(15000)});
    assert.equal(response.status, 200);
    sdk.set(url, await response.text());
  }
  const browser = process.argv.includes("--chrome") ? await chromium.launch({channel:"chrome"}) : await webkit.launch();
  try {
    for (const flow of ["link", "paste", "button"]) await exercise(browser, sdk, flow);
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
