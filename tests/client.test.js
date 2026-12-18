const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

// Run the complete client with fake Firebase/network boundaries. No real emails,
// passwords or accounts are created by these tests.
async function setup(page = "/app.html", configOk = true, existingUser = null, smtp = false) {
  const nodes = new Map();
  const docEvents = {};
  function makeNode(id = "") {
    return {
      id, hidden: id === "app-content", disabled: id === "auth-controls", textContent: "", value: "",
      className: "", innerHTML: "", listeners: {},
      addEventListener(event, fn) { this.listeners[event] = fn; },
      reportValidity() { return true; },
      remove() {}, after() {}, focus() {}, setAttribute() {}, insertAdjacentHTML() {}
    };
  }
  const document = {
    body: { dataset: { authPage: page === "/register.html" ? "register" : page === "/reset-password.html" ? "reset" : "login" } },
    addEventListener(type, fn) { docEvents[type] = fn; },
    querySelector() { return null; },
    createElement() { return makeNode(); },
    getElementById(id) {
    if (id === "app-content" && ["/login.html", "/register.html", "/verify-email.html"].includes(page)) return null;
    if (!nodes.has(id)) nodes.set(id, makeNode(id));
    return nodes.get(id);
  } };
  const defaultAuth = { currentUser: existingUser, app: { options: { authDomain: "project.firebaseapp.com", projectId: "project", apiKey: "configured-key" } } };
  let auth = defaultAuth;
  const state = { redirects: [], reloads: 0, verificationEmails: 0, resets: 0, status: 200, sessionStatuses: [], sessionTokens: [], initializations: 0, signOuts: 0, signOutError: false, googleError: "auth/popup-blocked" };
  let observer;
  const sdk = {
    getAuth: (app) => { if (app.name === "clinic-registration") auth = { currentUser: null }; return auth; },
    inMemoryPersistence: "memory",
    setPersistence: async (target, persistence) => { state.persistence = persistence; assert.equal(target, auth); },
    GoogleAuthProvider: class { setCustomParameters() {} },
    onAuthStateChanged: (_auth, callback) => { observer = callback; },
    reload: async user => { if (state.verified) user.emailVerified = true; },
    sendEmailVerification: async (_user, settings) => { state.verificationEmails++; state.settings = settings; },
    createUserWithEmailAndPassword: async () => {
      const user = { uid: "new", email: "member@example.com", emailVerified: false,
        getIdToken: async force => { state.sessionTokens.push(Boolean(force)); return "token"; } };
      auth.currentUser = user;
      observer(user);
      return { user };
    },
    sendPasswordResetEmail: async () => { state.resets++; },
    signInWithEmailAndPassword: async () => { throw { code: "auth/invalid-credential" }; },
    signInWithPopup: async () => { throw { code: state.googleError }; },
    signOut: async () => {
      state.signOuts++;
      if (state.signOutError) throw { code: "auth/network-request-failed" };
      auth.currentUser = null;
      observer(null);
    }
  };
  const events = [];
  const windowListeners = {};
  const context = vm.createContext({
    document, Headers, Event, AbortController, setTimeout, clearTimeout, URLSearchParams, URL,
    location: { origin: "https://app.example", pathname: page, replace(url) { state.redirects.push(url); }, reload() { state.reloads++; } },
    window: {
      dispatchEvent(event) { events.push(event.type); for (const listener of windowListeners[event.type] || []) listener(event); },
      addEventListener(type, listener) { (windowListeners[type] ||= []).push(listener); },
      removeEventListener(type, listener) { windowListeners[type] = (windowListeners[type] || []).filter((fn) => fn !== listener); },
      setTimeout, clearTimeout
    },
    importSDK: async (url) => url.endsWith("firebase-app.js") ? { initializeApp: (_config, name) => { state.initializations++; state.appName = name; return { name }; } } : sdk,
    fetch: async (url, options = {}) => url === "/api/firebase-config"
      ? { ok: configOk, headers: new Headers(smtp ? {"X-Verification-Mail":"smtp"} : {}), json: async () => ({}) }
      : (() => {
          if (url === "/api/verification-email") state.sent = options;
          if (url === "/api/password-reset-email") { state.resets++; state.resetRequest=JSON.parse(options.body); }
          const status = url === "/api/session" && state.sessionStatuses.length ? state.sessionStatuses.shift() : state.status;
          return { ok: status === 200, status, json: async () => ({ uid: auth.currentUser?.uid, error: "利用対象ではありません。" }) };
        })()
  });
  const source = fs.readFileSync(path.join(__dirname, "../auth-core.js"), "utf8").replaceAll("import(", "importSDK(");
  await new vm.Script(`(async () => {${source}\n})()`).runInContext(context);
  const loginSource = fs.readFileSync(path.join(__dirname, "../login-page.js"), "utf8");
  if (page !== "/verify-email.html") new vm.Script(`(async () => {${loginSource}\n})()`).runInContext(context);
  const flush = async () => { await new Promise(setImmediate); };
  return {
    node: document.getElementById, defaultAuth, state, events, api: context.window.AppAuth,
    async returnToTab() {
      docEvents.visibilitychange();
      context.window.dispatchEvent(new Event("focus"));
      context.window.dispatchEvent(new Event("pageshow"));
      await flush();
    },
    async action(query, options = {}) {
      const source = fs.readFileSync(path.join(__dirname, "../verify-email.js"), "utf8").replace('await import("./auth-core.js");', "");
      const actionUrl = new URL(query, "https://app.example/verify-email.html");
      context.location.search = actionUrl.search;
      context.location.hash = actionUrl.hash;
      context.history = { replaceState(_state, _title, target) { state.cleanUrl = target; } };
      sdk.checkActionCode = async () => ({
        operation: options.operation || "VERIFY_EMAIL", data: { email: options.email || "member@example.com" }
      });
      sdk.applyActionCode = async (_auth, code) => {
        if (options.error) throw {code: options.error};
        state.applied = code;
        state.verified = true;
      };
      await new vm.Script(`(async (setTimeout) => {${source}\n})(delay)`).runInContext(Object.assign(context, {
        delay: (fn, ms) => { state.continue = fn; state.ms = ms; }
      }));
    },
    async signedOut() {
      auth.currentUser = null;
      observer(null);
      await flush();
    },
    async login(uid, emailVerified) {
      auth.currentUser = { uid, emailVerified, email: "member@example.com", getIdToken: async (force) => { state.sessionTokens.push(Boolean(force)); return "token"; } };
      observer(auth.currentUser);
      await flush();
    },
    async click(id, type = "click") {
      document.getElementById(id).listeners[type]({ preventDefault() {} });
      await flush();
    }
  };
}

