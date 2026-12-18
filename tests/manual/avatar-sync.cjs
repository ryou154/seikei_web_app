// Run with node tests/manual/avatar-sync.cjs. No real users, network or database.
const assert = require("node:assert/strict");
const path = require("node:path");
const { Readable } = require("node:stream");
const { chromium, webkit } = require("playwright-core");
const { createCanvas } = require("@napi-rs/canvas");
const { createStore, createAccountHandler } = require("../../account-store");
const { database } = require("../helpers/clinic-partner-memory");

const origin = "https://app.example";
const root = path.resolve(__dirname, "../..");
const files = new Set(["profile-edit.html", "profile-edit.js", "profile-avatar.js", "navigation.js",
  "navigation.css", "style.css", "mypage.html", "mypage.css", "mypage.js", "mypage-model.js",
  "plan-policy.js", "home.html", "home.css", "home.js", "ロゴ最新版.png"]);
const store = createStore(database());
const errors = [];

function picture(color) {
  const canvas = createCanvas(360, 260);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 360, 260);
  return canvas.toBuffer("image/png");
}

async function device(browser, uid, width) {
  const mobile = width < 600;
  const context = await browser.newContext({ viewport: { width, height: 850 }, isMobile: mobile, hasTouch: mobile });
  const handler = createAccountHandler({ authenticate: async () => ({ uid }), getStore: () => store });
  await context.route("**/*", async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.protocol === "blob:") return route.continue();
    if (url.origin !== origin) return route.abort();
    const file = decodeURIComponent(url.pathname.slice(1));
    if (file === "api/account/avatar") {
      const request = Readable.from(req.postData() ? [req.postData()] : []);
      const result = await handler(Object.assign(request, { url: url.pathname, method: req.method(), headers: req.headers() }));
      return route.fulfill({ status: result.status, json: result.data });
    }
    if (file === "auth-core.js") return route.fulfill({
      contentType: "application/javascript", body: `
        const user = { uid: "${uid}", displayName: "テスト", email: "test@example.test", providerData: [] };
        window.AppAuth = {
          ...user, currentUser: user, signedIn: true, ready: Promise.resolve(true),
          firebaseAuth: { currentUser: user }, firebaseSdk: { onAuthStateChanged() {}, async updateProfile() {} },
          fetch: (url, options) => fetch(url, options)
        };
        window.dispatchEvent(new Event("auth-state-changed"));
        window.dispatchEvent(new Event("app-authorized"));`
    });
    if (file.startsWith("api/")) return route.fulfill({ json: { usage: {} } });
    if (files.has(file)) return route.fulfill({ path: path.join(root, file) });
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  page.on("pageerror", error => errors.push(error.message));
  return page;
}

async function expectAvatar(page, avatar) {
  await page.waitForFunction(expected => {
    const icon = document.querySelector(".common-navigation__avatar img");
    const preview = document.getElementById("profile-icon-preview");
    if (expected === null) return !icon && document.querySelector(".common-navigation__avatar")?.textContent === "テ";
    return icon?.naturalWidth === 256 && icon.src === expected &&
      (!preview || preview.querySelector("img")?.src === expected);
  }, avatar);
}

async function run() {
  const desktop = await chromium.launch({ channel: "chrome" });
  const mobile = await webkit.launch();
  try {
    const pc = await device(desktop, "A", 1280);
    const phone = await device(mobile, "A", 375);
    const legacy = "data:image/png;base64," + picture("#007788").toString("base64");
    await pc.addInitScript(value => localStorage.setItem("meylon-profile-icon:A", value), legacy);
    await pc.goto(origin + "/profile-edit.html");
    await pc.waitForFunction(() => document.querySelector(".common-navigation__avatar img")?.naturalWidth === 256);
    const migrated = (await store.avatar("A")).avatar;
    assert.ok(migrated);
    await phone.goto(origin + "/mypage.html");
    await expectAvatar(phone, migrated);
    console.log("PASS legacy desktop icon -> fresh mobile WebKit");

    await pc.route("**/api/account/avatar", route => route.fulfill({ status: 503, json: {} }), { times: 1 });
    await pc.setInputFiles("#profile-icon-input", { name: "failed.png", mimeType: "image/png", buffer: picture("red") });
    await pc.locator('#profile-edit-status[data-error="true"]').waitFor();
    await expectAvatar(pc, migrated);
    assert.equal((await store.avatar("A")).avatar, migrated);
    console.log("PASS failed save keeps the previous picture");

    await pc.setInputFiles("#profile-icon-input", { name: "icon.png", mimeType: "image/png", buffer: picture("orange") });
    await pc.getByText("プロフィール画像を更新しました。").waitFor();
    const updated = (await store.avatar("A")).avatar;
    assert.notEqual(updated, migrated);
    await expectAvatar(pc, updated);
    await phone.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expectAvatar(phone, updated);
    for (const browser of [mobile, desktop]) {
      const fresh = await device(browser, "A", 390);
      await fresh.goto(origin + "/home.html");
      await expectAvatar(fresh, updated);
      for (const width of [320, 375, 390, 430]) {
        await fresh.setViewportSize({ width, height: 844 });
        const image = await fresh.locator(".common-navigation__avatar img").boundingBox();
        const name = await fresh.locator(".common-navigation__email").boundingBox();
        assert.ok(image.width === 32 && image.height === 32 && image.x >= 0 && image.x + 32 <= name.x);
      }
      await fresh.context().close();
    }
    console.log("PASS replacement and header layout in mobile WebKit and Chrome");
    await phone.goto(origin + "/profile-edit.html");
    await expectAvatar(phone, updated);
    await phone.waitForFunction(() => document.getElementById("account-id").value === "A");
    await phone.setInputFiles("#profile-icon-input", path.join(root, "ロゴ最新版.png"));
    await phone.getByText("プロフィール画像を更新しました。").waitFor();
    const fromPhone = (await store.avatar("A")).avatar;
    assert.notEqual(fromPhone, updated);
    await pc.reload();
    await expectAvatar(pc, fromPhone);
    console.log("PASS mobile upload -> desktop");
    await phone.tap("#profile-icon-remove");
    await expectAvatar(phone, null);
    await pc.reload(); // Old device still has a legacy copy.
    await pc.waitForFunction(() => !localStorage.getItem("meylon-profile-icon:A"));
    await expectAvatar(pc, null);
    assert.deepEqual(await store.avatar("A"), { avatar: null, initialized: true });
    assert.deepEqual(errors, []);
    console.log("PASS mobile removal -> desktop, no stale recovery");
  } finally {
    await Promise.all([desktop.close(), mobile.close()]);
  }
}
run().catch(error => { console.error(error, errors); process.exitCode = 1; });
