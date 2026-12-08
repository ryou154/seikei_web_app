const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync(require.resolve("../auth-core.js"), "utf8");
async function navigate(pathname, mode, signedIn = true, search = "", previous = false) {
  const destinations = [];
  const context = vm.createContext({
    document: {body: {dataset: {clinicAuth: mode}}, getElementById: id => !signedIn && id === "app-content" ? {hidden:true} : null},
    location: {pathname, search, replace: url => destinations.push(url)},
    window: {dispatchEvent() {}}, Event: class {}, URLSearchParams,
  });
  vm.runInContext(source.slice(0, source.indexOf("\ntry {")), context);
  if(previous)vm.runInContext('authorizedUid="old-account";',context);
  await vm.runInContext(signedIn ? 'auth = {currentUser: {uid: "verified-user", emailVerified: true}}; authorizeUser = async () => ({uid: "verified-user"}); checkSession(auth.currentUser);' : 'auth = {currentUser:null}; checkSession(null);', context);
  return destinations;
}
test("clinic sign-in and restored sessions go to the clinic portal, including legacy markup", async () => {
  assert.deepEqual(await navigate("/clinic-partner-login.html", "public"), ["/clinic-partner.html"]);
  assert.deepEqual(await navigate("/clinic-partner-login.html"), ["/clinic-partner.html"]);
});

test("signed-out private pages use the correct clinic or user login without exposing content", async () => {
  assert.deepEqual(await navigate("/clinic-partner.html", "private", false), ["/clinic-partner-login.html"]);
  assert.deepEqual(await navigate("/mypage.html", undefined, false), ["/login.html"]);
});
test("clinic registration stays open and regular users retain their home destination", async () => {
  assert.deepEqual(await navigate("/clinic-partner-register.html", "public"), []);
  assert.deepEqual(await navigate("/login.html"), ["/home.html"]);
  assert.deepEqual(await navigate("/clinic-partner.html", "private"), []);
});

test("email action links are consumed before a previously signed-in account can redirect", async () => {
  assert.deepEqual(await navigate("/clinic-partner-login.html", "public", true, "?mode=signIn&oobCode=test-code"), []);
});

test("email sign-in account switches wait for password setup instead of reloading mid-consumption",async()=>{assert.deepEqual(await navigate("/clinic-partner-login.html","public",true,"?mode=signIn&oobCode=test-code",true),[]);});

test("reservation sign-in preserves the selected clinic", async () => {
  const target = "/clinic-reservation.html?clinic=clinic-123";
  assert.deepEqual(await navigate("/clinic-reservation.html", undefined, false, "?clinic=clinic-123"), ["/login.html?next=" + encodeURIComponent(target)]);
  assert.deepEqual(await navigate("/login.html", undefined, true, "?next=" + encodeURIComponent(target)), [target]);
});

test("reservation sign-in also preserves the chosen treatment", async () => {
  const target = "/clinic-reservation.html?" + new URLSearchParams({clinic:"clinic-123",treatment:"目の下の切らないクマ取り（パーフェクト）"});
  assert.deepEqual(await navigate("/login.html", undefined, true, "?next=" + encodeURIComponent(target)), [target]);
});

test("reservation return rejects external URLs and unrelated pages", async () => {
  for (const target of ["https://example.com", "//example.com", "/admin/clinics.html", "/clinic-reservation.html?clinic=x&next=https://example.com"]) {
    assert.deepEqual(await navigate("/login.html", undefined, true, "?next=" + encodeURIComponent(target)), ["/home.html"]);
  }
});