test("unverified account stays locked and can request a verification email", async () => {
  const app = await setup();
  await app.login("alice", false);
  assert.equal(app.node("app-content").hidden, true);
  assert.equal(app.node("verification-actions").hidden, false);
  assert.equal(app.api.uid, null);
  await app.click("verification-send");
  assert.equal(app.state.verificationEmails, 1);
});

test("registration and resend use a fixed verification return URL, then Safari focus signs in once", async () => {
  const app = await setup("/register.html");
  await app.signedOut();
  app.node("terms-agreement").checked = true;
  app.node("auth-password").value = "fake-password";
  await app.click("email-register");
  assert.equal(app.node("auth-password").value, "");
  assert.equal(app.node("auth-signed-in").hidden, false);
  assert.equal(app.node("verification-actions").hidden, false);
  assert.equal(app.state.settings.url, "https://app.example/verify-email.html?confirmed=1");
  await app.click("verification-send");
  assert.equal(app.state.verificationEmails, 2);
  assert.equal(app.state.settings.url, "https://app.example/verify-email.html?confirmed=1");
  await app.returnToTab();
  assert.deepEqual(app.state.redirects, []);
  app.state.verified = true;
  await app.returnToTab();
  assert.deepEqual(app.state.sessionTokens, [true]);
  assert.deepEqual(app.state.redirects, ["/home.html"]);
});

test("an unverified session on the login page rechecks on return and respects server denial", async () => {
  const app = await setup("/login.html");
  await app.login("new", false);
  app.state.status = 403;
  app.state.verified = true;
  await app.returnToTab();
  assert.deepEqual(app.state.sessionTokens, [true]);
  assert.equal(app.api.uid, null);
  assert.deepEqual(app.state.redirects, []);
  assert.equal(app.node("retry-login").hidden, false);
  app.state.status = 200;
  await app.click("retry-login");
  assert.equal(app.node("retry-login").hidden, true);
  assert.deepEqual(app.state.redirects, ["/home.html"]);
});

