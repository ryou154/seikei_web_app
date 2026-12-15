const content = document.getElementById("plans-content");
const status = document.getElementById("plans-status");
const backLink = document.createElement("a"); backLink.href = "mypage.html"; backLink.textContent = "マイページへ戻る"; backLink.className = "sub-button"; content.querySelector("section")?.prepend(backLink);
const state = document.createElement("p"); state.id = "plans-state"; content.querySelector("section")?.prepend(state);
const planCardTypes = { "無料プラン": "free", "月額プラン": "monthly", "年額プラン": "annual" };
function refreshState() {
  const context = window.PlanPolicy.getPlanContext?.() || {};
  const type = context.displayPlanType || "free";
  const entitlement = context.entitlementPlanType || type;
  const labels = { free: "無料プラン", "trial-monthly": "月額トライアル", "trial-annual": "年額トライアル", monthly: "月額プラン", annual: "年額プラン" };
  const ends = Number(localStorage.getItem("meylon-plan-ends-at"));
  const cancelled = localStorage.getItem("meylon-plan-cancelled") === "true";
  state.textContent = `現在のプラン：${labels[type] || labels.free}${type.startsWith("trial-") ? `（${labels[entitlement] || labels.monthly}の無料期間）` : ""}${ends ? ` / 利用期限：${new Date(ends).toLocaleDateString("ja-JP")}` : ""}${cancelled ? " / 次回更新停止済み" : ""}`;

  const selectedCardType = entitlement;
  document.querySelectorAll("[data-plan]").forEach((button) => {
    const isCurrent = planCardTypes[button.dataset.plan] === selectedCardType;
    const card = button.closest(".plan-card");
    card?.classList.toggle("plan-card-current", isCurrent);
    card?.classList.toggle("is-current-plan", isCurrent);
    button.disabled = isCurrent;
    button.textContent = isCurrent ? "現在のご利用プラン" : "このプランに切り替える";
    if (isCurrent) button.setAttribute("aria-current", "true");
    else button.removeAttribute("aria-current");
    let badge = card?.querySelector(".plan-current-badge");
    if (isCurrent && card && !badge) {
      badge = document.createElement("span");
      badge.className = "plan-current-badge";
      badge.textContent = "現在利用中";
      card.prepend(badge);
    } else if (!isCurrent) badge?.remove();
  });
}
async function selectPlan(plan) { status.textContent = "プランを保存しています…"; try { await window.PlanPolicy.setPlan(plan); status.textContent = `${plan}へ切り替えました（テスト表示のため決済は発生しません）。`; status.dataset.error = "false"; refreshState(); } catch (error) { status.textContent = error.message || "プランを保存できませんでした。"; status.dataset.error = "true"; } }
document.querySelectorAll("[data-plan]").forEach((button) => button.addEventListener("click", () => { if (!button.disabled) void selectPlan(button.dataset.plan); }));
window.addEventListener("plan-state-changed", refreshState);
window.addEventListener("app-authorized", () => { content.hidden = false; refreshState(); });
if (window.AppAuth?.uid) { content.hidden = false; refreshState(); }
refreshState();
