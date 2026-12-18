const test = require("node:test");
const assert = require("node:assert/strict");

const storage = new Map();
global.localStorage = {
  getItem(key) { return storage.has(key) ? storage.get(key) : null; },
  setItem(key, value) { storage.set(key, String(value)); },
  removeItem(key) { storage.delete(key); }
};
const policy = require("../plan-policy");

test("free and paid-tier entitlements share the expected direction and chat policy", () => {
  assert.deepEqual(policy.getPlanPolicy("free").directions, ["front"]);
  assert.equal(policy.canUseChat("free"), false);
  assert.equal(policy.isPaidPlan("trial"), true);
  assert.deepEqual(policy.getPlanPolicy("trial-monthly"), policy.getPlanPolicy("monthly"));
  assert.deepEqual(policy.getPlanPolicy("trial-annual"), policy.getPlanPolicy("annual"));
  assert.equal(policy.getPlanPolicy("trial").directions.length, 7);
  assert.equal(policy.getPlanPolicy("monthly").simulationLimit, 30);
  assert.equal(policy.getPlanPolicy("annual").simulationLimit, 365);
  for (const tier of ["trial", "monthly", "annual"]) {
    for (const direction of ["front", "left45", "right45", "left90", "right90", "up", "down"]) {
      assert.equal(policy.canGenerateDirection(tier, direction), true);
    }
  }
});

test("plan context separates the displayed trial from its paid entitlement", () => {
  const now = Date.UTC(2026, 0, 1);
  const catalog = policy.copyPlanCatalog(policy.DEFAULT_PLAN_CATALOG);
  const context = policy.resolvePlanContext({
    planType: "annual",
    trialPlanType: "annual",
    startedAt: now,
    endsAt: now + 365 * 24 * 60 * 60 * 1000,
    trialStartedAt: now
  }, { catalog, now });
  assert.equal(context.displayPlanType, "trial-annual");
  assert.equal(context.entitlementPlanType, "annual");
  assert.equal(context.policy.simulationLimit, catalog.annual.simulations);
  assert.equal(context.policy.chatLimit, Infinity);
  assert.equal(context.policy.directions.length, 7);
});

test("current plan selection wins over a stale trial plan type", () => {
  const now = Date.UTC(2026, 0, 1);
  const context = policy.resolvePlanContext({
    planType: "annual",
    trialPlanType: "monthly",
    startedAt: now,
    endsAt: now + 365 * 24 * 60 * 60 * 1000,
    trialStartedAt: now - 31 * 24 * 60 * 60 * 1000
  }, { now });
  assert.equal(context.displayPlanType, "annual");
  assert.equal(context.entitlementPlanType, "annual");
});

test("shared plan evaluator treats active trial, cancellation and expiration consistently", () => {
  const now = Date.UTC(2026, 0, 1);
  const day = 24 * 60 * 60 * 1000;
  const trial = { planType: "monthly", startedAt: now, endsAt: now + 60 * day, trialStartedAt: now };
  assert.equal(policy.effectivePlanType(trial, now + 29 * day), "trial-monthly");
  assert.equal(policy.effectivePlanType({ ...trial, planType: "annual", trialPlanType: "monthly" }, now + 29 * day), "trial-annual");
  assert.equal(policy.effectivePlanType({ ...trial, cancelled: true }, now + 31 * day), "monthly");
  assert.equal(policy.effectivePlanType({ ...trial, cancelled: true, endsAt: now + 30 * day }, now + 30 * day), "free");
  assert.equal(policy.effectivePlanType({ ...trial, endsAt: now + 30 * day }, now + 30 * day), "free");
  assert.equal(policy.effectivePlanType({ ...trial, planType: "free", trialEndedAt: now + 2 * day }, now + 3 * day), "free");
});

test("current selection overrides stale trial plan data without granting free accounts paid access", () => {
  const now = Date.UTC(2026, 0, 1);
  const plan = { planType: "annual", trialPlanType: "monthly", trialStartedAt: now, endsAt: now + 365 * 86400000 };
  assert.equal(policy.entitlementPlanType(plan, now + 86400000), "annual");
  assert.equal(policy.entitlementPlanType(plan, now + 31 * 86400000), "annual");
  assert.equal(policy.entitlementPlanType({ ...plan, planType: "free", trialEndedAt: now }, now + 86400000), "free");
});

test("account switching replaces the shared server plan context", async () => {
  storage.clear();
  policy.reset();
  const trialPlan = { planType: "annual", trialPlanType: "annual", trialStartedAt: Date.now(), endsAt: Date.now() + 86400000 };
  const trialContext = { plan: trialPlan, displayPlanType: "trial-annual", effectivePlanType: "trial-annual", entitlementPlanType: "annual", policy: { simulationLimit: 365, chatLimit: "unlimited", historyLimit: 50, directions: ["front", "left45", "right45", "left90", "right90", "up", "down"], ads: false } };
  global.window = { AppAuth: { uid: "alice", fetch: async (path) => ({ ok: true, json: async () => path === "/api/account/plan" ? trialContext : {} }) } };
  await policy.initialize();
  assert.equal(policy.getPlanContext().displayPlanType, "trial-annual");
  assert.equal(policy.getPlanContext().policy.chatLimit, Infinity);

  const freeContext = { plan: { planType: "free" }, displayPlanType: "free", effectivePlanType: "free", entitlementPlanType: "free", policy: { simulationLimit: 10, chatLimit: 0, historyLimit: 10, directions: ["front"], ads: true } };
  global.window.AppAuth = { uid: "bob", fetch: async (path) => ({ ok: true, json: async () => path === "/api/account/plan" ? freeContext : {} }) };
  await policy.initialize();
  assert.equal(policy.getPlanContext().displayPlanType, "free");
  assert.deepEqual(policy.getPlanContext().policy.directions, ["front"]);
  assert.equal(policy.getPlanContext().policy.chatLimit, 0);
  policy.reset();
  delete global.window;
});

test("client exposes only server-owned usage operations", () => {
  assert.equal(policy.usageKey, undefined);
  assert.equal(policy.getUsage, undefined);
  assert.equal(policy.canConsumeSimulation, undefined);
  assert.equal(policy.consumeSimulation, undefined);
  assert.equal(policy.consumeChat, undefined);
  assert.equal(policy.addBonusSimulations, undefined);
  assert.equal(policy.migrateServerTopups, undefined);
  assert.equal(typeof policy.getServerUsage, "function");
});

test("older plan labels retain their monthly and annual access", () => {
  storage.set("seikei-selected-plan", "プレミアム");
  storage.set("meylon-trial-started-at", "1");
  assert.equal(policy.currentPlanType(), "annual");
  storage.set("seikei-selected-plan", "スタンダード");
  assert.equal(policy.currentPlanType(), "monthly");
  storage.delete("seikei-selected-plan");
  storage.delete("meylon-trial-started-at");
});

test("legacy free-trial labels migrate to the seven-direction trial policy", () => {
  storage.set("seikei-selected-plan", "無料トライアル");
  storage.set("meylon-trial-started-at", String(Date.now() - 1000));
  assert.equal(policy.currentPlanType(), "trial-monthly");
  assert.equal(policy.isPaidPlan(policy.currentPlanType()), true);
  assert.equal(policy.getPlanPolicy(policy.currentPlanType()).directions.length, 7);
});
