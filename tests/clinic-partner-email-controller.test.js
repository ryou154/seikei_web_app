const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  vm = require("node:vm");
const source = fs.readFileSync(
  require.resolve("../clinic-partner-auth.js"),
  "utf8",
);
const start = source.indexOf("async function completeEmailLogin()");
const end = source.indexOf('$("email-link-form")?.addEventListener', start);
function controller(finish, session = {}, entered = "clinic@example.invalid") {
  const events = [],
    button = {},
    error = { textContent: "" };
  const location = {
    href: "https://app.example/clinic-partner-login.html?mode=signIn&oobCode=fixture-code",
    replace: (path) => events.push(["redirect", path]),
  };
  const form = {
    reportValidity: () => true,
    elements: { email: { value: entered } },
    querySelector: () => button,
  };
  const context = vm.createContext({
    $: (id) => (id === "email-link-form" ? form : error),
    window: { AppAuth: session },
    location,
    localStorage: {},
    history: {
      replaceState: (_, __, path) => {
        events.push(["clear", path]);
        location.href = "https://app.example" + path;
      },
    },
    messages: { "auth/invalid-action-code": "invalid" },
    finishClinicEmailLink: (args) => {
      events.push(["consume", args.href]);
      return finish(args);
    },
  });
  vm.runInContext(
    "const emailLoginHref=location.href;let emailLoginBusy=false,emailLoginFinished=false;const auth=()=>window.AppAuth;" +
      source.slice(start, end),
    context,
  );
  return {
    run: () => vm.runInContext("completeEmailLogin()", context),
    events,
    button,
    error,
    location,
  };
}
test("a concurrent submit consumes the action once and clears the URL before Firebase callbacks can reload", async () => {
  let resolve,
    calls = 0;
  const c = controller(() => {
    calls++;
    return new Promise((r) => (resolve = r));
  });
  const first = c.run();
  await c.run();
  assert.equal(calls, 1);
  assert.equal(c.events[0][0], "clear");
  assert.equal(c.events[1][0], "consume");
  assert.ok(c.events[1][1].includes("oobCode=fixture-code"));
  assert.ok(!c.location.href.includes("oobCode"));
  resolve({});
  await first;
  await c.run();
  assert.equal(calls, 1);
  assert.equal(c.events.filter((e) => e[0] === "redirect").length, 1);
  assert.equal(c.events.at(-1)[1], "clinic-partner-password.html?from=email");
  assert.equal(c.button.disabled, true);
});
test("a used link recovers only a matching server-authorized account", async () => {
  const rejected = async () => {
    throw Object.assign(Error("used"), { code: "auth/invalid-action-code" });
  };
  const session = {
    uid: "verified",
    currentUser: {
      uid: "verified",
      email: "clinic@example.invalid",
      emailVerified: true,
    },
  };
  const allowed = controller(rejected, session);
  await allowed.run();
  assert.equal(allowed.events.at(-1)[0], "redirect");
  assert.equal(
    allowed.events.at(-1)[1],
    "clinic-partner-password.html?from=email",
  );
  for (const [identity, email] of [
    [session, "different@example.invalid"],
    [{ ...session, uid: null }, "clinic@example.invalid"],
  ]) {
    const denied = controller(rejected, identity, email);
    await denied.run();
    assert.equal(denied.events.filter((e) => e[0] === "redirect").length, 0);
    assert.equal(denied.error.textContent, "invalid");
    assert.equal(denied.button.disabled, false);
  }
});

test("email verification returns to the registration form to finish the application", async () => {
  const source = fs.readFileSync(require.resolve("../clinic-partner-auth.js"), "utf8"),
    start = source.indexOf("async function sendVerification()"),
    end = source.indexOf("async function applySaved()", start),
    status = { textContent: "" },
    events = [],
    context = vm.createContext({
      $: () => status,
      location: { origin: "https://app.example" },
      auth: () => ({
        currentUser: { uid: "new-user" },
        firebaseSdk: {
          sendEmailVerification: async (_user, options) => events.push(options),
        },
      }),
    });
  vm.runInContext(source.slice(start, end), context);
  await vm.runInContext("sendVerification()", context);
  assert.equal(events[0].url, "https://app.example/clinic-partner-register.html");
  assert.match(status.textContent, /申請はその操作後に送信されます/);
});
