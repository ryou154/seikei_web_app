const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const load = () => import("data:text/javascript;base64," + Buffer.from(fs.readFileSync(require.resolve("../clinic-partner-shared.js"), "utf8")).toString("base64"));

test("reservation uses the signed-in user's name, email and account-scoped phone", async () => {
  const {reservationContact} = await load();
  const result = reservationContact({uid:"user-a",displayName:" 登録氏名 ",email:"a@example.com"}, {name:"古い氏名",phone:"000"}, key => {
    assert.equal(key,"meylon-profile-phone:user-a");
    return "09012345678";
  });
  assert.deepEqual(result,{name:"登録氏名",phone:"09012345678",email:"a@example.com"});
});

test("missing account data falls back to saved reservation contact, including blocked storage", async () => {
  const {reservationContact} = await load();
  assert.deepEqual(reservationContact({uid:"user-b",email:"b@example.com"}, {name:"予約氏名",phone:"08012345678"}, () => {throw Error("blocked");}),
    {name:"予約氏名",phone:"08012345678",email:"b@example.com"});
  assert.equal(reservationContact({uid:"user-b",phoneNumber:"09011112222"},{phone:"old"}).phone,"09011112222");
});
