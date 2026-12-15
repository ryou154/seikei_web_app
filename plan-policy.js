const DIRECTION_NAMES = Object.freeze(["front", "left45", "right45", "left90", "right90", "up", "down"]);
const ALLOWED_DIRECTION_COUNTS = Object.freeze([0, 1, DIRECTION_NAMES.length]);
const TRIAL_PLAN_TYPES = Object.freeze(["trial-monthly", "trial-annual"]);
const PLAN_KEYS = Object.freeze(["free", "trial", "monthly", "annual", "topup"]);
const PLAN_LIMITS = Object.freeze({ monthlyPrice: 1000000, annualPrice: 1000000, simulations: 100000, historyLimit: 1000, chat: 100000 });
const DEFAULT_PLAN_CATALOG = Object.freeze({
  free: Object.freeze({ name: "無料プラン", monthlyPrice: 0, annualPrice: 0, simulations: 10, reset: "月次", directions: 1, historyLimit: 10, chat: 0, ads: true, trial: false }),
  trial: Object.freeze({ name: "無料トライアル", monthlyPrice: 0, annualPrice: 0, simulations: 10, reset: "1か月", directions: 7, historyLimit: 3, chat: 5, ads: false, trial: true }),
  monthly: Object.freeze({ name: "有料プラン（月額）", monthlyPrice: 1500, annualPrice: 0, simulations: 30, reset: "月次", directions: 7, historyLimit: 10, chat: 5, ads: false, trial: false }),
  annual: Object.freeze({ name: "有料プラン（年額）", monthlyPrice: 0, annualPrice: 15000, simulations: 365, reset: "年次", directions: 7, historyLimit: 50, chat: "無制限", ads: false, trial: false }),
  topup: Object.freeze({ name: "シミュレーション追加（15回）", monthlyPrice: 580, annualPrice: 0, simulations: 15, reset: "買い切り", directions: 0, historyLimit: 0, chat: 0, ads: false, trial: false })
});

