const { DEFAULT_PLAN_CATALOG, copyPlanCatalog, normalizePlanCatalog, entitlementPlanType } = require("./plan-policy");

function validAmount(value) { return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0; }

function planKind(plan, now = Date.now()) {
  if (!plan || typeof plan !== "object") return "free";
  const trialStartedAt = Number(plan.trialStartedAt) || 0;
  const trialEndedAt = Number(plan.trialEndedAt) || 0;
  if (trialStartedAt > 0 && !trialEndedAt && now < trialStartedAt + 30 * 24 * 60 * 60 * 1000 && Number(plan.endsAt || 0) > now) return "trial";
  return entitlementPlanType(plan, now);
}

async function getActivePlanCounts(firestore) {
  const counts = { free: 0, trial: 0, monthly: 0, annual: 0, topup: 0 };
  let subscriptionDocs = [];
  let readUserPlans = false;
  try {
    if (typeof firestore.collectionGroup === "function") {
      const snapshot = await firestore.collectionGroup("private").get();
      subscriptionDocs = snapshot.docs.filter((doc) => doc.data()?.plan && typeof doc.data().plan === "object");
      readUserPlans = true;
    }
  } catch (error) {
    console.warn("ユーザーのプラン集計を読み込めなかったため、subscriptionsを使用します。", error.message);
  }
  if (!readUserPlans || subscriptionDocs.length === 0) {
    try {
      const snapshot = await firestore.collection("subscriptions").get();
      subscriptionDocs = snapshot.docs;
    } catch (error) {
      if (!readUserPlans) throw error;
    }
  }
  const seen = new Set();
  for (const doc of subscriptionDocs) {
    const data = doc.data() || {};
    const plan = data.plan && typeof data.plan === "object" ? data.plan : data;
    const key = planKind(plan);
    if (!Object.hasOwn(counts, key)) continue;
    const identity = doc.ref?.path || doc.id || `${key}:${seen.size}`;
    if (seen.has(identity)) continue;
    seen.add(identity);
    counts[key] += 1;
  }
  if (readUserPlans) {
    try {
      const users = await firestore.collection("users").get();
      counts.free += Math.max(0, users.docs.length - seen.size);
    } catch (error) {
      console.warn("ユーザー総数を読み込めなかったため、登録済みプランだけ集計します。", error.message);
    }
  }
  return counts;
}

async function getConfiguredPlanCatalog(firestore) {
  const snapshot = await firestore.collection("adminSettings").doc("plans").get();
  const data = snapshot.data() || {};
  try {
    return normalizePlanCatalog(data.plans || copyPlanCatalog(DEFAULT_PLAN_CATALOG));
  } catch (error) {
    console.error("保存済みプラン設定が不正なため、既定値を使用します。", error);
    return copyPlanCatalog(DEFAULT_PLAN_CATALOG);
  }
}

function createPlanAdminHandler({ firestore, authenticate }) {
  const settingsRef = () => firestore.collection("adminSettings").doc("plans");
  return async (request) => {
    const identity = await authenticate(request);
    const url = new URL(request.url, "http://localhost");
    if (url.pathname === "/api/admin/plans" && request.method === "GET") {
      const snapshot = await settingsRef().get();
      const data = snapshot.data() || {};
      return {
        status: 200,
        data: {
          plans: await getConfiguredPlanCatalog(firestore),
          activeCounts: await getActivePlanCounts(firestore),
          updatedAt: data.updatedAt || null,
          updatedBy: data.updatedBy || null
        }
      };
    }
    if (url.pathname === "/api/admin/plans" && request.method === "PUT") {
      const input = await require("./json-body").readJson(request);
      const plans = normalizePlanCatalog(input.plans);
      const updatedAt = new Date().toISOString();
      await settingsRef().set({ plans, updatedAt, updatedBy: identity.email || identity.uid });
      return { status: 200, data: { plans, activeCounts: await getActivePlanCounts(firestore), updatedAt, updatedBy: identity.email || identity.uid } };
    }
    if (url.pathname === "/api/admin/sales" && request.method === "GET") {
      const counts = await getActivePlanCounts(firestore);
      const snapshot = await firestore.collection("subscriptions").get();
      let monthlyRevenue = 0;
      let annualRevenue = 0;
      for (const doc of snapshot.docs) {
        const item = doc.data() || {};
        if (!Object.hasOwn(counts, item.planType)) continue;
        if (item.status === "active") {
          monthlyRevenue += Number(item.planType === "monthly" ? validAmount(item.amount) : 0);
          annualRevenue += Number(item.planType === "annual" ? validAmount(item.amount) : 0);
        }
      }
      return { status: 200, data: { counts, monthlyRevenue, annualRevenue, topups: 0, note: "決済連携後はsubscriptionsコレクションの実績が表示されます。" } };
    }
    return { status: 404, data: { error: "Not found" } };
  };
}

module.exports = { DEFAULT_PLAN_CATALOG, normalizePlanCatalog, getConfiguredPlanCatalog, getActivePlanCounts, createPlanAdminHandler };
