const { DEFAULT_PLAN_CATALOG, copyPlanCatalog, normalizePlanCatalog, effectivePlanType } = require("./plan-policy");

function validAmount(value) { return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0; }

function planKind(plan, now = Date.now()) {
  if (!plan || typeof plan !== "object") return "free";
  return effectivePlanType(plan, now);
}

async function getActivePlanCounts(firestore, listUsers) {
  const counts = { free: 0, "trial-monthly": 0, "trial-annual": 0, trial: 0, monthly: 0, annual: 0, topup: 0 };
  if (listUsers) {
    const snapshot = await firestore.collectionGroup("private").get();
    const plans = new Map();
    for (const doc of snapshot.docs) {
      const match = /^users\/([^/]+)\/private\/subscription$/.exec(doc.ref?.path || "");
      if (match) plans.set(match[1], doc.data()?.plan);
    }
    const seen = new Set();
    let pageToken;
    do {
      const page = await listUsers(1000, pageToken);
      for (const user of page.users) {
        if (seen.has(user.uid)) continue;
        seen.add(user.uid);
        const key = planKind(plans.get(user.uid));
        counts[Object.hasOwn(counts, key) ? key : "free"] += 1;
      }
      pageToken = page.pageToken;
    } while (pageToken);
    return counts;
  }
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

function createPlanAdminHandler({ firestore, authenticate, listUsers }) {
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
          activeCounts: await getActivePlanCounts(firestore, listUsers),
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
      return { status: 200, data: { plans, activeCounts: await getActivePlanCounts(firestore, listUsers), updatedAt, updatedBy: identity.email || identity.uid } };
    }
    if (url.pathname === "/api/admin/sales" && request.method === "GET") {
      const yearText = url.searchParams.get("year") || String(new Date().getFullYear());
      if (!/^\d{4}$/.test(yearText)) return { status: 400, data: { error: "年度を確認してください。" } };
      const year = Number(yearText);
      if (year < 2000 || year > 9999) return { status: 400, data: { error: "年度を確認してください。" } };

      const counts = await getActivePlanCounts(firestore, listUsers);
      const snapshot = await firestore.collection("subscriptions").get();
      let currentPlans = [];
      if (typeof firestore.collectionGroup === "function") {
        const current = await firestore.collectionGroup("private").get();
        currentPlans = current.docs.filter(doc => /^users\/[^/]+\/private\/subscription$/.test(doc.ref?.path || "") && doc.data()?.plan);
      }
      const yearCounts = { free: 0, trial: 0, monthly: 0, annual: 0 };
      const monthlyData = new Map();
      let hasUndatedContracts = false;

      function monthFrom(item) {
        const value = item.paidAt || item.periodStart || item.startedAt || item.createdAt;
        if (value === undefined || value === null || value === "") return null;
        let date;
        if (typeof value.toDate === "function") date = value.toDate();
        else if (value && typeof value === "object" && Number.isFinite(value.seconds)) date = new Date(value.seconds * 1000);
        else if (typeof value === "number") date = new Date(value < 1000000000000 ? value * 1000 : value);
        else date = new Date(value);
        if (!Number.isFinite(date.getTime())) return null;
        const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit" }).formatToParts(date);
        const yearPart = parts.find((part) => part.type === "year")?.value;
        const monthPart = parts.find((part) => part.type === "month")?.value;
        return yearPart && monthPart ? yearPart + "-" + monthPart : null;
      }

      function emptyMonth(month) {
        return { month, contracts: 0, revenue: 0, monthlyRevenue: 0, annualRevenue: 0, topups: 0, topupRevenue: 0 };
      }

      for (const doc of snapshot.docs) {
        const item = doc.data() || {};
        const month = monthFrom(item);
        if (!month) {
          if (Object.hasOwn(yearCounts, item.planType) || item.planType === "topup") hasUndatedContracts = true;
          continue;
        }
        const row = monthlyData.get(month) || emptyMonth(month);
        if (!currentPlans.length && Object.hasOwn(yearCounts, item.planType)) {
          row.contracts += 1;
          if (month.startsWith(String(year))) yearCounts[item.planType] += 1;
        } else if (item.planType === "topup") {
          row.topups += 1;
        }
        if (item.status === "active") {
          const amount = validAmount(item.amount);
          if (item.planType === "monthly") row.monthlyRevenue += amount;
          if (item.planType === "annual") row.annualRevenue += amount;
          if (item.planType === "topup") row.topupRevenue += amount;
        }
        row.revenue = row.monthlyRevenue + row.annualRevenue + row.topupRevenue;
        monthlyData.set(month, row);
      }

      // Current subscriptions record selections, not payments. Count their starts
      // separately; only payment records above may contribute revenue.
      for (const doc of currentPlans) {
        const plan = doc.data().plan;
        const month = monthFrom(plan);
        if (!month) { hasUndatedContracts = true; continue; }
        if (!Object.hasOwn(yearCounts, plan.planType)) continue;
        const row = monthlyData.get(month) || emptyMonth(month);
        row.contracts += 1;
        if (month.startsWith(String(year))) yearCounts[plan.planType] += 1;
        monthlyData.set(month, row);
      }

      const monthly = Array.from({ length: 12 }, (_, index) => {
        const month = String(index + 1).padStart(2, "0");
        return monthlyData.get(String(year) + "-" + month) || emptyMonth(String(year) + "-" + month);
      });
      const monthlyRevenue = monthly.reduce((sum, row) => sum + row.monthlyRevenue, 0);
      const annualRevenue = monthly.reduce((sum, row) => sum + row.annualRevenue, 0);
      const topupRevenue = monthly.reduce((sum, row) => sum + row.topupRevenue, 0);
      const topups = monthly.reduce((sum, row) => sum + row.topups, 0);
      const yearTotals = {
        counts: yearCounts,
        contractCount: monthly.reduce((sum, row) => sum + row.contracts, 0),
        monthlyRevenue,
        annualRevenue,
        topups,
        topupRevenue,
        totalRevenue: monthlyRevenue + annualRevenue + topupRevenue
      };
      return {
        status: 200,
        data: {
          year,
          counts,
          monthlyRevenue,
          annualRevenue,
          topups,
          topupRevenue,
          totalRevenue: yearTotals.totalRevenue,
          yearTotals,
          monthly,
          note: hasUndatedContracts ? "日付が登録されていない契約は年度別の月次集計から除外しています。" : ""
        }
      };
    }
    return { status: 404, data: { error: "Not found" } };
  };
}


module.exports = { DEFAULT_PLAN_CATALOG, normalizePlanCatalog, getConfiguredPlanCatalog, getActivePlanCounts, createPlanAdminHandler };