function copyPlanCatalog(value = DEFAULT_PLAN_CATALOG) {
  return JSON.parse(JSON.stringify(value));
}
function invalidPlanSetting(message) {
  return Object.assign(new Error(message), { status: 400 });
}
function normalizePlanCatalog(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw invalidPlanSetting("プラン設定が不正です。");
  const catalog = {};
  for (const key of PLAN_KEYS) {
    const source = input[key];
    if (!source || typeof source !== "object" || Array.isArray(source)) throw invalidPlanSetting("すべてのプランを入力してください。");
    const name = typeof source.name === "string" ? source.name.trim().slice(0, 80) : "";
    const reset = typeof source.reset === "string" ? source.reset.trim().slice(0, 30) : "";
    const chat = source.chat === "無制限" ? "無制限" : source.chat;
    if (!name || !reset || !(chat === "無制限" || (typeof chat === "number" && Number.isInteger(chat) && chat >= 0 && chat <= PLAN_LIMITS.chat))) {
      throw invalidPlanSetting("プラン名・リセット周期・チャット回数を確認してください。");
    }
    const item = { ...DEFAULT_PLAN_CATALOG[key], name, reset, chat };
    for (const field of ["monthlyPrice", "annualPrice", "simulations", "historyLimit"]) {
      const value = source[field];
      if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > PLAN_LIMITS[field]) throw invalidPlanSetting(`${field} の値が不正です。`);
      item[field] = value;
    }
    const directions = source.directions;
    if (typeof directions !== "number" || !Number.isInteger(directions) || !ALLOWED_DIRECTION_COUNTS.includes(directions)) throw invalidPlanSetting("撮影方向数は0・1・7のいずれかで指定してください。");
    item.directions = directions;
    item.ads = source.ads === true;
    item.trial = source.trial === true;
    catalog[key] = item;
  }
  return catalog;
}
function policyFromCatalogEntry(entry) {
  const directions = Math.max(0, Math.min(DIRECTION_NAMES.length, entry.directions));
  return { simulationLimit: entry.simulations, chatLimit: entry.chat === "無制限" ? Infinity : entry.chat, historyLimit: entry.historyLimit, directions: DIRECTION_NAMES.slice(0, directions), ads: entry.ads };
}
let configuredCatalog = copyPlanCatalog();
const PLAN_POLICIES = Object.freeze(Object.fromEntries(Object.entries(DEFAULT_PLAN_CATALOG).filter(([key]) => key !== "topup").map(([key, entry]) => [key, policyFromCatalogEntry(entry)])));
function getPlanCatalog() { return copyPlanCatalog(configuredCatalog); }
function setPlanCatalog(input) { configuredCatalog = normalizePlanCatalog(input); return getPlanCatalog(); }
function getPlanPolicy(planType = "free", catalog = configuredCatalog) {
  const normalized = planType === "trial-monthly" ? "monthly" : planType === "trial-annual" ? "annual" : planType;
  const entry = catalog?.[normalized] || catalog?.free || DEFAULT_PLAN_CATALOG.free;
  return policyFromCatalogEntry(entry);
}
function resolvePlanContext(plan, { catalog = configuredCatalog, now = Date.now(), getPolicy = null } = {}) {
  const displayPlanType = effectivePlanType(plan, now);
  const entitlement = entitlementPlanType(plan, now);
  const policy = getPolicy ? getPolicy(entitlement) : getPlanPolicy(entitlement, catalog);
  return { displayPlanType, entitlementPlanType: entitlement, policy };
}
function isPaidPlan(planType = currentEntitlementPlanType()) { return getPlanPolicy(planType).directions.length > 1; }
function canUseChat(planType, used = 0) { const limit = getPlanPolicy(planType).chatLimit; return limit === Infinity || used < limit; }
function canGenerateDirection(planType, direction) { return getPlanPolicy(planType).directions.includes(direction); }
function trialDisplayType(plan) {
  const trialPlanType = ["monthly", "annual"].includes(plan?.trialPlanType)
    ? plan.trialPlanType
    : ["monthly", "annual"].includes(plan?.planType) ? plan.planType : "monthly";
  return `trial-${trialPlanType}`;
}
function effectivePlanType(plan, now = Date.now()) {
  if (!plan) return "free";
  if (Number(plan.endsAt) > 0 && now >= Number(plan.endsAt)) return "free";
  if (!plan.trialEndedAt && Number(plan.trialStartedAt) > 0 && now < Number(plan.trialStartedAt) + 30 * 24 * 60 * 60 * 1000) return trialDisplayType(plan);
  return ["monthly", "annual"].includes(plan.planType) ? plan.planType : "free";
}
function entitlementPlanType(plan, now = Date.now()) {
  if (!plan) return "free";
  if (Number(plan.endsAt) > 0 && now >= Number(plan.endsAt)) return "free";
  const base = ["monthly", "annual"].includes(plan.trialPlanType) ? plan.trialPlanType : plan.planType;
  return ["monthly", "annual"].includes(base) ? base : "free";
}
let subscription = null;
let initializedUid = null;
let serverPlanContext = null;
const labels = { free: "無料プラン", monthly: "月額プラン", annual: "年額プラン", "trial-monthly": "月額トライアル", "trial-annual": "年額トライアル" };
function legacyPlan() {
  const selected = localStorage.getItem("seikei-selected-plan");
  const planType = ["年額プラン", "プレミアム"].includes(selected) ? "annual" : ["月額プラン", "スタンダード", "無料トライアル"].includes(selected) ? "monthly" : "free";
  const trialPlanType = localStorage.getItem("meylon-trial-plan-type") || (planType === "annual" ? "annual" : planType === "monthly" ? "monthly" : null);
  return { planType, trialPlanType, startedAt: Number(localStorage.getItem("meylon-plan-started-at")) || null, endsAt: Number(localStorage.getItem("meylon-plan-ends-at")) || null, trialStartedAt: Number(localStorage.getItem("meylon-trial-started-at")) || null, trialEndedAt: Number(localStorage.getItem("meylon-trial-ended-at")) || null, cancelled: localStorage.getItem("meylon-plan-cancelled") === "true" };
}
function applySubscription(plan) {
  subscription = plan || { planType: "free", cancelled: false };
  if (subscription.planType === "free") localStorage.removeItem("seikei-selected-plan");
  else localStorage.setItem("seikei-selected-plan", labels[subscription.planType]);
  for (const [key, value] of [["meylon-plan-started-at", subscription.startedAt], ["meylon-plan-ends-at", subscription.endsAt], ["meylon-trial-started-at", subscription.trialStartedAt], ["meylon-trial-ended-at", subscription.trialEndedAt]]) {
    if (value) localStorage.setItem(key, String(value)); else localStorage.removeItem(key);
  }
  localStorage.setItem("meylon-plan-cancelled", String(Boolean(subscription.cancelled)));
  if (subscription.trialPlanType) localStorage.setItem("meylon-trial-plan-type", subscription.trialPlanType); else localStorage.removeItem("meylon-trial-plan-type");
}
function normalizeServerPolicy(value, fallback) {
  if (!value || typeof value !== "object") return fallback;
  const chatLimit = value.chatLimit === "unlimited" || value.chatLimit === "無制限"
    ? Infinity
    : Number.isInteger(value.chatLimit) && value.chatLimit >= 0 ? value.chatLimit : fallback.chatLimit;
  const directions = Array.isArray(value.directions) && value.directions.every((direction) => DIRECTION_NAMES.includes(direction))
    ? [...value.directions] : fallback.directions;
  return {
    simulationLimit: Number.isInteger(value.simulationLimit) && value.simulationLimit >= 0 ? value.simulationLimit : fallback.simulationLimit,
    chatLimit,
    historyLimit: Number.isInteger(value.historyLimit) && value.historyLimit >= 0 ? value.historyLimit : fallback.historyLimit,
    directions,
    ads: value.ads === true
  };
}
function setServerPlanContext(data) {
  const plan = data?.plan || subscription || legacyPlan();
  const displayPlanType = data?.displayPlanType || data?.effectivePlanType || effectivePlanType(plan);
  const entitlement = data?.entitlementPlanType || entitlementPlanType(plan);
  const fallback = getPlanPolicy(entitlement);
  serverPlanContext = {
    displayPlanType,
    entitlementPlanType: entitlement,
    policy: normalizeServerPolicy(data?.policy, fallback)
  };
  return serverPlanContext;
}
function getPlanContext() {
  const uid = typeof window !== "undefined" ? window.AppAuth?.uid : null;
  if (serverPlanContext && initializedUid === uid) {
    return { ...serverPlanContext, policy: { ...serverPlanContext.policy, directions: [...serverPlanContext.policy.directions] } };
  }
  const displayPlanType = currentPlanType();
  const entitlement = currentEntitlementPlanType();
  return { displayPlanType, entitlementPlanType: entitlement, policy: getPlanPolicy(entitlement) };
}
async function initialize() {
  const uid = window.AppAuth?.uid;
  if (!uid) { initializedUid = null; subscription = null; serverPlanContext = null; return currentPlanType(); }
  try {
    const catalogResponse = await window.AppAuth.fetch("/api/plan-catalog", { cache: "no-store" });
    const catalogData = await catalogResponse.json().catch(() => ({}));
    if (catalogResponse.ok && catalogData.plans) setPlanCatalog(catalogData.plans);
  } catch (error) {
    console.warn("プラン設定を読み込めなかったため、既定の設定を使用します。", error);
  }
  if (initializedUid === uid && subscription) return currentPlanType();
  let data;
  try {
    const response = await window.AppAuth.fetch("/api/account/plan", { cache: "no-store", preserveSessionOnForbidden: true });
    if (!response.ok) throw new Error("Plan request failed");
    data = await response.json();
    if (!data || typeof data !== "object" || !Object.hasOwn(data, "plan")) throw new Error("Invalid plan response");
  } catch {
    // Retry on the next initialization without saving a paid subscription.
    subscription = null;
    initializedUid = null;
    serverPlanContext = null;
    return currentPlanType();
  }
  if (window.AppAuth?.uid !== uid) return currentPlanType();
  if (data.plan) applySubscription(data.plan);
  else {
    const migrated = legacyPlan();
    const saved = migrated.planType === "free" ? { plan: { planType: "free" }, displayPlanType: "free", entitlementPlanType: "free" } : await savePlanRecord(migrated.planType);
    applySubscription(saved.plan || saved);
    setServerPlanContext(saved);
  }
  if (data.plan) setServerPlanContext(data);
  initializedUid = uid;
  return currentPlanType();
}
async function savePlanRecord(planType) {
  const response = await window.AppAuth.fetch("/api/account/plan", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ planType }) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "プランを保存できませんでした。");
  return data;
}
async function setPlan(selection) {
  const planType = selection === "無料プラン" ? "free" : ["年額プラン", "プレミアム"].includes(selection) ? "annual" : ["月額プラン", "スタンダード"].includes(selection) ? "monthly" : selection;
  if (!Object.hasOwn(labels, planType)) throw new Error("プランを選択してください。");
  const data = await savePlanRecord(planType);
  applySubscription(data.plan || data);
  initializedUid = window.AppAuth?.uid || null;
  setServerPlanContext(data);
  window.dispatchEvent(new Event("plan-state-changed"));
  return currentPlanType();
}
async function cancelPlan() {
  const response = await window.AppAuth.fetch("/api/account/plan", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cancel: true }) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "プランを解約できませんでした。");
  applySubscription(data.plan);
  setServerPlanContext(data);
  window.dispatchEvent(new Event("plan-state-changed"));
}
function currentPlanType() {
  const uid = typeof window !== "undefined" ? window.AppAuth?.uid : null;
  if (serverPlanContext && initializedUid && initializedUid === uid) return serverPlanContext.displayPlanType;
  if (initializedUid && initializedUid === uid) return effectivePlanType(subscription);
  if (typeof window !== "undefined" && window.AppAuth?.uid) return "monthly";
  return effectivePlanType(legacyPlan());
}
function currentEntitlementPlanType() {
  const uid = typeof window !== "undefined" ? window.AppAuth?.uid : null;
  if (serverPlanContext && initializedUid && initializedUid === uid) return serverPlanContext.entitlementPlanType;
  if (initializedUid && initializedUid === uid) return entitlementPlanType(subscription);
  if (typeof window !== "undefined" && window.AppAuth?.uid) return "monthly";
  return entitlementPlanType(legacyPlan());
}
function getSubscription() { return subscription || legacyPlan(); }
function reset() { subscription = null; initializedUid = null; serverPlanContext = null; }
async function usageRequest(action, payload = {}) { const response = await window.AppAuth.fetch("/api/account/usage", { preserveSessionOnForbidden: true, method: action ? "POST" : "GET", cache: "no-store", headers: action ? { "Content-Type": "application/json" } : {}, ...(action ? { body: JSON.stringify({ action, ...payload }) } : {}) }); const data = await response.json().catch(() => ({})); if (!response.ok) throw new Error(data.error || "利用回数を確認できませんでした。"); return data; }
function getServerUsage() { return usageRequest(); }
function addServerBonusSimulations() { return usageRequest("addTestTopup"); }

const PlanPolicy = { PLAN_POLICIES, DEFAULT_PLAN_CATALOG, DIRECTION_NAMES, ALLOWED_DIRECTION_COUNTS, TRIAL_PLAN_TYPES, normalizePlanCatalog, copyPlanCatalog, getPlanCatalog, setPlanCatalog, getPlanPolicy, resolvePlanContext, isPaidPlan, canUseChat, canGenerateDirection, trialDisplayType, effectivePlanType, entitlementPlanType, currentPlanType, currentEntitlementPlanType, getPlanContext, initialize, setPlan, cancelPlan, getSubscription, reset, getServerUsage, addServerBonusSimulations };
if (typeof window !== "undefined") window.PlanPolicy = PlanPolicy;
if (typeof module !== "undefined") module.exports = PlanPolicy;
