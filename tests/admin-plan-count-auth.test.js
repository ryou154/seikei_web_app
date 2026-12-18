
const test = require("node:test");
const assert = require("node:assert/strict");
const { getActivePlanCounts } = require("../admin-plan-store");

test("active counts include Auth users without parent documents and exclude orphan plans", async () => {
  const docs = [
    { ref: { path: "users/paid/private/subscription" }, data: () => ({ plan: { planType: "monthly", endsAt: Date.now() + 86400000 } }) },
    { ref: { path: "users/orphan/private/subscription" }, data: () => ({ plan: { planType: "annual", endsAt: Date.now() + 86400000 } }) },
    { ref: { path: "other/x/private/subscription" }, data: () => ({ plan: { planType: "annual" } }) }
  ];
  const firestore = { collectionGroup: () => ({ get: async () => ({ docs }) }) };
  const listUsers = async (limit, token) => token
    ? { users: [{ uid: "free" }, { uid: "paid" }] }
    : { users: [{ uid: "paid" }], pageToken: "next" };
  const counts = await getActivePlanCounts(firestore, listUsers);
  assert.deepEqual(counts, { free: 1, "trial-monthly": 0, "trial-annual": 0, trial: 0, monthly: 1, annual: 0, topup: 0 });
});

test("active counts do not silently report zero when Auth listing fails", async () => {
  const firestore = { collectionGroup: () => ({ get: async () => ({ docs: [] }) }) };
  await assert.rejects(getActivePlanCounts(firestore, async () => { throw Error("auth unavailable"); }), /auth unavailable/);
});