test("the SMTP route never sends a password, recipient or a second Firebase email", async () => {
  const app = await setup("/login.html", true, null, true);
  await app.login("new", false);
  await app.click("verification-send");
  assert.equal(app.state.sent.headers.Authorization, "Bearer token");
  assert.equal(app.state.sent.body, undefined);
  assert.equal(app.state.verificationEmails, 0);
  app.state.status = 429;
  await app.click("verification-send");
  assert.match(app.node("auth-status").textContent, /再送/);
  assert.equal(app.state.verificationEmails, 0);
});

test("pasting a verification link keeps only its code and never follows another origin", async () => {
  const app = await setup("/register.html");
  await app.login("new", false);
  const field = app.node("verification-url");
  for (const url of ["https://other.example/__/auth/action?mode=verifyEmail&oobCode=xyz",
    "https://project.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=xyz"]) {
    field.value = url;
    await app.click("verification-paste", "submit");
    assert.deepEqual(app.state.redirects, []);
  }
  for (const url of ["https://project.firebaseapp.com/__/auth/action?mode=verifyEmail&amp;oobCode=xyz&continueUrl=https://other.example",
    "https://app.example/verify-email.html#mode=verifyEmail&oobCode=xyz"]) {
    field.value = url;
    await app.click("verification-paste", "submit");
    assert.equal(field.value, "");
    assert.equal(app.state.redirects.pop(), "/verify-email.html#mode=verifyEmail&oobCode=xyz");
  }
});

test("the action tab applies only verification codes, refreshes the token and opens home after the delay", async () => {
  for (const prefix of ["?", "#", "?source=mail#"]) {
    const app = await setup("/verify-email.html");
    await app.login("alice", false);
    await app.action(prefix + "mode=verifyEmail&oobCode=abc&continueUrl=https://other.example");
    assert.equal(app.state.cleanUrl, "/verify-email.html");
    assert.equal(app.state.applied, "abc");
    assert.deepEqual(app.state.sessionTokens, [true]);
    assert.deepEqual(app.state.redirects, []);
    assert.equal(app.state.ms, 2500);
    app.state.continue();
    assert.deepEqual(app.state.redirects, ["/home.html"]);
  }
});

test("Firebase's built-in continue button rechecks the session without reusing a code", async () => {
  for (const verified of [false, true]) {
    const app = await setup("/verify-email.html");
    await app.login("alice", false);
    app.state.verified = verified;
    await app.action("?confirmed=1");
    assert.equal(app.state.applied, undefined);
    app.state.continue?.();
    assert.deepEqual(app.state.redirects, verified ? ["/home.html"] : []);
  }
});

test("an invalid link, wrong session, server rejection or switch cannot authorize another user", async () => {
  for (const options of [{operation:"PASSWORD_RESET"}, {error:"auth/expired-action-code"},
    {email:"other@example.com"}, {denied:true}, {switch:true}]) {
    const app = await setup("/verify-email.html");
    await app.login("alice", false);
    if (options.denied) app.state.status = 403;
    await app.action("?mode=verifyEmail&oobCode=abc", options);
    if (options.switch) await app.login("bob", true);
    app.state.continue?.();
    if (options.operation || options.email) assert.equal(app.state.applied, undefined);
    assert.deepEqual(app.state.redirects, []);
    assert.equal(app.api.uid, null);
  }
});

test("a browser without the original session completes verification and goes to login", async () => {
  const app = await setup("/verify-email.html");
  await app.signedOut();
  await app.action("?mode=verifyEmail&oobCode=abc");
  assert.equal(app.state.applied, "abc");
  app.state.continue();
  assert.deepEqual(app.state.redirects, ["/login.html"]);
  assert.deepEqual(app.state.sessionTokens, []);
});

