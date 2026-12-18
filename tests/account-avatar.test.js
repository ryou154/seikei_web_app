const test = require("node:test");
const assert = require("node:assert/strict");
const { Readable } = require("node:stream");
const { createCanvas } = require("@napi-rs/canvas");
const { createAccountHandler, createStore } = require("../account-store");
const { database } = require("./helpers/clinic-partner-memory");

function setup() {
  const store = createStore(database());
  const handle = createAccountHandler({
    authenticate: async request => ({ uid: request.user }), getStore: () => store
  });
  return (uid, method, body, url = "/api/account/avatar") => {
    const request = Readable.from(body ? [JSON.stringify(body)] : []);
    return handle(Object.assign(request, { url, method, user: uid, headers: { "content-type": "application/json" } }));
  };
}

function png(color, size = 256) {
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);
  return canvas.toDataURL("image/png");
}

test("avatar reads and writes are isolated by the authenticated account", async () => {
  const request = setup();
  const avatar = png("teal");
  const result = await request("A", "PUT", { avatar, uid: "B" });
  assert.equal(result.status, 200);
  assert.equal(result.data.avatar, avatar);
  assert.deepEqual((await request("A", "GET")).data, result.data);
  assert.deepEqual((await request("B", "GET")).data, { avatar: null, initialized: false });
  assert.equal((await request("B", "GET", null, "/api/account/avatar?uid=A")).status, 404);
  assert.equal((await request("A", "POST")).status, 405);
  await request("A", "PUT", { residencePrefecture: "東京都" }, "/api/account/profile");
  assert.equal((await request("A", "GET")).data.avatar, avatar);
});

test("two legacy devices cannot overwrite a saved or deleted avatar by migrating", async () => {
  const request = setup();
  const migrate = avatar => request("A", "PUT", { avatar, migrate: true });
  const icons = [png("red"), png("blue")];
  const [first, second] = await Promise.all(icons.map(migrate));
  assert.ok(icons.includes(first.data.avatar));
  assert.equal(first.data.avatar, second.data.avatar);
  const replacement = png("purple");
  await request("A", "PUT", { avatar: replacement });
  assert.equal((await migrate(icons[0])).data.avatar, replacement);
  await request("A", "DELETE");
  assert.deepEqual((await migrate(icons[1])).data, { avatar: null, initialized: true });
  assert.equal((await request("A", "GET")).data.avatar, null);
  assert.equal((await request("A", "PUT", { avatar: replacement })).data.avatar, replacement);
});

test("invalid avatars cannot replace the current icon", async () => {
  const request = setup();
  const avatar = png("green");
  await request("A", "PUT", { avatar });
  for (const invalid of [null, "https://example.com/a", "data:image/svg+xml;base64,QQ==",
    "data:image/png;base64,cG5n", png("black", 512), avatar.slice(0, 80)]) {
    assert.equal((await request("A", "PUT", { avatar: invalid })).status, 400);
  }
  assert.equal((await request("A", "PUT", { avatar: "A".repeat(400000) })).status, 413);
  assert.equal((await request("A", "GET")).data.avatar, avatar);
});
