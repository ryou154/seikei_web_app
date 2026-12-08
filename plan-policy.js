const PLAN_POLICIES = Object.freeze({
  free: { simulationLimit: 10, chatLimit: 0, historyLimit: 10, directions: ["front"], ads: true },
  trial: { simulationLimit: 10, chatLimit: 5, historyLimit: 3, directions: ["front", "left45", "right45", "left90", "right90", "up", "down"], ads: false },
  monthly: { simulationLimit: 30, chatLimit: 5, historyLimit: 10, directions: ["front", "left45", "right45", "left90", "right90", "up", "down"], ads: false },
  annual: { simulationLimit: 365, chatLimit: Infinity, historyLimit: 50, directions: ["front", "left45", "right45", "left90", "right90", "up", "down"], ads: false }
});

function getPlanPolicy(planType = "free") {
  const normalized = planType === "trial-monthly" ? "monthly" : planType === "trial-annual" ? "annual" : planType;
  return PLAN_POLICIES[normalized] || PLAN_POLICIES.free;
}
function isPaidPlan(planType = currentEntitlementPlanType()) { return getPlanPolicy(planType).directions.length > 1; }
function canUseChat(planType, used = 0) { const limit = getPlanPolicy(planType).chatLimit; return limit === Infinity || used < limit; }
function canGenerateDirection(planType, direction) { return getPlanPolicy(planType).directions.includes(direction); }
function effectivePlanType(plan, now = Date.now()) {
  if (!plan) return "free";
  if (Number(plan.endsAt) > 0 && now >= Number(plan.endsAt)) return "free";
  if (!plan.trialEndedAt && Number(plan.trialStartedAt) > 0 && now < Number(plan.trialStartedAt) + 30 * 24 * 60 * 60 * 1000) return "trial";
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
const labels = { free: "無料プラン", monthly: "月額プラン", annual: "年額プラン" };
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
async function initialize() {
  const uid = window.AppAuth?.uid;
  if (!uid) { initializedUid = null; subscription = null; return currentPlanType(); }
  if (initializedUid === uid && subscription) return currentPlanType();
  const response = await window.AppAuth.fetch("/api/account/plan", { cache: "no-store" });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "アカウントのプランを読み込めませんでした。");
  if (data.plan) applySubscription(data.plan);
  else {
    const migrated = legacyPlan();
    const saved = migrated.planType === "free" ? { planType: "free" } : await savePlanRecord(migrated.planType);
    applySubscription(saved);
  }
  initializedUid = uid;
  return currentPlanType();
}
async function savePlanRecord(planType) {
  const response = await window.AppAuth.fetch("/api/account/plan", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ planType }) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "プランを保存できませんでした。");
  return data.plan;
}
async function setPlan(selection) {
  const planType = selection === "無料プラン" ? "free" : ["年額プラン", "プレミアム"].includes(selection) ? "annual" : ["月額プラン", "スタンダード"].includes(selection) ? "monthly" : selection;
  if (!Object.hasOwn(labels, planType)) throw new Error("プランを選択してください。");
  const plan = await savePlanRecord(planType);
  applySubscription(plan);
  initializedUid = window.AppAuth?.uid || null;
  window.dispatchEvent(new Event("plan-state-changed"));
  return currentPlanType();
}
async function cancelPlan() {
  const response = await window.AppAuth.fetch("/api/account/plan", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cancel: true }) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "プランを解約できませんでした。");
  applySubscription(data.plan);
  window.dispatchEvent(new Event("plan-state-changed"));
}
function currentPlanType() {
  if (initializedUid && initializedUid === window.AppAuth?.uid) return effectivePlanType(subscription);
  if (typeof window !== "undefined" && window.AppAuth?.uid) return "free";
  return effectivePlanType(legacyPlan());
}
function currentEntitlementPlanType() {
  if (initializedUid && initializedUid === window.AppAuth?.uid) return entitlementPlanType(subscription);
  return entitlementPlanType(legacyPlan());
}
function getSubscription() { return subscription || legacyPlan(); }
function reset() { subscription = null; initializedUid = null; }
function usageKey(planType = currentEntitlementPlanType()) { const now = new Date(); let period; if (planType === "annual") { const startedAt = Number(localStorage.getItem("meylon-plan-started-at")) || Number(localStorage.getItem("meylon-trial-started-at")) || now.getTime(); const start = new Date(startedAt); let cycleYear = now.getFullYear() - start.getFullYear(); const anniversary = new Date(start); anniversary.setFullYear(now.getFullYear()); if (now < anniversary) cycleYear -= 1; period = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}:${cycleYear}`; } else period = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`; return `meylon-plan-usage:${planType}:${period}`; }
function bonusUsageKey() { const uid = globalThis.window?.AppAuth?.uid || "anonymous"; return `meylon-plan-bonus:${uid}`; }
function migrateLegacyBonusSimulations() {
  const key = bonusUsageKey();
  let balance = Number(localStorage.getItem(key)) || 0;
  for (const type of ["free", "trial", "monthly", "annual"]) {
    const legacyKey = usageKey(type);
    const raw = JSON.parse(localStorage.getItem(legacyKey) || "{}");
    const legacyBonus = Math.max(0, Number(raw.bonusSimulations) || 0);
    if (!legacyBonus) continue;
    balance += legacyBonus;
    raw.bonusSimulations = 0;
    localStorage.setItem(legacyKey, JSON.stringify(raw));
  }
  localStorage.setItem(key, String(balance));
  return balance;
}
function getUsage(planType = currentEntitlementPlanType()) { const raw = JSON.parse(localStorage.getItem(usageKey(planType)) || "{}"); return { simulations: Number(raw.simulations) || 0, chats: Number(raw.chats) || 0, bonusSimulations: migrateLegacyBonusSimulations() }; }
function canConsumeSimulation(planType = currentEntitlementPlanType()) { const usage = getUsage(planType); return usage.simulations < getPlanPolicy(planType).simulationLimit || (isPaidPlan(planType) && usage.bonusSimulations > 0); }
function consumeSimulation(planType = currentEntitlementPlanType()) { const usage = getUsage(planType); const policy = getPlanPolicy(planType); if (usage.simulations < policy.simulationLimit) usage.simulations += 1; else if (isPaidPlan(planType) && usage.bonusSimulations > 0) { usage.bonusSimulations -= 1; localStorage.setItem(bonusUsageKey(), String(usage.bonusSimulations)); } else return false; localStorage.setItem(usageKey(planType), JSON.stringify({ simulations: usage.simulations, chats: usage.chats, bonusSimulations: 0 })); return true; }
function addBonusSimulations(count = 15, planType = currentEntitlementPlanType()) { if (!isPaidPlan(planType)) throw new Error("追加シミュレーションは有料プランで利用できます。"); const balance = migrateLegacyBonusSimulations() + Math.max(0, Math.floor(count)); localStorage.setItem(bonusUsageKey(), String(balance)); return balance; }
function consumeChat(planType = currentEntitlementPlanType()) { const usage = getUsage(planType); if (!canUseChat(planType, usage.chats)) return false; usage.chats += 1; localStorage.setItem(usageKey(planType), JSON.stringify(usage)); return true; }
async function usageRequest(action, payload = {}) { const response = await window.AppAuth.fetch("/api/account/usage", { method: action ? "POST" : "GET", cache: "no-store", headers: action ? { "Content-Type": "application/json" } : {}, ...(action ? { body: JSON.stringify({ action, ...payload }) } : {}) }); const data = await response.json().catch(() => ({})); if (!response.ok) throw new Error(data.error || "利用回数を確認できませんでした。"); return data; }
function getServerUsage() { return usageRequest(); }
function consumeServerSimulation(operationId) { return usageRequest("consumeSimulation", { operationId }); }
function refundServerSimulation(operationId, period) { return usageRequest("refundSimulation", { operationId, period }); }
function addServerBonusSimulations() { return usageRequest("addTestTopup"); }
async function migrateServerTopups() { const count = migrateLegacyBonusSimulations(); const data = await usageRequest("migrateLegacyTopup", { count }); localStorage.setItem(bonusUsageKey(), "0"); return data; }

const PlanPolicy = { PLAN_POLICIES, getPlanPolicy, isPaidPlan, canUseChat, canGenerateDirection, effectivePlanType, entitlementPlanType, currentPlanType, currentEntitlementPlanType, initialize, setPlan, cancelPlan, getSubscription, reset, usageKey, getUsage, canConsumeSimulation, consumeSimulation, consumeChat, addBonusSimulations, getServerUsage, consumeServerSimulation, refundServerSimulation, addServerBonusSimulations, migrateServerTopups };
if (typeof window !== "undefined") window.PlanPolicy = PlanPolicy;
if (typeof module !== "undefined") module.exports = PlanPolicy;