test("password reset and clinic verification are handled by the original Firebase widget", async () => {
  for (const query of ["mode=resetPassword&continueUrl=https://other.example",
    "mode=verifyEmail&continueUrl=https://app.example/clinic-partner-register.html"]) {
    const app = await setup("/verify-email.html");
    await app.signedOut();
    await app.action("?" + query + "&oobCode=abc&apiKey=other-project");
    const target = new URL(app.state.redirects[0]);
    assert.equal(target.origin, "https://project.firebaseapp.com");
    assert.equal(target.pathname, "/__/auth/action");
    assert.equal(target.searchParams.get("apiKey"), "configured-key");
    assert.equal(target.searchParams.get("oobCode"), "abc");
    assert.equal(target.searchParams.get("continueUrl"), query.startsWith("mode=reset") ? null : "https://app.example/clinic-partner-register.html");
    assert.equal(app.state.applied, undefined);
  }
});

test("protected page waits for auth then redirects signed-out visitors", async () => {
  const app = await setup();
  assert.deepEqual(app.state.redirects, []);
  assert.equal(app.node("app-content").hidden, true);
  await app.signedOut();
  assert.deepEqual(app.state.redirects, ["/login.html"]);
  assert.equal(app.node("app-content").hidden, true);
  assert.equal(app.api.uid, null);
});

test("signed-out login page stays available without a redirect loop", async () => {
  const app = await setup("/login.html");
  await app.signedOut();
  assert.deepEqual(app.state.redirects, []);
  assert.equal(app.node("auth-signed-out").hidden, false);
  assert.equal(app.node("auth-controls").disabled, false);
});

test("successful login redirects to home only after verification and authorization", async () => {
  const app = await setup("/login.html");
  await app.login("alice", false);
  assert.deepEqual(app.state.redirects, []);
  app.state.status = 403;
  await app.login("alice", true);
  assert.deepEqual(app.state.redirects, []);
  app.state.status = 200;
  await app.login("alice", true);
  assert.deepEqual(app.state.redirects, ["/home.html"]);
});

test("authorized admin index stays on the admin dashboard", async () => {
  const app = await setup("/admin/index.html");
  await app.login("alice", true);
  assert.deepEqual(app.state.redirects, []);
  assert.equal(app.api.uid, "alice");
});

test("a stale token is refreshed once and the Firebase app is initialized once", async () => {
  const app = await setup();
  app.state.sessionStatuses.push(401, 200);
  await app.login("alice", true);
  assert.equal(app.api.uid, "alice");
  assert.equal(app.state.initializations, 1);
  assert.deepEqual(app.state.sessionTokens, [false, true]);
});

test("a Firebase bootstrap failure is reported instead of leaving the login page waiting forever", async () => {
  const app = await setup("/login.html", false);
  await new Promise(setImmediate);
  assert.equal(app.node("auth-controls").disabled, true);
  assert.match(app.node("auth-status").textContent, /読み込めませんでした/);
});

test("restored session stays on protected page, session loss returns to login", async () => {
  const app = await setup();
  await app.login("alice", true);
  assert.deepEqual(app.state.redirects, []);
  assert.equal(app.node("app-content").hidden, false);
  await app.signedOut();
  assert.deepEqual(app.state.redirects, ["/login.html"]);
  assert.equal(app.node("app-content").hidden, true);
  assert.equal(app.state.reloads, 0);
});
test("verified but server-denied account stays locked", async () => {
  const app = await setup();
  app.state.status = 403;
  await app.login("outsider", true);
  assert.equal(app.api.uid, null);
  assert.equal(app.node("app-content").hidden, true);
  assert.match(app.node("auth-status").textContent, /利用対象/);
});
test("authorized account opens app; switching accounts locks and reloads it", async () => {
  const app = await setup();
  await app.login("alice", true);
  assert.equal(app.api.uid, "alice");
  assert.equal(app.node("app-content").hidden, false);
  assert.ok(app.events.includes("app-authorized"));
  await app.login("bob", true);
  assert.equal(app.api.uid, null);
  assert.equal(app.node("app-content").hidden, true);
  assert.equal(app.state.reloads, 1);
});
test("API rejection closes the app instead of leaving old results visible", async () => {
  const app = await setup();
  await app.login("alice", true);
  app.state.status = 401;
  await assert.rejects(app.api.fetch("/api/gemini-edit", { method: "POST" }));
  assert.equal(app.api.uid, null);
  assert.equal(app.node("app-content").hidden, true);
});
test("password reset gives a generic response and popup errors are actionable", async () => {
  const app = await setup();
  app.node("auth-email").value = "member@example.com";
  await app.click("password-reset");
  assert.equal(app.state.resets, 1);
  assert.deepEqual(app.state.resetRequest,{email:'member@example.com',clinic:false});
  assert.match(app.node("auth-status").textContent, /登録済みのメールアドレスであれば/);
  await app.click("google-login");
  assert.match(app.node("auth-status").textContent, /ポップアップを許可/);
  app.state.googleError = "auth/network-request-failed";
  await app.click("google-login");
  assert.match(app.node("auth-status").textContent, /Chromeの通常タブ/);
  assert.match(app.node("auth-status").textContent, /auth\/network-request-failed/);
});

