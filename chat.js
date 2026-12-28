import "./plan-policy.js";
document.body.classList.add("chat-page");
window.addEventListener("pageshow", (event) => { if (event.persisted) window.location.reload(); });
const content = document.getElementById("chat-content");
const messages = document.getElementById("chat-messages");
const input = document.getElementById("chat-input");
const imageInput = document.getElementById("chat-image");
const status = document.getElementById("chat-status");
const summary = document.getElementById("chat-summary");
const quickPrompts = document.querySelector(".quick-prompts");
const conversation = [];
const chatSimulationRequestKey = "meylon-chat-simulation-request";
document.querySelector('[data-prompt^="鼻"]')?.replaceChildren("鼻の整形");
document.querySelector('[data-prompt^="二重"]')?.replaceChildren("目の整形");
function updateQuickPrompts() {
  if (!quickPrompts) return;
  const isInitialChat = Boolean(messages.querySelector(".chat-message-welcome"));
  quickPrompts.hidden = !isInitialChat;
  document.querySelector(".chat-panel")?.classList.toggle("chat-started", !isInitialChat);
}
function updateComposerDock() {
  const composer = document.querySelector(".chat-composer");
  if (!composer) return;
  const rect = composer.getBoundingClientRect();
  const promptBottom = Math.max(0, window.innerHeight - rect.top + 12);
  document.documentElement.style.setProperty("--chat-mask-top", `${Math.max(0, Math.floor(rect.top - 8))}px`);
  document.documentElement.style.setProperty("--chat-prompts-bottom", `${Math.ceil(promptBottom)}px`);
}
// 生成中の状態は入力欄ではなく、会話の表示領域に置く。
messages.append(status);
status.classList.add("chat-generating-status");
document.querySelector(".home-chat-fallback")?.remove();
const legacyChatHistoryKey = "meylon-chat-history";
const chatHistoryKey = () => window.AppAuth?.uid ? `meylon-chat-history:${encodeURIComponent(window.AppAuth.uid)}` : null;
let memoryHistory = [];
let historyOwner = window.AppAuth?.uid || null;
let currentChatId = `chat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const historyToggle = document.createElement("button");
historyToggle.type = "button";
historyToggle.className = "chat-history-toggle";
historyToggle.textContent = "☰ 過去のチャット";
const newChatButton = document.createElement("button");
newChatButton.type = "button";
newChatButton.className = "chat-new-toggle";
newChatButton.textContent = "＋ 新しいチャット";
const historyActions = document.createElement("div");
historyActions.className = "chat-history-actions";
historyActions.append(historyToggle, newChatButton);
const historyPanel = document.createElement("aside");
historyPanel.className = "chat-history-panel";
historyPanel.hidden = true;
historyPanel.innerHTML = "<strong>過去のチャット</strong><div class=\"chat-history-list\"></div>";
content.querySelector(".chat-panel")?.prepend(historyPanel, historyActions);
function readChatHistory() { const key=chatHistoryKey(); if(!key)return []; try { const value=JSON.parse(localStorage.getItem(key)||"[]"); return Array.isArray(value)?value.slice(0,20):[]; } catch { return memoryHistory; } }
function renderChatHistory() {
  const list = historyPanel.querySelector(".chat-history-list");
  list.replaceChildren();
  readChatHistory().forEach((entry) => {
    const button = document.createElement("button");
    button.type = "button";
    button.innerHTML = `<strong>${escapeHtml(entry.title || "相談履歴")}</strong><small>${entry.updatedAt ? new Date(entry.updatedAt).toLocaleString("ja-JP") : ""}</small>`;
    button.addEventListener("click", () => {
      currentChatId = entry.id || currentChatId;
      messages.replaceChildren(status);
      status.textContent = "";
      conversation.splice(0, conversation.length, ...(entry.messages || []));
      conversation.forEach((message) => addMessage(message.role, message.text));
      summary.hidden = conversation.at(-1)?.role !== "assistant";
      historyPanel.hidden = true;
      updateQuickPrompts();
    });
    list.append(button);
  });
  if (!list.children.length) { const empty = document.createElement("small"); empty.textContent = "保存されたチャットはありません。"; list.append(empty); }
}
function saveChatHistory() { const key=chatHistoryKey(); if(!key)return; const messagesToSave = conversation.filter((message) => message.role === "user" || message.role === "assistant").slice(-20).map(message=>({role:message.role,text:String(message.text||"").slice(0,4000)})); if (!messagesToSave.length) return; const history = readChatHistory().filter((entry) => entry.id !== currentChatId); const title = messagesToSave.find((message) => message.role === "user")?.text || "相談履歴"; history.unshift({ id: currentChatId, title: title.slice(0, 28), messages: messagesToSave, updatedAt: Date.now() }); memoryHistory=history.slice(0,20); try { localStorage.setItem(key, JSON.stringify(memoryHistory)); } catch { status.textContent="チャット履歴を端末に保存できませんでした。この画面を閉じると失われます。"; } renderChatHistory(); }
historyToggle.addEventListener("click", () => { historyPanel.hidden = !historyPanel.hidden; if (!historyPanel.hidden) renderChatHistory(); });
newChatButton.addEventListener("click", () => { saveChatHistory(); currentChatId = `chat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`; conversation.splice(0, conversation.length); messages.replaceChildren(status); status.textContent = ""; summary.hidden = true; input.value = ""; imageInput.value = ""; historyPanel.hidden = true; addMessage("assistant", "何を相談しましょうか？", true); updateQuickPrompts(); input.focus(); });
const accessDialog = document.createElement("dialog");
accessDialog.className = "chat-access-dialog";
accessDialog.style.cssText = "border:1px solid #cfe3ea;border-radius:12px;padding:28px;max-width:460px;color:#173c4e;box-shadow:0 20px 60px rgba(23,60,78,.2)";
accessDialog.innerHTML = "<h2>チャット相談は有料プラン限定です</h2><p>現在の無料プランではチャット相談を利用できません。月額プランまたは年額プランを選択すると利用できます。</p><div><button type=\"button\" data-plan-link>プラン選択画面へ進む</button><button type=\"button\" data-home-link>ホーム画面に戻る</button></div>";
document.body.append(accessDialog);
accessDialog.querySelector("[data-plan-link]").addEventListener("click", () => { location.href = "/plans.html"; });
accessDialog.querySelector("[data-home-link]").addEventListener("click", () => { location.href = "/home.html"; });
const accessNote = document.createElement("p"); accessNote.id = "chat-access-note"; content.querySelector("section")?.insertBefore(accessNote, messages);
const usageNote = document.createElement("p");
usageNote.id = "chat-usage";
usageNote.className = "chat-usage";
usageNote.setAttribute("role", "status");
usageNote.setAttribute("aria-live", "polite");
content.querySelector("section")?.insertBefore(usageNote, messages);
async function refreshChatUsage() {
  if (!usageNote) return;
  try {
    const data = await window.PlanPolicy?.getServerUsage?.();
    if (!data) return;
    const used = Math.max(0, Number(data.usage?.chats) || 0);
    const limit = data.policy?.chatLimit;
    if (limit === "unlimited" || limit === Infinity) {
      usageNote.textContent = "チャット相談の残り回数：無制限";
      return;
    }
    const numericLimit = Number(limit);
    if (!Number.isFinite(numericLimit)) return;
    usageNote.textContent = `チャット相談の残り回数：${Math.max(0, numericLimit - used)}回（${used}/${numericLimit}回使用）`;
  } catch {
    usageNote.textContent = "チャット相談の残り回数を取得できませんでした。";
  }
}
function updateAccess() { const context = window.PlanPolicy?.getPlanContext?.() || {}; const displayType = context.displayPlanType || "free"; const planType = context.entitlementPlanType || displayType; const plan = context.policy || { chatLimit: 0 }; const allowed = Boolean(plan.chatLimit); content.hidden = !allowed; if (!allowed && !accessDialog.open) accessDialog.showModal(); if (allowed && accessDialog.open) accessDialog.close(); const labels = { free: "無料プラン", "trial-monthly": "月額トライアル", "trial-annual": "年額トライアル", monthly: "月額プラン", annual: "年額プラン" }; accessNote.textContent = allowed ? `現在のプラン：${labels[displayType] || labels[planType] || labels.free}${displayType.startsWith("trial-") ? `（${labels[planType] || labels.monthly}の無料期間）` : ""}` : ""; usageNote.textContent = allowed ? usageNote.textContent : ""; input.disabled = !allowed; imageInput.disabled = !allowed; document.querySelector("#chat-form button")?.toggleAttribute("disabled", !allowed); if (allowed) void refreshChatUsage(); }
function escapeHtml(value) { return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character])); }
function formatChatText(text) { return escapeHtml(String(text).replace(/\r\n?/g, "\n").replace(/\n{2,}/g, "\n")).replace(/^#{1,6}\s*(.+)$/gm, "<strong class=\"chat-heading-line\">$1</strong>").replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/__(.+?)__/g, "<strong>$1</strong>").replace(/^---+$/gm, "").replace(/\n/g, "<br>"); }
function addMessage(role, text, welcome = false) { const item = document.createElement("p"); item.className = `chat-message chat-message-${role}${welcome ? " chat-message-welcome" : ""}`; item.innerHTML = formatChatText(text); messages.append(item); messages.scrollTop = messages.scrollHeight; return item; }
function summarizeForSimulation(responseText, userText = "") {
  const source = `${userText}\n${responseText}`.replace(/\\(?=\r?\n)/g, "").replace(/\*\*(.*?)\*\*/g, "$1").replace(/__(.*?)__/g, "$1").replace(/\s+/g, " ").trim();
  if (!source) return "";
  const areas = [];
  const goals = [];
  if (/二重|目元|まぶた|目頭|目尻|涙袋/.test(source)) {
    areas.push("目元");
    if (/二重/.test(source)) goals.push("二重のラインを整える");
    if (/ぱっちり|大きく/.test(source)) goals.push("目を大きく見せる");
    if (/目頭/.test(source)) goals.push("目頭の印象を整える");
    if (/目尻|たれ目|つり目/.test(source)) goals.push("目尻の印象を整える");
    if (/涙袋/.test(source)) goals.push("涙袋を自然に整える");
  }
  if (/鼻|鼻筋|鼻先|小鼻/.test(source)) {
    areas.push("鼻");
    if (/鼻筋|高さ|高く/.test(source)) goals.push("鼻筋・高さを整える");
    if (/鼻先/.test(source)) goals.push("鼻先を整える");
    if (/小鼻|鼻翼/.test(source)) goals.push("小鼻をすっきり見せる");
  }
  if (/輪郭|フェイスライン|頬|エラ|あご|顎/.test(source)) {
    areas.push("輪郭");
    if (/シャープ|すっきり|細く/.test(source)) goals.push("輪郭をすっきり・シャープに見せる");
    if (/エラ/.test(source)) goals.push("エラの張りを目立ちにくくする");
    if (/あご|顎/.test(source)) goals.push("あごの形を整える");
  }
  const procedureNames = ["埋没法", "二重切開", "全切開", "目頭切開", "目尻切開", "隆鼻術", "鼻尖形成", "小鼻縮小", "ヒアルロン酸", "プロテーゼ", "糸リフト", "脂肪吸引"];
  const procedures = procedureNames.filter((name) => source.includes(name)).slice(0, 3);
  if (!areas.length && !goals.length && !procedures.length) return source.slice(0, 240);
  const result = [];
  if (areas.length) result.push(`部位：${[...new Set(areas)].join("・")}`);
  if (goals.length) result.push(`希望：${[...new Set(goals)].slice(0, 4).join("、")}`);
  if (procedures.length) result.push(`施術候補：${procedures.join("、")}`);
  return result.join("。 ").slice(0, 360).trim();
}
function readImage() { const file = imageInput.files?.[0]; return file ? new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(file); }) : Promise.resolve(null); }
function showMessageFromStart(item) {
  window.requestAnimationFrame(() => {
    item.scrollIntoView({ behavior: "smooth", block: "start" });
    window.scrollBy(0, -12);
  });
}
async function sendChat(event) {
  event.preventDefault();
  const text = input.value.trim(); if (!text) return;
  summary.hidden = true;
  const image = await readImage();
  const operationId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 18)}`;
  conversation.push({ role: "user", text }); messages.querySelector(".chat-message-welcome")?.remove(); updateQuickPrompts(); addMessage("user", image ? `${text}\n（顔画像を添付）` : text); messages.append(status); input.value = ""; imageInput.value = ""; status.textContent = "回答を生成しています…";
  try {
    const response = await window.AppAuth.fetch("/api/gemini-chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ operationId, messages: conversation, image }) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "相談に失敗しました。");
    conversation.push({ role: "assistant", text: data.message });
    const assistantMessage = addMessage("assistant", data.message);
    saveChatHistory();
    summary.hidden = false;
    status.textContent = "";
    showMessageFromStart(assistantMessage);
  }
  catch (error) { status.textContent = error.message || "相談に失敗しました。"; }
  finally { await refreshChatUsage(); }
}
addMessage("assistant", "何を相談しましょうか？", true);
updateQuickPrompts();
updateComposerDock();
window.addEventListener("resize", updateComposerDock);
window.visualViewport?.addEventListener("resize", updateComposerDock);
if (window.ResizeObserver) new ResizeObserver(updateComposerDock).observe(document.querySelector(".chat-composer"));
document.querySelectorAll("[data-prompt]").forEach((button) => button.addEventListener("click", () => { input.value = button.dataset.prompt; input.focus(); }));
document.getElementById("chat-simulate")?.addEventListener("click", () => {
  const assistantMessages = conversation.filter((message) => message.role === "assistant").map((message) => message.text.trim()).filter(Boolean);
  const userMessages = conversation.filter((message) => message.role === "user").map((message) => message.text.trim()).filter(Boolean);
  const text = summarizeForSimulation(assistantMessages.at(-1), userMessages.at(-1)) || userMessages.at(-1) || "";
  if (text) {
    try {
      const handoff = JSON.stringify({ text, sourceText: assistantMessages.at(-1) || "", userText: userMessages.at(-1) || "", createdAt: Date.now() });
      const uid=window.AppAuth?.uid;
      if(!uid)return;
      sessionStorage.setItem(`${chatSimulationRequestKey}:${encodeURIComponent(uid)}`, handoff);
    } catch { status.textContent="シミュレーションへの引き継ぎを保存できませんでした。端末の空き容量を確認してください。";return; }
  }
  // The request stays in this tab and is read only after the same user is authorized.
  location.href = "/app.html#input-title";
});
document.getElementById("chat-summary-close")?.addEventListener("click", () => { summary.hidden = true; });
document.getElementById("chat-form").addEventListener("submit", sendChat);
input.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  document.getElementById("chat-form").requestSubmit();
});
function syncChatOwner(){const uid=window.AppAuth?.uid||null;try{localStorage.removeItem(legacyChatHistoryKey);localStorage.removeItem(chatSimulationRequestKey);sessionStorage.removeItem(chatSimulationRequestKey);}catch{}if(uid!==historyOwner){historyOwner=uid;memoryHistory=[];conversation.splice(0);messages.replaceChildren(status);status.textContent="";summary.hidden=true;historyPanel.hidden=true;renderChatHistory();}updateAccess();}
window.addEventListener("app-authorized", syncChatOwner);window.addEventListener("app-locked",syncChatOwner); window.addEventListener("plan-state-changed", updateAccess); window.addEventListener("storage", updateAccess); syncChatOwner();
