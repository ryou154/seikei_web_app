const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
const helper = () =>
  import(
    "data:text/javascript;base64," +
      fs
        .readFileSync(require.resolve("../clinic-partner-email-link.js"))
        .toString("base64")
  );
const store = () => {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) || null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
};

test("a fresh phone can complete a link without the sending device's storage", async () => {
  const { finishClinicEmailLink } = await helper();
  const auth = { currentUser: null };
  const phoneStorage = store();
  let used = 0;
  const result = await finishClinicEmailLink({
    auth, storage: phoneStorage, email: " clinic@example.invalid ", href: "https://public.example/clinic-partner-login.html?mode=signIn&oobCode=test",
    sdk: {
      isSignInWithEmailLink: () => true,
      signInWithEmailLink: async (a, email, href) => {
        assert.equal(a, auth);
        assert.equal(email, "clinic@example.invalid");
        assert.ok(href.startsWith("https://public.example/"));
        used++;
        return {user:{uid:"clinic-user"}};
      },
    },
  });
  assert.equal(used, 1);
  assert.equal(result.user.uid, "clinic-user");
});
test("Firebase sends only to the signed-in verified account with a fixed login continuation", async () => {
  const { sendClinicLoginLink, storedClinicEmail } = await helper();
  const storage = store();
  const auth = {
    currentUser: { email: "clinic@example.invalid", emailVerified: true },
  };
  let sent;
  const sdk = {
    sendSignInLinkToEmail: async (...args) => {
      sent = args;
    },
  };
  await sendClinicLoginLink({
    sdk,
    auth,
    storage,
    origin: "https://app.example",
  });
  assert.equal(sent[0], auth);
  assert.equal(sent[1], auth.currentUser.email);
  assert.deepEqual(sent[2], {
    url: "https://app.example/clinic-partner-login.html",
    handleCodeInApp: true,
  });
  assert.equal(storedClinicEmail(storage), auth.currentUser.email);
  await assert.rejects(
    sendClinicLoginLink({
      sdk,
      auth: { currentUser: { email: "x", emailVerified: false } },
      storage,
      origin: "https://app.example",
    }),
  );
});
test("failed Firebase sends are not recorded as successful", async () => {
  const { sendClinicLoginLink, storedClinicEmail } = await helper();
  const storage = store();
  let error = Object.assign(Error("disabled"), {
    code: "auth/operation-not-allowed",
  });
  await assert.rejects(
    sendClinicLoginLink({
      sdk: {
        sendSignInLinkToEmail: async () => {
          throw error;
        },
      },
      auth: {
        currentUser: { email: "clinic@example.invalid", emailVerified: true },
      },
      origin: "https://app.example",
      storage,
    }),
    (e) => e === error,
  );
  assert.equal(storedClinicEmail(storage), "");
});
test("email link completion requires Firebase validation and clears saved email only after success", async () => {
  const { sendClinicLoginLink, finishClinicEmailLink, storedClinicEmail } =
    await helper();
  const storage = store(),
    auth = {
      currentUser: { email: "clinic@example.invalid", emailVerified: true },
    };
  await sendClinicLoginLink({
    sdk: { sendSignInLinkToEmail: async () => {} },
    auth,
    storage,
    origin: "https://app.example",
  });
  let calls = 0;
  const sdk = {
    isSignInWithEmailLink: () => false,
    signInWithEmailLink: async () => calls++,
  };
  await assert.rejects(
    finishClinicEmailLink({
      sdk,
      auth,
      storage,
      email: "clinic@example.invalid",
      href: "https://app.example/invalid",
    }),
  );
  assert.equal(calls, 0);
  assert.ok(storedClinicEmail(storage));
  sdk.isSignInWithEmailLink = () => true;
  sdk.signInWithEmailLink = async (a, email, href) => {
    assert.equal(email, "clinic@example.invalid");
    assert.equal(href, "valid-link");
    return { user: { uid: "test" } };
  };
  assert.equal(
    (
      await finishClinicEmailLink({
        sdk,
        auth,
        storage,
        email: " clinic@example.invalid ",
        href: "valid-link",
      })
    ).user.uid,
    "test",
  );
  assert.equal(storedClinicEmail(storage), "");
});
