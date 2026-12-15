const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const {
  DEFAULT_PLAN_CATALOG,
  copyPlanCatalog,
  getPlanPolicy,
  normalizePlanCatalog,
  setPlanCatalog
} = require("../plan-policy");
const { getActivePlanCounts, createPlanAdminHandler } = require("../admin-plan-store");

function catalog() { return copyPlanCatalog(DEFAULT_PLAN_CATALOG); }
function request(body) {
  const value = new EventEmitter();
  value.url = "/api/admin/plans";
  value.method = "PUT";
  value.headers = { "content-type": "application/json" };
  process.nextTick(() => { value.emit("data", Buffer.from(JSON.stringify(body))); value.emit("end"); });
  return value;
}

test("plan catalog rejects invalid chat counts and accepts only integer or unlimited", () => {
  for (const value of [NaN, -1, 1.5, "5", "NaN", ""]) {
    const input = catalog();
    input.monthly.chat = value;
    assert.throws(() => normalizePlanCatalog(input), /チャット回数/);
  }
  const unlimited = catalog();
  unlimited.monthly.chat = "無制限";
  assert.equal(normalizePlanCatalog(unlimited).monthly.chat, "無制限");
  const zero = catalog();
  zero.monthly.chat = 0;
  assert.equal(normalizePlanCatalog(zero).monthly.chat, 0);
});

test("plan catalog accepts only the supported direction counts", () => {
  for (const value of [-1, 2, 6, 8, 1.5, "7"]) {
    const input = catalog();
    input.monthly.directions = value;
    assert.throws(() => normalizePlanCatalog(input), /撮影方向数/);
  }
  for (const value of [0, 1, 7]) {
    const input = catalog();
    input.monthly.directions = value;
    assert.equal(normalizePlanCatalog(input).monthly.directions, value);
  }
});

test("updated catalog is used by the shared policy evaluator", () => {
  const input = catalog();
  input.monthly.simulations = 2;
  input.monthly.chat = 9;
  input.monthly.historyLimit = 4;
  input.monthly.directions = 1;
  input.monthly.ads = true;
  setPlanCatalog(input);
  const policy = getPlanPolicy("monthly");
  assert.deepEqual(policy, { simulationLimit: 2, chatLimit: 9, historyLimit: 4, directions: ["front"], ads: true });
  setPlanCatalog(catalog());
});

test("active plan counts are derived from user plan records and missing users are free", async () => {
  const now = Date.now();
  const planDocs = [
    { id: "monthly-user", data: () => ({ plan: { planType: "monthly", endsAt: now + 100000 } }) },
    { id: "trial-user", data: () => ({ plan: { planType: "monthly", trialStartedAt: now - 1000, endsAt: now + 100000 } }) },
    { id: "expired-user", data: () => ({ plan: { planType: "annual", endsAt: now - 1000 } }) }
  ];
  const firestore = {
    collectionGroup() { return { get: async () => ({ docs: planDocs }) }; },
    collection(name) { return { get: async () => ({ docs: name === "users" ? [{}, {}, {}, {}] : [] }) }; }
  };
  assert.deepEqual(await getActivePlanCounts(firestore), { free: 2, "trial-monthly": 1, "trial-annual": 0, trial: 0, monthly: 1, annual: 0, topup: 0 });
});

test("admin plan API rejects the same invalid values as the shared validator", async () => {
  const settings = { data: () => ({}) };
  const firestore = {
    collection(name) {
      if (name === "adminSettings") return { doc: () => ({ get: async () => settings, set: async () => {} }) };
      return { get: async () => ({ docs: [] }) };
    }
  };
  const handler = createPlanAdminHandler({ firestore, authenticate: async () => ({ uid: "admin" }) });
  const input = catalog();
  input.monthly.chat = 1.5;
  await assert.rejects(handler(request({ plans: input })), (error) => error.status === 400 && /チャット回数/.test(error.message));
});