test("shared logout clears account state and prevents concurrent requests", async () => {
  const app = await setup();
  assert.equal(app.api.signedIn, false);
  assert.equal(app.api.email, "");
  await app.login("alice", true);
  assert.equal(app.api.email, "member@example.com");
  assert.equal(app.api.signedIn, true);
  const pending = app.api.logout();
  assert.equal(app.api.busy, true);
  await app.api.logout();
  await pending;
  assert.equal(app.state.signOuts, 1);
  assert.equal(app.api.busy, false);
  assert.equal(app.api.signedIn, false);
  assert.equal(app.api.email, "");
  assert.equal(app.api.uid, null);
  assert.equal(app.node("app-content").hidden, true);
  assert.ok(app.events.includes("auth-state-changed"));
});

test("logout failure permits retry through the existing account button", async () => {
  const app = await setup();
  await app.login("alice", false);
  app.state.signOutError = true;
  await app.api.logout();
  assert.equal(app.api.signedIn, true);
  assert.equal(app.api.busy, false);
  assert.equal(app.state.reloads, 0);
  assert.ok(app.node("auth-status").textContent.length > 0);
  app.state.signOutError = false;
  await app.click("logout");
  assert.equal(app.state.signOuts, 2);
  assert.equal(app.api.signedIn, false);
});


test("clinic registration starts signed out without changing existing user/admin session", async () => {
  const existing = { uid: "existing-admin", email: "admin@example.com" };
  const app = await setup("/clinic-partner-register.html", true, existing);
  await app.signedOut();
  assert.equal(app.state.appName, "clinic-registration");
  assert.equal(app.state.persistence, "memory");
  assert.equal(app.api.currentUser, null);
  assert.equal(app.defaultAuth.currentUser, existing);
  assert.equal(app.state.signOuts, 0);
  await app.login("new-clinic", false);
  assert.equal(app.api.currentUser.uid, "new-clinic");
  assert.equal(app.defaultAuth.currentUser, existing);
});
test("clinic login keeps its ordinary persisted Firebase session", async () => {
  const existing = { uid: "clinic", email: "clinic@example.com" };
  const app = await setup("/clinic-partner-login.html", true, existing);
  assert.equal(app.state.appName, undefined);
  assert.equal(app.state.persistence, undefined);
  assert.equal(app.api.currentUser, existing);
});

test('private clinic pages redirect anonymous visitors to clinic login and keep content locked',async()=>{
 for(const page of ['/clinic-partner.html','/clinic-partner-password.html']){const app=await setup(page);await app.signedOut();assert.deepEqual(app.state.redirects,['/clinic-partner-login.html']);assert.equal(app.node('app-content').hidden,true);assert.equal(app.api.uid,null);await assert.rejects(app.api.fetch('/api/partner/session'),/ログイン/);}
});
test('clinic registration and login remain public for anonymous visitors',async()=>{
 for(const page of ['/clinic-partner-register.html','/clinic-partner-login.html']){const app=await setup(page);await app.signedOut();assert.deepEqual(app.state.redirects,[]);assert.equal(app.api.uid,null);}
});

test("simulation forbidden responses remain available for inline errors without redirecting", async () => {
  const app = await setup();
  await app.login("alice", true);
  app.state.status = 403;
  for (const url of ["/api/gemini-edit", "/api/account/usage"]) {
    const response = await app.api.fetch(url, { preserveSessionOnForbidden: true });
    assert.equal(response.status, 403);
  }
  assert.equal(app.api.uid, "alice");
  assert.equal(app.node("app-content").hidden, false);
  assert.deepEqual(app.state.redirects, []);
  app.state.status = 401;
  await assert.rejects(app.api.fetch("/api/gemini-edit", { preserveSessionOnForbidden: true }));
  assert.equal(app.api.uid, null);
});
