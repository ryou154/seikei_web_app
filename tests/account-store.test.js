const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { createAccountHandler, normalizeSettings, normalizeProfile, normalizePlan, effectivePlanType, usagePeriod, HISTORY_LIMIT } = require("../account-store");
function profile() {
  return {
    gender: "female", style: "natural", eye: "double", nose: "high", face: "vline",
    mouth: "natural", forehead: "none", strength: 50, imageEngine: "gemini", region: "東京",
    budget: "medium", downtime: "standard", clinicPriority: "match", priority: "natural",
    custom: { style: "", eye: "", nose: "", face: "", mouth: "", forehead: "" }
  };
}
function req(method, url, body) {
  const request = new EventEmitter();
  request.method = method;
  request.url = url;
  request.headers = { authorization: "Bearer ok", ...(body === undefined ? {} : { "content-type": "application/json" }) };
  process.nextTick(() => {
    if (body !== undefined) request.emit("data", Buffer.from(JSON.stringify(body)));
    request.emit("end");
  });
  return request;
}
function fakeStore() {
  const state = new Map();
  const key = (uid, kind) => `${uid}:${kind}`;
  return {
    async profile(uid) { return state.get(key(uid, "profile")) || null; },
    async saveProfile(uid, value) { state.set(key(uid, "profile"), value); return value; },
    async deleteProfile(uid) { state.delete(key(uid, "profile")); },
    async plan(uid) { return state.get(key(uid, "plan")) || null; },
    async savePlan(uid, value) { state.set(key(uid, "plan"), value); return value; },
    async usage(uid, period) { const record = state.get(key(uid, "usage")) || {}; return { ...(record.periods?.[period] || {}), bonusSimulations: record.bonusSimulations || 0 }; },
    async consumeSimulation(uid, period, limit, planType, operationId) {
      const record = state.get(key(uid, "usage")) || { periods: {}, bonusSimulations: 0 };
      const current = record.periods[period] || { simulations: 0, chats: 0, operations: {} };
      if (current.operations[operationId]) return { ok: true, duplicate: true, usage: { ...current, bonusSimulations: record.bonusSimulations } };
      let simulations = current.simulations;
      let bonusSimulations = record.bonusSimulations;
      let consumedBonus = false;
      if (simulations < limit) simulations += 1;
      else if (planType !== "free" && bonusSimulations > 0) { bonusSimulations -= 1; consumedBonus = true; }
      else return { ok: false, usage: { ...current, bonusSimulations } };
      const next = { ...record, bonusSimulations, periods: { ...record.periods, [period]: { ...current, simulations, operations: { ...current.operations, [operationId]: { consumedBonus } } } } };
      state.set(key(uid, "usage"), next);
      return { ok: true, usage: { ...next.periods[period], bonusSimulations } };
    },
    async refundSimulation(uid, period, operationId) {
      const record = state.get(key(uid, "usage")) || { periods: {}, bonusSimulations: 0 };
      const current = record.periods[period]; const operation = current?.operations?.[operationId]; if (!operation) return false;
      const operations = { ...current.operations }; delete operations[operationId];
      const next = { ...record, bonusSimulations: record.bonusSimulations + (operation.consumedBonus ? 1 : 0), periods: { ...record.periods, [period]: { ...current, simulations: Math.max(0, current.simulations - (operation.consumedBonus ? 0 : 1)), operations } } };
      state.set(key(uid, "usage"), next); return true;
    },
    async consumeChat(uid, period, limit, operationId) {
      const record = state.get(key(uid, "usage")) || { periods: {}, bonusSimulations: 0 };
      const current = { simulations: 0, chats: 0, operations: {}, chatOperations: {}, ...(record.periods[period] || {}) };
      if (current.chatOperations[operationId]) return { ok: true, duplicate: true, usage: { ...current, bonusSimulations: record.bonusSimulations } };
      if (limit !== Infinity && current.chats >= limit) return { ok: false, usage: { ...current, bonusSimulations: record.bonusSimulations } };
      const next = { ...record, periods: { ...record.periods, [period]: { ...current, chats: current.chats + 1, chatOperations: { ...current.chatOperations, [operationId]: {} } } } };
      state.set(key(uid, "usage"), next);
      return { ok: true, usage: { ...next.periods[period], bonusSimulations: record.bonusSimulations } };
    },
    async refundChat(uid, period, operationId) {
      const record = state.get(key(uid, "usage")) || { periods: {}, bonusSimulations: 0 };
      const current = record.periods[period]; const operation = current?.chatOperations?.[operationId]; if (!operation) return false;
      const chatOperations = { ...current.chatOperations }; delete chatOperations[operationId];
      const next = { ...record, periods: { ...record.periods, [period]: { ...current, chats: Math.max(0, current.chats - 1), chatOperations } } };
      state.set(key(uid, "usage"), next); return true;
    },
    async addBonusSimulations(uid, count) { const record = state.get(key(uid, "usage")) || { periods: {}, bonusSimulations: 0 }; record.bonusSimulations += count; state.set(key(uid, "usage"), record); return record.bonusSimulations; },
    async migrateLegacyBonusSimulations(uid, count) { const record = state.get(key(uid, "usage")) || { periods: {}, bonusSimulations: 0 }; if (record.legacyTopupMigrated) return { migrated: false, bonusSimulations: record.bonusSimulations }; record.bonusSimulations += count; record.legacyTopupMigrated = true; state.set(key(uid, "usage"), record); return { migrated: true, bonusSimulations: record.bonusSimulations }; },
    async settings(uid) { return state.get(key(uid, "settings")) || null; },
    async saveSettings(uid, value) { state.set(key(uid, "settings"), value); return value; },
    async deleteSettings(uid) { state.delete(key(uid, "settings")); },
    async history(uid) { return state.get(key(uid, "history")) || []; },
    async saveHistory(uid, value) {
      const current = state.get(key(uid, "history")) || [];
      const next = current.some((item) => item.id === value.id) ? current : [{ ...value, savedAt: "now" }, ...current].slice(0, HISTORY_LIMIT);
      state.set(key(uid, "history"), next);
      return next;
    },
    async deleteHistory(uid, id) {
      const next = id ? (state.get(key(uid, "history")) || []).filter((item) => item.id !== id) : [];
      state.set(key(uid, "history"), next);
      return next;
    }
  };
}
function setup(uid = "user-a") {
  const store = fakeStore();
  const handler = createAccountHandler({
    authenticate: async () => ({ uid, email: `${uid}@example.com` }),
    getStore: () => store
  });
  return { store, handler };
}
test("normalizes only the settings schema", () => {
  const input = { requestText: " 希望 ", profile: { ...profile(), ownerId: "victim" }, ownerId: "victim", image: "secret" };
  const value = normalizeSettings(input);
  assert.equal(value.requestText, "希望");
  assert.equal(value.profile.ownerId, undefined);
  assert.equal(value.image, undefined);
});
test("rejects malformed, oversized and invalid settings", () => {
  assert.throws(() => normalizeSettings({}), /設定データ/);
  assert.throws(() => normalizeSettings({ requestText: "x".repeat(2001), profile: profile() }), /2000/);
  assert.throws(() => normalizeSettings({ requestText: "", profile: { ...profile(), strength: 101 } }), /0〜100/);
  assert.throws(() => normalizeSettings({ requestText: "", profile: { ...profile(), style: "<script>" } }), /選択項目/);
});
test("profile accepts only a Japanese prefecture", () => {
  assert.deepEqual(normalizeProfile({ residencePrefecture: " 大阪府 " }), { residencePrefecture: "大阪府" });
  assert.throws(() => normalizeProfile({ residencePrefecture: "大阪市" }), /都道府県/);
  assert.throws(() => normalizeProfile({ residencePrefecture: 27 }), /都道府県/);
});
test("profile uses verified uid and remains isolated", async () => {
  const store = fakeStore();
  const handlerA = createAccountHandler({ authenticate: async () => ({ uid: "a" }), getStore: () => store });
  const handlerB = createAccountHandler({ authenticate: async () => ({ uid: "b" }), getStore: () => store });
  assert.equal((await handlerA(req("PUT", "/api/account/profile", { residencePrefecture: "東京都", uid: "b" }))).status, 200);
  assert.equal((await handlerB(req("GET", "/api/account/profile"))).data.profile, null);
  assert.equal((await handlerA(req("GET", "/api/account/profile"))).data.profile.residencePrefecture, "東京都");
  assert.equal((await handlerA(req("DELETE", "/api/account/profile"))).data.profile, null);
});
test("settings use verified uid and remain isolated", async () => {
  const store = fakeStore();
  const handlerA = createAccountHandler({ authenticate: async () => ({ uid: "a" }), getStore: () => store });
  const handlerB = createAccountHandler({ authenticate: async () => ({ uid: "b" }), getStore: () => store });
  const body = { requestText: "a", profile: profile(), ownerId: "b" };
  assert.equal((await handlerA(req("PUT", "/api/account/settings", body))).status, 200);
  assert.equal((await handlerB(req("GET", "/api/account/settings"))).data.settings, null);
  assert.equal((await handlerA(req("GET", "/api/account/settings"))).data.settings.requestText, "a");
});
test("plan selections persist per authenticated account and cancellation keeps the paid term", async () => {
  const store = fakeStore();
  const handlerA = createAccountHandler({ authenticate: async () => ({ uid: "a" }), getStore: () => store });
  const handlerB = createAccountHandler({ authenticate: async () => ({ uid: "b" }), getStore: () => store });
  const selected = await handlerA(req("PUT", "/api/account/plan", { planType: "annual" }));
  assert.equal(selected.status, 200);
  assert.equal(selected.data.displayPlanType, "trial-annual");
  assert.equal(selected.data.effectivePlanType, "trial-annual");
  assert.equal(selected.data.entitlementPlanType, "annual");
  assert.deepEqual(selected.data.policy, { simulationLimit: 365, chatLimit: "unlimited", historyLimit: 50, directions: ["front", "left45", "right45", "left90", "right90", "up", "down"], ads: false });
  assert.equal((await handlerB(req("GET", "/api/account/plan"))).data.plan, null);
  const read = await handlerA(req("GET", "/api/account/plan"));
  assert.equal(read.data.plan.planType, "annual");
  assert.equal(read.data.displayPlanType, "trial-annual");
  assert.equal(read.data.effectivePlanType, "trial-annual");
  assert.equal(read.data.policy.chatLimit, "unlimited");
  const cancelled = await handlerA(req("PUT", "/api/account/plan", { cancel: true }));
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.data.plan.cancelled, true);
  assert.equal(cancelled.data.plan.endsAt, selected.data.plan.trialStartedAt + 30 * 24 * 60 * 60 * 1000);
  assert.equal((await handlerA(req("PUT", "/api/account/plan", { planType: "forged" }))).status, 400);
});
test("an active trial grants paid entitlements even when legacy data says free", () => {
  const now = Date.now();
  const activeTrial = { planType: "free", trialStartedAt: now - 1000 };
  assert.equal(effectivePlanType(activeTrial, now), "trial-monthly");
  assert.equal(effectivePlanType({ ...activeTrial, trialStartedAt: now - 31 * 24 * 60 * 60 * 1000 }, now), "free");
  const freeSelection = normalizePlan({ planType: "free" }, activeTrial, now);
  assert.equal(freeSelection.trialStartedAt, activeTrial.trialStartedAt);
  assert.equal(freeSelection.trialEndedAt, now);
  assert.equal(effectivePlanType(freeSelection, now), "free");
});
test("trial transitions, cancellation, expiration and re-selection use one shared entitlement rule", () => {
  const day = 24 * 60 * 60 * 1000;
  const start = Date.UTC(2026, 0, 1);
  const first = normalizePlan({ planType: "monthly" }, null, start);
  assert.equal(effectivePlanType(first, start + 10 * day), "trial-monthly");

  const changed = normalizePlan({ planType: "annual" }, first, start + 10 * day);
  assert.equal(changed.trialStartedAt, start);
  assert.equal(changed.trialPlanType, "annual");
  assert.equal(effectivePlanType(changed, start + 29 * day), "trial-annual");
  assert.equal(effectivePlanType(changed, start + 30 * day), "annual");

  const cancelledDuringTrial = normalizePlan({ cancel: true }, changed, start + 20 * day);
  assert.equal(cancelledDuringTrial.endsAt, start + 30 * day);
  assert.equal(effectivePlanType(cancelledDuringTrial, start + 29 * day), "trial-annual");
  assert.equal(effectivePlanType(cancelledDuringTrial, start + 30 * day), "free");

  const cancelled = normalizePlan({ cancel: true }, changed, start + 31 * day);
  assert.equal(cancelled.cancelled, true);
  assert.equal(effectivePlanType(cancelled, cancelled.endsAt - 1), "annual");
  assert.equal(effectivePlanType(cancelled, cancelled.endsAt), "free");

  const expiredUncancelled = { ...changed, cancelled: false, endsAt: start + 40 * day };
  assert.equal(effectivePlanType(expiredUncancelled, start + 40 * day), "free");
  const renewed = normalizePlan({ planType: "annual" }, expiredUncancelled, start + 45 * day);
  assert.equal(renewed.endsAt, start + 45 * day + 365 * day);
  assert.equal(effectivePlanType(renewed, start + 45 * day), "annual");

  const selectedFree = normalizePlan({ planType: "free" }, first, start + 5 * day);
  const selectedPaidAgain = normalizePlan({ planType: "monthly" }, selectedFree, start + 6 * day);
  assert.equal(effectivePlanType(selectedPaidAgain, start + 6 * day), "monthly");
});
test("usage periods roll over by calendar month and annual anniversary", () => {
  const january = new Date(Date.UTC(2026, 0, 31, 14, 59));
  const february = new Date(Date.UTC(2026, 0, 31, 15));
  assert.equal(usagePeriod("monthly", null, january), "2026-01");
  assert.equal(usagePeriod("monthly", null, february), "2026-02");
  const start = Date.UTC(2025, 5, 14, 15);
  assert.equal(usagePeriod("annual", { startedAt: start }, new Date(Date.UTC(2026, 5, 14, 14, 59))), "2025-06-15:0");
  assert.equal(usagePeriod("annual", { startedAt: start }, new Date(Date.UTC(2026, 5, 14, 15))), "2025-06-15:1");
});
test("usage is server-owned, idempotent and refunded when generation fails", async () => {
  const { store, handler } = setup();
  const now = Date.now();
  const plan = { planType: "monthly", startedAt: now - 31 * 86400000, endsAt: now + 30 * 86400000, trialStartedAt: now - 31 * 86400000 };
  await store.savePlan("user-a", plan);
  const operationId = "simulation-request-0001";
  const period = usagePeriod("monthly", plan);
  const first = await store.consumeSimulation("user-a", period, 30, "monthly", operationId, true);
  assert.equal(first.usage.simulations, 1);
  assert.equal((await store.consumeSimulation("user-a", period, 30, "monthly", operationId, true)).duplicate, true);
  assert.equal(await store.refundSimulation("user-a", period, operationId), true);
  assert.equal((await handler(req("GET", "/api/account/usage"))).data.usage.simulations, 0);
});
test("usage API exposes both remaining-count inputs and the common plan limits", async () => {
  const { store, handler } = setup();
  const now = Date.now();
  const plan = { planType: "monthly", startedAt: now - 31 * 86400000, endsAt: now + 30 * 86400000, trialStartedAt: now - 31 * 86400000 };
  await store.savePlan("user-a", plan);
  const period = usagePeriod("monthly", plan);
  assert.equal((await store.consumeSimulation("user-a", period, 30, "monthly", "usage-display-simulation-0001")).ok, true);
  assert.equal((await store.consumeChat("user-a", period, 5, "usage-display-chat-0001")).ok, true);
  const response = await handler(req("GET", "/api/account/usage"));
  assert.equal(response.status, 200);
  assert.equal(response.data.usage.simulations, 1);
  assert.equal(response.data.usage.chats, 1);
  assert.equal(response.data.limit, 30);
  assert.equal(response.data.policy.simulationLimit, 30);
  assert.equal(response.data.policy.chatLimit, 5);
});
test("usage rejects exhausted free quota and migrates legacy bonus only once", async () => {
  const { store, handler } = setup();
  const op = (n) => `free-simulation-request-${String(n).padStart(4, "0")}`;
  const period = usagePeriod("free", null);
  for (let index = 0; index < 10; index++) assert.equal((await store.consumeSimulation("user-a", period, 10, "free", op(index), false)).ok, true);
  assert.equal((await store.consumeSimulation("user-a", period, 10, "free", op(11), false)).ok, false);
  const now = Date.now();
  await store.savePlan("user-a", { planType: "monthly", startedAt: now - 31 * 86400000, endsAt: now + 30 * 86400000, trialStartedAt: now - 31 * 86400000 });
  const migration = { action: "migrateLegacyTopup", count: 15 };
  assert.equal((await handler(req("POST", "/api/account/usage", migration))).data.migrated, true);
  assert.equal((await handler(req("POST", "/api/account/usage", migration))).data.migrated, false);
  assert.equal((await handler(req("GET", "/api/account/usage"))).data.usage.bonusSimulations, 15);
});
test("simulation quota is returned after a failed generation reservation", async () => {
  const { store } = setup();
  const period = usagePeriod("free", null);
  const reserved = await store.consumeSimulation("user-a", period, 1, "free", "simulation-failure-0001", false);
  assert.equal(reserved.ok, true);
  assert.equal(reserved.usage.simulations, 1);
  assert.equal(await store.refundSimulation("user-a", period, "simulation-failure-0001"), true);
  assert.equal((await store.usage("user-a", period)).simulations || 0, 0);
  assert.equal((await store.consumeSimulation("user-a", period, 1, "free", "simulation-retry-0001", false)).ok, true);
});
test("account usage API does not expose simulation consumption or refunds", async () => {
  const { handler } = setup();
  assert.equal((await handler(req("POST", "/api/account/usage", { action: "consumeSimulation", operationId: "simulation-request-0001" }))).status, 400);
  assert.equal((await handler(req("POST", "/api/account/usage", { action: "refundSimulation", operationId: "simulation-request-0001", period: "2026-01" }))).status, 400);
  assert.equal((await handler(req("POST", "/api/account/usage", { action: "consumeChat", operationId: "chat-request-0001" }))).status, 400);
  assert.equal((await handler(req("POST", "/api/account/usage", { action: "refundChat", operationId: "chat-request-0001", period: "2026-01" }))).status, 400);
});
test("chat usage is server-owned, idempotent and refunded when generation fails", async () => {
  const { store, handler } = setup();
  const period = usagePeriod("monthly", null);
  const operationId = "chat-request-0001";
  const first = await store.consumeChat("user-a", period, 5, operationId);
  assert.equal(first.ok, true);
  assert.equal(first.usage.chats, 1);
  assert.equal((await store.consumeChat("user-a", period, 5, operationId)).duplicate, true);
  assert.equal(await store.refundChat("user-a", period, operationId), true);
  assert.equal((await handler(req("GET", "/api/account/usage"))).data.usage.chats, 0);
  for (let index = 0; index < 5; index++) assert.equal((await store.consumeChat("user-a", period, 5, `chat-request-${String(index + 2).padStart(4, "0")}`)).ok, true);
  assert.equal((await store.consumeChat("user-a", period, 5, "chat-request-0007")).ok, false);
});
test("chat quota returns after a failed generation reservation and then reaches its limit", async () => {
  const { store } = setup();
  const period = usagePeriod("monthly", null);
  const failed = await store.consumeChat("user-a", period, 1, "chat-failure-0001");
  assert.equal(failed.ok, true);
  assert.equal(await store.refundChat("user-a", period, "chat-failure-0001"), true);
  assert.equal((await store.usage("user-a", period)).chats || 0, 0);
  assert.equal((await store.consumeChat("user-a", period, 1, "chat-success-0001")).ok, true);
  assert.equal((await store.consumeChat("user-a", period, 1, "chat-limit-0001")).ok, false);
});
test("test top-ups are clearly marked and available to every plan", async () => {
  const { store, handler } = setup();
  const free = await handler(req("POST", "/api/account/usage", { action: "addTestTopup" }));
  assert.equal(free.status, 200);
  assert.equal(free.data.testOnly, true);
  assert.equal(free.data.bonusSimulations, 15);
  assert.equal((await handler(req("GET", "/api/account/usage"))).data.usage.bonusSimulations, 15);
  await store.savePlan("user-a", { planType: "monthly", startedAt: Date.now(), endsAt: Date.now() + 30 * 86400000, trialStartedAt: Date.now() - 31 * 86400000 });
  const paid = await handler(req("POST", "/api/account/usage", { action: "addTestTopup" }));
  assert.equal(paid.status, 200);
  assert.equal(paid.data.testOnly, true);
  assert.equal(paid.data.bonusSimulations, 30);
  assert.equal(Object.hasOwn(paid.data, "purchase"), false);
});
test("history supports idempotent save, limit and deletion", async () => {
  const { handler } = setup();
  for (let index = 0; index < HISTORY_LIMIT + 2; index++) {
    const body = { id: `history-${String(index).padStart(16, "0")}`, requestText: String(index), category: "自然", profile: profile() };
    assert.equal((await handler(req("PUT", "/api/account/history", body))).status, 200);
    if (index === 0) await handler(req("PUT", "/api/account/history", body));
  }
  let result = await handler(req("GET", "/api/account/history"));
  assert.equal(result.data.entries.length, HISTORY_LIMIT);
  assert.equal(new Set(result.data.entries.map((item) => item.id)).size, HISTORY_LIMIT);
  const id = result.data.entries[0].id;
  result = await handler(req("DELETE", `/api/account/history/${id}`));
  assert.ok(!result.data.entries.some((item) => item.id === id));
  result = await handler(req("DELETE", "/api/account/history"));
  assert.deepEqual(result.data.entries, []);
});
test("authentication, routes, methods and media type fail closed", async () => {
  const denied = createAccountHandler({ authenticate: async () => { throw Object.assign(new Error("denied"), { status: 401 }); }, getStore: () => assert.fail() });
  assert.equal((await denied(req("GET", "/api/account/history"))).status, 401);
  const { handler } = setup();
  assert.equal((await handler(req("GET", "/api/account/unknown"))).status, 404);
  assert.equal((await handler(req("POST", "/api/account/history"))).status, 405);
  assert.equal((await handler(req("GET", "/api/account/history?uid=victim"))).status, 404);
  const noType = req("PUT", "/api/account/settings");
  noType.headers = { authorization: "Bearer ok" };
  assert.equal((await handler(noType)).status, 415);
});
test("database failures return a generic error", async () => {
  const handler = createAccountHandler({
    authenticate: async () => ({ uid: "a" }),
    getStore: () => ({ history: async () => { throw new Error("private details"); } })
  });
  const result = await handler(req("GET", "/api/account/history"));
  assert.equal(result.status, 503);
  assert.ok(!result.data.error.includes("private details"));
});

test("history ownership cannot be changed through payload or another user's deletion", async () => {
  const store = fakeStore();
  const a = createAccountHandler({ authenticate: async () => ({ uid: "a" }), getStore: () => store });
  const b = createAccountHandler({ authenticate: async () => ({ uid: "b" }), getStore: () => store });
  const id = "history-0000000000000001";
  const body = { id, requestText: "private-a", category: "自然", profile: profile(), uid: "b", ownerId: "b" };
  assert.equal((await a(req("PUT", "/api/account/history", body))).status, 200);
  assert.deepEqual((await b(req("GET", "/api/account/history"))).data.entries, []);
  for (const route of [`/api/account/history/${id}`, "/api/account/history"]) {
    assert.equal((await b(req("DELETE", route))).status, 200);
    const result = await a(req("GET", "/api/account/history"));
    assert.equal(result.data.entries.length, 1);
    assert.equal(result.data.entries[0].requestText, "private-a");
    assert.equal(result.data.entries[0].ownerId, undefined);
  }
});
