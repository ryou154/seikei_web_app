const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { createAccountHandler, normalizeSettings, normalizeProfile, normalizePlan, effectivePlanType, HISTORY_LIMIT } = require("../account-store");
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
  assert.equal(selected.data.effectivePlanType, "trial");
  assert.equal((await handlerB(req("GET", "/api/account/plan"))).data.plan, null);
  const read = await handlerA(req("GET", "/api/account/plan"));
  assert.equal(read.data.plan.planType, "annual");
  assert.equal(read.data.effectivePlanType, "trial");
  const cancelled = await handlerA(req("PUT", "/api/account/plan", { cancel: true }));
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.data.plan.cancelled, true);
  assert.equal(cancelled.data.plan.endsAt, selected.data.plan.endsAt);
  assert.equal((await handlerA(req("PUT", "/api/account/plan", { planType: "forged" }))).status, 400);
});
test("an active trial grants paid entitlements even when legacy data says free", () => {
  const now = Date.now();
  const activeTrial = { planType: "free", trialStartedAt: now - 1000 };
  assert.equal(effectivePlanType(activeTrial, now), "trial");
  assert.equal(effectivePlanType({ ...activeTrial, trialStartedAt: now - 31 * 24 * 60 * 60 * 1000 }, now), "free");
  assert.equal(normalizePlan({ planType: "free" }, activeTrial, now).trialStartedAt, null);
});
test("usage is server-owned, idempotent and refunded when generation fails", async () => {
  const { store, handler } = setup();
  const now = Date.now();
  await store.savePlan("user-a", { planType: "monthly", startedAt: now - 31 * 86400000, endsAt: now + 30 * 86400000, trialStartedAt: now - 31 * 86400000 });
  const operationId = "simulation-request-0001";
  const consume = () => handler(req("POST", "/api/account/usage", { action: "consumeSimulation", operationId }));
  const first = await consume();
  assert.equal(first.status, 200);
  assert.equal(first.data.usage.simulations, 1);
  assert.equal((await consume()).data.duplicate, true);
  assert.equal((await handler(req("POST", "/api/account/usage", { action: "refundSimulation", operationId, period: first.data.period }))).data.refunded, true);
  assert.equal((await handler(req("GET", "/api/account/usage"))).data.usage.simulations, 0);
});
test("usage rejects exhausted free quota and migrates legacy bonus only once", async () => {
  const { store, handler } = setup();
  const op = (n) => `free-simulation-request-${String(n).padStart(4, "0")}`;
  for (let index = 0; index < 10; index++) assert.equal((await handler(req("POST", "/api/account/usage", { action: "consumeSimulation", operationId: op(index) }))).status, 200);
  assert.equal((await handler(req("POST", "/api/account/usage", { action: "consumeSimulation", operationId: op(11) }))).status, 429);
  const now = Date.now();
  await store.savePlan("user-a", { planType: "monthly", startedAt: now - 31 * 86400000, endsAt: now + 30 * 86400000, trialStartedAt: now - 31 * 86400000 });
  const migration = { action: "migrateLegacyTopup", count: 15 };
  assert.equal((await handler(req("POST", "/api/account/usage", migration))).data.migrated, true);
  assert.equal((await handler(req("POST", "/api/account/usage", migration))).data.migrated, false);
  assert.equal((await handler(req("GET", "/api/account/usage"))).data.usage.bonusSimulations, 15);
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
