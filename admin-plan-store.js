function validAmount(value) { return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0; }
const DEFAULT_PLAN_CATALOG = Object.freeze({
  free: { name: "無料プラン", monthlyPrice: 0, annualPrice: 0, simulations: 10, reset: "月次", directions: 1, historyLimit: 10, chat: 0, ads: true, trial: false },
  trial: { name: "無料トライアル", monthlyPrice: 0, annualPrice: 0, simulations: 10, reset: "1か月", directions: 7, historyLimit: 3, chat: 5, ads: false, trial: true },
  monthly: { name: "有料プラン（月額）", monthlyPrice: 1500, annualPrice: 0, simulations: 30, reset: "月次", directions: 7, historyLimit: 10, chat: 5, ads: false, trial: false },
  annual: { name: "有料プラン（年額）", monthlyPrice: 0, annualPrice: 15000, simulations: 365, reset: "年次", directions: 7, historyLimit: 50, chat: "無制限", ads: false, trial: false },
  topup: { name: "シミュレーション追加（15回）", monthlyPrice: 580, annualPrice: 0, simulations: 15, reset: "買い切り", directions: 0, historyLimit: 0, chat: 0, ads: false, trial: false }
});
const LIMITS = { monthlyPrice: 1000000, annualPrice: 1000000, simulations: 100000, historyLimit: 1000, chat: 100000 };
function copyCatalog(value = DEFAULT_PLAN_CATALOG) { return JSON.parse(JSON.stringify(value)); }
function normalizePlanCatalog(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw Object.assign(new Error("プラン設定が不正です。"), { status: 400 });
  const catalog = {};
  for (const key of Object.keys(DEFAULT_PLAN_CATALOG)) {
    const source = input[key]; if (!source || typeof source !== "object") throw Object.assign(new Error("すべてのプランを入力してください。"), { status: 400 });
    const item = { ...DEFAULT_PLAN_CATALOG[key], name: String(source.name || "").trim().slice(0, 80), reset: String(source.reset || "").trim().slice(0, 30), chat: source.chat === "無制限" ? "無制限" : Number(source.chat) };
    if (!item.name || !item.reset || (typeof item.chat !== "number" && item.chat !== "無制限")) throw Object.assign(new Error("プラン名・リセット周期・チャット回数を確認してください。"), { status: 400 });
    for (const field of ["monthlyPrice", "annualPrice", "simulations", "directions", "historyLimit"]) { const value = Number(source[field]); if (!Number.isInteger(value) || value < 0 || value > LIMITS[field]) throw Object.assign(new Error(`${field} の値が不正です。`), { status: 400 }); item[field] = value; }
    item.ads = source.ads === true; item.trial = source.trial === true; catalog[key] = item;
  }
  return catalog;
}
function createPlanAdminHandler({ firestore, authenticate }) {
  const settingsRef = () => firestore.collection("adminSettings").doc("plans");
  return async (request) => {
    const identity = await authenticate(request); const url = new URL(request.url, "http://localhost");
    if (url.pathname === "/api/admin/plans" && request.method === "GET") { const snapshot = await settingsRef().get(); const data = snapshot.data() || {}; return { status: 200, data: { plans: data.plans || copyCatalog(), updatedAt: data.updatedAt || null, updatedBy: data.updatedBy || null } }; }
    if (url.pathname === "/api/admin/plans" && request.method === "PUT") { const input = await require("./json-body").readJson(request); const plans = normalizePlanCatalog(input.plans); const updatedAt = new Date().toISOString(); await settingsRef().set({ plans, updatedAt, updatedBy: identity.email || identity.uid }); return { status: 200, data: { plans, updatedAt, updatedBy: identity.email || identity.uid } }; }
    if (url.pathname === "/api/admin/sales" && request.method === "GET") {
      const yearText = url.searchParams.get("year") || String(new Date().getFullYear());
      if (!/^\d{4}$/.test(yearText)) return { status: 400, data: { error: "年度を確認してください。" } };
      const year = Number(yearText);
      if (year < 2000 || year > 9999) return { status: 400, data: { error: "年度を確認してください。" } };

      const snapshot = await firestore.collection("subscriptions").get();
      const counts = { free: 0, trial: 0, monthly: 0, annual: 0 };
      const yearCounts = { free: 0, trial: 0, monthly: 0, annual: 0 };
      const allTime = { monthlyRevenue: 0, annualRevenue: 0, topupRevenue: 0, topups: 0 };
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
        if (Object.hasOwn(counts, item.planType)) counts[item.planType] += 1;
        const amount = validAmount(item.amount);
        const isPaid = item.status === "active";
        if (isPaid && item.planType === "monthly") allTime.monthlyRevenue += amount;
        if (isPaid && item.planType === "annual") allTime.annualRevenue += amount;
        if (isPaid && item.planType === "topup") {
          allTime.topups += 1;
          allTime.topupRevenue += amount;
        }

        const month = monthFrom(item);
        if (!month) {
          if (Object.hasOwn(counts, item.planType) || item.planType === "topup") hasUndatedContracts = true;
          continue;
        }
        const row = monthlyData.get(month) || emptyMonth(month);
        if (Object.hasOwn(yearCounts, item.planType)) {
          row.contracts += 1;
          if (month.startsWith(String(year))) yearCounts[item.planType] += 1;
        } else if (item.planType === "topup") {
          row.topups += 1;
        }
        if (isPaid) {
          if (item.planType === "monthly") row.monthlyRevenue += amount;
          if (item.planType === "annual") row.annualRevenue += amount;
          if (item.planType === "topup") row.topupRevenue += amount;
        }
        row.revenue = row.monthlyRevenue + row.annualRevenue + row.topupRevenue;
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
      const contractCount = monthly.reduce((sum, row) => sum + row.contracts, 0);
      const yearTotals = {
        counts: yearCounts,
        contractCount,
        monthlyRevenue,
        annualRevenue,
        topups,
        topupRevenue,
        totalRevenue: monthlyRevenue + annualRevenue + topupRevenue
      };
      const data = {
        year,
        counts,
        monthlyRevenue: allTime.monthlyRevenue,
        annualRevenue: allTime.annualRevenue,
        topups: allTime.topups,
        topupRevenue: allTime.topupRevenue,
        totalRevenue: allTime.monthlyRevenue + allTime.annualRevenue + allTime.topupRevenue,
        yearTotals,
        monthly,
        note: hasUndatedContracts ? "日付が登録されていない契約は年度別の月次集計から除外しています。" : ""
      };
      return { status: 200, data };
    }
    return { status: 404, data: { error: "Not found" } };
  };
}
module.exports = { DEFAULT_PLAN_CATALOG, normalizePlanCatalog, createPlanAdminHandler };

