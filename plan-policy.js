const PLAN_POLICIES = Object.freeze({
  free: { simulationLimit: 10, chatLimit: 0, historyLimit: 10, directions: ["front"], ads: true },
  trial: { simulationLimit: 10, chatLimit: 5, historyLimit: 3, directions: ["front", "left45", "right45", "left90", "right90", "up", "down"], ads: false },
  monthly: { simulationLimit: 30, chatLimit: 5, historyLimit: 10, directions: ["front", "left45", "right45", "left90", "right90", "up", "down"], ads: false },
  annual: { simulationLimit: 365, chatLimit: Infinity, historyLimit: 50, directions: ["front", "left45", "right45", "left90", "right90", "up", "down"], ads: false }
});

function getPlanPolicy(planType = "free") { return PLAN_POLICIES[planType] || PLAN_POLICIES.free; }
function isPaidPlan(planType = currentPlanType()) { return getPlanPolicy(planType).directions.length > 1; }
function canUseChat(planType, used = 0) { const limit = getPlanPolicy(planType).chatLimit; return limit === Infinity || used < limit; }
function canGenerateDirection(planType, direction) { return getPlanPolicy(planType).directions.includes(direction); }
function currentPlanType() { const selected = localStorage.getItem("seikei-selected-plan"); const monthly = selected === "月額プラン" || selected === "スタンダード"; const annual = selected === "年額プラン" || selected === "プレミアム"; const trialStarted = Number(localStorage.getItem("meylon-trial-started-at")); const endsAt = Number(localStorage.getItem("meylon-plan-ends-at")); if (localStorage.getItem("meylon-plan-cancelled") === "true" && endsAt > 0 && Date.now() >= endsAt) { localStorage.removeItem("seikei-selected-plan"); localStorage.removeItem("meylon-plan-cancelled"); return "free"; } if ((monthly || annual) && Number.isFinite(trialStarted) && trialStarted > 0 && Date.now() < trialStarted + 30 * 24 * 60 * 60 * 1000) return "trial"; return monthly ? "monthly" : annual ? "annual" : "free"; }
function usageKey(planType = currentPlanType()) { const now = new Date(); let period; if (planType === "annual") { const startedAt = Number(localStorage.getItem("meylon-plan-started-at")) || Number(localStorage.getItem("meylon-trial-started-at")) || now.getTime(); const start = new Date(startedAt); let cycleYear = now.getFullYear() - start.getFullYear(); const anniversary = new Date(start); anniversary.setFullYear(now.getFullYear()); if (now < anniversary) cycleYear -= 1; period = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}:${cycleYear}`; } else period = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`; return `meylon-plan-usage:${planType}:${period}`; }
function getUsage(planType = currentPlanType()) { const raw = JSON.parse(localStorage.getItem(usageKey(planType)) || "{}"); return { simulations: Number(raw.simulations) || 0, chats: Number(raw.chats) || 0, bonusSimulations: Number(raw.bonusSimulations) || 0 }; }
function canConsumeSimulation(planType = currentPlanType()) { const usage = getUsage(planType); return usage.simulations < getPlanPolicy(planType).simulationLimit || usage.bonusSimulations > 0; }
function consumeSimulation(planType = currentPlanType()) { const usage = getUsage(planType); const policy = getPlanPolicy(planType); if (usage.simulations < policy.simulationLimit) usage.simulations += 1; else if (usage.bonusSimulations > 0) usage.bonusSimulations -= 1; else return false; localStorage.setItem(usageKey(planType), JSON.stringify(usage)); return true; }
function addBonusSimulations(count = 15, planType = currentPlanType()) { const usage = getUsage(planType); usage.bonusSimulations += Math.max(0, Math.floor(count)); localStorage.setItem(usageKey(planType), JSON.stringify(usage)); return usage.bonusSimulations; }
function consumeChat(planType = currentPlanType()) { const usage = getUsage(planType); if (!canUseChat(planType, usage.chats)) return false; usage.chats += 1; localStorage.setItem(usageKey(planType), JSON.stringify(usage)); return true; }

const PlanPolicy = { PLAN_POLICIES, getPlanPolicy, isPaidPlan, canUseChat, canGenerateDirection, currentPlanType, usageKey, getUsage, canConsumeSimulation, consumeSimulation, consumeChat, addBonusSimulations };
if (typeof window !== "undefined") window.PlanPolicy = PlanPolicy;
if (typeof module !== "undefined") module.exports = PlanPolicy;
