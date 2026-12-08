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
  assert.equal(policy.getPlanPolicy("trial").directions.length, 7);
  assert.equal(policy.getPlanPolicy("monthly").simulationLimit, 30);
  assert.equal(policy.getPlanPolicy("annual").simulationLimit, 365);
  for (const tier of ["trial", "monthly", "annual"]) {
    for (const direction of ["front", "left45", "right45", "left90", "right90", "up", "down"]) {
      assert.equal(policy.canGenerateDirection(tier, direction), true);
    }
  }
});

test("shared plan evaluator treats active trial, cancellation and expiration consistently", () => {
  const now = Date.UTC(2026, 0, 1);
  const day = 24 * 60 * 60 * 1000;
  const trial = { planType: "monthly", startedAt: now, endsAt: now + 60 * day, trialStartedAt: now };
  assert.equal(policy.effectivePlanType(trial, now + 29 * day), "trial");
  assert.equal(policy.effectivePlanType({ ...trial, cancelled: true }, now + 31 * day), "monthly");
  assert.equal(policy.effectivePlanType({ ...trial, cancelled: true, endsAt: now + 30 * day }, now + 30 * day), "free");
  assert.equal(policy.effectivePlanType({ ...trial, endsAt: now + 30 * day }, now + 30 * day), "free");
  assert.equal(policy.effectivePlanType({ ...trial, planType: "free", trialEndedAt: now + 2 * day }, now + 3 * day), "free");
});

test("bonus simulations remain available after the included allowance is exhausted", () => {
  const type = "monthly";
  storage.set(policy.usageKey(type), JSON.stringify({ simulations: 30, chats: 0, bonusSimulations: 2 }));
  assert.equal(policy.canConsumeSimulation(type), true);
  assert.equal(policy.consumeSimulation(type), true);
  assert.deepEqual(policy.getUsage(type), { simulations: 30, chats: 0, bonusSimulations: 1 });
  assert.equal(policy.consumeSimulation(type), true);
  assert.equal(policy.consumeSimulation(type), false);
});

test("trial add-on simulations can be used after the trial allowance is exhausted", () => {
  const type = "trial";
  storage.set(policy.usageKey(type), JSON.stringify({ simulations: 10, chats: 0, bonusSimulations: 0 }));
  assert.equal(policy.addBonusSimulations(15, type), 15);
  assert.equal(policy.canConsumeSimulation(type), true);
  assert.equal(policy.consumeSimulation(type), true);
  assert.deepEqual(policy.getUsage(type), { simulations: 10, chats: 0, bonusSimulations: 14 });
});

test("legacy top-ups survive switching from trial to monthly and remain paid-only", () => {
  storage.set("meylon-plan-bonus:anonymous", "0");
  storage.set(policy.usageKey("trial"), JSON.stringify({ simulations: 10, chats: 0, bonusSimulations: 2 }));
  storage.set(policy.usageKey("monthly"), JSON.stringify({ simulations: 30, chats: 0, bonusSimulations: 0 }));

  assert.equal(policy.getUsage("trial").bonusSimulations, 2);
  assert.equal(policy.canConsumeSimulation("monthly"), true);
  assert.equal(policy.consumeSimulation("monthly"), true);
  assert.equal(policy.getUsage("monthly").bonusSimulations, 1);

  storage.set(policy.usageKey("free"), JSON.stringify({ simulations: 10, chats: 0, bonusSimulations: 0 }));
  assert.equal(policy.canConsumeSimulation("free"), false);
});

test("annual allowance uses the subscription anniversary rather than calendar year", () => {
  storage.set("meylon-plan-started-at", String(new Date(2026, 5, 14).getTime()));
  assert.match(policy.usageKey("annual"), /^meylon-plan-usage:annual:2026-06-14:/);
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
  assert.equal(policy.currentPlanType(), "trial");
  assert.equal(policy.isPaidPlan(policy.currentPlanType()), true);
  assert.equal(policy.getPlanPolicy(policy.currentPlanType()).directions.length, 7);
});
